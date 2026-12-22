// Statistiques d'usage, côté service (packages/service-telephone/statistiques.mjs) : réception des lots
// des bornes et tableau de bord de l'administrateur.
//
// Invariants fixés ici :
// - un envoi construit par le cœur (statistiques.ts) est accepté, rangé (une ligne par lot, sans identifiant),
//   et son pays vient de la requête ;
// - un envoi invalide (champ inconnu, nom hors liste, nom de table ressemblant à un chemin ou une adresse,
//   nombre hors borne, jour hors fenêtre, trop gros, non JSON) est refusé et n'écrit rien ;
// - rien ne relie deux lignes à une même borne : la table n'a aucune colonne d'identifiant ;
// - aucune adresse IP n'est rangée ; les envois sont limités par adresse ;
// - la lecture du tableau de bord exige la signature d'administration ;
// - les listes fermées du service sont celles du cœur ; la rétention se calcule par cohorte hebdomadaire.

import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import {
  buildUsageBatch,
  newUsageLog,
  noteUsageGame,
  noteUsageLaunch,
  noteUsageFunction,
  noteUsageMenu,
  noteUsageScreen,
  setUsageOption,
  USAGE_FUNCTIONS,
  USAGE_LIMITS,
  USAGE_MENUS,
  USAGE_SCREENS,
  type UsageBatch,
} from '../statistiques';
import { memoryD1, SERVICE_DIR } from './fausse-d1';

const NOW = Date.UTC(2026, 11, 10, 12);
const DAY = 86_400_000;

interface StatsModule {
  STATS_SCREENS: string[];
  STATS_MENUS: string[];
  STATS_FUNCTIONS: string[];
  STATS_LIMITS: Record<string, number>;
  checkBatch(raw: unknown, now: number): { ok: boolean; why?: string };
  checkLive(raw: unknown): { ok: boolean; why?: string };
  versionBefore(v: string, first: string): boolean;
  STATS_FIRST_LOT_VERSION: string;
  STATS_FIRST_LIVE_VERSION: string;
  computeDashboard(input: { lots: unknown[]; cohorts: unknown[]; jours?: unknown[]; from: string; to: string; today: string }): {
    retention: { cohorte: string; nouvelles: number; semaines: (number | null)[] }[];
    jours: { d: string; installations: number; nouvelles: number; parties: number; joueurs: number }[];
    semaines: { w: string; actifs: number }[];
    couverture: Record<string, number>;
    totaux: Record<string, number | null>;
    coherence: string[];
  };
  coherence(input: { days: { d: string; installations: number; nouvelles: number; parties: number; joueurs: number; connexions: number }[]; countries: { installations: number; parties: number }[]; versions: Record<string, Record<string, number>> }): string[];
}
interface WorkerModule {
  default: { fetch(request: Request, env: unknown, ctx: unknown, now?: number): Promise<Response>; scheduled(event: unknown, env: unknown, ctx: unknown, now?: number): Promise<void> };
  ADMIN_PREFIX: string;
}
const loadWorker = () => import(pathToFileURL(path.join(SERVICE_DIR, 'worker.mjs')).href) as Promise<WorkerModule>;
const loadStats = () => import(pathToFileURL(path.join(SERVICE_DIR, 'statistiques.mjs')).href) as Promise<StatsModule>;

