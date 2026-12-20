// « Même réseau ? » du QR de la télécommande (packages/core/src/remote-same-network.ts) : tant qu'un QR est
// affiché, la borne demande au service du projet le jeton de son réseau Internet (que le service calcule de
// l'adresse de la connexion), pour que la page du QR dise au téléphone « tu n'es pas sur le même réseau que la
// borne » au lieu de le laisser devant une page qui ne s'ouvre pas.
//
// Quand : seulement pendant qu'un QR est affiché (la télécommande appelle `shown` à chaque dessin du bloc), au
// plus tous les quarts d'heure, et tout de suite quand l'adresse locale de la borne change (autre réseau). Une
// requête par famille (IPv4 et IPv6, la comparaison se fait dans la famille du téléphone) ; une seule réussie
// suffit. Le service n'écrit rien (20/12/2026 : la version d'avant écrivait dans KV toutes les 30 s et a épuisé
// le quota quotidien du compte).
//
// Repli, toujours : le QR reste l'adresse directe tant qu'aucun jeton n'est obtenu (rien n'attend le service),
// et si le service est lent (plus de 2 s), en panne ou injoignable. Une borne sans Internet réessaie au plus
// toutes les 60 s, jamais bloquante. Fonction coupée avec l'adresse stable (Menu système > Ma borne >
// Télécommande du téléphone) : aucune requête. Jamais pendant un essai sans réseau réel (seule une IPv4 privée
// compte, et la télécommande d'un essai écoute sur 127.0.0.1).

import * as http from 'node:http';
import * as https from 'node:https';
import { relayAddressOk, sameNetworkUrl, RELAY_ORIGIN, SAME_NETWORK_FRESH_MS, SAME_NETWORK_REFRESH_MS, SAME_NETWORK_RETRY_MS, SAME_NETWORK_TIMEOUT_MS, SAME_NETWORK_TOKEN_RE, type KeptPhones, type SameNetworkTokens } from '@cyberpinball/core';

/** Une requête GET vers le service, dans une famille d'adresses : le code et le corps de la réponse. */
export type SameNetworkSend = (url: string, family: 4 | 6, timeoutMs: number) => Promise<{ status: number; body: string }>;

export interface PhoneSameNetworkOptions {
  kept: Pick<KeptPhones, 'relayOn'>;
  /** Le service ; par défaut RELAY_ORIGIN (CYBERPINBALL_RELAIS pendant un essai). */
  origin?: string;
  send?: SameNetworkSend;
  now?: () => number;
  log?: (line: string) => void;
}

/** Réponse au-delà de laquelle on coupe : un jeton tient en quelques dizaines d'octets. */
const BODY_MAX = 1024;

/** L'envoi réel : node:https (ou http pour un service d'essai), la famille d'adresses imposée, un délai de bout en bout. */
const sendReal: SameNetworkSend = (url, family, timeoutMs) =>
  new Promise((resolve, reject) => {
    const target = new URL(url);
    const timer = setTimeout(() => req.destroy(new Error('délai dépassé')), timeoutMs); // i18n-ignore : journal
    const req = (target.protocol === 'http:' ? http : https).request(target, { method: 'GET', family, headers: { Accept: 'application/json' } }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk: string) => {
        body += chunk;
        if (body.length > BODY_MAX) req.destroy(new Error('réponse trop longue')); // i18n-ignore : journal
      });
      res.on('end', () => {
        clearTimeout(timer);
        resolve({ status: res.statusCode ?? 0, body });
      });
    });
    req.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    req.end();
  });

/** Le jeton d'une réponse du service, s'il est bien de la famille demandée. */
function tokenOf(answer: { status: number; body: string }, family: 4 | 6): string | undefined {
  if (answer.status !== 200) return undefined;
  try {
    const parsed = JSON.parse(answer.body) as { f?: unknown; j?: unknown };
    return parsed.f === family && typeof parsed.j === 'string' && SAME_NETWORK_TOKEN_RE.test(parsed.j) ? parsed.j : undefined;
  } catch {
    return undefined;
  }
}

