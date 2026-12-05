// Écran tourné d'un quart de tour (displaygeometry.ts) : taille de l'image après rotation, incohérences
// signalées, modèles abîmés réparés, fenêtres de partie à la bonne taille.
//
// Cas d'origine (rapports de joueurs, décembre 2026) : playfield 4K tourné dans Windows, décrit
// 3840 × 2160 alors que l'écran voisin est en x = 2160 : Pinball FX reposé en paysage, débordant sur
// les écrans voisins ; Pinball FX3 conseillé de travers après un passage de Windows en portrait.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { desktopBounds, displayGeometryProblems, repairScreenGeometry } from '../displaygeometry';
import { fingerprintOf, toPhysicalScreen } from '../fingerprint';
import { surfaceRoleRects } from '../gamescreens';
import { rotatedDisplay } from '../layout';
import type { Cabinet, FlipperEdge, ObservedDisplay, RoleId, Rotation } from '../model';
import { parseSimulatedDisplays } from '../offscreen';
import { pinballFx3CabinetOrientation } from '../pinballfx3-cabinet';
import { loadCabinet, saveCabinet, selectConfiguration } from '../store';
import { screenSurfaces } from '../zones';
import { REPO_ROOT } from './i18n-scan';

const FIXTURE = path.join(REPO_ROOT, 'packages', 'core', 'ecrans-simules', 'borne-portrait.json');
const screens = () => parseSimulatedDisplays(JSON.parse(fs.readFileSync(FIXTURE, 'utf8')), FIXTURE);
const ROTATIONS: Rotation[] = [0, 90, 180, 270];
const ROLE_ORDER: RoleId[] = ['playfield', 'backglass', 'dmd'];

/** Ce que rendait la lecture fautive : la définition d'avant rotation, à la même place. */
function unrotated(d: ObservedDisplay): ObservedDisplay {
  return d.rotation % 180 === 0 ? d : { ...d, bounds: { ...d.bounds, width: d.bounds.height, height: d.bounds.width } };
}

/** De 1 à 4 dalles 16:9 côte à côte, chacune à la rotation donnée, décrites juste. */
function desk(rotations: Rotation[]): ObservedDisplay[] {
  const [base] = screens();
  let x = 0;
  return rotations.map((rotation, i) => {
    const flat = { ...base!, rotation: 0 as Rotation, bounds: { x: 0, y: 0, width: 1920, height: 1080 } };
    const turned = rotatedDisplay(flat, rotation);
    const d = { ...turned, gdiName: `\\\\.\\DISPLAY${i + 1}`, devicePath: `\\\\?\\DISPLAY#TST${i}#1&2&0&UID${i}#{e6f07b5f}`, primary: i === 0, bounds: { ...turned.bounds, x } };
    x += d.bounds.width;
    return d;
  });
}

function cabinetOf(displays: ObservedDisplay[], flipperEdge: FlipperEdge = 'bottom'): Cabinet {
  const roles = Object.fromEntries(displays.slice(0, 3).map((d, i) => [ROLE_ORDER[i]!, fingerprintOf(d).key]));
  return { version: 1, screens: displays.map(toPhysicalScreen), roles, playfield: { flipperEdge }, updatedAt: '2026-12-01T00:00:00.000Z' } as Cabinet;
}

test('la taille de l’image vient du mode en cours de Windows, la place de la configuration d’affichage', () => {
  const source = { x: -2160, y: 40, width: 3840, height: 2160 };
  assert.deepEqual(desktopBounds(source, { width: 2160, height: 3840 }), { x: -2160, y: 40, width: 2160, height: 3840 });
  assert.deepEqual(desktopBounds(source, undefined), source, 'mode illisible : configuration gardée');
  assert.deepEqual(desktopBounds(source, { width: 0, height: 0 }), source);
  const code = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'win-displays', 'src', 'index.ts'), 'utf8');
  assert.match(code, /const bounds = desktopBounds\(source, displayResolution\(gdiName\)\);/, 'probeDisplays passe par là');
});

test('toute rotation, de 1 à 4 écrans : la lecture juste ne signale rien, la lecture fautive est signalée', () => {
  let cases = 0;
  const combos = (n: number): Rotation[][] => (n === 0 ? [[]] : combos(n - 1).flatMap((c) => ROTATIONS.map((r) => [...c, r])));
  for (let n = 1; n <= 4; n++) {
    for (const rotations of combos(n)) {
      const right = desk(rotations);
      assert.deepEqual(displayGeometryProblems(right), [], rotations.join(','));
      const wrong = right.map(unrotated);
      assert.deepEqual(wrong.map((d, i) => desktopBounds(d.bounds, right[i]!.bounds)), right.map((d) => d.bounds));
      if (rotations.some((r) => r % 180 !== 0)) assert.ok(displayGeometryProblems(wrong).length > 0, rotations.join(','));
      cases++;
    }
  }
  assert.equal(cases, 4 + 16 + 64 + 256);
});

