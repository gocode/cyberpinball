// Jouer à plusieurs sur la même borne (maquettes validées le 12/12/2026) : chaque score et son XP au
// bon profil, une correction sans double compte, un invité qui ne garde rien, un nombre de joueurs
// inconnu jamais pris pour 1, et une partie à un inchangée.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  assignScores,
  familyScores,
  GameTracker,
  GUEST_SEAT,
  grantToProfile,
  initialSeats,
  levelsDir,
  loadLevels,
  loadLocalGroup,
  loadScoreJournal,
  localOutcome,
  navigationKeys,
  onlyMine,
  profileDir,
  proposedSeats,
  revokeFromProfile,
  rotateSeats,
  saveLocalGroup,
  scoreJournalFile,
  seatChoices,
  sessionPlayers,
  soloInspectPlan,
  type GameFacts,
  type PlayedScore,
  type TrackedGame,
  type PlayerProfile,
} from '../index';
import { REPO_ROOT } from './i18n-scan';

/* eslint-disable @typescript-eslint/no-require-imports */
const { mergeTracked } = require(path.join(REPO_ROOT, 'app', 'dist', 'table-scores.js')) as { mergeTracked(tracked: readonly TrackedGame[], fromRom: readonly PlayedScore[], at: string): PlayedScore[] };

const { createLocalPlayersMenu } = require(path.join(REPO_ROOT, 'app', 'dist', 'local-players-menu.js')) as {
  createLocalPlayersMenu(host: object): { action(table: object, back: () => void, launch: () => void): { run(): void } | undefined };
};
type Built = { actions: { key?: string; run(): void }[]; keys?(input: object): boolean };

const AT = '2026-12-12T20:00:00.000Z';
const root = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cp-plusieurs-'));
const profiles: PlayerProfile[] = ['principal', 'bea', 'cyd'].map((id) => ({ id, nom: id, type: id === 'principal' ? 'maitre' : 'adulte', creeLe: AT }));
const played = (score: number, player: number, of = 2): PlayedScore => ({ at: AT, score, player, of, how: 'rom', profile: 'principal' });
const journal = (dir: string, id: string) => loadScoreJournal(scoreJournalFile(profileDir(dir, id))).journal.tables.t1 ?? [];
const levels = (dir: string, id: string) => loadLevels(levelsDir(profileDir(dir, id))).state;
const facts = (scores: number[]): GameFacts => ({ table: { title: 'Neon Test' }, seconds: 600, scores, entered: [], newTable: false, at: new Date(AT) });

test('les places : le profil en cours, la dernière fois, sans doublon, et l’ordre', () => {
  assert.deepEqual(initialSeats('principal', ['principal', 'bea', 'cyd'], []), ['principal']);
  assert.deepEqual(initialSeats('principal', ['principal', 'bea'], ['bea', 'principal', 'parti', GUEST_SEAT]), ['bea', 'principal', GUEST_SEAT]);
  assert.deepEqual(initialSeats('principal', ['principal', 'bea'], ['bea', 'bea']), ['principal', 'bea']);
  assert.deepEqual(seatChoices(['principal', 'bea'], 1, ['principal', 'bea', 'cyd']), ['bea', 'cyd', GUEST_SEAT]);
  assert.deepEqual(rotateSeats(['principal', 'bea', 'cyd']), ['bea', 'cyd', 'principal']);
  const dir = root();
  saveLocalGroup(dir, ['bea', 'principal']);
  assert.deepEqual(loadLocalGroup(dir), ['bea', 'principal']);
});

test('nombre de joueurs : inconnu reste inconnu, et « Qui a joué ? » quand il le faut', () => {
  assert.equal(sessionPlayers([]), undefined);
  assert.equal(sessionPlayers([{ at: AT, score: 5, how: 'record' }]), 1);
  assert.equal(sessionPlayers([played(5, 3, 3)]), 3);
  assert.equal(sessionPlayers([{ at: AT, score: 5, how: 'rom' }], 2), 2);
  assert.equal(localOutcome(undefined, undefined), 'solo');
  assert.equal(localOutcome(['principal', 'bea'], undefined), 'solo');
  assert.equal(localOutcome(undefined, 1), 'solo');
  assert.equal(localOutcome(undefined, 2), 'ask');
  assert.equal(localOutcome(['principal', 'bea'], 2), 'assign');
  assert.equal(localOutcome(['principal', 'bea'], 1), 'ask');
  assert.equal(localOutcome(['principal', 'bea'], 3), 'ask');
  assert.deepEqual(proposedSeats(3, ['bea', 'principal'], 'principal', ['principal', 'bea'], []), ['bea', 'principal', GUEST_SEAT]);
  assert.deepEqual(onlyMine(['bea', 'principal'], 'principal'), [GUEST_SEAT, 'principal']);
  assert.deepEqual(onlyMine(['bea', 'cyd'], 'principal'), ['principal', GUEST_SEAT]);
});

