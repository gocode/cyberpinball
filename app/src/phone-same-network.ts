// « Même réseau ? » du QR de la télécommande (packages/core/src/remote-same-network.ts) : tant qu'un QR est
// affiché, la borne déclare son adresse publique au service du projet (qui la lit dans la connexion), pour que
// la page du QR dise au téléphone « tu n'es pas sur le même réseau que la borne » au lieu de le laisser devant
// une page qui ne s'ouvre pas.
//
// Quand : seulement pendant qu'un QR est affiché (la télécommande appelle `shown` à chaque dessin du bloc), au
// plus toutes les 30 s ; le service oublie tout 90 s après la dernière déclaration. Une déclaration par famille
// (IPv4 et IPv6, la comparaison se fait dans la famille du téléphone) ; une seule réussie suffit.
//
// Repli, toujours : le QR reste l'adresse directe tant qu'aucune déclaration n'a réussi (rien n'attend le
// service), et si le service est lent (plus de 2 s), en panne ou injoignable. Une borne sans Internet réessaie au
// plus toutes les 60 s, jamais bloquante. Fonction coupée avec l'adresse stable (Menu système > Ma borne >
// Télécommande du téléphone) : aucune requête. Jamais pendant un essai sans réseau réel (seule une IPv4 privée
// se déclare, et la télécommande d'un essai écoute sur 127.0.0.1).

import * as http from 'node:http';
import * as https from 'node:https';
import { relayAddressOk, relayId, relayKeys, sameNetworkRecord, sameNetworkUrl, RELAY_ORIGIN, SAME_NETWORK_FRESH_MS, SAME_NETWORK_REFRESH_MS, SAME_NETWORK_RETRY_MS, SAME_NETWORK_TIMEOUT_MS, type KeptPhones } from '@cyberpinball/core';

/** Une requête PUT vers le service, dans une famille d'adresses : le code de la réponse. */
export type SameNetworkSend = (url: string, body: string, family: 4 | 6, timeoutMs: number) => Promise<number>;

export interface PhoneSameNetworkOptions {
  kept: Pick<KeptPhones, 'relaySeed' | 'relayOn'>;
  /** Le service ; par défaut RELAY_ORIGIN (CYBERPINBALL_RELAIS pendant un essai). */
  origin?: string;
  send?: SameNetworkSend;
  now?: () => number;
  log?: (line: string) => void;
}

/** L'envoi réel : node:https (ou http pour un service d'essai), la famille d'adresses imposée, un délai de bout en bout. */
const sendReal: SameNetworkSend = (url, body, family, timeoutMs) =>
  new Promise<number>((resolve, reject) => {
    const target = new URL(url);
    const timer = setTimeout(() => req.destroy(new Error('délai dépassé')), timeoutMs); // i18n-ignore : journal
    const req = (target.protocol === 'http:' ? http : https).request(
      target,
      { method: 'PUT', family, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } },
      (res) => {
        res.resume();
        res.on('end', () => {
          clearTimeout(timer);
          resolve(res.statusCode ?? 0);
        });
      },
    );
    req.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    req.end(body);
  });

export function createPhoneSameNetwork(opts: PhoneSameNetworkOptions) {
  const origin = (opts.origin ?? RELAY_ORIGIN).replace(/\/+$/, '');
  const host = origin.replace(/^https?:\/\//, '');
  const send = opts.send ?? sendReal;
  const now = opts.now ?? Date.now;
  const log = opts.log ?? (() => undefined);
  const kept = opts.kept;
  let busy = false;
  /** Dernière déclaration réussie, et dernière tentative (réussie ou non). */
  let declaredAt: number | undefined;
  let triedAt = 0;
  let failed = false;
  let lastError: string | undefined;

  async function declare(): Promise<void> {
    const at = now();
    const { id, payload } = sameNetworkRecord({ seed: kept.relaySeed(), now: at });
    const body = JSON.stringify(payload);
    const results = await Promise.allSettled([4, 6].map((family) => send(`${origin}/api/q/${id}`, body, family as 4 | 6, SAME_NETWORK_TIMEOUT_MS)));
    const statuses = results.map((r) => (r.status === 'fulfilled' ? r.value : undefined));
    if (statuses.some((s) => s !== undefined && s >= 200 && s < 300)) {
      declaredAt = now();
      failed = false;
      if (lastError !== undefined) log(`Télécommande : le QR passe de nouveau par ${host} (même réseau vérifié).`); // i18n-ignore : journal
      lastError = undefined;
      return;
    }
    failed = true;
    const why = results
      .map((r, i) => `IPv${i === 0 ? 4 : 6} : ${r.status === 'fulfilled' ? `réponse ${r.value}` : (r.reason as Error).message}`) // i18n-ignore : journal
      .join(' ; ');
    // Une ligne par changement de cause : le QR reste l'adresse directe, le joueur n'attend rien.
    if (why !== lastError) log(`Télécommande : le QR reste l'adresse directe, ${host} n'a pas pris la déclaration (${why}).`); // i18n-ignore : journal
    lastError = why;
  }

  return {
    /**
     * Un QR est affiché pour la télécommande qui écoute à `address` : déclare l'adresse publique de la borne
     * si c'est dû. Appelé à chaque dessin du bloc : ne fait rien tant que la dernière déclaration est récente.
     */
    shown(address: { host: string; port: number } | undefined): void {
      if (busy || !address || !kept.relayOn() || !relayAddressOk(address.host, address.port)) return;
      const t = now();
      if (t - triedAt < (failed ? SAME_NETWORK_RETRY_MS : SAME_NETWORK_REFRESH_MS)) return;
      triedAt = t;
      busy = true;
      void declare()
        .catch((e) => log(`Télécommande : déclaration du QR impossible (${(e as Error).message}).`)) // i18n-ignore : journal
        .finally(() => {
          busy = false;
        });
    },
    /** L'adresse du QR : la page « même réseau ? » si le service a pris une déclaration il y a peu, sinon undefined (adresse directe). */
    url(address: { host: string; port: number }, key: Uint8Array): string | undefined {
      if (declaredAt === undefined || now() - declaredAt > SAME_NETWORK_FRESH_MS || !kept.relayOn()) return undefined;
      return sameNetworkUrl(origin, relayId(relayKeys(kept.relaySeed()).publicKey), address.host, address.port, key);
    },
    /** Pour les essais : une déclaration est-elle en cours ? */
    busy: () => busy,
  };
}

export type PhoneSameNetwork = ReturnType<typeof createPhoneSameNetwork>;
