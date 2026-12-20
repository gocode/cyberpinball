// « Même réseau ? » du QR de la télécommande (19/12/2026, rapport -Owwrmu4_s). Un téléphone qui scanne le
// QR depuis la 4G, le Wi-Fi invité ou un autre réseau n'atteint jamais la borne, et ne sait pas pourquoi.
// Le QR mène donc d'abord à une page du service du projet, https://t.cyberpinball.com/q/, qui compare le
// réseau Internet du téléphone à celui de la borne (packages/service-telephone/meme-reseau.mjs) :
// - même réseau, ou comparaison impossible : le téléphone repart aussitôt vers http://<ip>:<port>/#k=<clé>,
//   l'adresse du QR d'avant ;
// - autre réseau : « Tu n'es pas sur le même réseau que la borne », dans une page à nous.
//
// Sans rien garder au service (20/12/2026 : la première version écrivait dans KV toutes les 30 s et a épuisé
// le quota quotidien de tout le compte) : tant qu'un QR est affiché, la borne demande au service, au plus
// tous les quarts d'heure, le jeton de son réseau dans chaque famille (IPv4, IPv6) ; le service le calcule de
// l'adresse de la connexion par une clé que lui seul connaît, sans rien écrire. Les jetons vont dans le
// fragment (#) du QR, avec la clé, l'adresse locale et le port, que le navigateur n'envoie jamais ; la page
// ne renvoie au service que les jetons.
//
// Repli : sans Internet à la borne, ou un service qui refuse ou tarde, le QR reste l'adresse directe.

import { relayAddressOk } from './remote-relay';
import { toBase64Url } from './remote';

/** Renouvellement des jetons, tant que le QR est affiché (une adresse publique change rarement plus vite). */
export const SAME_NETWORK_REFRESH_MS = 15 * 60_000;
/** Attente d'un jeton : au-delà, le QR reste l'adresse directe (la borne ne fait pas attendre le joueur). */
export const SAME_NETWORK_TIMEOUT_MS = 2000;
/** Des jetons obtenus valent cette durée pour le QR ; au-delà, la borne a pu changer de réseau. */
export const SAME_NETWORK_FRESH_MS = 40 * 60_000;
/** Après un échec, nouvel essai au plus tôt dans ce délai (une borne sans Internet ne frappe pas à la porte). */
export const SAME_NETWORK_RETRY_MS = 60_000;
/** Forme d'un jeton (meme-reseau.mjs : 9 octets en base64url). */
export const SAME_NETWORK_TOKEN_RE = /^[A-Za-z0-9_-]{12}$/;
/**
 * Plafond de requêtes « même réseau ? » d'une borne qui garde un QR affiché 24 h, deux familles comprises.
 * Les essais le vérifient ; le service n'écrit rien pour elles (packages/service-telephone/wrangler.toml).
 */
export const SAME_NETWORK_DAILY_MAX = 2 * Math.ceil((24 * 3600_000) / SAME_NETWORK_REFRESH_MS);

/** Les jetons du réseau de la borne : a (IPv4), b (IPv6) ; l'un ou l'autre peut manquer. */
export interface SameNetworkTokens {
  a?: string;
  b?: string;
}

/**
 * L'adresse du QR : la page « même réseau ? » du service, tout ce qu'elle doit savoir dans le fragment.
 * undefined si l'adresse locale n'est pas une IPv4 privée (la page refuserait d'y renvoyer le téléphone) ou
 * sans aucun jeton (la page n'aurait rien à comparer : autant le QR direct).
 */
export function sameNetworkUrl(origin: string, tokens: SameNetworkTokens, host: string, port: number, key: Uint8Array): string | undefined {
  if (!relayAddressOk(host, port)) return undefined;
  const a = tokens.a && SAME_NETWORK_TOKEN_RE.test(tokens.a) ? `&a=${tokens.a}` : '';
  const b = tokens.b && SAME_NETWORK_TOKEN_RE.test(tokens.b) ? `&b=${tokens.b}` : '';
  if (!a && !b) return undefined;
  return `${origin.replace(/\/+$/, '')}/q/#k=${toBase64Url(key)}&h=${host}&p=${port}${a}${b}`;
}
