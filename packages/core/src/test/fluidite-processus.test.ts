// Fluidité de l'appli (13/12/2026) : le journal d'une borne de 1 400 tables montrait 187 arrêts du processus
// principal en écran des tables (jusqu'à 5 s, 175 s en tout), et le relevé de leurs causes en nommait trois :
// le classement de chaque table, qui reparcourait les 3 500 scores pour deux cartes qui ne changent pas
// (20 s pour une passe sur les 1 400 tables), la relecture à chaque carte du fichier des profils, et
// l'ouverture des médias pour en lire les dimensions. Chaque test fixe l'invariant : une durée plafond très
// large (l'ancien code la dépasse de dix fois ou plus) ou l'absence d'un travail répété.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { mock, test } from 'node:test';
import {
  emptyRankings,
  loadPlayerProfiles,
  loadProfilesChoice,
  rankedId,
  rankingAvatars,
  rankingBoard,
  rankingLevels,
  readFileCached,
  readMediaDimensions,
  saveProfilesChoice,
  type RankedScore,
  type RankingStore,
} from '../index';

// Le module réel (l'espace de noms de « import * » n'a pas de méthodes propres à espionner).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const realFs = require('node:fs') as typeof fs;

const NOW = new Date(2026, 11, 13, 12, 0);
const hex = (n: number, fill: string) => `${n.toString(16).padStart(8, '0')}${fill.repeat(56)}`;

/** Une borne chargée : des joueurs, des tables, des scores (non signés : le classement ne les vérifie pas). */
function bigStore(boards: number, players: number, scores: number): RankingStore {
  const list: RankedScore[] = [];
  for (let i = 0; i < scores; i++) {
    const board = `${hex(i % boards, 'a')}:`;
    list.push({
      key: hex(i % players, 'b'),
      name: `Joueur ${i % players}`,
      country: i % 3 ? 'FR' : 'US',
      board,
      balls: 3,
      table: { title: `Table ${i % boards}` },
      score: 1_000_000 + ((i * 7919) % 5000) * 1000,
      at: new Date(2026, 10, 1 + (i % 40), 20, i % 60).toISOString(),
      how: 'rom',
      ...(i % 5 ? { avatar: hex(i % players, 'c') } : {}),
      xp: (i % players) * 100,
      sig: 'x',
    });
  }
  return { ...emptyRankings(), scores: list };
}

/** Le classement tel qu'il se calculait avant : référence lente, pour prouver que le résultat n'a pas changé. */
function slowBoard(store: RankingStore, board: string, me: string | undefined, limit: number) {
  const list = store.scores.filter((s) => s.board === board && s.balls === 3);
  const best = new Map<string, RankedScore>();
  for (const s of list) {
    const known = best.get(s.key);
    if (!known || s.score > known.score || (s.score === known.score && Date.parse(s.at) < Date.parse(known.at))) best.set(s.key, s);
  }
  const sorted = [...best.values()].sort((a, b) => b.score - a.score || Date.parse(a.at) - Date.parse(b.at));
  return sorted.slice(0, limit).map((s) => ({ key: s.key, rank: 1 + sorted.filter((o) => o.score > s.score).length, score: s.score, mine: s.key === me }));
}

test('classement : 1 400 tables sur 3 500 scores se calculent en moins de 2 s (20 s avant, 13/12/2026)', () => {
  const store = bigStore(1400, 300, 3500);
  const boards = [...new Set(store.scores.map((s) => s.board))];
  assert.equal(boards.length, 1400);
  const started = performance.now();
  let lines = 0;
  for (const board of boards) lines += rankingBoard(store, { board, balls: 3, period: 'all', scope: 'world' }, NOW).lines.length;
  const ms = performance.now() - started;
  assert.ok(lines > 1000, `des lignes calculées : ${lines}`);
  assert.ok(ms < 2000, `${Math.round(ms)} ms pour une passe sur toutes les tables`);
});

test('classement : mêmes places et mêmes lignes que le calcul de référence (égalités, ma ligne hors du haut)', () => {
  const store = bigStore(40, 60, 900);
  const me = store.scores[7]!.key;
  for (const board of [...new Set(store.scores.map((s) => s.board))]) {
    const got = rankingBoard(store, { board, balls: 3, period: 'all', scope: 'world', limit: 5 }, NOW);
    const want = slowBoard(store, board, undefined, 5);
    assert.deepEqual(
      got.lines.map((l) => ({ key: l.key, rank: l.rank, score: l.score, mine: !!l.mine })),
      want,
      board,
    );
    // Avec ma place : sa ligne en fin de tableau garde sa vraie place.
    const mine = rankingBoard(store, { board, balls: 3, period: 'all', scope: 'world', limit: 2, me }, NOW);
    const all = slowBoard(store, board, me, 1000);
    const index = all.findIndex((x) => x.key === me);
    if (index >= 0) assert.equal(mine.me?.rank, all[index]!.rank, `ma place sur ${board}`);
  }
});