function service(options: { limit?: (key: string) => boolean } = {}) {
  const d1 = memoryD1();
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pk = Buffer.from(publicKey.export({ format: 'jwk' }).x as string, 'base64url').toString('hex');
  const limited: string[] = [];
  const LIMITE = { async limit({ key }: { key: string }) { limited.push(key); return { success: options.limit ? options.limit(key) : true }; } };
  const env = { RETOURS: d1, ADMIN_PUBLIC_KEY: pk, LIMITE, ADMIN_CACHE_MS: '0' };
  const call = async (method: string, url: string, body?: string, headers: Record<string, string> = {}, cf?: { country?: string }) => {
    const w = await loadWorker();
    const request = new Request(new URL(url, 'https://t.cyberpinball.com'), { method, headers: { 'CF-Connecting-IP': '203.0.113.77', ...headers }, ...(body === undefined ? {} : { body }) });
    if (cf) Object.defineProperty(request, 'cf', { value: cf });
    return w.default.fetch(request, env, {}, NOW);
  };
  const adminGet = async (target: string, sign = true) => {
    const w = await loadWorker();
    const date = String(NOW);
    const hash = crypto.createHash('sha256').update('').digest('hex');
    const sig = crypto.sign(null, Buffer.from(`${w.ADMIN_PREFIX}GET\n${target}\n${date}\n${hash}`, 'utf8'), privateKey).toString('base64');
    return call('GET', target, undefined, sign ? { 'X-Retours-Date': date, 'X-Retours-Signature': sig } : {});
  };
  const rows = (sql: string) => d1.prepare(sql).bind().all().then((r: { results: Record<string, unknown>[] }) => r.results);
  return { call, adminGet, rows, limited, d1 };
}

/** Un envoi réel : construit par le cœur d'après quelques gestes de jeu inventés (premier jour d'une installation neuve). */
function sampleBatch(fresh = true): UsageBatch {
  const day = '2026-12-09';
  const log = newUsageLog(day, fresh);
  noteUsageLaunch(log, day, '0.2.7-essai.36');
  noteUsageScreen(log, day, 'roue');
  noteUsageFunction(log, day, 'jukebox');
  noteUsageMenu(log, day, 'vr');
  noteUsageGame(log, day, { table: 'Table d’essai (Exemple 1990)', seconds: 600, crashed: false, player: 'aaaaaaaa' });
  noteUsageGame(log, day, { table: 'Table d’essai (Exemple 1990)', seconds: 120, crashed: true, player: 'bbbbbbbb', vr: true });
  const batch = buildUsageBatch(log, { today: '2026-12-10', hardware: () => ({ scr: 3, mode: 'borne', vr: true, gpu: 'Carte Exemple 3000', win: '10.0.26100', lang: 'fr' }) });
  assert.ok(batch);
  return batch;
}

const post = (s: ReturnType<typeof service>, body: unknown, cf: { country?: string } = { country: 'FR' }) => s.call('POST', '/api/statistiques', typeof body === 'string' ? body : JSON.stringify(body), {}, cf);

test('un envoi du cœur est accepté et rangé sans identifiant, le pays vient de la requête', async () => {
  const s = service();
  const r = await post(s, sampleBatch());
  assert.equal(r.status, 204);
  const lots = await s.rows('SELECT * FROM stats_lots');
  assert.equal(lots.length, 1);
  assert.equal(lots[0]!.country, 'FR');
  assert.equal(lots[0]!.g, 2);
  assert.equal(lots[0]!.c, 1);
  assert.equal(lots[0]!.pl, 2);
  assert.equal(lots[0]!.nw, 1);
  assert.equal(lots[0]!.wk, 1);
  // Aucune colonne ne peut identifier une borne ; ni l'adresse IP ni les empreintes de profils ne sont rangées.
  assert.deepEqual(Object.keys(lots[0]!).sort(), ['c', 'co', 'country', 'day', 'fn', 'g', 'gt', 'hw', 'id', 'mn', 'nw', 'pl', 's', 'sc', 'tb', 'u', 'ver', 'vx', 'wk']);
  const dump = JSON.stringify(lots);
  assert.ok(!dump.includes('203.0.113.77'));
  assert.ok(!dump.includes('aaaaaaaa') && !dump.includes('bbbbbbbb'));
});

