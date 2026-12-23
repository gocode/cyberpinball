// Grille du fronton (grillefronton.ts) : où elle se pose (jamais sur une zone, seulement avec la place
// de deux haut-parleurs autour du DMD), son réglage gardé, et ce que reçoit la fenêtre du fronton.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_FRONT_GRILLE,
  FRONT_GRILLE_BACK_COLORS,
  FRONT_GRILLE_BACK_COLOR_LABELS,
  FRONT_GRILLE_SHAPES,
  FRONT_GRILLE_TINTS,
  frontGrilleLayout,
  frontGrilleSummary,
  frontGrilleView,
  normalizeFrontGrille,
} from '../grillefronton';
import { DEFAULT_MENU_MEDIA_SETTINGS, normalizeMenuMediaSettings } from '../mediaview';
import type { ScreenSurface } from '../zones';

type Zone = { x: number; y: number; width: number; height: number };

/** Un fronton 1920 × 1080 : backglass en haut, DMD en bande dessous (borne à deux écrans). */
function fronton(dmd: Zone, backglass: Zone = { x: 0, y: 0, width: 1, height: 0.74 }, more: ScreenSurface['parts'] = [], size = { width: 1920, height: 1080 }) {
  return {
    display: { bounds: { x: 1920, y: 0, ...size } } as ScreenSurface['display'],
    parts: [{ role: 'backglass' as const, zone: backglass }, { role: 'dmd' as const, zone: dmd }, ...more],
  };
}

/** DMD 4:1 de 230 px de haut, centré, dans les 26 % du bas. */
const DMD: Zone = { x: (1920 - 920) / 2 / 1920, y: (1080 - 255) / 1080, width: 920 / 1920, height: 230 / 1080 };

test('grille du fronton : réglage par défaut, la maquette retenue', () => {
  // DMD seul par défaut : le plus lisible dans la bande (retour d'essai, 21/12/2026).
  assert.deepEqual(DEFAULT_FRONT_GRILLE, { on: true, shape: 'round', material: 'metal', backMaterial: 'brushed', backColor: 'natural', backglass: 'ratio', leds: 'ring', dmdMedia: 'dmd', dmdMargin: 'none', ledDensity: 'dense' });
  assert.deepEqual(DEFAULT_MENU_MEDIA_SETTINGS.frontGrille, DEFAULT_FRONT_GRILLE);
});

test('grille du fronton : un réglage abîmé revient au défaut, champ par champ', () => {
  assert.deepEqual(normalizeFrontGrille(undefined), DEFAULT_FRONT_GRILLE);
  assert.deepEqual(normalizeFrontGrille('rond'), DEFAULT_FRONT_GRILLE);
  assert.deepEqual(normalizeFrontGrille({ on: false, shape: 'oval', material: 'bois', backMaterial: 'carbon', backColor: 'slate-3', backglass: 'under', leds: 42, dmdMedia: 'fulldmd' }), {
    on: false,
    shape: 'oval',
    material: 'metal',
    backMaterial: 'carbon',
    backColor: 'slate-3',
    backglass: 'under',
    leds: 'ring',
    dmdMedia: 'fulldmd',
    dmdMargin: 'none',
    ledDensity: 'dense',
  });
  assert.equal(normalizeFrontGrille({ dmdMedia: 'video' }).dmdMedia, 'dmd');
  assert.equal(normalizeFrontGrille({ dmdMargin: 'large', ledDensity: 'max' }).dmdMargin, 'large');
  assert.equal(normalizeFrontGrille({ dmdMargin: 12, ledDensity: 'max' }).ledDensity, 'max');
  assert.equal(normalizeFrontGrille({ dmdMargin: 12, ledDensity: 'huge' }).dmdMargin, 'none');
  assert.deepEqual(normalizeFrontGrille({ backMaterial: 'bois', backColor: 'rose', backglass: 'cover' }), DEFAULT_FRONT_GRILLE);
  // Les six teintes vives d'avant le nuancier retrouvent la leur, en profondeur moyenne.
  assert.equal(normalizeFrontGrille({ backColor: 'teal' }).backColor, 'teal-2');
  assert.equal(normalizeFrontGrille({ backColor: 'red' }).backColor, 'brick-2');
  const saved = normalizeMenuMediaSettings({ frontGrille: { shape: 'slots', leds: 'matrix' } });
  assert.equal(saved.frontGrille.shape, 'slots');
  assert.equal(saved.frontGrille.leds, 'matrix');
  assert.equal(saved.frontGrille.on, true);
});

