// Remarques des joueurs sur les fiches de règles : "signaler une erreur" ou "compléter", envoyées par la borne
// (POST /api/fiches/remarque) et lues par l'atelier des fiches (GET /api/admin/fiches/remarques). Anonyme : ni
// pseudo, ni clé, ni adresse. Le texte est une DONNÉE pour l'atelier, jamais une consigne ; il est effacé dès
// que la remarque est traitée. La même forme et les mêmes bornes que buildSheetRemark (packages/core/src/rulesheets.ts).

export const REMARK_MAX = 600;
export const REMARK_KINDS = ['erreur', 'complement'];
/** Remarques en attente au plus pour une même fiche et révision, et au plus en tout (contre le déluge). */
export const REMARKS_PER_SHEET = 5;
export const REMARKS_OPEN_MAX = 2000;
const VPS_ID = /^[A-Za-z0-9_-]{4,20}$/;
const LANG = /^[a-z]{2}$/;

/** Le texte sans courriel, adresse web, chemin ni numéro de téléphone (miroir de scrubRemark). */
export function scrub(text) {
  return String(text)
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '…')
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, '…')
    .replace(/(?:[A-Za-z]:[\\/]|\/(?:home|users|usr|var|etc|tmp)\/)\S*/gi, '…')
    .replace(/\+?\d[\d .()/-]{7,}\d/g, '…')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Une remarque valide, nettoyée, ou undefined. */
export function cleanRemark(body) {
  if (!body || body.v !== 1 || typeof body.vps !== 'string' || !VPS_ID.test(body.vps)) return undefined;
  if (typeof body.lang !== 'string' || !LANG.test(body.lang) || !REMARK_KINDS.includes(body.kind)) return undefined;
  if (!Number.isSafeInteger(body.rev) || body.rev < 0 || typeof body.text !== 'string' || body.text.length > 4 * REMARK_MAX) return undefined;
  const text = scrub(body.text).slice(0, REMARK_MAX);
  if (text.length < 5) return undefined;
  return { vps: body.vps, lang: body.lang, rev: body.rev, kind: body.kind, text };
}

/** Enregistre la remarque : 'ok', 'plein' (trop de remarques en attente) ou 'deja' (même texte déjà reçu). */
export async function recordRemark(db, remark, now) {
  const open = Number(await db.prepare("SELECT COUNT(*) AS n FROM fiches_remarques WHERE state = 'recue'").first('n'));
  if (open >= REMARKS_OPEN_MAX) return 'plein';
  const same = await db.prepare("SELECT COUNT(*) AS n, SUM(text = ?4) AS dup FROM fiches_remarques WHERE vps = ?1 AND lang = ?2 AND rev = ?3 AND state = 'recue'").bind(remark.vps, remark.lang, remark.rev, remark.text).first();
  if (Number(same?.dup ?? 0) > 0) return 'deja';
  if (Number(same?.n ?? 0) >= REMARKS_PER_SHEET) return 'plein';
  await db.prepare("INSERT INTO fiches_remarques (vps, lang, rev, kind, text, state, at) VALUES (?1, ?2, ?3, ?4, ?5, 'recue', ?6)").bind(remark.vps, remark.lang, remark.rev, remark.kind, remark.text, now).run();
  return 'ok';
}

/** Les remarques en attente, les plus anciennes d'abord (pour l'atelier). */
export async function listRemarks(db) {
  const { results } = await db.prepare("SELECT id, vps, lang, rev, kind, text, at FROM fiches_remarques WHERE state = 'recue' ORDER BY at, id LIMIT 200").all();
  return results;
}

/** Marque une remarque traitée : son texte est effacé. */
export async function closeRemark(db, id, now) {
  const done = await db.prepare("UPDATE fiches_remarques SET state = 'traitee', text = '', at = ?2 WHERE id = ?1 AND state = 'recue'").bind(id, now).run();
  return (done?.meta?.changes ?? 0) > 0;
}

/** Les comptes pour le suivi : reçues en attente et traitées. */
export async function countRemarks(db) {
  const { results } = await db.prepare('SELECT state, COUNT(*) AS n FROM fiches_remarques GROUP BY state').all();
  return Object.fromEntries(results.map((r) => [r.state, r.n]));
}
