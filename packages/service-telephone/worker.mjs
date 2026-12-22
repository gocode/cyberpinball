// Service de t.cyberpinball.com : un Worker Cloudflare qui fait trois choses distinctes.
//
// 1. L'adresse stable du téléphone (packages/core/src/remote-relay.ts) :
//    - garder, pour chaque borne, sa dernière déclaration (adresse locale chiffrée pour chacun de ses
//      téléphones gardés, signée par la borne) : PUT /api/b/<id> l'écrit, GET /api/b/<id> la rend ;
//    - servir la page du raccourci (/b/<id>, public/index.html et page.js), qui déchiffre l'adresse sur
//      le téléphone et y renvoie.
//    Il ne lit rien : sans la clé d'un téléphone, une déclaration est illisible. Il ne liste rien : une
//    borne ne se trouve que par son identifiant, l'empreinte de sa clé publique. Une écriture n'est
//    acceptée que signée par la clé dont l'empreinte est l'identifiant, datée à dix minutes près, et
//    plus récente que la précédente (rejeu refusé).
//
// 2. Les retours des joueurs (base D1 « RETOURS », schema.sql), en deux circuits :
//    - public : le tableau des propositions (bugs, améliorations, nouvelles fonctions) et leurs votes.
//      GET /api/propositions les liste ; POST /api/propositions en publie une tout de suite (pas de
//      validation préalable) ; POST /api/votes donne ou retire une voix. Chaque écriture est signée par
//      la clé Ed25519 de la borne (protocole v1, RETOURS_PREFIX), datée à dix minutes près, jamais
//      rejouée. Le service garde la clé publique de l'auteur et des votants, pour compter une voix par
//      borne et limiter les propositions par jour, mais ne la rend jamais dans une réponse. Sous chaque
//      proposition, un fil de réponses (commentaires.mjs) : GET et POST /api/commentaires. Le pseudo
//      et le pays du joueur (champ signé `who`, 18/11/2026) accompagnent une proposition ou un vote :
//      la liste nomme l'auteur, GET /api/soutiens?id=… nomme ceux qui la soutiennent. POST /api/noms
//      (une fois par jour) met à jour le pseudo d'une borne qui a déjà proposé ou voté : ses propositions
//      d'avant le 18/11/2026 sont ainsi nommées sans nouveau vote ;
//    - privé : les rapports chiffrés (POST /api/rapports), des boîtes scellées binaires « CPR1 » que
//      le service ne peut pas lire (seul l'administrateur a la clé) ; il ne garde que la boîte et sa
//      date, sans auteur, et seulement les plus récentes.
//    L'administrateur (requêtes /api/admin/…, signées par ADMIN_PUBLIC_KEY) masque, change le statut,
//    répond dans le fil, fusionne les doublons, et relève les rapports.
//    Dialogue sur un rapport (21/11/2026, packages/core/src/feedback-threads.ts) : chaque rapport porte,
//    scellé, l'identifiant d'un fil et une clé publique de réponse. L'administrateur dépose sa réponse,
//    scellée pour cette clé (POST /api/admin/fils/<fil>) ; la borne relève ses fils (POST /api/fils,
//    les identifiants dans le corps, jamais dans l'adresse). Le service ne garde que des boîtes « CPM1 »
//    qu'il ne peut pas lire, un an au plus ; le joueur répond par un nouveau rapport scellé.
//    Les réactions aux Nouveautés du front-end : GET /api/nouveautes rend les totaux de chaque
//    nouveauté (et la mienne si `pk` est donné) ; POST /api/nouveautes pose, change ou retire ma
//    réaction, signée comme un vote, une par borne et par nouveauté.
//
//    Fiches de règles en français (packages/core/src/rulesheets.ts) : POST /api/fiches enregistre une
//    demande anonyme (jeu, texte de règles de la table, noms et positions des éléments), regroupée par
//    jeu ; l'administrateur les liste, change leur état, et le texte reçu est effacé dès la fiche écrite.
//
// 3. Le relais des mises à jour (/maj/…, /telecharger) : pour une borne qui ne joint plus GitHub,
//    voir « Relais des mises à jour » plus bas.
//
// Il ne journalise ni adresse IP ni contenu : l'adresse IP ne sert que de clé à la limite d'écritures.
//
//    Chaque proposition se lit dans toutes les langues de l'interface : traduite par Workers AI à la
//    publication, puis comblée à la demande et chaque heure (voir « Traduction des propositions »).
//
// Liaisons (wrangler.toml) : ADRESSES (KV), ASSETS (public/), RETOURS (D1 ; sans elle, les routes
// des retours répondent 503), LIMITE (limite d'écritures par adresse IP, facultative), AI (Workers AI,
// facultative : sans elle, les propositions restent dans la langue de leur auteur).
// OBSERVATEUR_PUBLIC_KEY (variable, facultative) : clé publique Ed25519 (hexadécimal) de l'observateur du réseau des bornes,
// qui tourne sur le serveur et ne peut que poster des relevés (observateur.mjs). Sans elle, sa route refuse tout.
// ADMIN_PUBLIC_KEY (variable, facultative) : clé publique d'administration en hexadécimal, qui
// remplace la constante du même nom. Elle ne se règle que par le déploiement (wrangler.toml ou
// tableau de bord Cloudflare) : les essais s'en servent pour signer avec une clé de test.

import { creatorCatalogue } from './catalogue.mjs';
import { cleanRemark, closeRemark, listRemarks, recordRemark } from './fiches-remarques.mjs';
import { effacerChezCatalogue, renvoiCatalogue } from './catalogue-renvoi.mjs';
import { COMMENT_COLUMNS, commentThread } from './commentaires.mjs';
import { aggregateStats, checkBatch, checkLive, checkReleve, countryOf, dashboard, liveBoard, parcBoard, purgeStats, readArchiveAck, recordArchiveAck, recordBatch, recordLive, releveStatements, RESEAU_BODY_MAX, STATS_BODY_MAX, STATS_HW_FORMAT, STATS_HW_HEADER, STATS_LIVE_BODY_MAX, STATS_LIVE_LIST_BODY_MAX } from './statistiques.mjs';

import { createLigue } from './ligue.mjs';
import { createSameNetwork } from './meme-reseau.mjs';
import { observateurReseau, OBSERVATEUR_ROUTE } from './observateur.mjs';

export { COMMENTS_LIST_MAX, COMMENTS_PER_DAY } from './commentaires.mjs';

export const ID = /^[A-Za-z0-9_-]{22}$/;
/** Texte signé : ce préfixe, puis la déclaration. Le même que RELAY_SIGNED_PREFIX (remote-relay.ts). */
export const SIGNED_PREFIX = 'cyberpinball:adresse:v1\n';
export const CLOCK_SKEW_MS = 10 * 60_000;
export const TTL_S = 60 * 86_400;
export const BODY_MAX = 4096;
export const ENTRIES_MAX = 8;

const encoder = new TextEncoder();

function fromB64u(text, bytes) {
  if (typeof text !== 'string' || !/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) return undefined;
  const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4));
  const out = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return bytes === undefined || out.length === bytes ? out : undefined;
}

function toB64u(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Identifiant d'une borne : les 22 premiers caractères base64url du SHA-256 de sa clé publique. */
export async function idOf(publicKey) {
  return toB64u(new Uint8Array(await crypto.subtle.digest('SHA-256', publicKey))).slice(0, 22);
}

/**
 * Vérifie une déclaration (même règle que relayVerify, remote-relay.ts) : forme, identifiant tiré de
 * la clé publique, signature Ed25519, date. `before` : la date de la déclaration gardée, à dépasser.
 */
export async function verify(id, payload, now, before) {
  if (!ID.test(id)) return { ok: false, why: 'id' };
  if (!payload || typeof payload.b !== 'string' || typeof payload.s !== 'string' || payload.b.length > BODY_MAX) return { ok: false, why: 'forme' };
  let body;
  try {
    body = JSON.parse(payload.b);
  } catch {
    return { ok: false, why: 'forme' };
  }
  const pk = fromB64u(body?.pk, 32);
  const sig = fromB64u(payload.s, 64);
  if (body?.v !== 1 || body.id !== id || !pk || !sig || typeof body.t !== 'number' || !Array.isArray(body.e) || body.e.length > ENTRIES_MAX) return { ok: false, why: 'forme' };
  if (!body.e.every((x) => x && /^[A-Za-z0-9_-]{22}$/.test(x.f) && typeof x.c === 'string' && /^[A-Za-z0-9_-]{40,400}$/.test(x.c))) return { ok: false, why: 'forme' };
  if ((await idOf(pk)) !== id) return { ok: false, why: 'id' };
  let good = false;
  try {
    const key = await crypto.subtle.importKey('raw', pk, { name: 'Ed25519' }, false, ['verify']);
    good = await crypto.subtle.verify({ name: 'Ed25519' }, key, sig, encoder.encode(SIGNED_PREFIX + payload.b));
  } catch {
    good = false;
  }
  if (!good) return { ok: false, why: 'signature' };
  if (Math.abs(body.t - now) > CLOCK_SKEW_MS) return { ok: false, why: 'date' };
  if (before !== undefined && body.t <= before) return { ok: false, why: 'rejeu' };
  return { ok: true, body };
}

const API_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

/** En-têtes de la page du raccourci (les mêmes que public/_headers, que la page servie par le Worker ne reçoit pas). */
export const PAGE_HEADERS = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self' https://catalogue.cyberpinball.com; worker-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Cache-Control': 'no-cache',
};

function reply(status, body) {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: API_HEADERS });
}

/**
 * L'adresse stable d'une borne : une ligne de la table adresses_telephones (D1), qui expire après TTL_S.
 * KV n'est plus lu que pour une adresse enregistrée avant la migration (ADRESSES, retrait prévu le 2027-03-01 :
 * les bornes réenregistrent leur adresse au plus tard dans la semaine, et l'entrée KV expire d'elle-même) ; il n'y est plus rien écrit.
 */
async function keptAddress(env, id, now) {
  if (env.RETOURS) {
    const row = await env.RETOURS.prepare('SELECT b, s, vide FROM adresses_telephones WHERE id = ?1 AND expire > ?2').bind(id, now).first();
    if (row) return row.vide ? null : JSON.stringify({ b: row.b, s: row.s });
  }
  return (await env.ADRESSES?.get(id)) ?? null;
}

async function api(request, env, id, now) {
  if (request.method === 'GET') {
    const kept = await keptAddress(env, id, now);
    return kept ? new Response(kept, { status: 200, headers: API_HEADERS }) : reply(404, { erreur: 'inconnue' });
  }
  if (request.method !== 'PUT') return reply(405, { erreur: 'méthode' });
  if (!env.RETOURS) return reply(503, { erreur: 'indisponible' });
  // Une écriture par borne compte : les écritures d'une même adresse IP sont limitées (LIMITE).
  if (env.LIMITE) {
    const { success } = await env.LIMITE.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'inconnue' });
    if (!success) return reply(429, { erreur: 'trop' });
  }
  const text = await request.text();
  if (text.length > BODY_MAX * 2) return reply(413, { erreur: 'taille' });
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    return reply(400, { erreur: 'forme' });
  }
  // La dernière déclaration, même vide : elle garde la protection contre le rejeu.
  const row = await env.RETOURS.prepare('SELECT b FROM adresses_telephones WHERE id = ?1 AND expire > ?2').bind(id, now).first();
  const kept = row ? JSON.stringify({ b: row.b }) : await env.ADRESSES?.get(id);
  let before;
  try {
    before = kept ? JSON.parse(JSON.parse(kept).b).t : undefined;
  } catch {
    before = undefined;
  }
  const checked = await verify(id, payload, now, before);
  if (!checked.ok) return reply(checked.why === 'rejeu' ? 409 : checked.why === 'date' ? 422 : 403, { erreur: checked.why });
  // Plus aucun téléphone (tous oubliés, ou fonction coupée à la borne) : l'adresse n'est plus rendue (vide).
  await env.RETOURS.prepare(
    'INSERT INTO adresses_telephones (id, b, s, vide, expire) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(id) DO UPDATE SET b = excluded.b, s = excluded.s, vide = excluded.vide, expire = excluded.expire',
  )
    .bind(id, payload.b, payload.s, checked.body.e.length ? 0 : 1, now + TTL_S * 1000)
    .run();
  return reply(204);
}

// ─── Retours des joueurs ────────────────────────────────────────────────────────────────────────

