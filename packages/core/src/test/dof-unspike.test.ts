// Table jouée par UnSpike (13/12/2026) : la chaîne DOF marchait, « 55 événement(s) relayé(s) » au journal, mais les
// bandes restaient noires : la config suivait les modes et les lampes des règles d'origine, que le programme Stern
// remplace. Les bandes suivent donc le moteur de Cyber Pinball (bobines Stern, contacts, boutons), libdof garde les
// autres toys, et la richesse d'une config se juge sur les événements que la table peut encore envoyer.

import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { classifyDofScript } from '../dof-evenements-script';
import { dofEmittableEvents, dofScriptEvents } from '../dof-evenements';
import { dofRomEvents, parseDofIni, type DofEquivalentOutputs } from '../dof-repli';
import { scriptCode } from '../vbscript';
import type { CabinetLeds, LedStripSpec } from '../index';

interface Effects {
  followed(): ReadonlySet<number> | undefined;
  without?: string;
}
type Mode = { kind: string; rom?: string } | undefined;
interface TapModule {
  saveEventSettings(dir: string, s: Record<string, unknown>): void;
  tapMode(deps: unknown, table: Record<string, unknown>): Mode;
  tapPlanned(deps: unknown, hasRom: boolean, b2sName?: string, noDofCalls?: boolean, unspike?: boolean): boolean;
  startTap(deps: unknown, exe: string, mode: Mode, table?: string, about?: unknown): { stop(): void; ownsLeds(): boolean } | undefined;
}
const APP = path.resolve(__dirname, '../../../../app');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const tap = require(path.join(APP, 'dist', 'dof-evenements-jeu.js')) as TapModule;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const relayModule = require(path.join(APP, 'dist', 'dof-relais.js')) as { relayGameSummary(prefix: string, json: string, effects?: Effects): string | undefined };

/** Script inventé au pont UnSpike : règles d'origine (minuterie, mode) que plus rien ne lance, bobines Stern. */
const SCRIPT = [
  'Const dMode = 300',
  'Sub PadDOF(e, s, toy)',
  '  DOF e, s',
  'End Sub',
  'Sub ModeTimer_Timer : DOF dMode, DOFOn : StartMode : End Sub',
  'Sub StartMode : DOF 310, DOFPulse : End Sub',
  'Sub LeftSlingShot_Slingshot : vpmTimer.PulseSw 61 : LeftSlingShot_Slingshot_orig : End Sub',
  'Sub LeftSlingShot_Slingshot_orig',
  '  DOF 104, DOFPulse',
  'End Sub',
  'Sub Unused_orig : DOF 150, DOFPulse : End Sub',
  'Sub Bumper1_Hit : PadDOF 109, DOFPulse, DOFContactors : End Sub',
  'Sub PadSol1(e)',
  '  PadDOF 321, DOFOff, Empty',
  '  PadDOF 121, DOFPulse, DOFContactors',
  'End Sub',
  'SolCallback(1) = "PadSol1"',
  "' PadDOF 999, DOFPulse, Empty",
].join('\r\n');

test('script au pont UnSpike : seuls les événements que la partie peut envoyer comptent', () => {
  const code = scriptCode(SCRIPT);
  assert.deepEqual([...dofEmittableEvents(code).keys()].sort((a, b) => a - b), [104, 109, 121]);
  assert.ok(dofScriptEvents(code).has(300), 'le script entier les cite bien');
  // Sans pont, rien ne change.
  const plain = scriptCode('Sub ModeTimer_Timer : DOF 300, 1 : End Sub');
  assert.deepEqual([...dofEmittableEvents(plain)], [...dofScriptEvents(plain)]);
  // Le rôle d'un PadDOF se lit comme celui d'un DOF.
  assert.equal(classifyDofScript(SCRIPT).get(109)?.kind, 'bumper');
});

const INI = ['[Colors DOF]', 'Yellow=#ffff00ff', '[Config DOF]', 'Galaxy,0,0,0,E300 Yellow AL0 AT0 AW100 AH20/E109 Yellow AL0 AT0 AW100 AH20,E121 100 300'].join('\r\n');
const EQUIVALENTS: DofEquivalentOutputs[] = [{ number: 30, outputs: [{ number: 4, name: 'Strip' }] }];

test('effets suivis par la config : les bandes en sommeil ne comptent pas', () => {
  const configs = [parseDofIni(INI, 30)];
  assert.deepEqual([...dofRomEvents(configs, EQUIVALENTS, 'Galaxy')].sort((a, b) => a - b), [109, 121, 300]);
  assert.deepEqual([...dofRomEvents(configs, EQUIVALENTS, 'Galaxy', ['Strip'])], [121]);
});

