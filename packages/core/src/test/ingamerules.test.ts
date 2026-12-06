import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { DEFAULT_BUTTONS, joystickCode, vpxInputSettings } from '../buttons';
import { dmdMenuKey, dmdMenuPanel, startDmdMenu, type DmdMenuHost } from '../dmdplace';
import {
  CreditHold,
  inGameRulesAct,
  inGameRulesHelp,
  inGameRulesKey,
  inGameRulesKeys,
  ownRulesButton,
  PressEdge,
  readRulesPlace,
  rulesShortcutPhrase,
  RULES_HOLD_MS,
  RULES_PLACE_FILE,
  saveRulesPlace,
  shownRulesPlace,
  startInGameRules,
  withHeadsetRulesButton,
} from '../ingamerules';
import { IniDocument } from '../ini';
import type { CabinetButtons } from '../model';
import { applyVpxSettings } from '../vpx';
import { devPcDisplays } from './fixtures';

const both = { playfield: true, backglass: true };
const keys = inGameRulesKeys(undefined);
const K = {
  left: DEFAULT_BUTTONS.leftFlipper!,
  right: DEFAULT_BUTTONS.rightFlipper!,
  magnaLeft: DEFAULT_BUTTONS.leftMagna!,
  magnaRight: DEFAULT_BUTTONS.rightMagna!,
  plunger: DEFAULT_BUTTONS.plunger!,
  start: DEFAULT_BUTTONS.start!,
  exit: DEFAULT_BUTTONS.exit!,
};

test('règles en partie : les flippers choisissent l’écran, les MagnaSave la page, Start et Exit referment', () => {
  const s = startInGameRules('backglass');
  const press = (code: string, pages = 3, screens = both) => inGameRulesKey(s, keys, screens, pages, { code });
  assert.equal(press(K.left), 'place');
  assert.equal(s.wanted, 'playfield');
  // Déjà là : rien à retenir.
  assert.equal(press(K.left), 'handled');
  assert.equal(press(K.right), 'place');
  assert.equal(s.wanted, 'backglass');
  // Les MagnaSave s'arrêtent aux bouts, le lanceur fait le tour.
  press(K.magnaLeft);
  assert.equal(s.page, 0);
  press(K.magnaRight);
  press(K.magnaRight);
  press(K.magnaRight);
  assert.equal(s.page, 2);
  press(K.plunger);
  assert.equal(s.page, 0);
  assert.equal(press(K.start), 'close');
  assert.equal(press(K.exit), 'close');
  assert.equal(press('KeyQ'), 'unhandled');
  // Un bouton tenu ne répète rien : Start qui a ouvert les règles ne les referme pas.
  assert.equal(inGameRulesKey(s, keys, both, 3, { code: K.start, isAutoRepeat: true }), 'handled');
  inGameRulesKey(s, keys, both, 3, { code: K.magnaRight, isAutoRepeat: true });
  assert.equal(s.page, 0);
});

test('règles en partie : tir par tir, le lanceur regarde les tirs un à un puis passe à la page suivante', () => {
  const s = startInGameRules('backglass');
  const plunger = () => inGameRulesKey(s, keys, both, 3, { code: K.plunger }, 2);
  assert.equal(plunger(), 'handled');
  assert.deepEqual([s.page, s.shot], [0, 1]);
  plunger();
  assert.deepEqual([s.page, s.shot], [0, 2]);
  plunger();
  assert.deepEqual([s.page, s.shot], [1, 0], 'après le dernier tir : la page suivante, entière');
  // Une page sans tir à regarder : le lanceur tourne les pages comme avant, jusqu'à la première.
  inGameRulesKey(s, keys, both, 3, { code: K.plunger }, 0);
  inGameRulesKey(s, keys, both, 3, { code: K.plunger }, 0);
  assert.deepEqual([s.page, s.shot], [0, 0]);
  // Les MagnaSave tournent les pages sans passer par les tirs, et ramènent à la page entière, même au bout.
  s.shot = 2;
  inGameRulesKey(s, keys, both, 3, { code: K.magnaLeft }, 2);
  assert.deepEqual([s.page, s.shot], [0, 0]);
  s.shot = 1;
  inGameRulesKey(s, keys, both, 3, { code: K.magnaRight }, 2);
  assert.deepEqual([s.page, s.shot], [1, 0]);
  // Les flippers changent l'écran sans quitter le tir regardé ; un tir en trop (page qui a changé) est ramené.
  s.shot = 2;
  assert.equal(inGameRulesKey(s, keys, both, 3, { code: K.left }, 2), 'place');
  assert.equal(s.shot, 2);
  s.shot = 4;
  inGameRulesAct(s, 'playfield', both, 3, 1);
  assert.equal(s.shot, 1);
  // Un tir seul sur une page unique : tir, puis retour à la page entière.
  const one = startInGameRules('backglass');
  inGameRulesAct(one, 'loop', both, 1, 1);
  assert.equal(one.shot, 1);
  inGameRulesAct(one, 'loop', both, 1, 1);
  assert.deepEqual([one.page, one.shot], [0, 0]);
});