test('options coupées : le socle est rangé, les colonnes d’options restent vides', async () => {
  const s = service();
  const day = '2026-12-09';
  const log = newUsageLog(day);
  for (const o of ['tables', 'technique', 'materiel', 'fonctions'] as const) setUsageOption(log, o, false);
  noteUsageLaunch(log, day, '0.2.7');
  noteUsageGame(log, day, { table: 'Table d’essai', seconds: 300, crashed: true, player: 'aaaaaaaa' });
  noteUsageFunction(log, day, 'jukebox');
  const batch = buildUsageBatch(log, { today: '2026-12-10', hardware: () => ({ scr: 1, mode: 'bureau', vr: false, lang: 'fr' }) })!;
  assert.equal(batch.lots[0]!.op, undefined);
  assert.equal((await post(s, batch)).status, 204);
  const row = (await s.rows('SELECT * FROM stats_lots'))[0]!;
  assert.equal(row.g, 1);
  assert.equal(row.s, 1);
  assert.equal(row.ver, '0.2.7', 'la version est dans le socle');
  for (const col of ['u', 'c', 'tb', 'gt', 'vx', 'hw', 'fn']) assert.equal(row[col], null, col);
});

test('un envoi invalide est refusé et n’écrit rien', async () => {
  const s = service();
  const good = sampleBatch();
  type Lot = Record<string, unknown> & { op: Record<string, unknown> };
  const clone = (): { v: unknown; lots: Lot[]; [k: string]: unknown } => JSON.parse(JSON.stringify(good));
  const cases: [string, (b: ReturnType<typeof clone>) => void][] = [
    ['champ inconnu', (b) => { b.profil = 'Alice'; }],
    ['identifiant d’installation', (b) => { b.id = '2d1f6b0e-7a3c-4c11-9b21-0123456789ab'; }],
    ['identifiant dans un lot', (b) => { b.lots[0]!.id = 'abc'; }],
    ['champ inconnu dans un lot', (b) => { b.lots[0]!.chemin = 'D:\\dossier\\x'; }],
    ['champ inconnu dans les options', (b) => { b.lots[0]!.op.pc = 'MON-PC'; }],
    ['champ inconnu dans le matériel', (b) => { (b.lots[0]!.op.hw as Record<string, unknown>)['Mon PC'] = 'MON-PC'; }],
    ['rubrique hors liste', (b) => { (b.lots[0]!.sc as Record<string, number>)['Secret!'] = 1; }],
    ['menu hors liste', (b) => { (b.lots[0]!.mn as Record<string, number>)['Mon menu'] = 1; }],
    ['fonction hors liste', (b) => { (b.lots[0]!.op.fn as string[]).push('Espionnage!'); }],
    ['nom de table avec un chemin', (b) => { b.lots[0]!.op.tb = { 'D:\\dossier\\tables\\x.vpx': [1, 1] }; }],
    ['nom de table avec une adresse', (b) => { b.lots[0]!.op.tb = { 'contact alice@example.com': [1, 1] }; }],
    ['nom de table avec un lien', (b) => { b.lots[0]!.op.tb = { 'voir https://exemple.test': [1, 1] }; }],
    ['trop de tables', (b) => { b.lots[0]!.op.tb = Object.fromEntries(Array.from({ length: USAGE_LIMITS.tables + 1 }, (_, i) => [`Table ${i}`, [1, 1]])); }],
    ['nombre hors borne', (b) => { b.lots[0]!.g = USAGE_LIMITS.games + 1; }],
    ['nombre négatif', (b) => { b.lots[0]!.s = -1; }],
    ['nombre décimal', (b) => { b.lots[0]!.pl = 1.5; }],
    ['jour trop ancien', (b) => { b.lots[0]!.d = '2025-01-01'; }],
    ['jour dans le futur', (b) => { b.lots[0]!.d = '2027-06-01'; }],
    ['jour en double', (b) => { b.lots.push({ ...b.lots[0]! }); }],
    ['installation neuve sans semaine', (b) => { delete b.lots[0]!.co; }],
    ['semaine qui n’est pas un lundi', (b) => { b.lots[0]!.co = '2026-12-09'; }],
    ['version libre', (b) => { (b.lots[0]! as unknown as Record<string, unknown>).v = 'ma version à moi'; }],
    ['carte graphique avec des caractères étranges', (b) => { (b.lots[0]!.op.hw as Record<string, unknown>).gpu = 'C:\\gpu'; }],
    ['écrans en trop', (b) => { (b.lots[0]!.op.hw as Record<string, unknown>).scr = 99; }],
    ['ancien format', (b) => { b.v = 1; }],
    ['aucun lot', (b) => { b.lots = []; }],
  ];
  for (const [name, change] of cases) {
    const bad = clone();
    change(bad);
    const r = await post(s, bad);
    assert.equal(r.status, 400, name);
  }
  assert.equal((await post(s, '{pas du json')).status, 400);
  assert.equal((await post(s, '[]')).status, 400);
  assert.equal((await post(s, `{"x":"${'a'.repeat(40_000)}"}`)).status, 413);
  assert.equal((await s.call('GET', '/api/statistiques')).status, 405);
  assert.equal((await s.rows('SELECT * FROM stats_lots')).length, 0);
});

