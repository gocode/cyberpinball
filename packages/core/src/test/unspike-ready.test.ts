import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';

import { readSpikeMemory } from '../unspike-memory';
import { DEFAULTS, HASH, memory } from './spike-memoire';

const APP = path.join(__dirname, '..', '..', '..', '..', 'app', 'dist');
const R = require(path.join(APP, 'unspike-ready.js'));

const RUN = '21:36:00.000 Run: unspike.exe --card x\n';
const TABLE = '21:36:31.500 switch table: 95 ids\n';

function bench(upper?: string, gateLog?: string) {
  const logFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cp-ready-')), 'vpx.log');
  const seen = { shown: 0, closed: 0, lines: [] as string[], timeouts: [] as number[] };
  let clock = Date.now();
  const since = clock;
  const watch = R.startSpikeReady({
    logFile,
    since,
    upper,
    gateLog,
    everyMs: 3_600_000,
    now: () => clock,
    cover: { show: () => void seen.shown++, close: () => void seen.closed++ },
    log: (line: string) => seen.lines.push(line),
    onTimeout: (seconds: number) => void seen.timeouts.push(seconds),
  });
  const write = (text: string, at = clock) => {
    fs.writeFileSync(logFile, text);
    fs.utimesSync(logFile, new Date(at), new Date(at));
  };
  const at = (ms: number) => {
    clock = since + ms;
    watch.poll();
  };
  return { seen, write, at, watch, since };
}

test('la liste des contacts ne compte que pour le dernier « Run: »', () => {
  assert.equal(R.spikeSwitchesKnown(RUN + TABLE), true);
  assert.equal(R.spikeSwitchesKnown(RUN), false);
  assert.equal(R.spikeSwitchesKnown(RUN + TABLE + RUN), false);
  assert.equal(R.spikeSwitchesKnown(`${RUN}21:36:31.500 switch table: 0 ids\r\n`), false);
});

test('voile gardé jusqu’à la liste des contacts de cette partie ; durée et état de la machine au journal', () => {
  const upper = memory(DEFAULTS.map((s) => (s.hash === HASH.saved || s.hash === HASH.freePlay ? { ...s, value: 1 } : s)));
  assert.equal(readSpikeMemory(upper).kind, 'read');
  const b = bench(upper);
  b.write(RUN + TABLE, b.since - 600_000); // journal de la partie d'avant
  b.at(5_000);
  b.write(RUN, b.since + 6_000);
  b.at(20_000);
  assert.equal(b.seen.closed, 0);
  b.write(RUN + TABLE, b.since + 31_000);
  b.at(31_000);
  b.at(32_000);
  b.watch.end();
  assert.equal(b.seen.closed, 1);
  assert.equal(b.seen.shown, 1);
  assert.equal(b.seen.lines.length, 2);
  assert.match(b.seen.lines[0]!, /boutons lus 31 s .*enregistrée : oui ; Free Play : oui/);
  assert.match(b.seen.lines[1]!, /étapes du démarrage : VPX > Run .* ; Run > jeu rattaché \? ; rattaché > contacts lus \? ; contacts > boutons rendus /);
});

test('rien ne vient : l’écran de chargement s’en va au plafond (60 s), le joueur est prévenu et la cause est au journal', () => {
  assert.equal(R.SPIKE_READY_CAP_MS, 60_000, 'plafond justifié : 31 à 40 s relevés en 10.8.1');
  const b = bench(memory());
  b.at(R.SPIKE_READY_CAP_MS - 1);
  assert.equal(b.seen.closed, 0);
  b.at(R.SPIKE_READY_CAP_MS);
  assert.equal(b.seen.closed, 1);
  assert.equal(b.seen.shown, 1);
  assert.match(b.seen.lines[0]!, /avertissement.*machine Stern jamais démarrée.*enregistrée : non ; Free Play : non/);
  assert.deepEqual(b.seen.timeouts, [60]);
});

test('boutons rendus à temps ou partie quittée : jamais d’avertissement au joueur', () => {
  const b = bench();
  b.at(10_000);
  b.watch.end();
  assert.deepEqual(b.seen.timeouts, []);
});

test('partie quittée avant les boutons : écran de chargement rendu, état inconnu dit', () => {
  const b = bench();
  b.at(10_000);
  b.watch.end();
  assert.equal(b.seen.closed, 1);
  assert.match(b.seen.lines[0]!, /quittée 10 s .*enregistrée : inconnu/);
});

test('table avec la retenue : l’écran attend son ouverture, pas la liste des contacts ni la partie d’avant', () => {
  const gateLog = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cp-gatelog-')), 'unspike-vpx.log');
  fs.writeFileSync(gateLog, 'hier boot coil gate open at 33000 ms\r\n');
  const b = bench(undefined, gateLog);
  b.write(RUN + TABLE, b.since + 31_000);
  b.at(R.SPIKE_READY_CAP_MS);
  assert.equal(b.seen.closed, 0);
  fs.appendFileSync(gateLog, 'maintenant boot coil gate open at 92000 ms\r\n');
  b.at(95_000);
  assert.equal(b.seen.closed, 1);
  const late = bench(undefined, gateLog);
  late.at(R.SPIKE_GATE_CAP_MS);
  assert.equal(late.seen.closed, 1);
});
