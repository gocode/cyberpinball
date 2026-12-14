// Position du DMD des tables Stern Spike (VPinSPA.Controller), Ghostbusters LE le 28 novembre 2026 :
// le contrôleur ouvre sa propre fenêtre DMD et lit sa place dans le registre de sa ROM ; le réglage
// « Position du DMD » (qui ne visait que le DMD de VPX) la laissait au milieu du backglass.
// Invariants : les valeurs dmd_* sont en pixels du bureau virtuel (coin de l'écran compris), la place
// de la table l'emporte sur la zone générale, masqué range la fenêtre hors des écrans, sans écran
// pour le DMD rien n'est écrit, le script donne la ROM, et le lancement appelle bien l'écriture.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dmdWindowHidden, type DmdPlace } from '../dmdplace';
import { scriptFacts } from '../doctor';
import type { Cabinet } from '../model';
import { spaDmdValues, spaExtraDmdWindows, spaRegistryKey, validRomName } from '../vpinspa-dmd';
import { devPcDisplays } from './fixtures';
import { frontendSource } from './frontend-source';

const displays = devPcDisplays();
const screens = displays.map((display, i) => ({ fingerprint: `fp${i}`, display }));
const rects = displays.map((d) => d.bounds);
// Écran 2 du PC de développement : décalé du coin du bureau (PLX2283HSU à droite).
const right = displays[3]!;

const cabinet = (over: Partial<Pick<Cabinet, 'roles' | 'zones'>> = {}): Pick<Cabinet, 'roles' | 'zones'> =>
  ({ roles: { dmd: 'fp3' }, zones: {}, ...over }) as Pick<Cabinet, 'roles' | 'zones'>;

const place = (over: Partial<DmdPlace> = {}): DmdPlace => ({ screen: 'fp3', zone: { x: 0.25, y: 0.5, width: 0.5, height: 0.25 }, at: '2026-11-28', ...over });

test('VPinSPA : place de la table en pixels du bureau virtuel, avec le coin de son écran', () => {
  const v = spaDmdValues(place(), cabinet(), screens)!;
  assert.equal(v.dmd_pos_x, right.bounds.x + Math.round(right.bounds.width * 0.25));
  assert.equal(v.dmd_pos_y, right.bounds.y + Math.round(right.bounds.height * 0.5));
  assert.equal(v.dmd_width, Math.round(right.bounds.width * 0.75) - Math.round(right.bounds.width * 0.25));
  assert.equal(v.dmd_height, Math.round(right.bounds.height * 0.75) - Math.round(right.bounds.height * 0.5));
  assert.deepEqual([v.dmd_only, v.dmd_title, v.dmd_border], [1, 0, 0], 'une fenêtre DMD seule, sans titre ni bordure');
  assert.equal(v.dmd_doublesize, 0, 'taille simple : dmd_doublesize=1 doublait la fenêtre (3840 × 1280 pour 1920 × 640, sur une borne réelle)');
});

test('VPinSPA : taille simple aussi quand le DMD est masqué ou sans place pour la table', () => {
  for (const v of [spaDmdValues(place({ hidden: true }), cabinet(), screens)!, spaDmdValues(undefined, cabinet(), screens)!]) {
    assert.equal(v.dmd_doublesize, 0);
  }
});

test('VPinSPA : un seul DMD, le ScoreView de VPX et le DMD virtuel de dmdext sont de trop', () => {
  // Relevé de la borne, Ghostbusters LE le 29/11/2026 (VPX 2916, VPinSPA dans DllHost 5200).
  const desk = [{ x: 0, y: 0, width: 3840, height: 2160 }, { x: 3840, y: 0, width: 1920, height: 1080 }, { x: 5760, y: 0, width: 1920, height: 1080 }];
  const w = (pid: number, title: string, x: number, y: number, width: number, height: number, visible = true) => ({ pid, title, visible, rect: { x, y, width, height } });
  const windows = [
    w(5200, 'Virtual DMD', 5828, 322, 1788, 436),
    w(5200, 'Ghostbusters LE', 3840, 220, 1920, 640),
    w(2916, 'Visual Pinball Player', 0, 0, 3840, 2160),
    w(2916, 'Visual Pinball Score View', 3840, 220, 1920, 640),
    w(2916, 'Visual Pinball Backglass', 5760, 0, 1920, 1080),
    w(9999, 'Visual Pinball Score View', 3840, 220, 1920, 640),
  ];
  assert.deepEqual(spaExtraDmdWindows(windows, 2916, desk).map((x) => `${x.pid}:${x.title}`), ['5200:Virtual DMD', '2916:Visual Pinball Score View']);
  // Rangées hors des écrans, ou cachées : plus rien à faire (pas de déplacement à chaque tour).
  const parked = [w(5200, 'Virtual DMD', -2300, 0, 1788, 436), w(2916, 'Visual Pinball Score View', 3840, 220, 1920, 640, false)];
  assert.deepEqual(spaExtraDmdWindows(parked, 2916, desk), []);
});

test('VPinSPA : le lancement range les DMD en trop des tables VPinSPA', () => {
  const source = frontendSource();
  assert.match(source, /watchHiddenDmd\(\{[^}]*spa: true/);
});

test('VPinSPA : sans place pour la table, la zone DMD de la configuration', () => {
  const v = spaDmdValues(undefined, cabinet({ zones: { dmd: { x: 0, y: 0, width: 1, height: 1 } } as Cabinet['zones'] }), screens)!;
  assert.deepEqual([v.dmd_pos_x, v.dmd_pos_y, v.dmd_width, v.dmd_height], [right.bounds.x, right.bounds.y, right.bounds.width, right.bounds.height]);
});

test('VPinSPA : DMD masqué, la fenêtre est rangée hors de tous les écrans', () => {
  const v = spaDmdValues(place({ hidden: true }), cabinet(), screens)!;
  assert.ok(dmdWindowHidden(rects, { x: v.dmd_pos_x, y: v.dmd_pos_y, width: v.dmd_width, height: v.dmd_height }));
});

test('VPinSPA : écran de la place ou du DMD absent, aucune valeur (le registre reste intact)', () => {
  assert.equal(spaDmdValues(place({ screen: 'absent' }), cabinet(), screens), undefined);
  assert.equal(spaDmdValues(undefined, cabinet({ roles: {} as Cabinet['roles'] }), screens), undefined, 'aucun écran pour le DMD');
});

test('VPinSPA : clé de registre de la ROM, nom refusé s\'il sort de la clé', () => {
  assert.equal(spaRegistryKey('spagb_100'), 'Software\\Freeware\\Visual PinMame\\spagb_100');
  assert.ok(validRomName('spagb_100'));
  assert.ok(!validRomName('..\\globals') && !validRomName('') && !validRomName(undefined));
});

test('VPinSPA : le script donne la ROM, un script sans VPinSPA n\'a pas ce fait', () => {
  const spa = scriptFacts('Const cGameName = "spagb_100"\r\nSet Controller = CreateObject("VPinSPA.Controller")\r\nController.GameName = cGameName\r\n');
  assert.deepEqual(spa.spa, { rom: 'spagb_100' });
  assert.equal(scriptFacts('Set Controller = CreateObject("VPinMAME.Controller")\r\nController.GameName = "t2_l8"\r\n').spa, undefined);
});

test('VPinSPA : le lancement écrit la place du DMD pour les tables VPinSPA', () => {
  const source = frontendSource();
  assert.match(source, /\.spa;[\s\S]{0,2500}prepareSpaDmdPlace\(table, spa, context\)/);
});
