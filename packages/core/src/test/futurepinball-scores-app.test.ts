// Scores des parties de Future Pinball côté borne (app/src/futurepinball-scores.ts) : la mémoire de la table lue au
// Start et à la fermeture du jeu, les scores rendus au tableau des scores, une phrase du journal quand une table ne
// donne rien. Système simulé : ni jeu ni disque (la mémoire est un tampon fabriqué, valeurs inventées).
import assert from 'node:assert/strict';
import * as path from 'node:path';
import { test } from 'node:test';
import type { PlayedScore, TableEntry } from '../index';
import { cfb } from './fixtures';
import { REPO_ROOT } from './i18n-scan';

interface Snapshot {
  file: string;
  bytes?: Buffer;
}
interface Scores {
  snapshot(table: Pick<TableEntry, 'file'>, gameDir: string): Snapshot;
  finish(table: TableEntry, before: Snapshot): Promise<PlayedScore[]>;
}
const { createFuturePinballScores } = require(path.join(REPO_ROOT, 'app', 'dist', 'futurepinball-scores.js')) as {
  createFuturePinballScores(opts: Record<string, unknown>): Scores;
};

function record(key: string, value: number): Buffer {
  const head = Buffer.alloc(4);
  head.writeUInt32LE(8, 0);
  const v = Buffer.alloc(4);
  v.writeUInt32LE(value, 0);
  return Buffer.concat([head, Buffer.from([...key].map((c) => 0xff - c.charCodeAt(0))), v]);
}
const fpRam = (values: Record<string, number>) => cfb({ nvRam: Buffer.concat(Object.entries(values).map(([k, v]) => record(k, v))) });

const table = { id: 'motu', file: path.join('D:', 'tables', 'Ma Table (essai).fpt'), title: 'Ma Table' } as unknown as TableEntry;
const GAME = path.join('C:', 'jeu');
const MEMORY = path.join(GAME, 'fpRAM', 'Ma Table (essai).fpRAM');

function bench(files: Record<string, Buffer | undefined>) {
  const log: string[] = [];
  const kept: PlayedScore[][] = [];
  const marks: string[] = [];
  let reads = 0;
  const scores = createFuturePinballScores({
    tableScores: {
      keep: (_t: unknown, s: PlayedScore[]) => (kept.push(s), s),
      noteUnread: () => marks.push('unread'),
      clearUnread: () => marks.push('clear'),
    },
    log: (l: string) => log.push(l),
    now: () => new Date('2026-12-19T17:00:42.000Z'),
    read: (f: string) => (reads++, files[f]),
    settleMs: 0,
    sleep: async () => undefined,
  });
  return { scores, log, kept, marks, files, reads: () => reads };
}

test('le fichier de la mémoire de la table est lu au Start dans le dossier du jeu', () => {
  const b = bench({ [MEMORY]: fpRam({ KSC1: 10 }) });
  const snap = b.scores.snapshot(table, GAME);
  assert.equal(snap.file, MEMORY);
  assert.ok(snap.bytes);
  assert.equal(bench({}).scores.snapshot(table, GAME).bytes, undefined);
});

test('une partie : le score écrit par le jeu en se fermant est gardé', async () => {
  const b = bench({ [MEMORY]: fpRam({ KSC1: 500 }) });
  const snap = b.scores.snapshot(table, GAME);
  b.files[MEMORY] = fpRam({ KSC1: 125000 });
  const kept = await b.scores.finish(table, snap);
  assert.deepEqual(kept, [{ at: '2026-12-19T17:00:42.000Z', score: 125000, how: 'rom' }]);
  assert.deepEqual(b.kept, [kept]);
  assert.deepEqual(b.marks, ['clear']);
});

test('mémoire écrite un instant après la fermeture : relue avant de conclure', async () => {
  const b = bench({ [MEMORY]: fpRam({ KSC1: 500 }) });
  const snap = b.scores.snapshot(table, GAME);
  let reads = 0;
  const scores = createFuturePinballScores({
    tableScores: { keep: (_t: unknown, s: PlayedScore[]) => s, noteUnread: () => undefined, clearUnread: () => undefined },
    log: () => undefined,
    now: () => new Date('2026-12-19T17:00:42.000Z'),
    read: () => (++reads < 2 ? fpRam({ KSC1: 500 }) : fpRam({ KSC1: 777 })),
    sleep: async () => undefined,
  });
  assert.deepEqual((await scores.finish(table, snap)).map((p) => p.score), [777]);
});

test('mémoire inchangée : rien de gardé, le journal le dit', async () => {
  const b = bench({ [MEMORY]: fpRam({ KSC1: 500 }) });
  const snap = b.scores.snapshot(table, GAME);
  assert.deepEqual(await b.scores.finish(table, snap), []);
  assert.equal(b.kept.length, 0);
  assert.equal(b.log.length, 1);
  assert.match(b.log[0]!, /Tableau des scores \(motu\) : Future Pinball, mémoire inchangée/);
  assert.deepEqual(b.marks, []);
});

test('table qui ne sauve rien : le journal dit pourquoi, la fiche le saura', async () => {
  const b = bench({});
  const snap = b.scores.snapshot(table, GAME);
  assert.deepEqual(await b.scores.finish(table, snap), []);
  assert.match(b.log[0]!, /aucune mémoire/);
  assert.match(b.log[0]!, /Ma Table \(essai\)\.fpRAM/);
  assert.deepEqual(b.marks, ['unread']);
});

test('table dont la mémoire n\'a pas les clés de score : journal et fiche', async () => {
  const b = bench({ [MEMORY]: fpRam({ APGM: 3 }) });
  const snap = b.scores.snapshot(table, GAME);
  assert.deepEqual(await b.scores.finish(table, snap), []);
  assert.match(b.log[0]!, /KSC1/);
  assert.deepEqual(b.marks, ['unread']);
});

test('première partie d\'une table : pas de mémoire au Start, un score à la fermeture', async () => {
  const b = bench({});
  const snap = b.scores.snapshot(table, GAME);
  b.files[MEMORY] = fpRam({ KSC1: 18110 });
  assert.deepEqual((await b.scores.finish(table, snap)).map((p) => p.score), [18110]);
});
