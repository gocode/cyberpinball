import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { emptyRankings, gameBalls, gameBoard, ladderReach, rankingBoard, rankingGames, signScore, verifyScore, vpsGameKey, type RankedScore, type RankingStore } from '../rankings';
import { createPlayerKey } from '../sharing';
import { presenceTableLabel } from '../social';

const BOARD_A = `${'a'.repeat(64)}:`;
const BOARD_B = `${'b'.repeat(64)}:`;
const AT = '2026-12-01T10:00:00.000Z';
const NOW = new Date('2026-12-13T12:00:00Z');

let n = 0;
function score(key: string, value: number, over: Partial<RankedScore> = {}): RankedScore {
  n++;
  return { key: key.padEnd(44, '='), name: key, board: BOARD_A, balls: 3, table: { title: 'Essai', year: 1990, vpsId: 'jeu1' }, score: value, at: AT, how: 'rom', sig: `s${n}`, ...over };
}
const store = (...scores: RankedScore[]): RankingStore => ({ ...emptyRankings(), scores });
const me = 'moi'.padEnd(44, '=');
const only = (s: RankingStore) => [...rankingGames(s).values()][0]!;

test('un classement par jeu réunit les versions et signale celle qui n’est pas la mienne', () => {
  const s = store(score('moi', 100), score('alex', 300, { board: BOARD_B }), score('sam', 200));
  const board = gameBoard(s, only(s), { balls: 3, period: 'all', scope: 'world', me, version: BOARD_A }, NOW);
  assert.deepEqual(board.lines.map((l) => [l.name, l.rank, !!l.otherVersion]), [['alex', 1, true], ['sam', 2, false], ['moi', 3, false]]);
  assert.equal(board.mine, 2);
  assert.equal(ladderReach(board), 0.5);
  const strict = gameBoard(s, only(s), { balls: 3, period: 'all', scope: 'world', me, version: BOARD_A, versionOnly: true }, NOW);
  assert.deepEqual(strict.lines.map((l) => l.name), ['sam', 'moi']);
});

test('le classement strict reste celui de la version exacte (XP, défis, dépassements, fin de partie)', () => {
  const s = store(score('moi', 100), score('alex', 300, { board: BOARD_B }), score('sam', 200, { balls: undefined }));
  const strict = rankingBoard(s, { board: BOARD_A, balls: 3, period: 'all', scope: 'world', me }, NOW);
  assert.deepEqual(strict.lines.map((l) => l.name), ['moi']);
  assert.equal(strict.players, 1);
});

test('billes inconnues : celles du plus grand nombre de joueurs du jeu', () => {
  const five = store(score('a', 1, { balls: 5 }), score('b', 2, { balls: 5 }), score('c', 3), score('d', 4, { balls: undefined }));
  assert.equal(gameBalls(only(five)), 5);
  assert.deepEqual(gameBoard(five, only(five), { balls: 5, period: 'all', scope: 'world' }, NOW).lines.map((l) => l.name), ['d', 'b', 'a']);
  const tie = store(score('a', 1, { balls: 5 }), score('b', 2));
  assert.equal(gameBalls(only(tie)), 3);
  const none = store(score('a', 1, { balls: undefined }));
  assert.equal(gameBalls(only(none)), undefined);
});

test('sans identifiant VPS : rejoint le jeu de même titre et année s’il n’y en a qu’un', () => {
  const bare = { title: 'Essai !', year: 1990 };
  assert.equal(rankingGames(store(score('a', 1), score('b', 2, { table: bare }))).size, 1);
  // Deux jeux se disputent le titre, ou année inconnue : à part.
  assert.equal(rankingGames(store(score('a', 1), score('c', 3, { table: { title: 'Essai', year: 1990, vpsId: 'jeu2' } }), score('b', 2, { table: bare }))).size, 3);
  assert.equal(rankingGames(store(score('a', 1), score('b', 2, { table: { title: 'Essai' } }))).size, 2);
});

test('sous le dernier score gardé d’une version pleine, la place n’est pas sûre', () => {
  const crowd = Array.from({ length: 100 }, (_, i) => score(`j${i}`, 1000 + i));
  const s = store(...crowd, score('moi', 500), score('haut', 5000, { board: BOARD_B }), score('bas', 900, { board: BOARD_B }));
  const board = gameBoard(s, only(s), { balls: 3, period: 'all', scope: 'world', me }, NOW);
  assert.equal(board.lines[0]!.unsure, undefined);
  assert.equal(board.lines.find((l) => l.name === 'bas')!.unsure, true);
  assert.equal(board.lines[board.mine!]!.unsure, true);
  assert.equal(ladderReach(board), Infinity);
});

test('bloquer un joueur ne rend pas sûre une place qui ne l’était pas', () => {
  const crowd = Array.from({ length: 100 }, (_, i) => score('k' + i, 1000 + i));
  const s = store(...crowd, score('moi', 500));
  const board = gameBoard(s, only(s), { balls: 3, period: 'all', scope: 'world', me, blocked: new Set([crowd[0]!.key]) }, NOW);
  assert.equal(board.lines.length, 100);
  assert.equal(board.lines[board.mine!]!.unsure, true);
});

test('Future Pinball et VPX d’un même jeu ont chacun leur classement, jamais mélangés (19/12/2026)', () => {
  const fp = { title: 'Essai', year: 1990, vpsId: 'jeu1', engine: 'futurepinball' as const };
  const s = store(score('moi', 100), score('sam', 200), score('fred', 900, { table: fp, board: BOARD_B }), score('zoe', 700, { table: fp, board: BOARD_B }));
  const games = rankingGames(s);
  assert.deepEqual([...games.keys()].sort(), [vpsGameKey('jeu1'), vpsGameKey('jeu1', 'futurepinball')].sort());
  assert.deepEqual(games.get(vpsGameKey('jeu1'))!.map((x) => x.name), ['moi', 'sam']);
  assert.deepEqual(games.get(vpsGameKey('jeu1', 'futurepinball'))!.map((x) => x.name), ['fred', 'zoe']);
  // Sans identifiant VPS, le titre et l'année séparent aussi les deux moteurs.
  const bare = store(score('a', 1, { table: { title: 'Essai !', year: 1990 } }), score('b', 2, { table: { title: 'Essai !', year: 1990, engine: 'futurepinball' } }));
  assert.equal(rankingGames(bare).size, 2);
});

test('le moteur Future Pinball d’un score reçu est gardé sans casser la signature, et nomme le jeu', () => {
  const key = createPlayerKey();
  const fields = { name: 'Ana', board: BOARD_A, table: { title: 'Essai', year: 1990, vpsId: 'jeu1', engine: 'futurepinball' as const }, score: 5, at: AT, how: 'rom' as const };
  const sent = signScore(key, fields);
  const got = verifyScore(JSON.parse(JSON.stringify(sent)), new Date(AT));
  assert.equal(got?.table.engine, 'futurepinball');
  // Une borne plus ancienne relaie le score sans le champ : la signature ne le couvre pas, le score reste valable.
  const old = { ...sent, table: { title: 'Essai', year: 1990, vpsId: 'jeu1' } };
  assert.equal(verifyScore(JSON.parse(JSON.stringify(old)), new Date(AT))?.table.engine, undefined);
  assert.equal(presenceTableLabel(fields.table).endsWith('Future Pinball'), true);
  assert.equal(presenceTableLabel({ title: 'Essai' }), 'Essai');
});
