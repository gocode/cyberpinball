// Scores des parties de Future Pinball (futurepinball-scores.ts) : la mémoire que les tables PinEvent V2 / FizX
// écrivent à la fermeture (fpRAM, flux nvRam d'un fichier composé OLE). Les fichiers ci-dessous sont fabriqués :
// valeurs et initiales inventées, jamais une vraie mémoire de joueur.
import assert from 'node:assert/strict';
import * as path from 'node:path';
import { test } from 'node:test';
import { fpRamFile, fpRamLastGame, fpRamPlayed, fpRamRecords, fpScoreGapText, parseNvRam, readFpRam, readOleStream } from '../futurepinball-scores';
import { cfb } from './fixtures';

const AT = '2026-12-19T17:00:42.000Z';

/** Un enregistrement nvRam : [longueur][clé de 4 octets, chacun 0xFF - caractère][valeur]. */
function record(key: string, value: number | string): Buffer {
  const k = Buffer.from([...key].map((c) => 0xff - c.charCodeAt(0)));
  let v: Buffer;
  if (typeof value === 'number') {
    v = Buffer.alloc(4);
    v.writeUInt32LE(value, 0);
  } else {
    v = Buffer.alloc(4 + value.length);
    v.writeUInt32LE(value.length, 0);
    v.write(value, 4, 'latin1');
  }
  const head = Buffer.alloc(4);
  head.writeUInt32LE(4 + v.length, 0);
  return Buffer.concat([head, k, v]);
}

function nvRam(values: Record<string, number | string>): Buffer {
  return Buffer.concat(Object.entries(values).map(([k, v]) => record(k, v)));
}

/** Une fpRAM : le flux nvRam dans un fichier composé (le lecteur cherche le flux par son nom). */
function fpRam(values: Record<string, number | string>): Buffer {
  return cfb({ nvRam: nvRam(values) });
}

test('le chemin de la mémoire d\'une table : dossier fpRAM du jeu, nom du .fpt', () => {
  assert.equal(fpRamFile(path.join('C:', 'jeu'), path.join('D:', 'tables', 'Ma Table (v1.2).fpt')), path.join('C:', 'jeu', 'fpRAM', 'Ma Table (v1.2).fpRAM'));
  assert.equal(fpRamFile('/jeu', '/t/Autre.FPT'), path.join('/jeu', 'fpRAM', 'Autre.fpRAM'));
});

test('les enregistrements du flux : clés complémentées, entiers et textes', () => {
  const values = parseNvRam(nvRam({ KSC1: 125080000, GS1N: 'AAA', FS01: 7 }));
  assert.equal(values.get('KSC1'), 125080000);
  assert.equal(values.get('GS1N'), 'AAA');
  assert.equal(values.get('FS01'), 7);
});

test('un enregistrement tronqué arrête la lecture sans perdre les précédents', () => {
  const whole = nvRam({ KSC1: 500, KSC2: 600 });
  const values = parseNvRam(whole.subarray(0, whole.length - 3));
  assert.equal(values.get('KSC1'), 500);
  assert.equal(values.has('KSC2'), false);
});

test('le fichier composé : flux nvRam retrouvé, autre nom ou autre fichier refusés', () => {
  const stream = nvRam({ KSC1: 1234 });
  assert.deepEqual(readOleStream(cfb({ nvRam: stream }), 'nvRam'), stream);
  assert.equal(readOleStream(cfb({ autre: stream }), 'nvRam'), undefined);
  assert.equal(readOleStream(Buffer.from('pas un fichier compose'.repeat(40)), 'nvRam'), undefined);
  assert.equal(readOleStream(Buffer.alloc(10), 'nvRam'), undefined);
  assert.equal(readFpRam(Buffer.alloc(2048)), undefined);
});

test('le score de la dernière partie : KSC1 à KSC4, zéro pour un joueur absent', () => {
  const last = fpRamLastGame(readFpRam(fpRam({ KSC1: 98500, KSC2: 0, KSC3: 70000, GS1S: 5 }))!);
  assert.deepEqual(last, [98500, 0, 70000, 0]);
  assert.equal(fpRamLastGame(readFpRam(fpRam({ GS1S: 5, APGM: 3 }))!), undefined);
});

test('le tableau d\'honneur : score et initiales, places vides écartées, initiales assainies', () => {
  const values = readFpRam(fpRam({ GS1S: 900, GS1N: 'ab!', GS2S: 500, GS2N: '', GS3S: 0, GS3N: 'ZZZ', GSaS: 100, GSaN: 'XYZ', GS4S: 0xffffffff }))!;
  assert.deepEqual(fpRamRecords(values), [
    { rank: 1, score: 900, initials: 'AB' },
    { rank: 2, score: 500 },
    { rank: 10, score: 100, initials: 'XYZ' },
  ]);
});