/** Texte signé par une borne : ce préfixe, puis le champ `b` (JSON) de la requête. */
export const RETOURS_PREFIX = 'cyberpinball:retours:v1\n';
/** Texte signé par l'administrateur : ce préfixe, puis méthode, chemin, date et SHA-256 du corps. */
export const ADMIN_PREFIX = 'cyberpinball:retours-admin:v1\n';
/** Clé publique Ed25519 de l'administrateur (hexadécimal). env.ADMIN_PUBLIC_KEY la remplace s'il est réglé. */
export const ADMIN_PUBLIC_KEY = '9039d503e01125f2db79014217d9c044b354b2be1741ff8eb69383ee5af2d1e1';
export const KINDS = ['bug', 'improvement', 'feature'];
export const STATUSES = ['new', 'review', 'planned', 'progress', 'preview', 'done', 'declined'];
export const LANGS = ['fr', 'en'];
export const TITLE_MIN = 4;
export const TITLE_MAX = 90;
export const TEXT_MAX = 2000;
export const REPLY_MAX = 1000;
/** Taille d'un rapport chiffré, en octets. */
export const REPORT_MIN = 64;
export const REPORT_MAX = 1_900_000;
/** Rapports gardés : au-delà de ce nombre, ou de ce total d'octets, les plus anciens sont effacés. */
export const REPORTS_KEPT = 2000;
export const REPORTS_BYTES_MAX = 400_000_000;
export const PROPOSALS_PER_DAY = 5;
/** Identifiant d'un fil (THREAD_ID_RE, feedback-threads.ts). */
export const FIL = /^[A-Za-z0-9_-]{22}$/;
/** Réponse scellée de l'équipe, en octets (TEAM_REPLY_SEALED_MAX). */
export const TEAM_REPLY_MAX = 16_384;
/** Fils relevés en une requête (THREAD_POLL_MAX), réponses rendues au plus. */
export const FILS_MAX = 64;
export const REPLIES_LIST_MAX = 300;
/** Une réponse est gardée un an. */
export const REPLIES_KEPT_MS = 365 * 86_400_000;
/** Taille du texte signé `b` d'une borne, en octets UTF-8. */
export const SIGNED_MAX = 8192;
/** Propositions rendues par la liste publique. */
export const LIST_MAX = 500;
const ADMIN_BODY_MAX = 65_536;
/** Le sommaire du Catalogue porte la fiche de chaque création (16 Ko au plus). */
export const CAT_INDEX_BODY_MAX = 1_900_000;

// Demandes de fiches de règles (les mêmes bornes que rulesheets.ts).
export const SHEET_BODY_MAX = 200_000;
export const SHEET_TEXT_MAX = 40_000;
export const SHEET_ITEMS_MAX = 1500;
export const SHEET_GAMES_MAX = 4000;
/** Les jours gardés pour le suivi du relevé automatique, et les seaux de 16 bits qui estiment les bornes distinctes. */
const SHEET_DAYS_KEPT = 40;
const SHEET_BUCKETS = 65_536;
export const SHEET_STATES = ['demandee', 'redigee', 'relue', 'publiee'];
const VPS_ID = /^[A-Za-z0-9_-]{4,20}$/;
/** Soutiens nommés rendus au plus pour une proposition ; les autres se comptent. */
export const SUPPORTERS_MAX = 200;
/** Pseudo d'un joueur : la même règle que normalizeName (packages/core/src/social.ts). */
const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} '._-]*$/u;
const NAME_MIN = 2;
const NAME_MAX = 24;
const COUNTRY_RE = /^[A-Z]{2}$/;
const DAY_MS = 86_400_000;
const PID = /^[A-Za-z0-9_-]{10}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const CONTROL = /\p{Cc}/u;
const CONTROL_BUT_NEWLINE = /[^\P{Cc}\n]/u;

