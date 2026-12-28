// Rapports du 15 au 28/12/2026, traités ensemble.
// Invariants : un plantage natif dit quel processus est tombé et où, sans le dossier du module ; un VPX qui
// écrit encore son journal n'est pas fermé à 90 s ; un refus de lancement levé par Windows est réessayé une
// fois puis rendu, jamais laissé passer ; une partie finie compte même si VPX s'arrête mal en se fermant.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { crashDumpSignature, readCrashDump, vpxLoadExpired, vpxLogSilenceMs, VPX_LOAD_MAX_MS, VPX_LOAD_SILENCE_MS } from '../index';
import { REPO_ROOT } from './i18n-scan';

// Les tests de app/ chargent app/dist.
const { startProgram } = require(path.join(REPO_ROOT, 'app', 'dist', 'program-start.js'));
const source = (name: string) => fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', name), 'utf8').replace(/\r\n/g, '\n');

/** Un petit minidump comme ceux de Crashpad : exception, un module, annotations. */
function dump(): Buffer {
  const b = Buffer.alloc(4096);
  let free = 1024;
  const text = (s: string, encoding: 'utf8' | 'utf16le') => {
    const at = free;
    const raw = Buffer.from(s, encoding);
    b.writeUInt32LE(raw.length, at);
    raw.copy(b, at + 4);
    free = (at + 4 + raw.length + 8) & ~3;
    return at;
  };
  b.write('MDMP', 0, 'latin1');
  b.writeUInt32LE(3, 8);
  b.writeUInt32LE(32, 12);
  [[6, 168, 100], [4, 112, 300], [0x43500001, 64, 500]].forEach(([type, size, at], i) => {
    b.writeUInt32LE(type!, 32 + i * 12);
    b.writeUInt32LE(size!, 36 + i * 12);
    b.writeUInt32LE(at!, 40 + i * 12);
  });
  b.writeUInt32LE(0xc0000005, 108);
  b.writeBigUInt64LE(0x7ff000001234n, 124);
  b.writeUInt32LE(1, 300);
  b.writeBigUInt64LE(0x7ff000000000n, 304);
  b.writeUInt32LE(0x10000, 312);
  b.writeUInt32LE(text('D:\\dossier du joueur\\jeu\\pilote.dll', 'utf16le'), 324);
  // Annotations simples : _version.
  b.writeUInt32LE(600, 540);
  b.writeUInt32LE(1, 600);
  b.writeUInt32LE(text('_version', 'utf8'), 604);
  b.writeUInt32LE(text('0.3.0', 'utf8'), 608);
  // Annotations d'un module : ptype.
  b.writeUInt32LE(700, 548);
  b.writeUInt32LE(1, 700);
  b.writeUInt32LE(740, 712);
  b.writeUInt32LE(800, 760);
  b.writeUInt32LE(1, 800);
  b.writeUInt32LE(text('ptype', 'utf8'), 804);
  b.writeUInt32LE(text('gpu-process', 'utf8'), 812);
  return b;
}

