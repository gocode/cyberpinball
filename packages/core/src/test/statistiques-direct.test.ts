// Statistiques d'usage, le direct : « connectés maintenant » et « depuis minuit » (cœur, borne, service).
//
// Invariants fixés ici :
// - l'envoi du direct ne porte que des différences et des drapeaux de première fois : jamais deux fois la même
//   partie, jamais deux « premier envoi du jour », une installation neuve annoncée une seule fois ;
// - aucun identifiant dans un envoi du direct, ni rien de personnel ; un champ hors liste est refusé ;
// - option « tables » coupée : aucune table ne part ; le battement (socle) part quand même ;
// - le service range un battement dans le compte de sa minute (une ligne par minute, pays et version, jamais une
//   par battement) ; « en ligne » = battements des 5 dernières minutes ; les différences s'additionnent par heure ;
// - la lecture du direct exige la signature d'administration, et ce qui est trop vieux est purgé (le détail horaire
//   au bout de 90 jours, après agrégation par jour : voir statistiques-reseau.test.ts).
// Rien ne sort sur le vrai réseau : la borne parle à un faux fetch, le service à une fausse D1.

import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import {
  buildUsageLive,
  USAGE_LIVE_EVERY_MS,
  checkUsageLive,
  markUsageLiveSent,
  newUsageLog,
  noteUsageGame,
  noteUsageFunction,
  noteUsageLaunch,
  noteUsageMenu,
  noteUsageScreen,
  readUsageLog,
  setUsageOption,
  type UsageHardware,
  type UsageLive,
  type UsageLog,
} from '../statistiques';
import { memoryD1, SERVICE_DIR } from './fausse-d1';
import { REPO_ROOT } from './i18n-scan';

const DAY = '2026-12-10';
const NOW = Date.UTC(2026, 11, 10, 12, 30);
const MIN = 60_000;
const HOUR = 3_600_000;
const VERSION = '0.2.7-essai.42';
const TABLE = 'Table d’essai (Exemple 1990)';

function playedLog(fresh = true): UsageLog {
  const log = newUsageLog(DAY, fresh);
  noteUsageLaunch(log, DAY, VERSION);
  noteUsageGame(log, DAY, { table: TABLE, seconds: 600, crashed: false, player: 'aaaaaaaa' });
  noteUsageGame(log, DAY, { table: TABLE, seconds: 120, crashed: true, player: 'bbbbbbbb' });
  return log;
}

test('le premier envoi du jour porte les drapeaux et les compteurs ; le suivant seulement ce qui est neuf', () => {
  const log = playedLog();
  const first = buildUsageLive(log, { today: DAY, version: VERSION });
  assert.deepEqual(first.ev, { p: 15, v: VERSION, j: 1, n: 1, s: 1, g: 2, pl: 2, tb: { [TABLE]: [2, 12] } });
  assert.ok(checkUsageLive(first).ok);
  markUsageLiveSent(log, first, DAY);
  const beat = buildUsageLive(log, { today: DAY, version: VERSION });
  assert.deepEqual(beat.ev, { p: 15, v: VERSION }, 'rien de neuf : un battement seul');
  noteUsageGame(log, DAY, { table: TABLE, seconds: 300, crashed: false, player: 'aaaaaaaa' });
  noteUsageGame(log, DAY, { table: 'Autre table d’essai', seconds: 60, crashed: false, player: 'cccccccc' });
  const next = buildUsageLive(log, { today: DAY, version: VERSION });
  assert.deepEqual(next.ev, { p: 15, v: VERSION, g: 2, pl: 1, tb: { [TABLE]: [1, 5], 'Autre table d’essai': [1, 1] } });
});

test('un envoi non rangé repart avec la même différence, un envoi rangé jamais deux fois', () => {
  const log = playedLog(false);
  const a = buildUsageLive(log, { today: DAY, version: VERSION });
  const again = buildUsageLive(log, { today: DAY, version: VERSION });
  assert.deepEqual(again, a, 'pas de service : la différence est refaite à l’identique');
  markUsageLiveSent(log, a, DAY);
  assert.equal(buildUsageLive(log, { today: DAY, version: VERSION }).ev.j, undefined);
  assert.equal(a.ev.n, undefined, 'une borne qui existait déjà n’est pas une installation neuve');
});

