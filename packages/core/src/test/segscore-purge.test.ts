// Faux scores des afficheurs à segments (segscore-purge.ts) : le même nombre rangé à chaque joueur
// d'une partie est retiré une seule fois du journal, rien d'autre ; les classements refusent ensuite
// les scores prouvés faux qu'une borne pas à jour relaie encore.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  createPlayerKey,
  emptyLevels,
  emptyRankings,
  FAKE_PURGE_BACKUP,
  FAKE_PURGE_FILE,
  levelsDir,
  loadLevels,
  loadRankings,
  loadScoreJournal,
  mergeRankings,
  purgeSegmentFakes,
  saveLevels,
  saveScoreJournal,
  scoreJournalFile,
  signScore,
  type PlayedScore,
  type TableEntry,
} from '../index';

const NOW = new Date('2026-12-27T12:00:00Z');
const game = (at: string, scores: number[], how: PlayedScore['how'] = 'rom'): PlayedScore[] => scores.map((score, i) => ({ at, score, how, ...(scores.length > 1 ? { player: i + 1, of: scores.length } : {}) }));
const tables = ['Segments/Segments.vpx', 'Memoire/Memoire.vpx'].map((id) => ({ id }) as TableEntry);
const [SEG, MEM] = tables.map((t) => t.id) as [string, string];
const run = (dataDir: string) => purgeSegmentFakes({ dataDir, tables, isSegment: (t) => t.id === SEG, keyOf: (t) => `cle:${t.id}`, now: NOW, log: () => {} });
const purge = (dataDir: string) => run(dataDir).lines;

