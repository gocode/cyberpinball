import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { crc32 } from 'node:zlib';
import { readSpikeMemory, spikeLanguageValue, SPIKE_ORIGINAL_DIR, writeSpikeMemory } from '../unspike-memory';
import { DEFAULTS, HASH, lkram, memory } from './spike-memoire';

test('mémoire Stern : lue, écrite dans toutes les copies, sommes de contrôle à jour, original gardé une fois', () => {
  const upper = memory();
  const before = fs.readFileSync(lkram(upper, '00000001'));
  assert.deepEqual(readSpikeMemory(upper), {
    kind: 'read',
    game: 'jeu_invente',
    saved: false,
    settings: { language: { value: 0, stern: 0, min: 0, max: 4 }, freePlay: { value: 0, stern: 0, min: 0, max: 1 }, volume: { value: 14, stern: 14, min: 0, max: 64 } },
  });
  assert.deepEqual(writeSpikeMemory(upper, { language: 2, freePlay: 1, volume: 200 }), { ok: true, changed: ['language', 'freePlay', 'volume'] });
  for (const name of ['00000000', '00000001']) {
    const data = fs.readFileSync(lkram(upper, name));
    assert.equal(data.readUInt32LE(0x38), crc32(data.subarray(0x40)) >>> 0);
    assert.equal(fs.readFileSync(`${lkram(upper, name)}.crc32`).readUInt32LE(), crc32(data) >>> 0);
  }
  const after = readSpikeMemory(upper);
  assert.equal(after.kind === 'read' && after.settings.volume?.value, 64, 'borné au maximum du jeu');
  assert.equal(after.kind === 'read' && after.settings.language?.value, 2);
  assert.ok(writeSpikeMemory(upper, { volume: 30 }).ok);
  assert.ok(fs.readFileSync(path.join(upper, SPIKE_ORIGINAL_DIR, 'jeu_invente', 'LKRAM', '00000001')).equals(before), 'l’original reste celui d’avant la première écriture');
});

test('mémoire Stern : rien ne change, rien ne s’écrit ni ne se copie', () => {
  const upper = memory();
  assert.deepEqual(writeSpikeMemory(upper, { freePlay: 0 }), { ok: true, changed: [] });
  assert.ok(!fs.existsSync(path.join(upper, SPIKE_ORIGINAL_DIR)));
});

test('mémoire Stern : une seule copie douteuse et aucune n’est écrite', () => {
  for (const damage of [
    (file: string) => fs.writeFileSync(`${file}.crc32`, Buffer.alloc(4)),
    (file: string) => {
      const data = fs.readFileSync(file);
      data[0x60 + 20 + 12]! ^= 1;
      fs.writeFileSync(file, data);
    },
  ]) {
    const upper = memory();
    damage(lkram(upper, '00000001'));
    const intact = fs.readFileSync(lkram(upper, '00000000'));
    assert.equal(readSpikeMemory(upper).kind, 'unknown');
    assert.equal(writeSpikeMemory(upper, { freePlay: 1 }).ok, false);
    assert.ok(fs.readFileSync(lkram(upper, '00000000')).equals(intact));
    assert.ok(!fs.existsSync(path.join(upper, SPIKE_ORIGINAL_DIR)));
  }
});

test('mémoire Stern : absente, inconnue, réglée par le joueur', () => {
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-stern-'));
  assert.equal(readSpikeMemory(empty).kind, 'absent');
  assert.equal(writeSpikeMemory(empty, { freePlay: 1 }).ok, false);
  assert.equal(readSpikeMemory(memory(DEFAULTS.slice(0, 1))).kind, 'unknown', 'aucune empreinte connue');
  const saved = readSpikeMemory(memory(DEFAULTS.map((d) => (d.hash === HASH.saved ? { ...d, value: 1 } : d))));
  assert.equal(saved.kind === 'read' && saved.saved, true);
  const unmarked = readSpikeMemory(memory(DEFAULTS.slice(0, 4)));
  assert.equal(unmarked.kind === 'read' && unmarked.saved, undefined);
});

test('langue Stern : celle de Cyber Pinball, anglais quand le jeu ne l’a pas', () => {
  assert.equal(spikeLanguageValue('fr', 4), 2);
  assert.equal(spikeLanguageValue('it-IT', 4), 4);
  assert.equal(spikeLanguageValue('it', 3), 0);
  assert.equal(spikeLanguageValue('pt', 4), 0);
});
