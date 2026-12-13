// DOFLinx avec Pinball FX, Midnight et FX3 (doflinx.ts) : ce qui se lit de sa configuration, sans rien
// écrire, d'après sa documentation.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { checkDofLinx, DOFLINX_TRIGGER_DLL, dofLinxGameSetting, dofLinxProblemText, findDofLinxDir, parseDofLinxIni, setDofLinxGameSetting } from '../doflinx';

function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'doflinx-'));
}

function listing(dir: string): string[] {
  return fs.readdirSync(dir, { recursive: true, encoding: 'utf8' }).sort();
}

function fakeDofLinx(dir: string, ini?: string, msg = true): string {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'DOFLinx.exe'), '');
  if (msg) fs.writeFileSync(path.join(dir, 'DOFLinxMsg.exe'), '');
  if (ini !== undefined) fs.writeFileSync(path.join(dir, 'DOFLinx.INI'), ini);
  return dir;
}

function fakeZenGame(dir: string, project: 'PinballFX' | 'PinballM', trigger: boolean): string {
  const bin = path.join(dir, project, 'Binaries', 'Win64');
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(bin, `${project}-Win64-Shipping.exe`), '');
  if (trigger) fs.writeFileSync(path.join(bin, DOFLINX_TRIGGER_DLL), '');
  return dir;
}

test('DOFLinx.INI : clés en majuscules, valeurs séparées par des virgules, commentaires ignorés', () => {
  const ini = parseDofLinxIni('# commentaire\r\nprocesses=Pinball FX2, PinballFX-Win64-Shipping\r\n; autre\r\nPROCESSES=Future Pinball\r\nPROCESSES_LINX = PinballM-Win64-Shipping.exe\r\nPATH_FX=C:\\Jeux\r\nsans egal\r\n');
  assert.deepEqual(ini.get('PROCESSES'), ['Pinball FX2', 'PinballFX-Win64-Shipping', 'Future Pinball']);
  assert.deepEqual(ini.get('PROCESSES_LINX'), ['PinballM-Win64-Shipping.exe']);
  assert.deepEqual(ini.get('PATH_FX'), ['C:\\Jeux']);
  assert.equal(ini.size, 3);
});

test('Pinball FX : PROCESSES et DOFLinxTrigger.dll vérifiés, rien n’est écrit', () => {
  const root = tempDir();
  try {
    const dof = fakeDofLinx(path.join(root, 'DOFLinx'), 'PROCESSES=Pinball FX2\n');
    const game = fakeZenGame(path.join(root, 'Pinball FX'), 'PinballFX', false);
    const before = listing(root);
    const check = checkDofLinx(dof, 'pinballfx', game);
    assert.deepEqual(check.problems, ['no-process', 'no-trigger']);
    assert.equal(check.msg, path.join(dof, 'DOFLinxMsg.exe'));
    assert.ok(dofLinxProblemText('no-process', check).includes('PinballFX-Win64-Shipping'));
    assert.ok(dofLinxProblemText('no-process', check).includes('PROCESSES='));
    assert.ok(dofLinxProblemText('no-trigger', check).includes(path.join(game, 'PinballFX', 'Binaries', 'Win64')));
    assert.deepEqual(listing(root), before);
    // Une fois en place (la casse et « .exe » ne comptent pas) : plus rien à dire.
    fs.writeFileSync(path.join(dof, 'DOFLinx.INI'), 'PROCESSES=Pinball FX2,pinballfx-win64-shipping.exe\n');
    fs.writeFileSync(path.join(game, 'PinballFX', 'Binaries', 'Win64', DOFLINX_TRIGGER_DLL), '');
    assert.deepEqual(checkDofLinx(dof, 'pinballfx', game).problems, []);
    // Sans dossier du jeu connu : seule la configuration est lue.
    assert.deepEqual(checkDofLinx(dof, 'pinballfx', undefined).problems, []);
  } finally {
    fs.rmSync(root, { recursive: true });
  }
});

test('Midnight : PROCESSES_LINX, pas PROCESSES ; sans ini : dit', () => {
  const root = tempDir();
  try {
    const dof = fakeDofLinx(path.join(root, 'DOFLinx'), 'PROCESSES=PinballM-Win64-Shipping\n', false);
    const game = fakeZenGame(path.join(root, 'Midnight'), 'PinballM', true);
    const midnight = checkDofLinx(dof, 'pinballfxmidnight', game);
    assert.deepEqual(midnight.problems, ['no-process']);
    assert.equal(midnight.key, 'PROCESSES_LINX');
    assert.equal(midnight.msg, undefined);
    fs.writeFileSync(path.join(dof, 'DOFLinx.INI'), 'PROCESSES=Pinball FX2\nPROCESSES_LINX=PinballM-Win64-Shipping\n');
    assert.deepEqual(checkDofLinx(dof, 'pinballfxmidnight', game).problems, []);
    fs.rmSync(path.join(dof, 'DOFLinx.INI'));
    assert.deepEqual(checkDofLinx(dof, 'pinballfxmidnight', game).problems, ['no-ini']);
  } finally {
    fs.rmSync(root, { recursive: true });
  }
});

