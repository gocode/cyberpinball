// Pannes de configuration relevées dans des rapports de joueurs et que rien ne disait (28/12/2026).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { scriptFacts } from '../doctor';
import { readDofSetup } from '../dof';
import { romlessDofFinding } from '../dof-sans-rom';
import { applyOps } from '../fileops';
import { desktopViewBackglassFinding, spacedBackglassFinding } from '../fronton-muet';
import type { PlayfieldOrientation } from '../sync';
import { acceptKeyMappers, keyMapperMessage, runningKeyMappers, unacceptedKeyMappers } from '../touches-doublees';
import { cadenceVerdict, parseVpxCadence, readCadenceLog, CADENCE_FILE } from '../vpxcadence';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cp-pannes-'));

test('une moyenne à la cible ne « rame » pas, même avec beaucoup d’images « en retard »', () => {
  const c = parseVpxCadence('Cadence end: frames=8000 duration=60.0s fps=134.9 p50=6ms p95=12ms p99=18ms max=40ms late=14.0% stalls=0 worst10s=120.0fps');
  assert.ok(c && c.phase === 'end');
  assert.equal(cadenceVerdict(c, 60)?.slow, false);
  assert.equal(cadenceVerdict({ ...c, fps: 58, worst10s: 57 }, 60)?.slow, true);
});

test('un relevé déjà écrit à tort « lent » est corrigé à la lecture', () => {
  const dir = tmp();
  const game = { file: 'a.vpx', at: '2026-12-01T10:00:00.000Z', targetFps: 60, p99: 20, max: 40, late: 14, stalls: 0, durationS: 60, slow: true, stutters: false };
  fs.writeFileSync(path.join(dir, CADENCE_FILE), JSON.stringify({ version: 1, games: [{ ...game, fps: 172.7, worst10s: 150 }, { ...game, fps: 40, worst10s: 30 }, { ...game, fps: 61, worst10s: 20 }] }));
  assert.deepEqual(readCadenceLog(dir).map((g) => g.slow), [false, true, true]);
});

test('un backglass introuvable à cause d’une espace est signalé et renommé', () => {
  const dir = tmp();
  const folder = path.join(dir, 'Table (2020)');
  fs.mkdirSync(folder);
  fs.writeFileSync(path.join(folder, 'Table (2020) .directb2s'), 'x');
  const files = () => fs.readdirSync(folder);
  const finding = spacedBackglassFinding(folder, 'Table (2020)', false, files());
  assert.equal(finding?.code, 'backglassMisnamed');
  applyOps(finding!.fix!.ops, { trashDir: path.join(dir, 'corbeille') });
  assert.deepEqual(files(), ['Table (2020).directb2s']);
  assert.equal(spacedBackglassFinding(folder, 'Table (2020)', false, files()), undefined);
  assert.equal(spacedBackglassFinding(folder, 'Autre table', false, files()), undefined);
});

const portrait: PlayfieldOrientation = {
  window: { bounds: { x: 0, y: 0, width: 1080, height: 1920 } } as PlayfieldOrientation['window'],
  edge: 'bottom',
  globalIni: '[Player]\r\nBGSet = 1\r\n',
};

test('la vue bureau qui laisse le fronton éteint est signalée, réparée quand elle vient du .ini de la table', () => {
  const dir = tmp();
  const table = path.join(dir, 'Table.vpx');
  const ini = path.join(dir, 'Table.ini');
  fs.writeFileSync(table, '');
  fs.writeFileSync(ini, '[Player]\r\nBGSet = 0\r\nMusicVolume = 50\r\n');
  const b2s = path.join(dir, 'Table.directb2s');
  const finding = desktopViewBackglassFinding(table, b2s, portrait, true);
  assert.equal(finding?.code, 'backglassDesktopView');
  applyOps(finding!.fix!.ops, { trashDir: path.join(dir, 'corbeille') });
  assert.doesNotMatch(fs.readFileSync(ini, 'utf8'), /BGSet/);
  assert.equal(desktopViewBackglassFinding(table, b2s, portrait, true), undefined);

  // Réglage de VPinballX.ini : dit, jamais réécrit.
  const global = desktopViewBackglassFinding(table, b2s, { ...portrait, globalIni: '[Player]\r\nBGSet = 0\r\n' }, true);
  assert.ok(global && !global.fix);
  // Sans écran de fronton, sans backglass, ou playfield vu en paysage : rien à dire.
  assert.equal(desktopViewBackglassFinding(table, b2s, { ...portrait, globalIni: '' }, false), undefined);
  assert.equal(desktopViewBackglassFinding(table, undefined, { ...portrait, globalIni: '' }, true), undefined);
  assert.equal(desktopViewBackglassFinding(table, b2s, { ...portrait, edge: 'left', globalIni: '' }, true), undefined);
});

test('Xpadder et ses semblables sont dits avant la partie, une fois acceptés on n’y revient pas', () => {
  const processes = ['explorer.exe', 'XPADDER.EXE', 'antimicro.exe'];
  assert.deepEqual(runningKeyMappers(processes), ['Xpadder', 'AntiMicroX']);
  assert.match(keyMapperMessage(['Xpadder']).lines[0]!, /deux fois/);
  acceptKeyMappers(['Xpadder']);
  assert.deepEqual(unacceptedKeyMappers(processes), ['AntiMicroX']);
  assert.deepEqual(runningKeyMappers(['explorer.exe']), []);
});

test('une table sans ROM que la configuration DOF connaît n’est pas annoncée éteinte', () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'directoutputconfig51.ini'), '[Config DOF]\r\nthematrix,S11 Red,0\r\n');
  const dof = readDofSetup(dir);
  const script = scriptFacts('Const cGameName="thematrix"\r\nSet Controller = CreateObject("B2S.Server")');
  assert.equal(romlessDofFinding({ ...script, b2sName: 'thematrix' }, dof), undefined);
  assert.equal(romlessDofFinding({ ...script, b2sName: 'inconnue' }, dof)?.code, 'dofNoPinmame');
});