test('écrans dupliqués ou dalle sans taille annoncée : rien à signaler', () => {
  const [a] = desk([0]);
  assert.deepEqual(displayGeometryProblems([a!, { ...a!, gdiName: `\\\\.\\DISPLAY9` }]), []);
  const [b] = desk([90]);
  assert.deepEqual(displayGeometryProblems([unrotated({ ...b!, edid: undefined })]), []);
});

test('borne au playfield en portrait (écrans simulés) : la fenêtre de la partie reçoit 2160 × 3840, sans déborder', () => {
  const observed = screens();
  assert.deepEqual(displayGeometryProblems(observed), []);
  const rects = surfaceRoleRects(screenSurfaces({ playfield: observed[0], backglass: observed[1], dmd: observed[2] }));
  const playfield = rects.find((r) => r.role === 'playfield')!.rect;
  assert.deepEqual(playfield, { x: 0, y: 0, width: 2160, height: 3840 });
  const app = require(path.join(REPO_ROOT, 'app', 'dist', 'pinballfx-playfield.js')) as {
    placePinballFxPlayfield(screen: object, windows: () => object[], set: () => boolean): object | undefined;
  };
  const game = { title: 'PinballFX', className: 'UnrealWindow', visible: true, minimized: false, pid: 1, rect: { x: 0, y: 0, width: 3840, height: 2160 } };
  assert.deepEqual(app.placePinballFxPlayfield(playfield, () => [game], () => true), playfield);
});

test('modèle enregistré avec la taille d’avant rotation : remis à l’endroit à la reconnaissance, une seule fois', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-geometrie-'));
  try {
    const observed = screens();
    saveCabinet(home, cabinetOf(observed.map(unrotated)));
    const first = selectConfiguration(home, observed)!;
    assert.equal(first.repaired?.length, 1, 'seul le playfield est au quart de tour');
    const saved = loadCabinet(home)!.screens[0]!;
    assert.deepEqual([saved.widthPx, saved.heightPx], [2160, 3840]);
    assert.deepEqual(saved.lastSeen!.bounds, observed[0]!.bounds);
    assert.match(saved.label, /\(2160 × 3840\)$/);
    assert.equal(saved.fingerprint, fingerprintOf(observed[0]!).key);
    assert.equal(selectConfiguration(home, observed)!.repaired, undefined);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('modèle juste : rien ne change, quel que soit le sens de Windows depuis, dalle portrait d’origine comprise', () => {
  for (const saved of ROTATIONS) {
    for (const now of ROTATIONS) {
      const [then] = desk([saved]);
      const [today] = desk([now]);
      const set = { version: 2 as const, active: 'a', configurations: [{ ...cabinetOf([then!]), id: 'a', name: 'Borne' }] };
      assert.equal(repairScreenGeometry(set as never, [today!]), undefined, `${saved} → ${now}`);
    }
  }
  // Dalle portrait d'origine : paysage une fois tournée d'un quart de tour, et c'est juste.
  const [flat] = desk([0]);
  const native = { ...flat!, rotation: 90 as Rotation, bounds: { x: 0, y: 0, width: 1920, height: 1080 } };
  const set = { version: 2 as const, active: 'a', configurations: [{ ...cabinetOf([native]), id: 'a', name: 'Borne' }] };
  assert.equal(repairScreenGeometry(set as never, [native]), undefined);
});

test('Pinball FX3 : l’orientation conseillée suit Windows, même tourné après la configuration de la borne', () => {
  // Configurée en paysage, flippers à droite de l'image ; Windows passé ensuite en portrait : flippers en bas.
  const [then] = desk([0]);
  const [now] = desk([90]);
  assert.equal(pinballFx3CabinetOrientation(cabinetOf([then!], 'right'), [now!], undefined), 0);
  assert.equal(pinballFx3CabinetOrientation(cabinetOf([then!], 'right'), [then!], undefined), 270);
  // PinCab de l'essai : écran tourné à 180° pour VPX, Windows en paysage (origine 0), 90° juste.
  const [turned] = desk([180]);
  const pincab = cabinetOf([turned!], 'right');
  pincab.playfield!.windowsRotation = 180;
  assert.equal(pinballFx3CabinetOrientation(pincab, [turned!], 0), 90);
  assert.equal(pinballFx3CabinetOrientation(pincab, [], 0), 90, 'playfield débranché : d’après le modèle');
});