test('les envois sont limités par adresse', async () => {
  const s = service({ limit: () => false });
  assert.equal((await post(s, sampleBatch())).status, 429);
  assert.deepEqual(s.limited, ['stats:203.0.113.77']);
  assert.equal((await s.rows('SELECT * FROM stats_lots')).length, 0);
});

test('un pays inconnu n’est pas rangé', async () => {
  const s = service();
  assert.equal((await post(s, sampleBatch(), { country: 'XX' })).status, 204);
  assert.equal((await s.rows('SELECT country FROM stats_lots'))[0]!.country, null);
});

test('le tableau de bord exige la signature d’administration', async () => {
  const s = service();
  await post(s, sampleBatch());
  // Les compteurs viennent du direct (stats_jour) : une installation active, nouvelle, deux joueurs, deux parties.
  await s.d1.prepare("INSERT INTO stats_jour (d, country, ver, j, n, s, g, pl) VALUES ('2026-12-09', 'FR', '0.2.7-essai.32', 1, 1, 1, 2, 2)").bind().run();
  assert.equal((await s.adminGet('/api/admin/statistiques', false)).status, 403);
  const forged = await s.call('GET', '/api/admin/statistiques', undefined, { 'X-Retours-Date': String(NOW), 'X-Retours-Signature': Buffer.alloc(64, 1).toString('base64') });
  assert.equal(forged.status, 403);
  const ok = await s.adminGet('/api/admin/statistiques?from=2026-12-01&to=2026-12-10');
  assert.equal(ok.status, 200);
  const board = (await ok.json()) as {
    totaux: Record<string, number | null>;
    pays: { pays: string; installations: number }[];
    tables: { nom: string; parties: number }[];
    fonctions: { nom: string }[];
    materiel: { gpu: { valeur: string }[] };
    couverture: Record<string, number>;
    coherence: string[];
  };
  assert.deepEqual(board.coherence, [], 'des chiffres cohérents ne lèvent aucun avertissement');
  assert.equal(board.totaux.parties, 2);
  assert.equal(board.totaux.plantages, 1);
  assert.equal(board.totaux.nouvelles, 1);
  assert.equal(board.totaux.joueurs, 2);
  assert.equal(board.totaux.partiesParJoueurEtParJour, 1);
  assert.deepEqual(board.pays.map((p) => p.pays), ['FR']);
  assert.equal(board.tables[0]!.parties, 2);
  assert.deepEqual(board.fonctions.map((f) => f.nom).sort(), ['jukebox', 'vr']);
  assert.equal(board.materiel.gpu[0]!.valeur, 'Carte Exemple 3000');
  assert.deepEqual(board.couverture, { lots: 1, tables: 1, types: 1, technique: 1, materiel: 1, materielPlus: 1, materielEcran: 0, fonctions: 1 });
  // Période mal formée ou trop longue : refusée.
  assert.equal((await s.adminGet('/api/admin/statistiques?from=hier&to=2026-12-10')).status, 400);
  assert.equal((await s.adminGet('/api/admin/statistiques?from=2020-01-01&to=2026-12-10')).status, 400);
});