export function createPhoneSameNetwork(opts: PhoneSameNetworkOptions) {
  const origin = (opts.origin ?? RELAY_ORIGIN).replace(/\/+$/, '');
  const host = origin.replace(/^https?:\/\//, '');
  const send = opts.send ?? sendReal;
  const now = opts.now ?? Date.now;
  const log = opts.log ?? (() => undefined);
  const kept = opts.kept;
  let busy = false;
  /** Derniers jetons obtenus, quand, et pour quelle adresse locale (une autre adresse : un autre réseau, peut-être). */
  let tokens: SameNetworkTokens = {};
  let tokensAt: number | undefined;
  let tokensFor: string | undefined;
  let triedAt = 0;
  let triedFor: string | undefined;
  let failed = false;
  let lastError: string | undefined;

  async function fetchTokens(localHost: string): Promise<void> {
    const families = [4, 6] as const;
    const results = await Promise.allSettled(families.map((family) => send(`${origin}/api/q`, family, SAME_NETWORK_TIMEOUT_MS)));
    const got: SameNetworkTokens = {};
    results.forEach((r, i) => {
      const token = r.status === 'fulfilled' ? tokenOf(r.value, families[i]!) : undefined;
      if (token) got[families[i] === 4 ? 'a' : 'b'] = token;
    });
    if (got.a || got.b) {
      tokens = got;
      tokensAt = now();
      tokensFor = localHost;
      failed = false;
      if (lastError !== undefined) log(`Télécommande : le QR passe de nouveau par ${host} (même réseau vérifié).`); // i18n-ignore : journal
      lastError = undefined;
      return;
    }
    failed = true;
    const why = results
      .map((r, i) => `IPv${families[i]} : ${r.status === 'fulfilled' ? `réponse ${r.value.status}` : (r.reason as Error).message}`) // i18n-ignore : journal
      .join(' ; ');
    // Une ligne par changement de cause : le QR reste l'adresse directe, le joueur n'attend rien.
    if (why !== lastError) log(`Télécommande : le QR reste l'adresse directe, ${host} n'a pas donné le jeton du réseau (${why}).`); // i18n-ignore : journal
    lastError = why;
  }

  return {
    /**
     * Un QR est affiché pour la télécommande qui écoute à `address` : demande les jetons du réseau si c'est dû.
     * Appelé à chaque dessin du bloc : ne fait rien tant que les derniers jetons sont récents et pour la même adresse.
     */
    shown(address: { host: string; port: number } | undefined): void {
      if (busy || !address || !kept.relayOn() || !relayAddressOk(address.host, address.port)) return;
      const t = now();
      const moved = address.host !== triedFor;
      if (!moved && t - triedAt < (failed ? SAME_NETWORK_RETRY_MS : SAME_NETWORK_REFRESH_MS)) return;
      triedAt = t;
      triedFor = address.host;
      busy = true;
      void fetchTokens(address.host)
        .catch((e) => log(`Télécommande : jeton du QR impossible (${(e as Error).message}).`)) // i18n-ignore : journal
        .finally(() => {
          busy = false;
        });
    },
    /** L'adresse du QR : la page « même réseau ? » si la borne a des jetons récents pour cette adresse, sinon undefined (adresse directe). */
    url(address: { host: string; port: number }, key: Uint8Array): string | undefined {
      if (tokensAt === undefined || tokensFor !== address.host || now() - tokensAt > SAME_NETWORK_FRESH_MS || !kept.relayOn()) return undefined;
      return sameNetworkUrl(origin, tokens, address.host, address.port, key);
    },
    /** Pour les essais : une demande est-elle en cours ? */
    busy: () => busy,
  };
}

export type PhoneSameNetwork = ReturnType<typeof createPhoneSameNetwork>;
