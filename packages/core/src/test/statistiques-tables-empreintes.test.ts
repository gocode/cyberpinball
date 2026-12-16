// Statistiques d'usage, tables installées hors catalogue VPS : l'identité unifiée d'une table dans la liste jointe au direct
// (ev.it) — identité VPS si le catalogue la reconnaît, sinon empreinte SHA-256 du fichier et titre nettoyé tiré du nom.
//
// Invariants fixés ici :
// - le titre n'a que des lettres et chiffres ASCII, une majuscule à chaque mot, 40 caractères au plus : jamais de chemin,
//   d'extension, de signe ni d'accent ;
// - l'empreinte est gardée par chemin, taille et date : un fichier inchangé ne se relit jamais, un fichier modifié si ; le
//   calcul s'arrête dès qu'une partie commence et rien n'est gardé ; tant qu'elle n'est pas connue, la table ne part pas ;
// - une table reconnue par VPS garde son identité VPS ; le même fichier sous deux noms ne compte qu'une fois ;
// - le service compte un fichier une fois par borne et par jour, ne garde son titre que si 3 bornes au moins l'envoient ce
//   jour-là, accepte toujours l'ancien format, refuse les empreintes d'une version d'avant elles, purge comme les autres ;
// - la migration est rejouable et crée la table du schéma.
// Rien ne sort sur le vrai réseau : le service est une fausse D1. Bornes, tables et fichiers inventés.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { filePrintKey, filePrints, sha256Gently } from '../empreintes-fichiers';
import { buildUsageLive, checkUsageLive, newUsageLog, noteUsageLaunch, type UsageLive } from '../statistiques';
import {
  USAGE_INSTALLED_MAX,
  USAGE_INSTALLED_TITLE,
  usageInstalledOf,
  usageInstalledOk,
  usageInstalledTitle,
  type UsageInstalledTable,
  USAGE_INSTALLED_PRINTS_FILE,
} from '../statistiques-tables';
import { TABLE_UPDATES_FILE, tableUpdateKey, type TableUpdateStore } from '../tableupdates';
import { memoryD1, SERVICE_DIR } from './fausse-d1';
import { REPO_ROOT } from './i18n-scan';

const DAY = '2026-12-10';
const NOW = Date.UTC(2026, 11, 10, 12, 30);
const DAY_MS = 24 * 3_600_000;
const VERSION = '0.2.7-essai.140';
const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const P1 = sha('fichier un');
const P2 = sha('fichier deux');
/** Le tri de la liste envoyée, en ordre binaire de la clé d'unicité : les empreintes (« #… ») d'abord, puis les jeux VPS. */
const sortKey = (e: UsageInstalledTable) => (e.length === 2 ? `#${e[0]}` : e.join('\n'));
const sorted = (list: UsageInstalledTable[]) => [...list].sort((a, b) => (sortKey(a) < sortKey(b) ? -1 : sortKey(a) > sortKey(b) ? 1 : 0));

function tmp(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'cp-empreintes-'));
}

function store(tables: Record<string, unknown>): TableUpdateStore {
  return { version: 1, tables } as unknown as TableUpdateStore;
}

// ─── Le titre ───────────────────────────────────────────────────────────────────────────────────

test('le titre vient du nom du fichier : sans chemin, extension, fabricant, signe ni accent, une majuscule à chaque mot', () => {
  const cases: [string, string][] = [
    ['C:\\Tables\\Exemple Ancien\\Une table d’essai (Exemple 1990) v1.2.vpx', 'Une Table Dessai'],
    ['/home/joueur/tables/1234567_la_bête du marais (Fabricant Inventé 1985).vpx', 'La Bete Du Marais'],
    ['Cœur & ÂME -- [mod] {test}.vpx', 'Coeur AME Mod Test'],
    ['AC-DC Inventé.vpx', 'AC DC Invente'],
    ['!!!.vpx', ''],
    ['un titre bien trop long pour tenir dans la limite fixee au service.vpx', 'Un Titre Bien Trop Long Pour Tenir Dans'],
    ['Motsansespacequidepassequarantecaractereslargement.vpx', 'Motsansespacequidepassequarantecaractere'],
  ];
  for (const [name, title] of cases) {
    const got = usageInstalledTitle(name);
    assert.equal(got, title, name);
    assert.ok(got === '' || USAGE_INSTALLED_TITLE.test(got), `envoyable : ${got}`);
    assert.ok(got.length <= 40);
    for (const leak of ['\\', '/', '.vpx', 'Tables', 'joueur', 'home', '(', '’']) assert.ok(!got.includes(leak), `${name} → ${got}`);
  }
});