test('bilan du relais : combien d’événements avaient un effet, et le dire quand aucun', () => {
  const json = '{"events":55,"pulses":15,"ignored":0,"numbers":{"121":2,"300":0,"104":53}}';
  const none = relayModule.relayGameSummary('P', json, { followed: () => new Set([999]), without: 'bandes' })!;
  assert.match(none, /55 événement\(s\).*aucun n’a d’effet dans la config DOF \(hors bandes\) \(reçus : E104, E121, E300\)/);
  assert.match(relayModule.relayGameSummary('P', json, { followed: () => new Set([121]) })!, /; 2 avec un effet dans la config DOF : E121\.$/);
  assert.match(relayModule.relayGameSummary('P', json)!, /\(dont 15 impulsion\(s\)\)\.$/);
});

const strip = (name: string, output: number): LedStripSpec => ({ name, output, width: 1, height: 2, arrangement: 'TopDownLeftRight', colorOrder: 'RGB', brightness: 100, dofOutput: output });
const LEDS: CabinetLeds = { controller: 'TeensyStripController', port: 'COM7', strips: [strip('Strip', 1)] };

test('table UnSpike : bandes au moteur de Cyber Pinball, toys relayés à DOF en même temps', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-dof-unspike-'));
  fs.mkdirSync(path.join(dir, 'vpx', 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'vpx', 'plugins', 'dof'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'vpx', 'plugins', 'dof', 'dof64.dll'), '');
  fs.writeFileSync(path.join(dir, 'vpx', 'scripts', 'controller.vbs'), 'Sub DOF(DOFevent, State)\r\nEnd Sub\r\n', 'latin1');
  const exe = path.join(dir, 'vpx', 'VPinballX64.exe');
  const calls: string[] = [];
  const service = {
    configure: () => calls.push('configure'),
    start: async () => calls.push('start'),
    setFrame: () => undefined,
    blackout: () => calls.push('blackout'),
    stop: async () => calls.push('stop'),
    gameStarted: async () => void calls.push('gameStarted'),
    gameReleased: () => calls.push('gameReleased'),
  };
  let job: { rom: string } | undefined;
  const relay = { begin: () => calls.push('relais begin'), stop: () => calls.push('relais stop'), done: Promise.resolve(0), ready: Promise.resolve(true) };
  const deps = {
    dataDir: dir,
    leds: () => LEDS,
    service,
    log: () => undefined,
    dof: () => ({ base: dir + path.sep, has: (rom: string) => rom === 'Galaxy' }),
    startRelay: (j: { rom: string }) => ((job = j), relay),
  };
  const table = { hasRom: false, b2sName: 'Galaxy', unspike: true };
  // DOF des tables originales allumé par défaut, effets sans ROM coupés : le mode vaut quand même.
  assert.deepEqual(tap.tapMode(deps, table), { kind: 'unspike', rom: 'Galaxy' });
  assert.equal(tap.tapPlanned(deps, false, 'Galaxy', false, true), true, 'le port reste à Cyber Pinball');
  // Config sans la ligne : les bandes seules.
  assert.deepEqual(tap.tapMode(deps, { ...table, b2sName: 'Autre' }), { kind: 'unspike' });
  tap.saveEventSettings(dir, { enabled: false, originals: false, intensity: 70 });
  assert.equal(tap.tapMode(deps, table), undefined, 'tout coupé par le joueur');
  tap.saveEventSettings(dir, { enabled: false, intensity: 70 });

  const game = tap.startTap(deps, exe, { kind: 'unspike', rom: 'Galaxy' }, 'table.vpx', { script: SCRIPT })!;
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(job?.rom, 'Galaxy');
  assert.equal(game.ownsLeds(), true);
  assert.ok(calls.includes('start') && calls.includes('relais begin'), calls.join(', '));
  game.stop();
  assert.ok(calls.includes('relais stop') && calls.includes('stop'), calls.join(', '));
  fs.rmSync(dir, { recursive: true, force: true });
});

// Rapport _NaaCn-Czq (19/12/2026) : Batman 66 et Jaws en UnSpike sans aucun DOF sur une borne au Cabinet.xml écrit à la
// main. Les bandes ne pouvaient pas dormir (remplacement impossible) : l'ancien code lâchait alors le mode UnSpike pour
// celui d'une table à ROM (le plugin DOF de VPX), muet puisque le programme Stern garde les bobines.
interface SleepModule {
  unspikeModeAfterSleep(stern: Mode, slept: boolean): { mode: Mode; relayFallback: boolean };
  unspikeMuteReason(deps: unknown, listening: boolean): string | undefined;
}
const sleep = tap as unknown as SleepModule;