/** Base64 standard, par morceaux : un coffre de 900 ko ferait déborder la pile en un seul appel. */
function toB64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function fromB64(text, bytes) {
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

function fromHex(hex) {
  return Uint8Array.from(hex.match(/../g), (h) => parseInt(h, 16));
}

async function sha256hex(bytes) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function ed25519(publicKey, signature, text) {
  try {
    const key = await crypto.subtle.importKey('raw', publicKey, { name: 'Ed25519' }, false, ['verify']);
    return await crypto.subtle.verify({ name: 'Ed25519' }, key, signature, encoder.encode(text));
  } catch {
    return false;
  }
}

/** Identifiant d'une proposition ou d'un rapport : 10 caractères base64url aléatoires. */
function newId() {
  return toB64u(crypto.getRandomValues(new Uint8Array(8))).slice(0, 10);
}

/** Titre : espaces (retours à la ligne compris) réduits à un seul, bords ôtés ; aucun autre caractère de contrôle. */
export function cleanTitle(value) {
  if (typeof value !== 'string') return undefined;
  const s = value.normalize('NFC').replace(/\s+/g, ' ').trim();
  return CONTROL.test(s) || s.length < TITLE_MIN || s.length > TITLE_MAX ? undefined : s;
}

/** Le joueur d'une écriture signée (`who`) : pseudo valide et pays facultatif ; undefined sinon. */
export function cleanWho(value) {
  if (!value || typeof value !== 'object' || typeof value.name !== 'string') return undefined;
  const name = value.name.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (name.length < NAME_MIN || name.length > NAME_MAX || !NAME_RE.test(name)) return undefined;
  return { name, country: typeof value.country === 'string' && COUNTRY_RE.test(value.country) ? value.country : null };
}

/** Retient le pseudo et le pays signés d'une borne ; une écriture plus ancienne ne remplace pas la dernière. */
const noteWho = (db, pk, who, t) =>
  db
    .prepare('INSERT INTO noms_retours (pk, name, country, t) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (pk) DO UPDATE SET name = excluded.name, country = excluded.country, t = excluded.t WHERE excluded.t > noms_retours.t')
    .bind(pk, who.name, who.country, t);

/** Texte libre : retours à la ligne permis (\r\n ramené à \n), bords ôtés ; tout autre caractère de contrôle refusé. */
export function cleanText(value, max = TEXT_MAX) {
  if (typeof value !== 'string') return undefined;
  const s = value.normalize('NFC').replace(/\r\n?/g, '\n').trim();
  return CONTROL_BUT_NEWLINE.test(s) || s.length > max ? undefined : s;
}

/** Lit le corps texte d'une requête, borné (undefined : trop long). */
async function boundedText(request, max) {
  if (Number(request.headers.get('Content-Length') ?? 0) > max) return undefined;
  const text = await request.text();
  return text.length > max ? undefined : text;
}

/**
 * Vérifie une requête signée d'une borne : { b, s }, `b` le JSON { v: 1, op, pk, t, … }, `s` la
 * signature Ed25519 (base64) de RETOURS_PREFIX + b par `pk`. Rend { body } ou { status, why }.
 */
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

async function signedRequest(request, op, now, max = SIGNED_MAX) {
  // `b` est une chaîne JSON dans le JSON : ses guillemets échappés peuvent presque doubler sa taille.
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

// Rejeu : chaque (clé, date) acceptée est notée le temps où sa date reste admise (deux fois l'écart
// d'horloge), pour toutes les écritures signées, votes retirés compris.
const seen = async (db, pk, t) => (await db.prepare('SELECT 1 AS x FROM signatures WHERE pk = ?1 AND t = ?2').bind(pk, t).first()) !== null;
const markSeen = (db, pk, t, now) => [db.prepare('DELETE FROM signatures WHERE t < ?1').bind(now - 2 * CLOCK_SKEW_MS), db.prepare('INSERT INTO signatures (pk, t) VALUES (?1, ?2)').bind(pk, t)];

/** Écrit un lot ; s'il échoue parce que la même signature vient d'être notée, c'est un rejeu. */
async function writeOnce(db, pk, t, statements) {
  try {
    await db.batch(statements);
    return undefined;
  } catch (e) {
    if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
    throw e;
  }
}

/** Trop de demandes d'une même adresse. `sorte` : chaque sorte de demande a son propre compte. */
async function limited(request, env, sorte = 'retours') {
  if (!env.LIMITE) return false;
  const { success } = await env.LIMITE.limit({ key: `${sorte}:${request.headers.get('CF-Connecting-IP') ?? 'inconnue'}` });
  return !success;
}

const SELECT_PROPOSITIONS = `SELECT p.id, p.kind, p.title, p.text, p.lang, p.status, p.at, p.updated, p.hidden, p.merged_into,
  ${COMMENT_COLUMNS},
  (SELECT COUNT(*) FROM votes v WHERE v.proposition = p.id) AS n_votes,
  (SELECT COUNT(*) FROM propositions m WHERE m.merged_into = p.id) AS n_merged,
  (SELECT n.name FROM noms_retours n WHERE n.pk = p.author) AS author_name,
  (SELECT n.country FROM noms_retours n WHERE n.pk = p.author) AS author_country,
  p.author = ?1 AS is_mine,
  EXISTS (SELECT 1 FROM votes w WHERE w.proposition = p.id AND w.voter = ?1) AS has_voted
FROM propositions p`;

// ─── Traduction des propositions (Workers AI, liaison AI) ───────────────────────────────────────
//
// Chaque proposition se lit dans toutes les langues de l'interface (LANGS, la même liste que
// LANGUAGES de packages/core/src/i18n.ts, fixé par un essai). Le titre et la description sont
// traduits vers chaque langue autre que celle de l'auteur, chaque message du fil vers chaque langue
// autre que la sienne (devinée, sinon celle notée à l'envoi). Une fois, sur le service : à la
// publication, puis à la demande (la liste lue, une version manque ou n'est plus à jour) et chaque
// heure (cron) : les propositions d'avant cette fonction et les langues ajoutées plus tard se
// comblent d'elles-mêmes. Une traduction en échec (quota du jour, service indisponible) laisse la
// proposition publiée dans sa langue ; elle est retentée après TRANSLATE_RETRY_MS.

export const TRANSLATE_MODEL = '@cf/meta/m2m100-1.2b';
/** Une traduction en cours ou échouée n'est retentée qu'après ce délai. */
export const TRANSLATE_RETRY_MS = 30 * 60_000;
/** Appels au modèle au plus par passage : à la demande (en tâche de fond d'une requête) et par le cron. */
export const TRANSLATE_CALLS_ON_DEMAND = 24;
export const TRANSLATE_CALLS_CRON = 120;
/** Au-delà de ce nombre de lignes, une description est traduite d'un bloc. */
const TRANSLATE_LINES_MAX = 30;

/** Mots outils propres à chaque langue : de quoi deviner la langue d'un message. */
const LANG_WORDS = {
  fr: new Set('le la les des une est et pour pas dans que qui sur avec nous vous merci cette sera bien aussi mais plus ce du au aux'.split(' ')),
  en: new Set('the is and for not in that which with we you thanks thank this will be also but more it of to are has have'.split(' ')),
};

/** Langue d'un texte parmi LANGS, d'après ses mots outils ; undefined si rien ne tranche. */
export function guessLang(text) {
  const words = String(text ?? '').toLowerCase().split(/[^\p{L}']+/u).filter(Boolean);
  let best;
  let bestScore = 0;
  let tie = false;
  for (const lang of LANGS) {
    const set = LANG_WORDS[lang];
    if (!set) continue;
    const score = words.reduce((n, w) => n + (set.has(w) ? 1 : 0), 0);
    if (score > bestScore) [best, bestScore, tie] = [lang, score, false];
    else if (score === bestScore && score > 0) tie = true;
  }
  return bestScore >= 2 && !tie ? best : undefined;
}

/** Empreinte d'un texte traduit. */
const hashOf = async (text) => (await sha256hex(encoder.encode(text))).slice(0, 32);

/** Empreinte de l'original d'une proposition : change dès que le titre ou la description change. */
const sourceOf = (row) => hashOf(`${row.title}\0${row.text}\0`);

/** Traductions à jour d'une liste de propositions : Map id → { lang → { title, text? } }, et les manquantes. */
async function translationsOf(db, rows, now) {
  const ids = rows.map((r) => r.id);
  const stored = new Map();
  // Par paquets : une requête D1 admet un nombre borné de paramètres.
  for (let i = 0; i < ids.length; i += 90) {
    const part = ids.slice(i, i + 90);
    const { results } = await db.prepare(`SELECT proposition, lang, source, title, text, ok, at FROM traductions WHERE proposition IN (${part.map((_, j) => `?${j + 1}`).join(', ')})`).bind(...part).all();
    for (const t of results) stored.set(`${t.proposition}\n${t.lang}`, t);
  }
  const ready = new Map();
  const missing = [];
  for (const row of rows) {
    const source = await sourceOf(row);
    for (const lang of LANGS) {
      if (lang === row.lang) continue;
      const t = stored.get(`${row.id}\n${lang}`);
      if (t && t.source === source && t.ok) {
        const out = { title: t.title };
        if (row.text) out.text = t.text ?? '';
        (ready.get(row.id) ?? ready.set(row.id, {}).get(row.id))[lang] = out;
      } else if (!t || t.source !== source || now - t.at >= TRANSLATE_RETRY_MS) missing.push({ row, lang, source });
    }
  }
  return { ready, missing };
}

/** Un texte traduit par le modèle ; lève une erreur si le service ne rend rien d'utilisable. */
async function translateText(env, text, from, to) {
  const out = await env.AI.run(TRANSLATE_MODEL, { text, source_lang: from, target_lang: to });
  const result = typeof out?.translated_text === 'string' ? out.translated_text.trim() : '';
  if (!result) throw new Error('traduction vide');
  return result;
}

/** Une description, ligne par ligne (les retours à la ligne restent), d'un bloc si elle en a trop. */
async function translateLines(env, text, from, to, spend) {
  const lines = text.split('\n');
  if (lines.length > TRANSLATE_LINES_MAX) {
    spend(1);
    return translateText(env, text, from, to);
  }
  const out = [];
  for (const line of lines) {
    if (!line.trim()) out.push('');
    else {
      spend(1);
      out.push(await translateText(env, line, from, to));
    }
  }
  return out.join('\n');
}

/** Ramène un texte traduit aux règles d'une proposition (longueur, caractères de contrôle). */
function fitTitle(text) {
  const s = text.normalize('NFC').replace(/\p{Cc}/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX).trim();
  return s.length >= TITLE_MIN ? s : undefined;
}
const fitText = (text, max) => text.normalize('NFC').replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n]/gu, ' ').trim().slice(0, max);

/**
 * Comble les traductions manquantes, au plus `calls` appels au modèle. Chaque version est d'abord
 * réservée (ok = 0, datée) : une autre requête ne la refait pas pendant TRANSLATE_RETRY_MS, et un
 * échec attend autant avant d'être retenté. Au premier échec (quota du jour, panne), le passage
 * s'arrête : les suivantes attendront le prochain.
 */
export async function fillTranslations(env, now, { ids, calls = TRANSLATE_CALLS_ON_DEMAND } = {}) {
  const db = env.RETOURS;
  if (!db || !env.AI?.run) return { done: 0, failed: 0 };
  const where = ids?.length ? `p.id IN (${ids.map((_, i) => `?${i + 1}`).join(', ')})` : 'p.hidden = 0 AND p.merged_into IS NULL';
  const { results } = await db.prepare(`SELECT p.id, p.title, p.text, p.lang FROM propositions p WHERE ${where} ORDER BY p.at DESC LIMIT ${LIST_MAX}`).bind(...(ids ?? [])).all();
  const { missing } = await translationsOf(db, results, now);
  let budget = calls;
  let done = 0;
  for (const job of missing) {
    // Appels de cette version : le titre, chaque ligne non vide de la description.
    const lines = job.row.text ? Math.min(job.row.text.split('\n').filter((l) => l.trim()).length, TRANSLATE_LINES_MAX + 1) : 0;
    if (1 + lines > budget) break;
    const claim = 'INSERT INTO traductions (proposition, lang, source, ok, at) VALUES (?1, ?2, ?3, 0, ?4) ON CONFLICT (proposition, lang) DO UPDATE SET source = excluded.source, title = NULL, text = NULL, ok = 0, at = excluded.at';
    await db.prepare(claim).bind(job.row.id, job.lang, job.source, now).run();
    try {
      const spend = (n) => (budget -= n);
      spend(1);
      const title = fitTitle(await translateText(env, job.row.title, job.row.lang, job.lang));
      if (!title) throw new Error('titre traduit trop court');
      const text = job.row.text ? fitText(await translateLines(env, job.row.text, job.row.lang, job.lang, spend), TEXT_MAX) : '';
      // Seulement si l'original n'a pas changé pendant la traduction.
      await db
        .prepare('UPDATE traductions SET title = ?4, text = ?5, ok = 1, at = ?6 WHERE proposition = ?1 AND lang = ?2 AND source = ?3')
        .bind(job.row.id, job.lang, job.source, title, text, now)
        .run();
      done++;
    } catch {
      // Rien n'est journalisé (le message pourrait citer le texte) : la réservation datée vaut échec.
      return { done, failed: 1 };
    }
  }
  const comments = await thread.fill(env, now, { ids, budget });
  return { done: done + comments.done, failed: comments.failed };
}

/** Lance une tâche après la réponse (ctx.waitUntil) ; sans contexte d'exécution (essais), l'attend. */
async function inBackground(ctx, task) {
  const safe = task.catch(() => undefined);
  if (typeof ctx?.waitUntil === 'function') ctx.waitUntil(safe);
  else await safe;
}

/** Une proposition telle que rendue : le pseudo de l'auteur s'il est connu, jamais sa clé ni celles des votants. */
function present(row, { admin = false, pk, translations } = {}) {
  const out = { id: row.id, kind: row.kind, title: row.title, text: row.text, lang: row.lang, votes: row.n_votes, status: row.status, at: row.at, updated: row.updated };
  // `reply` : le dernier message visible de l'équipe (ce que lisent les bornes d'avant le fil).
  if (row.reply) {
    out.reply = row.reply;
    const replyLang = thread.langOf({ text: row.reply, lang: row.reply_hint });
    if (replyLang !== row.lang) out.reply_lang = replyLang;
  }
  if (row.n_comments) out.comments = row.n_comments;
  if (translations && Object.keys(translations).length) out.translations = translations;
  out.merged = row.n_merged;
  if (row.author_name) out.author = row.author_country ? { name: row.author_name, country: row.author_country } : { name: row.author_name };
  if (pk) {
    out.mine = !!row.is_mine;
    out.voted = !!row.has_voted;
  }
  if (admin) {
    out.hidden = !!row.hidden;
    out.merged_into = row.merged_into ?? null;
    // Le dernier message du fil vient d'un joueur : il attend peut-être une réponse.
    if (row.is_waiting) out.waiting = true;
  }
  return out;
}

/** Des propositions telles que rendues, avec leurs traductions à jour ; `missing` : ce qui reste à traduire. */
async function presentAll(db, rows, now, options) {
  const { ready, missing } = await translationsOf(db, rows, now);
  const answers = await thread.translationsOf(db, rows.filter((r) => r.reply).map((r) => ({ id: r.reply_id, text: r.reply, lang: r.reply_hint })), now);
  const propositions = rows.map((r) => {
    const translations = { ...ready.get(r.id) };
    for (const [lang, text] of Object.entries(answers.ready.get(r.reply_id) ?? {})) translations[lang] = { ...translations[lang], reply: text };
    return present(r, { ...options, translations });
  });
  return { propositions, missing: missing.length + answers.missing.length };
}

async function listPropositions(env, url, now, ctx) {
  const asked = url.searchParams.get('pk');
  const pk = asked && HEX64.test(asked) ? asked : undefined;
  const { results } = await env.RETOURS.prepare(`${SELECT_PROPOSITIONS} WHERE p.hidden = 0 AND p.merged_into IS NULL ORDER BY n_votes DESC, p.at DESC LIMIT ?2`).bind(pk ?? '', LIST_MAX).all();
  const { propositions, missing } = await presentAll(env.RETOURS, results, now, { pk });
  const answer = reply(200, { propositions });
  // Une version manque ou n'est plus à jour : comblée après la réponse, lue à la prochaine liste.
  if (missing && env.AI) await inBackground(ctx, fillTranslations(env, now));
  return answer;
}

async function propose(request, env, now, ctx) {
  if (await limited(request, env)) return reply(429, { erreur: 'trop' });
  const checked = await signedRequest(request, 'propose', now);
  if (!checked.body) return reply(checked.status, { erreur: checked.why });
  const { pk, t } = checked.body;
  const kind = KINDS.includes(checked.body.kind) ? checked.body.kind : undefined;
  const lang = LANGS.includes(checked.body.lang) ? checked.body.lang : undefined;
  const title = cleanTitle(checked.body.title);
  const text = checked.body.text === undefined ? '' : cleanText(checked.body.text);
  if (!kind || !lang || title === undefined || text === undefined) return reply(400, { erreur: 'forme' });
  const who = cleanWho(checked.body.who);
  const db = env.RETOURS;
  if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
  const count = await db.prepare('SELECT COUNT(*) AS n FROM propositions WHERE author = ?1 AND at > ?2').bind(pk, now - DAY_MS).first('n');
  if (count >= PROPOSALS_PER_DAY) return reply(429, { erreur: 'quota' });
  const id = newId();
  // L'auteur vote pour sa proposition, dans la même transaction.
  const refused = await writeOnce(db, pk, t, [
    ...markSeen(db, pk, t, now),
    db.prepare('INSERT INTO propositions (id, kind, title, text, lang, author, t, at, updated) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)').bind(id, kind, title, text, lang, pk, t, now),
    db.prepare('INSERT INTO votes (proposition, voter, at) VALUES (?1, ?2, ?3)').bind(id, pk, t),
    ...(who ? [noteWho(db, pk, who, t)] : []),
  ]);
  if (refused) return refused;
  // Traduite tout de suite vers les autres langues, après la réponse : la publication n'attend pas.
  if (env.AI) await inBackground(ctx, fillTranslations(env, now, { ids: [id] }));
  return reply(201, { id });
}

/** La proposition visible qui reçoit les voix de `id` : elle-même, ou celle où elle a été fusionnée. */
async function resolveVisible(db, id) {
  for (let hops = 0; hops < 8; hops++) {
    const row = await db.prepare('SELECT id, hidden, merged_into FROM propositions WHERE id = ?1').bind(id).first();
    if (!row || row.hidden) return undefined;
    if (!row.merged_into) return row.id;
    id = row.merged_into;
  }
  return undefined;
}

async function vote(request, env, now) {
  if (await limited(request, env)) return reply(429, { erreur: 'trop' });
  const checked = await signedRequest(request, 'vote', now);
  if (!checked.body) return reply(checked.status, { erreur: checked.why });
  const { pk, t, id, on } = checked.body;
  if (typeof id !== 'string' || !PID.test(id) || typeof on !== 'boolean') return reply(400, { erreur: 'forme' });
  const who = on ? cleanWho(checked.body.who) : undefined;
  const db = env.RETOURS;
  const target = await resolveVisible(db, id);
  if (!target) return reply(404, { erreur: 'inconnue' });
  if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
  const last = await db.prepare('SELECT at FROM votes WHERE proposition = ?1 AND voter = ?2').bind(target, pk).first('at');
  if (last !== null && last !== undefined && t <= last) return reply(409, { erreur: 'rejeu' });
  const refused = await writeOnce(db, pk, t, [
    ...markSeen(db, pk, t, now),
    on
      ? db.prepare('INSERT INTO votes (proposition, voter, at) VALUES (?1, ?2, ?3) ON CONFLICT (proposition, voter) DO UPDATE SET at = excluded.at').bind(target, pk, t)
      : db.prepare('DELETE FROM votes WHERE proposition = ?1 AND voter = ?2').bind(target, pk),
    ...(who ? [noteWho(db, pk, who, t)] : []),
  ]);
  if (refused) return refused;
  const votes = await db.prepare('SELECT COUNT(*) AS n FROM votes WHERE proposition = ?1').bind(target).first('n');
  return reply(200, { id: target, votes, voted: on });
}

/**
 * Ceux qui soutiennent une proposition, l'auteur à part : les pseudos connus (vote le plus récent
 * d'abord, SUPPORTERS_MAX au plus) et le nombre des autres (votes donnés sans pseudo, avant le
 * 18/11/2026, ou au-delà de la limite). Jamais de clé. Public : seulement une proposition visible ;
 * l'administrateur voit aussi les masquées et les fusionnées.
 */
async function supporters(db, id, { admin = false } = {}) {
  const row = await db.prepare('SELECT id, author, hidden, merged_into FROM propositions WHERE id = ?1').bind(id).first();
  if (!row || (!admin && (row.hidden || row.merged_into))) return reply(404, { erreur: 'inconnue' });
  const total = await db.prepare('SELECT COUNT(*) AS n FROM votes WHERE proposition = ?1 AND voter != ?2').bind(id, row.author).first('n');
  const { results } = await db
    .prepare('SELECT n.name, n.country FROM votes v JOIN noms_retours n ON n.pk = v.voter WHERE v.proposition = ?1 AND v.voter != ?2 ORDER BY v.at DESC LIMIT ?3')
    .bind(id, row.author, SUPPORTERS_MAX)
    .all();
  const people = results.map((r) => (r.country ? { name: r.name, country: r.country } : { name: r.name }));
  return reply(200, { id, soutiens: people, autres: Math.max(0, (total ?? 0) - people.length) });
}

async function listSupporters(env, url) {
  const id = url.searchParams.get('id') ?? '';
  return PID.test(id) ? supporters(env.RETOURS, id) : reply(400, { erreur: 'forme' });
}

/**
 * Le pseudo signé d'une borne qui a déjà proposé, voté ou répondu (op « name ») : retenu pour nommer
 * ses propositions, ses votes et ses messages passés. Une borne inconnue du tableau n'est pas inscrite (204, rien gardé).
 */
async function rename(request, env, now) {
  if (await limited(request, env)) return reply(429, { erreur: 'trop' });
  const checked = await signedRequest(request, 'name', now);
  if (!checked.body) return reply(checked.status, { erreur: checked.why });
  const { pk, t } = checked.body;
  const who = cleanWho(checked.body.who);
  if (!who) return reply(400, { erreur: 'forme' });
  const db = env.RETOURS;
  if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
  const known = await db.prepare('SELECT EXISTS (SELECT 1 FROM votes WHERE voter = ?1) OR EXISTS (SELECT 1 FROM propositions WHERE author = ?1) OR EXISTS (SELECT 1 FROM commentaires WHERE author = ?1) AS k').bind(pk).first('k');
  if (!known) return new Response(null, { status: 204, headers: API_HEADERS });
  const refused = await writeOnce(db, pk, t, [...markSeen(db, pk, t, now), noteWho(db, pk, who, t)]);
  return refused ?? reply(200, { nom: who.name });
}

/**
 * Compte supprimé par son joueur (RGPD, droit à l'effacement) : ses propositions (et les votes qu'elles
 * avaient), ses votes et ses messages partent. Une proposition d'un autre fusionnée dans l'une des siennes redevient
 * visible seule. Signée par la clé effacée, comme un vote.
 */
async function forget(request, env, now) {
  if (await limited(request, env)) return reply(429, { erreur: 'trop' });
  const sent = request.clone();
  const checked = await signedRequest(request, 'forget', now);
  if (!checked.body) return reply(checked.status, { erreur: checked.why });
  const { pk, t } = checked.body;
  const db = env.RETOURS;
  if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
  // Le registre du Catalogue sur le VPS efface aussi ce que la borne y a laissé : avant l'écriture d'ici (sinon la borne ne pourrait pas réessayer).
  const away = await effacerChezCatalogue(env, await sent.text());
  if (away) return away;
  const propositions = await db.prepare('SELECT COUNT(*) AS n FROM propositions WHERE author = ?1').bind(pk).first('n');
  const refused = await writeOnce(db, pk, t, [
    ...markSeen(db, pk, t, now),
    db.prepare('UPDATE propositions SET merged_into = NULL WHERE merged_into IN (SELECT id FROM propositions WHERE author = ?1)').bind(pk),
    ...thread.forgotten(db, pk),
    ...ligue.forgotten(db, pk),
    ...(await catalogue.forgotten(db, pk, checked.body.createur, now)),
    db.prepare('DELETE FROM votes WHERE proposition IN (SELECT id FROM propositions WHERE author = ?1)').bind(pk),
    db.prepare('DELETE FROM traductions WHERE proposition IN (SELECT id FROM propositions WHERE author = ?1)').bind(pk),
    db.prepare('DELETE FROM propositions WHERE author = ?1').bind(pk),
    db.prepare('DELETE FROM votes WHERE voter = ?1').bind(pk),
    db.prepare('DELETE FROM reactions_nouveautes WHERE voter = ?1').bind(pk),
    db.prepare('DELETE FROM noms_retours WHERE pk = ?1').bind(pk),
    // Le coffre du compte et son mot de passe (routes /api/coffre…) partent avec lui.
    db.prepare('DELETE FROM coffres WHERE pk = ?1').bind(pk),
    db.prepare('DELETE FROM coffres_mdp WHERE pk = ?1').bind(pk),
  ]);
  if (refused) return refused;
  return reply(200, { propositions: propositions ?? 0 });
}

// ─── Réactions aux Nouveautés ───────────────────────────────────────────────────────────────────

/** Les sept réactions, dans l'ordre (le même que REACTIONS, packages/core/src/reactions.ts). */
export const NEWS_REACTIONS = ['like', 'love', 'care', 'haha', 'wow', 'sad', 'angry'];
/** Identifiant d'une nouveauté (news.ts) : minuscules, chiffres, tirets. */
export const NEWS_ITEM = /^[a-z0-9-]{2,40}$/;
/** Nouveautés rendues au plus (les plus récentes ont les identifiants que la borne connaît). */
export const NEWS_ITEMS_MAX = 100;

/** Les totaux de chaque nouveauté, et ma réaction si `pk` est donné : jamais une clé. */
async function listNewsReactions(env, url) {
  const asked = url.searchParams.get('pk');
  const pk = asked && HEX64.test(asked) ? asked : '';
  const { results } = await env.RETOURS.prepare('SELECT item, kind, COUNT(*) AS n, SUM(voter = ?1) AS mine FROM reactions_nouveautes GROUP BY item, kind ORDER BY item LIMIT ?2').bind(pk, NEWS_ITEMS_MAX * NEWS_REACTIONS.length).all();
  const reactions = {};
  for (const r of results) {
    const one = (reactions[r.item] ??= { counts: {} });
    one.counts[r.kind] = r.n;
    if (pk && r.mine) one.mine = r.kind;
  }
  return reply(200, { reactions });
}

async function totalsOf(db, item) {
  const { results } = await db.prepare('SELECT kind, COUNT(*) AS n FROM reactions_nouveautes WHERE item = ?1 GROUP BY kind').bind(item).all();
  return Object.fromEntries(results.map((r) => [r.kind, r.n]));
}

/** Pose, change ou retire (kind: null) ma réaction à une nouveauté : signée, une par borne, jamais rejouée. */
async function reactNews(request, env, now) {
  if (await limited(request, env)) return reply(429, { erreur: 'trop' });
  const checked = await signedRequest(request, 'news-react', now);
  if (!checked.body) return reply(checked.status, { erreur: checked.why });
  const { pk, t, item, kind } = checked.body;
  if (typeof item !== 'string' || !NEWS_ITEM.test(item) || (kind !== null && !NEWS_REACTIONS.includes(kind))) return reply(400, { erreur: 'forme' });
  const db = env.RETOURS;
  if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
  const last = await db.prepare('SELECT at FROM reactions_nouveautes WHERE item = ?1 AND voter = ?2').bind(item, pk).first('at');
  if (last !== null && last !== undefined && t <= last) return reply(409, { erreur: 'rejeu' });
  const refused = await writeOnce(db, pk, t, [
    ...markSeen(db, pk, t, now),
    kind
      ? db.prepare('INSERT INTO reactions_nouveautes (item, voter, kind, at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (item, voter) DO UPDATE SET kind = excluded.kind, at = excluded.at').bind(item, pk, kind, t)
      : db.prepare('DELETE FROM reactions_nouveautes WHERE item = ?1 AND voter = ?2').bind(item, pk),
  ]);
  if (refused) return refused;
  return reply(200, { item, counts: await totalsOf(db, item), ...(kind ? { mine: kind } : {}) });
}

async function report(request, env, now) {
  if (await limited(request, env)) return reply(429, { erreur: 'trop' });
  if (Number(request.headers.get('Content-Length') ?? 0) > REPORT_MAX) return reply(413, { erreur: 'taille' });
  const data = await request.arrayBuffer();
  if (data.byteLength > REPORT_MAX) return reply(413, { erreur: 'taille' });
  const head = new Uint8Array(data, 0, Math.min(4, data.byteLength));
  if (data.byteLength < REPORT_MIN || String.fromCharCode(...head) !== 'CPR1') return reply(400, { erreur: 'forme' });
  const db = env.RETOURS;
  const id = newId();
  // Les plus anciens partent au-delà de REPORTS_KEPT rapports ou de REPORTS_BYTES_MAX octets en tout.
  await db.batch([
    db.prepare('INSERT INTO rapports (id, at, size, data) VALUES (?1, ?2, ?3, ?4)').bind(id, now, data.byteLength, data),
    db
      .prepare('DELETE FROM rapports WHERE id IN (SELECT id FROM (SELECT id, ROW_NUMBER() OVER w AS n, SUM(size) OVER w AS total FROM rapports WINDOW w AS (ORDER BY at DESC, rowid DESC)) WHERE n > ?1 OR total > ?2)')
      .bind(REPORTS_KEPT, REPORTS_BYTES_MAX),
  ]);
  return reply(201, { id });
}

const shortText = (v, max) => typeof v === 'string' && v.length <= max;

/** Une demande de fiche bien formée (SheetRequest de rulesheets.ts), sinon undefined. */
export function cleanSheetRequest(body) {
  if (!body || body.v !== 1 || typeof body.vps !== 'string' || !VPS_ID.test(body.vps)) return undefined;
  if (!shortText(body.name, 120) || !body.name.trim() || !shortText(body.version, 40) || !shortText(body.text, SHEET_TEXT_MAX)) return undefined;
  if (!Array.isArray(body.items) || body.items.length > SHEET_ITEMS_MAX) return undefined;
  const items = [];
  for (const i of body.items) {
    if (!i || !shortText(i.n, 60) || !shortText(i.t, 12) || !Number.isSafeInteger(i.x) || !Number.isSafeInteger(i.y)) return undefined;
    items.push({ n: i.n, t: i.t, x: i.x, y: i.y });
  }
  const size = Array.isArray(body.size) && body.size.length === 2 && body.size.every((n) => Number.isSafeInteger(n) && n > 0 && n < 100_000) ? body.size : [0, 0];
  return { vps: body.vps, name: body.name.trim(), version: body.version, text: body.text, items, width: size[0], height: size[1], auto: body.auto === true };
}

/** Le jour (UTC, AAAA-MM-JJ) d'un instant. */
const sheetDay = (now) => new Date(now).toISOString().slice(0, 10);

/**
 * Le suivi du jour, sans rien qui dise qui : un compte, et pour le relevé automatique un seau de 16 bits tiré d'une
 * empreinte de l'adresse salée du jour (qui change chaque jour et ne se garde pas). Jamais bloquant pour la demande.
 */
async function noteSheetDay(env, request, body, now, created) {
  try {
    const db = env.RETOURS;
    const jour = sheetDay(now);
    const first = await db
      .prepare('INSERT INTO fiches_jours (jour, demandes, auto, nouvelles) VALUES (?1, 1, ?2, ?3) ON CONFLICT (jour) DO UPDATE SET demandes = demandes + 1, auto = auto + ?2, nouvelles = nouvelles + ?3 RETURNING demandes')
      .bind(jour, body.auto ? 1 : 0, created ? 1 : 0)
      .first('demandes');
    if (body.auto) {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${jour}|${request.headers.get('CF-Connecting-IP') ?? 'inconnue'}|fiches`));
      const view = new DataView(digest);
      await db.prepare('INSERT OR IGNORE INTO fiches_bornes (jour, seau) VALUES (?1, ?2)').bind(jour, view.getUint16(0)).run();
    }
    if (Number(first) === 1) {
      const old = sheetDay(now - SHEET_DAYS_KEPT * 86_400_000);
      await db.prepare('DELETE FROM fiches_jours WHERE jour < ?1').bind(old).run();
      await db.prepare('DELETE FROM fiches_bornes WHERE jour < ?1').bind(old).run();
    }
  } catch {
    /* le suivi ne doit jamais faire échouer une demande */
  }
}

/** Les 30 derniers jours : demandes, envois automatiques, jeux nouveaux, bornes distinctes estimées (comptage linéaire). */
async function sheetDays(db) {
  const { results } = await db.prepare('SELECT j.jour, j.demandes, j.auto, j.nouvelles, (SELECT COUNT(*) FROM fiches_bornes b WHERE b.jour = j.jour) AS seaux FROM fiches_jours j ORDER BY j.jour DESC LIMIT 30').all();
  return results.map((r) => ({
    jour: r.jour,
    demandes: r.demandes,
    auto: r.auto,
    nouvelles: r.nouvelles,
    bornes: r.seaux >= SHEET_BUCKETS ? SHEET_BUCKETS : Math.round(-SHEET_BUCKETS * Math.log(1 - r.seaux / SHEET_BUCKETS)),
  }));
}

/**
 * Demande de fiche, anonyme : { v, vps, name, version, text, size, items }. Une ligne par jeu : les
 * demandes suivantes comptent ; la matière la plus riche est gardée tant que la fiche n'est pas écrite.
 */
async function requestSheet(request, env, now) {
  if (await limited(request, env)) return reply(429, { erreur: 'trop' });
  const text = await boundedText(request, SHEET_BODY_MAX);
  if (text === undefined) return reply(413, { erreur: 'taille' });
  let body;
  try {
    body = cleanSheetRequest(JSON.parse(text));
  } catch {
    body = undefined;
  }
  if (!body) return reply(400, { erreur: 'forme' });
  // Le relevé automatique a sa propre limite par adresse : un joueur qui demande à la main n'en pâtit pas.
  if (body.auto && (await limited(request, env, 'fiches-auto'))) return reply(429, { erreur: 'trop' });
  const db = env.RETOURS;
  const mine = body.auto ? 0 : 1;
  const row = await db.prepare('SELECT state, text, items FROM fiches_demandes WHERE vps = ?1').bind(body.vps).first();
  if (!row) {
    if (Number(await db.prepare('SELECT COUNT(*) AS n FROM fiches_demandes').first('n')) >= SHEET_GAMES_MAX) return reply(429, { erreur: 'plein' });
    await db
      .prepare("INSERT INTO fiches_demandes (vps, name, version, count, auto, text, items, width, height, at, updated) VALUES (?1, ?2, ?3, ?9, ?10, ?4, ?5, ?6, ?7, ?8, ?8) ON CONFLICT (vps) DO UPDATE SET count = count + ?9, auto = auto + ?10, updated = excluded.updated")
      .bind(body.vps, body.name, body.version, body.text, JSON.stringify(body.items), body.width, body.height, now, mine, 1 - mine)
      .run();
    await noteSheetDay(env, request, body, now, true);
    return reply(201, { state: 'demandee' });
  }
  const richer = row.state === 'demandee' && body.text.length > row.text.length;
  await (richer
    ? db.prepare('UPDATE fiches_demandes SET count = count + ?9, auto = auto + ?10, updated = ?2, name = ?3, version = ?4, text = ?5, items = ?6, width = ?7, height = ?8 WHERE vps = ?1').bind(body.vps, now, body.name, body.version, body.text, JSON.stringify(body.items), body.width, body.height, mine, 1 - mine)
    : db.prepare('UPDATE fiches_demandes SET count = count + ?3, auto = auto + ?4, updated = ?2 WHERE vps = ?1').bind(body.vps, now, mine, 1 - mine)
  ).run();
  await noteSheetDay(env, request, body, now, false);
  return reply(200, { state: row.state });
}

/** Remarque d'un joueur sur une fiche (voir fiches-remarques.mjs) : anonyme, limitée, texte nettoyé. */
async function remarkSheet(request, env, now) {
  if (await limited(request, env, 'fiches-remarque')) return reply(429, { erreur: 'trop' });
  const text = await boundedText(request, 8192);
  if (text === undefined) return reply(413, { erreur: 'taille' });
  let remark;
  try {
    remark = cleanRemark(JSON.parse(text));
  } catch {
    remark = undefined;
  }
  if (!remark) return reply(400, { erreur: 'forme' });
  const result = await recordRemark(env.RETOURS, remark, now);
  return result === 'plein' ? reply(429, { erreur: 'plein' }) : reply(result === 'ok' ? 201 : 200, { etat: result });
}

/** Administration : GET /api/admin/fiches/remarques (en attente), POST …/remarques/<id> (traitée : le texte est effacé). */
async function adminRemarks(env, method, id, date, now) {
  const db = env.RETOURS;
  if (id === undefined) return method === 'GET' ? reply(200, { remarques: await listRemarks(db) }) : reply(405, { erreur: 'méthode' });
  if (method !== 'POST') return reply(405, { erreur: 'méthode' });
  const refused = await writeOnce(db, 'admin', date, [...markSeen(db, 'admin', date, now)]);
  if (refused) return refused;
  return (await closeRemark(db, Number(id), now)) ? reply(200, { id: Number(id), etat: 'traitee' }) : reply(404, { erreur: 'inconnue' });
}

const sheetRow = (r) => ({ vps: r.vps, name: r.name, version: r.version, count: r.count, auto: r.auto ?? 0, state: r.state, at: r.at, updated: r.updated, hasText: !!r.hasText });

/**
 * Administration des demandes : GET /api/admin/fiches (les plus demandées en tête), GET …/<vps> (avec
 * la matière), POST …/<vps> { state } (hors « demandee », le texte reçu est effacé), DELETE …/<vps>.
 */
async function adminSheets(env, method, vps, raw, date, now) {
  const db = env.RETOURS;
  if (!vps) {
    if (method !== 'GET') return reply(405, { erreur: 'méthode' });
    const { results } = await db.prepare("SELECT vps, name, version, count, auto, state, at, updated, text <> '' AS hasText FROM fiches_demandes ORDER BY count DESC, auto DESC, updated DESC").all();
    return reply(200, { fiches: results.map(sheetRow), jours: await sheetDays(db) });
  }
  const row = await db.prepare("SELECT *, text <> '' AS hasText FROM fiches_demandes WHERE vps = ?1").bind(vps).first();
  if (!row) return reply(404, { erreur: 'inconnue' });
  if (method === 'GET') return reply(200, { ...sheetRow(row), text: row.text, items: JSON.parse(row.items), width: row.width, height: row.height });
  if (method === 'DELETE') {
    const again = await writeOnce(db, 'admin', date, [...markSeen(db, 'admin', date, now), db.prepare('DELETE FROM fiches_demandes WHERE vps = ?1').bind(vps)]);
    return again ?? reply(204);
  }
  if (method !== 'POST') return reply(405, { erreur: 'méthode' });
  let body;
  try {
    body = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return reply(400, { erreur: 'forme' });
  }
  if (!SHEET_STATES.includes(body?.state)) return reply(400, { erreur: 'forme' });
  const refused = await writeOnce(db, 'admin', date, [
    ...markSeen(db, 'admin', date, now),
    db.prepare("UPDATE fiches_demandes SET state = ?2, text = CASE WHEN ?2 = 'demandee' THEN text ELSE '' END, updated = ?3 WHERE vps = ?1").bind(vps, body.state, now),
  ]);
  return refused ?? reply(200, { vps, state: body.state });
}

/**
 * Relève des fils d'une borne : { fils: [{ fil, since }] } → les réponses de l'équipe arrivées après
 * `since` (date du service), scellées. Sans signature : un fil ne se connaît que par son rapport.
 */
async function listReplies(request, env) {
  const text = await boundedText(request, 8192);
  if (text === undefined) return reply(413, { erreur: 'taille' });
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return reply(400, { erreur: 'forme' });
  }
  const asked = Array.isArray(body?.fils) ? body.fils : undefined;
  if (!asked || asked.length > FILS_MAX || !asked.every((x) => x && typeof x.fil === 'string' && FIL.test(x.fil) && Number.isSafeInteger(x.since ?? 0))) return reply(400, { erreur: 'forme' });
  if (!asked.length) return reply(200, { reponses: [] });
  const db = env.RETOURS;
  const out = [];
  // Une requête par lot de fils : D1 borne le nombre de paramètres liés.
  for (let i = 0; i < asked.length && out.length < REPLIES_LIST_MAX; i += 16) {
    const part = asked.slice(i, i + 16);
    const where = part.map((_, j) => `(fil = ?${2 * j + 1} AND at > ?${2 * j + 2})`).join(' OR ');
    const { results } = await db
      .prepare(`SELECT fil, id, at, data FROM reponses WHERE ${where} ORDER BY at ASC LIMIT ${REPLIES_LIST_MAX}`)
      .bind(...part.flatMap((x) => [x.fil, x.since ?? 0]))
      .all();
    for (const r of results) out.push({ fil: r.fil, id: r.id, at: r.at, data: toB64(new Uint8Array(r.data)) });
  }
  return reply(200, { reponses: out.slice(0, REPLIES_LIST_MAX) });
}

/** L'administrateur dépose une réponse scellée dans un fil : { data } (base64 d'une boîte « CPM1 »). */
async function adminReply(env, fil, raw, date, now) {
  let body;
  try {
    body = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return reply(400, { erreur: 'forme' });
  }
  const data = fromB64(body?.data);
  if (!data || data.length < REPORT_MIN || data.length > TEAM_REPLY_MAX || String.fromCharCode(...data.subarray(0, 4)) !== 'CPM1') return reply(400, { erreur: 'forme' });
  const db = env.RETOURS;
  const id = newId();
  const refused = await writeOnce(db, 'admin', date, [
    ...markSeen(db, 'admin', date, now),
    db.prepare('INSERT INTO reponses (id, fil, at, data) VALUES (?1, ?2, ?3, ?4)').bind(id, fil, now, data),
    db.prepare('DELETE FROM reponses WHERE at < ?1').bind(now - REPLIES_KEPT_MS),
  ]);
  return refused ?? reply(201, { id, at: now });
}

/** La clé publique de l'administration : celle du projet, ou celle des essais. */
const adminKey = (env) => (typeof env.ADMIN_PUBLIC_KEY === 'string' && env.ADMIN_PUBLIC_KEY ? env.ADMIN_PUBLIC_KEY.toLowerCase() : ADMIN_PUBLIC_KEY);

/** Vérifie la signature d'administration (en-têtes X-Retours-Date et X-Retours-Signature) ; rend la raison d'un refus. */
export async function verifyAdmin(request, env, raw, now) {
  return verifyKeyed(request, adminKey(env), ADMIN_PREFIX, raw, now);
}

/** La même vérification pour une autre clé et un autre préfixe (une clé de service ne vaut jamais pour l'administration). */
async function verifyKeyed(request, keyHex, prefix, raw, now) {
  const date = request.headers.get('X-Retours-Date') ?? '';
  const sig = fromB64(request.headers.get('X-Retours-Signature') ?? '', 64);
  if (!/^\d{1,16}$/.test(date) || !sig || !HEX64.test(keyHex)) return 'signature';
  const url = new URL(request.url);
  const head = `${prefix}${request.method}\n${url.pathname}${url.search}\n${date}\n`;
  const key = fromHex(keyHex);
  // Corps : son SHA-256 ; sans corps, celui de la chaîne vide (une chaîne vide à sa place est aussi admise).
  const good = (await ed25519(key, sig, head + (await sha256hex(raw)))) || (raw.byteLength === 0 && (await ed25519(key, sig, head)));
  if (!good) return 'signature';
  if (Math.abs(Number(date) - now) > CLOCK_SKEW_MS) return 'date';
  return undefined;
}

/** Texte signé par le VPS (service cp-stats) pour l'accusé d'archivage des statistiques. */
export const ARCHIVE_PREFIX = 'cyberpinball:stats-archive:v1\n';
/**
 * GET/POST /api/archive/stats, signé par STATS_ARCHIVE_PUBLIC_KEY (variable secrète ; absente = route fermée) : le VPS fait savoir
 * jusqu'où il a archivé le détail ({ jusqua : minute epoch, fin exclue }). C'est le VPS qui tire et qui informe : le Worker ne l'appelle jamais.
 */
async function archiveAck(request, env, now) {
  if (!env.RETOURS) return reply(503, { erreur: 'indisponible' });
  if (request.method !== 'GET' && request.method !== 'POST') return reply(405, { erreur: 'méthode' });
  const raw = await request.arrayBuffer();
  if (raw.byteLength > 1024) return reply(413, { erreur: 'taille' });
  const keyHex = typeof env.STATS_ARCHIVE_PUBLIC_KEY === 'string' ? env.STATS_ARCHIVE_PUBLIC_KEY.toLowerCase() : '';
  const refused = await verifyKeyed(request, keyHex, ARCHIVE_PREFIX, raw, now);
  if (refused) return reply(403, { erreur: refused });
  if (request.method === 'GET') return reply(200, await readArchiveAck(env.RETOURS));
  let body;
  try {
    body = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return reply(400, { erreur: 'forme' });
  }
  const done = await recordArchiveAck(env.RETOURS, body?.jusqua, now);
  return done.ok ? reply(200, { jusqua: done.jusqua }) : reply(400, { erreur: done.why });
}

async function adminEdit(env, id, raw, date, now, ctx) {
  const db = env.RETOURS;
  const row = await db.prepare('SELECT id, merged_into FROM propositions WHERE id = ?1').bind(id).first();
  if (!row) return reply(404, { erreur: 'inconnue' });
  let body;
  try {
    body = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return reply(400, { erreur: 'forme' });
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return reply(400, { erreur: 'forme' });
  // Colonnes à changer : ?1 est l'identifiant, les valeurs suivent.
  const sets = [];
  const values = [];
  const set = (column, value) => {
    values.push(value);
    sets.push(`${column} = ?${values.length + 1}`);
  };
  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) return reply(400, { erreur: 'forme' });
    set('status', body.status);
  }
  if (body.hidden !== undefined) {
    if (typeof body.hidden !== 'boolean') return reply(400, { erreur: 'forme' });
    set('hidden', body.hidden ? 1 : 0);
  }
  if (body.kind !== undefined) {
    if (!KINDS.includes(body.kind)) return reply(400, { erreur: 'forme' });
    set('kind', body.kind);
  }
  if (body.title !== undefined) {
    const title = cleanTitle(body.title);
    if (title === undefined) return reply(400, { erreur: 'forme' });
    set('title', title);
  }
  if (body.text !== undefined) {
    const text = cleanText(body.text);
    if (text === undefined) return reply(400, { erreur: 'forme' });
    set('text', text);
  }
  // La réponse unique n'existe plus : l'équipe écrit dans le fil (propositions/<id>/commentaires).
  if (body.reply !== undefined) return reply(400, { erreur: 'forme' });
  const statements = [];
  if (body.mergeInto !== undefined) {
    const target = typeof body.mergeInto === 'string' && PID.test(body.mergeInto) ? await db.prepare('SELECT id, merged_into FROM propositions WHERE id = ?1').bind(body.mergeInto).first() : null;
    // Ni dans elle-même, ni dans une proposition déjà fusionnée, ni depuis une source déjà fusionnée.
    if (!target || target.id === id || target.merged_into || row.merged_into) return reply(400, { erreur: 'fusion' });
    statements.push(
      // Les voix passent à la cible, sans double voix ; les propositions déjà fusionnées dans la source la suivent.
      db.prepare('INSERT OR IGNORE INTO votes (proposition, voter, at) SELECT ?1, voter, at FROM votes WHERE proposition = ?2').bind(target.id, id),
      db.prepare('DELETE FROM votes WHERE proposition = ?1').bind(id),
      ...thread.merged(db, id, target.id),
      db.prepare('UPDATE propositions SET merged_into = ?1, updated = ?2 WHERE merged_into = ?3').bind(target.id, now, id),
      db.prepare('UPDATE propositions SET merged_into = ?1 WHERE id = ?2').bind(target.id, id),
      db.prepare('UPDATE propositions SET updated = ?1 WHERE id = ?2').bind(now, target.id),
    );
  }
  set('updated', now);
  statements.push(db.prepare(`UPDATE propositions SET ${sets.join(', ')} WHERE id = ?1`).bind(id, ...values));
  const refused = await writeOnce(db, 'admin', date, [...markSeen(db, 'admin', date, now), ...statements]);
  if (refused) return refused;
  // Titre ou description changés : leurs traductions sont refaites après la réponse.
  if (env.AI && (body.title !== undefined || body.text !== undefined)) await inBackground(ctx, fillTranslations(env, now, { ids: [id] }));
  const after = await db.prepare(`${SELECT_PROPOSITIONS} WHERE p.id = ?2`).bind('', id).first();
  return reply(200, (await presentAll(db, [after], now, { admin: true })).propositions[0]);
}

/**
 * Réponses d'administration tirées de la base (statistiques) gardées une minute DANS la mémoire de l'isolat : jamais dans un cache
 * partagé ni public (aucun Cache-Control public), et seulement après la vérification de la signature. Une actualisation voulue
 * (frais=1, dans la route signée) les contourne ; l'âge de la réponse est rendu (cacheMs) pour que la console l'affiche.
 */
export const ADMIN_CACHE_MS = 60_000;
const ADMIN_CACHE_MAX = 40;
/** Une mémoire par base (jamais partagée entre deux bases) ; ADMIN_CACHE_MS (variable du Worker) la règle, 0 la coupe (essais). */
const adminCaches = new WeakMap();
async function cachedAdmin(env, url, now, compute) {
  const ttl = env.ADMIN_CACHE_MS === undefined ? ADMIN_CACHE_MS : Number(env.ADMIN_CACHE_MS) || 0;
  let adminCache = adminCaches.get(env.RETOURS);
  if (!adminCache) adminCaches.set(env.RETOURS, (adminCache = new Map()));
  const fresh = ttl <= 0 || url.searchParams.get('frais') === '1';
  const key = url.pathname + '?' + [...url.searchParams].filter(([k]) => k !== 'frais').sort().map(([k, v]) => k + '=' + v).join('&');
  const hit = adminCache.get(key);
  if (!fresh && hit && now - hit.at >= 0 && now - hit.at < ttl) return reply(200, { ...hit.body, cacheMs: now - hit.at });
  const body = await compute();
  if (!body) return reply(400, { erreur: 'forme' });
  if (adminCache.size >= ADMIN_CACHE_MAX) adminCache.delete(adminCache.keys().next().value);
  adminCache.delete(key);
  adminCache.set(key, { at: now, body });
  return reply(200, { ...body, cacheMs: 0 });
}

async function admin(request, env, url, now, ctx) {
  const max = url.pathname === '/api/admin/catalogue/index' ? CAT_INDEX_BODY_MAX : ADMIN_BODY_MAX;
  if (Number(request.headers.get('Content-Length') ?? 0) > max) return reply(413, { erreur: 'taille' });
  const raw = await request.arrayBuffer();
  if (raw.byteLength > max) return reply(413, { erreur: 'taille' });
  const refused = await verifyAdmin(request, env, raw, now);
  if (refused) return reply(403, { erreur: refused });
  const date = Number(request.headers.get('X-Retours-Date'));
  const db = env.RETOURS;
  // Une écriture d'administration ne se rejoue pas plus que celle d'une borne.
  if (request.method !== 'GET' && (await seen(db, 'admin', date))) return reply(409, { erreur: 'rejeu' });
  const route = url.pathname.slice('/api/admin/'.length);
  if (route === 'statistiques/maintenant') {
    if (request.method !== 'GET') return reply(405, { erreur: 'méthode' });
    return cachedAdmin(env, url, now, () => liveBoard(db, url, now));
  }
  if (route === 'statistiques/parc') {
    if (request.method !== 'GET') return reply(405, { erreur: 'méthode' });
    const board = await parcBoard(db, url, now);
    return board ? reply(200, board) : reply(400, { erreur: 'période' });
  }
  if (route === 'reseau') {
    // Le relevé du réseau des bornes que la console d'administration, ouverte, envoie toutes les 5 minutes : des comptes par pays.
    if (request.method !== 'POST') return reply(405, { erreur: 'méthode' });
    if (raw.byteLength > RESEAU_BODY_MAX) return reply(413, { erreur: 'taille' });
    let body;
    try {
      body = JSON.parse(new TextDecoder().decode(raw));
    } catch {
      return reply(400, { erreur: 'forme' });
    }
    const checked = checkReleve(body);
    if (!checked.ok) return reply(400, { erreur: checked.why });
    // Un seul émetteur à la fois : tant que l'observateur du serveur poste, la console n'écrit rien (elle l'apprend par `ignore`).
    if (await observateur.actif(db, now)) return reply(200, { ok: true, ignore: 'observateur' });
    const refusedReleve = await writeOnce(db, 'admin', date, [...markSeen(db, 'admin', date, now), ...releveStatements(db, checked.releve, now)]);
    return refusedReleve ?? reply(200, { ok: true });
  }
  if (route === 'statistiques') {
    if (request.method !== 'GET') return reply(405, { erreur: 'méthode' });
    return cachedAdmin(env, url, now, () => dashboard(db, url, now));
  }
  if (route === 'propositions') {
    if (request.method !== 'GET') return reply(405, { erreur: 'méthode' });
    const { results } = await db.prepare(`${SELECT_PROPOSITIONS} ORDER BY n_votes DESC, p.at DESC`).bind('').all();
    return reply(200, { propositions: (await presentAll(db, results, now, { admin: true })).propositions });
  }
  const league = await ligue.admin(env, request.method, route, raw, date, now);
  if (league) return league;
  const creators = await catalogue.admin(env, request.method, route, raw, date, now);
  if (creators) return creators;
  const talk = await thread.admin(env, request.method, route, raw, date, now, ctx);
  if (talk) return talk;
  const backers = /^propositions\/([A-Za-z0-9_-]{10})\/soutiens$/.exec(route);
  if (backers) return request.method === 'GET' ? supporters(db, backers[1], { admin: true }) : reply(405, { erreur: 'méthode' });
  const edit = /^propositions\/([A-Za-z0-9_-]{10})$/.exec(route);
  if (edit) return request.method === 'POST' ? adminEdit(env, edit[1], raw, date, now, ctx) : reply(405, { erreur: 'méthode' });
  const fil = /^fils\/([A-Za-z0-9_-]{22})$/.exec(route);
  if (fil) return request.method === 'POST' ? adminReply(env, fil[1], raw, date, now) : reply(405, { erreur: 'méthode' });
  const remarks = /^fiches\/remarques(?:\/(\d{1,12}))?$/.exec(route);
  if (remarks) return adminRemarks(env, request.method, remarks[1], date, now);
  const sheets = /^fiches(?:\/([A-Za-z0-9_-]{4,20}))?$/.exec(route);
  if (sheets) return adminSheets(env, request.method, sheets[1], raw, date, now);
  if (route === 'rapports') {
    if (request.method !== 'GET') return reply(405, { erreur: 'méthode' });
    // Lecture par différence (19/12/2026) : `?since=<at>` ne rend que les rapports arrivés à cet instant ou après
    // (`>=` : deux rapports de la même milliseconde ne se perdent pas, le lecteur écarte les doublons par id),
    // avec `difference: true` (un ancien Worker ignore `since` et rend tout, sans ce drapeau : le lecteur le voit)
    // et `curseur`, le plus récent `at` vu, à rendre au prochain appel. Sans `since` : la liste entière, comme avant.
    const depuis = url.searchParams.get('since');
    if (depuis !== null && !/^\d{1,16}$/.test(depuis)) return reply(400, { erreur: 'since' });
    const { results } =
      depuis === null
        ? await db.prepare('SELECT id, at, size FROM rapports ORDER BY at DESC, rowid DESC').all()
        : await db.prepare('SELECT id, at, size FROM rapports WHERE at >= ?1 ORDER BY at DESC, rowid DESC').bind(Number(depuis)).all();
    const rapports = results.map((r) => ({ id: r.id, at: r.at, size: r.size }));
    return reply(200, depuis === null ? { rapports } : { rapports, difference: true, curseur: rapports.length ? rapports[0].at : Number(depuis) });
  }
  const one = /^rapports\/([A-Za-z0-9_-]{10})$/.exec(route);
  if (one && request.method === 'GET') {
    // D1 rend un BLOB en tableau d'octets.
    const data = await db.prepare('SELECT data FROM rapports WHERE id = ?1').bind(one[1]).first('data');
    if (data === null || data === undefined) return reply(404, { erreur: 'inconnu' });
    return new Response(new Uint8Array(data), { status: 200, headers: { ...API_HEADERS, 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="${one[1]}.cpr"` } });
  }
  if (one && request.method === 'DELETE') {
    const again = await writeOnce(db, 'admin', date, [...markSeen(db, 'admin', date, now), db.prepare('DELETE FROM rapports WHERE id = ?1').bind(one[1])]);
    return again ?? reply(204);
  }
  return one ? reply(405, { erreur: 'méthode' }) : reply(404, { erreur: 'inconnue' });
}