test('grille du fronton : l’ancien fond unique (phase 1) devient une matière et une couleur', () => {
  const of = (back: string) => {
    const s = normalizeFrontGrille({ back });
    return [s.backMaterial, s.backColor];
  };
  assert.deepEqual(of('black'), ['brushed', 'natural']);
  assert.deepEqual(of('carbon'), ['carbon', 'natural']);
  assert.deepEqual(of('colors'), ['lacquer', 'table']);
  // Un réglage récent l'emporte sur l'ancien champ resté dans le fichier.
  assert.equal(normalizeFrontGrille({ back: 'colors', backMaterial: 'carbon' }).backMaterial, 'carbon');
});

test('grille du fronton : la bande va du bas du backglass au bas de l’écran, autour du DMD', () => {
  const layout = frontGrilleLayout(fronton(DMD));
  assert.ok(layout);
  assert.equal(layout.band.x, 0);
  assert.equal(layout.band.width, 1);
  assert.ok(Math.abs(layout.band.y - 0.74) < 1e-9);
  assert.ok(Math.abs(layout.band.y + layout.band.height - 1) < 1e-9);
  assert.ok(layout.band.y <= DMD.y && DMD.y + DMD.height <= layout.band.y + layout.band.height);
  assert.deepEqual(layout.dmd, DMD);
});

test('grille du fronton : une bande bien plus haute que le DMD est ramenée autour de lui', () => {
  const small = { ...DMD, y: 0.85, height: 0.1, width: 0.4, x: 0.3 };
  const layout = frontGrilleLayout(fronton(small, { x: 0, y: 0, width: 1, height: 0.5 }));
  assert.ok(layout);
  assert.ok(Math.abs(layout.band.height - 0.16) < 1e-9);
  assert.ok(layout.band.y <= small.y && small.y + small.height <= layout.band.y + layout.band.height + 1e-9);
  assert.ok(layout.band.y >= 0.5);
});

test('grille du fronton : jamais sans la place de deux haut-parleurs', () => {
  // DMD sur toute la largeur : aucun noir de chaque côté.
  assert.equal(frontGrilleLayout(fronton({ x: 0, y: 0.74, width: 1, height: 0.26 })), undefined);
  // DMD collé à gauche : un seul côté libre.
  assert.equal(frontGrilleLayout(fronton({ ...DMD, x: 0.02 })), undefined);
  // Bande trop basse pour être lisible.
  assert.equal(frontGrilleLayout(fronton({ x: 0.4, y: 0.97, width: 0.2, height: 0.03 }, { x: 0, y: 0, width: 1, height: 0.96 })), undefined);
});

test('grille du fronton : seulement un fronton sans playfield, backglass au-dessus du DMD en bande', () => {
  // FullDMD (16:9) : son propre fond s'en charge (fulldmdbackdrop.ts).
  assert.equal(frontGrilleLayout(fronton({ x: 0.375, y: 0.74, width: 0.25, height: 0.26 })), undefined);
  // Playfield sur le même écran (borne à un écran, poste de bureau).
  assert.equal(frontGrilleLayout({ ...fronton(DMD), playfield: { x: 0, y: 0, width: 1, height: 1 } }), undefined);
  // Pas de backglass sur cet écran, ou DMD au-dessus de lui.
  assert.equal(frontGrilleLayout({ ...fronton(DMD), parts: [{ role: 'dmd', zone: DMD }] }), undefined);
  assert.equal(frontGrilleLayout(fronton({ ...DMD, y: 0.02 }, { x: 0, y: 0.3, width: 1, height: 0.7 })), undefined);
});

test('grille du fronton : jamais sur une autre zone (topper posé dans la bande)', () => {
  const topper = { role: 'topper' as const, zone: { x: 0, y: 0.8, width: 0.2, height: 0.2 } };
  assert.equal(frontGrilleLayout(fronton(DMD, undefined, [topper])), undefined);
  const above = { role: 'topper' as const, zone: { x: 0, y: 0, width: 0.2, height: 0.2 } };
  assert.ok(frontGrilleLayout(fronton(DMD, { x: 0.2, y: 0, width: 0.8, height: 0.74 }, [above])));
});