test('journal : seul le même nombre chez trois joueurs ou plus, sur une table aux afficheurs, est retiré', () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-purge-'));
  const guest = path.join(dataDir, 'profils', 'invite01');
  const fake = game('2026-12-20T20:00:00.000Z', [538180, 538180, 538180, 538180]);
  const kept = [
    ...game('2026-12-21T20:00:00.000Z', [538180]),
    ...game('2026-12-21T21:00:00.000Z', [1017610, 1017610]),
    ...game('2026-12-21T22:00:00.000Z', [4000, 4000, 90, 4000]),
    ...game('2026-12-21T23:00:00.000Z', [7000, 7000, 7000], 'live'),
  ];
  // Une partie attribuée : le joueur 2 a son score dans le journal d'un autre profil.
  saveScoreJournal(scoreJournalFile(dataDir), { v: 1, tables: { [SEG]: [...fake.filter((p) => p.player !== 2), ...kept], [MEM]: game('2026-12-20T20:00:00.000Z', [500, 500, 500, 500]) } });
  saveScoreJournal(scoreJournalFile(guest), { v: 1, tables: { [SEG]: [fake[1]!] } });
  const before = fs.readFileSync(scoreJournalFile(dataDir), 'utf8');

  assert.equal(purge(dataDir), 4);
  const main = loadScoreJournal(scoreJournalFile(dataDir), NOW).journal.tables;
  assert.equal(main[SEG]!.length, kept.length, 'le score seul, l’égalité à deux, les parties mêlées et en direct restent');
  assert.equal(main[MEM]!.length, 4, 'table à carte mémoire intacte');
  assert.equal(loadScoreJournal(scoreJournalFile(guest), NOW).journal.tables[SEG], undefined);
  assert.equal(fs.readFileSync(`${scoreJournalFile(dataDir)}${FAKE_PURGE_BACKUP}`, 'utf8'), before, 'copie d’avant');

  saveScoreJournal(scoreJournalFile(dataDir), { v: 1, tables: { [SEG]: fake } });
  assert.equal(purge(dataDir), 0, 'une seule fois');
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('journal : sans aucune table (disque absent), la purge attend le prochain démarrage', () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-purge-'));
  saveScoreJournal(scoreJournalFile(dataDir), { v: 1, tables: { [SEG]: game('2026-12-20T20:00:00.000Z', [9, 9, 9, 9]) } });
  assert.equal(purgeSegmentFakes({ dataDir, tables: [], isSegment: () => true, keyOf: (t) => t.id, now: NOW, log: () => {} }).lines, 0);
  assert.equal(purge(dataDir), 4);
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('record personnel : le faux nombre cède la place au meilleur vrai score, même sur une borne déjà purgée', () => {
  const fake = game('2026-12-22T21:45:39.353Z', [2_000_000, 2_000_000, 2_000_000, 2_000_000]);
  const real = game('2026-12-23T08:33:37.033Z', [1_017_610]);
  const bests = { [`cle:${SEG}`]: 2_000_000, [`cle:${MEM}`]: 2_000_000 };
  for (const already of [false, true]) {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-purge-'));
    const other = path.join(dataDir, 'profils', 'invite01');
    const file = scoreJournalFile(dataDir);
    if (already) {
      // Ce que la 0.3.1-essai.77 a laissé : journal propre, copie d'avant, marque de la première purge.
      saveScoreJournal(file, { v: 1, tables: { [SEG]: real } });
      saveScoreJournal(`${file}${FAKE_PURGE_BACKUP}`, { v: 1, tables: { [SEG]: [...real, ...fake] } });
      fs.writeFileSync(path.join(dataDir, FAKE_PURGE_FILE), JSON.stringify({ v: 1, removed: 4 }));
    } else saveScoreJournal(file, { v: 1, tables: { [SEG]: [...real, ...fake] } });
    saveScoreJournal(scoreJournalFile(other), { v: 1, tables: {} });
    saveLevels(levelsDir(dataDir), { ...emptyLevels(), xp: 10_051, bests });
    saveLevels(levelsDir(other), { ...emptyLevels(), bests: { [`cle:${SEG}`]: 2_000_000 } });

    assert.deepEqual(run(dataDir), { lines: already ? 0 : 4, bests: 2 });
    const level = loadLevels(levelsDir(dataDir)).state;
    assert.deepEqual(level.bests, { [`cle:${SEG}`]: 1_017_610, [`cle:${MEM}`]: 2_000_000 }, 'l’autre table garde le sien');
    assert.equal(level.xp, 10_051, 'l’XP ne bouge pas');
    assert.deepEqual(loadLevels(levelsDir(other)).state.bests, {}, 'sans vrai score, plus de record');

    saveLevels(levelsDir(dataDir), { ...level, bests });
    assert.deepEqual(run(dataDir), { lines: 0, bests: 0 }, 'une seule fois');
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('record personnel : un vrai record au-dessus du faux nombre ne bouge pas', () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-purge-'));
  saveScoreJournal(scoreJournalFile(dataDir), { v: 1, tables: { [SEG]: game('2026-12-22T21:45:39.353Z', [2_000_000, 2_000_000, 2_000_000]) } });
  saveLevels(levelsDir(dataDir), { ...emptyLevels(), bests: { [`cle:${SEG}`]: 2_345_670 } });
  assert.deepEqual(run(dataDir), { lines: 3, bests: 0 });
  assert.equal(loadLevels(levelsDir(dataDir)).state.bests[`cle:${SEG}`], 2_345_670);
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('classements : un faux score prouvé est refusé à l’arrivée et à la relecture, pas le même nombre un autre jour', () => {
  const key = createPlayerKey();
  const score = (at: string, value = 2_000_000, title = 'Canasta 86') => signScore(key, { name: 'Ana', board: `${'a'.repeat(64)}:`, table: { title }, score: value, at, how: 'rom' });
  const fake = score('2026-12-22T21:45:39.353Z');
  const real = [score('2026-12-25T21:45:39.000Z'), score('2026-12-22T21:45:39.000Z', 2_000_010), score('2026-12-22T21:45:39.000Z', 2_000_000, 'Autre table')];
  const store = emptyRankings();
  assert.equal(mergeRankings(store, [fake, real[0]!], undefined, NOW).includes(fake), false);
  assert.ok(!store.scores.some((s) => s.sig === fake.sig));
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cp-purge-')), 'classements.json');
  fs.writeFileSync(file, JSON.stringify({ v: 1, scores: [fake, ...real], hidden: [] }));
  assert.deepEqual(loadRankings(file, NOW).store.scores.map((s) => s.sig), real.map((s) => s.sig));
  fs.rmSync(path.dirname(file), { recursive: true, force: true });
});