test('la purge efface les lignes de plus de 13 mois', async () => {
  const s = service();
  const w = await loadWorker();
  await s.d1.prepare("INSERT INTO stats_lots (day, nw, wk, s, g, pl, sc, mn) VALUES ('2025-01-02', 0, 1, 1, 0, 0, '{}', '{}')").bind().run();
  await post(s, sampleBatch());
  // Le service garde la tâche de fond en vie (waitUntil) : le test l'attend, comme le ferait Cloudflare.
  const background: Promise<unknown>[] = [];
  await w.default.scheduled({}, { RETOURS: s.d1 }, { waitUntil: (p: Promise<unknown>) => background.push(p) }, NOW);
  await Promise.all(background);
  const left = await s.rows('SELECT day FROM stats_lots');
  assert.deepEqual(left.map((r) => r.day), ['2026-12-09']);
});

test('les listes fermées du service sont celles du cœur', async () => {
  const stats = await loadStats();
  assert.deepEqual([...stats.STATS_SCREENS].sort(), [...USAGE_SCREENS].sort());
  assert.deepEqual([...stats.STATS_FUNCTIONS].sort(), [...USAGE_FUNCTIONS].sort());
  assert.deepEqual([...stats.STATS_MENUS].sort(), [...USAGE_MENUS].sort());
  assert.deepEqual(stats.STATS_LIMITS, { ...USAGE_LIMITS });
  // Et le service accepte ce que produit le cœur, y compris une entrée de chaque liste.
  const log = newUsageLog('2026-12-09', true);
  for (const m of USAGE_MENUS) noteUsageMenu(log, '2026-12-09', m);
  for (const sc of USAGE_SCREENS) noteUsageScreen(log, '2026-12-09', sc);
  noteUsageLaunch(log, '2026-12-09', '0.2.7');
  for (const fn of USAGE_FUNCTIONS) noteUsageFunction(log, '2026-12-09', fn);
  const batch = buildUsageBatch(log, { today: '2026-12-10', hardware: () => ({ scr: 1, mode: 'bureau', vr: false, lang: 'en' }) })!;
  assert.deepEqual(stats.checkBatch(batch, NOW), { ok: true, batch, ignored: [] });
});

test('la rétention se calcule par semaine de cohorte : actifs de la semaine sur installations neuves, null tant que la semaine n’est pas finie', async () => {
  const stats = await loadStats();
  const lot = (day: string, p: { nw?: boolean; co?: string; wk?: boolean }) => ({ day, country: 'FR', nw: p.nw ? 1 : 0, co: p.co ?? null, wk: p.wk === false ? 0 : 1, s: 1, g: 1, pl: 1, sc: '{}', mn: '{}', ver: null, u: null, c: null, tb: null, hw: null, fn: null });
  // Cohorte du lundi 2026-11-02 : trois installations neuves ; deux sont actives la semaine suivante, une la semaine d'après.
  const co = '2026-11-02';
  const cohorts = [
    lot('2026-11-02', { nw: true, co }),
    lot('2026-11-03', { nw: true, co }),
    lot('2026-11-04', { nw: true, co }),
    lot('2026-11-04', { co, wk: false }),
    lot('2026-11-09', { co }),
    lot('2026-11-10', { co }),
    lot('2026-11-16', { co }),
    lot('2026-12-07', { nw: true, co: '2026-12-07' }),
  ];
  const jours = [{ d: '2026-11-04', country: 'FR', ver: '', j: 2, n: 1, s: 2, g: 2, pl: 2 }];
  const board = stats.computeDashboard({ lots: cohorts, cohorts, jours, from: '2026-11-01', to: '2026-12-10', today: '2026-12-10' });
  const c = board.retention.find((r) => r.cohorte === co)!;
  assert.equal(c.nouvelles, 3);
  assert.equal(c.semaines[0], 1);
  assert.equal(c.semaines[1], 0.667);
  assert.equal(c.semaines[2], 0.333);
  assert.equal(c.semaines[3], 0);
  const recent = board.retention.find((r) => r.cohorte === '2026-12-07')!;
  assert.equal(recent.semaines[0], null);
  assert.equal(recent.semaines[1], null);
  // Installations du jour et nouvelles : une seule source, le direct agrégé par jour (stats_jour), pas les lots.
  const nov4 = board.jours.find((d) => d.d === '2026-11-04')!;
  assert.equal(nov4.installations, 2);
  assert.equal(nov4.nouvelles, 1);
  // Les options absentes ne comptent pas comme des zéros.
  assert.equal(board.totaux.minutes, null);
  assert.equal(board.totaux.plantages, null);
  assert.equal(board.couverture.tables, 0);
  assert.equal(DAY, 86_400_000);
});