test('grille du fronton : la vue reprend le réglage et au plus trois couleurs ; masquée, rien', () => {
  const layout = frontGrilleLayout(fronton(DMD));
  const view = frontGrilleView(DEFAULT_FRONT_GRILLE, layout, ['#ff0000', '#00ff00', '#0000ff', '#ffffff']);
  assert.ok(view);
  assert.deepEqual(view.colors, ['#ff0000', '#00ff00', '#0000ff']);
  assert.equal(view.shape, 'round');
  assert.equal(view.backglass, 'ratio');
  assert.equal('on' in view, false);
  // Marge du DMD : le DMD réduit au centre de sa zone, proportions gardées ; sans marge, la zone telle quelle.
  assert.equal(view.dmdScale, 1);
  assert.deepEqual(view.dmd, layout!.dmd);
  const wide = frontGrilleView({ ...DEFAULT_FRONT_GRILLE, dmdMargin: 'large' }, layout, [])!;
  assert.ok(Math.abs(wide.dmdScale - 0.6) < 1e-9);
  const d = layout!.dmd;
  assert.ok(Math.abs(wide.dmd.width / wide.dmd.height - d.width / d.height) < 1e-9);
  assert.ok(Math.abs(wide.dmd.x + wide.dmd.width / 2 - (d.x + d.width / 2)) < 1e-9);
  assert.ok(Math.abs(wide.dmd.y + wide.dmd.height / 2 - (d.y + d.height / 2)) < 1e-9);
  assert.deepEqual(wide.band, layout!.band);
  // La teinte fixe arrive en #rrggbb ; naturelle et couleurs de la table gardent leur nom.
  assert.equal(frontGrilleView({ ...DEFAULT_FRONT_GRILLE, backColor: 'teal-2' }, layout, [])?.backColor, FRONT_GRILLE_TINTS['teal-2']);
  assert.equal(frontGrilleView({ ...DEFAULT_FRONT_GRILLE, backColor: 'black' }, layout, [])?.backColor, '#000000');
  for (const backColor of FRONT_GRILLE_BACK_COLORS) assert.match(frontGrilleView({ ...DEFAULT_FRONT_GRILLE, backColor }, layout, [])?.backColor ?? '', /^(natural|table|#[0-9a-f]{6})$/);
  assert.equal(frontGrilleView({ ...DEFAULT_FRONT_GRILLE, on: false }, layout, []), undefined);
  assert.equal(frontGrilleView(DEFAULT_FRONT_GRILLE, undefined, []), undefined);
});

test('grille du fronton : chaque forme a son résumé', () => {
  for (const shape of FRONT_GRILLE_SHAPES) assert.ok(frontGrilleSummary({ ...DEFAULT_FRONT_GRILLE, shape }).length > 0);
  assert.equal(frontGrilleSummary({ ...DEFAULT_FRONT_GRILLE, shape: 'flat', backMaterial: 'carbon', backColor: 'brick-2' }), 'panneau seul, carbone, brique sombre');
  assert.equal(frontGrilleSummary({ ...DEFAULT_FRONT_GRILLE, shape: 'flat' }), 'panneau seul, brossé vertical');
  assert.equal(frontGrilleSummary({ ...DEFAULT_FRONT_GRILLE, on: false }), 'masquée');
});

test('grille du fronton : le nuancier reste sombre et sourd, trois cases par teinte', () => {
  for (const [id, hex] of Object.entries(FRONT_GRILLE_TINTS)) {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    assert.ok(Math.max(...c) <= 0x50, `${id} trop clair`);
    assert.ok(Math.max(...c) - Math.min(...c) <= 0x36, `${id} trop saturé`);
  }
  assert.equal(FRONT_GRILLE_BACK_COLORS.length % 3, 0);
  for (const color of FRONT_GRILLE_BACK_COLORS) assert.ok(FRONT_GRILLE_BACK_COLOR_LABELS[color].length > 0);
});
