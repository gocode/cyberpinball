// Mémoire jamais écrite prise pour un score (rapport du 03/12/2026) : sur une Stern SAM, les places
// des scores de la dernière partie ne contenaient que des octets FF, lus comme
// 18 446 744 073 709 551 615 points sans qu'aucune partie ait été jouée, puis publiés au classement
// et comptés comme record personnel. Invariant : de la mémoire effacée n'est un score nulle part.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import { fakeTableScoresOptions } from './doublures';
import {
  addPlayed,
  createPlayerKey,
  emptyRankings,
  emptyLevels,
  emptyScoreJournal,
  GameTracker,
  gameGains,
  isScore,
  loadRankings,
  parseLiveState,
  readRomLastGame,
  readRomRecords,
  romBlankScores,
  romPlayedScores,
  signScore,
  verifyScore,
  type PlayedScore,
  type RomMemory,
  type TableEntry,
} from '../index';

const PLAYERS = [0x02110a24, 0x02110a2c, 0x02110a34, 0x02110a3c];
const COUNT = 0x02110900;
const CHAMPION = [0x0210373c, 0x02103750];
const hex = (n: number) => `0x${n.toString(16).padStart(8, '0')}`;
const SAM: RomMemory = {
  map: {
    _metadata: { platform: 'stern-sam' },
    game_state: {
      player_count: { label: 'Players', start: hex(COUNT), encoding: 'int', length: 1 },
      scores: PLAYERS.map((start, i) => ({ label: `Player ${i + 1}`, start: hex(start), encoding: 'int', length: 8 })),
    },
    high_scores: CHAMPION.map((start, i) => ({ label: `Place ${i + 1}`, score: { start: hex(start), encoding: 'int', length: 8 } })),
  } as unknown as RomMemory['map'],
  platform: { endian: 'little', memory_layout: [{ type: 'nvram', address: '0x02100000', size: '0x20000' }] },
};

/** La mémoire : chaque place des joueurs et du tableau, un nombre ou effacée (tout à FF). */
function sam(players: (number | 'erased')[], count: number, board: (number | 'erased')[] = ['erased', 'erased']): Buffer {
  const nv = Buffer.alloc(0x20000, 0);
  const put = (at: number, v: number | 'erased') => (v === 'erased' ? nv.fill(0xff, at - 0x02100000, at - 0x02100000 + 8) : nv.writeBigUInt64LE(BigInt(v), at - 0x02100000));
  PLAYERS.forEach((at, i) => put(at, players[i] ?? 'erased'));
  CHAMPION.forEach((at, i) => put(at, board[i] ?? 'erased'));
  nv[COUNT - 0x02100000] = count;
  return nv;
}

const NOW = new Date(2026, 11, 3, 18, 30);
/** Ce que donnaient huit, six et quatre octets FF lus comme un entier. */
const ERASED = [2 ** 64, 2 ** 48 - 1, 2 ** 32 - 1];

test('un score : un entier positif plausible, jamais de la mémoire effacée', () => {
  for (const v of [1, 621_870, 2_841_350_120, 900_000_000_000]) assert.equal(isScore(v), true, String(v));
  for (const v of [...ERASED, 0, -5, 1.5, 1e15, Number.NaN, '5000', undefined]) assert.equal(isScore(v), false, String(v));
});

test('ROM : des places jamais écrites ne donnent aucun score, quel que soit le nombre de joueurs lu', () => {
  for (const count of [0, 1, 2, 3, 4, 0xff]) {
    const nv = sam([], count);
    const last = readRomLastGame(SAM, nv)!;
    assert.ok(last.every((s) => s === 0), `nombre de joueurs ${count}`);
    assert.deepEqual(romPlayedScores(undefined, last, [], NOW.toISOString()), []);
    assert.deepEqual(romPlayedScores([0], last, [], NOW.toISOString()), []);
    assert.equal(romBlankScores(SAM, nv), count >= 1 && count <= 4 ? count : 4);
  }
  // Un vrai score à côté d'une place effacée reste lu, seul.
  const mixed = sam([621_870, 'erased'], 2);
  assert.deepEqual(romPlayedScores(undefined, readRomLastGame(SAM, mixed), [], NOW.toISOString()), [{ at: NOW.toISOString(), score: 621_870, how: 'rom' }]);
  assert.equal(romBlankScores(SAM, sam([621_870], 1)), 0, 'les places au-delà du nombre de joueurs ne comptent pas');
  // Au tableau de la machine : la place effacée est laissée de côté ; tout effacé, rien à lire.
  assert.deepEqual(readRomRecords(SAM, sam([], 0, [75_000_000, 'erased'])), [{ rank: 1, score: 75_000_000 }]);
  assert.equal(readRomRecords(SAM, sam([], 0)), undefined);
});

