// Lecture de l'archive des statistiques par la console d'administration : un petit service HTTP en LECTURE SEULE, derrière Caddy.
// Lance : node lecture-stats.mjs   (réglages dans l'environnement, /etc/cp-stats/stats.env)
//   CP_STATS               dossier de l'archive (défaut /var/lib/cp-stats ; le fichier est archive.sqlite)
//   STATS_LECTURE_PORT     port (défaut 8099) ; écoute seulement 127.0.0.1, Caddy est devant
//   STATS_LECTURE_PROXY=1  l'adresse du client est lue dans X-Forwarded-For posé par Caddy (même machine), jamais celle du client
//   ADMIN_PUBLIC_KEY      clé publique de l'administrateur (facultatif : celle du projet par défaut ; publique, pas un secret)
// AUCUN secret ici : la requête est signée par la clé d'administration de la console (la même que pour le Worker) et vérifiée avec
// la seule clé PUBLIQUE. Le service ne rend que des comptes agrégés (relevés du réseau par pays, plus haut de chaque heure) :
// ni pseudo, ni clé de joueur, ni adresse ; l'archive n'en contient d'ailleurs aucun.
//
// Routes (GET, signées, jamais d'écriture) :
//   /archive/v1/etat                                           { v, jusqua, premier, maintenant }
//   /archive/v1/periode?from=AAAA-MM-JJ&to=AAAA-MM-JJ&pas=5|60&courbe=0|1
//        { v, jusqua, from, to, courbe, reseau } : le réseau (relevés de 5 minutes) et le plus haut de chaque heure des bornes des
//        jours FINIS de [from, to] que l'archive détient ; `reseau` porte des SOMMES (la console les fusionne avec celles du Worker).
//   /sante                                                     { ok: true } sans signature (rien d'autre)
// Mêmes règles de calcul que networkSection du Worker (statistiques.mjs) : un test compare les deux sur les mêmes lignes.

import { createServer } from 'node:http';
import { createHash, createPublicKey, verify } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

export const ADMIN_PREFIX = 'cyberpinball:retours-admin:v1\n';
/** Clé publique de l'administrateur : publique, la même que celle du Worker (ADMIN_PUBLIC_KEY la remplace). */
export const ADMIN_PUBLIC_KEY = '9039d503e01125f2db79014217d9c044b354b2be1741ff8eb69383ee5af2d1e1';
export const CLOCK_SKEW_MS = 10 * 60_000;
/** Mêmes valeurs que le Worker (statistiques.mjs). */
export const RESEAU_STEP_MIN = 5;
export const RESEAU_FILL_SLOTS = 1;
const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
/** Une période au plus de 400 jours (le Worker refuse 400 et plus). */
export const JOURS_MAX = 399;
const PAYS_MAX = 30;

const JOUR = /^\d{4}-\d{2}-\d{2}$/;
const dayMs = (d) => Date.parse(`${d}T00:00:00Z`);
const dayStr = (ms) => new Date(ms).toISOString().slice(0, 10);
const jourValide = (s) => typeof s === 'string' && JOUR.test(s) && dayStr(dayMs(s)) === s;

/** Les créneaux de 5 minutes d'une suite de relevés (copie de expandReleves du Worker : un test les compare). */
export function expandReleves(rows, hi, nowMinute) {
  const bySlot = new Map();
  for (const r of rows) {
    const list = bySlot.get(r.m);
    if (list) list.push(r);
    else bySlot.set(r.m, [r]);
  }
  const ms = [...bySlot.keys()].sort((a, b) => a - b);
  const slots = [];
  ms.forEach((m, i) => {
    const list = bySlot.get(m);
    slots.push({ m, rows: list, comble: false });
    const next = ms[i + 1];
    for (let k = 1; k <= RESEAU_FILL_SLOTS; k += 1) {
      const slot = m + k * RESEAU_STEP_MIN;
      if (slot >= hi) break;
      if (next === undefined ? slot > nowMinute : slot >= next) break;
      slots.push({ m: slot, rows: list, comble: true });
    }
  });
  return slots;
}
const sumOf = (slot, key) => slot.rows.reduce((n, r) => n + r[key], 0);

/** Jusqu'où l'archive est complète (minute epoch, fin exclue) ; 0 : rien d'archivé. */
export function jusquaDe(db) {
  const r = db.prepare("SELECT valeur FROM archive_meta WHERE cle = 'jusqua'").get();
  return r ? Number(r.valeur) : 0;
}

/** Le plus ancien relevé du réseau archivé (minute epoch), null si aucun. */
function premierReleve(db) {
  const r = db.prepare('SELECT MIN(m) AS m FROM reseau_releves').get();
  return r?.m ?? null;
}

/**
 * Le réseau et les bornes des jours FINIS de [from, to] (AAAA-MM-JJ) que l'archive détient (fin exclue : `jusqua`).
 * pas : pas de la courbe en minutes (5, ou 60 = le plus fort relevé de chaque heure) ; courbe : false = sans points (résumé seul).
 * Rend { jusqua, from, to, jusquaJour, courbe, reseau } ; `reseau` null quand l'archive n'a rien sur cette plage.
 */