test('une partie neuve : le score de KSC1, comme le jeu l\'a laissé', () => {
  const before = fpRam({ KSC1: 98500, KSC2: 0 });
  const after = fpRam({ KSC1: 142204010, KSC2: 0 });
  assert.deepEqual(fpRamPlayed(before, after, AT), { scores: [{ at: AT, score: 142204010, how: 'rom' }] });
});

test('première partie de la table : pas de mémoire avant, un score après', () => {
  assert.deepEqual(fpRamPlayed(undefined, fpRam({ KSC1: 18110 }), AT), { scores: [{ at: AT, score: 18110, how: 'rom' }] });
});

test('plusieurs joueurs : un score par joueur présent, avec sa place', () => {
  const played = fpRamPlayed(fpRam({ KSC1: 10 }), fpRam({ KSC1: 1000, KSC2: 2000, KSC3: 0, KSC4: 3000 }), AT);
  assert.deepEqual(played.scores, [
    { at: AT, score: 1000, player: 1, of: 3, how: 'rom' },
    { at: AT, score: 2000, player: 2, of: 3, how: 'rom' },
    { at: AT, score: 3000, player: 4, of: 3, how: 'rom' },
  ]);
});

test('les initiales viennent du tableau d\'honneur quand le score y est entré pendant la partie', () => {
  const before = fpRam({ KSC1: 50, GS1S: 80000, GS1N: 'OLD' });
  const after = fpRam({ KSC1: 125080000, GS1S: 125080000, GS1N: 'JKL', GS2S: 80000, GS2N: 'OLD' });
  assert.deepEqual(fpRamPlayed(before, after, AT).scores, [{ at: AT, score: 125080000, initials: 'JKL', how: 'rom' }]);
});

test('un score hors tableau d\'honneur est gardé, sans initiales', () => {
  const before = fpRam({ KSC1: 50, GS1S: 900000, GS1N: 'TOP' });
  const after = fpRam({ KSC1: 12000, GS1S: 900000, GS1N: 'TOP' });
  assert.deepEqual(fpRamPlayed(before, after, AT).scores, [{ at: AT, score: 12000, how: 'rom' }]);
});

test('mémoire identique à celle d\'avant : aucune partie, et le journal le dit', () => {
  const same = fpRam({ KSC1: 4242, GS1S: 4242, GS1N: 'AAA' });
  const played = fpRamPlayed(same, fpRam({ KSC1: 4242, GS1S: 4242, GS1N: 'AAA' }), AT);
  assert.deepEqual(played, { scores: [], gap: 'unchanged' });
  assert.match(fpScoreGapText('unchanged', 'x.fpRAM'), /inchangée/);
});

test('table qui ne sauve rien : pas de fichier après la partie', () => {
  assert.deepEqual(fpRamPlayed(undefined, undefined, AT), { scores: [], gap: 'no-file' });
  assert.deepEqual(fpRamPlayed(fpRam({ KSC1: 5 }), undefined, AT), { scores: [], gap: 'no-file' });
  assert.match(fpScoreGapText('no-file', 'T.fpRAM'), /T\.fpRAM/);
});

test('fichier qui n\'est pas une mémoire de FP : illisible', () => {
  assert.deepEqual(fpRamPlayed(undefined, Buffer.from('n\'importe quoi'.repeat(100)), AT), { scores: [], gap: 'unreadable' });
});

test('table qui sauve sa mémoire sans les clés de score : schéma inconnu', () => {
  assert.deepEqual(fpRamPlayed(undefined, fpRam({ APGM: 3, LVOL: 50 }), AT), { scores: [], gap: 'unknown-schema' });
  assert.match(fpScoreGapText('unknown-schema', 'T.fpRAM'), /KSC1/);
});

test('scores à zéro ou valeurs de mémoire effacée : pas de score', () => {
  assert.deepEqual(fpRamPlayed(undefined, fpRam({ KSC1: 0, KSC2: 0 }), AT), { scores: [], gap: 'no-score' });
  assert.deepEqual(fpRamPlayed(undefined, fpRam({ KSC1: 0xffffffff }), AT), { scores: [], gap: 'no-score' });
  assert.match(fpScoreGapText('no-score', 'T.fpRAM'), /aucun score/);
});

test('chaque raison a sa phrase pour le journal', () => {
  for (const gap of ['no-file', 'unreadable', 'unknown-schema', 'no-score', 'unchanged'] as const) {
    assert.ok(fpScoreGapText(gap, 'T.fpRAM').length > 10, gap);
  }
});