// ─── Coffre du compte (packages/core/src/vault.ts) ──────────────────────────────────────────────
//
// Une copie chiffrée du compte d'un joueur, que le service ne peut pas ouvrir, rangée sous sa clé
// publique. POST /api/coffre l'écrit (signée par la clé, op « coffre ») ; GET /api/coffre/<pk> la
// rend à qui connaît la clé publique (elle ne s'ouvre qu'avec la graine du joueur, c'est-à-dire son
// code de récupération). Un mot de passe facultatif (POST /api/coffre/mdp, op « coffre-mdp ») réserve
// un identifiant (le pseudo, sans casse) et garde : le sel de scrypt, l'empreinte SHA-256 de la
// preuve du mot de passe, l'enveloppe de la clé des données. POST /api/coffre/sel rend le sel d'un
// identifiant ; POST /api/coffre/ouvrir rend l'enveloppe et le coffre à qui donne la bonne preuve,
// au plus VAULT_TRIES essais manqués par identifiant et par heure.

/** Taille d'un coffre chiffré, en octets. */
export const VAULT_MAX = 900_000;
export const VAULT_TRIES = 10;
const HOUR_MS = 3_600_000;
const LOGIN_MAX = 40;

/** Identifiant d'un mot de passe : déjà normalisé par la borne (NFC, minuscules, espaces simples). */
export function cleanLogin(value) {
  if (typeof value !== 'string' || value.length < 2 || value.length > LOGIN_MAX || CONTROL.test(value)) return undefined;
  const s = value.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
  return s === value ? s : undefined;
}

