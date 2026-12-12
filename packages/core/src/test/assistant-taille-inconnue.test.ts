// « Écrans et rôles » sur le même écran de playfield : la diagonale n'est demandée que si la
// taille est inconnue. Sans cette question, un téléviseur qui annonce une taille de remplissage
// gardait l'avertissement de la synchronisation, même après avoir refait l'étape.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { toPhysicalScreen } from '../fingerprint';
import type { Cabinet } from '../model';
import { parseSimulatedDisplays } from '../offscreen';
import { loadCabinet, saveCabinet } from '../store';
import { planVpxSync } from '../sync';
import { keyboard, runWizard, skip } from './clavier-reel-outils';
import { emptyCabinet } from './fixtures';
import { REPO_ROOT } from './i18n-scan';
import { removeTempDir } from './temp-dir';

/** Refait « Écrans et rôles » sur l'écran unique, un téléviseur qui annonce 160 × 90 cm. */
function redoScreens(playfield: NonNullable<Cabinet['playfield']>, enters: number) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-taille-'));
  try {
    const home = path.join(dir, 'home');
    const source = path.join(REPO_ROOT, 'packages', 'core', 'ecrans-simules', 'un-ecran.json');
    const simulated = JSON.parse(fs.readFileSync(source, 'utf8'));
    Object.assign(simulated[0].edid, { widthCm: 160, heightCm: 90 });
    const screens = path.join(dir, 'televiseur.json');
    fs.writeFileSync(screens, JSON.stringify(simulated));
    const displays = parseSimulatedDisplays(simulated, screens);
    const cabinet = emptyCabinet();
    cabinet.screens = displays.map(toPhysicalScreen);
    cabinet.roles = { playfield: cabinet.screens[0]!.fingerprint };
    cabinet.playfield = playfield;
    cabinet.vpx = { iniPath: path.join(dir, 'sandbox', 'VPinballX.ini') };
    fs.mkdirSync(path.join(dir, 'sandbox'), { recursive: true });
    saveCabinet(home, cabinet);
    const output = runWizard(home, keyboard(...Array<string>(enters).fill('Enter')), ['--ecrans'], { CYBERPINBALL_DISPLAYS: screens });
    const warns = (c: Cabinet) => planVpxSync(c, displays, '').findings.some((f) => /taille de l'écran inconnue/.test(f.message));
    const saved = loadCabinet(home)!;
    return { output, saved, warnedBefore: warns(cabinet), warnsAfter: warns(saved) };
  } finally {
    removeTempDir(dir);
  }
}

test('même écran, taille inconnue : la diagonale est demandée, enregistrée, et l’avertissement disparaît', { skip, timeout: 290_000 }, () => {
  // Playfield, diagonale, DMD incrusté, enregistrer.
  const { output, saved, warnedBefore, warnsAfter } = redoScreens({ flipperEdge: 'bottom' }, 4);
  assert.equal(warnedBefore, true);
  assert.match(output, /Autopilote : Clavier:Enter → size/);
  assert.doesNotMatch(output, /→ orient/);
  assert.match(output, /Autopilote : Clavier:Enter → done/);
  assert.ok(saved.playfield?.manualSizeCm, output);
  assert.equal(saved.playfield.flipperEdge, 'bottom');
  assert.equal(warnsAfter, false);
});

test('même écran, taille connue : rien de plus n’est demandé', { skip, timeout: 290_000 }, () => {
  const playfield = { flipperEdge: 'bottom' as const, manualSizeCm: { width: 95.2, height: 53.55 } };
  const { output, saved, warnedBefore } = redoScreens(playfield, 3);
  assert.equal(warnedBefore, false);
  assert.doesNotMatch(output, /→ (size|orient)/);
  assert.match(output, /Autopilote : Clavier:Enter → done/);
  assert.deepEqual(saved.playfield, playfield);
});
