// La ligue : le service (packages/service-telephone/ligue.mjs) et la borne (ligue.ts).
//
// Invariants fixés ici :
// - 1 point par joueur battu plus 1 pour avoir joué ; à égalité de score, personne n'est battu ;
//   semaine : les 2 meilleures tables ; saison finie : la moins bonne semaine est retirée ;
// - une semaine se clôt 24 h après sa fin, signée, et ne change plus ;
// - une borne en retard est prise jusqu'à la clôture, jamais après ;
// - un score invraisemblable est mis de côté, et l'administrateur peut le rendre ;
// - rien ne part d'une borne qui ne s'est pas inscrite.

import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { signFeedback, signFeedbackAdmin } from '../feedback';
import { createLeagueClient, LEAGUE_PUBLIC_KEY, leagueScore, LEAGUE_GRACE_MS, LEAGUE_WEEK_MS, leagueId, leagueScoreFits, verifyLeagueResult, type LeagueState, type LeagueTable } from '../ligue';
import { signScore, type RankedScore } from '../rankings';
import { createPlayerKey, type PlayerKey } from '../sharing';
import { memoryD1, SERVICE_DIR } from './fausse-d1';

/** Un lundi à minuit (UTC). */
const START = Date.UTC(2027, 0, 4);
const HOUR = 3_600_000;

interface Ligue {
  tablePoints(scores: { pk: string; score: number }[]): Map<string, { score: number; points: number }>;
  weekStandings(tables: { board: string }[], players: object[], scores: object[]): { id: string; points: number; rank: number }[];
  seasonStandings(weeks: { id: string; points: number }[][], players: object[], total: number): { id: string; points: number; rank: number; weeks: number[] }[];
  drawWeek(season: string, n: number, reservoir: object[], used: string[], voted?: object): Promise<{ vpsId: string; kind: string; voted?: true }[]>;
}
const load = <T>(name: string) => import(pathToFileURL(path.join(SERVICE_DIR, name)).href) as Promise<T>;

const reservoir = Array.from({ length: 24 }, (_, i) => ({
  board: `${crypto.createHash('sha256').update(`table ${i}`).digest('hex')}:`,
  title: `Table d’essai ${i + 1}`,
  vpsId: `vps-${i + 1}`,
  balls: 3,
  kind: i < 12 ? 'connue' : 'decouverte',
  plafond: 1_000_000,
}));

const players = [
  { pk: 'a', id: 'a', name: 'Alix' },
  { pk: 'b', id: 'b', name: 'Bao' },
  { pk: 'c', id: 'c', name: 'Cléo' },
  { pk: 'd', id: 'd', name: 'Dune' },
];

test('points : un par joueur battu plus un pour avoir joué, les égalités ne se battent pas', async () => {
  const l = await load<Ligue>('ligue.mjs');
  const points = l.tablePoints([
    { pk: 'a', score: 500 },
    { pk: 'b', score: 500 },
    { pk: 'c', score: 100 },
    { pk: 'c', score: 300 },
  ]);
  assert.deepEqual(Object.fromEntries(points), { a: { score: 500, points: 2 }, b: { score: 500, points: 2 }, c: { score: 300, points: 1 } });
});

test('semaine : les 2 meilleures tables, même place à égalité, celui qui n’a pas joué à 0', async () => {
  const l = await load<Ligue>('ligue.mjs');
  const tables = [{ board: 'x' }, { board: 'y' }, { board: 'z' }];
  const s = (pk: string, board: string, score: number) => ({ pk, board, score });
  const week = l.weekStandings(tables, players, [s('a', 'x', 30), s('b', 'x', 20), s('c', 'x', 10), s('a', 'y', 30), s('b', 'y', 20), s('a', 'z', 5), s('b', 'z', 9), s('c', 'z', 9)]);
  // a : 3 + 2 (+1 non compté) = 5 ; b : 2 + 2 = 4 ; c : 2 + 1 = 3 ; d : 0.
  assert.deepEqual(week.map((x) => [x.id, x.points, x.rank]), [['a', 5, 1], ['b', 4, 2], ['c', 3, 3], ['d', 0, 4]]);
  const tie = l.weekStandings(tables, players, [s('a', 'x', 10), s('b', 'x', 10)]);
  assert.deepEqual(tie.map((x) => [x.id, x.points, x.rank]), [['a', 1, 1], ['b', 1, 1], ['c', 0, 3], ['d', 0, 3]]);
});