async function bodyJson(request, max) {
  const text = await boundedText(request, max);
  if (text === undefined) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

async function vaultPut(request, env, now) {
  if (await limited(request, env)) return reply(429, { erreur: 'trop' });
  const checked = await signedRequest(request, 'coffre', now, Math.ceil((VAULT_MAX * 4) / 3) + 1024);
  if (!checked.body) return reply(checked.status, { erreur: checked.why });
  const { pk, t, data, hash } = checked.body;
  const bytes = fromB64(data);
  if (!bytes || bytes.length < 32 || bytes.length > VAULT_MAX || typeof hash !== 'string' || !HEX64.test(hash)) return reply(400, { erreur: 'forme' });
  const db = env.RETOURS;
  if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
  // Un envoi plus ancien que le coffre gardé ne le remplace pas.
  const kept = await db.prepare('SELECT t FROM coffres WHERE pk = ?1').bind(pk).first('t');
  if (kept !== null && kept !== undefined && kept >= t) return reply(409, { erreur: 'ancien' });
  const refused = await writeOnce(db, pk, t, [
    ...markSeen(db, pk, t, now),
    db.prepare('INSERT INTO coffres (pk, data, hash, t, at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (pk) DO UPDATE SET data = ?2, hash = ?3, t = ?4, at = ?5').bind(pk, bytes, hash, t, now),
  ]);
  return refused ?? reply(204);
}

async function vaultGet(env, pk) {
  const row = await env.RETOURS.prepare('SELECT data, at FROM coffres WHERE pk = ?1').bind(pk).first();
  if (!row) return reply(404, { erreur: 'inconnu' });
  return reply(200, { data: toB64(new Uint8Array(row.data)), at: row.at });
}

async function vaultPassword(request, env, now) {
  if (await limited(request, env)) return reply(429, { erreur: 'trop' });
  const checked = await signedRequest(request, 'coffre-mdp', now);
  if (!checked.body) return reply(checked.status, { erreur: checked.why });
  const { pk, t } = checked.body;
  const db = env.RETOURS;
  if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
  if (checked.body.remove === true) {
    const refused = await writeOnce(db, pk, t, [...markSeen(db, pk, t, now), db.prepare('DELETE FROM coffres_mdp WHERE pk = ?1').bind(pk)]);
    return refused ?? reply(204);
  }
  const login = cleanLogin(checked.body.login);
  const salt = fromB64(checked.body.salt, 16);
  const wrap = fromB64(checked.body.wrap, 60);
  const auth = checked.body.auth;
  if (!login || !salt || !wrap || typeof auth !== 'string' || !HEX64.test(auth)) return reply(400, { erreur: 'forme' });
  if ((await db.prepare('SELECT 1 AS x FROM coffres WHERE pk = ?1').bind(pk).first()) === null) return reply(409, { erreur: 'sans-coffre' });
  const owner = await db.prepare('SELECT pk FROM coffres_mdp WHERE login = ?1').bind(login).first('pk');
  if (owner && owner !== pk) return reply(409, { erreur: 'pris' });
  const refused = await writeOnce(db, pk, t, [
    ...markSeen(db, pk, t, now),
    db.prepare('DELETE FROM coffres_mdp WHERE pk = ?1').bind(pk),
    db.prepare('INSERT INTO coffres_mdp (login, pk, salt, auth, wrap, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)').bind(login, pk, salt, auth, wrap, now),
    db.prepare('DELETE FROM coffres_essais WHERE login = ?1').bind(login),
  ]);
  return refused ?? reply(204);
}

async function vaultSalt(request, env) {
  if (await limited(request, env)) return reply(429, { erreur: 'trop' });
  const body = await bodyJson(request, 512);
  const login = cleanLogin(body?.login);
  if (!login) return reply(400, { erreur: 'forme' });
  const salt = await env.RETOURS.prepare('SELECT salt FROM coffres_mdp WHERE login = ?1').bind(login).first('salt');
  return salt ? reply(200, { salt: toB64(new Uint8Array(salt)) }) : reply(404, { erreur: 'inconnu' });
}

async function vaultOpen(request, env, now) {
  if (await limited(request, env)) return reply(429, { erreur: 'trop' });
  const body = await bodyJson(request, 512);
  const login = cleanLogin(body?.login);
  const proof = fromB64(body?.auth, 32);
  if (!login || !proof) return reply(400, { erreur: 'forme' });
  const db = env.RETOURS;
  await db.prepare('DELETE FROM coffres_essais WHERE at < ?1').bind(now - HOUR_MS).run();
  const tries = await db.prepare('SELECT COUNT(*) AS n FROM coffres_essais WHERE login = ?1').bind(login).first('n');
  if ((tries ?? 0) >= VAULT_TRIES) return reply(429, { erreur: 'essais' });
  const row = await db.prepare('SELECT m.pk, m.auth, m.wrap, c.data, c.at FROM coffres_mdp m JOIN coffres c ON c.pk = m.pk WHERE m.login = ?1').bind(login).first();
  if (!row || (await sha256hex(proof)) !== row.auth) {
    await db.prepare('INSERT INTO coffres_essais (login, at) VALUES (?1, ?2)').bind(login, now).run();
    return reply(403, { erreur: 'refuse' });
  }
  await db.prepare('DELETE FROM coffres_essais WHERE login = ?1').bind(login).run();
  return reply(200, { pk: row.pk, wrap: toB64(new Uint8Array(row.wrap)), data: toB64(new Uint8Array(row.data)), at: row.at });
}

/** Les routes du coffre (/api/coffre…) ; undefined pour les autres. */
async function coffre(request, env, url, now) {
  const path = url.pathname;
  if (path !== '/api/coffre' && !path.startsWith('/api/coffre/')) return undefined;
  if (!env.RETOURS) return reply(503, { erreur: 'indisponible' });
  try {
    const get = /^\/api\/coffre\/([0-9a-f]{64})$/.exec(path);
    if (get) {
      if (request.method !== 'GET') return reply(405, { erreur: 'méthode' });
      if (await limited(request, env)) return reply(429, { erreur: 'trop' });
      return await vaultGet(env, get[1]);
    }
    if (request.method !== 'POST') return reply(405, { erreur: 'méthode' });
    if (path === '/api/coffre') return await vaultPut(request, env, now);
    if (path === '/api/coffre/mdp') return await vaultPassword(request, env, now);
    if (path === '/api/coffre/sel') return await vaultSalt(request, env);
    if (path === '/api/coffre/ouvrir') return await vaultOpen(request, env, now);
    return reply(404, { erreur: 'inconnue' });
  } catch {
    // Rien n'est journalisé : ni la requête, ni l'erreur.
    return reply(500, { erreur: 'service' });
  }
}

/** Le fil de réponses des propositions (commentaires.mjs), avec les outils de ce fichier. */
const thread = commentThread({
  reply, limited, signedRequest, seen, markSeen, writeOnce, cleanText, cleanWho, noteWho, newId, resolveVisible, inBackground, fillTranslations,
  guessLang, translateLines, fitText, hashOf, LANGS, REPLY_MAX, TRANSLATE_RETRY_MS, PID, HEX64, DAY_MS,
});

/** Le Catalogue des créateurs (catalogue.mjs) : invitations, comptes, index d'avant-première. */
const catalogue = creatorCatalogue({ cleanText, cleanWho, reply, limited, boundedText, verifySigned, sha256hex, signedRequest, seen, markSeen, writeOnce, fromB64, fromB64u, toB64u, fromHex, ed25519, newId, adminKey, HEX64, LANGS });

/** Des noms que ce Worker ne connaît pas encore ont été ignorés (version plus récente de l'application) : visible dans le journal du Worker, sans écriture en base. */
function logIgnored(kind, ignored) {
  if (ignored && ignored.length) console.warn(`statistiques : ${kind} accepté, noms inconnus ignorés : ${ignored.join(', ')}`);
}

/**
 * Toute réponse de /api/statistiques dit le dernier format du matériel que ce Worker accepte (en-tête X-Stats-Hw). Le client n'envoie un format plus
 * récent qu'après l'avoir lu : un Worker qui ne le connaîtrait pas encore refuserait tout le lot. Le corps n'est pas touché (204 sans corps).
 */
function withHardwareFormat(response) {
  const headers = new Headers(response.headers);
  headers.set(STATS_HW_HEADER, String(STATS_HW_FORMAT));
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

/** POST /api/statistiques : le lot d'une borne (statistiques.mjs). Sans signature : aucune clé, aucun identifiant ; limité par adresse. */
async function receiveStats(request, env, now) {
  if (request.method !== 'POST') return reply(405, { erreur: 'méthode' });
  if (env.LIMITE) {
    const { success } = await env.LIMITE.limit({ key: `stats:${request.headers.get('CF-Connecting-IP') ?? 'inconnue'}` });
    if (!success) return reply(429, { erreur: 'trop' });
  }
  if (Number(request.headers.get('Content-Length') ?? 0) > STATS_BODY_MAX) return reply(413, { erreur: 'taille' });
  const text = await request.text();
  if (text.length > STATS_BODY_MAX) return reply(413, { erreur: 'taille' });
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return reply(400, { erreur: 'forme' });
  }
  const checked = checkBatch(raw, now);
  if (!checked.ok) return reply(400, { erreur: 'forme', raison: checked.why });
  logIgnored('lot', checked.ignored);
  await recordBatch(env.RETOURS, checked.batch, countryOf(request));
  return reply(204);
}

/** POST /api/presence : le direct d'une borne (battement et différences, statistiques.mjs). Sans signature ni identifiant ; limité par adresse. */
async function receiveLive(request, env, now) {
  if (request.method !== 'POST') return reply(405, { erreur: 'méthode' });
  if (env.LIMITE) {
    const { success } = await env.LIMITE.limit({ key: `presence:${request.headers.get('CF-Connecting-IP') ?? 'inconnue'}` });
    if (!success) return reply(429, { erreur: 'trop' });
  }
  // Seul un battement qui porte la liste des tables installées (ev.it) a droit à la grande taille.
  if (Number(request.headers.get('Content-Length') ?? 0) > STATS_LIVE_LIST_BODY_MAX) return reply(413, { erreur: 'taille' });
  const text = await request.text();
  if (text.length > STATS_LIVE_LIST_BODY_MAX) return reply(413, { erreur: 'taille' });
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return reply(text.length > STATS_LIVE_BODY_MAX ? 413 : 400, { erreur: text.length > STATS_LIVE_BODY_MAX ? 'taille' : 'forme' });
  }
  if (text.length > STATS_LIVE_BODY_MAX && raw?.ev?.it === undefined) return reply(413, { erreur: 'taille' });
  const checked = checkLive(raw);
  if (!checked.ok) return reply(400, { erreur: 'forme', raison: checked.why });
  logIgnored('battement', checked.ignored);
  await recordLive(env.RETOURS, checked.live, countryOf(request), now);
  return reply(204);
}

