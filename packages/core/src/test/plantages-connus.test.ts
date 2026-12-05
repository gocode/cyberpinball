// Plantages connus de VPX 10.8.1-5436 (rapports du 29 et du 30/11/2026, joueurs et bornes) : 0xC0000005 à
// plugin-dmdutil64.dll+0x48A0 (image DMD absente : F1, écran apparu en cours de partie) et à pinmame64.dll+0x1FE9E8
// (accélération du son DCS : Attack from Mars, Revenge from Mars, Tales of the Arabian Nights, Monster Bash). L'écran
// disait « VPX s'est arrêté pendant la partie » sans cause, et le crash.txt de VPX écrivait « <Unknown?> » à chaque
// cadre de sa pile.
// Invariants : le lieu de la faute, lu dans l'événement de Windows ou dans le crash.txt du VPX corrigé (série 15 et
// suivantes), donne la cause ; seule l'instruction en faute compte, pas une adresse plus bas dans la pile ; une
// série qui le corrige, en place, n'est pas accusée ; Windows est lu aussi à côté d'un crash.txt ; un VPX fermé
// pendant qu'il écrivait son vidage (crash.dmp sans crash.txt) a planté, il ne s'est pas seulement figé en quittant.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import { diagnoseVpxFailure, knownVpxCrash, KNOWN_VPX_CRASHES, vpxCrashFile, vpxCrashSites, vpxExitName, type WindowsFault } from '../index';

const ACCESS_VIOLATION = 0xc0000005;

// Le crash.txt du VPX corrigé (correctif 16-rapport-de-plantage-modules.patch), abrégé.
const REPORT = [
  'Exception: Access Violation (0xC0000005)',
  'Fault site: pinmame64.dll+0x1FE9E8',
  'Attempt to read from 0x00000001FFFFEC00',
  '',
  'Call stack',
  '==========',
  '#00 pinmame64.dll+0x1FE9E8',
  '#01 pinmame64.dll+0x1F3A10',
  '#02 libstdc++-6.dll+0x1234',
  '#03 VPinballX_BGFX64.exe+0x5A1B2C',
].join('\r\n');

const DMD_FAULT: WindowsFault = { app: 'VPinballX_BGFX64.exe', module: 'plugin-dmdutil64.dll', code: '0xc0000005', offset: '0x00000000000048a0', modulePath: 'C:\\CyberPinball\\emulators\\vpx\\10.8.1-5436\\plugins\\dmdutil\\plugin-dmdutil64.dll' };

test('règle : le crash.txt du VPX corrigé donne chaque adresse rapportée à son module, le lieu de la faute d’abord', () => {
  assert.deepEqual(vpxCrashSites(REPORT).slice(0, 4), [
    { module: 'pinmame64.dll', offset: 0x1fe9e8 },
    { module: 'pinmame64.dll', offset: 0x1fe9e8 },
    { module: 'pinmame64.dll', offset: 0x1f3a10 },
    { module: 'libstdc++-6.dll', offset: 0x1234 },
  ]);
  // Le crash.txt de la 5436 officielle ne nomme rien.
  assert.deepEqual(vpxCrashSites('Call stack\n#00 <Unknown?>\n#01 <Unknown?>\n'), []);
});

test('règle : le lieu de la faute (Windows ou crash.txt) reconnaît les deux plantages, une adresse de la pile ne suffit pas', () => {
  assert.equal(knownVpxCrash(DMD_FAULT)?.id, 'dmd-no-frame');
  assert.equal(knownVpxCrash(undefined, REPORT)?.id, 'dcs-speedup');
  // Chemin complet et casse : Windows peut les donner.
  assert.equal(knownVpxCrash({ ...DMD_FAULT, module: 'C:\\VPX\\plugins\\dmdutil\\Plugin-DMDUtil64.DLL' })?.id, 'dmd-no-frame');
  // Un autre décalage du même module, ou l'adresse connue seulement plus bas dans la pile : rien de connu.
  assert.equal(knownVpxCrash({ ...DMD_FAULT, offset: '0x00000000000048a4' }), undefined);
  assert.equal(knownVpxCrash(undefined, 'Fault site: ntdll.dll+0x1234\n#00 ntdll.dll+0x1234\n#01 pinmame64.dll+0x1FE9E8\n'), undefined);
  for (const k of KNOWN_VPX_CRASHES) assert.equal(k.fixedIn, 15, `${k.id} : corrigé par la série 15`);
});