test('une installation neuve n’est annoncée qu’une fois, et seulement le jour de sa naissance', () => {
  const log = playedLog();
  const a = buildUsageLive(log, { today: DAY, version: VERSION });
  markUsageLiveSent(log, a, DAY);
  const tomorrow = '2026-12-11';
  noteUsageLaunch(log, tomorrow, VERSION);
  const b = buildUsageLive(log, { today: tomorrow, version: VERSION });
  assert.equal(b.ev.n, undefined);
  assert.equal(b.ev.j, 1, 'nouveau jour : premier envoi du jour');
  assert.equal(b.ev.g, undefined, 'les parties d’hier ne repartent pas');
  const old = newUsageLog('2026-11-01', true);
  noteUsageLaunch(old, DAY, VERSION);
  assert.equal(buildUsageLive(old, { today: DAY, version: VERSION }).ev.n, undefined, 'née il y a des semaines : pas neuve aujourd’hui');
});

test('option tables coupée : aucune table ne part, le battement part quand même ; le fichier relu garde ce qui est parti', () => {
  const log = playedLog();
  setUsageOption(log, 'tables', false);
  const live = buildUsageLive(log, { today: DAY, version: VERSION });
  assert.equal(live.ev.tb, undefined);
  assert.equal(live.ev.g, 2, 'le socle (parties) part toujours');
  markUsageLiveSent(log, live, DAY);
  const reread = readUsageLog(JSON.parse(JSON.stringify(log)), DAY);
  assert.deepEqual(reread.live, log.live);
  assert.equal(buildUsageLive(reread, { today: DAY, version: VERSION }).ev.j, undefined, 'relu : pas de second premier envoi');
});

test('aucun identifiant dans un envoi du direct, et tout champ hors liste est refusé', () => {
  const a = JSON.stringify(buildUsageLive(playedLog(), { today: DAY, version: VERSION }));
  const b = JSON.stringify(buildUsageLive(playedLog(), { today: DAY, version: VERSION }));
  assert.equal(a, b, 'deux installations qui ont fait la même chose envoient exactement la même chose : rien ne les distingue');
  assert.ok(!/aaaaaaaa|bbbbbbbb|salt|profil/i.test(a));
  const ok = buildUsageLive(playedLog(), { today: DAY, version: VERSION });
  const bad: unknown[] = [
    { ...ok, id: 'x' },
    { ...ok, ev: { ...ok.ev, id: 'abc' } },
    { ...ok, ev: { ...ok.ev, j: 2 } },
    { ...ok, ev: { ...ok.ev, g: -1 } },
    { ...ok, ev: { ...ok.ev, tb: { '../../hors/table': [1, 1] } } },
    { ...ok, ev: { ...ok.ev, v: 'abc' } },
    { v: 1, ev: {} },
    null,
  ];
  for (const raw of bad) assert.equal(checkUsageLive(raw).ok, false, JSON.stringify(raw));
});

// ─── La borne ───────────────────────────────────────────────────────────────────────────────────

interface Stats {
  start(): void;
  game(game: { table: string; seconds: number; crashed: boolean }, profileId: string): void;
  sendLive(): Promise<string>;
  setOption(name: 'tables', value: boolean): void;
  flush(): void;
  noteRelaunch(): void;
  snapshot(): UsageLog;
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createUsageStats } = require(path.join(REPO_ROOT, 'app', 'dist', 'statistiques.js')) as {
  createUsageStats(o: { file: string; version: string; fresh: boolean; hardware: () => UsageHardware; origin: string; fetch: typeof fetch; now: () => number; timers: boolean; network?: boolean }): Stats;
};

function borne(options: { network?: boolean } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-direct-'));
  const calls: { url: string; body: string }[] = [];
  const fake = { reach: true, status: 204 };
  const fetchFake = (async (url: string, init?: { body?: string }) => {
    if (!fake.reach) throw new TypeError('fetch failed');
    calls.push({ url, body: String(init?.body ?? '') });
    return { ok: fake.status < 300, status: fake.status };
  }) as unknown as typeof fetch;
  const clock = { now: NOW };
  const stats = createUsageStats({ file: path.join(dir, 'statistiques.json'), version: VERSION, fresh: true, hardware: () => ({ scr: 1, mode: 'bureau', vr: false, lang: 'fr' }), origin: 'https://exemple.test', fetch: fetchFake, now: () => clock.now, timers: false, ...options });
  return { stats, calls, fake, clock, dir };
}