// ─── Le cache des empreintes ────────────────────────────────────────────────────────────────────

test('l’empreinte est gardée par chemin, taille et date : jamais recalculée si le fichier n’a pas changé', async () => {
  const dir = tmp();
  try {
    const table = path.join(dir, 'Une Table.vpx');
    fs.writeFileSync(table, 'contenu inventé');
    const cacheFile = path.join(dir, 'amis', 'empreintes.json');
    const prints = filePrints(cacheFile);
    assert.equal(filePrints(cacheFile), prints, 'un seul cache par fichier dans le processus');
    let computed = 0;
    const compute = async (f: string) => {
      computed += 1;
      return sha(fs.readFileSync(f, 'utf8'));
    };
    assert.equal(await prints.of(table, compute), sha('contenu inventé'));
    assert.equal(await prints.of(table, compute), sha('contenu inventé'));
    assert.equal(computed, 1, 'inchangé : pas de second calcul');
    const kept = JSON.parse(fs.readFileSync(cacheFile, 'utf8')) as Record<string, string>;
    const stat = fs.statSync(table);
    assert.deepEqual(kept, { [filePrintKey(table, stat.size, stat.mtimeMs)]: sha('contenu inventé') }, 'gardé sur le disque, clés d’avant ce module');
    fs.writeFileSync(table, 'contenu modifié, plus long');
    assert.equal(await prints.of(table, compute), sha('contenu modifié, plus long'));
    assert.equal(computed, 2, 'modifié : recalculé');
    assert.equal(Object.keys(JSON.parse(fs.readFileSync(cacheFile, 'utf8')) as object).length, 1, 'l’ancienne empreinte s’en va');
    assert.equal(await prints.of(path.join(dir, 'absente.vpx'), compute), undefined);
    assert.equal(await prints.of(table, async () => undefined), sha('contenu modifié, plus long'), 'un calcul abandonné n’efface rien');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('un cache écrit avant (parties en ligne) est relu tel quel ; le calcul doux s’arrête dès qu’une partie commence', async () => {
  const dir = tmp();
  try {
    const table = path.join(dir, 'Table.vpx');
    fs.writeFileSync(table, Buffer.alloc(3 << 20, 7));
    const stat = fs.statSync(table);
    const cacheFile = path.join(dir, 'empreintes.json');
    fs.writeFileSync(cacheFile, JSON.stringify({ [`${table.toLowerCase()}|${stat.size}|${Math.round(stat.mtimeMs)}`]: P1 }));
    assert.equal(await filePrints(cacheFile).of(table, async () => assert.fail('déjà connue')), P1);
    const real = createHash('sha256').update(fs.readFileSync(table)).digest('hex');
    assert.equal(await sha256Gently(table), real);
    let blocks = 0;
    assert.equal(await sha256Gently(table, { busy: () => ++blocks > 1 }), undefined, 'partie commencée : abandonné');
    assert.equal(await sha256Gently(path.join(dir, 'absente.vpx')), undefined);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ─── La liste de la borne ───────────────────────────────────────────────────────────────────────

test('identité unifiée : VPS si reconnue, sinon empreinte et titre ; sans empreinte, rien ; un fichier en double compte une fois', () => {
  const linked = 'C:\\Tables\\Reconnue (Exemple 1990)\\Reconnue (Exemple 1990).vpx';
  const s = store({ [tableUpdateKey(linked)]: { gameId: 'EssaiJeuA1', match: { kind: 'found', fileId: 'EssaiFicA1' }, version: '1.2' } });
  const list = usageInstalledOf(s, [
    { file: linked, print: P1 },
    { file: 'C:\\Tables\\Perso\\Ma table (Inventé 2001).vpx', print: P2 },
    { file: 'D:\\Copie\\Une autre copie.vpx', print: P2 },
    { file: 'C:\\Tables\\En cours\\Pas encore lue.vpx' },
    { file: 'C:\\Tables\\Bizarre\\x.vpx', print: 'pas une empreinte' },
  ]);
  assert.deepEqual(list, sorted([
    [P2, 'Ma Table'],
    ['EssaiJeuA1', 'EssaiFicA1', '1.2'],
  ]));
  const text = JSON.stringify(list);
  for (const leak of ['C:', 'Tables', 'Perso', 'Copie', '.vpx', 'Inventé', 'Pas encore']) assert.ok(!text.includes(leak), leak);
  assert.ok(usageInstalledOk({ k: '0123456789abcdef', l: list }));
  const many = Array.from({ length: USAGE_INSTALLED_MAX + 10 }, (_, i) => ({ file: `T${i}.vpx`, print: sha(`t${i}`) }));
  assert.equal(usageInstalledOf(store({}), many).length, USAGE_INSTALLED_MAX);
});

test('la borne vérifie les deux formats comme le service, et les envoie dans le direct', () => {
  const k = '0123456789abcdef';
  assert.ok(usageInstalledOk({ k, l: [['EssaiJeuA1', '', ''], [P1, ''], [P2, 'Une Table 2']] }));
  for (const bad of [
    [[P1, 'Une Table'], [P1, 'Autre Titre']],
    [[P1.toUpperCase(), '']],
    [[P1.slice(0, 63), '']],
    [[P1, 'C:/Tables/x.vpx']],
    [[P1, 'une table']],
    [[P1, 'A'.repeat(41)]],
    [[P1, 'Titre', '']],
  ]) {
    assert.equal(usageInstalledOk({ k, l: bad }), false, JSON.stringify(bad));
  }
  const log = newUsageLog(DAY, false);
  noteUsageLaunch(log, DAY, VERSION);
  const live = buildUsageLive(log, { today: DAY, version: VERSION, installed: [['EssaiJeuA1', '', ''], [P1, 'Une Table']] });
  assert.ok(checkUsageLive(live).ok);
});

interface InstalledTables {
  list(): UsageInstalledTable[] | undefined;
  idle(): Promise<void>;
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createInstalledTables } = require(path.join(REPO_ROOT, 'app', 'dist', 'parc-empreintes.js')) as {
  createInstalledTables(o: { dataDir: string; tables: () => { file: string; emulator: string }[]; busy: () => boolean; pauseMs?: number; waitMs?: number; now?: () => number }): InstalledTables;
};

test('la borne : rien tant que les tables ne sont pas comparées ni la passe finie ; puis la liste complète, sans relire', async () => {
  const dir = tmp();
  // Les attentes du module ne retiennent pas le processus (unref) : le test le garde en vie.
  const hold = setInterval(() => undefined, 1000);
  try {
    const data = path.join(dir, 'donnees');
    fs.mkdirSync(data);
    const tables = path.join(dir, 'Tables');
    const files = ['Reconnue (Exemple 1990).vpx', 'Hors Catalogue (Inventé 2003).vpx', 'Autre Fichier.vpx'].map((n) => path.join(tables, n));
    fs.mkdirSync(tables);
    files.forEach((f, i) => fs.writeFileSync(f, `table inventée ${i}`));
    const fx = path.join(tables, 'Zen.pinballfx');
    fs.writeFileSync(fx, '{}');
    let busy = true;
    const borne = createInstalledTables({
      dataDir: data,
      tables: () => [...files.map((file) => ({ file, emulator: 'vpx' })), { file: fx, emulator: 'pinballfx' }],
      busy: () => busy,
      pauseMs: 0,
      waitMs: 5,
    });
    assert.equal(borne.list(), undefined, 'jamais comparées à VPS : rien');
    fs.writeFileSync(path.join(data, TABLE_UPDATES_FILE), JSON.stringify(store({ [tableUpdateKey(files[0]!)]: { gameId: 'EssaiJeuA1', match: { kind: 'none' } } })));
    assert.equal(borne.list(), undefined, 'première passe en cours : rien');
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(fs.existsSync(path.join(data, USAGE_INSTALLED_PRINTS_FILE)), false, 'pendant une partie, aucun fichier n’est lu');
    busy = false;
    await borne.idle();
    const list = borne.list();
    assert.deepEqual(list, sorted([
      ['EssaiJeuA1', '', ''],
      [sha('table inventée 1'), 'Hors Catalogue'],
      [sha('table inventée 2'), 'Autre Fichier'],
    ]));
    const cache = JSON.parse(fs.readFileSync(path.join(data, USAGE_INSTALLED_PRINTS_FILE), 'utf8')) as Record<string, string>;
    assert.equal(Object.keys(cache).length, 2, 'seules les tables hors VPS sont lues ; la fiche Pinball FX jamais');
    const before = fs.statSync(path.join(data, USAGE_INSTALLED_PRINTS_FILE)).mtimeMs;
    files.push(path.join(tables, 'Nouvelle.vpx'));
    fs.writeFileSync(files[3]!, 'table inventée 3');
    assert.equal(borne.list()?.length, 3, 'nouvelle table : la passe repart, la liste d’avant reste');
    await borne.idle();
    assert.equal(borne.list()?.length, 4);
    assert.equal(Object.keys(JSON.parse(fs.readFileSync(path.join(data, USAGE_INSTALLED_PRINTS_FILE), 'utf8')) as object).length, 3);
    assert.ok(fs.statSync(path.join(data, USAGE_INSTALLED_PRINTS_FILE)).mtimeMs >= before);
  } finally {
    clearInterval(hold);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ─── Le service ─────────────────────────────────────────────────────────────────────────────────

interface WorkerModule {
  default: { fetch(request: Request, env: unknown, ctx: unknown, now?: number): Promise<Response>; scheduled(event: unknown, env: unknown, ctx: unknown, now?: number): Promise<void> };
}
interface StatsModule {
  purgeStats(db: unknown, now: number): Promise<void>;
  STATS_INSTALLED_TITLE_MIN: number;
  STATS_FIRST_PRINTS_VERSION: string;
}
const loadWorker = () => import(pathToFileURL(path.join(SERVICE_DIR, 'worker.mjs')).href) as Promise<WorkerModule>;
const loadStats = () => import(pathToFileURL(path.join(SERVICE_DIR, 'statistiques.mjs')).href) as Promise<StatsModule>;

function service() {
  const d1 = memoryD1();
  const env = { RETOURS: d1 };
  const beat = async (live: unknown, now = NOW) => {
    const w = await loadWorker();
    const request = new Request('https://t.cyberpinball.com/api/presence', { method: 'POST', headers: { 'CF-Connecting-IP': '203.0.113.77' }, body: JSON.stringify(live) });
    return (await w.default.fetch(request, env, {}, now)).status;
  };
  const rows = (sql: string) => d1.prepare(sql).bind().all().then((r: { results: Record<string, unknown>[] }) => r.results);
  const aggregate = async () => (await loadWorker()).default.scheduled({}, env, {}, NOW + DAY_MS);
  return { d1, beat, rows, aggregate };
}

const withList = (k: string, l: UsageInstalledTable[], v = VERSION): UsageLive => ({ v: 2, ev: { p: 15, v, it: { k, l } } });
const key = (i: number) => i.toString(16).padStart(16, '0');

test('le service : un fichier compte une fois par borne et par jour ; deux bornes, deux fois ; les jeux VPS à part', async () => {
  const s = service();
  assert.equal(await s.beat(withList(key(1), [['EssaiJeuA1', '', ''], [P1, 'Une Table']]), NOW - 3_600_000), 204);
  assert.equal(await s.beat(withList(key(1), [['EssaiJeuA1', '', ''], [P1, 'Une Table']])), 204, 'renvoi du jour : remplace');
  assert.equal(await s.beat(withList(key(2), [[P1, 'Autre Nom'], [P2, '']])), 204);
  await s.aggregate();
  assert.deepEqual(await s.rows('SELECT * FROM stats_parc_envois'), []);
  assert.deepEqual(await s.rows('SELECT d, n FROM stats_parc_bornes'), [{ d: DAY, n: 2 }]);
  assert.deepEqual(await s.rows('SELECT jeu, n FROM stats_parc_jeux'), [{ jeu: 'EssaiJeuA1', n: 1 }], 'aucune empreinte parmi les jeux');
  assert.deepEqual(await s.rows('SELECT jeu FROM stats_parc_versions'), [{ jeu: 'EssaiJeuA1' }]);
  assert.deepEqual(await s.rows('SELECT d, empreinte, titre, n FROM stats_parc_fichiers ORDER BY empreinte'), [
    { d: DAY, empreinte: P1, titre: '', n: 2 },
    { d: DAY, empreinte: P2, titre: '', n: 1 },
  ].sort((a, b) => (a.empreinte < b.empreinte ? -1 : 1)), 'moins de 3 bornes pour un titre : compté, sans titre');
});

test('le service ne garde le titre que si 3 bornes au moins l’envoient ce jour-là', async () => {
  const s = service();
  const st = await loadStats();
  assert.equal(st.STATS_INSTALLED_TITLE_MIN, 3);
  // P1 : 3 bornes « Une Table », 1 « Autre Nom ». P2 : 2 « Deux Bornes », 1 « Une Seule » : aucun titre gardé.
  const lists: UsageInstalledTable[][] = [
    [[P1, 'Une Table'], [P2, 'Deux Bornes']],
    [[P1, 'Une Table'], [P2, 'Deux Bornes']],
    [[P1, 'Une Table'], [P2, 'Une Seule']],
    [[P1, 'Autre Nom']],
  ];
  for (const [i, l] of lists.entries()) assert.equal(await s.beat(withList(key(i + 1), l)), 204);
  await s.aggregate();
  const got = await s.rows('SELECT empreinte, titre, n FROM stats_parc_fichiers');
  const byPrint = new Map(got.map((r) => [r.empreinte, r]));
  assert.deepEqual(byPrint.get(P1), { empreinte: P1, titre: 'Une Table', n: 4 });
  assert.deepEqual(byPrint.get(P2), { empreinte: P2, titre: '', n: 3 }, '3 bornes, mais jamais 3 fois le même titre');
});

test('le service accepte l’ancien format, refuse les empreintes d’avant elles et une liste invalide, accepte la plus grande', async () => {
  const s = service();
  const st = await loadStats();
  const old = '0.2.7-essai.136';
  assert.ok(st.STATS_FIRST_PRINTS_VERSION > old);
  assert.equal(await s.beat(withList(key(1), [['EssaiJeuA1', 'EssaiFicA1', '1.2']], old)), 204, 'ancien format, ancienne version');
  assert.equal(await s.beat(withList(key(2), [[P1, 'Une Table']], old)), 400, 'empreinte venue d’une version d’avant elles');
  assert.equal(await s.beat(withList(key(3), [[P1, 'C:/Tables/x.vpx']])), 400);
  assert.equal(await s.beat(withList(key(4), [[P1, ''], [P1, 'Une Table']])), 400, 'le même fichier deux fois');
  const big: UsageInstalledTable[] = Array.from({ length: 5000 }, (_, i) => [sha(`t${i}`), `${'Titre '.repeat(6)}${String(i).padStart(4, '0')}`.slice(0, 40)]);
  assert.ok(big.every(([, t]) => USAGE_INSTALLED_TITLE.test(t!) && t!.length === 40));
  assert.equal(await s.beat(withList(key(5), big)), 204, 'la plus grande liste d’empreintes passe');
  assert.equal((await s.rows('SELECT * FROM stats_parc_envois')).length, 2);
});

test('purge : les fichiers hors VPS suivent l’historique de 25 mois', async () => {
  const s = service();
  await s.d1.prepare("INSERT INTO stats_parc_fichiers (d, empreinte, titre, n) VALUES ('2024-10-01', ?1, '', 3), (?2, ?1, 'Une Table', 4)").bind(P1, DAY).run();
  await (await loadStats()).purgeStats(s.d1, NOW);
  assert.deepEqual((await s.rows('SELECT d FROM stats_parc_fichiers')).map((r) => r.d), [DAY]);
});

test('la migration est rejouable et crée la table du schéma', () => {
  const migration = fs.readFileSync(path.join(SERVICE_DIR, 'migrations', '2026-12-16-tables-hors-vps.sql'), 'utf8');
  const schema = fs.readFileSync(path.join(SERVICE_DIR, 'schema.sql'), 'utf8');
  const columns = (db: DatabaseSync) => JSON.stringify(db.prepare("SELECT name, type, \"notnull\", pk FROM pragma_table_info('stats_parc_fichiers')").all());
  const migrated = new DatabaseSync(':memory:');
  migrated.exec(migration);
  migrated.exec(migration);
  const fresh = new DatabaseSync(':memory:');
  fresh.exec(schema);
  fresh.exec(migration);
  assert.equal(columns(migrated), columns(fresh));
  assert.notEqual(columns(fresh), '[]');
});
