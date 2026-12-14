// Classement en ligne d'une partie à plusieurs sur la borne (14/12/2026) : chaque score part sous la clé de
// son joueur, une fois les places fixées ; jamais l'Invité, un Enfant ni un profil jamais mis en ligne ; une
// correction ne publie ni deux fois ni pour le mauvais profil. Et aucun profil ne disparaît du choix des
// joueurs sans sa raison.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  DEFAULT_CHILD_SETTINGS,
  goOffline,
  goOnline,
  GUEST_SEAT,
  loadPendingScores,
  loadPlayerProfiles,
  loadRankings,
  loadSocial,
  MAIN_PROFILE_ID,
  navigationKeys,
  newSocialState,
  PENDING_SCORES_FILE,
  profileDir,
  publishForProfile,
  rankingsFile,
  saveChildSettings,
  savePlayerProfiles,
  saveSocial,
  setLanguage,
  socialFile,
  verifyScore,
  type PendingScore,
  type PlayedScore,
  type PlayerProfile,
  type ProfilePublication,
  type RankedGame,
  type RankedScore,
  type Seat,
} from '../index';
import { REPO_ROOT } from './i18n-scan';

/* eslint-disable @typescript-eslint/no-require-imports */
interface Players {
  settle(): void;
  idle(): Promise<void>;
}
interface Action { key?: string; label: string; run(): void }
interface Row { text: string; detail?: string; action?: number; pick?: boolean }
interface Built { actions: Action[]; sections: { rows: Row[] }[]; keys?(input: object): boolean; back?(): void }
interface Menu {
  action(table: object, back: () => void, launch: () => void): { run(): void } | undefined;
  gameOver(table: object, played: PlayedScore[], counted: number | undefined, facts: object, chosen: Seat[] | undefined, online: Promise<RankedGame | undefined>): boolean;
}
const { createLocalPlayers } = require(path.join(REPO_ROOT, 'app', 'dist', 'local-players.js')) as { createLocalPlayers(host: object): Players };
const { createLocalPlayersMenu } = require(path.join(REPO_ROOT, 'app', 'dist', 'local-players-menu.js')) as { createLocalPlayersMenu(host: object): Menu };

const AT = '2026-12-14T20:00:00.000Z';
const NOW = new Date('2026-12-14T21:00:00.000Z');
const TABLE = { id: 't1', file: 'neon.vpx', title: 'Neon Test' };
const GAME: RankedGame = { board: `${'a'.repeat(64)}:`, balls: 3, table: { title: 'Neon Test' } };
const person = (id: string, type: PlayerProfile['type']): PlayerProfile => ({ id, nom: id, type, creeLe: '2026-01-01' });
const played = (score: number, player: number, of = 2): PlayedScore => ({ at: AT, score, player, of, how: 'rom' });
const pending = (score: number, at = AT): PendingScore['score'] => ({ ...GAME, score, at, how: 'rom' });

/** Une borne : le principal et bea en ligne, cyd jamais, petit (Enfant) en ligne, un Invité. */
function cabinet(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-classement-plusieurs-'));
  savePlayerProfiles(dir, [...loadPlayerProfiles(dir), person('bea', 'adulte'), person('cyd', 'adulte'), person('petit', 'enfant'), person('visiteur', 'invite')]);
  saveSocial(profileDir(dir, MAIN_PROFILE_ID), newSocialState(NOW));
  assert.equal(goOnline(dir, 'bea', { now: NOW }).ok, true);
  saveChildSettings(dir, 'petit', { ...DEFAULT_CHILD_SETTINGS, network: 'full' });
  assert.equal(goOnline(dir, 'petit', { now: NOW }).ok, true);
  return dir;
}
const keyOf = (dir: string, id: string) => loadSocial(profileDir(dir, id)).key.publicKey;
const ranked = (dir: string, id: string): RankedScore[] => loadRankings(rankingsFile(profileDir(dir, id)), NOW).store.scores;

/** Le service et ses écrans, comme dans l'application ; tout score publié passe par la vraie signature. */
function desk(dir: string) {
  const sent: RankedScore[] = [];
  const asked: string[] = [];
  let build: (() => Built) | undefined;
  const players = createLocalPlayers({
    dataDir: dir,
    current: () => MAIN_PROFILE_ID,
    reloadScores: () => undefined,
    level: { gameEnded: () => undefined, takeBackGame: () => undefined },
    levelsOpen: () => false,
    publish: (id: string, score: PendingScore['score']): ProfilePublication['outcome'] => {
      asked.push(id);
      const done = publishForProfile(dir, id, score, { country: 'FR', now: NOW });
      if (done.outcome === 'sent') sent.push(done.score);
      return done.outcome;
    },
  });
  const menu = createLocalPlayersMenu({
    players,
    dataDir: dir,
    library: { openCustom: (b: () => Built) => (build = b), leave: () => (build = undefined) },
    current: () => MAIN_PROFILE_ID,
    available: () => true,
    groups: () => [],
    keys: () => navigationKeys({ buttons: {}, navigation: { previous: 'ShiftLeft', next: 'ShiftRight', confirm: 'Enter', back: 'Escape' } }),
    perPlayer: () => true,
    play: () => undefined,
    openScores: () => undefined,
  });
  return {
    sent,
    asked,
    menu,
    players,
    screen: () => build!(),
    press: (key: string) => build!().actions.find((a) => a.key === key)!.run(),
    over: (seats: Seat[] | undefined, scores = [played(1_000_000, 1), played(2_000_000, 2)], online: RankedGame | undefined = GAME) =>
      menu.gameOver(TABLE, scores, undefined, { table: GAME.table, seconds: 600, entered: [], newTable: false, at: new Date(AT) }, seats, Promise.resolve(online)),
    /** Qui a reçu quoi au classement. */
    board: () => sent.map((s) => [s.key, s.score]),
  };
}