test('règles en partie : le bas de page annonce le lanceur et ses tirs', () => {
  const help = (k: typeof keys, pages: number, shots: number) => inGameRulesHelp(k, both, pages, shots).map((h) => `${h.button} : ${h.action}`);
  assert.ok(help(keys, 3, 2).includes('Lanceur : tir, puis page suivante'));
  assert.ok(help(keys, 1, 2).includes('Lanceur : tir suivant'));
  assert.ok(!help(keys, 3, 0).some((l) => l.startsWith('Lanceur')), 'avec ses MagnaSave, sans tir : pas de ligne pour le lanceur');
  const { leftMagna: _l, rightMagna: _r, ...bare } = DEFAULT_BUTTONS as CabinetButtons;
  const alone = inGameRulesKeys(bare);
  assert.equal(help(alone, 3, 2).filter((l) => l.startsWith('Lanceur')).length, 1, 'une seule ligne pour le lanceur');
  assert.ok(help(alone, 3, 0).includes('Lanceur : page suivante'));
});

test('règles en partie : une page disparue (recherche finie) ramène dans les pages', () => {
  const s = startInGameRules('backglass');
  s.page = 7;
  inGameRulesKey(s, keys, both, 2, { code: K.magnaLeft });
  assert.equal(s.page, 0);
  inGameRulesKey(s, keys, both, 0, { code: K.plunger });
  assert.equal(s.page, 0);
});

test('règles en partie : sans backglass, le plateau, et le choix retenu reste', () => {
  const only = { playfield: true, backglass: false };
  const s = startInGameRules('backglass');
  assert.equal(shownRulesPlace(s.wanted, only), 'playfield');
  assert.equal(inGameRulesKey(s, keys, only, 3, { code: K.right }), 'handled');
  assert.equal(inGameRulesKey(s, keys, only, 3, { code: K.left }), 'handled');
  assert.equal(s.wanted, 'backglass');
  assert.deepEqual(inGameRulesHelp(keys, only, 1).map((h) => h.action), ['reprendre la partie']);
});

test('règles en partie : le bas de page annonce les boutons que la borne a', () => {
  assert.deepEqual(inGameRulesHelp(keys, both, 3).map((h) => h.action), ['sur le plateau', 'sur le backglass', 'page précédente', 'page suivante', 'reprendre la partie']);
  const { leftMagna: _l, rightMagna: _r, ...bare } = DEFAULT_BUTTONS as CabinetButtons;
  const help = inGameRulesHelp(inGameRulesKeys(bare), both, 3);
  assert.deepEqual(help.map((h) => h.action), ['sur le plateau', 'sur le backglass', 'page suivante', 'reprendre la partie']);
  assert.equal(help[2]!.button, 'Lanceur');
});