test('saison : la moins bonne semaine retirée seulement quand toutes sont closes', async () => {
  const l = await load<Ligue>('ligue.mjs');
  const week = (a: number, b: number) => [{ id: 'a', points: a }, { id: 'b', points: b }];
  const two = players.slice(0, 2);
  assert.deepEqual(l.seasonStandings([week(5, 2), week(1, 2)], two, 3).map((x) => [x.id, x.points]), [['a', 6], ['b', 4]]);
  assert.deepEqual(l.seasonStandings([week(5, 3), week(1, 3), week(1, 3)], two, 3).map((x) => [x.id, x.points, x.rank]), [['a', 6, 1], ['b', 6, 1]]);
});

test('tirage : une connue, une découverte, une au vote, sans jeu qui revienne, et toujours le même', async () => {
  const l = await load<Ligue>('ligue.mjs');
  const first = await l.drawWeek('s', 1, reservoir, []);
  assert.equal(first.length, 3);
  assert.equal(first[0]!.kind, 'connue');
  assert.ok(first.some((t) => t.kind === 'decouverte'));
  assert.deepEqual(await l.drawWeek('s', 1, reservoir, []), first);
  const used = first.map((t) => t.vpsId);
  const second = await l.drawWeek('s', 2, reservoir, used, reservoir.find((e) => !used.includes(e.vpsId)));
  assert.equal(second.filter((t) => t.voted).length, 1);
  assert.equal(second.some((t) => used.includes(t.vpsId)), false);
});

