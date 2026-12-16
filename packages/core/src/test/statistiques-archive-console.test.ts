// Statistiques : la console lit l'historique fin dans l'archive du VPS (service cp-stats), au-delà de ce que le Worker garde.
//
// Invariants fixés ici :
// - le service de lecture (lecture-stats.mjs) n'accepte que des GET signés par la clé d'administration (vérifiés avec la seule clé
//   publique), ne se rejoue pas, ne rend que des agrégats sans aucun identifiant, et dit 503 quand l'archive est absente ;
// - ses créneaux comblés sont ceux du Worker (même règle : un test les compare) ;
// - la console ne demande l'archive que pour une période qui remonte au-delà de la coupure (85 jours) ;
// - la jonction archive / Worker ne double rien et n'invente rien : les points et bornes se répartissent à la minute de jonction ;
// - archive absente, injoignable ou vide : la réponse du Worker seule, avec la raison, jamais d'exception ;
// - le résumé fusionné garde la moyenne exacte à 0,05 près ; au-delà de 7 jours la courbe est le plus haut de l'heure (pas 60).
// Rien ne sort sur le vrai réseau : l'archive est une base en mémoire.

import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { signFeedbackAdmin } from '../feedback';
import { REPO_ROOT } from './i18n-scan';
import { SERVICE_DIR } from './fausse-d1';

const VPS = path.join(SERVICE_DIR, 'vps-stats');
const CONSOLE = path.join(REPO_ROOT, 'interne', 'gestion-retours');
const DAYMS = 86_400_000;
const NOW = Date.UTC(2026, 11, 16, 10, 0);
const jour = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const minuteDe = (j: string, hh = 0, mm = 0) => Date.parse(`${j}T00:00:00Z`) / 60_000 + hh * 60 + mm;

interface Lecture {
  creerService(o: { ouvrir: () => unknown; env?: Record<string, string>; maintenant?: () => number }): (r: Request) => Promise<Response>;
  calculerPeriode(db: unknown, o: { from: string; to: string; pas?: number; courbe?: boolean }): Record<string, any>;
  expandReleves(rows: unknown[], hi: number, now: number): { m: number; rows: unknown[]; comble: boolean }[];
  RESEAU_FILL_SLOTS: number;
  RESEAU_STEP_MIN: number;
}
interface WorkerStats {
  expandReleves: Lecture['expandReleves'];
  RESEAU_FILL_SLOTS: number;
  RESEAU_STEP_MIN: number;
}
interface Archive {
  ouvrirArchive(f: string): any;
}
interface Module {
  COUPURE_JOURS: number;
  coupureJour(now: number): string;
  besoinArchive(from: string, now: number): boolean;
  routeArchive(o: { from: string; to: string; pas: number; courbe: boolean }): string;
  completer(d: Record<string, any>, o: Record<string, any>): Promise<Record<string, any>>;
  lireSources(t?: string): { serveurDepuis: number | null };
  apprendreServeur(a: { serveurDepuis: number | null }, mesureur: string, now: number): string | undefined;
  fusionnerReseau(base: Record<string, any>, a: any, w: any): Record<string, any>;
}
const lecture = () => import(pathToFileURL(path.join(VPS, 'lecture-stats.mjs')).href) as Promise<Lecture>;
const workerStats = () => import(pathToFileURL(path.join(SERVICE_DIR, 'statistiques.mjs')).href) as Promise<WorkerStats>;
const archiveMod = () => import(pathToFileURL(path.join(VPS, 'archive-stats.mjs')).href) as Promise<Archive>;
const mod = () => require(path.join(CONSOLE, 'statistiques-archive.cjs')) as Module;

