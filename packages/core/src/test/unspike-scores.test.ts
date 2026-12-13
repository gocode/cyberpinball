// Records d'une machine Stern SPIKE 2 (unspike-scores.ts), sur une mémoire fabriquée au format NFI2 :
// seuls les scores entrés pendant la partie comptent, jamais ceux de Stern ; au moindre doute, rien.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { crc32 } from 'node:zlib';
import { newGameRecords, parseSpikeRecords, readSpikeRecords, SPIKE_RECORDS_STORAGE, type TableRecords } from '../index';

type Row = [string, number];
const STERN: Row[] = [['AAA', 130_000_000], ['BBB', 110_000_000], ['CCC', 95_000_000], ['DDD', 85_000_000], ['EEE', 80_000_000], ['KKK', 15], ['MMM', 25_000_000]];

/** Un bloc NMEM : élément 0 vide, puis les lignes. */
function block(rows: Row[], size = 0x60): Buffer {
  const count = rows.length + 1;
  const out = Buffer.alloc(20 + count * size);
  out.write('NMEM', 0, 'latin1');
  out.writeUInt32LE(count * size + 12, 4);
  out.writeUInt32LE(size, 12);
  out.writeUInt32LE(count, 16);
  rows.forEach(([name, score], i) => {
    const element = out.subarray(20 + (i + 1) * size, 20 + (i + 2) * size);
    element.write(name, 0x20, 'latin1');
    element.writeBigUInt64LE(BigInt(score), 0x48);
    let sum = 0;
    for (let b = 0; b < 0x58; b++) sum += element[b]!;
    element.writeUInt16LE((0xffff - sum) & 0xffff, 0x58);
  });
  return out;
}

function memory(rows: Row[]): Buffer {
  // Un autre bloc devant : le tableau se reconnaît à sa structure, pas à sa place.
  const out = Buffer.concat([Buffer.alloc(0x40), block([['ZZZ', 1]], 8 * 16), Buffer.alloc(24), block(rows)]);
  out.write('NFI2', 0, 'latin1');
  out.writeUInt32LE(crc32(out.subarray(0x40)) >>> 0, 0x38);
  return out;
}

function write(upper: string, slot: string, data: Buffer, mtime: number): void {
  const file = path.join(upper, 'data', 'nv', 'jeu_inconnu-9.9.9', 'LKRAM', slot);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
  const sum = Buffer.alloc(4);
  sum.writeUInt32LE(crc32(data) >>> 0);
  fs.writeFileSync(`${file}.crc32`, sum);
  fs.utimesSync(file, mtime, mtime);
}

const table = (rows: Row[]): TableRecords => ({ file: '', storage: SPIKE_RECORDS_STORAGE, scores: parseSpikeRecords(memory(rows))! });
const entered = (before: Row[], after: Row[]) => newGameRecords(table(before), table(after)).map((s) => [s.initials, s.score, s.rank]);
/** Le tableau de Stern avec un score entré à sa place. */
const withScore = (rows: Row[], name: string, score: number): Row[] => [...[...rows.slice(0, 5), [name, score] as Row].sort((a, b) => b[1] - a[1]).slice(0, 5), ...rows.slice(5)];

test('records Stern : le Grand Champion et les 4 meilleurs, pas les champions de mode', () => {
  const read = parseSpikeRecords(memory(STERN))!;
  assert.deepEqual(read.map((s) => [s.rank, s.initials, s.score]), STERN.slice(0, 5).map(([n, s], i) => [i + 1, n, s]));
});

test('records Stern : seul le score entré pendant la partie compte, jamais ceux d’usine', () => {
  assert.deepEqual(entered(STERN, STERN), []);
  const played = withScore(STERN, 'JOE', 100_000_000);
  assert.deepEqual(entered(STERN, played), [['JOE', 100_000_000, 3]]);
  assert.deepEqual(entered(played, withScore(played, 'ANN', 200_000_000)), [['ANN', 200_000_000, 1]]);
  // Une nouveauté chez les champions de mode n'est pas un score de partie.
  assert.deepEqual(entered(STERN, [...STERN.slice(0, 5), ['JOE', 40], ['JOE', 60_000_000]]), []);
});

test('records Stern : une remise à zéro ne donne aucun score au joueur', () => {
  // Le dernier rang d'usine, sorti par le joueur, revient : il n'a battu personne.
  assert.deepEqual(entered(withScore(STERN, 'JOE', 100_000_000), STERN), []);
  assert.deepEqual(entered(withScore(STERN, 'JOE', 81_000_000), STERN), []);
  const other: Row[] = STERN.map(([n, s]) => [n, s * 2]);
  assert.deepEqual(entered(STERN, other), []);
  assert.deepEqual(newGameRecords(undefined, table(STERN)), [], 'pas de lecture avant la partie');
});

test('records Stern : tableau pas écrit, abîmé ou d’une autre forme, aucun score', () => {
  assert.equal(parseSpikeRecords(memory(STERN.map(() => ['', 0] as Row))), undefined);
  assert.equal(parseSpikeRecords(memory(STERN.slice(0, 4))), undefined);
  assert.equal(parseSpikeRecords(memory([STERN[4]!, ...STERN.slice(0, 4), ...STERN.slice(5)])), undefined, 'rangs pas dans l’ordre');
  const broken = memory(STERN);
  const at = broken.indexOf('BBB') + 0x28;
  broken[at] = broken[at]! ^ 1;
  assert.equal(parseSpikeRecords(broken), undefined, 'somme de la copie');
  broken.writeUInt32LE(crc32(broken.subarray(0x40)) >>> 0, 0x38);
  assert.equal(parseSpikeRecords(broken), undefined, 'contrôle de l’élément');
  assert.equal(parseSpikeRecords(Buffer.from('autre chose')), undefined);
});

test('records Stern : la copie valide la plus récente', () => {
  const upper = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-records-'));
  try {
    assert.equal(readSpikeRecords(upper).kind, 'absent');
    const played = withScore(STERN, 'JOE', 100_000_000);
    write(upper, '00000000', memory(STERN), 1_000_000);
    write(upper, '00000001', memory(played), 2_000_000);
    const read = readSpikeRecords(upper);
    assert.ok(read.kind === 'read' && read.records[2]!.initials === 'JOE');
    // La plus récente abîmée : l'autre fait foi.
    fs.appendFileSync(path.join(upper, 'data', 'nv', 'jeu_inconnu-9.9.9', 'LKRAM', '00000001'), 'x');
    const older = readSpikeRecords(upper);
    assert.ok(older.kind === 'read' && older.records[2]!.initials === 'CCC');
    // La plus récente valide sans tableau écrit : aucun score, pas celui d'une copie plus ancienne.
    write(upper, '00000001', memory(STERN.map(() => ['', 0] as Row)), 3_000_000);
    assert.equal(readSpikeRecords(upper).kind, 'unknown');
    // Une copie au tableau vierge, même écrite la dernière, est passée : la machine en tient une.
    const blank = memory(STERN);
    blank.fill(0, blank.length - (STERN.length + 1) * 0x60);
    blank.writeUInt32LE(crc32(blank.subarray(0x40)) >>> 0, 0x38);
    write(upper, '00000001', memory(played), 4_000_000);
    write(upper, '00000000', blank, 5_000_000);
    const written = readSpikeRecords(upper);
    assert.ok(written.kind === 'read' && written.records[2]!.initials === 'JOE');
  } finally {
    fs.rmSync(upper, { recursive: true, force: true });
  }
});
