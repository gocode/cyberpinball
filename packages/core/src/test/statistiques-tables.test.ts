// Statistiques d'usage, tables installées : la liste des tables de la borne jointe au direct (ev.it) et son agrégat par
// table et par jour côté service.
//
// Invariants fixés ici :
// - la liste ne contient que des identifiants VPS et des numéros de version : jamais de chemin, de nom de fichier ni de
//   texte libre ; triée, sans doublon, plafonnée ;
// - elle part sous l'option « tables » seulement (coupée : rien ne part, et la clé du jour est oubliée), une fois par jour
//   UTC, de nouveau si elle change ; un envoi non reçu repart avec la même clé ; un nouveau jour UTC tire une autre clé ;
// - un service qui refuse la liste (Worker pas à jour) ne coupe pas le battement : il repart aussitôt sans elle ;
// - le service : une borne qui renvoie sa liste le même jour compte une fois ; une table compte une fois par borne,
//   jamais par partie ; le jour fini est agrégé puis ses listes brutes effacées ; les agrégats se purgent comme les autres
//   historiques (25 mois) et une liste brute ne passe jamais 2 jours.
// Rien ne sort sur le vrai réseau : la borne parle à un faux fetch, le service à une fausse D1. Bornes et tables inventées.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import {
  buildUsageLive,
  checkUsageLive,
  markUsageLiveSent,
  newUsageLog,
  noteUsageLaunch,
  readUsageLog,
  refuseUsageInstalled,
  setUsageOption,
  type UsageHardware,
  type UsageLive,
} from '../statistiques';
import { usageInstalledOf, usageInstalledOk, usageInstalledTables, USAGE_INSTALLED_MAX, type UsageInstalledTable } from '../statistiques-tables';
import { TABLE_UPDATES_FILE, type TableUpdateStore } from '../tableupdates';
import { memoryD1, SERVICE_DIR } from './fausse-d1';
import { REPO_ROOT } from './i18n-scan';

const DAY = '2026-12-10';
const NOW = Date.UTC(2026, 11, 10, 12, 30);
const HOUR = 3_600_000;
const DAY_MS = 24 * HOUR;
const VERSION = '0.2.7-essai.140';

const LIST: UsageInstalledTable[] = [
  ['EssaiJeuA1', 'EssaiFicA1', '1.2'],
  ['EssaiJeuB2', '', ''],
];

/** Un état des mises à jour des tables inventé, comme la borne l'écrit (tableupdates.ts). */
function store(tables: Record<string, unknown>): TableUpdateStore {
  return { version: 1, tables } as unknown as TableUpdateStore;
}

// ─── La liste ───────────────────────────────────────────────────────────────────────────────────

test('la liste ne garde que des identifiants VPS et des numéros de version, triée et sans doublon', () => {
  const list = usageInstalledOf(
    store({
      'C:/Tables/Une table d’essai (Exemple 1990).vpx': { gameId: 'EssaiJeuB2', match: { kind: 'found', fileId: 'EssaiFicB2' }, version: 'v4.0.4' },
      'C:/Tables/Une autre table.vpx': { gameId: 'EssaiJeuA1', match: { kind: 'none' }, version: 'version finale du créateur' },
      'C:/Tables/Doublon.vpx': { gameId: 'EssaiJeuB2', match: { kind: 'found', fileId: 'EssaiFicB2' }, version: 'V4.0.4' },
      'C:/Tables/Sans jeu.vpx': { gameId: '', match: { kind: 'none' } },
      'C:/Tables/Adresse.vpx': { gameId: 'https://exemple.test/x', match: { kind: 'none' } },
      'C:/Tables/Fichier suspect.vpx': { gameId: 'EssaiJeuC3', match: { kind: 'found', fileId: '../../secret' }, version: '2.1a' },
    }),
  );
  assert.deepEqual(list, [
    ['EssaiJeuA1', '', ''],
    ['EssaiJeuB2', 'EssaiFicB2', '4.0.4'],
    ['EssaiJeuC3', '', '2.1a'],
  ]);
  const text = JSON.stringify(list);
  for (const leak of ['C:/', 'Tables', '.vpx', 'créateur', 'exemple.test', 'secret']) assert.ok(!text.includes(leak), leak);
  assert.ok(usageInstalledOk({ k: '0123456789abcdef', l: list }));
});

