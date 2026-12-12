// Écrans sans rôle laissés à Windows (Cabinet.unusedScreens) : quels écrans, dans quels cas, et le
// gardien des écrans qui ne doit plus y toucher. Sans choix du joueur, rien ne change : ils sont noirs.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { setUnusedScreens } from '../configurations';
import { toPhysicalScreen } from '../fingerprint';
import { onScreenLeft, screensLeftToWindows, screensWithoutRole, unusedScreensLine, unusedScreensOf, unusedScreensSummary, withUnusedScreens } from '../free-screens';
import { setLanguage } from '../i18n';
import type { Cabinet } from '../model';
import { loadCabinet, saveCabinet, updateCabinetSet } from '../store';
import { cabinetChanges, stepCabinet, wizardStepInfo } from '../wizardsteps';
import { devPcDisplays, emptyCabinet } from './fixtures';
import { removeTempDir } from './temp-dir';

const REPO = path.join(__dirname, '..', '..', '..', '..');

/** PC à quatre écrans dont deux ont un rôle : le playfield sur le dernier, le fronton sur le premier. */
function pc(unusedScreens?: 'windows'): Cabinet {
  const cabinet = emptyCabinet();
  cabinet.screens = devPcDisplays().map(toPhysicalScreen);
  cabinet.roles = { playfield: cabinet.screens[3]!.fingerprint, backglass: cabinet.screens[0]!.fingerprint };
  return unusedScreens ? { ...cabinet, unusedScreens } : cabinet;
}

test('sans choix du joueur, les écrans sans rôle restent noirs', () => {
  const displays = devPcDisplays();
  assert.equal(unusedScreensOf(undefined), 'black');
  assert.equal(unusedScreensOf(pc()), 'black');
  assert.deepEqual(screensLeftToWindows(pc(), displays), []);
  assert.deepEqual(screensLeftToWindows(undefined, displays), []);
});

test('laissés à Windows : les écrans sans rôle seulement, y compris un écran branché plus tard', () => {
  const displays = devPcDisplays();
  assert.deepEqual(screensLeftToWindows(pc('windows'), displays), [displays[1], displays[2]]);
  // Écran que la configuration n'a jamais vu.
  const known = pc('windows');
  known.screens = known.screens.filter((_, i) => i !== 2);
  assert.ok(screensLeftToWindows(known, displays).includes(displays[2]!));
});

test('playfield non reconnu : aucun écran n’est laissé à Windows, les rôles ne sont pas sûrs', () => {
  const displays = devPcDisplays();
  assert.deepEqual(screensLeftToWindows(pc('windows'), displays.slice(0, 3)), []);
  const none = pc('windows');
  none.roles = {};
  assert.deepEqual(screensLeftToWindows(none, displays), []);
});

test('une barre des tâches suit l’écran où elle est posée, à un pixel près', () => {
  const left = { x: 1920, y: 0, width: 1920, height: 1080 };
  const held = { x: 0, y: 0, width: 1920, height: 1080 };
  const screens = { all: [held, left], left: new Set([left]) };
  assert.equal(onScreenLeft({ x: 1920, y: 1032, width: 1920, height: 48 }, screens), true);
  assert.equal(onScreenLeft({ x: 0, y: 1032, width: 1920, height: 48 }, screens), false);
  assert.equal(onScreenLeft({ x: 1919, y: 0, width: 1921, height: 1080 }, screens), true);
  assert.equal(onScreenLeft(held, { all: [held, left], left: new Set() }), false);
});

test('le choix se change dans les deux sens, par le menu comme par l’étape « Écrans » de l’assistant', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-ecrans-libres-'));
  try {
    saveCabinet(dir, pc());
    const choose = (choice: 'black' | 'windows') => updateCabinetSet(dir, (s) => setUnusedScreens(s, s.active!, choice));
    choose('windows');
    assert.equal(loadCabinet(dir)!.unusedScreens, 'windows');
    choose('black');
    assert.equal('unusedScreens' in loadCabinet(dir)!, false, 'noir : le champ disparaît, il ne revient pas');

    const step = wizardStepInfo('ecrans');
    saveCabinet(dir, stepCabinet(loadCabinet(dir)!, withUnusedScreens(pc(), 'windows'), step));
    assert.equal(loadCabinet(dir)!.unusedScreens, 'windows');
    saveCabinet(dir, stepCabinet(loadCabinet(dir)!, pc(), step));
    assert.equal(loadCabinet(dir)!.unusedScreens, undefined);
    // Une autre étape ne touche pas au choix.
    saveCabinet(dir, withUnusedScreens(loadCabinet(dir)!, 'windows'));
    assert.equal(stepCabinet(loadCabinet(dir)!, pc(), wizardStepInfo('son')).unusedScreens, 'windows');
  } finally {
    removeTempDir(dir);
  }
});

test('ce que le menu et l’assistant en disent', () => {
  setLanguage('fr');
  const displays = devPcDisplays();
  assert.equal(screensWithoutRole(pc(), displays).length, 2);
  assert.match(unusedScreensSummary(pc('windows'), displays), /^Laisser à Windows · .+ et .+/);
  assert.match(unusedScreensSummary(pc(), [displays[0]!, displays[3]!]), /^Noir · tous les écrans branchés ont un rôle$/);
  assert.equal(unusedScreensLine('windows', 1), 'Écran sans rôle : laissé à Windows');
  assert.equal(unusedScreensLine('black', 2), '2 écrans sans rôle : noirs');
  // « Quitter sans enregistrer ? » nomme ce changement.
  assert.ok(cabinetChanges(pc(), withUnusedScreens(pc(), 'windows')).some((l) => l.includes('Laisser à Windows')));
});

test('gardien des écrans : ni voile, ni constat, ni barre masquée sur un écran laissé à Windows', () => {
  const guard = fs.readFileSync(path.join(REPO, 'app', 'src', 'screen-guard.ts'), 'utf8');
  const body = (name: string) => guard.slice(guard.indexOf(`function ${name}(`)).split(/\n\}\r?\n/)[0]!;
  for (const name of ['placeVeils', 'guardedScreens', 'checkScreens']) {
    assert.match(body(name), /heldDisplays\(\)/, `${name} : les écrans couverts seulement`);
    assert.doesNotMatch(body(name), /desktopDisplays\(\)/, name);
  }
  // Les barres à masquer passent toutes par heldTaskbars, début de partie et surveillance.
  assert.equal(body('hideTaskbars').match(/heldTaskbars\(\)/g)?.length, 2);
  assert.doesNotMatch(body('hideTaskbars'), /\btaskbarWindows\(\)/);
  // L'assistant garde tous les écrans ; le menu applique le choix sans relancer.
  assert.match(fs.readFileSync(path.join(REPO, 'app', 'src', 'main.ts'), 'utf8'), /guardScreens\(\{ wizard: wantsWizard/);
  assert.match(fs.readFileSync(path.join(REPO, 'app', 'src', 'frontend.ts'), 'utf8'), /unusedScreensChanged: refreshScreensLeft/);
});