test('un rapport de Crashpad dit le processus, le code et le module, sans son dossier', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-minidump-'));
  try {
    const file = path.join(dir, 'a.dmp');
    fs.writeFileSync(file, dump());
    const read = readCrashDump(file);
    assert.deepEqual(read, { process: 'gpu-process', code: 0xc0000005, module: 'pilote.dll', offset: 0x1234, version: '0.3.0' });
    assert.equal(crashDumpSignature(read), 'gpu-process 0xC0000005 pilote.dll+0x1234');
    // Tronqué, étranger, absent : rien, jamais une exception.
    fs.writeFileSync(file, dump().subarray(0, 200));
    assert.doesNotThrow(() => readCrashDump(file));
    fs.writeFileSync(file, 'MDMP');
    assert.equal(readCrashDump(file), undefined);
    fs.writeFileSync(file, 'pas un minidump, juste du texte');
    assert.equal(readCrashDump(file), undefined);
    assert.equal(readCrashDump(path.join(dir, 'absent.dmp')), undefined);
    assert.equal(crashDumpSignature(undefined), '');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  assert.match(source('uncaught.ts'), /appCrash\(\{ code: 'native', detail: place,/);
});

test('un chargement long continue tant que VPX écrit son journal, dans une limite', () => {
  const at = (s: number) => new Date(2026, 11, 20, 18, 0, s).getTime();
  const tail = 'suite d’une ligne\n2026-12-20 18:00:40.000 INFO  Image downsized\nsans heure';
  assert.equal(vpxLogSilenceMs(tail, at(55), at(0)), 15_000);
  assert.equal(vpxLogSilenceMs(tail, at(55), at(50)), undefined, 'journal d’une partie précédente');
  assert.equal(vpxLogSilenceMs('', at(55), at(0)), undefined);
  assert.equal(vpxLoadExpired(90_000, 90_000, undefined), false);
  assert.equal(vpxLoadExpired(91_000, 90_000, undefined), true, 'rien écrit : le délai normal vaut');
  assert.equal(vpxLoadExpired(91_000, 90_000, VPX_LOAD_SILENCE_MS + 1), true);
  // Fish Tales, 20/12/2026 : 51 s sans une ligne pendant la réduction d'une texture, puis la suite.
  assert.equal(vpxLoadExpired(140_000, 90_000, 51_202), false);
  assert.equal(vpxLoadExpired(VPX_LOAD_MAX_MS + 1, 90_000, 0), true);
  assert.match(source('launcher.ts'), /vpxLoadExpired\(Date\.now\(\) - t0, timeoutMs, vpxLogSilenceMs\(/);
});

test('un refus de lancement levé par Windows : un second essai, puis l’erreur rendue', () => {
  const fail = (code: string) => Object.assign(new Error(`spawn ${code}`), { code });
  const run = (errors: Error[]) => {
    let calls = 0;
    const waits: number[] = [];
    const result = startProgram(() => {
      const error = errors[calls++];
      if (error) throw error;
      return 'enfant';
    }, () => undefined, (ms: number) => waits.push(ms));
    return { result, calls, waits: waits.length };
  };
  assert.deepEqual(run([]), { result: { child: 'enfant' }, calls: 1, waits: 0 });
  assert.deepEqual(run([fail('UNKNOWN')]), { result: { child: 'enfant' }, calls: 2, waits: 1 });
  const twice = run([fail('UNKNOWN'), fail('UNKNOWN')]);
  assert.equal(twice.result.error.message, 'spawn UNKNOWN');
  assert.equal(twice.calls, 2);
  // Droits d'administrateur : la réponse ne changera pas.
  assert.equal(run([fail('EACCES')]).calls, 1);
  assert.match(source('launcher.ts'), /startProgram\(\s*\(\) => spawn\(opts\.exe, args/);
});

test('une partie finie compte même quand VPX s’arrête mal en se fermant', () => {
  const launcher = source('launcher.ts');
  assert.match(launcher, /const gameEnded = !failure && playingSince !== undefined && vpxClosing\(/);
  // Un code qui n'est pas celui d'un plantage n'est pas un échec une fois la partie finie, et il est jugé avant.
  const ended = launcher.indexOf('!failure && gameEnded && exitCode !== 0');
  assert.ok(ended > 0 && ended < launcher.indexOf('!failure && exitCode !== 0 && exitCode !== null && !killTimer'));
  const front = source('frontend.ts');
  assert.match(front, /const gamePlayed = result\.ok \|\| result\.gameEnded === true;/);
  assert.match(front, /const entered = gamePlayed \? newGameRecords/);
  assert.match(front, /if \(gamePlayed\) \{[\s\S]{0,300}recordPlayerPlay\(/);
  // L'écran « VPX a planté en se fermant » reste montré.
  assert.match(front, /if \(!result\.ok\) \{\n\s*\/\/ Toute partie échouée laisse sa trace/);
});