test('la liste est plafonnée et lue dans le dossier de données ; absente tant que les tables n’ont pas été comparées', () => {
  const many: Record<string, unknown> = {};
  for (let i = 0; i < USAGE_INSTALLED_MAX + 50; i += 1) many[`t${i}`] = { gameId: `EssaiJeu${String(i).padStart(5, '0')}`, match: { kind: 'none' } };
  assert.equal(usageInstalledOf(store(many)).length, USAGE_INSTALLED_MAX);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-installees-'));
  try {
    assert.equal(usageInstalledTables(dir), undefined, 'pas encore de fichier : pas de liste');
    fs.writeFileSync(path.join(dir, TABLE_UPDATES_FILE), 'illisible');
    assert.equal(usageInstalledTables(dir), undefined);
    fs.writeFileSync(path.join(dir, TABLE_UPDATES_FILE), JSON.stringify(store({ a: { gameId: 'EssaiJeuA1', match: { kind: 'found', fileId: 'EssaiFicA1' }, version: '1.2' } })));
    assert.deepEqual(usageInstalledTables(dir), [['EssaiJeuA1', 'EssaiFicA1', '1.2']]);
    fs.writeFileSync(path.join(dir, TABLE_UPDATES_FILE), JSON.stringify(store({})));
    assert.deepEqual(usageInstalledTables(dir), [], 'aucune table reliée : une liste vide, la borne compte quand même');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('une liste invalide est refusée (clé, doublon, texte libre, champ de trop)', () => {
  const k = '0123456789abcdef';
  for (const bad of [
    { k: 'ABC', l: [] },
    { k, l: [['EssaiJeuA1', '', ''], ['EssaiJeuA1', '', '']] },
    { k, l: [['EssaiJeuA1', '', 'la mienne']] },
    { k, l: [['C:/Tables/x.vpx', '', '']] },
    { k, l: [['EssaiJeuA1', '']] },
    { k, l: [], id: 'borne-1' },
    { k, l: 'EssaiJeuA1' },
  ]) {
    assert.equal(usageInstalledOk(bad), false, JSON.stringify(bad));
  }
});

// ─── Le direct ──────────────────────────────────────────────────────────────────────────────────

test('la liste part une fois par jour UTC, repart avec la même clé tant qu’elle n’est pas reçue, de nouveau si elle change', () => {
  const log = newUsageLog(DAY, false);
  noteUsageLaunch(log, DAY, VERSION);
  const a = buildUsageLive(log, { today: DAY, version: VERSION, installed: LIST });
  assert.ok(a.ev.it);
  assert.deepEqual(a.ev.it.l, LIST);
  assert.ok(checkUsageLive(a).ok);
  const again = buildUsageLive(log, { today: DAY, version: VERSION, installed: LIST });
  assert.equal(again.ev.it?.k, a.ev.it.k, 'pas reçue : la même clé, la borne comptera une fois');
  assert.equal(readUsageLog(JSON.parse(JSON.stringify(log)), DAY).it?.k, a.ev.it.k, 'la clé est gardée dans le fichier avant l’envoi');
  markUsageLiveSent(log, again, DAY);
  assert.equal(buildUsageLive(log, { today: DAY, version: VERSION, installed: LIST }).ev.it, undefined, 'reçue et inchangée : ne repart pas');
  const changed: UsageInstalledTable[] = [...LIST, ['EssaiJeuC3', '', '']];
  const c = buildUsageLive(log, { today: DAY, version: VERSION, installed: changed });
  assert.equal(c.ev.it?.k, a.ev.it.k, 'changée dans la journée : même clé, le service remplace la liste');
  assert.deepEqual(c.ev.it?.l, changed);
  markUsageLiveSent(log, c, DAY);
  const tomorrow = '2026-12-11';
  noteUsageLaunch(log, tomorrow, VERSION);
  const d = buildUsageLive(log, { today: tomorrow, version: VERSION, installed: changed });
  assert.ok(d.ev.it, 'nouveau jour : la liste repart');
  assert.notEqual(d.ev.it.k, a.ev.it.k, 'nouveau jour : une autre clé, rien ne relie deux jours');
});

test('option tables coupée : aucune liste ne part et la clé du jour est oubliée', () => {
  const log = newUsageLog(DAY, false);
  noteUsageLaunch(log, DAY, VERSION);
  buildUsageLive(log, { today: DAY, version: VERSION, installed: LIST });
  setUsageOption(log, 'tables', false);
  assert.equal(log.it, undefined);
  const beat = buildUsageLive(log, { today: DAY, version: VERSION, installed: LIST });
  assert.equal(beat.ev.it, undefined);
  assert.ok(!JSON.stringify(beat).includes('EssaiJeu'));
});

test('liste refusée par le service : plus d’essai ce jour-là, le battement continue', () => {
  const log = newUsageLog(DAY, false);
  noteUsageLaunch(log, DAY, VERSION);
  const a = buildUsageLive(log, { today: DAY, version: VERSION, installed: LIST });
  assert.ok(refuseUsageInstalled(log, a));
  const b = buildUsageLive(log, { today: DAY, version: VERSION, installed: LIST });
  assert.equal(b.ev.it, undefined);
  assert.equal(b.ev.j, 1, 'le reste du battement est intact');
});

interface Stats {
  start(): void;
  sendLive(): Promise<string>;
  setOption(name: 'tables', value: boolean): void;
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createUsageStats } = require(path.join(REPO_ROOT, 'app', 'dist', 'statistiques.js')) as {
  createUsageStats(o: { file: string; version: string; fresh: boolean; hardware: () => UsageHardware; origin: string; fetch: typeof fetch; now: () => number; timers: boolean; installed?: () => UsageInstalledTable[] | undefined }): Stats;
};

function borne(installed: () => UsageInstalledTable[] | undefined) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-installees-'));
  const calls: string[] = [];
  const statuses: number[] = [];
  const fetchFake = (async (_url: string, init?: { body?: string }) => {
    calls.push(String(init?.body ?? ''));
    const status = statuses.shift() ?? 204;
    return { ok: status < 300, status };
  }) as unknown as typeof fetch;
  const stats = createUsageStats({ file: path.join(dir, 'statistiques.json'), version: VERSION, fresh: false, hardware: () => ({ scr: 1, mode: 'bureau', vr: false, lang: 'fr' }), origin: 'https://exemple.test', fetch: fetchFake, now: () => NOW, timers: false, installed });
  return { stats, calls, statuses, dir };
}

test('la borne joint sa liste au direct ; un service qui la refuse reçoit aussitôt le battement sans elle', async () => {
  const t = borne(() => LIST);
  try {
    t.stats.start();
    t.statuses.push(400);
    assert.equal(await t.stats.sendLive(), 'envoye');
    assert.equal(t.calls.length, 2);
    assert.deepEqual((JSON.parse(t.calls[0]!) as UsageLive).ev.it?.l, LIST);
    const retry = JSON.parse(t.calls[1]!) as UsageLive;
    assert.equal(retry.ev.it, undefined, 'renvoyé sans la liste');
    assert.equal(retry.ev.j, 1, 'le battement du jour arrive quand même');
    assert.equal(await t.stats.sendLive(), 'envoye');
    assert.equal((JSON.parse(t.calls[2]!) as UsageLive).ev.it, undefined, 'plus d’essai ce jour-là');
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test('la borne n’envoie sa liste qu’une fois reçue, jamais avec l’option tables coupée ; une liste illisible ne bloque rien', async () => {
  const t = borne(() => LIST);
  try {
    t.stats.start();
    assert.equal(await t.stats.sendLive(), 'envoye');
    assert.ok((JSON.parse(t.calls[0]!) as UsageLive).ev.it);
    assert.equal(await t.stats.sendLive(), 'envoye');
    assert.equal((JSON.parse(t.calls[1]!) as UsageLive).ev.it, undefined);
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
  const off = borne(() => LIST);
  try {
    off.stats.start();
    off.stats.setOption('tables', false);
    assert.equal(await off.stats.sendLive(), 'envoye');
    assert.ok(!off.calls[0]!.includes('EssaiJeu'));
  } finally {
    fs.rmSync(off.dir, { recursive: true, force: true });
  }
  const broken = borne(() => {
    throw new Error('fichier illisible');
  });
  try {
    broken.stats.start();
    assert.equal(await broken.stats.sendLive(), 'envoye');
    assert.equal((JSON.parse(broken.calls[0]!) as UsageLive).ev.it, undefined);
  } finally {
    fs.rmSync(broken.dir, { recursive: true, force: true });
  }
});

// ─── Le service ─────────────────────────────────────────────────────────────────────────────────

interface WorkerModule {
  default: { fetch(request: Request, env: unknown, ctx: unknown, now?: number): Promise<Response>; scheduled(event: unknown, env: unknown, ctx: unknown, now?: number): Promise<void> };
}
interface StatsModule {
  purgeStats(db: unknown, now: number): Promise<void>;
  aggregateStats(db: unknown, now: number): Promise<{ parc: number }>;
}
const loadWorker = () => import(pathToFileURL(path.join(SERVICE_DIR, 'worker.mjs')).href) as Promise<WorkerModule>;
const loadStats = () => import(pathToFileURL(path.join(SERVICE_DIR, 'statistiques.mjs')).href) as Promise<StatsModule>;

function service() {
  const d1 = memoryD1();
  const env = { RETOURS: d1 };
  const beat = async (live: unknown, now: number) => {
    const w = await loadWorker();
    const request = new Request('https://t.cyberpinball.com/api/presence', { method: 'POST', headers: { 'CF-Connecting-IP': '203.0.113.77' }, body: typeof live === 'string' ? live : JSON.stringify(live) });
    return w.default.fetch(request, env, {}, now);
  };
  const rows = (sql: string) => d1.prepare(sql).bind().all().then((r: { results: Record<string, unknown>[] }) => r.results);
  return { d1, env, beat, rows };
}

const withList = (k: string, l: UsageInstalledTable[], v = VERSION): UsageLive => ({ v: 2, ev: { p: 15, v, it: { k, l } } });
const KEY_A = 'aaaaaaaaaaaaaaa1';
const KEY_B = 'bbbbbbbbbbbbbbb2';

test('une borne qui renvoie sa liste le même jour compte une fois ; une table compte une fois par borne', async () => {
  const s = service();
  assert.equal((await s.beat(withList(KEY_A, LIST), NOW - 3 * HOUR)).status, 204);
  assert.equal((await s.beat(withList(KEY_A, LIST), NOW - 2 * HOUR)).status, 204, 'réponse perdue : le même envoi revient');
  const updated: UsageInstalledTable[] = [['EssaiJeuA1', 'EssaiFicA1', '1.3'], ['EssaiJeuB2', '', '']];
  assert.equal((await s.beat(withList(KEY_A, updated), NOW - HOUR)).status, 204, 'mise à jour dans la journée : la liste est remplacée');
  assert.equal((await s.beat(withList(KEY_B, [['EssaiJeuA1', 'EssaiFicA1', '1.2'], ['EssaiJeuA1', 'EssaiFicA9', '']]), NOW)).status, 204);
  const raw = await s.rows('SELECT * FROM stats_parc_envois');
  assert.equal(raw.length, 2, 'une ligne par borne et par jour');
  assert.deepEqual(Object.keys(raw[0]!).sort(), ['d', 'k', 'l'], 'ni adresse, ni pays, ni identifiant durable');
  assert.equal((await (await loadStats()).aggregateStats(s.d1, NOW)).parc, 0, 'le jour en cours n’est pas agrégé');
  const w = await loadWorker();
  await w.default.scheduled({}, s.env, {}, NOW + DAY_MS);
  assert.deepEqual(await s.rows('SELECT * FROM stats_parc_envois'), [], 'jour agrégé : les listes reçues sont effacées');
  assert.deepEqual(await s.rows('SELECT d, n FROM stats_parc_bornes'), [{ d: DAY, n: 2 }]);
  assert.deepEqual(await s.rows('SELECT jeu, n FROM stats_parc_jeux ORDER BY jeu'), [
    { jeu: 'EssaiJeuA1', n: 2 },
    { jeu: 'EssaiJeuB2', n: 1 },
  ], 'deux fichiers du même jeu sur une borne : le jeu compte une fois pour elle');
  assert.deepEqual(await s.rows('SELECT jeu, fichier, ver, n FROM stats_parc_versions ORDER BY jeu, fichier, ver'), [
    { jeu: 'EssaiJeuA1', fichier: 'EssaiFicA1', ver: '1.2', n: 1 },
    { jeu: 'EssaiJeuA1', fichier: 'EssaiFicA1', ver: '1.3', n: 1 },
    { jeu: 'EssaiJeuA1', fichier: 'EssaiFicA9', ver: '', n: 1 },
    { jeu: 'EssaiJeuB2', fichier: '', ver: '', n: 1 },
  ], 'la liste remplacée ne compte plus : seule la 1.3 reste pour la première borne');
  assert.equal((await (await loadStats()).aggregateStats(s.d1, NOW + DAY_MS)).parc, 0, 'un jour agrégé ne se refait pas');
});

test('le service refuse une liste invalide ou trop tôt, et un gros envoi sans liste ; il accepte une grande liste', async () => {
  const s = service();
  assert.equal((await s.beat(withList(KEY_A, [['C:/Tables/x.vpx', '', '']]), NOW)).status, 400);
  assert.equal((await s.beat(withList(KEY_A, LIST, '0.2.7-essai.120'), NOW)).status, 400, 'une version d’avant la liste ne l’envoie pas');
  assert.equal((await s.beat({ v: 2, ev: { p: 15, v: VERSION, tb: {} }, x: 'y'.repeat(5000) }, NOW)).status, 413, 'sans liste, la taille reste celle du battement');
  assert.equal((await s.rows('SELECT * FROM stats_parc_envois')).length, 0);
  const big: UsageInstalledTable[] = [];
  for (let i = 0; i < 5000; i += 1) big.push([`EssaiJeu${String(i).padStart(5, '0')}`, `EssaiFic${String(i).padStart(5, '0')}`, '10.8.1']);
  assert.equal((await s.beat(withList(KEY_B, big), NOW)).status, 204, 'la plus grande liste permise passe');
  assert.equal((await s.rows('SELECT * FROM stats_parc_envois')).length, 1);
});

test('purge : les agrégats suivent l’historique de 25 mois, une liste brute ne passe jamais 2 jours', async () => {
  const s = service();
  const st = await loadStats();
  const old = '2024-10-01';
  await s.d1.prepare('INSERT INTO stats_parc_bornes (d, n) VALUES (?1, 3), (?2, 4)').bind(old, DAY).run();
  await s.d1.prepare("INSERT INTO stats_parc_jeux (d, jeu, n) VALUES (?1, 'EssaiJeuA1', 3), (?2, 'EssaiJeuA1', 4)").bind(old, DAY).run();
  await s.d1.prepare("INSERT INTO stats_parc_versions (d, jeu, fichier, ver, n) VALUES (?1, 'EssaiJeuA1', '', '', 3), (?2, 'EssaiJeuA1', '', '', 4)").bind(old, DAY).run();
  await s.d1.prepare("INSERT INTO stats_parc_envois (d, k, l) VALUES ('2026-12-07', ?1, '[]'), ('2026-12-09', ?2, '[]'), (?3, ?1, '[]')").bind(KEY_A, KEY_B, DAY).run();
  await st.purgeStats(s.d1, NOW);
  for (const table of ['stats_parc_bornes', 'stats_parc_jeux', 'stats_parc_versions']) {
    assert.deepEqual((await s.rows(`SELECT d FROM ${table}`)).map((r) => r.d), [DAY], `${table} : au-delà de 25 mois, purgé`);
  }
  assert.deepEqual((await s.rows('SELECT d FROM stats_parc_envois ORDER BY d')).map((r) => r.d), ['2026-12-09', DAY], 'une liste de plus de 2 jours est effacée même non agrégée');
});
