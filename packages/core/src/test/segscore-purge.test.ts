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
  emptyRankings,
  FAKE_PURGE_BACKUP,
  loadRankings,
  loadScoreJournal,
  mergeRankings,
  purgeSegmentFakes,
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
const purge = (dataDir: string) => purgeSegmentFakes({ dataDir, tables, isSegment: (t) => t.id === SEG, now: NOW, log: () => {} });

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
  assert.equal(purgeSegmentFakes({ dataDir, tables: [], isSegment: () => true, now: NOW, log: () => {} }), 0);
  assert.equal(purge(dataDir), 4);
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