/** Les routes des retours (/api/propositions, /api/commentaires, /api/soutiens, /api/votes, /api/rapports, /api/admin/…) ; undefined pour les autres. */
async function retours(request, env, url, now, ctx) {
  const path = url.pathname;
  const known = path === '/api/propositions' || path === '/api/soutiens' || path === '/api/commentaires' || path === '/api/noms' || path === '/api/votes' || path === '/api/oubli' || path === '/api/rapports' || path === '/api/fils' || path === '/api/nouveautes' || path === '/api/fiches' || path === '/api/fiches/remarque' || path === '/api/statistiques' || path === '/api/presence' || path === OBSERVATEUR_ROUTE || path.startsWith('/api/catalogue/') || path.startsWith('/api/admin/');
  if (!known) return undefined;
  if (!env.RETOURS) return reply(503, { erreur: 'indisponible' });
  try {
    // Le registre du Catalogue est sur le VPS : le Worker renvoie (catalogue-renvoi.mjs).
    const moved = await renvoiCatalogue(env, request, url, now);
    if (moved) return moved;
    if (path.startsWith('/api/admin/')) return await admin(request, env, url, now, ctx);
    if (path.startsWith('/api/catalogue/')) return await catalogue.routes(request, env, url, now);
    if (path === '/api/statistiques') return withHardwareFormat(await receiveStats(request, env, now));
    if (path === '/api/presence') return await receiveLive(request, env, now);
    if (path === OBSERVATEUR_ROUTE) return await observateur.post(request, env, now);
    if (path === '/api/nouveautes') {
      if (request.method === 'GET') return await listNewsReactions(env, url);
      return request.method === 'POST' ? await reactNews(request, env, now) : reply(405, { erreur: 'méthode' });
    }
    if (path === '/api/commentaires') {
      if (request.method === 'GET') return await thread.list(env, url, now, ctx);
      return request.method === 'POST' ? await thread.post(request, env, now, ctx) : reply(405, { erreur: 'méthode' });
    }
    if (path === '/api/soutiens') return request.method === 'GET' ? await listSupporters(env, url) : reply(405, { erreur: 'méthode' });
    if (path === '/api/propositions') {
      if (request.method === 'GET') return await listPropositions(env, url, now, ctx);
      return request.method === 'POST' ? await propose(request, env, now, ctx) : reply(405, { erreur: 'méthode' });
    }
    if (request.method !== 'POST') return reply(405, { erreur: 'méthode' });
    if (path === '/api/oubli') return await forget(request, env, now);
    if (path === '/api/noms') return await rename(request, env, now);
    if (path === '/api/fils') return await listReplies(request, env);
    if (path === '/api/fiches') return await requestSheet(request, env, now);
    if (path === '/api/fiches/remarque') return await remarkSheet(request, env, now);
    return path === '/api/votes' ? await vote(request, env, now) : await report(request, env, now);
  } catch {
    // Rien n'est journalisé : ni la requête, ni l'erreur (qui pourrait citer un contenu).
    return reply(500, { erreur: 'service' });
  }
}