test('écran : un plantage connu dit sa cause, la série qui le corrige, et que la table n’y est pour rien', () => {
  const tail = ['2026-11-30 21:04:10.100 INFO  [Main] Startup done'];
  const dcs = diagnoseVpxFailure(tail, ACCESS_VIOLATION, 'Attack from Mars.vbs', undefined, { crashReport: REPORT, vpxPatch: 14 })!;
  assert.equal(dcs.title, 'VPX a planté dans le son de PinMAME');
  assert.match(dcs.lines.join('\n'), /son DCS/);
  assert.match(dcs.lines.join('\n'), /à partir de la série 15/);
  assert.match(dcs.journal, /plantage connu à pinmame64\.dll\+0x1FE9E8 .*en place : série 14/);
  const dmd = diagnoseVpxFailure(tail, ACCESS_VIOLATION, 'Medieval Madness.vbs', undefined, { fault: DMD_FAULT })!;
  assert.equal(dmd.title, 'VPX a planté en lisant une image du DMD');
  assert.match(dmd.lines.join('\n'), /F1/);
  assert.match(dmd.journal, /plugin-dmdutil64\.dll\+0x48A0 .*en place : aucune série/);
  // La série 15 en place : ce lieu n'est qu'une coïncidence, le rapport cherchera la vraie cause.
  const fixed = diagnoseVpxFailure(tail, ACCESS_VIOLATION, 'Medieval Madness.vbs', undefined, { fault: DMD_FAULT, vpxPatch: 15 })!;
  assert.match(fixed.lines.join('\n'), /il était en place \(série 15\) : ce plantage a donc une autre cause/);
  // Un autre lieu garde l'écran habituel.
  const other = diagnoseVpxFailure(tail, ACCESS_VIOLATION, 'Medieval Madness.vbs', undefined, { fault: { ...DMD_FAULT, offset: '0x10' } })!;
  assert.equal(other.title, 'VPX s’est arrêté pendant la partie');
  assert.ok(vpxExitName(ACCESS_VIOLATION));
});

test('branchements : l’écran reçoit le crash.txt, Windows est lu aussi à côté de lui, et le rapport joint les deux', () => {
  const front = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(front, /\.\.\.\(result\.crashReport && \{ crashReport: result\.crashReport \}\),/);
  const launcher = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'launcher.ts'), 'utf8');
  assert.doesNotMatch(launcher, /!crashReport && vpxExitName/);
  const evidence = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'launch-evidence.ts'), 'utf8');
  assert.doesNotMatch(evidence, /else if \(last\?\.fault\)/);
});

test('un plantage se lit à ses traces, crash.dmp seul compris, et seulement depuis le lancement', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-crash-'));
  const table = path.join(dir, 'Attack from Mars.vpx');
  const since = Date.now() - 60_000;
  const put = (name: string, at: number) => {
    fs.writeFileSync(path.join(dir, name), 'x');
    fs.utimesSync(path.join(dir, name), at / 1000, at / 1000);
  };
  assert.equal(vpxCrashFile(table, since), undefined);
  // Les traces d’une partie précédente ne disent rien de celle-ci.
  put('crash.txt', since - 3_600_000);
  put('crash.dmp', since - 3_600_000);
  assert.equal(vpxCrashFile(table, since), undefined);
  // VPX fermé pendant son vidage : le crash.txt est resté celui d’avant.
  put('crash.dmp', since + 30_000);
  assert.deepEqual(vpxCrashFile(table, since), { file: path.join(dir, 'crash.dmp'), kind: 'dump' });
  put('crash.txt', since + 31_000);
  assert.deepEqual(vpxCrashFile(table, since), { file: path.join(dir, 'crash.txt'), kind: 'report' });
  fs.rmSync(dir, { recursive: true, force: true });
});

test('le lanceur juge le plantage sur ses traces avant le code de fermeture par Windows', () => {
  const launcher = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'launcher.ts'), 'utf8');
  const crash = launcher.indexOf('vpxCrashFile(opts.table, t0)');
  assert.ok(crash >= 0 && crash < launcher.indexOf('exitCode === VPX_HUNG_EXIT_CODE'));
  assert.match(launcher, /if \(!failure && crash\) \{\s*failure = 'crash';/);
});