test('la version d’un lot : celle du jour mesuré, envoyée plus tard par une version plus récente ; jamais une version d’avant l’envoi', async () => {
  const stats = await loadStats();
  // Un lot du 9/12 mesuré en essai.35, envoyé le 11/12 après deux mises à jour : la version du lot reste celle du jour mesuré.
  const log = newUsageLog('2026-12-09', false);
  noteUsageLaunch(log, '2026-12-09', '0.2.7-essai.35');
  noteUsageLaunch(log, '2026-12-11', '0.2.7-essai.44');
  const batch = buildUsageBatch(log, { today: '2026-12-11', hardware: () => ({ scr: 1, mode: 'bureau', vr: false, lang: 'fr' }) });
  assert.equal(batch?.lots[0]?.v, '0.2.7-essai.35', 'la version du lot est celle du jour mesuré, pas de l’appli qui envoie');
  assert.equal(stats.checkBatch(batch, NOW + DAY).ok, true, 'ce lot est valable : essai.35 est la première version qui envoie des lots');
  // L’ordre des versions : finale après ses préversions, majeures et mineures comparées en nombres.
  assert.equal(stats.versionBefore('0.2.7-essai.9', '0.2.7-essai.35'), true);
  assert.equal(stats.versionBefore('0.2.7-essai.35', '0.2.7-essai.35'), false);
  assert.equal(stats.versionBefore('0.2.7', '0.2.7-essai.35'), false, 'la finale vient après ses préversions');
  assert.equal(stats.versionBefore('0.2.6', '0.2.7-essai.35'), true, 'une finale plus ancienne ne contient pas les statistiques');
  assert.equal(stats.versionBefore('0.10.0', '0.2.7-essai.35'), false, 'comparée en nombres, pas en texte');
  assert.equal(stats.versionBefore('1.0.0-essai.1', '0.2.7-essai.35'), false);
  // Refus d’une version d’avant les envois : un lot (avant essai.35) et un battement (avant essai.39).
  for (const v of ['0.2.7-essai.34', '0.2.6', '0.1.0']) {
    const old = JSON.parse(JSON.stringify(batch)) as UsageBatch;
    old.lots[0]!.v = v;
    assert.deepEqual(stats.checkBatch(old, NOW + DAY), { ok: false, why: 'version' }, `un lot en ${v} ne peut pas exister`);
  }
  assert.equal(stats.checkLive({ v: 2, ev: { v: '0.2.7-essai.39', j: 1 } }).ok, true);
  assert.deepEqual(stats.checkLive({ v: 2, ev: { v: '0.2.7-essai.38', j: 1 } }), { ok: false, why: 'version' }, 'le direct n’existe qu’à partir d’essai.39');
  assert.equal(stats.checkLive({ v: 2, ev: { j: 1 } }).ok, true, 'sans version : accepté, comme avant');
});