test('chaque score part sous la clé de son joueur, au départ du bilan et pas avant', async () => {
  const dir = cabinet();
  const d = desk(dir);
  assert.equal(d.over([MAIN_PROFILE_ID, 'bea']), true);
  await d.players.idle();
  assert.equal(d.sent.length, 0, 'le bilan est ouvert : les joueurs peuvent encore changer');
  assert.equal(loadPendingScores(dir).length, 2, 'gardés, même si la borne s’éteint');
  d.press('wheel');
  await d.players.idle();
  assert.deepEqual(d.board(), [[keyOf(dir, MAIN_PROFILE_ID), 1_000_000], [keyOf(dir, 'bea'), 2_000_000]]);
  assert.notEqual(d.sent[0]!.key, d.sent[1]!.key);
  for (const s of d.sent) assert.ok(verifyScore(s, NOW), 'une autre borne l’accepte');
  assert.equal(d.sent[1]!.name, 'bea');
  assert.equal(d.sent[1]!.country, 'FR');
  // Gardé chez son joueur : il repart à la prochaine connexion de ce profil.
  assert.deepEqual(ranked(dir, 'bea').map((s) => s.score), [2_000_000]);
  assert.equal(fs.existsSync(path.join(dir, PENDING_SCORES_FILE)), false);
});

test('jamais l’Invité, un Enfant ni un profil jamais mis en ligne, et sans rien créer chez eux', async () => {
  const dir = cabinet();
  const d = desk(dir);
  d.over([GUEST_SEAT, 'cyd', 'petit', MAIN_PROFILE_ID], [played(10_000, 1, 4), played(20_000, 2, 4), played(30_000, 3, 4), played(40_000, 4, 4)]);
  d.press('wheel');
  await d.players.idle();
  assert.deepEqual(d.board(), [[keyOf(dir, MAIN_PROFILE_ID), 40_000]]);
  assert.equal(d.asked.includes(GUEST_SEAT), false);
  assert.equal(fs.existsSync(socialFile(profileDir(dir, 'cyd'))), false, 'aucune clé créée pour un profil hors ligne');
  assert.deepEqual(ranked(dir, 'petit'), []);
  assert.deepEqual(loadPendingScores(dir), [], 'rien n’attend pour eux');
});

test('corriger les joueurs : seul le dernier choix part, une seule fois', async () => {
  const dir = cabinet();
  const d = desk(dir);
  d.over(['bea', MAIN_PROFILE_ID]);
  // Les places étaient inversées : la place 1 revient au profil en cours, les deux s'échangent.
  d.press('fix');
  const input = (code: string) => d.screen().keys!({ type: 'keyDown', code, isAutoRepeat: false });
  const order = loadPlayerProfiles(dir).filter((p) => p.type !== 'invite').map((p) => p.id);
  assert.equal(order.indexOf('bea') - order.indexOf(MAIN_PROFILE_ID), 1);
  input('ShiftLeft');
  input('Enter');
  d.press('results');
  await d.players.idle();
  assert.equal(d.sent.length, 0);
  d.press('again');
  await d.players.idle();
  assert.deepEqual(d.board(), [[keyOf(dir, MAIN_PROFILE_ID), 1_000_000], [keyOf(dir, 'bea'), 2_000_000]]);
  // Une autre partie commence, la borne redémarre : rien ne repart.
  d.players.settle();
  await d.players.idle();
  assert.equal(d.sent.length, 2);
  const again = desk(dir);
  await again.players.idle();
  assert.equal(again.sent.length, 0);
});

test('« Qui a joué ? » ne demande que les noms : sans réponse rien ne part, Retour les valide comme le bouton', async () => {
  const dir = cabinet();
  const d = desk(dir);
  d.over(undefined);
  d.players.settle();
  await d.players.idle();
  assert.equal(d.sent.length, 0);
  // Les scores se gardent toujours : aucun bouton ne demande s'il faut les enregistrer.
  for (const leave of ['bouton', 'retour']) {
    const e = desk(cabinet());
    e.over(undefined);
    assert.deepEqual(e.screen().actions.map((a) => a.key), ['seat0', 'seat1', 'results']);
    if (leave === 'bouton') e.press('results');
    else e.screen().back!();
    assert.ok(e.screen().actions.some((a) => a.key === 'fix'), 'le bilan s’ouvre');
    e.press('wheel');
    await e.players.idle();
    // Deuxième place sur Invité, proposée d'office : seul le premier score part.
    assert.deepEqual(e.sent.map((s) => s.score), [1_000_000], leave);
  }
});