// ---------- Relais des mises à jour (21/11/2026) ----------
//
// Une borne qui ne joint plus GitHub (un réseau où seul l'IPv6 passe : GitHub n'a pas d'IPv6, ce
// service si) lit ses mises à jour ici : le service va les chercher sur GitHub à sa place.
//   GET /maj/api/releases?per_page=N            la liste des publications (API de GitHub), N ≤ 30
//   GET /maj/api/tags                            les étiquettes v… (git/matching-refs) : la plus haute
//                                                version, quel que soit l'ordre de la liste (28/11/2026)
//   GET /maj/github/releases/<chemin>            un fichier publié : releases/download/<tag>/<nom>
//                                                ou releases/latest/download/<nom> (Range transmis)
//   GET /telecharger                             l'installeur de la dernière version finale, pour un
//                                                joueur qui ne peut plus ouvrir GitHub dans son navigateur
// Seulement le dépôt de Cyber Pinball, jamais une autre adresse : ce n'est pas un relais ouvert.
// Rien n'y est à croire sur parole : la borne vérifie la signature du flux et l'empreinte SHA-256
// de chaque fichier, comme en direct. Rien n'est journalisé.

export const UPDATE_REPOSITORY = 'gocode/cyberpinball';
/** Liste des publications gardée quelques minutes : l'API de GitHub limite les requêtes sans compte. */
export const RELEASES_CACHE_S = 120;
const RELEASE_FILE = /^releases\/(download\/v[0-9A-Za-z.+-]{1,40}|latest\/download)\/[A-Za-z0-9._-]{1,120}$/;
const RELAYED_HEADERS = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified'];

