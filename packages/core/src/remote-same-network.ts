// « Même réseau ? » du QR de la télécommande (19/12/2026, rapport -Owwrmu4_s). Un téléphone qui scanne le
// QR depuis la 4G, le Wi-Fi invité ou un autre réseau n'atteint jamais la borne, et ne sait pas pourquoi.
// Le QR mène donc d'abord à une page du service du projet, https://t.cyberpinball.com/q/<id>, qui compare
// l'adresse Internet publique du téléphone à celle de la borne (packages/service-telephone/meme-reseau.mjs) :
// - même adresse, ou comparaison impossible : le téléphone repart aussitôt vers http://<ip>:<port>/#k=<clé>,
//   l'adresse du QR d'avant ;
// - adresse différente : « Tu n'es pas sur le même réseau que la borne », dans une page à nous.
//
// La borne déclare son adresse publique seulement pendant qu'un QR est affiché (le service la lit dans la
// connexion, la borne ne la connaît pas), signée comme l'adresse stable (remote-relay.ts : même graine, même
// identifiant). Tout ce que porte le QR reste dans le fragment (#), que le navigateur n'envoie jamais : le
// service ne voit ni la clé, ni l'adresse locale de la borne, ni son port.
//
// Repli : sans Internet à la borne, ou une déclaration refusée ou lente, le QR reste l'adresse directe.

import * as crypto from 'node:crypto';
import { relayAddressOk, relayId, relayKeys } from './remote-relay';
import { toBase64Url } from './remote';

/** Texte signé : ce préfixe, puis la déclaration (JSON). Le même dans le service (meme-reseau.mjs). */
export const SAME_NETWORK_PREFIX = 'cyberpinball:meme-reseau:v1\n';
/** Renouvellement de la déclaration, tant que le QR est affiché. */
export const SAME_NETWORK_REFRESH_MS = 30_000;
/** Attente d'une déclaration : au-delà, le QR reste l'adresse directe (la borne ne fait pas attendre le joueur). */
export const SAME_NETWORK_TIMEOUT_MS = 2000;
/** Une déclaration réussie vaut cette durée pour le QR (le service l'oublie après 90 s). */
export const SAME_NETWORK_FRESH_MS = 75_000;
/** Après un échec, nouvel essai au plus tôt dans ce délai (une borne sans Internet ne frappe pas à la porte). */
export const SAME_NETWORK_RETRY_MS = 60_000;

/** Ce que la borne envoie au service : la déclaration (texte JSON) et sa signature. */
export interface SameNetworkPayload {
  b: string;
  s: string;
}

/** La déclaration signée : seulement l'identifiant, la clé publique et la date. L'adresse publique, le service la lit lui-même. */
export function sameNetworkRecord(input: { seed: Uint8Array; now: number }): { id: string; payload: SameNetworkPayload } {
  const { privateKey, publicKey } = relayKeys(input.seed);
  const id = relayId(publicKey);
  const b = JSON.stringify({ v: 1, id, pk: toBase64Url(publicKey), t: input.now });
  const s = toBase64Url(crypto.sign(null, Buffer.from(SAME_NETWORK_PREFIX + b, 'utf8'), privateKey));
  return { id, payload: { b, s } };
}

/**
 * L'adresse du QR : la page « même réseau ? » du service, tout ce qu'elle doit savoir dans le fragment.
 * undefined si l'adresse locale n'est pas une IPv4 privée (la page refuserait d'y renvoyer le téléphone).
 */
export function sameNetworkUrl(origin: string, id: string, host: string, port: number, key: Uint8Array): string | undefined {
  if (!relayAddressOk(host, port)) return undefined;
  return `${origin.replace(/\/+$/, '')}/q/${id}#k=${toBase64Url(key)}&h=${host}&p=${port}`;
}