test('de la partie au tableau : rien n’est rendu à publier, et le journal le dit', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'score-efface-'));
  const folder = path.join(dir, 'tables', 'Comet Chaser');
  fs.mkdirSync(path.join(folder, 'pinmame', 'nvram'), { recursive: true });
  const cache = path.join(dir, 'data', 'cache', 'cartes-memoire');
  fs.mkdirSync(cache, { recursive: true });
  fs.writeFileSync(path.join(cache, 'index.json'), JSON.stringify({ sam_essai: 'maps/stern/sam/sam_essai.map.json' }));
  fs.writeFileSync(path.join(cache, 'maps_stern_sam_sam_essai.map.json'), JSON.stringify(SAM.map));
  fs.writeFileSync(path.join(cache, 'platform_stern-sam.json'), JSON.stringify(SAM.platform));
  const nv = path.join(folder, 'pinmame', 'nvram', 'sam_essai.nv');
  const table: TableEntry = { id: 'Comet Chaser/Comet Chaser.vpx', emulator: 'vpx', file: path.join(folder, 'Comet Chaser.vpx'), folder, title: 'Comet Chaser', infoFile: path.join(folder, 'Comet Chaser.info'), info: {} };
  const { createTableScores } = require(path.join(REPO_ROOT, 'app', 'dist', 'table-scores.js')) as {
    createTableScores(opts: object): { snapshot(t: TableEntry): unknown; finish(t: TableEntry, s: unknown, game: object): Promise<PlayedScore[]> };
  };
  const lines: string[] = [];
  const scores = createTableScores(fakeTableScoresOptions({ dataDir: path.join(dir, 'data'), romsOf: () => ['sam_essai'], now: () => NOW, log: (l: string) => lines.push(l) }));
  try {
    // La ROM démarre sans rien y écrire : aucune partie.
    const snap = scores.snapshot(table);
    fs.writeFileSync(nv, sam([], 4));
    assert.deepEqual(await scores.finish(table, snap, {}), []);
    assert.ok(lines.some((l) => l.includes('jamais écrite')), lines.join('\n'));
    // D'une autre source (relevé en direct), la même valeur n'est pas rendue non plus.
    for (const score of ERASED) assert.deepEqual(await scores.finish(table, scores.snapshot(table), { live: { score } }), [], String(score));
    assert.ok(lines.some((l) => l.includes('écarté, pas un score')), lines.join('\n'));
    assert.equal(fs.existsSync(path.join(dir, 'data', 'scores.json')), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('les autres portes : journal, classement, relevés en direct et niveaux écartent la même valeur', () => {
  const key = createPlayerKey();
  const table = { title: 'Comet Chaser' };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'score-efface-'));
  try {
    for (const score of ERASED) {
      assert.equal(addPlayed(emptyScoreJournal(), 'a', [{ at: NOW.toISOString(), score, how: 'rom' }], NOW), false);
      const signed = signScore(key, { name: 'Essai', board: 'sam_essai', table, score, at: NOW.toISOString(), how: 'rom' });
      assert.equal(verifyScore(signed, NOW), undefined, 'reçu d’une autre borne');
      // Déjà gardé par une version d'avant : laissé de côté à la relecture.
      const file = path.join(dir, 'classements.json');
      fs.writeFileSync(file, JSON.stringify({ ...emptyRankings(), scores: [signed] }));
      assert.deepEqual(loadRankings(file, NOW).store.scores, []);
      assert.equal(parseLiveState(`jeu=1;vu=1;joueurs=1;joueur=1;bille=1;billes=3;score=${score}`)!.score, 0);
      const tracker = new GameTracker();
      tracker.feed({ at: 0, inGame: true, ball: 1, scores: [score, 5_000] });
      assert.deepEqual(tracker.stop(1000)!.scores, [0, 5_000]);
      const gains = gameGains(emptyLevels(), { table, seconds: 600, entered: [], newTable: false, at: NOW, scores: [score] });
      assert.deepEqual(gains.state.bests, {}, 'pas un record personnel');
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