test('classement : un score masqué sort du tableau, sans rien relire', () => {
  const store = bigStore(10, 30, 200);
  const board = store.scores[0]!.board;
  const before = rankingBoard(store, { board, balls: 3, period: 'all', scope: 'world' }, NOW);
  const top = before.lines[0]!;
  store.hidden.push(`k:${top.key}`);
  const after = rankingBoard(store, { board, balls: 3, period: 'all', scope: 'world' }, NOW);
  assert.ok(!after.lines.some((l) => l.key === top.key));
  assert.equal(after.players, before.players - 1);
});

test('avatars et niveaux : gardés tant que les scores sont les mêmes, recalculés dès qu’ils changent', () => {
  const store = bigStore(20, 30, 300);
  const avatars = rankingAvatars(store);
  const levels = rankingLevels(store);
  assert.equal(rankingAvatars(store), avatars, 'même carte tant que rien ne change');
  assert.equal(rankingLevels(store), levels);
  const key = hex(900, 'b');
  const fresh: RankedScore = { ...store.scores[0]!, key, at: new Date(2026, 11, 1).toISOString(), avatar: hex(900, 'c'), xp: 4242 };
  store.scores.push(fresh);
  assert.equal(rankingAvatars(store).get(key), hex(900, 'c'), 'un score ajouté est pris en compte');
  assert.equal(rankingLevels(store).get(key)?.xp, 4242);
  store.scores = store.scores.slice(0, 10);
  assert.equal(rankingAvatars(store).has(key), false, 'un tableau remplacé repart de zéro');
});

test('fichier lu souvent : relu seulement quand il change (stat, pas d’ouverture)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fluidite-'));
  try {
    const file = path.join(dir, 'etat.json');
    fs.writeFileSync(file, '{"a":1}');
    const read = mock.method(realFs, 'readFileSync');
    for (let i = 0; i < 200; i++) assert.deepEqual(readFileCached(file, (text) => JSON.parse(text)), { a: 1 });
    assert.equal(read.mock.callCount(), 1, 'une lecture pour deux cents demandes');
    fs.writeFileSync(file, '{"a":22}');
    assert.deepEqual(readFileCached(file, (text) => JSON.parse(text)), { a: 22 }, 'un fichier réécrit est relu');
    fs.rmSync(file);
    assert.equal(readFileCached(file, (text) => JSON.parse(text)), undefined, 'un fichier retiré n’existe plus');
    read.mock.restore();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('profils : la roue relit leur fichier une fois, pas à chaque carte ; un changement est vu aussitôt', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fluidite-'));
  try {
    saveProfilesChoice(dir, { creationLibre: true, redemander: true });
    const read = mock.method(realFs, 'readFileSync');
    for (let i = 0; i < 300; i++) {
      assert.equal(loadProfilesChoice(dir).creationLibre, true);
      assert.ok(loadPlayerProfiles(dir).length >= 1);
    }
    assert.ok(read.mock.callCount() <= 1, `${read.mock.callCount()} lectures pour 600 demandes`);
    saveProfilesChoice(dir, { creationLibre: false });
    assert.equal(loadProfilesChoice(dir).creationLibre, false, 'le réglage enregistré se lit aussitôt');
    assert.equal(loadProfilesChoice(dir).redemander, true);
    read.mock.restore();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/** Un PNG minimal : signature, bloc IHDR, fin. */
function png(width: number, height: number): Buffer {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'latin1');
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  b.write('IEND', 29, 'latin1');
  return b;
}

test('dimensions d’un média : lues une fois par fichier (l’ouverture passe par l’antivirus), relues s’il change', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fluidite-'));
  try {
    const file = path.join(dir, 'logo.png');
    fs.writeFileSync(file, png(640, 480));
    const open = mock.method(realFs, 'openSync');
    for (let i = 0; i < 100; i++) assert.deepEqual(readMediaDimensions(file), { width: 640, height: 480, animated: false });
    assert.equal(open.mock.callCount(), 1, 'une ouverture pour cent demandes');
    const bigger = Buffer.concat([png(800, 600), Buffer.alloc(10)]);
    fs.writeFileSync(file, bigger);
    assert.equal(readMediaDimensions(file)?.width, 800, 'un média remplacé est relu');
    assert.equal(readMediaDimensions(path.join(dir, 'absent.png')), undefined);
    open.mock.restore();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('l’identité d’un score reste celle de rankedId (les cartes dérivées ne la changent pas)', () => {
  const store = bigStore(5, 5, 20);
  assert.equal(rankedId(store.scores[0]!), `${store.scores[0]!.key.slice(0, 16)}:${store.scores[0]!.board.slice(0, 16)}:${store.scores[0]!.at}:${store.scores[0]!.score}`);
});
