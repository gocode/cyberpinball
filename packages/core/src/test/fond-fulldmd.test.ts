// Fond FullDMD de Cyber Pinball (fulldmdbackdrop.ts) : quand il se dessine (jamais à la place du
// média FullDMD d'un joueur sans qu'il l'ait choisi), et ses couleurs, tirées de la table.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BACKDROP_BRAND_COLORS,
  BACKDROP_MAX_COLORS,
  DEFAULT_FULLDMD_BACKDROP,
  DEFAULT_FULLDMD_WORLD,
  FULLDMD_BACKDROP_MODES,
  FULLDMD_WORLDS,
  backdropPalette,
  backdropWorld,
  fullDmdBackdropShown,
} from '../fulldmdbackdrop';
import { DEFAULT_MENU_MEDIA_SETTINGS, normalizeMenuMediaSettings } from '../mediaview';
import { hexToRgb, hueDistance, rgbToOklch } from '../tabletint';

test('fond FullDMD : par défaut, seulement pour les tables sans média FullDMD', () => {
  assert.equal(DEFAULT_FULLDMD_BACKDROP, 'missing');
  assert.equal(DEFAULT_MENU_MEDIA_SETTINGS.fullDmdBackdrop, 'missing');
  assert.equal(fullDmdBackdropShown('missing', { fullDmd: true, media: false }), true, 'table sans média : le fond remplace le noir');
  assert.equal(fullDmdBackdropShown('missing', { fullDmd: true, media: true }), false, 'le média du joueur reste');
});

test('fond FullDMD : le média d’un joueur n’est remplacé que s’il a choisi « toutes les tables »', () => {
  for (const mode of FULLDMD_BACKDROP_MODES) {
    for (const editing of [false, true]) {
      const shown = fullDmdBackdropShown(mode, { fullDmd: true, media: true, editing });
      assert.equal(shown, mode === 'always' && !editing, `${mode}, réglage des points ${editing ? 'ouvert' : 'fermé'}`);
    }
  }
});

test('fond FullDMD : jamais hors d’un écran FullDMD, jamais quand il est éteint', () => {
  for (const mode of FULLDMD_BACKDROP_MODES) {
    for (const media of [false, true]) assert.equal(fullDmdBackdropShown(mode, { fullDmd: false, media }), false, `${mode}, DMD seul`);
  }
  assert.equal(fullDmdBackdropShown('off', { fullDmd: true, media: false }), false);
  // Sans média, le réglage des points garde le fond : il n'y a rien d'autre à montrer.
  assert.equal(fullDmdBackdropShown('missing', { fullDmd: true, media: false, editing: true }), true);
});

test('fond FullDMD : réglage lu de medias.json, valeur inconnue ramenée au défaut', () => {
  assert.equal(normalizeMenuMediaSettings({ fullDmdBackdrop: 'always' }).fullDmdBackdrop, 'always');
  assert.equal(normalizeMenuMediaSettings({ fullDmdBackdrop: 'off' }).fullDmdBackdrop, 'off');
  assert.equal(normalizeMenuMediaSettings({ fullDmdBackdrop: 'violet' }).fullDmdBackdrop, 'missing');
  assert.equal(normalizeMenuMediaSettings({}).fullDmdBackdrop, 'missing');
});

const hue = (hex: string) => rgbToOklch(...hexToRgb(hex))[2];
const lightness = (hex: string) => rgbToOklch(...hexToRgb(hex))[0];

test('fond FullDMD : les couleurs de la table, ramenées à une même clarté, au plus trois', () => {
  const palette = backdropPalette({ color: '#ff6a2b', leds: ['#ff6a2b', '#2f7bff', '#ffd23d', '#8a4dff'] });
  assert.equal(palette.length, BACKDROP_MAX_COLORS);
  assert.ok(hueDistance(hue(palette[0]!), hue('#ff6a2b')) < 6, 'la couleur dominante d’abord');
  assert.ok(hueDistance(hue(palette[1]!), hue('#2f7bff')) < 6);
  for (const c of palette) assert.ok(Math.abs(lightness(c) - 0.72) < 0.03, `${c} : clarté commune`);
});

test('fond FullDMD : teintes proches fondues, gris écartés', () => {
  const palette = backdropPalette({ leds: ['#2f7bff', '#3a80ff', '#808080', '#ffffff'] });
  // Un seul bleu : ses deux voisines l'accompagnent, le fond reste bleu.
  assert.equal(palette.length, 3);
  assert.ok(hueDistance(hue(palette[0]!), hue('#2f7bff')) < 6);
  for (const c of palette.slice(1)) assert.ok(hueDistance(hue(c), hue(palette[0]!)) > 30 && hueDistance(hue(c), hue(palette[0]!)) < 50);
});

test('fond FullDMD : rien de mesuré, la sarcelle et le vert de la marque', () => {
  assert.deepEqual(backdropPalette(undefined), [...BACKDROP_BRAND_COLORS]);
  assert.deepEqual(backdropPalette({ leds: ['#7f7f7f'] }), [...BACKDROP_BRAND_COLORS]);
  assert.deepEqual(backdropPalette({ color: 'pas une couleur' }), [...BACKDROP_BRAND_COLORS]);
});

test('fond FullDMD : un monde par thème VPS, chacun atteint', () => {
  const themes: Record<string, string[]> = {
    espace: ['Sci-Fi'],
    tempete: ['Horror', 'Licensed Theme'],
    abysses: ['Pirates'],
    vitesse: ['Sports', 'Basketball'],
    scene: ['Music', 'Rock'],
    lumieres: ['Gambling'],
    western: ['Western'],
    sortilege: ['Fantasy'],
    circuit: ['Robots'],
  };
  for (const world of FULLDMD_WORLDS) assert.equal(backdropWorld(themes[world]), world, `${themes[world]?.join(', ')}`);
});

test('fond FullDMD : le premier thème reconnu l’emporte, les mots entiers seulement', () => {
  assert.equal(backdropWorld(['Licensed Theme', 'Western', 'Music']), 'western');
  assert.equal(backdropWorld(['Carnival']), 'lumieres', 'carnival n’est pas « cars »');
  assert.equal(backdropWorld(['Seawitch']), DEFAULT_FULLDMD_WORLD, 'seawitch n’est ni « sea » ni « witch »');
});

test('fond FullDMD : sans thème reconnu, le titre ; sinon le circuit de Cyber Pinball', () => {
  assert.equal(backdropWorld([], 'Star Trek'), 'espace');
  assert.equal(backdropWorld(undefined, 'Pirates of the Caribbean'), 'abysses');
  assert.equal(backdropWorld(['Licensed Theme'], 'Theatre of Nothing'), DEFAULT_FULLDMD_WORLD);
  assert.equal(DEFAULT_FULLDMD_WORLD, 'circuit');
  // Le thème passe avant le titre.
  assert.equal(backdropWorld(['Fantasy'], 'Star Trek'), 'sortilege');
});