// Un seul DOF par partie d'une table UnSpike : le DOF hébergé par UnSpike 1.2+ (unspike-dof.exe, [dof] Enable de
// config\launcher.ini) reste éteint, sinon il doublerait celui de Cyber Pinball (contrôleur ouvert deux fois,
// Cabinet.xml réveillé, faux « partie sans DOF »). Dossiers et fichiers inventés.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { after, test } from 'node:test';

import type { Cabinet } from '..';

const APP = path.join(__dirname, '..', '..', '..', '..', 'app', 'dist');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const H = require(path.join(APP, 'unspike-dof-host.js'));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const S = require(path.join(APP, 'unspike-screen.js'));

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-dofhost-'));
after(() => fs.rmSync(root, { recursive: true, force: true }));
let n = 0;
const folder = (ini?: string) => {
  const dir = path.join(root, `u${(n += 1)}`);
  fs.mkdirSync(path.join(dir, 'config'), { recursive: true });
  if (ini !== undefined) fs.writeFileSync(path.join(dir, 'config', 'launcher.ini'), ini);
  return dir;
};
const ini = (dir: string) => fs.readFileSync(path.join(dir, 'config', 'launcher.ini'), 'utf8');

test('Enable allumé : éteint, le reste du fichier intact', () => {
  const dir = folder('[general]\r\nlang = en\r\n\r\n[dof]\r\nEnable = 1\r\nbackend = auto\r\n\r\n[other]\r\nEnable = 1\r\n');
  assert.deepEqual(H.holdSpikeDofOff(dir), { outcome: 'ecrit', was: '1' });
  assert.equal(ini(dir), '[general]\r\nlang = en\r\n\r\n[dof]\r\nEnable = 0\r\nbackend = auto\r\n\r\n[other]\r\nEnable = 1\r\n');
  assert.deepEqual(H.holdSpikeDofOff(dir), { outcome: 'deja', was: '0' });
});

test('style true/false, clé absente de la section, section absente, fichier absent', () => {
  const a = folder('[dof]\nEnable=true\n');
  H.holdSpikeDofOff(a);
  assert.equal(ini(a), '[dof]\nEnable=false\n');
  assert.equal(H.holdSpikeDofOff(a).outcome, 'deja');
  const b = folder('[dof]\nbackend = libdof\n');
  assert.equal(H.holdSpikeDofOff(b).outcome, 'ecrit');
  assert.match(ini(b), /\[dof\]\nEnable = 0\nbackend = libdof/);
  const c = folder('[general]\nlang = fr\n');
  H.holdSpikeDofOff(c);
  assert.match(ini(c), /\[general\]\nlang = fr\n\[dof\]\nEnable = 0/);
  const d = folder();
  assert.deepEqual(H.holdSpikeDofOff(d), { outcome: 'ecrit' });
  assert.match(ini(d), /^\[dof\]\r\nEnable = 0/);
  assert.equal(H.spikeDofHoldLine(d, { outcome: 'deja' }), undefined);
  assert.match(H.spikeDofHoldLine(d, { outcome: 'ecrit', was: '1' }), /jamais les deux/);
});

test('invariant : avant chaque partie, l\'UnSpike posé par Cyber Pinball a son DOF éteint ; celui du joueur sans accord n\'est pas touché', () => {
  const data = path.join(root, 'data');
  const emulators = path.join(root, 'emu');
  const home = path.join(emulators, 'unspike', 'app');
  const mine = (dir: string) => path.join(dir, 'unspike-vpx.dll');
  fs.mkdirSync(data, { recursive: true });
  // UnSpike de Cyber Pinball (dossier connu de l'application) : DOF allumé par défaut → éteint avant la partie.
  fs.mkdirSync(path.join(home, 'config'), { recursive: true });
  fs.writeFileSync(path.join(home, 'config', 'launcher.ini'), '[dof]\nEnable = 1\n');
  const lines: string[] = [];
  const cab = { screens: [], roles: {} } as unknown as Cabinet;
  S.placeSpikeScreen({ dataDir: data, emulators, dll: mine(home), cabinet: cab, matched: new Map(), log: (l: string) => lines.push(l) });
  assert.match(fs.readFileSync(path.join(home, 'config', 'launcher.ini'), 'utf8'), /Enable = 0/);
  assert.ok(lines.some((l) => /DOF d'UnSpike éteint/.test(l)), lines.join('\n'));
  // Installation du joueur, sans accord : rien n'est écrit chez lui.
  const theirs = path.join(root, 'joueur');
  fs.mkdirSync(path.join(theirs, 'config'), { recursive: true });
  fs.writeFileSync(path.join(theirs, 'config', 'launcher.ini'), '[dof]\nEnable = 1\n');
  S.placeSpikeScreen({ dataDir: data, emulators, dll: mine(theirs), cabinet: cab, matched: new Map(), log: () => undefined });
  assert.equal(fs.readFileSync(path.join(theirs, 'config', 'launcher.ini'), 'utf8'), '[dof]\nEnable = 1\n');
});