/** Une archive en mémoire : `jusqua` au début du jour donné, des relevés du réseau (m, pays, en ligne, en partie) et des pics d'heure. */
async function archive(jusquaJour: string, releves: [number, string, number, number][], pics: [number, number][] = []) {
  const { ouvrirArchive } = await archiveMod();
  const db = ouvrirArchive(':memory:');
  const r = db.prepare('INSERT INTO reseau_releves (m, country, online, playing) VALUES (?, ?, ?, ?)');
  for (const x of releves) r.run(...x);
  const p = db.prepare('INSERT INTO stats_pic_heure (h, pic) VALUES (?, ?)');
  for (const x of pics) p.run(...x);
  db.prepare("INSERT INTO archive_meta (cle, valeur) VALUES ('jusqua', ?)").run(String(minuteDe(jusquaJour)));
  return db;
}

// ── Le service de lecture ───────────────────────────────────────────────────────────────────────────────────────────────

/** Le service referme la base après chaque demande : en mémoire, on lui prête la même base sans la fermer. */
const partage = (db: any) => ({ prepare: (s: string) => db.prepare(s), close: () => undefined });

function cles() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pk = Buffer.from(publicKey.export({ format: 'jwk' }).x as string, 'base64url').toString('hex');
  return { pk, pem: privateKey.export({ type: 'pkcs8', format: 'pem' }) as string };
}

async function appeler(svc: (r: Request) => Promise<Response>, pem: string | null, cible: string, now: number, method = 'GET') {
  const headers: Record<string, string> = pem ? signFeedbackAdmin(pem, method, cible, '', now) : {};
  headers['cf-connecting-ip'] = `203.0.113.${Math.floor(Math.random() * 200)}`;
  return svc(new Request(new URL(cible, 'https://stats.cyberpinball.com'), { method, headers }));
}

test('le service de lecture : signature d’administration seule, GET seul, pas de rejeu, 503 sans archive', async () => {
  const { creerService } = await lecture();
  const { pk, pem } = cles();
  const autre = cles();
  const db = await archive('2026-12-16', [[minuteDe('2026-12-10', 8), 'FR', 3, 1]]);
  const svc = creerService({ ouvrir: () => partage(db), env: { ADMIN_PUBLIC_KEY: pk }, maintenant: () => NOW });
  const cible = '/archive/v1/etat';
  assert.equal((await appeler(svc, pem, cible, NOW)).status, 200, 'la signature de la console passe');
  assert.equal((await appeler(svc, null, cible, NOW)).status, 403, 'sans signature');
  assert.equal((await appeler(svc, autre.pem, cible, NOW + 1)).status, 403, 'autre clé');
  assert.equal((await appeler(svc, pem, cible, NOW - 3_600_000)).status, 403, 'date périmée');
  assert.equal((await appeler(svc, pem, cible, NOW)).status, 409, 'même date signée : rejeu refusé');
  assert.equal((await appeler(svc, pem, '/archive/v1/etat', NOW + 5, 'POST')).status, 405, 'lecture seule : aucun POST');
  assert.equal((await appeler(svc, pem, '/archive/v1/periode?from=2026-12-10&to=2026-12-01', NOW + 6)).status, 400, 'période à l’envers');
  assert.equal((await appeler(svc, pem, '/archive/v1/periode?from=2026-12-01&to=2026-12-10&pas=7', NOW + 7)).status, 400, 'pas inconnu');
  assert.equal((await appeler(svc, pem, '/archive/v1/ailleurs', NOW + 8)).status, 404);
  const absente = creerService({ ouvrir: () => { throw new Error('absente'); }, env: { ADMIN_PUBLIC_KEY: pk }, maintenant: () => NOW });
  assert.equal((await appeler(absente, pem, cible, NOW + 9)).status, 503, 'archive absente : la console se replie sur le Worker');
  assert.equal((await absente(new Request('https://stats.cyberpinball.com/sante'))).status, 200, 'la santé ne demande pas de clé');
});

