// « Même réseau ? » (19/12/2026, rapport -Owwrmu4_s : le QR de la télécommande affiché sept fois, aucun
// téléphone n'arrive, et personne ne dit pourquoi). Le QR de la borne mène d'abord à la page
// https://t.cyberpinball.com/q/#k=<clé>&h=<ip>&p=<port>&a=<jeton IPv4>&b=<jeton IPv6> (public/q/index.html,
// q-page.js), qui demande au service si le téléphone sort sur Internet par le même réseau que la borne.
//
// Sans rien garder (20/12/2026) : la première version gardait la déclaration de chaque borne dans KV, une
// écriture toutes les 30 s par famille tant qu'un QR était affiché, soit 5 760 par jour et par borne quand
// l'offre gratuite en permet 1 000 par jour pour tout le compte. Le quota a sauté le lendemain de la mise en
// ligne, et l'adresse stable des téléphones (même espace KV) avec lui. Désormais :
// - la borne, tant qu'un QR est affiché, demande son jeton : GET /api/q, une requête par famille (IPv4,
//   IPv6), au plus toutes les 15 minutes. Le service lit le réseau de la connexion (CF-Connecting-IP) et rend
//   { f: 4 | 6, j: <jeton> }, une empreinte HMAC de ce réseau par une clé que lui seul connaît ;
// - la borne met ses jetons dans le fragment du QR (que le navigateur n'envoie jamais tel quel) ;
// - le téléphone : POST /api/q avec { a, b } (les jetons du QR). Le service calcule le jeton du réseau du
//   téléphone, dans sa famille, et rend { same: true | false | null } et rien d'autre : « null » quand le QR
//   n'a pas de jeton dans la famille du téléphone ou que la clé manque. Seul « false » arrête le téléphone,
//   et la page lui laisse « Essayer quand même ».
//
// Ce que le service garde : rien par requête, aucune écriture, aucun journal. Sa clé HMAC est tirée une seule
// fois et rangée dans D1 (table cles_service), lue une fois par instance du Worker. Un jeton ne dit rien du
// réseau à qui ne connaît pas la clé : le téléphone n'apprend jamais l'adresse de la borne.
//
// Bornes d'avant (préversions 0.3.1-essai.19 à 24) : PUT /api/q/<id> reçoit 410, sans rien écrire ; la borne
// garde alors le QR direct et ne réessaie qu'une fois par minute. GET /api/q/<id> rend { same: null }.

export const TOKEN_PREFIX = 'cyberpinball:meme-reseau:v2\n';
/** Octets d'empreinte gardés dans un jeton (12 caractères base64url). */
export const TOKEN_BYTES = 9;
export const TOKEN_RE = /^[A-Za-z0-9_-]{12}$/;
export const ASK_BODY_MAX = 256;
/** Nom de la clé HMAC dans la table cles_service (schema.sql). */
export const KEY_NAME = 'meme-reseau';

const encoder = new TextEncoder();

/**
 * Le réseau d'une adresse : { family: 4, net: 'a.b.c.d' } (adresse entière), { family: 6, net: 16
 * chiffres hexadécimaux } (préfixe /64), ou undefined. Une IPv4 vue en IPv6 (::ffff:a.b.c.d) compte pour IPv4.
 */
export function networkOf(ip) {
  if (typeof ip !== 'string') return undefined;
  const text = ip.trim().replace(/%.*$/, '');
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(text);
  if (v4) {
    const parts = v4.slice(1).map(Number);
    return parts.every((x) => x <= 255) ? { family: 4, net: parts.join('.') } : undefined;
  }
  if (!text.includes(':') || !/^[0-9a-fA-F:.]+$/.test(text)) return undefined;
  let groups;
  const [head, tail, extra] = text.split('::');
  if (extra !== undefined) return undefined;
  const split = (s) => (s === '' ? [] : s.split(':'));
  // Une fin en IPv4 pointée (::ffff:192.168.1.5) vaut deux groupes.
  const expandDots = (list) => {
    const last = list[list.length - 1];
    if (last && last.includes('.')) {
      const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(last);
      if (!m) return undefined;
      const p = m.slice(1).map(Number);
      if (p.some((x) => x > 255)) return undefined;
      return [...list.slice(0, -1), ((p[0] << 8) | p[1]).toString(16), ((p[2] << 8) | p[3]).toString(16)];
    }
    return list;
  };
  const h = expandDots(split(head));
  const t = tail === undefined ? [] : expandDots(split(tail));
  if (!h || !t) return undefined;
  if (tail === undefined) groups = h;
  else {
    const missing = 8 - h.length - t.length;
    if (missing < 1) return undefined;
    groups = [...h, ...Array(missing).fill('0'), ...t];
  }
  if (groups.length !== 8 || !groups.every((g) => /^[0-9a-fA-F]{1,4}$/.test(g))) return undefined;
  const words = groups.map((g) => parseInt(g, 16));
  if (words.slice(0, 5).every((w) => w === 0) && words[5] === 0xffff) {
    return { family: 4, net: [words[6] >> 8, words[6] & 255, words[7] >> 8, words[7] & 255].join('.') };
  }
  return { family: 6, net: words.slice(0, 4).map((w) => w.toString(16).padStart(4, '0')).join('') };
}

