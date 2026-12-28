// DMDDevice.ini du joueur gardé par mode de jeu : pris tel quel, remis seulement quand le mode change, jamais
// réécrit sinon. Demande de la session mère (19/12/2026). Données d'essai inventées.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { syncPlayerFile } from '../modeconfig-file';

test('DMDDevice.ini : un instantané par mode, remis au changement de mode, intact sinon', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-dmdini-'));
  const pinmame = path.join(dir, 'VPinMAME');
  const data = path.join(dir, 'data');
  fs.mkdirSync(pinmame);
  const ini = path.join(pinmame, 'DmdDevice.ini');
  fs.writeFileSync(ini, '[virtualdmd]\nenabled=true\n# contenu inventé, jamais lu\n');
  assert.equal(syncPlayerFile(pinmame, 'DMDDevice.ini', data, 'screens'), 'first');
  assert.equal(syncPlayerFile(pinmame, 'DMDDevice.ini', data, 'vr'), 'first');
  // Réglé en VR : l'instantané de la VR change.
  fs.writeFileSync(ini, '[virtualdmd]\nenabled=false\n');
  // Même mode : le fichier du joueur n'est pas réécrit (date inchangée, même s'il est rendu en lecture seule).
  const before = fs.statSync(ini).mtimeMs;
  fs.chmodSync(ini, 0o444);
  assert.equal(syncPlayerFile(pinmame, 'DMDDevice.ini', data, 'vr'), 'kept');
  fs.chmodSync(ini, 0o666);
  assert.equal(fs.statSync(ini).mtimeMs, before);
  // Retour aux écrans : le fichier d'avant revient, octet pour octet.
  assert.equal(syncPlayerFile(pinmame, 'DMDDevice.ini', data, 'screens'), 'switched');
  assert.equal(fs.readFileSync(ini, 'utf8'), '[virtualdmd]\nenabled=true\n# contenu inventé, jamais lu\n');
  assert.equal(syncPlayerFile(pinmame, 'DMDDevice.ini', data, 'vr'), 'switched');
  assert.equal(fs.readFileSync(ini, 'utf8'), '[virtualdmd]\nenabled=false\n');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('DMDDevice.ini : un dossier sans le fichier ni instantané est laissé', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-dmdini-'));
  assert.equal(syncPlayerFile(dir, 'DMDDevice.ini', path.join(dir, 'data'), 'vr'), 'absent');
  assert.deepEqual(fs.readdirSync(dir), []);
  fs.rmSync(dir, { recursive: true, force: true });
});