test('la réponse de l’archive n’a que des comptes par pays : aucun identifiant', async () => {
  const { creerService } = await lecture();
  const { pk, pem } = cles();
  const db = await archive('2026-12-16', [[minuteDe('2026-12-10', 8), 'FR', 3, 1], [minuteDe('2026-12-10', 8), 'US', 2, 0]], [[Math.floor(minuteDe('2026-12-10', 8) / 60), 4]]);
  const svc = creerService({ ouvrir: () => partage(db), env: { ADMIN_PUBLIC_KEY: pk }, maintenant: () => NOW });
  const r = await appeler(svc, pem, '/archive/v1/periode?from=2026-12-10&to=2026-12-10&pas=5&courbe=1', NOW);
  const texte = await r.text();
  const j = JSON.parse(texte);
  assert.deepEqual(Object.keys(j).sort(), ['courbe', 'from', 'jusqua', 'reseau', 'to', 'v'].sort());
  assert.deepEqual(Object.keys(j.reseau).sort(), ['jours', 'pays', 'releves', 'sommeO', 'sommeP'].sort());
  assert.deepEqual(Object.keys(j.reseau.pays[0]).sort(), ['pays', 'pic', 'sommeO', 'sommeP']);
  assert.deepEqual(Object.keys(j.courbe).sort(), ['bornes', 'reseau']);
  assert.doesNotMatch(texte, /pseudo|nick|cle|key|ip"/i);
  assert.equal(j.reseau.sommeO, 5 * 2, 'deux créneaux (relevé + un comblé) : 5 en ligne chacun');
});

test('le service ne rend rien au-delà de `jusqua` : le jour en cours reste au Worker', async () => {
  const { calculerPeriode } = await lecture();
  const db = await archive('2026-12-10', [[minuteDe('2026-12-09', 8), 'FR', 3, 1], [minuteDe('2026-12-10', 8), 'FR', 9, 9]]);
  const r = calculerPeriode(db, { from: '2026-12-09', to: '2026-12-12' });
  assert.ok(r.courbe.reseau.points.every((p: { m: number }) => p.m < minuteDe('2026-12-10')), 'aucun point à partir de la jonction');
  assert.equal(r.reseau.releves, 2);
});

test('les créneaux comblés du service sont ceux du Worker (même règle, mêmes lignes)', async () => {
  const l = await lecture();
  const w = await workerStats();
  assert.equal(l.RESEAU_FILL_SLOTS, w.RESEAU_FILL_SLOTS);
  assert.equal(l.RESEAU_STEP_MIN, w.RESEAU_STEP_MIN);
  const base = minuteDe('2026-12-10', 8);
  const rows = [
    { m: base, country: 'FR', online: 2, playing: 1 },
    { m: base + 10, country: 'FR', online: 3, playing: 0 },
    { m: base + 60, country: 'FR', online: 1, playing: 0 },
  ];
  const hi = base + 200;
  assert.deepEqual(l.expandReleves(rows, hi, hi), w.expandReleves(rows, hi, hi));
});

test('un trou de console fermée reste un trou : aucun point n’est inventé entre deux relevés lointains', async () => {
  const { calculerPeriode } = await lecture();
  const base = minuteDe('2026-12-10', 8);
  const db = await archive('2026-12-16', [[base, 'FR', 2, 1], [base + 180, 'FR', 4, 1]]);
  const pts = calculerPeriode(db, { from: '2026-12-10', to: '2026-12-10' }).courbe.reseau.points.map((p: { m: number }) => p.m);
  assert.deepEqual(pts, [base, base + 5, base + 180, base + 185]);
});

test('l’heure : au pas de 60, la courbe est le plus haut de chaque heure', async () => {
  const { calculerPeriode } = await lecture();
  const base = minuteDe('2026-12-10', 8);
  const db = await archive('2026-12-16', [[base, 'FR', 2, 0], [base + 5, 'FR', 7, 3], [base + 10, 'FR', 4, 1]]);
  const pts = calculerPeriode(db, { from: '2026-12-10', to: '2026-12-10', pas: 60 }).courbe.reseau.points;
  assert.equal(pts.length, 1);
  assert.deepEqual(pts[0], { m: base, o: 7, p: 3 });
});

// ── La console : quand demander l'archive ───────────────────────────────────────────────────────────────────────────────

test('l’archive n’est demandée que pour une période qui remonte au-delà de la coupure', () => {
  const m = mod();
  assert.equal(m.COUPURE_JOURS, 85);
  assert.equal(m.coupureJour(NOW), jour(NOW - 85 * DAYMS));
  assert.equal(m.besoinArchive(jour(NOW - 7 * DAYMS), NOW), false, '7 jours : le Worker a tout');
  assert.equal(m.besoinArchive(jour(NOW - 84 * DAYMS), NOW), false);
  assert.equal(m.besoinArchive(jour(NOW - 90 * DAYMS), NOW), true, '90 jours et plus : le Worker a purgé le détail');
  assert.equal(m.besoinArchive(jour(NOW - 395 * DAYMS), NOW), true, '13 mois');
  assert.equal(m.routeArchive({ from: '2026-01-01', to: '2026-02-01', pas: 60, courbe: true }), '/archive/v1/periode?from=2026-01-01&to=2026-02-01&pas=60&courbe=1');
});

// ── La console : la jonction et le repli ────────────────────────────────────────────────────────────────────────────────

const FROM = jour(NOW - 100 * DAYMS);
const TO = jour(NOW);
const JONCTION = jour(NOW - 2 * DAYMS);
const MJ = minuteDe(JONCTION);

/** Ce que le Worker rend : détail seulement depuis `JONCTION - 3 jours` (le plus ancien qu'il garde), résumé de sa partie récente. */
const workerD = (extra: Record<string, any> = {}) => ({
  courbe: {
    bornes: [{ h: MJ / 60 - 2, pic: 1 }, { h: MJ / 60 + 1, pic: 5 }],
    reseau: { pas: 60, points: [{ m: MJ - 120, o: 1, p: 0 }, { m: MJ + 60, o: 6, p: 2 }] },
  },
  reseau: { releves: 100, jours: 100, gardeJours: 90, moyenne: 2, moyennePartie: 1, pic: 9, picPartie: 4, pays: [] },
  ...extra,
});
const aReponse = (extra: Record<string, any> = {}) => ({
  v: 1,
  jusqua: MJ,
  courbe: { bornes: [{ h: MJ / 60 - 100, pic: 3 }, { h: MJ / 60 - 2, pic: 2 }], reseau: { pas: 60, points: [{ m: MJ - 6000, o: 4, p: 1 }, { m: MJ - 120, o: 3, p: 1 }] } },
  reseau: { releves: 300, jours: 100, sommeO: 600, sommeP: 150, pays: [{ pays: 'FR', sommeO: 600, pic: 8, sommeP: 150 }] },
  ...extra,
});

test('la jonction ne double rien : l’archive avant `jusqua`, le Worker à partir de `jusqua`', async () => {
  const m = mod();
  const d = workerD();
  const out = await m.completer(d, {
    from: FROM, to: TO, now: NOW,
    lireArchive: async () => aReponse(),
    lireWorker: async () => ({ reseau: { releves: 100, jours: 2, moyenne: 4, moyennePartie: 1, pays: [{ pays: 'FR', moyenne: 4, pic: 9, partie: 1 }] } }),
    periodeWorker: (from: string, to: string) => ({ route: `/api/admin/statistiques?from=${from}&to=${to}` }),
  });
  assert.equal(out.archive.statut, 'ok');
  assert.equal(out.archive.jusquaJour, JONCTION);
  const ms = out.courbe.reseau.points.map((p: { m: number }) => p.m);
  assert.deepEqual(ms, [MJ - 6000, MJ - 120, MJ + 60], 'chaque minute une seule fois, triée : le point du Worker avant la jonction est abandonné');
  const hs = out.courbe.bornes.map((b: { h: number }) => b.h);
  assert.deepEqual(hs, [MJ / 60 - 100, MJ / 60 - 2, MJ / 60 + 1]);
  assert.equal(new Set(ms).size, ms.length);
  // 300 relevés de l'archive (somme 600) + 100 du Worker (moyenne 4) : (600 + 400) / 400 = 2,5
  assert.equal(out.reseau.releves, 400);
  assert.equal(out.reseau.moyenne, 2.5);
  assert.equal(out.reseau.pic, 9, 'le pic vient des pics par jour du Worker, inchangé');
  assert.equal(out.reseau.gardeJours, null, 'plus de limite de 90 jours à annoncer');
  assert.equal(out.reseau.pays[0].pic, 9);
});

test('la partie du Worker est relue à partir de la jonction seulement', async () => {
  const m = mod();
  const lues: string[] = [];
  await m.completer(workerD(), {
    from: FROM, to: TO, now: NOW,
    lireArchive: async () => aReponse(),
    lireWorker: async (route: string) => { lues.push(route); return { reseau: { releves: 1, jours: 1, moyenne: 1, moyennePartie: 0, pays: [] } }; },
    periodeWorker: (from: string, to: string) => ({ route: `/api/admin/statistiques?from=${from}&to=${to}` }),
  });
  assert.deepEqual(lues, [`/api/admin/statistiques?from=${JONCTION}&to=${TO}`]);
});

test('sans archive utile, la réponse du Worker passe telle quelle', async () => {
  const m = mod();
  let appels = 0;
  const d = workerD();
  const out = await m.completer(d, { from: jour(NOW - 7 * DAYMS), to: TO, now: NOW, lireArchive: async () => { appels += 1; return null; }, lireWorker: async () => null, periodeWorker: () => ({ route: '' }) });
  assert.equal(appels, 0, 'aucune requête vers le VPS pour une période récente');
  assert.equal(out.archive.statut, 'inutile');
  assert.deepEqual(out.courbe, d.courbe);
  assert.deepEqual(out.reseau, d.reseau);
});

test('archive injoignable, illisible ou vide : le Worker seul, la raison dite, jamais d’exception', async () => {
  const m = mod();
  const d = workerD();
  const cas: [string, () => Promise<any>, string][] = [
    ['injoignable', async () => { throw new Error('fetch failed'); }, 'injoignable'],
    ['illisible', async () => ({ v: 9 }), 'injoignable'],
    ['vide', async () => ({ v: 1, jusqua: MJ, courbe: null, reseau: null }), 'vide'],
  ];
  for (const [nom, lire, statut] of cas) {
    const out = await m.completer(d, { from: FROM, to: TO, now: NOW, lireArchive: lire, lireWorker: async () => null, periodeWorker: () => ({ route: '' }) });
    assert.equal(out.archive.statut, statut, nom);
    assert.deepEqual(out.courbe, d.courbe, `${nom} : la courbe du Worker intacte`);
    assert.deepEqual(out.reseau, d.reseau, `${nom} : le résumé du Worker intact`);
  }
  const raison = await m.completer(d, { from: FROM, to: TO, now: NOW, lireArchive: async () => { throw new Error('fetch failed'); }, lireWorker: async () => null, periodeWorker: () => ({ route: '' }) });
  assert.match(raison.archive.raison, /fetch failed/);
  // La partie récente illisible : on ne mélange pas une moitié d'historique avec un résumé faux.
  const partie = await m.completer(d, { from: FROM, to: TO, now: NOW, lireArchive: async () => aReponse(), lireWorker: async () => { throw new Error('429'); }, periodeWorker: () => ({ route: '' }) });
  assert.equal(partie.archive.statut, 'injoignable');
  assert.deepEqual(partie.reseau, d.reseau);
});

test('au-delà de 7 jours, la courbe demandée à l’archive est le plus haut de l’heure ; jusqu’à 2 jours, toutes les 5 minutes', async () => {
  const m = mod();
  const routes: string[] = [];
  const lireArchive = async (r: string) => { routes.push(r); throw new Error('x'); };
  await m.completer({ reseau: {} }, { from: FROM, to: TO, now: NOW, lireArchive, lireWorker: async () => null, periodeWorker: () => ({ route: '' }) });
  await m.completer({ courbe: { bornes: [], reseau: { pas: 5, points: [] } }, reseau: {} }, { from: FROM, to: TO, now: NOW, lireArchive, lireWorker: async () => null, periodeWorker: () => ({ route: '' }) });
  assert.match(routes[0] ?? '', /pas=60&courbe=0/, 'sans courbe : le résumé seul, au pas de l’heure');
  assert.match(routes[1] ?? '', /pas=5&courbe=1/, 'le pas du Worker est repris');
});

test('le résumé fusionné : moyenne exacte à 0,05 près, pays triés et plafonnés', () => {
  const m = mod();
  const base = { moyenne: 0, pic: 11 };
  const a = { releves: 1000, jours: 10, sommeO: 3000, sommeP: 500, pays: [{ pays: 'FR', sommeO: 2000, pic: 5, sommeP: 400 }, { pays: 'DE', sommeO: 1000, pic: 3, sommeP: 100 }] };
  const w = { releves: 100, jours: 1, moyenne: 5.1, moyennePartie: 1, pays: [{ pays: 'DE', moyenne: 5.1, pic: 9, partie: 1 }] };
  const r = m.fusionnerReseau(base, a, w);
  const exact = (3000 + 5.1 * 100) / 1100;
  assert.ok(Math.abs(r.moyenne - exact) < 0.05);
  assert.equal(r.releves, 1100);
  assert.equal(r.jours, 11);
  assert.equal(r.pic, 11);
  assert.deepEqual(r.pays.map((c: { pays: string }) => c.pays), ['FR', 'DE'], 'FR 2000 contre DE 1510');
  assert.equal(r.pays.find((c: { pays: string }) => c.pays === 'DE').pic, 9);
  assert.deepEqual(m.fusionnerReseau(base, null, null), base, 'rien à fusionner : le résumé du Worker');
  const beaucoup = { releves: 10, jours: 1, sommeO: 10, sommeP: 0, pays: Array.from({ length: 50 }, (_, i) => ({ pays: `P${String(i).padStart(2, '0')}`, sommeO: 1, pic: 1, sommeP: 0 })) };
  assert.equal(m.fusionnerReseau(base, beaucoup, null).pays.length, 30);
});

// ── Qui mesure : la console ou le VPS ───────────────────────────────────────────────────────────────────────────────────

test('la console apprend une fois la date où le serveur du VPS a mesuré, et ne la réécrit pas', () => {
  const m = mod();
  assert.deepEqual(m.lireSources(undefined), { serveurDepuis: null });
  assert.deepEqual(m.lireSources('pas du json'), { serveurDepuis: null });
  const ecrit = m.apprendreServeur({ serveurDepuis: null }, 'observateur', NOW);
  assert.ok(ecrit);
  assert.equal(m.lireSources(ecrit).serveurDepuis, NOW);
  assert.equal(m.apprendreServeur({ serveurDepuis: null }, 'console', NOW), undefined, 'la console elle-même ne prouve rien');
  assert.equal(m.apprendreServeur({ serveurDepuis: NOW - DAYMS }, 'observateur', NOW), undefined, 'déjà appris : jamais réécrit');
});

// ── Les textes ─────────────────────────────────────────────────────────────────────────────────────────────────────────

test('les textes disent la vraie source de chaque période et le repli sans archive', async () => {
  const fs = await import('node:fs');
  const direct = fs.readFileSync(path.join(CONSOLE, 'statistiques-direct.js'), 'utf8');
  assert.match(direct, /Historique fin indisponible : archive du VPS injoignable/, 'mention claire sans erreur bloquante');
  assert.match(direct, /serveurDepuis/, 'la source dépend de ce que la console a vu mesurer');
  const main = fs.readFileSync(path.join(CONSOLE, 'main.cjs'), 'utf8');
  assert.match(main, /CYBERPINBALL_ARCHIVE/, 'l’archive se coupe par une variable');
  assert.match(main, /archiveStats\.completer/);
  const lectureSource = fs.readFileSync(path.join(VPS, 'lecture-stats.mjs'), 'utf8');
  assert.doesNotMatch(lectureSource, /PRIVATE KEY|privateKey|sign\(/, 'aucun secret ni signature sur le VPS : la clé publique seule');
});