test('le relevé en direct donne le joueur 2 à sa place même si le joueur 1 n’a rien marqué', () => {
  const tracker = new GameTracker();
  tracker.feed({ at: 0, inGame: true, ball: 1, scores: [0, 0], players: 2 });
  tracker.feed({ at: 1000, inGame: true, ball: 2, scores: [0, 700], players: 2 });
  tracker.stop(2000);
  const [first, ...rest] = mergeTracked(tracker.games(), [], AT);
  assert.equal(rest.length, 0);
  assert.deepEqual([first!.player, first!.of, first!.score], [2, 2, 700]);
  // Une partie à un reste sans numéro de joueur.
  const solo = mergeTracked([{ startedAt: 0, scores: [900, 0, 0, 0], ball: 3, finished: true }], [], AT);
  assert.deepEqual([solo[0]!.player, solo[0]!.of], [undefined, undefined]);
  assert.equal(typeof soloInspectPlan, 'function');
});

test('chaque score va au bon profil, l’invité ne garde rien, la correction ne double rien', () => {
  const dir = root();
  const session = [played(2000, 2), played(1000, 1)];
  assignScores(dir, 't1', session, ['principal', 'bea'], 'principal', []);
  assert.deepEqual(journal(dir, 'principal').map((p) => [p.score, p.given]), [[1000, true]]);
  assert.deepEqual(journal(dir, 'bea').map((p) => [p.score, p.profile]), [[2000, 'bea']]);
  // Correction : le joueur 2 était cyd.
  assignScores(dir, 't1', session, ['principal', 'cyd'], 'principal', ['principal', 'bea']);
  assert.deepEqual(journal(dir, 'bea'), []);
  assert.deepEqual(journal(dir, 'cyd').map((p) => p.score), [2000]);
  assert.equal(journal(dir, 'principal').length, 1);
  // Joueur 1 invité : gardé sur la borne, à personne.
  assignScores(dir, 't1', session, [GUEST_SEAT, 'bea'], 'principal', ['principal', 'cyd']);
  assert.deepEqual(journal(dir, 'principal').map((p) => [p.score, p.given]), [[1000, false]]);
  assert.deepEqual(journal(dir, 'cyd'), []);
  assert.deepEqual(familyScores(dir, 't1', 'all', new Date(AT), profiles).map((l) => [l.profile.id, l.score]), [['bea', 2000]]);
});

test('l’XP va au profil du joueur sans changer de profil, et se reprend en entier', () => {
  const dir = root();
  const before = levels(dir, 'bea');
  const grant = grantToProfile(dir, 'bea', facts([2000]));
  assert.ok(grant && grant.xp > 0);
  assert.equal(levels(dir, 'bea').xp, grant.xp);
  assert.equal(levels(dir, 'bea').bests['neon test'], 2000);
  assert.equal(levels(dir, 'principal').xp, 0);
  revokeFromProfile(dir, 'bea', grant, new Date(AT));
  const after = levels(dir, 'bea');
  assert.deepEqual([after.xp, after.gains, after.bests, after.days['2026-12-12']?.games ?? 0], [before.xp, [], {}, 0]);
  // Redonnée après correction : comptée une seule fois.
  const again = grantToProfile(dir, 'bea', facts([2000]));
  assert.equal(levels(dir, 'bea').xp, again!.xp);
});

// 13/12/2026 : le choix des joueurs ne confirmait qu'avec Start sur une borne dont Valider est ailleurs.
test('choix des joueurs : Valider et Retour de l’interface referment la place, Start ne confirme plus', () => {
  const navigation = { previous: 'ShiftLeft', next: 'ShiftRight', confirm: 'ControlLeft', back: 'ControlRight' };
  const keys = navigationKeys({ buttons: {}, navigation });
  const dir = root();
  fs.writeFileSync(path.join(dir, 'profils.json'), JSON.stringify({ version: 1, profils: profiles }));
  for (const code of [navigation.confirm, navigation.back]) {
    let build: (() => Built) | undefined;
    const menu = createLocalPlayersMenu({
      players: {}, dataDir: dir, library: { openCustom: (b: () => Built) => (build = b), leave: () => undefined },
      current: () => 'principal', available: () => true, groups: () => [], keys: () => keys, perPlayer: () => true, play: () => undefined, openScores: () => undefined,
    });
    menu.action({ id: 't1', file: 'neon.vpx', title: 'Neon Test' }, () => undefined, () => undefined)!.run();
    build!().actions.find((a) => a.key === 'add')!.run();
    const press = (input: string) => build!().keys?.({ type: 'keyDown', code: input, isAutoRepeat: false }) ?? false;
    assert.equal(press('Digit1'), false, 'Start n’est pas Valider sur cette borne');
    assert.equal(press(code), true);
    assert.equal(build!().keys, undefined, 'la place est refermée');
  }
});

// La classe du défaut : des boutons du jeu seuls pour piloter un écran ignorent ceux de l'interface.
test('aucun écran n’est piloté par les seuls boutons du jeu', () => {
  const src = path.join(REPO_ROOT, 'app', 'src');
  const bad: string[] = [];
  for (const file of fs.readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'))) {
    const lines = fs.readFileSync(path.join(src, file), 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (/navigationKeys\(\{\s*buttons\s*\}\)/.test(line) && !/KEYS\./.test(lines[i + 1] ?? '')) bad.push(`${file}:${i + 1}`);
    });
  }
  assert.deepEqual(bad, [], 'ajouter les touches de l’interface (KEYS) : sinon Valider et Retour réglés sont ignorés');
});