export function calculerPeriode(db, { from, to, pas = RESEAU_STEP_MIN, courbe = true }) {
  const jusqua = jusquaDe(db);
  const lo = Math.floor(dayMs(from) / MINUTE_MS);
  const hi = Math.min(Math.floor(dayMs(dayStr(dayMs(to) + DAY_MS)) / MINUTE_MS), jusqua);
  const out = { jusqua, from, to, courbe: null, reseau: null };
  if (hi <= lo) return out;
  const stored = db.prepare('SELECT m, country, online, playing FROM reseau_releves WHERE m >= ? AND m < ? ORDER BY m, country').all(lo, hi);
  const slots = expandReleves(stored, hi, hi);
  if (courbe) {
    let points = slots.map((sl) => ({ m: sl.m, o: sumOf(sl, 'online'), p: sumOf(sl, 'playing') }));
    if (pas === 60) {
      const byHour = new Map();
      for (const r of points) {
        const h = Math.floor(r.m / 60);
        const cur = byHour.get(h) ?? { m: h * 60, o: 0, p: 0 };
        byHour.set(h, { m: cur.m, o: Math.max(cur.o, r.o), p: Math.max(cur.p, r.p) });
      }
      points = [...byHour.values()];
    }
    const bornes = db.prepare('SELECT h, pic FROM stats_pic_heure WHERE h >= ? AND h < ? ORDER BY h').all(Math.floor(lo / 60), Math.floor(hi / 60));
    out.courbe = { bornes, reseau: { pas, points } };
  }
  const nb = slots.length;
  if (nb) {
    const parPays = new Map();
    for (const sl of slots) {
      for (const r of sl.rows) {
        if (r.country === '') continue;
        const c = parPays.get(r.country) ?? { pays: r.country, sommeO: 0, pic: 0, sommeP: 0 };
        c.sommeO += r.online;
        c.pic = Math.max(c.pic, r.online);
        c.sommeP += r.playing;
        parPays.set(r.country, c);
      }
    }
    out.reseau = {
      releves: nb,
      jours: new Set(slots.map((sl) => Math.floor(sl.m / 1440))).size,
      sommeO: slots.reduce((n, sl) => n + sumOf(sl, 'online'), 0),
      sommeP: slots.reduce((n, sl) => n + sumOf(sl, 'playing'), 0),
      pays: [...parPays.values()].sort((a, b) => b.sommeO - a.sommeO || (a.pays < b.pays ? -1 : 1)).slice(0, PAYS_MAX),
    };
  }
  return out;
}

// ── Signature (même règle que verifyAdmin du Worker, avec la seule clé publique) ─────────────────────────────────────
const ENTETE_ED25519 = Buffer.from('302a300506032b6570032100', 'hex');
const HEX64 = /^[0-9a-f]{64}$/;

export function verifierSignature(request, cleHex, maintenant) {
  const date = request.headers.get('x-retours-date') ?? '';
  const brut = request.headers.get('x-retours-signature') ?? '';
  if (!/^\d{1,16}$/.test(date) || !/^[A-Za-z0-9+/]{86}==$/.test(brut) || !HEX64.test(cleHex)) return 'signature';
  const url = new URL(request.url);
  const tete = `${ADMIN_PREFIX}${request.method}\n${url.pathname}${url.search}\n${date}\n`;
  const cle = createPublicKey({ key: Buffer.concat([ENTETE_ED25519, Buffer.from(cleHex, 'hex')]), format: 'der', type: 'spki' });
  const signature = Buffer.from(brut, 'base64');
  const bon = verify(null, Buffer.from(tete + createHash('sha256').update('').digest('hex')), cle, signature) || verify(null, Buffer.from(tete), cle, signature);
  if (!bon) return 'signature';
  if (Math.abs(Number(date) - maintenant) > CLOCK_SKEW_MS) return 'date';
  return undefined;
}

const ENTETES = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
const repondre = (statut, corps) => new Response(JSON.stringify(corps), { status: statut, headers: ENTETES });

/** Une limite de débit par adresse, en mémoire (une seule instance) : `max` demandes par `periode`, fenêtre fixe. */
export function creerLimite({ max = 30, periode = 60_000, maintenant = Date.now, tailleMax = 10_000 } = {}) {
  const compteurs = new Map();
  return (cle) => {
    const t = maintenant();
    let c = compteurs.get(cle);
    if (!c || t - c.debut >= periode) {
      if (compteurs.size >= tailleMax) compteurs.clear();
      c = { debut: t, n: 0 };
      compteurs.set(cle, c);
    }
    c.n += 1;
    return c.n > max;
  };
}

/**
 * Le service : fonction Request -> Response. `ouvrir()` rend une base node:sqlite ouverte en lecture seule (ou lève : archive absente) ;
 * elle est refermée après chaque demande (l'archiveur de la nuit garde la main sur le fichier le reste du temps).
 */
