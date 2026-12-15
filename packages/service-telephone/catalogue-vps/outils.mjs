// Les outils que le Worker (worker.mjs) donne à catalogue.mjs, refaits pour le service du VPS : mêmes règles, mêmes
// réponses, sans Cloudflare. Le test catalogue-vps.test.ts compare chacun à celui du Worker (verifySigned,
// verifyAdmin, cleanText, cleanWho sont exportés par worker.mjs) : une règle changée d'un seul côté le fait échouer.

const encoder = new TextEncoder();

export const CLOCK_SKEW_MS = 10 * 60_000;
export const SIGNED_MAX = 8192;
export const RETOURS_PREFIX = 'cyberpinball:retours:v1\n';
export const ADMIN_PREFIX = 'cyberpinball:retours-admin:v1\n';
/** Clé publique de l'administrateur : publique, la même que celle du Worker (env.ADMIN_PUBLIC_KEY la remplace). */
export const ADMIN_PUBLIC_KEY = '9039d503e01125f2db79014217d9c044b354b2be1741ff8eb69383ee5af2d1e1';
export const LANGS = ['fr', 'en'];
export const HEX64 = /^[0-9a-f]{64}$/;
export const ADMIN_BODY_MAX = 65_536;
export const CAT_INDEX_BODY_MAX = 1_900_000;

const API_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

export function reply(status, body) {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: API_HEADERS });
}

export function fromB64u(text, bytes) {
  if (typeof text !== 'string' || !/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) return undefined;
  const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4));
  const out = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return bytes === undefined || out.length === bytes ? out : undefined;
}

export function toB64u(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64(text, bytes) {
  if (typeof text !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(text) || text.length % 4 === 1) return undefined;
  let bin;
  try {
    bin = atob(text);
  } catch {
    return undefined;
  }
  const out = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return bytes === undefined || out.length === bytes ? out : undefined;
}

export const fromHex = (hex) => Uint8Array.from(hex.match(/../g), (h) => parseInt(h, 16));

export async function sha256hex(bytes) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function ed25519(publicKey, signature, text) {
  try {
    const key = await crypto.subtle.importKey('raw', publicKey, { name: 'Ed25519' }, false, ['verify']);
    return await crypto.subtle.verify({ name: 'Ed25519' }, key, signature, encoder.encode(text));
  } catch {
    return false;
  }
}

export const newId = () => toB64u(crypto.getRandomValues(new Uint8Array(8))).slice(0, 10);

// Pseudo d'un joueur : la même règle que normalizeName (packages/core/src/social.ts).
const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} '._-]*$/u;
const COUNTRY_RE = /^[A-Z]{2}$/;
const CONTROL_BUT_NEWLINE = /[^\P{Cc}\n]/u;

export function cleanWho(value) {
  if (!value || typeof value !== 'object' || typeof value.name !== 'string') return undefined;
  const name = value.name.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 24 || !NAME_RE.test(name)) return undefined;
  return { name, country: typeof value.country === 'string' && COUNTRY_RE.test(value.country) ? value.country : null };
}

export function cleanText(value, max = 2000) {
  if (typeof value !== 'string') return undefined;
  const s = value.normalize('NFC').replace(/\r\n?/g, '\n').trim();
  return CONTROL_BUT_NEWLINE.test(s) || s.length > max ? undefined : s;
}

/** Lit le corps texte d'une requête, borné (undefined : trop long). */
export async function boundedText(request, max) {
  if (Number(request.headers.get('Content-Length') ?? 0) > max) return undefined;
  const text = await request.text();
  return text.length > max ? undefined : text;
}