test('la borne envoie le direct à /api/presence, en différences, sans rien rejouer', async () => {
  const t = borne();
  try {
    t.stats.start();
    t.stats.game({ table: TABLE, seconds: 300, crashed: false }, 'profil-secret-exemple');
    assert.equal(await t.stats.sendLive(), 'envoye');
    assert.equal(t.calls[0]!.url, 'https://exemple.test/api/presence');
    const first = JSON.parse(t.calls[0]!.body) as UsageLive;
    assert.ok(checkUsageLive(first).ok);
    assert.equal(first.ev.j, 1);
    assert.equal(first.ev.n, 1);
    assert.equal(first.ev.g, 1);
    assert.ok(!t.calls[0]!.body.includes('profil-secret-exemple'));
    t.clock.now += 5 * MIN;
    assert.equal(await t.stats.sendLive(), 'envoye');
    assert.deepEqual((JSON.parse(t.calls[1]!.body) as UsageLive).ev, { p: 15, v: VERSION }, 'le battement suivant ne répète rien');
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test('service injoignable ou envoi refusé : aucune exception, et la différence repart au prochain battement', async () => {
  const t = borne();
  try {
    t.stats.start();
    t.stats.game({ table: TABLE, seconds: 60, crashed: false }, 'p');
    t.fake.reach = false;
    assert.equal(await t.stats.sendLive(), 'hors-ligne');
    t.fake.reach = true;
    t.fake.status = 400;
    assert.equal(await t.stats.sendLive(), 'refuse');
    t.fake.status = 204;
    assert.equal(await t.stats.sendLive(), 'envoye');
    const sent = JSON.parse(t.calls.at(-1)!.body) as UsageLive;
    assert.equal(sent.ev.g, 1);
    assert.equal(sent.ev.j, 1);
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test('option tables coupée : le battement part sans table', async () => {
  const t = borne();
  try {
    t.stats.start();
    t.stats.setOption('tables', false);
    t.stats.game({ table: TABLE, seconds: 60, crashed: false }, 'p');
    await t.stats.sendLive();
    const sent = JSON.parse(t.calls[0]!.body) as UsageLive;
    assert.equal(sent.ev.tb, undefined);
    assert.equal(sent.ev.g, 1);
    assert.ok(!t.calls[0]!.body.includes('Table d'));
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

// ─── Le service ─────────────────────────────────────────────────────────────────────────────────

interface WorkerModule {
  default: { fetch(request: Request, env: unknown, ctx: unknown, now?: number): Promise<Response>; scheduled(event: unknown, env: unknown, ctx: unknown, now?: number): Promise<void> };
  ADMIN_PREFIX: string;
}
const loadWorker = () => import(pathToFileURL(path.join(SERVICE_DIR, 'worker.mjs')).href) as Promise<WorkerModule>;

function service() {
  const d1 = memoryD1();
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pk = Buffer.from(publicKey.export({ format: 'jwk' }).x as string, 'base64url').toString('hex');
  const env = { RETOURS: d1, ADMIN_PUBLIC_KEY: pk, ADMIN_CACHE_MS: '0' };
  const beat = async (live: unknown, country: string | undefined, now: number) => {
    const w = await loadWorker();
    const request = new Request('https://t.cyberpinball.com/api/presence', { method: 'POST', headers: { 'CF-Connecting-IP': '203.0.113.77' }, body: typeof live === 'string' ? live : JSON.stringify(live) });
    if (country) Object.defineProperty(request, 'cf', { value: { country } });
    return w.default.fetch(request, env, {}, now);
  };
  const board = async (now: number, sign = true, target = '/api/admin/statistiques/maintenant') => {
    const w = await loadWorker();
    const date = String(now);
    const hash = crypto.createHash('sha256').update('').digest('hex');
    const sig = crypto.sign(null, Buffer.from(`${w.ADMIN_PREFIX}GET\n${target}\n${date}\n${hash}`, 'utf8'), privateKey).toString('base64');
    const request = new Request(new URL(target, 'https://t.cyberpinball.com'), { headers: sign ? { 'X-Retours-Date': date, 'X-Retours-Signature': sig } : {} });
    return w.default.fetch(request, env, {}, now);
  };
  const rows = (sql: string) => d1.prepare(sql).bind().all().then((r: { results: Record<string, unknown>[] }) => r.results);
  return { beat, board, rows, env };
}

const liveOf = (ev: UsageLive['ev']): UsageLive => ({ v: 2, ev });

test('le service compte les connectés des dernières minutes (fenêtre = cadence des bornes), par pays, sans une ligne par battement', async () => {
  const s = service();
  const at = (m: number) => NOW - m * MIN;
  for (let i = 0; i < 3; i += 1) assert.equal((await s.beat(liveOf({ v: VERSION }), 'FR', at(1))).status, 204);
  assert.equal((await s.beat(liveOf({ v: VERSION }), 'US', at(2))).status, 204);
  assert.equal((await s.beat(liveOf({ v: '0.2.7-essai.41' }), 'FR', at(2))).status, 204);
  assert.equal((await s.beat(liveOf({ v: VERSION }), 'FR', at(9))).status, 204, 'trop ancien : plus en ligne');
  assert.equal((await s.beat(liveOf({}), undefined, at(0))).status, 204);
  const lignes = await s.rows('SELECT * FROM stats_presence');
  assert.ok(lignes.length <= 6, 'agrégé par minute, pays et version');
  assert.deepEqual(Object.keys(lignes[0]!).sort(), ['country', 'm', 'n', 'ver'], 'aucune colonne d’identifiant');
  const r = await s.board(NOW);
  assert.equal(r.status, 200);
  const d = (await r.json()) as { connectes: number; fenetre: number; fenetreLente: number; pays: { pays: string; n: number }[]; versions: { version: string; n: number }[] };
  assert.equal(d.connectes, 6);
  assert.equal(d.fenetre, 3, 'les bornes déjà installées battent toutes les 3 minutes : leur fenêtre reste de 3 minutes');
  assert.equal(d.fenetreLente, USAGE_LIVE_EVERY_MS / MIN, 'les bornes récentes battent plus rarement : leur fenêtre est leur cadence');
  assert.deepEqual(d.pays.find((p) => p.pays === 'FR'), { pays: 'FR', n: 4 });
  assert.deepEqual(d.pays.find((p) => p.pays === 'US'), { pays: 'US', n: 1 });
  assert.deepEqual(d.pays.find((p) => p.pays === 'XX'), { pays: 'XX', n: 1 }, 'pays inconnu : regroupé, jamais déduit d’une adresse');
  assert.equal(d.versions.find((v) => v.version === VERSION)?.n, 4);
});

test('les différences s’additionnent sur le jour UTC : installations, nouvelles, reviennent, parties, tables', async () => {
  const s = service();
  const log = playedLog();
  await s.beat(buildUsageLive(log, { today: DAY, version: VERSION }), 'FR', NOW - 3 * HOUR);
  const other = newUsageLog('2026-06-01');
  noteUsageLaunch(other, DAY, VERSION);
  noteUsageGame(other, DAY, { table: TABLE, seconds: 300, crashed: false, player: 'dddddddd' });
  await s.beat(buildUsageLive(other, { today: DAY, version: VERSION }), 'US', NOW - HOUR);
  await s.beat(buildUsageLive(other, { today: DAY, version: VERSION }), 'US', NOW - 2 * HOUR); // le même jour, relu : ses drapeaux comptent encore (un autre envoi du même jour s'additionne)
  const r = await s.board(NOW);
  const d = (await r.json()) as { connectes: number; jour: { lancements: number; installations: number; nouvelles: number; revenantes: number; parties: number; joueurs: number; pays: { pays: string; n: number }[]; tables: { nom: string; parties: number; minutes: number }[] } };
  assert.equal(d.jour.nouvelles, 1);
  assert.equal(d.jour.installations, 3);
  assert.equal(d.jour.revenantes, 2);
  assert.equal(d.jour.parties, 4);
  assert.equal(d.jour.tables[0]!.nom, TABLE);
  assert.equal(d.jour.tables[0]!.parties, 4);
  // Une seule source : les chiffres du bandeau sont les lignes du jour de stats_jour, celles que les courbes lisent.
  const jours = await s.rows('SELECT * FROM stats_jour');
  assert.deepEqual(Object.keys(jours[0]!).sort(), ['country', 'd', 'g', 'j', 'n', 'pl', 's', 'ver'], 'aucune colonne d’identifiant');
  assert.ok(jours.every((j) => j.d === DAY), 'rangé par jour UTC');
  const somme = (k: string) => jours.reduce((n, j) => n + Number(j[k]), 0);
  assert.equal(somme('j'), d.jour.installations);
  assert.equal(somme('n'), d.jour.nouvelles);
  assert.equal(somme('g'), d.jour.parties);
  assert.equal(somme('pl'), d.jour.joueurs);
  assert.equal(somme('s'), d.jour.lancements);
  assert.equal(d.jour.pays.reduce((n, p) => n + p.n, 0), d.jour.installations, 'somme par pays = total');
  const ancien = await s.rows('SELECT * FROM stats_jour WHERE d < \'2026-12-10\'');
  assert.equal(ancien.length, 0);
});

test('le quota d’écritures D1 est estimé d’après les battements du jour', async () => {
  const s = service();
  for (let i = 0; i < 3; i += 1) await s.beat(liveOf({ v: VERSION }), 'FR', NOW - i * MIN);
  const d = (await (await s.board(NOW)).json()) as { quota: { ecritures: number; limite: number; part: number } };
  assert.equal(d.quota.limite, 100_000);
  assert.equal(d.quota.ecritures, 6, 'deux écritures comptées par battement (ligne et index) : une estimation par le haut');
  assert.ok(d.quota.part > 0 && d.quota.part < 0.01);
});

test('un envoi invalide est refusé et n’écrit rien ; la lecture exige la signature ; le trop ancien est purgé', async () => {
  const s = service();
  for (const raw of ['pas du json', { v: 2, ev: { id: 'abc' } }, { v: 3, ev: {} }, { v: 2, ev: { tb: { 'https://exemple.test/x': [1, 1] } } }, 'x'.repeat(5000)]) {
    assert.equal((await s.beat(raw, 'FR', NOW)).status, typeof raw === 'string' && raw.length > 4096 ? 413 : 400, JSON.stringify(raw).slice(0, 40));
  }
  assert.equal((await s.rows('SELECT * FROM stats_presence')).length + (await s.rows('SELECT * FROM stats_jour')).length, 0);
  assert.equal((await s.board(NOW, false)).status, 403);
  await s.beat(liveOf({ v: VERSION, j: 1, g: 1, tb: { [TABLE]: [1, 1] } }), 'FR', NOW - 4 * 24 * HOUR);
  await s.beat(liveOf({ v: VERSION, j: 1, g: 1, tb: { [TABLE]: [1, 1] } }), 'FR', NOW - 10 * MIN);
  await s.env.RETOURS.prepare("INSERT INTO stats_archive_accuse (cle, jusqua, at) VALUES ('stats', ?1, ?2)").bind(Math.floor(NOW / MIN), NOW).run();
  const w = await loadWorker();
  await w.default.scheduled({}, s.env, {}, NOW);
  assert.equal((await s.rows('SELECT * FROM stats_presence')).length, 1, 'un battement de moins d’un jour reste');
  assert.equal((await s.rows('SELECT * FROM stats_jour')).length, 2, 'les compteurs par jour se gardent 13 mois, pas un jour');
  assert.equal((await s.rows('SELECT * FROM stats_direct_tables')).length, 2, 'le détail horaire se garde 90 jours (et le jour fini est agrégé)');
  assert.equal((await s.rows('SELECT * FROM stats_tables_jour')).length, 1, 'le jour de 4 jours est agrégé par jour avant toute purge');
  await s.beat(liveOf({ v: VERSION, j: 1 }), 'FR', NOW - 420 * 24 * HOUR);
  await w.default.scheduled({}, s.env, {}, NOW);
  assert.equal((await s.rows('SELECT * FROM stats_jour')).length, 2, 'au-delà de 13 mois : purgé');
});

test('la règle du jour : le premier envoi se compte par jour UTC, deux jours locaux dans un même jour UTC ne comptent qu’une installation', () => {
  const log = newUsageLog(DAY, false);
  noteUsageLaunch(log, DAY, VERSION);
  // Le jour local de la borne est « 2026-12-10 » ; il est 23 h UTC la veille pour une borne à l'est : le jour UTC est 2026-12-09.
  const a = buildUsageLive(log, { today: DAY, utc: '2026-12-09', version: VERSION });
  assert.equal(a.ev.j, 1);
  markUsageLiveSent(log, a, DAY, '2026-12-09');
  const encore = '2026-12-11';
  noteUsageLaunch(log, encore, VERSION);
  assert.equal(buildUsageLive(log, { today: encore, utc: '2026-12-09', version: VERSION }).ev.j, undefined, 'même jour UTC : déjà comptée');
  assert.equal(buildUsageLive(log, { today: encore, utc: '2026-12-10', version: VERSION }).ev.j, 1, 'nouveau jour UTC : comptée de nouveau');
  assert.equal(checkUsageLive({ v: 2, ev: { n: 1 } }).ok, false, 'une installation neuve sans « active » est incohérente');
});

test('la borne n’envoie rien hors d’une appli installée : réseau coupé, ni envoi, ni battement, ni lot', async () => {
  const t = borne({ network: false });
  try {
    t.stats.start();
    t.stats.game({ table: TABLE, seconds: 60, crashed: false }, 'p');
    assert.equal(await t.stats.sendLive(), 'hors-ligne');
    t.stats.flush();
    assert.equal(t.calls.length, 0, 'aucun appel réseau');
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test('frontend.ts ne laisse envoyer que l’appli empaquetée (ou un relais explicite)', () => {
  const src = fs.readFileSync(path.join(REPO_ROOT, 'app/src/frontend.ts'), 'utf8');
  assert.match(src, /app\.isPackaged \|\| Boolean\(process\.env\.CYBERPINBALL_RELAIS\)/);
  assert.match(src, /network: usageNetwork/);
  assert.match(src, /onRelaunch\(\(\) => usage\.noteRelaunch\(\)\)/, 'toute relance interne passe par screen-guard : le lancement qui suit n’est pas compté');
  assert.match(fs.readFileSync(path.join(REPO_ROOT, 'app/src/screen-guard.ts'), 'utf8'), /relaunchHook\?\.\(\)[\s\S]*relaunchThroughShellLauncher\(args\)/, 'le compteur est prévenu avant le relais Shell Launcher');
});

test('une partie de moins de 30 s n’est pas une partie jouée : ni partie, ni joueur, ni table ; un plantage reste compté', () => {
  const log = newUsageLog(DAY, true);
  noteUsageLaunch(log, DAY, VERSION);
  noteUsageGame(log, DAY, { table: TABLE, seconds: 5, crashed: false, player: 'aaaaaaaa' });
  noteUsageGame(log, DAY, { table: TABLE, seconds: 29, crashed: false, player: 'bbbbbbbb' });
  const a = buildUsageLive(log, { today: DAY, version: VERSION });
  assert.equal(a.ev.g, undefined);
  assert.equal(a.ev.pl, undefined);
  assert.equal(a.ev.tb, undefined);
  noteUsageGame(log, DAY, { table: TABLE, seconds: 30, crashed: false, player: 'cccccccc' });
  const b = buildUsageLive(log, { today: DAY, version: VERSION });
  assert.equal(b.ev.g, 1);
  assert.equal(b.ev.pl, 1);
});

test('le jour en cours remonte dans toutes les cartes : tables, rubriques, menus, fonctions ; jamais deux fois avec un lot du même jour', async () => {
  const log = playedLog();
  noteUsageScreen(log, DAY, 'roue');
  noteUsageScreen(log, DAY, 'roue');
  noteUsageMenu(log, DAY, 'vr');
  noteUsageFunction(log, DAY, 'jukebox');
  const live = buildUsageLive(log, { today: DAY, version: VERSION });
  assert.deepEqual(live.ev.sc, { roue: 2 });
  assert.deepEqual(live.ev.mn, { vr: 1 });
  assert.deepEqual(live.ev.fn, ['jukebox', 'vr'], 'le menu vr compte aussi la fonction vr');
  assert.ok(checkUsageLive(live).ok);
  markUsageLiveSent(log, live, DAY);
  const beat = buildUsageLive(log, { today: DAY, version: VERSION });
  assert.equal(beat.ev.sc, undefined, 'rien de neuf : rien ne repart');
  assert.equal(beat.ev.fn, undefined);
  noteUsageScreen(log, DAY, 'roue');
  assert.deepEqual(buildUsageLive(log, { today: DAY, version: VERSION }).ev.sc, { roue: 1 }, 'seulement la différence');
  const off = playedLog();
  noteUsageFunction(off, DAY, 'jukebox');
  setUsageOption(off, 'fonctions', false);
  assert.equal(buildUsageLive(off, { today: DAY, version: VERSION }).ev.fn, undefined, 'option fonctions coupée : aucune fonction ne part');
  for (const raw of [{ v: 2, ev: { sc: { inconnue: 1 } } }, { v: 2, ev: { mn: { 'x/y': 1 } } }, { v: 2, ev: { fn: ['inconnue'] } }, { v: 2, ev: { fn: ['jukebox', 'jukebox'] } }]) assert.equal(checkUsageLive(raw).ok, false, JSON.stringify(raw));

  const s = service();
  assert.equal((await s.beat(live, 'FR', NOW)).status, 204);
  // Un lot du jour en cours (une borne à l'est du fuseau) : ignoré pour les listes, le direct fait foi.
  await s.env.RETOURS.prepare("INSERT INTO stats_lots (day, nw, wk, s, g, pl, sc, mn, tb) VALUES ('2026-12-10', 0, 1, 1, 9, 1, '{\"roue\":50}', '{}', '{\"Table du lot\":[9,90]}')").bind().run();
  const r = await s.board(NOW, true, '/api/admin/statistiques?from=2026-12-01&to=2026-12-10');
  assert.equal(r.status, 200);
  const d = (await r.json()) as { totaux: { parties: number }; tables: { nom: string; parties: number }[]; rubriques: { nom: string; ouvertures: number }[]; menus: { nom: string }[]; fonctions: { nom: string; installations: number }[]; coherence: string[]; jours: { d: string; minutes: number | null }[] };
  // Invariant : des parties ce jour et l'option tables active => le classement des tables n'est pas vide.
  assert.ok(d.totaux.parties > 0);
  assert.equal(d.tables[0]!.nom, TABLE);
  assert.equal(d.tables[0]!.parties, 2);
  assert.ok(!d.tables.some((x) => x.nom === 'Table du lot'));
  assert.deepEqual(d.rubriques, [{ nom: 'roue', ouvertures: 2 }]);
  assert.deepEqual(d.menus.map((m) => m.nom), ['vr']);
  assert.deepEqual(d.fonctions.map((x) => x.nom).sort(), ['jukebox', 'vr']);
  assert.equal(d.jours.find((j) => j.d === DAY)!.minutes, 12, 'les minutes du jour en cours viennent des tables du direct');
  assert.deepEqual(d.coherence, []);
  // Aucune colonne d'identifiant.
  const noms = await s.rows('SELECT * FROM stats_direct_noms');
  assert.deepEqual(Object.keys(noms[0]!).sort(), ['h', 'kind', 'n', 'nom']);
});

test('une borne allumée de 23 h 50 à 0 h 10 UTC est active les deux jours, sans être relancée', async () => {
  const t = borne();
  const s = service();
  try {
    t.clock.now = Date.UTC(2026, 11, 9, 23, 50);
    t.stats.start();
    assert.equal(await t.stats.sendLive(), 'envoye');
    t.clock.now = Date.UTC(2026, 11, 10, 0, 10);
    t.stats.game({ table: TABLE, seconds: 300, crashed: false }, 'profil-exemple');
    assert.equal(await t.stats.sendLive(), 'envoye');
    const bodies = t.calls.map((c) => JSON.parse(c.body) as UsageLive);
    assert.equal(bodies[0]!.ev.j, 1);
    assert.equal(bodies[1]!.ev.j, 1, 'le premier envoi du nouveau jour UTC marque l’installation active, même sans relance');
    t.clock.now += 5 * MIN;
    assert.equal(await t.stats.sendLive(), 'envoye');
    assert.equal((JSON.parse(t.calls[2]!.body) as UsageLive).ev.j, undefined, 'un seul j par jour UTC');
    for (const [i, at] of [Date.UTC(2026, 11, 9, 23, 50), Date.UTC(2026, 11, 10, 0, 10)].entries()) assert.equal((await s.beat(bodies[i]!, 'FR', at)).status, 204);
    const r = await s.board(Date.UTC(2026, 11, 10, 1, 0), true, '/api/admin/statistiques?from=2026-12-09&to=2026-12-10');
    const d = (await r.json()) as { jours: { d: string; installations: number }[]; coherence: string[] };
    assert.deepEqual(d.jours.map((j) => j.installations), [1, 1]);
    assert.deepEqual(d.coherence, []);
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test('une relance interne de l’OS (langue, assistant, retour du bureau) n’est pas un lancement de plus ; un vrai démarrage tardif l’est', () => {
  const t = borne();
  try {
    t.stats.start();
    assert.equal(t.stats.snapshot().days[DAY]!.s, 1);
    t.stats.noteRelaunch();
    t.stats.flush();
    const again = () =>
      createUsageStats({ file: path.join(t.dir, 'statistiques.json'), version: VERSION, fresh: false, hardware: () => ({ scr: 1, mode: 'bureau', vr: false, lang: 'fr' }), origin: 'https://exemple.test', fetch: (() => Promise.reject(new Error('x'))) as unknown as typeof fetch, now: () => t.clock.now, timers: false });
    t.clock.now += 10_000;
    const second = again();
    second.start();
    assert.equal(second.snapshot().days[DAY]!.s, 1, 'la relance interne ne compte pas');
    t.clock.now += 3_600_000;
    const third = again();
    third.start();
    assert.equal(third.snapshot().days[DAY]!.s, 2, 'un démarrage sans relance interne devant lui compte');
    t.clock.now += 10_000;
    third.noteRelaunch();
    t.clock.now += 5 * MIN;
    const fourth = again();
    fourth.start();
    assert.equal(fourth.snapshot().days[DAY]!.s, 3, 'une relance annoncée mais restée sans suite plus de deux minutes ne masque pas un vrai lancement');
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test('le direct de la console avertit : pic de connectés au-dessus des installations actives, parties dans une version sans installation active', async () => {
  const s = service();
  const at = Date.UTC(2026, 11, 10, 10, 0);
  // Une borne en essai.40 (ancien protocole) : bat et joue sans jamais être marquée active ; une borne essai.42 marquée active.
  assert.equal((await s.beat(liveOf({ v: '0.2.7-essai.40', g: 4, pl: 0 }), 'FR', at)).status, 204);
  assert.equal((await s.beat(liveOf({ v: '0.2.7-essai.42', j: 1, s: 1 }), 'FR', at + MIN)).status, 204);
  const r = await s.board(at + 2 * MIN);
  const d = (await r.json()) as { pic: number; connectes: number; incoherences: string[] };
  assert.equal(d.connectes, 2);
  assert.equal(d.pic, 2);
  assert.ok(d.incoherences.some((x) => /Pic de 2 connectés/.test(x)), JSON.stringify(d.incoherences));
  assert.ok(d.incoherences.some((x) => /parties en 0\.2\.7-essai\.40 mais aucune installation active/.test(x)), JSON.stringify(d.incoherences));
  // Une journée cohérente ne lève rien.
  const ok = service();
  assert.equal((await ok.beat(liveOf({ v: VERSION, j: 1, s: 1, g: 1, pl: 1 }), 'FR', at)).status, 204);
  const good = (await (await ok.board(at + MIN)).json()) as { incoherences: string[] };
  assert.deepEqual(good.incoherences, []);
});