const b64u = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Le jeton d'un réseau : HMAC-SHA256(clé, préfixe + famille + réseau), tronqué. */
export async function tokenOf(cryptoKey, family, net) {
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(`${TOKEN_PREFIX}${family}\n${net}`)));
  return b64u(mac.subarray(0, TOKEN_BYTES));
}

/** Comparaison en temps constant de deux jetons de même forme. */
function sameToken(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Clé HMAC par base D1 (une instance du Worker la lit une fois ; les essais ont chacun leur base). */
const keys = new WeakMap();

/**
 * La clé HMAC du service : lue dans D1, tirée et rangée la première fois (une seule écriture, jamais
 * refaite : INSERT OR IGNORE, puis relecture, pour que deux instances qui démarrent ensemble gardent la
 * même). undefined sans base.
 */
async function serviceKey(env) {
  const db = env.RETOURS;
  if (!db) return undefined;
  const known = keys.get(db);
  if (known) return known;
  const pending = (async () => {
    let hex = await db.prepare('SELECT valeur FROM cles_service WHERE nom = ?').bind(KEY_NAME).first('valeur');
    if (typeof hex !== 'string') {
      const fresh = [...crypto.getRandomValues(new Uint8Array(32))].map((x) => x.toString(16).padStart(2, '0')).join('');
      await db.prepare('INSERT OR IGNORE INTO cles_service (nom, valeur) VALUES (?, ?)').bind(KEY_NAME, fresh).run();
      hex = await db.prepare('SELECT valeur FROM cles_service WHERE nom = ?').bind(KEY_NAME).first('valeur');
    }
    if (typeof hex !== 'string' || !/^[0-9a-f]{64}$/.test(hex)) throw new Error('clé du service illisible');
    const raw = new Uint8Array(hex.match(/../g).map((x) => parseInt(x, 16)));
    return crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  })();
  keys.set(db, pending);
  try {
    return await pending;
  } catch (e) {
    keys.delete(db);
    throw e;
  }
}

/** `h` : les aides de worker.mjs (reply). */
export function createSameNetwork(h) {
  return {
    /** GET /api/q (la borne : son jeton) et POST /api/q (le téléphone : même réseau ?). Rien n'est écrit. */
    async api(request, env) {
      const seen = networkOf(request.headers.get('CF-Connecting-IP'));
      if (request.method === 'GET') {
        if (!seen) return h.reply(400, { erreur: 'adresse' });
        if (env.LIMITE) {
          const { success } = await env.LIMITE.limit({ key: `meme-reseau:${request.headers.get('CF-Connecting-IP')}` });
          if (!success) return h.reply(429, { erreur: 'trop' });
        }
        let key;
        try {
          key = await serviceKey(env);
        } catch {
          key = undefined;
        }
        if (!key) return h.reply(503, { erreur: 'indisponible' });
        return h.reply(200, { f: seen.family, j: await tokenOf(key, seen.family, seen.net) });
      }
      if (request.method !== 'POST') return h.reply(405, { erreur: 'méthode' });
      // Le téléphone : seulement « même réseau », « autre réseau » ou « on ne sait pas ».
      const text = await request.text();
      if (text.length > ASK_BODY_MAX) return h.reply(413, { erreur: 'taille' });
      let asked;
      try {
        asked = JSON.parse(text);
      } catch {
        return h.reply(400, { erreur: 'forme' });
      }
      const theirs = seen && asked && typeof asked === 'object' ? asked[seen.family === 4 ? 'a' : 'b'] : undefined;
      if (typeof theirs !== 'string' || !TOKEN_RE.test(theirs)) return h.reply(200, { same: null });
      let key;
      try {
        key = await serviceKey(env);
      } catch {
        key = undefined;
      }
      if (!key) return h.reply(200, { same: null });
      return h.reply(200, { same: sameToken(theirs, await tokenOf(key, seen.family, seen.net)) });
    },

    /** /api/q/<id> : les bornes et les pages d'avant (préversions 0.3.1-essai.19 à 24). Rien n'est écrit ni lu. */
    legacy(request) {
      if (request.method === 'GET') return h.reply(200, { same: null });
      if (request.method === 'PUT') return h.reply(410, { erreur: 'remplacée' });
      return h.reply(405, { erreur: 'méthode' });
    },
  };
}