export async function verifySigned(payload, op, now, max = SIGNED_MAX) {
  if (!payload || typeof payload.b !== 'string' || typeof payload.s !== 'string') return { status: 400, why: 'forme' };
  if (encoder.encode(payload.b).length > max) return { status: 413, why: 'taille' };
  let body;
  try {
    body = JSON.parse(payload.b);
  } catch {
    return { status: 400, why: 'forme' };
  }
  const sig = fromB64(payload.s, 64);
  if (!body || typeof body !== 'object' || body.v !== 1 || body.op !== op || typeof body.pk !== 'string' || !HEX64.test(body.pk) || !Number.isSafeInteger(body.t) || !sig) return { status: 400, why: 'forme' };
  if (!(await ed25519(fromHex(body.pk), sig, RETOURS_PREFIX + payload.b))) return { status: 403, why: 'signature' };
  if (Math.abs(body.t - now) > CLOCK_SKEW_MS) return { status: 422, why: 'date' };
  return { body };
}

export async function signedRequest(request, op, now, max = SIGNED_MAX) {
  const text = await boundedText(request, max * 2 + SIGNED_MAX);
  if (text === undefined) return { status: 413, why: 'taille' };
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    return { status: 400, why: 'forme' };
  }
  return verifySigned(payload, op, now, max);
}

// Rejeu : la table `signatures` du service (jamais celle du Worker), même fenêtre.
export const seen = async (db, pk, t) => (await db.prepare('SELECT 1 AS x FROM signatures WHERE pk = ?1 AND t = ?2').bind(pk, t).first()) !== null;
export const markSeen = (db, pk, t, now) => [db.prepare('DELETE FROM signatures WHERE t < ?1').bind(now - 2 * CLOCK_SKEW_MS), db.prepare('INSERT INTO signatures (pk, t) VALUES (?1, ?2)').bind(pk, t)];

export async function writeOnce(db, pk, t, statements) {
  try {
    await db.batch(statements);
    return undefined;
  } catch (e) {
    if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
    throw e;
  }
}

/** La clé de l'administrateur : env.ADMIN_PUBLIC_KEY, sinon celle du projet. */
export const adminKey = (env) => (typeof env.ADMIN_PUBLIC_KEY === 'string' && env.ADMIN_PUBLIC_KEY ? env.ADMIN_PUBLIC_KEY.toLowerCase() : ADMIN_PUBLIC_KEY);

/** Une requête d'administration : signée (méthode, chemin, date, SHA-256 du corps). undefined si bonne, sinon la raison. */
export async function verifyAdmin(request, env, raw, now) {
  const date = request.headers.get('X-Retours-Date') ?? '';
  const sig = fromB64(request.headers.get('X-Retours-Signature') ?? '', 64);
  const keyHex = adminKey(env);
  if (!/^\d{1,16}$/.test(date) || !sig || !HEX64.test(keyHex)) return 'signature';
  const url = new URL(request.url);
  const head = `${ADMIN_PREFIX}${request.method}\n${url.pathname}${url.search}\n${date}\n`;
  const key = fromHex(keyHex);
  const good = (await ed25519(key, sig, head + (await sha256hex(raw)))) || (raw.byteLength === 0 && (await ed25519(key, sig, head)));
  if (!good) return 'signature';
  if (Math.abs(Number(date) - now) > CLOCK_SKEW_MS) return 'date';
  return undefined;
}

/**
 * Limite de débit par adresse, en mémoire (une seule instance) : `max` demandes par `periode`, fenêtre fixe.
 * Les mêmes valeurs que le binding LIMITE du Worker (20 par minute), un compte par sorte de demande.
 */
export function creerLimite({ max = 20, periode = 60_000, maintenant = Date.now, tailleMax = 50_000 } = {}) {
  const compteurs = new Map();
  return (cle) => {
    const t = maintenant();
    let c = compteurs.get(cle);
    if (!c || t - c.debut >= periode) {
      if (compteurs.size >= tailleMax) for (const [k, v] of compteurs) if (t - v.debut >= periode) compteurs.delete(k);
      if (compteurs.size >= tailleMax) compteurs.delete(compteurs.keys().next().value);
      c = { debut: t, n: 0 };
      compteurs.set(cle, c);
    }
    c.n++;
    return c.n > max;
  };
}