test('règles en partie : l’écran choisi est retenu, le backglass la première fois', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'regles-'));
  try {
    assert.equal(readRulesPlace(dir), 'backglass');
    saveRulesPlace(dir, 'playfield');
    assert.equal(readRulesPlace(dir), 'playfield');
    fs.writeFileSync(path.join(dir, RULES_PLACE_FILE), '{');
    assert.equal(readRulesPlace(dir), 'backglass');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('règles en partie : Crédit maintenu une seconde, une fois par appui, jamais avec Start', () => {
  const h = new CreditHold();
  assert.equal(h.update(true, false, 0), false);
  assert.equal(h.update(true, false, RULES_HOLD_MS - 1), false);
  assert.equal(h.update(true, false, RULES_HOLD_MS), true);
  assert.equal(h.update(true, false, 5000), false, 'tenu toujours : pas de seconde ouverture');
  h.update(false, false, 5001);
  // Pièce brève : un crédit de plus, rien d'ouvert.
  h.update(true, false, 6000);
  assert.equal(h.update(false, false, 6200), false);
  // Crédit et Start (combinaison du menu sur certaines bornes) : annulé jusqu'au relâchement.
  h.update(true, false, 7000);
  h.update(true, true, 7100);
  assert.equal(h.update(true, false, 9000), false);
  h.update(false, false, 9100);
  h.update(true, false, 9200);
  assert.equal(h.update(true, false, 9200 + RULES_HOLD_MS), true);
  // Crédit déjà tenu à la fermeture : il faut le relâcher.
  h.waitRelease();
  assert.equal(h.update(true, false, 20_000), false);
  assert.equal(rulesShortcutPhrase(undefined, false), 'Crédit maintenu 1 s');
  assert.equal(rulesShortcutPhrase({ ...DEFAULT_BUTTONS, showRules: 'KeyK' }, true), 'le bouton Règles');
});

test('règles en partie : le bouton « Afficher les règles » ouvre et referme, une fois par appui', () => {
  const press = new PressEdge();
  assert.equal(press.update(true), false, 'déjà tenu au lancement de la partie');
  assert.equal(press.update(false), false);
  assert.equal(press.update(true), true);
  assert.equal(press.update(true), false, 'tenu');
  // Règles refermées par ce même bouton, encore enfoncé : elles ne se rouvrent pas.
  press.waitRelease();
  assert.equal(press.update(true), false);
  press.update(false);
  assert.equal(press.update(true), true);

  const buttons: CabinetButtons = { ...DEFAULT_BUTTONS, showRules: 'KeyK' };
  const keys = inGameRulesKeys(buttons);
  assert.equal(inGameRulesKey(startInGameRules('backglass'), keys, both, 3, { code: 'KeyK' }), 'close');
  assert.equal(inGameRulesHelp(keys, both, 1).at(-1)!.button, 'Règles / Start / Exit');
});

test('règles en partie : sur les écrans VPX ne reçoit pas le bouton, dans le casque il le garde', () => {
  const joy = joystickCode(`SDLJoy_${'0'.repeat(32)}_1`, 5);
  for (const code of ['KeyK', joy]) {
    const buttons: CabinetButtons = { ...DEFAULT_BUTTONS, showRules: code };
    // INI d'avant : VPX avait le bouton.
    const before = withHeadsetRulesButton('[Input]\n', buttons);
    assert.equal(ownRulesButton(buttons, before), undefined, `${code} : VPX l’a, nos règles ne s’ouvrent pas avec`);
    const doc = IniDocument.parse(before);
    const old = doc.get('Input', 'Mapping.ShowRules')!;
    applyVpxSettings(doc, vpxInputSettings(buttons, doc, { 'Input.Mapping.ShowRules': old }).settings);
    assert.equal(doc.get('Input', 'Mapping.ShowRules'), 'Key;0', code);
    const screens = doc.toString();
    assert.equal(ownRulesButton(buttons, screens), code);
    const headset = IniDocument.parse(withHeadsetRulesButton(screens, buttons));
    assert.equal(headset.get('Input', 'Mapping.ShowRules'), old, `${code} : rendu à VPX dans le casque`);
  }
  // Un autre raccourci ajouté dans VPX à sa page reste, et ne gêne pas le bouton de la borne.
  const other = joystickCode(`SDLJoy_${'0'.repeat(32)}_1`, 9);
  const doc = IniDocument.parse(`[Input]\nMapping.ShowRules = ${other}\n`);
  const buttons: CabinetButtons = { ...DEFAULT_BUTTONS, showRules: 'KeyK' };
  applyVpxSettings(doc, vpxInputSettings(buttons, doc, {}).settings);
  assert.ok(doc.get('Input', 'Mapping.ShowRules')!.includes(other));
  assert.equal(ownRulesButton(buttons, doc.toString()), 'KeyK');
  assert.equal(ownRulesButton(DEFAULT_BUTTONS, '[Input]\n'), undefined, 'pas de bouton des règles');
  assert.equal(withHeadsetRulesButton('[Input]\n', DEFAULT_BUTTONS), '[Input]\n');
});

test('menu en partie : la ligne « Règles du jeu », seulement quand les règles se lisent, demande avant d’oublier un réglage', () => {
  const displays = devPcDisplays();
  const host = (over: Partial<DmdMenuHost> = {}): DmdMenuHost => ({
    screens: [{ fingerprint: 'fp0', label: '1', bounds: displays[1]!.bounds }],
    keys: { previous: ['ShiftLeft'], next: ['ShiftRight'], confirm: ['Digit1'], exit: ['Escape'], up: ['ControlLeft'], down: ['ControlRight'] },
    table: 'Medieval Madness',
    configuration: 'Borne',
    ownPlace: false,
    live: true,
    ...over,
  });
  const lines = (h: DmdMenuHost) => dmdMenuPanel(h, startDmdMenu({ screen: 0, zone: { x: 0.3, y: 0.4, width: 0.4, height: 0.1 }, hidden: false }), (c) => c[0]!).sections.flatMap((x) => x.items);
  assert.ok(!lines(host()).some((l) => l.label === 'Règles du jeu'));
  const h = host({ rules: 'ou Crédit maintenu 1 s' });
  const line = lines(h).find((l) => l.label === 'Règles du jeu')!;
  assert.equal(line.value, 'ou Crédit maintenu 1 s');
  const s = startDmdMenu({ screen: 0, zone: { x: 0.3, y: 0.4, width: 0.4, height: 0.1 }, hidden: false });
  s.item = line.index;
  assert.deepEqual(dmdMenuKey(h, s, { code: 'Digit1' }), { rules: true, discard: false });
  // DMD déplacé sans enregistrer (dans son sous-menu, puis retour à la page principale) : la question, puis les règles.
  s.spot = { ...s.spot, zone: { ...s.spot.zone, x: s.spot.zone.x + 0.05 } };
  assert.equal(dmdMenuKey(h, s, { code: 'Digit1' }), 'handled');
  assert.ok(s.leaving);
  assert.deepEqual(dmdMenuKey(h, s, { code: 'Digit1' }), { save: true, then: 'rules' });
});

test('règles en partie : ni commandes, ni vidéo, ni demande de fiche parmi les pages', () => {
  // Type décrit ici : importer app/src depuis core compilerait l'appli deux fois.
  const { inGameRulesPages } = require(path.join(__dirname, '..', '..', '..', '..', 'app', 'dist', 'in-game-rules.js')) as {
    inGameRulesPages(pages: { kind: string; page?: { kind: string } }[]): { kind: string }[];
  };
  const pages = [{ kind: 'guide' }, { kind: 'request' }, { kind: 'text' }, { kind: 'media', page: { kind: 'image' } }, { kind: 'media', page: { kind: 'video' } }, { kind: 'video' }, { kind: 'controls' }];
  assert.deepEqual(inGameRulesPages(pages).map((p) => p.kind), ['guide', 'text', 'media']);
});

// Les pages (rules-page.css, guide.css) servent au livret et en partie : le livret les dessine avec les
// marges intérieures comprises dans les dimensions ; sans la même règle, le guide débordait en partie.
test('règles en partie : les pages se mesurent comme dans le livret', () => {
  const css = (name: string) => fs.readFileSync(path.join(__dirname, '..', '..', '..', '..', 'app', 'renderer', name), 'utf8');
  assert.match(css('frontend.css'), /^\* \{\s*box-sizing: border-box;/m);
  assert.match(css('in-game-rules.css'), /^\.rules \* \{\s*box-sizing: border-box;/m);
});
