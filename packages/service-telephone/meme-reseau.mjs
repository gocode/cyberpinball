// « Même réseau ? » (19/12/2026, rapport -Owwrmu4_s : le QR de la télécommande affiché sept fois, aucun
// téléphone n'arrive, et personne ne dit pourquoi). Le QR de la borne mène d'abord à cette page,
// https://t.cyberpinball.com/q/<id>#k=<clé>&h=<ip>&p=<port> (public/q/index.html, q-page.js), qui compare
// l'adresse Internet publique du téléphone à celle de la borne :
// - la borne, tant qu'un QR est affiché, déclare son adresse publique : PUT /api/q/<id>, signé
//   (Ed25519, la clé de la borne qui donne son identifiant), daté, plus récent que la précédente. Le
//   service lit l'adresse de la borne dans la connexion elle-même (CF-Connecting-IP) : la borne ne la
//   connaît pas et ne l'envoie pas. Une déclaration par famille (IPv4, IPv6) : la borne en fait une de
//   chaque, le téléphone est comparé dans sa propre famille ;
// - le téléphone : GET /api/q/<id> rend { same: true | false | null } et rien d'autre, jamais l'adresse
//   de la borne : « true » même réseau, « false » autre réseau, « null » on ne sait pas (rien de
//   déclaré, ou rien dans la famille du téléphone). Seul « false » arrête le téléphone, et la page lui
//   laisse « Essayer quand même ».
//
// Ce que le service garde : le réseau de la borne (IPv4 entière, ou le préfixe /64 d'une IPv6) et deux
// dates, 90 secondes (un QR affiché que la borne renouvelle toutes les 30 s ; au-delà tout s'efface de
// lui-même). Jamais la clé du QR (elle reste dans le fragment de l'adresse, que le navigateur n'envoie
// pas), jamais l'adresse locale de la borne ni son port, jamais celle du téléphone, aucun journal.

export const SAME_PREFIX = 'cyberpinball:meme-reseau:v1\n';
/** Durée de vie d'une déclaration (KV n'accepte pas moins de 60 s). */
export const SAME_TTL_S = 90;
export const SAME_BODY_MAX = 512;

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

const key = (family, id) => `q${family}:${id}`;

/** `h` : les aides de worker.mjs (reply, ID, idOf, fromB64u, CLOCK_SKEW_MS). */
export function createSameNetwork(h) {
  /** Vérifie une déclaration : forme, identifiant tiré de la clé publique, signature, date, plus récente que `before`. */
  async function verify(id, payload, now, before) {
    if (!h.ID.test(id)) return { ok: false, status: 404 };
    if (!payload || typeof payload.b !== 'string' || typeof payload.s !== 'string' || payload.b.length > SAME_BODY_MAX) return { ok: false, status: 400 };
    let body;
    try {
      body = JSON.parse(payload.b);
    } catch {
      return { ok: false, status: 400 };
    }
    const pk = h.fromB64u(body?.pk, 32);
    const sig = h.fromB64u(payload.s, 64);
    if (body?.v !== 1 || body.id !== id || !pk || !sig || typeof body.t !== 'number') return { ok: false, status: 400 };
    if ((await h.idOf(pk)) !== id) return { ok: false, status: 403 };
    let good = false;
    try {
      const publicKey = await crypto.subtle.importKey('raw', pk, { name: 'Ed25519' }, false, ['verify']);
      good = await crypto.subtle.verify({ name: 'Ed25519' }, publicKey, sig, encoder.encode(SAME_PREFIX + payload.b));
    } catch {
      good = false;
    }
    if (!good) return { ok: false, status: 403 };
    if (Math.abs(body.t - now) > h.CLOCK_SKEW_MS) return { ok: false, status: 422 };
    if (before !== undefined && body.t <= before) return { ok: false, status: 409 };
    return { ok: true, body };
  }

  /** Ce qui est gardé pour cette famille, s'il est encore frais. */
  async function kept(env, family, id, now) {
    let record;
    try {
      record = JSON.parse((await env.ADRESSES.get(key(family, id))) ?? 'null');
    } catch {
      return undefined;
    }
    return record && typeof record.n === 'string' && typeof record.at === 'number' && now - record.at < SAME_TTL_S * 1000 ? record : undefined;
  }

  return {
    /** GET /api/q/<id> et PUT /api/q/<id>. */
    async api(request, env, id, now) {
      const seen = networkOf(request.headers.get('CF-Connecting-IP'));
      if (request.method === 'GET') {
        // Le téléphone : seulement « même réseau », « autre réseau » ou « on ne sait pas ».
        const record = seen ? await kept(env, seen.family, id, now) : undefined;
        return h.reply(200, { same: record && seen ? record.n === seen.net : null });
      }
      if (request.method !== 'PUT') return h.reply(405, { erreur: 'méthode' });
      if (!seen) return h.reply(400, { erreur: 'adresse' });
      if (env.LIMITE) {
        const { success } = await env.LIMITE.limit({ key: `meme-reseau:${request.headers.get('CF-Connecting-IP')}` });
        if (!success) return h.reply(429, { erreur: 'trop' });
      }
      const text = await request.text();
      if (text.length > SAME_BODY_MAX * 2) return h.reply(413, { erreur: 'taille' });
      let payload;
      try {
        payload = JSON.parse(text);
      } catch {
        return h.reply(400, { erreur: 'forme' });
      }
      const before = (await kept(env, seen.family, id, now))?.t;
      const checked = await verify(id, payload, now, before);
      if (!checked.ok) return h.reply(checked.status, { erreur: 'refusée' });
      await env.ADRESSES.put(key(seen.family, id), JSON.stringify({ n: seen.net, t: checked.body.t, at: now }), { expirationTtl: SAME_TTL_S });
      return h.reply(204);
    },
  };
}