export function creerService({ ouvrir, env = {}, maintenant = Date.now, limite = creerLimite({ maintenant }) }) {
  const cleHex = (typeof env.ADMIN_PUBLIC_KEY === 'string' && env.ADMIN_PUBLIC_KEY ? env.ADMIN_PUBLIC_KEY : ADMIN_PUBLIC_KEY).toLowerCase();
  const vus = new Map();
  return async (request) => {
    const url = new URL(request.url);
    if (url.pathname === '/sante') return request.method === 'GET' ? repondre(200, { ok: true }) : repondre(405, { erreur: 'methode' });
    if (request.method !== 'GET') return repondre(405, { erreur: 'methode' });
    const quand = maintenant();
    if (limite(request.headers.get('cf-connecting-ip') ?? 'inconnue')) return repondre(429, { erreur: 'debit' });
    const refus = verifierSignature(request, cleHex, quand);
    if (refus) return repondre(403, { erreur: refus });
    // Rejeu : une même date signée ne sert qu'une fois (la console en prend une neuve à chaque appel).
    const date = request.headers.get('x-retours-date');
    for (const [d, t] of vus) if (t < quand) vus.delete(d);
    if (vus.has(date)) return repondre(409, { erreur: 'rejeu' });
    vus.set(date, quand + 2 * CLOCK_SKEW_MS);
    let db;
    try {
      db = ouvrir();
    } catch {
      return repondre(503, { erreur: 'archive' });
    }
    try {
      if (url.pathname === '/archive/v1/etat') return repondre(200, { v: 1, jusqua: jusquaDe(db), premier: premierReleve(db), maintenant: quand });
      if (url.pathname === '/archive/v1/periode') {
        const from = url.searchParams.get('from');
        const to = url.searchParams.get('to');
        const pas = Number(url.searchParams.get('pas') ?? RESEAU_STEP_MIN);
        if (!jourValide(from) || !jourValide(to) || from > to || (dayMs(to) - dayMs(from)) / DAY_MS > JOURS_MAX || ![5, 60].includes(pas)) return repondre(400, { erreur: 'periode' });
        return repondre(200, { v: 1, ...calculerPeriode(db, { from, to, pas, courbe: url.searchParams.get('courbe') === '1' }) });
      }
      return repondre(404, { erreur: 'introuvable' });
    } catch {
      return repondre(500, { erreur: 'lecture' });
    } finally {
      db.close();
    }
  };
}

/** Ouvre l'archive en lecture seule (jamais de création : un fichier absent est une erreur, pas une archive vide). */
export function ouvrirEnLecture(fichier) {
  if (!existsSync(fichier)) throw new Error('archive absente');
  const db = new DatabaseSync(fichier, { readOnly: true });
  db.exec('PRAGMA query_only = ON; PRAGMA busy_timeout = 5000;');
  return db;
}

/** Le serveur HTTP : écoute seulement `hote`, corps de requête refusé (GET seulement). */
export async function ecouter(service, port, { proxy = false, hote = '127.0.0.1' } = {}) {
  const boucle = (a) => a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
  const serveur = createServer(async (q, r) => {
    try {
      const direct = q.socket.remoteAddress ?? '';
      const transfert = proxy && boucle(direct) ? String(q.headers['x-forwarded-for'] ?? '').split(',').pop().trim() : '';
      const headers = { ...q.headers, 'cf-connecting-ip': transfert || direct };
      delete headers['x-forwarded-for'];
      q.resume();
      const rep = await service(new Request(`http://${hote}${q.url}`, { method: q.method, headers }));
      r.writeHead(rep.status, Object.fromEntries(rep.headers));
      r.end(Buffer.from(await rep.arrayBuffer()));
    } catch {
      r.writeHead(400).end();
    }
  });
  await new Promise((ok, non) => serveur.once('error', non).listen(port, hote, ok));
  return { port: serveur.address().port, fermer: () => new Promise((ok) => { serveur.close(ok); serveur.closeAllConnections(); }) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const env = process.env;
  const fichier = path.join(path.resolve(env.CP_STATS ?? '/var/lib/cp-stats'), 'archive.sqlite');
  const service = creerService({ ouvrir: () => ouvrirEnLecture(fichier), env: { ...(env.ADMIN_PUBLIC_KEY ? { ADMIN_PUBLIC_KEY: env.ADMIN_PUBLIC_KEY } : {}) } });
  const serveur = await ecouter(service, Number(env.STATS_LECTURE_PORT ?? 8099), { proxy: env.STATS_LECTURE_PROXY === '1' });
  console.log(`lecture de l'archive des statistiques sur http://127.0.0.1:${serveur.port} (PID ${process.pid})`);
  const arreter = async () => {
    await serveur.fermer();
    process.exit(0);
  };
  process.on('SIGTERM', arreter);
  process.on('SIGINT', arreter);
}