test('Cabinet.xml écrit à la main : la table UnSpike relaie son DOF d’origine au lieu de se taire', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-dof-unspike-main-'));
  const logs: string[] = [];
  const deps = {
    dataDir: dir,
    leds: () => LEDS,
    service: {},
    log: (line: string) => logs.push(line),
    dof: () => ({ base: dir + path.sep, has: (rom: string) => rom === 'Galaxy' }),
  };
  // Config de la borne : bandes décrites, mais Cabinet.xml n'est pas celui de Cyber Pinball (owned: false).
  const cabinetFile = path.join(dir, 'Cabinet.xml');
  fs.writeFileSync(cabinetFile, '<Cabinet/>');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createDofReplace } = require(path.join(APP, 'dist', 'dof-remplacement.js')) as { createDofReplace(host: unknown): { beforeGame(table: unknown, listening: boolean, needed?: boolean): boolean } };
  const replace = createDofReplace({
    tablesDir: () => dir,
    dof: () => ({ cabinet: { file: cabinetFile, owned: false, strips: [{ name: 'Strip' }] } }),
    changed: () => undefined,
    log: (line: string) => logs.push(line),
  });
  // Table jugée « à ROM » (mémoire de PinMAME, nom de ROM dans le script...) : le cas qui se taisait.
  for (const hasRom of [true, false]) {
    const choice = { hasRom, b2sName: 'Galaxy', noDofCalls: false };
    const stern = tap.tapMode(deps, { ...choice, unspike: true });
    assert.deepEqual(stern, { kind: 'unspike', rom: 'Galaxy' });
    const slept = replace.beforeGame({ id: 't', infoFile: path.join(dir, 't.info') }, true, true);
    assert.equal(slept, false, 'Cabinet.xml écrit à la main : bandes impossibles à endormir');
    assert.ok(logs.some((l) => /remplacement : impossible .*écrit à la main/.test(l)), logs.join('\n'));
    const plan = sleep.unspikeModeAfterSleep(stern, slept);
    assert.deepEqual(plan, { mode: { kind: 'relais', rom: 'Galaxy' }, relayFallback: true }, `hasRom ${hasRom}`);
    // L'ancien chemin : mode UnSpike lâché, puis tapMode sans UnSpike : rien pour une table à ROM.
    if (hasRom) assert.equal(tap.tapMode(deps, choice), undefined, 'ce que le joueur subissait : aucun mode, DOF de VPX muet');
  }
  // Bandes endormies : le mode UnSpike tel quel ; sans config DOF connue : les effets de Cyber Pinball seuls.
  assert.deepEqual(sleep.unspikeModeAfterSleep({ kind: 'unspike', rom: 'Galaxy' }, true), { mode: { kind: 'unspike', rom: 'Galaxy' }, relayFallback: false });
  assert.deepEqual(sleep.unspikeModeAfterSleep({ kind: 'unspike' }, false), { mode: { kind: 'unspike' }, relayFallback: false });
  assert.deepEqual(sleep.unspikeModeAfterSleep(undefined, false), { mode: undefined, relayFallback: false });
  fs.rmSync(dir, { recursive: true, force: true });
});

test('partie UnSpike muette : une raison est toujours donnée', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-dof-unspike-mute-'));
  let leds: CabinetLeds | undefined = LEDS;
  const deps = { dataDir: dir, leds: () => leds, service: {}, log: () => undefined };
  assert.equal(sleep.unspikeMuteReason(deps, true), undefined, 'rien de muet');
  assert.match(sleep.unspikeMuteReason(deps, false) ?? '', /écoute DOF de VPX non posée/);
  leds = undefined;
  assert.match(sleep.unspikeMuteReason(deps, true) ?? '', /aucune bande/);
  leds = LEDS;
  tap.saveEventSettings(dir, { enabled: false, originals: false, intensity: 70 });
  assert.match(sleep.unspikeMuteReason(deps, true) ?? '', /coupés dans les réglages/);
  // Invariant : tout mode absent d'une table UnSpike a une raison (les trois causes de unspikeTapMode sans mode).
  for (const [listening, strips, off] of [[false, true, false], [true, false, false], [true, true, true]] as const) {
    leds = strips ? LEDS : undefined;
    tap.saveEventSettings(dir, off ? { enabled: false, originals: false, intensity: 70 } : { enabled: true, intensity: 70 });
    const mode = listening ? tap.tapMode({ ...deps, leds: () => leds }, { hasRom: true, unspike: true, b2sName: 'X' }) : undefined;
    if (mode === undefined) assert.ok(sleep.unspikeMuteReason({ ...deps, leds: () => leds }, listening), `muet sans raison : écoute ${listening}, bandes ${strips}, coupé ${off}`);
  }
  fs.rmSync(dir, { recursive: true, force: true });
});