test('FX3 : le processus attendu est celui de l’exécutable installé, ancien ou nouveau nom', () => {
  const root = tempDir();
  try {
    const dof = fakeDofLinx(path.join(root, 'DOFLinx'), 'PROCESSES=Pinball FX3\n');
    const game = path.join(root, 'Pinball FX Classic');
    assert.deepEqual(checkDofLinx(dof, 'pinballfx3', game).problems, [], 'jeu introuvable : rien à en dire');
    fs.mkdirSync(game);
    fs.writeFileSync(path.join(game, 'Pinball FX Classic.exe'), '');
    const renamed = checkDofLinx(dof, 'pinballfx3', game);
    assert.deepEqual(renamed.problems, ['no-process']);
    assert.match(dofLinxProblemText('no-process', renamed), /Pinball FX Classic.*PROCESSES=/);
    fs.renameSync(path.join(game, 'Pinball FX Classic.exe'), path.join(game, 'Pinball FX3.exe'));
    assert.deepEqual(checkDofLinx(dof, 'pinballfx3', game).problems, []);
  } finally {
    fs.rmSync(root, { recursive: true });
  }
});

test('Réglage DOFLinx du jeu : coupé, il est dit ; rallumé dans son fichier, le reste et l’encodage gardés ; jamais créé', () => {
  const root = tempDir();
  try {
    const dof = fakeDofLinx(path.join(root, 'DOFLinx'), 'PROCESSES=PinballFX-Win64-Shipping\n');
    const game = fakeZenGame(path.join(root, 'Pinball FX'), 'PinballFX', true);
    const file = path.join(game, 'PinballFX', 'Mods', 'Cabinet', 'DOFLinxSettings.ini');
    assert.equal(dofLinxGameSetting('pinballfx', game), undefined);
    assert.equal(setDofLinxGameSetting('pinballfx', game, true), false);
    assert.ok(!fs.existsSync(file), 'le jeu crée ce fichier, pas nous');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    // Le fichier relevé sur une borne, octet pour octet.
    fs.writeFileSync(file, '[DOFLinx]\r\nIsEnabled=False\r\n\r\n');
    assert.deepEqual(checkDofLinx(dof, 'pinballfx', game).problems, ['game-off']);
    assert.equal(setDofLinxGameSetting('pinballfx', game, true), true);
    assert.equal(fs.readFileSync(file, 'utf8'), '[DOFLinx]\r\nIsEnabled=True\r\n\r\n');
    assert.equal(dofLinxGameSetting('pinballfx', game), 'on');
    assert.deepEqual(checkDofLinx(dof, 'pinballfx', game).problems, []);
    assert.equal(setDofLinxGameSetting('pinballfx', game, true), false, 'déjà allumé : rien de réécrit');
    fs.writeFileSync(file, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('[DOFLinx]\r\nIsEnabled=False\r\n', 'utf16le')]));
    assert.equal(setDofLinxGameSetting('pinballfx', game, true), true);
    const raw = fs.readFileSync(file);
    assert.deepEqual([...raw.subarray(0, 2)], [0xff, 0xfe]);
    assert.equal(raw.subarray(2).toString('utf16le'), '[DOFLinx]\r\nIsEnabled=True\r\n');
    assert.equal(dofLinxGameSetting('pinballfx3', game), undefined);
  } finally {
    fs.rmSync(root, { recursive: true });
  }
});

test('Dossier de DOFLinx : celui qui tourne d’abord, sinon le premier dossier habituel qui l’a', () => {
  const root = tempDir();
  try {
    const a = path.join(root, 'A', 'DOFLinx');
    const b = fakeDofLinx(path.join(root, 'B', 'DOFLinx'));
    const running = fakeDofLinx(path.join(root, 'Ailleurs'));
    assert.equal(findDofLinxDir(undefined, [a, b]), b);
    assert.equal(findDofLinxDir(path.join(running, 'DOFLinx.exe'), [a, b]), running);
    assert.equal(findDofLinxDir(path.join(root, 'parti', 'DOFLinx.exe'), [a]), undefined);
  } finally {
    fs.rmSync(root, { recursive: true });
  }
});