function relayed(upstream, extra = {}) {
  const headers = new Headers({ 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', ...extra });
  for (const name of RELAYED_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(upstream.body, { status: upstream.status, headers });
}

const githubHeaders = (accept) => ({ 'User-Agent': 'cyberpinball-relais', Accept: accept });

/** Les routes du relais (/maj/…, /telecharger) ; undefined pour les autres. */
export async function updateRelay(request, url, get = fetch) {
  const path = url.pathname;
  if (!path.startsWith('/maj/') && path !== '/telecharger') return undefined;
  if (request.method !== 'GET' && request.method !== 'HEAD') return reply(405, { erreur: 'méthode' });
  try {
    if (path === '/maj/api/releases') {
      const perPage = Math.min(30, Math.max(1, Number.parseInt(url.searchParams.get('per_page') ?? '10', 10) || 10));
      const upstream = await get(`https://api.github.com/repos/${UPDATE_REPOSITORY}/releases?per_page=${perPage}`, {
        headers: githubHeaders('application/vnd.github+json'),
        cf: { cacheTtl: RELEASES_CACHE_S, cacheEverything: true },
      });
      return relayed(upstream);
    }
    if (path === '/maj/api/tags') {
      const upstream = await get(`https://api.github.com/repos/${UPDATE_REPOSITORY}/git/matching-refs/tags/v`, {
        headers: githubHeaders('application/vnd.github+json'),
        cf: { cacheTtl: RELEASES_CACHE_S, cacheEverything: true },
      });
      return relayed(upstream);
    }
    if (path.startsWith('/maj/github/')) {
      const rest = path.slice('/maj/github/'.length);
      if (!RELEASE_FILE.test(rest) || rest.includes('..')) return reply(404, { erreur: 'inconnue' });
      const range = request.headers.get('range');
      const upstream = await get(`https://github.com/${UPDATE_REPOSITORY}/${rest}`, {
        method: request.method,
        headers: { ...githubHeaders('application/octet-stream'), ...(range ? { Range: range } : {}) },
        redirect: 'follow',
      });
      return relayed(upstream);
    }
    if (path === '/telecharger') {
      const latest = await get(`https://api.github.com/repos/${UPDATE_REPOSITORY}/releases/latest`, {
        headers: githubHeaders('application/vnd.github+json'),
        cf: { cacheTtl: RELEASES_CACHE_S, cacheEverything: true },
      });
      if (!latest.ok) return reply(502, { erreur: 'github' });
      const release = await latest.json();
      const asset = (release.assets ?? []).find((a) => /^CyberPinball-Setup\.exe$/i.test(a.name ?? '')) ?? (release.assets ?? []).find((a) => /Setup.*\.exe$/i.test(a.name ?? ''));
      if (!asset?.browser_download_url?.startsWith(`https://github.com/${UPDATE_REPOSITORY}/releases/download/`)) return reply(404, { erreur: 'inconnue' });
      const upstream = await get(asset.browser_download_url, { method: request.method, headers: githubHeaders('application/octet-stream'), redirect: 'follow' });
      return relayed(upstream, { 'Content-Disposition': `attachment; filename="${asset.name}"` });
    }
    return reply(404, { erreur: 'inconnue' });
  } catch {
    return reply(502, { erreur: 'github' });
  }
}

/** L'observateur du réseau des bornes (démon du serveur) : une clé à lui, qui ne sait que poster des relevés (observateur.mjs). */
const observateur = observateurReseau({ reply, fromB64, fromHex, ed25519, sha256hex, HEX64, CLOCK_SKEW_MS, seen, markSeen, writeOnce, checkReleve, releveStatements, RESEAU_BODY_MAX });
/** « Même réseau ? » : le QR de la télécommande compare l'adresse publique du téléphone à celle de la borne (meme-reseau.mjs). */
const sameNetwork = createSameNetwork({ reply });
const ligue = createLigue({ reply, signedRequest, seen, markSeen, writeOnce, limited, cleanWho, idOf, fromHex, fromB64, ed25519 });

export default {
  async fetch(request, env, ctx, now = Date.now()) {
    const url = new URL(request.url);
    const call = /^\/api\/b\/([^/]+)$/.exec(url.pathname);
    if (call) return ID.test(call[1]) ? api(request, env, call[1], now) : reply(404, { erreur: 'inconnue' });
    if (url.pathname === '/api/q') return sameNetwork.api(request, env);
    const same = /^\/api\/q\/([^/]+)$/.exec(url.pathname);
    if (same) return ID.test(same[1]) ? sameNetwork.legacy(request) : reply(404, { erreur: 'inconnue' });
    const relay = await updateRelay(request, url);
    if (relay) return relay;
    if (url.pathname === '/api/archive/stats') return archiveAck(request, env, now);
    if (url.pathname === '/api/ligue' || url.pathname.startsWith('/api/ligue/')) {
      if (!env.RETOURS) return reply(503, { erreur: 'indisponible' });
      return ligue.routes(request, env, url, now);
    }
    const answered = (await coffre(request, env, url, now)) ?? (await retours(request, env, url, now, ctx));
    if (answered) return answered;
    // La page du raccourci d'une borne : la même pour toutes (page.js lit l'identifiant dans l'adresse).
    if (/^\/b\/[A-Za-z0-9_-]{22}\/?$/.test(url.pathname)) {
      const page = await env.ASSETS.fetch(new Request(new URL('/', url), { headers: request.headers }));
      const headers = new Headers(page.headers);
      for (const [k, v] of Object.entries(PAGE_HEADERS)) headers.set(k, v);
      return new Response(page.body, { status: page.status, headers });
    }
    // La page « même réseau ? » du QR de la télécommande : la même pour toutes les bornes (q-page.js lit tout dans le fragment).
    // /q/ pour les QR d'aujourd'hui, /q/<id> pour ceux des préversions 0.3.1-essai.19 à 24.
    if (/^\/q\/(?:[A-Za-z0-9_-]{22}\/?)?$/.test(url.pathname)) {
      const page = await env.ASSETS.fetch(new Request(new URL('/q/', url), { headers: request.headers }));
      const headers = new Headers(page.headers);
      for (const [k, v] of Object.entries(PAGE_HEADERS)) headers.set(k, v);
      return new Response(page.body, { status: page.status, headers });
    }
    return env.ASSETS.fetch(request);
  },

  /** Chaque heure (wrangler.toml, [triggers]) : les traductions manquantes ou échouées, sans attendre qu'une borne lise la liste. */
  async scheduled(_event, env, ctx, now = Date.now()) {
    await inBackground(ctx, fillTranslations(env, now, { calls: TRANSLATE_CALLS_CRON }));
    // La ligue : la semaine tirée, les semaines finies closes et signées.
    await inBackground(ctx, ligue.tick(env, now).catch((e) => console.error('ligue', e)));
    // Le Catalogue : les images de présentation mortes (création refusée, retirée, jamais rattachée) et les objets sans ligne.
    await inBackground(ctx, catalogue.tidy(env, now).catch((e) => console.error('catalogue-images', e)));
    // Les adresses stables expirées (une seule requête).
    if (env.RETOURS) {
      await inBackground(ctx, env.RETOURS.prepare('DELETE FROM adresses_telephones WHERE expire <= ?1').bind(now).run().catch((e) => console.error('adresses', e)));
    }
    // Statistiques d'usage : le détail des heures et des jours finis est agrégé par jour, PUIS les lignes périmées s'effacent.
    if (env.RETOURS) {
      await inBackground(
        ctx,
        (async () => {
          try {
            await aggregateStats(env.RETOURS, now);
          } finally {
            await purgeStats(env.RETOURS, now);
          }
        })(),
      );
    }
  },
};