test('la répartition des versions vient du socle : comptée même sans l’option technique, jour par jour, finales et préversions séparées', async () => {
  const stats = await loadStats();
  const lot = (day: string, ver: string | null, p: { u?: number | null; c?: number | null } = {}) => ({ day, country: 'FR', nw: 0, co: null, wk: 1, s: 1, g: 4, pl: 1, sc: '{}', mn: '{}', ver, u: p.u ?? null, c: p.c ?? null, tb: null, hw: null, fn: null });
  const board = (stats.computeDashboard as unknown as (a: unknown) => { versions: { version: string; installations: number; plantages: number | null }[]; versionsJours: unknown[]; couverture: { technique: number } })({
    lots: [lot('2026-11-02', '0.2.6'), lot('2026-11-02', '0.2.6'), lot('2026-11-02', '0.2.7-essai.1', { u: 1, c: 2 }), lot('2026-11-03', '0.2.7-essai.1'), lot('2026-11-03', null)],
    cohorts: [],
    jours: [
      { d: '2026-11-02', country: 'FR', ver: '0.2.6', j: 2, n: 0, s: 2, g: 8, pl: 2 },
      { d: '2026-11-02', country: 'FR', ver: '0.2.7-essai.1', j: 1, n: 0, s: 1, g: 4, pl: 1 },
      { d: '2026-11-03', country: 'FR', ver: '0.2.7-essai.1', j: 1, n: 0, s: 1, g: 4, pl: 1 },
    ],
    from: '2026-11-02',
    to: '2026-11-03',
    today: '2026-11-04',
  });
  const final = board.versions.find((v) => v.version === '0.2.6');
  const pre = board.versions.find((v) => v.version === '0.2.7-essai.1');
  assert.equal(final!.installations, 2);
  assert.equal(final!.plantages, null, 'plantages inconnus : l’option technique n’a rien envoyé');
  assert.equal(pre!.installations, 2);
  assert.equal(pre!.plantages, 2);
  assert.deepEqual(board.versionsJours, [
    { d: '2026-11-02', n: { '0.2.6': 2, '0.2.7-essai.1': 1 } },
    { d: '2026-11-03', n: { '0.2.7-essai.1': 1 } },
  ]);
  assert.equal(board.couverture.technique, 1, 'la couverture de la technique ne compte que les lots qui l’ont envoyée');
});

test('la cohérence : des chiffres justes ne disent rien, des chiffres contradictoires sont signalés', async () => {
  const stats = await loadStats();
  const jours = [
    { d: '2026-12-08', country: 'FR', ver: '0.2.7-essai.1', j: 3, n: 1, s: 4, g: 9, pl: 3 },
    { d: '2026-12-08', country: 'US', ver: '0.2.6', j: 2, n: 0, s: 2, g: 4, pl: 2 },
    { d: '2026-12-09', country: 'FR', ver: '0.2.7-essai.1', j: 5, n: 2, s: 6, g: 10, pl: 4 },
  ];
  const board = stats.computeDashboard({ lots: [], cohorts: [], jours, from: '2026-12-08', to: '2026-12-09', today: '2026-12-10' });
  assert.deepEqual(board.coherence, []);
  const [a, b] = board.jours;
  assert.equal(a!.installations, 5, 'deux pays, deux versions : additionnés une seule fois');
  assert.equal(b!.installations, 5);
  // Invariants : nouvelles <= actives, parties et joueurs vont ensemble, somme par pays = total.
  for (const j of board.jours as { installations: number; nouvelles: number; parties: number; joueurs: number }[]) {
    assert.ok(j.nouvelles <= j.installations);
    assert.equal(j.parties > 0, j.joueurs > 0);
  }
  const days = (x: object) => [{ d: '2026-12-09', installations: 2, nouvelles: 1, parties: 4, joueurs: 2, connexions: 2, ...x }];
  const countries = [{ installations: 2, parties: 4 }];
  const bad = (x: object, c = countries, v: Record<string, Record<string, number>> = { '2026-12-09': { a: 2 } }) => stats.coherence({ days: days(x), countries: c, versions: v });
  assert.deepEqual(bad({}), []);
  assert.equal(bad({ nouvelles: 3 }).length, 1, 'plus de nouvelles que d’actives');
  assert.ok(bad({ joueurs: 0 }).length >= 1, 'des parties sans joueur');
  assert.ok(bad({ parties: 0 }).length >= 1, 'des joueurs sans partie');
  assert.ok(bad({ installations: 0, nouvelles: 0 }).length >= 1, 'des parties sans installation active');
  assert.ok(bad({}, [{ installations: 3, parties: 4 }]).length >= 1, 'somme par pays différente du total');
  assert.ok(bad({}, countries, { '2026-12-09': { a: 1 } }).length >= 1, 'somme par version différente des installations');
});