async function service() {
  const w = await load<{ default: { fetch(r: Request, env: unknown, ctx: unknown, now?: number): Promise<Response>; scheduled(e: unknown, env: unknown, ctx: unknown, now?: number): Promise<void> } }>('worker.mjs');
  const d1 = memoryD1();
  const admin = createPlayerKey();
  const signing = crypto.generateKeyPairSync('ed25519');
  const publicKey = Buffer.from(signing.publicKey.export({ format: 'jwk' }).x!, 'base64url').toString('hex');
  const env = { ADRESSES: {}, ASSETS: {}, ADMIN_PUBLIC_KEY: admin.publicKey, RETOURS: d1, LIGUE_SIGNING_KEY: signing.privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64') };
  const clock = { now: START + HOUR, offline: false };
  const fetcher = (async (url: string, init?: RequestInit) => {
    if (clock.offline) throw new TypeError('réseau coupé');
    return w.default.fetch(new Request(url, init), env, {}, clock.now);
  }) as typeof fetch;
  let seq = 0;
  const adminCall = async (method: string, route: string, body?: object) => {
    const text = body === undefined ? '' : JSON.stringify(body);
    const headers = signFeedbackAdmin(admin.privateKey, method, `/api/admin/${route}`, text, clock.now + ++seq);
    const r = await w.default.fetch(new Request(`https://t.cyberpinball.com/api/admin/${route}`, { method, headers, ...(body === undefined ? {} : { body: text }) }), env, {}, clock.now);
    return { status: r.status, json: (await r.json()) as Record<string, any> };
  };
  const borne = (name: string) => {
    const key: PlayerKey = createPlayerKey();
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ligue-'));
    // L'heure du test avance à chaque lecture : deux requêtes signées n'ont jamais la même date.
    const client = createLeagueClient({ dataDir, key: () => key, fetch: fetcher, now: () => new Date(clock.now + ++seq) });
    const score = (table: LeagueTable, value: number, over: Partial<RankedScore> = {}) =>
      signScore(key, { name, board: table.board, balls: 3, table: { title: table.title, vpsId: table.vpsId }, score: value, at: new Date(clock.now).toISOString(), how: 'rom', ...over });
    return { key, client, score, name, dataDir, join: (mine: RankedScore[] = []) => client.join({ name, country: 'FR' }, mine) };
  };
  const state = async () => (await (await fetcher('https://t.cyberpinball.com/api/ligue')).json()) as LeagueState;
  const open = async () => {
    const r = await adminCall('POST', 'ligue', { id: 'essai', debut: START, semaines: 4, reservoir });
    assert.equal(r.status, 200, JSON.stringify(r.json));
  };
  const cron = () => w.default.scheduled({}, env, {}, clock.now);
  return { d1, env, clock, fetcher, adminCall, borne, state, open, cron, publicKey };
}

test('saison ouverte par l’administrateur seulement ; sans elle, rien', async () => {
  const s = await service();
  assert.deepEqual(await s.state(), {});
  assert.equal((await s.adminCall('POST', 'ligue', { id: 'essai', debut: START, semaines: 4, reservoir: reservoir.slice(0, 5) })).status, 400);
  await s.open();
  const state = await s.state();
  assert.equal(state.semaine, 1);
  assert.equal(state.ouvertes![0]!.tables.length, 3);
  assert.equal(state.vote!.length, 3);
  assert.equal(JSON.stringify(state).includes('plafond'), false);
});

test('une borne non inscrite n’envoie rien ; inscrite, ses scores de la semaine comptent', async () => {
  const s = await service();
  await s.open();
  const alix = s.borne('Alix');
  await alix.client.refresh(true);
  const table = alix.client.state().ouvertes![0]!.tables[0]!;
  alix.client.record(alix.score(table, 1000));
  assert.equal(alix.client.pending(), 0);
  assert.equal(await alix.join([alix.score(table, 1000)]), 'ok');
  const bao = s.borne('Bao');
  assert.equal(await bao.join(), 'ok');
  bao.client.record(bao.score(table, 2000));
  await bao.client.flush();
  const week = (await s.state()).ouvertes![0]!;
  assert.deepEqual(week.classement.map((l) => [l.name, l.points, l.rank]), [['Bao', 2, 1], ['Alix', 1, 2]]);
  assert.equal(week.classement[0]!.id, leagueId(bao.key.publicKey));
});

test('refusés : mauvaises billes, autre version, score retouché, date future', async () => {
  const s = await service();
  await s.open();
  const alix = s.borne('Alix');
  await alix.join();
  const table = alix.client.state().ouvertes![0]!.tables[0]!;
  const post = async (...scores: object[]) => ((await (await s.fetcher('https://t.cyberpinball.com/api/ligue/scores', { method: 'POST', body: JSON.stringify({ scores }) })).json()) as { scores: string[] }).scores;
  const good = alix.score(table, 1000);
  const bao = s.borne('Bao');
  const codes = await post(
    alix.score(table, 1000, { balls: 5 }),
    alix.score(table, 1000, { board: `${'0'.repeat(64)}:` }),
    { ...good, score: 999_999 },
    alix.score(table, 1000, { at: new Date(s.clock.now + HOUR).toISOString() }),
    alix.score(table, 1000, { at: new Date(START - HOUR).toISOString() }),
    bao.score(table, 1000),
    good,
  );
  assert.deepEqual(codes, ['billes', 'table', 'signature', 'date', 'hors-saison', 'non-inscrit', 'compte']);
});

test('billes non relevées par la borne : refusées, jamais devinées', async () => {
  const s = await service();
  await s.open();
  const alix = s.borne('Alix');
  await alix.join();
  const table = alix.client.state().ouvertes![0]!.tables[0]!;
  const post = async (...scores: object[]) => ((await (await s.fetcher('https://t.cyberpinball.com/api/ligue/scores', { method: 'POST', body: JSON.stringify({ scores }) })).json()) as { scores: string[] }).scores;
  assert.deepEqual(await post(alix.score(table, 1000, { balls: undefined })), ['billes']);
  assert.equal(leagueScoreFits(alix.client.state(), alix.score(table, 1000, { balls: undefined }), s.clock.now), false);
});

test('le 3 lu sur une carte non détaillée part à la ligue seulement, re-signé', () => {
  const key = createPlayerKey();
  const sent = signScore(key, { name: 'Alix', board: `${'a'.repeat(64)}:`, table: { title: 'Essai', vpsId: 'abc' }, score: 10, at: new Date(START).toISOString(), how: 'rom' });
  const mine = leagueScore(sent, { balls: 3, source: 'rom', deduced: true }, key);
  assert.equal(mine.balls, 3);
  assert.notEqual(mine.sig, sent.sig);
  assert.equal(sent.balls, undefined);
  assert.equal(leagueScore(sent, { balls: 5, source: 'rom', deduced: true }, key), sent);
  assert.equal(leagueScore(sent, { balls: 3, source: 'rom' }, key), sent);
  assert.equal(leagueScore(sent, undefined, key), sent);
});

test('hors ligne : pris jusqu’à 24 h après la fin, puis clos, signé, figé', async () => {
  const s = await service();
  await s.open();
  const [alix, bao] = [s.borne('Alix'), s.borne('Bao')];
  await alix.join();
  await bao.join();
  const table = alix.client.state().ouvertes![0]!.tables[0]!;
  s.clock.now = START + LEAGUE_WEEK_MS - HOUR;
  s.clock.offline = true;
  alix.client.record(alix.score(table, 5000));
  bao.client.record(bao.score(table, 9000));
  await alix.client.flush();
  assert.equal(alix.client.pending(), 1, 'gardé tant que le réseau manque');
  // Alix revient dans les 24 h : compté. Bao revient après : trop tard.
  s.clock.offline = false;
  s.clock.now = START + LEAGUE_WEEK_MS + LEAGUE_GRACE_MS - HOUR;
  await alix.client.flush();
  assert.equal(alix.client.pending(), 0);
  s.clock.now = START + LEAGUE_WEEK_MS + LEAGUE_GRACE_MS + HOUR;
  await s.cron();
  await bao.client.flush();
  assert.equal(bao.client.pending(), 0, 'trop tard : sorti de la file');
  const state = await s.state();
  assert.equal(state.resultats!.length, 1);
  const result = verifyLeagueResult(state.resultats![0]!, s.publicKey)!;
  assert.deepEqual(result.classement.map((l) => [l.name, l.points]), [['Alix', 1], ['Bao', 0]]);
  assert.equal(verifyLeagueResult({ ...state.resultats![0]!, body: state.resultats![0]!.body.replace('Alix', 'Bob') }, s.publicKey), undefined);
  s.clock.now += LEAGUE_WEEK_MS;
  await s.cron();
  assert.equal((await s.state()).resultats![0]!.body, state.resultats![0]!.body, 'figé');
});

test('invraisemblable : mis de côté, hors des points, rendu par l’administrateur', async () => {
  const s = await service();
  await s.open();
  const alix = s.borne('Alix');
  await alix.join();
  const table = alix.client.state().ouvertes![0]!.tables[0]!;
  alix.client.record(alix.score(table, 5_000_000));
  await alix.client.flush();
  assert.equal((await s.state()).ouvertes![0]!.classement[0]!.points, 0);
  const held = (await s.adminCall('GET', 'ligue')).json.suspects as { n: number; pk: string; board: string }[];
  assert.equal(held.length, 1);
  assert.equal((await s.adminCall('POST', 'ligue/scores', { n: 1, pk: held[0]!.pk, board: held[0]!.board })).status, 200);
  assert.equal((await s.state()).ouvertes![0]!.classement[0]!.points, 1);
});

test('vote : réservé aux inscrits, la table élue sort la semaine suivante ; « oublie-moi » efface', async () => {
  const s = await service();
  await s.open();
  const alix = s.borne('Alix');
  await alix.client.refresh(true);
  const choice = alix.client.state().vote![1]!;
  assert.equal(await alix.client.vote(choice.board), 'refused');
  await alix.join();
  assert.equal(await alix.client.vote(choice.board), 'ok');
  assert.equal(alix.client.state().vote!.find((v) => v.board === choice.board)!.voix, 1);
  s.clock.now = START + LEAGUE_WEEK_MS + HOUR;
  const week2 = (await s.state()).ouvertes!.find((w) => w.n === 2)!;
  assert.equal(week2.tables.find((t) => t.voted)!.board, choice.board);
  assert.equal((await s.state()).joueurs!.length, 1);
  const forgotten = await s.fetcher('https://t.cyberpinball.com/api/oubli', { method: 'POST', body: JSON.stringify(signFeedback(alix.key, { op: 'forget' }, s.clock.now)) });
  assert.equal(forgotten.status, 200);
  assert.equal((await s.state()).joueurs!.length, 0);
});

test('la clé publique de la ligue est renseignée : sans elle, aucun résultat clos ne se vérifie', () => {
  assert.match(LEAGUE_PUBLIC_KEY, /^[0-9a-f]{64}$/, 'LEAGUE_PUBLIC_KEY : 32 octets en hexadécimal (node interne/ligue-cles.mjs)');
});