test('bilan fermé par un autre chemin, ou borne éteinte : les scores partent à la partie suivante ou au retour', async () => {
  const dir = cabinet();
  const d = desk(dir);
  d.over([MAIN_PROFILE_ID, 'bea']);
  await d.players.idle();
  const next = desk(dir);
  await next.players.idle();
  assert.equal(next.sent.length, 2);
  // La partie suivante fixe aussi les joueurs de celle d'avant.
  const other = cabinet();
  const e = desk(other);
  e.over([MAIN_PROFILE_ID, 'bea']);
  e.players.settle();
  await e.players.idle();
  assert.equal(e.sent.length, 2);
});

test('partie non classée (VPX d’essai, version illisible) et records du tableau d’honneur : rien ne part', async () => {
  const dir = cabinet();
  const d = desk(dir);
  d.menu.gameOver(TABLE, [played(1_000_000, 1), played(2_000_000, 2)], undefined, { table: GAME.table, seconds: 600, entered: [], newTable: false, at: new Date(AT) }, [MAIN_PROFILE_ID, 'bea'], Promise.resolve(undefined));
  d.press('wheel');
  await d.players.idle();
  assert.equal(d.sent.length, 0);
  // Un record ne dit pas quel joueur l'a fait.
  d.over([MAIN_PROFILE_ID, 'bea'], [played(1_000_000, 1), played(2_000_000, 2), { at: AT, score: 3_000_000, how: 'record' }]);
  d.press('wheel');
  await d.players.idle();
  assert.deepEqual(d.sent.map((s) => s.score), [1_000_000, 2_000_000]);
});

test('clé illisible : le score attend, puis part ; hors ligne ou partage coupé : jamais relayé', () => {
  const dir = cabinet();
  const file = socialFile(profileDir(dir, 'bea'));
  const kept = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, '{');
  assert.equal(publishForProfile(dir, 'bea', pending(5_000), { now: NOW }).outcome, 'later');
  assert.equal(fs.readFileSync(file, 'utf8'), '{', 'jamais remplacé par une clé neuve');
  fs.writeFileSync(file, kept);
  const first = publishForProfile(dir, 'bea', pending(5_000), { now: NOW });
  assert.equal(first.outcome === 'sent' && first.relay, true);
  // Republié : le même score, une seule ligne.
  publishForProfile(dir, 'bea', pending(5_000), { now: NOW });
  assert.equal(ranked(dir, 'bea').length, 1);
  // Mis hors ligne : gardé chez lui pour son retour, la borne ne l'envoie pas.
  goOffline(dir, 'bea');
  const off = publishForProfile(dir, 'bea', pending(6_000), { now: NOW });
  assert.equal(off.outcome === 'sent' && !off.relay, true);
  saveSocial(profileDir(dir, 'bea'), { ...loadSocial(profileDir(dir, 'bea')), shareScores: false });
  assert.equal(publishForProfile(dir, 'bea', pending(7_000), { now: NOW }).outcome, 'never');
  assert.equal(publishForProfile(dir, 'personne', pending(7_000), { now: NOW }).outcome, 'never');
});

test('aucun profil ne disparaît du choix des joueurs sans sa raison', () => {
  setLanguage('fr');
  const dir = cabinet();
  const d = desk(dir);
  d.menu.action(TABLE, () => undefined, () => undefined)!.run();
  d.press('add');
  const check = (screen: string) => {
    const rows = () => d.screen().sections.flatMap((s) => s.rows);
    const aside = () => (d.screen().sections[0]!.rows as (Row & { aside?: string; current?: boolean })[]).find((r) => r.current)!.aside!;
    const seen = new Set<string>();
    for (let i = 0; i < 8; i++) {
      seen.add(aside());
      d.screen().keys!({ type: 'keyDown', code: 'ShiftRight', isAutoRepeat: false });
    }
    const shown = (name: string) => [...seen].some((s) => s.includes(name)) || (d.screen().sections[0]!.rows as (Row & { aside?: string })[]).some((r) => r.aside?.includes(name));
    for (const p of loadPlayerProfiles(dir).filter((q) => q.type !== 'invite')) {
      const why = rows().find((r) => r.detail === 'Table pas permise à ' + p.nom);
      const name = p.id === MAIN_PROFILE_ID ? undefined : p.nom;
      assert.ok(why || !name || shown(name), screen + ' : ' + p.id + ' absent sans raison');
      if (why) assert.equal(why.action === undefined && !why.pick, true, 'ne se choisit pas');
    }
    assert.ok(rows().some((r) => r.detail === 'Table pas permise à petit'), screen);
  };
  check('avant la partie');
  d.over(undefined);
  check('Qui a joué ?');
  // Permise : il se choisit, et la ligne s'en va.
  saveChildSettings(dir, 'petit', { ...DEFAULT_CHILD_SETTINGS, tables: ['t1'] });
  assert.equal(d.screen().sections.length, 1);
});
