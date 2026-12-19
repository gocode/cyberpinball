import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toPhysicalScreen } from '../fingerprint';
import {
  ADVANCED_BUTTONS,
  VPX_ACTIONS_WITHOUT_KEY,
  VPX_VOLUME_ACTIONS,
  BUTTONS,
  buttonInfo,
  buttonKeys,
  buttonProblems,
  buttonsToTry,
  DEFAULT_BUTTONS,
  isInputKey,
  joystickButton,
  joystickCode,
  joystickDeviceIds,
  joysticksInVpxLog,
  joysticksUnseenByVpx,
  withDefaultButtons,
  describeMapping,
  gameKeys,
  displayKeys,
  keyLabel,
  navigationKeys,
  recordButton,
  recordKey,
  takenNotice,
  refusedKey,
  refusedNavigationKey,
  defaultNavigation,
  gameFromNavigation,
  gameKeysTakenByNavigation,
  altGrPhantomControl,
  ALTGR_PHANTOM_MS,
  interfaceKeys,
  collectionKeys,
  zoneSwitchKeys,
  INTERFACE_KEYS,
  GAME_KEYS,
  keysToTry,
  NAVIGATION,
  navigationButtons,
  navigationProblems,
  type SetKeys,
  sdlScancode,
  vpxInputSettings,
  vpxMenuKeys,
  vpxPovKeys,
  windowsVk,
  VPX_INPUT_DEFAULTS,
  withKeyboardKeys,
  withoutButtonKeys,
  inGameMenuButtons,
  inGameMenuChords,
  inGameMenuPhrase,
  magnasInDoubt,
} from '../buttons';
import { inGameHintText } from '../in-game-hint';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { IniDocument } from '../ini';
import { loadCabinet, saveCabinet } from '../store';
import type { ButtonId, Cabinet, CabinetButtons, NavigationButtons } from '../model';
import { keepManualEdits, planVpxSync } from '../sync';
import { isOwned, vpxOwnedKeys } from '../vpx-settings';
import { devPcDisplays, emptyCabinet } from './fixtures';
import { frontendSource } from './frontend-source';
import { REPO_ROOT } from './i18n-scan';

/** Extrait de [Input] tel que VPX 10.8.1 l'écrit au premier lancement : toutes les clés vides. */
const VPX_FIRST_RUN = [
  '[Input]',
  'Devices = Key',
  'Device.Key.Type = 1',
  'Mapping.LeftFlipper = ',
  'Mapping.RightFlipper = ',
  'Mapping.Start = ',
  'Mapping.Pause = ',
  'Mapping.Debugger = ',
  '',
].join('\r\n');

function cabinetWith(buttons?: CabinetButtons): Cabinet {
  const displays = devPcDisplays();
  const cabinet = emptyCabinet();
  cabinet.screens = displays.map(toPhysicalScreen);
  cabinet.roles = { playfield: cabinet.screens[3]!.fingerprint };
  if (buttons) cabinet.buttons = buttons;
  return cabinet;
}

const input = (ini: string, action: string) => IniDocument.parse(ini).get('Input', `Mapping.${action}`);

test('les touches par défaut des boutons sont celles de VPX', () => {
  for (const b of BUTTONS) {
    for (const action of b.vpx) {
      // Menu de VPX : flippers et MagnaSave y sont croisés à dessein (UIUp et UIDown aux flippers).
      if (action.startsWith('UI')) continue;
      // Bouton avancé : sans touche d'encodeur ; son action a la touche de VPX, ou aucune (ShowRules).
      if (b.advanced) {
        assert.ok(action in VPX_INPUT_DEFAULTS || VPX_ACTIONS_WITHOUT_KEY.includes(action), `${b.label} -> ${action} : action de VPX connue`);
        continue;
      }
      assert.equal(VPX_INPUT_DEFAULTS[action], sdlScancode(b.default!), `${b.label} -> ${action}`);
    }
  }
  // Valeurs de SDL_scancode.h : usages HID du clavier.
  assert.equal(sdlScancode('KeyA'), 4);
  assert.equal(sdlScancode('Digit1'), 30);
  assert.equal(sdlScancode('Digit0'), 39);
  assert.equal(sdlScancode('Enter'), 40);
  assert.equal(sdlScancode('F12'), 69);
  assert.equal(sdlScancode('F13'), 104);
  assert.equal(sdlScancode('Numpad1'), 89);
  assert.equal(sdlScancode('Numpad0'), 98);
  assert.equal(sdlScancode('ShiftRight'), 229);
});

test('boutons à essayer : seulement les touches de navigation relevées qui ont changé', () => {
  const current: CabinetButtons = { ...DEFAULT_BUTTONS, leftFlipper: 'KeyA', start: 'Digit2' };
  // Arrivée sur l'étape, ou un bouton facultatif refait : rien à essayer.
  assert.deepEqual(buttonsToTry(current, current), []);
  assert.deepEqual(buttonsToTry({ ...current, plunger: 'KeyP' }, current), []);
  // Touches par défaut des encodeurs choisies : elles deviennent la référence, rien à essayer.
  assert.deepEqual(buttonsToTry({ ...DEFAULT_BUTTONS }, DEFAULT_BUTTONS), []);
  // Un flipper refait sur une autre touche : lui seul ; refait sur la même touche : rien.
  assert.deepEqual(buttonsToTry({ ...current, rightFlipper: 'KeyS' }, current), ['rightFlipper']);
  assert.deepEqual(buttonsToTry({ ...current, leftFlipper: 'KeyA' }, current), []);
  // Tout relevé depuis zéro : les quatre.
  assert.deepEqual(buttonsToTry(current, {}), ['leftFlipper', 'rightFlipper', 'start', 'exit']);
});

test('touches refusées : inconnues de VPX, la touche Windows, Tab et Retour arrière réservées', () => {
  assert.equal(refusedKey('ShiftLeft'), undefined);
  assert.match(refusedKey('Tab')!, /configuration/);
  assert.match(refusedKey('Backspace')!, /corriger un relevé/);
  // Un relevé enregistré avec Tab ne peut pas priver de la configuration : il est incohérent.
  assert.deepEqual(navigationKeys({ buttons: { ...DEFAULT_BUTTONS, exit: 'Tab' } }), navigationKeys(undefined));
  assert.match(refusedKey('MetaLeft')!, /menu Démarrer/);
  assert.match(refusedKey('MediaPlayPause')!, /inconnue de VPX/);
});

test('noms des touches à l’écran', () => {
  assert.equal(keyLabel('ShiftLeft'), 'Maj gauche');
  assert.equal(keyLabel('Digit5'), '5');
  assert.equal(keyLabel('KeyB'), 'B');
  assert.equal(keyLabel('Escape'), 'Échap');
  assert.equal(keyLabel('Numpad7'), '7 du pavé');
  assert.equal(keyLabel('F11'), 'F11');
  assert.equal(keyLabel(undefined), 'aucune');
});

test('navigation sans étape « Boutons » : les touches d’avant', () => {
  assert.deepEqual(navigationKeys(undefined), {
    previous: ['ShiftLeft', 'ArrowLeft', 'ArrowUp'],
    next: ['ShiftRight', 'ArrowRight', 'ArrowDown'],
    confirm: ['Digit1', 'Enter', 'NumpadEnter'],
    exit: ['Escape'],
  });
  assert.deepEqual(navigationKeys(undefined, false).previous, ['ShiftLeft', 'ArrowLeft']);
});

test('navigation avec les boutons relevés, sans voler la touche d’un autre bouton', () => {
  const keys = navigationKeys({ buttons: { leftFlipper: 'KeyA', rightFlipper: 'ArrowLeft', start: 'Digit2', exit: 'Enter', credit: 'Digit5', plunger: 'Space' } });
  assert.deepEqual(keys.previous, ['KeyA', 'ArrowUp'], 'Flèche gauche est le flipper droit');
  assert.deepEqual(keys.next, ['ArrowLeft', 'ArrowRight', 'ArrowDown']);
  assert.deepEqual(keys.confirm, ['Digit2', 'NumpadEnter'], 'Entrée est Exit');
  assert.deepEqual(keys.exit, ['Enter', 'Escape']);
  // Le 1 n'est plus Start : il ne valide plus rien.
  assert.ok(!Object.values(keys).flat().includes('Digit1'));
});

test('raccourcis du menu retirés quand un bouton les envoie', () => {
  assert.deepEqual(withoutButtonKeys(['KeyH', 'F1'], { buttons: { ...DEFAULT_BUTTONS, extraBall: 'KeyH' } }), ['F1']);
  assert.deepEqual(withoutButtonKeys(['KeyH', 'F1'], undefined), ['KeyH', 'F1']);
});

test('aide-mémoire de la partie : les boutons affectés seulement', () => {
  const rows = gameKeys({ leftFlipper: 'ShiftLeft', rightFlipper: 'ShiftRight', start: 'Digit1', exit: 'Escape', credit: 'Digit5', plunger: 'Enter', tilt: 'KeyT' });
  assert.deepEqual(rows[0], ['Flippers', 'Maj gauche / Maj droite']);
  assert.deepEqual(rows.at(-1), ['Tilt', 'T']);
  assert.ok(!rows.some(([title]) => title === 'MagnaSave'));
  // VPX 10.8.1 quitte dès l'appui sur Exit ; les réglages en partie s'ouvrent par deux boutons ensemble.
  assert.ok(rows.some(([title, keys]) => title === 'Quitter la partie' && keys === 'Échap'));
  assert.ok(rows.some(([title, keys]) => title === 'Position du DMD, menu de VPX' && keys === '5 + 1'), 'sans MagnaSave : Crédit et Start');
  assert.ok(gameKeys(undefined).some(([title, keys]) => title === 'Position du DMD, menu de VPX' && keys === 'Ctrl gauche + Ctrl droit'));
  assert.ok(gameKeys(undefined).some(([title, keys]) => title === 'Volume' && keys === '- / ='));
  // Touche « / » (tremblement à droite par défaut) : séparateur « · », sinon « Z / / / Espace ».
  assert.ok(gameKeys(undefined).some(([title, keys]) => title === 'Nudge' && keys === 'Z · / · Espace'));
});

test('aide-mémoire du réglage de l’affichage : les boutons du menu de VPX', () => {
  const rows = Object.fromEntries(displayKeys(undefined));
  // Comme la navigation de Cyber Pinball : flippers pour changer de ligne, MagnaSave pour régler, valider, annuler.
  assert.equal(rows['Changer de ligne'], 'Maj gauche / Maj droite');
  assert.equal(rows['Régler, valider ou annuler'], 'Ctrl gauche / Ctrl droit');
  assert.equal(rows['Régler'], undefined);
  assert.equal(rows['Enregistrer : cette table ou toutes'], '1');
  assert.equal(rows['Réglages en partie, menu de VPX'], 'Ctrl gauche + Ctrl droit');
});

test('valeurs Mapping.* : touches du clavier remplacées, manettes gardées', () => {
  assert.equal(withKeyboardKeys('', [225]), 'Key;225');
  assert.equal(withKeyboardKeys('Key;225', [4]), 'Key;4');
  assert.equal(withKeyboardKeys('SDLJoy_03000000_1;3 | Key;225', [4]), 'SDLJoy_03000000_1;3 | Key;4');
  assert.equal(withKeyboardKeys('SDLJoy_03000000_1;3', [4]), 'Key;4 | SDLJoy_03000000_1;3');
  assert.equal(withKeyboardKeys('Key;226 & Key;30 | Key;19', []), 'Key;226 & Key;30', 'combinaison gardée');
  assert.equal(withKeyboardKeys('Key;19', []), 'Key;0', 'vide vaudrait la touche par défaut');
  assert.equal(describeMapping('', 'LeftFlipper'), 'Maj gauche');
  assert.equal(describeMapping('Key;0', 'Pause'), 'aucune touche');
  assert.equal(describeMapping('Key;4 | SDLJoy_03000000_1;3', 'Start'), 'A ou bouton de manette');
  assert.equal(describeMapping('', 'GenTournament'), 'aucune touche');
});

test('sans étape « Boutons », [Input] reste tel quel, sauf le menu de VPX en partie et ses actions de volume', () => {
  const plan = planVpxSync(cabinetWith(), devPcDisplays(), VPX_FIRST_RUN);
  assert.equal(input(plan.nextIni!, 'LeftFlipper'), '');
  // F12 seule : les deux MagnaSave ouvrent les réglages en partie de Cyber Pinball, qui mènent au menu de VPX.
  // Volume − et Volume + : Cyber Pinball règle le son de Windows (cabinetvolume.ts), VPX n'a plus de touche.
  assert.deepEqual(
    plan.changes.filter((c) => c.section === 'Input').map((c) => `${c.key}=${c.value}`),
    ['Mapping.InGameUI=Key;69', 'Mapping.VolumeDown=Key;0', 'Mapping.VolumeUp=Key;0'],
  );
  assert.deepEqual(Object.keys(plan.memory).filter((id) => id.startsWith('Input.')), ['Input.Mapping.InGameUI', 'Input.Mapping.VolumeDown', 'Input.Mapping.VolumeUp']);
  const again = planVpxSync(cabinetWith(), devPcDisplays(), plan.nextIni!, undefined, { memory: plan.memory });
  assert.deepEqual(again.changes, []);
});

test('touches par défaut des encodeurs : écrites telles que VPX les écrit, rien de retiré', () => {
  const plan = planVpxSync(cabinetWith({ ...DEFAULT_BUTTONS }), devPcDisplays(), VPX_FIRST_RUN);
  assert.equal(input(plan.nextIni!, 'LeftFlipper'), 'Key;225');
  assert.equal(input(plan.nextIni!, 'LeftStagedFlipper'), 'Key;225');
  // Menu de VPX : flippers pour changer de ligne, MagnaSave pour régler et valider.
  assert.equal(input(plan.nextIni!, 'UIUp'), 'Key;225');
  assert.equal(input(plan.nextIni!, 'UIDown'), 'Key;229');
  assert.equal(input(plan.nextIni!, 'UILeft'), 'Key;224');
  assert.equal(input(plan.nextIni!, 'UIRight'), 'Key;228');
  assert.equal(input(plan.nextIni!, 'Start'), 'Key;30');
  assert.equal(input(plan.nextIni!, 'ExitGame'), 'Key;41');
  assert.equal(input(plan.nextIni!, 'Credit1'), 'Key;34');
  assert.equal(input(plan.nextIni!, 'LaunchBall'), 'Key;40');
  // Volume − et Volume + : Cyber Pinball règle le son de Windows, les actions de VPX n'ont plus de touche.
  assert.equal(input(plan.nextIni!, 'VolumeDown'), 'Key;0');
  assert.equal(input(plan.nextIni!, 'VolumeUp'), 'Key;0');
  // Service 7 garde -, sa touche dans VPX (doublon voulu avec Volume −).
  assert.equal(input(plan.nextIni!, 'Service7'), undefined);
  assert.deepEqual(plan.silenced, []);
  assert.equal(input(plan.nextIni!, 'Pause'), 'Key;19', 'bouton Pause sur P, la touche de VPX');
  assert.equal(plan.memory['Input.Mapping.Start'], 'Key;30');
  // Menu de VPX : F12 au clavier ; les deux MagnaSave sont lus par Cyber Pinball.
  assert.equal(input(plan.nextIni!, 'InGameUI'), 'Key;69');
  // Deuxième passage : rien à écrire.
  const again = planVpxSync(cabinetWith({ ...DEFAULT_BUTTONS }), devPcDisplays(), plan.nextIni!, undefined, { memory: plan.memory });
  assert.deepEqual(again.changes, []);
});

test('encodeur sur d’autres touches : chaque action suit son bouton', () => {
  const buttons: CabinetButtons = { leftFlipper: 'KeyA', rightFlipper: 'KeyS', start: 'Digit2', exit: 'KeyQ', credit: 'Digit3', plunger: 'KeyW' };
  const plan = planVpxSync(cabinetWith(buttons), devPcDisplays(), VPX_FIRST_RUN);
  const ini = plan.nextIni!;
  assert.equal(input(ini, 'LeftFlipper'), 'Key;4');
  assert.equal(input(ini, 'LeftStagedFlipper'), 'Key;4');
  assert.equal(input(ini, 'UILeft'), 'Key;4');
  assert.equal(input(ini, 'RightFlipper'), 'Key;22');
  assert.equal(input(ini, 'Start'), 'Key;31');
  assert.equal(input(ini, 'ExitGame'), 'Key;20');
  assert.equal(input(ini, 'LaunchBall'), 'Key;26');
  // Crédit sur 3 : le crédit n° 3 de VPX (touche 3 par défaut) se tait.
  assert.equal(input(ini, 'Credit1'), 'Key;32');
  assert.equal(input(ini, 'Credit3'), 'Key;0');
  assert.deepEqual(
    plan.silenced.map((s) => `${s.action}:${s.button}`),
    ['Credit3:credit'],
  );
  assert.ok(plan.findings.some((f) => f.severity === 'info' && f.message.includes('Monnayeur 3 (3, désormais Crédit)')));
  // MagnaSave passés : touches de VPX par défaut.
  assert.equal(input(ini, 'LeftMagna'), 'Key;224');
  assert.equal(input(ini, 'UIUp'), 'Key;224');
});

test('menu de VPX en partie : flippers pour changer de ligne, MagnaSave pour régler, valider, annuler', () => {
  const buttons: CabinetButtons = { ...DEFAULT_BUTTONS, leftFlipper: 'KeyA', rightFlipper: 'KeyS', leftMagna: 'KeyQ', rightMagna: 'KeyW' };
  const ini = planVpxSync(cabinetWith(buttons), devPcDisplays(), VPX_FIRST_RUN).nextIni!;
  // UIUp = ligne précédente, UIDown = ligne suivante (InGameUI.cpp : SelectPrevItem, SelectNextItem).
  assert.equal(input(ini, 'UIUp'), 'Key;4');
  assert.equal(input(ini, 'UIDown'), 'Key;22');
  // UILeft = diminuer ou annuler, UIRight = augmenter ou valider.
  assert.equal(input(ini, 'UILeft'), 'Key;20');
  assert.equal(input(ini, 'UIRight'), 'Key;26');
  assert.equal(input(ini, 'LeftMagna'), 'Key;20');
  assert.equal(input(ini, 'LeftFlipper'), 'Key;4');
  // Une même touche ne porte jamais deux actions du menu de VPX (sinon une pression changerait de ligne et réglerait).
  const ui = ['UIUp', 'UIDown', 'UILeft', 'UIRight'].map((a) => input(ini, a));
  assert.equal(new Set(ui).size, 4);
  assert.deepEqual(displayKeys(buttons).slice(0, 2), [
    ['Changer de ligne', 'A / S'],
    ['Régler, valider ou annuler', 'Q / W'],
  ]);
  // Réécrit sur un VPinballX.ini déjà écrit à l'ancienne mode (flippers sur UILeft/UIRight) : les touches suivent.
  const old = IniDocument.parse(['[Input]', 'Mapping.UIUp = Key;20', 'Mapping.UIDown = Key;26', 'Mapping.UILeft = Key;4', 'Mapping.UIRight = Key;22', ''].join('\n'));
  const redone = vpxInputSettings(buttons, old, {});
  const value = (key: string) => redone.settings.find((s) => s.key === key)!.value;
  assert.equal(value('Mapping.UIUp'), 'Key;4');
  assert.equal(value('Mapping.UILeft'), 'Key;20');
});

test('menu de VPX en partie sans MagnaSave : les flippers gardent le réglage', () => {
  const buttons: CabinetButtons = { leftFlipper: 'KeyA', rightFlipper: 'KeyS', start: 'Digit2', exit: 'KeyQ', credit: 'Digit3', plunger: 'KeyW' };
  const ini = planVpxSync(cabinetWith(buttons), devPcDisplays(), VPX_FIRST_RUN).nextIni!;
  assert.equal(input(ini, 'UILeft'), 'Key;4');
  assert.equal(input(ini, 'UIRight'), 'Key;22');
  assert.equal(input(ini, 'UIUp'), 'Key;224');
  assert.equal(input(ini, 'UIDown'), 'Key;228');
  assert.equal(Object.fromEntries(displayKeys(buttons))['Changer de ligne'], undefined);
});

test('menu de VPX corrigé (série 14) : l’aide montre les boutons du front-end', () => {
  // Flippers pour changer de ligne, Start pour valider, Exit pour annuler : avec ou sans MagnaSave.
  const sans: CabinetButtons = { leftFlipper: 'KeyA', rightFlipper: 'KeyS', start: 'Digit2', exit: 'KeyQ', credit: 'Digit3', plunger: 'KeyW' };
  const rows = Object.fromEntries(displayKeys(sans, true));
  assert.equal(rows['Changer de ligne, régler la valeur ouverte'], 'A / S');
  assert.equal(rows['Valider : ouvrir la ligne, puis garder la valeur'], '2');
  assert.equal(rows['Annuler la valeur ouverte, sinon page précédente, puis fermer'], 'Q');
  assert.equal(rows['Régler directement'], undefined);
  assert.equal(rows['Changer de ligne'], undefined);
  const avec = Object.fromEntries(displayKeys(undefined, true));
  assert.equal(avec['Changer de ligne, régler la valeur ouverte'], 'Maj gauche / Maj droite');
  assert.equal(avec['Régler directement'], 'Ctrl gauche / Ctrl droit');
  assert.equal(avec['Régler, valider ou annuler'], undefined);
});

test('menu de VPX pendant la partie : la combinaison des boutons n’y est plus, ajouts de VPX gardés', () => {
  const noMagna: CabinetButtons = { ...DEFAULT_BUTTONS };
  delete noMagna.leftMagna;
  delete noMagna.rightMagna;
  // Un VPinballX.ini écrit avant le 01/11/2026 : la combinaison des MagnaSave y était.
  const old = IniDocument.parse(['[Input]', 'Mapping.InGameUI = Key;69 | Key;224 & Key;228', ''].join('\n'));
  const cleaned = vpxInputSettings({ ...DEFAULT_BUTTONS }, old, { 'Input.Mapping.InGameUI': 'Key;69 | Key;224 & Key;228' });
  assert.equal(cleaned.settings.find((x) => x.key === 'Mapping.InGameUI')!.value, 'Key;69');
  // MagnaSave retirés de la borne : ni l'ancienne combinaison, ni Crédit + Start.
  const first = planVpxSync(cabinetWith({ ...DEFAULT_BUTTONS }), devPcDisplays(), VPX_FIRST_RUN);
  const next = planVpxSync(cabinetWith(noMagna), devPcDisplays(), first.nextIni!, undefined, { memory: first.memory });
  assert.equal(input(next.nextIni ?? first.nextIni!, 'InGameUI'), 'Key;69');
  // Une manette ajoutée dans VPX reste ; F12 pris par un bouton : la manette seule.
  const doc = IniDocument.parse(['[Input]', 'Mapping.InGameUI = Key;69 | Key;34 & Key;30 | SDLJoy_0300_1;9', ''].join('\n'));
  const joy = vpxInputSettings({ ...noMagna, extraBall: 'F12' }, doc, { 'Input.Mapping.InGameUI': 'Key;69 | Key;34 & Key;30' });
  const value = joy.settings.find((x) => x.key === 'Mapping.InGameUI')!.value;
  assert.equal(value, 'SDLJoy_0300_1;9');
  assert.equal(describeMapping(value, 'InGameUI'), 'bouton de manette');
  // « Tous les réglages de VPX » appuie la touche du menu de VPX : F12, ou aucune quand un bouton l'a prise.
  assert.deepEqual(vpxMenuKeys(IniDocument.parse(next.nextIni ?? first.nextIni!)), ['F12']);
  assert.deepEqual(vpxMenuKeys(IniDocument.parse(['[Input]', `Mapping.InGameUI = ${value}`, ''].join('\n'))), []);
  assert.deepEqual(vpxMenuKeys(IniDocument.parse('')), ['F12'], 'clé absente : la touche par défaut de VPX');
  // « Cadrage de cette table » (VPX corrigé, série 21) : sa propre touche, F24 d'office, que Windows sait appuyer.
  assert.deepEqual(vpxPovKeys(IniDocument.parse('')), ['F24']);
  assert.equal(windowsVk('F24'), 0x87);
  assert.equal(sdlScancode('F24'), 115);
  assert.deepEqual(vpxPovKeys(IniDocument.parse(['[Input]', 'Mapping.ShowPOV = Key;62', ''].join('\n'))), ['F5'], 'touche choisie dans VPX');
  assert.deepEqual(vpxPovKeys(IniDocument.parse(['[Input]', 'Mapping.ShowPOV = SDLJoy_0300_1;9', ''].join('\n'))), [], 'bouton de manette seul : aucune touche');
});

test('touches de Windows : les boutons d’une borne lus pendant la partie', () => {
  assert.equal(windowsVk('ControlLeft'), 0xa2);
  assert.equal(windowsVk('ControlRight'), 0xa3);
  assert.equal(windowsVk('ShiftLeft'), 0xa0);
  assert.equal(windowsVk('Digit1'), 0x31);
  assert.equal(windowsVk('KeyA'), 0x41);
  assert.equal(windowsVk('F12'), 0x7b);
  assert.equal(windowsVk('Numpad3'), 0x63);
  assert.equal(windowsVk('SDLJoy_03000000_1;3'), undefined);
  // Chaque bouton par défaut des encodeurs a son code.
  for (const [id, code] of Object.entries(DEFAULT_BUTTONS)) assert.ok(windowsVk(code!) !== undefined, `${id} (${code})`);
});

test('un bouton facultatif sur la touche d’une autre action la fait taire, puis la lui rend', () => {
  const base: CabinetButtons = { ...DEFAULT_BUTTONS };
  const withD = { ...base, extraBall: 'KeyD' };
  const first = planVpxSync(cabinetWith(withD), devPcDisplays(), VPX_FIRST_RUN);
  assert.equal(input(first.nextIni!, 'ExtraBall'), 'Key;7');
  assert.equal(input(first.nextIni!, 'Debugger'), 'Key;0', 'sinon Extra Ball ouvrirait le débogueur');
  assert.equal(first.memory['Input.Mapping.Debugger'], 'Key;0');

  // Toujours en conflit au passage suivant : rien ne bouge.
  const again = planVpxSync(cabinetWith(withD), devPcDisplays(), first.nextIni!, undefined, { memory: first.memory });
  assert.deepEqual(again.changes, []);
  assert.deepEqual(again.silenced.map((s) => s.action), ['Debugger']);

  // Extra Ball revient sur B : le débogueur retrouve sa touche (valeur vide = défaut de VPX).
  const back = planVpxSync(cabinetWith(base), devPcDisplays(), first.nextIni!, undefined, { memory: first.memory });
  assert.equal(input(back.nextIni!, 'ExtraBall'), 'Key;5');
  assert.equal(input(back.nextIni!, 'Debugger'), '');
  assert.equal(back.memory['Input.Mapping.Debugger'], undefined);
});

test('un bouton facultatif passé perd sa touche par défaut si un autre bouton la prend', () => {
  const buttons: CabinetButtons = { ...DEFAULT_BUTTONS, plunger: 'KeyB' };
  delete buttons.extraBall;
  const plan = planVpxSync(cabinetWith(buttons), devPcDisplays(), VPX_FIRST_RUN);
  assert.equal(input(plan.nextIni!, 'LaunchBall'), 'Key;5');
  assert.equal(input(plan.nextIni!, 'ExtraBall'), 'Key;0');
});

test('bouton Pause : facultatif, sur P comme dans VPX, et un relevé fait sans lui garde la pause de VPX', () => {
  // Octobre 2026 : aucun bouton de la borne n'arrivait à l'action Pause de VPX (P au clavier, InputManager.cpp).
  const pause = buttonInfo('pause');
  assert.equal(pause.required, false);
  assert.deepEqual(pause.vpx, ['Pause']);
  assert.equal(sdlScancode(pause.default!), VPX_INPUT_DEFAULTS.Pause, 'la touche des encodeurs est celle de VPX');
  assert.equal(DEFAULT_BUTTONS.pause, 'KeyP');
  assert.equal(input(planVpxSync(cabinetWith({ ...DEFAULT_BUTTONS }), devPcDisplays(), VPX_FIRST_RUN).nextIni!, 'Pause'), 'Key;19');
  assert.ok(gameKeys(undefined).some(([title, keys]) => title === 'Pause' && keys === 'P'));

  // Relevé d'avant ce bouton (ou Pause passé par Exit) : la touche P de VPX reste, l'aide-mémoire n'en parle pas.
  const before: CabinetButtons = { ...DEFAULT_BUTTONS };
  delete before.pause;
  assert.deepEqual(buttonProblems(before), []);
  const kept = planVpxSync(cabinetWith(before), devPcDisplays(), VPX_FIRST_RUN);
  assert.equal(input(kept.nextIni!, 'Pause'), 'Key;19');
  assert.deepEqual(kept.silenced, []);
  assert.ok(!gameKeys(before).some(([title]) => title === 'Pause'));
  // … sauf si un autre bouton a pris P : la pause se tait, comme avant.
  const taken = planVpxSync(cabinetWith({ ...before, plunger: 'KeyP' }), devPcDisplays(), VPX_FIRST_RUN);
  assert.equal(input(taken.nextIni!, 'Pause'), 'Key;0');
  assert.deepEqual(taken.silenced.map((s) => [s.action, s.button]), [['Pause', 'plunger']]);
  // Relevé avec Pause : P donné à un autre bouton quitte Pause, qui reste sans bouton (facultatif).
  const moved = recordButton({ ...DEFAULT_BUTTONS }, 'plunger', 'KeyP');
  assert.equal(moved.refused, undefined);
  assert.equal(moved.keys.plunger, 'KeyP');
  assert.equal(moved.keys.pause, undefined);
  assert.deepEqual(moved.taken, { id: 'pause', label: 'Pause', required: false });
});

test('boutons de manette affectés dans VPX : gardés à côté de la touche', () => {
  const ini = VPX_FIRST_RUN.replace('Mapping.Start = ', 'Mapping.Start = SDLJoy_030000005e0400008e02000010010000_1;7 | Key;30');
  const plan = planVpxSync(cabinetWith({ ...DEFAULT_BUTTONS, start: 'Digit2' }), devPcDisplays(), ini);
  assert.equal(input(plan.nextIni!, 'Start'), 'SDLJoy_030000005e0400008e02000010010000_1;7 | Key;31');
});

test('touche changée à la main dans VPX : signalée, puis gardée ou remise', () => {
  const cabinet = cabinetWith({ ...DEFAULT_BUTTONS });
  const first = planVpxSync(cabinet, devPcDisplays(), VPX_FIRST_RUN);
  const doc = IniDocument.parse(first.nextIni!);
  doc.set('Input', 'Mapping.LeftFlipper', 'Key;4');
  const edited = doc.toString();

  const plan = planVpxSync(cabinet, devPcDisplays(), edited, undefined, { memory: first.memory });
  assert.deepEqual(plan.manualEdits.map((e) => `[${e.section}] ${e.key}=${e.current}`), ['[Input] Mapping.LeftFlipper=Key;4']);
  assert.equal(plan.nextIni, undefined);

  // Une manette ajoutée dans VPX n'est pas une modification : la touche est restée.
  const joy = IniDocument.parse(first.nextIni!);
  joy.set('Input', 'Mapping.RightFlipper', 'Key;229 | SDLJoy_0300_1;5');
  assert.deepEqual(planVpxSync(cabinet, devPcDisplays(), joy.toString(), undefined, { memory: first.memory }).manualEdits, []);

  // Reprise limitée aux touches (étape « Boutons » relancée seule).
  const onlyInput = (id: string) => id.startsWith('Input.');
  const rewrite = planVpxSync(cabinet, devPcDisplays(), edited, undefined, { memory: first.memory, overwriteManual: onlyInput });
  assert.equal(input(rewrite.nextIni!, 'LeftFlipper'), 'Key;225');

  // Garder : la clé passe à l'utilisateur, Cyber Pinball ne l'écrit plus.
  const kept = keepManualEdits(cabinet, plan.manualEdits, edited);
  assert.deepEqual(kept.vpxManual, ['Input.Mapping.LeftFlipper']);
  const after = planVpxSync(kept, devPcDisplays(), edited, undefined, { memory: plan.memory });
  assert.deepEqual(after.manualEdits, []);
  assert.equal(after.memory['Input.Mapping.LeftFlipper'], undefined);
});

test('clés [Input] gérées : celles écrites à la dernière synchronisation', () => {
  const profile = { displayIdFormat: 'name' as const, enabledPlugins: [] };
  const owned = vpxOwnedKeys(profile, ['Input.Mapping.Start'], false, { inputKeys: ['Mapping.LeftFlipper', 'Mapping.Start'] });
  assert.ok(isOwned(owned, 'Input', 'Mapping.LeftFlipper'));
  assert.ok(!isOwned(owned, 'Input', 'Mapping.Start'), 'gardée par l’utilisateur');
  assert.ok(!isOwned(vpxOwnedKeys(profile), 'Input', 'Mapping.LeftFlipper'));
});

test('plan des touches seul : l’ordre des actions est celui des boutons', () => {
  const plan = vpxInputSettings({ ...DEFAULT_BUTTONS }, IniDocument.parse(''));
  assert.deepEqual(
    plan.settings.slice(0, 4).map((s) => `${s.key}=${s.value}`),
    ['Mapping.LeftFlipper=Key;225', 'Mapping.LeftStagedFlipper=Key;225', 'Mapping.UIUp=Key;225', 'Mapping.RightFlipper=Key;229'],
  );
  assert.deepEqual(plan.released, []);
});

test('relevé incohérent : détecté, et l’interface garde les touches par défaut', () => {
  const missingStart: CabinetButtons = { ...DEFAULT_BUTTONS };
  delete missingStart.start;
  assert.deepEqual(buttonProblems(missingStart), ['Start : aucune touche']);
  const twice: CabinetButtons = { ...DEFAULT_BUTTONS, exit: 'ShiftLeft' };
  assert.deepEqual(buttonProblems(twice), ['Flipper gauche et Exit : même touche (Maj gauche)']);
  assert.match(buttonProblems({ ...DEFAULT_BUTTONS, start: 'MetaLeft' })[0]!, /^Start : La touche Windows/);
  assert.deepEqual(buttonProblems({ ...DEFAULT_BUTTONS }), []);
  // Aucun bouton de navigation ne peut manquer : les touches par défaut reprennent.
  assert.deepEqual(navigationKeys({ buttons: twice }), navigationKeys(undefined));
  assert.equal(buttonKeys(missingStart).start, 'Digit1');
});

test('relevé incohérent dans le modèle : [Input] laissé tel quel, signalé, mémoire gardée', () => {
  const first = planVpxSync(cabinetWith({ ...DEFAULT_BUTTONS, start: 'Digit2' }), devPcDisplays(), VPX_FIRST_RUN);
  const broken = { ...DEFAULT_BUTTONS, start: 'Digit2', exit: 'Digit2' };
  const plan = planVpxSync(cabinetWith(broken), devPcDisplays(), first.nextIni!, undefined, { memory: first.memory });
  assert.ok(!plan.changes.some((c) => c.section === 'Input'));
  assert.ok(plan.findings.some((f) => f.severity === 'warning' && f.message.includes('Start et Exit : même touche (2)')));
  assert.equal(plan.memory['Input.Mapping.Start'], 'Key;31');
});

test('touches par défaut remises : [Input] réécrit et les actions de VPX retrouvent leur touche', () => {
  const custom = cabinetWith({ ...DEFAULT_BUTTONS, extraBall: 'KeyD' });
  custom.vpxManual = ['Input.Mapping.LeftFlipper', 'Player.BGSet'];
  const first = planVpxSync(custom, devPcDisplays(), VPX_FIRST_RUN);
  const reset = withDefaultButtons(custom);
  assert.deepEqual(reset.buttons, DEFAULT_BUTTONS);
  assert.deepEqual(reset.vpxManual, ['Player.BGSet']);
  const plan = planVpxSync(reset, devPcDisplays(), first.nextIni!, undefined, { memory: first.memory, overwriteManual: isInputKey });
  assert.equal(input(plan.nextIni!, 'ExtraBall'), 'Key;5');
  assert.equal(input(plan.nextIni!, 'Debugger'), '');
  assert.equal(input(plan.nextIni!, 'LeftFlipper'), 'Key;225');
});

// ---------------------------------------------------------------------------
// Boutons de joystick (Pinscape sur KL25Z, encodeur en mode manette)

/** GUID SDL d'un Pinscape (bus USB, VID 0x1209, PID 0xEAEA), tel que SDL_GUIDToString l'écrit. */
const PINSCAPE_GUID = '03007a4f0912000aeaea000001000000';
const PINSCAPE = `SDLJoy_${PINSCAPE_GUID}_1`;
const joy = (button: number) => joystickCode(PINSCAPE, button);

test('joysticks : identifiants de VPX, rang par GUID identique', () => {
  const other = '030000005e0400008e02000010010000';
  assert.deepEqual(joystickDeviceIds([PINSCAPE_GUID, other, PINSCAPE_GUID]), [PINSCAPE, `SDLJoy_${other}_1`, `SDLJoy_${PINSCAPE_GUID}_2`]);
  assert.deepEqual(joystickButton(joy(4)), { device: PINSCAPE, button: 4 });
  assert.equal(joystickButton('ShiftLeft'), undefined);
  // Un axe avec un seuil explicite peut servir de bouton ; le GUID doit rester complet.
  assert.deepEqual(joystickButton(`${PINSCAPE};514;o;0.9`), { device: PINSCAPE, button: 514, axis: { threshold: 0.9, reversed: false } });
  assert.equal(joystickButton('SDLJoy_0300_1;9'), undefined);
});

test('joysticks : un bouton se relève, se nomme et se refuse en double comme une touche', () => {
  assert.equal(keyLabel(joy(0)), 'Bouton 1 du joystick');
  assert.equal(refusedKey(joy(23)), undefined);
  const buttons: CabinetButtons = { ...DEFAULT_BUTTONS, leftFlipper: joy(0), rightFlipper: joy(1), start: joy(2), exit: joy(3) };
  assert.deepEqual(buttonProblems(buttons), []);
  assert.deepEqual(buttonKeys(buttons), buttons);
  assert.deepEqual(buttonProblems({ ...buttons, credit: joy(2) }), ['Start et Crédit : même touche (Bouton 3 du joystick)']);
  // Les boutons pilotent l'interface ; les flèches d'un clavier aussi.
  assert.deepEqual(navigationKeys({ buttons: buttons }).previous, [joy(0), 'ArrowLeft', 'ArrowUp']);
  assert.deepEqual(navigationKeys({ buttons: buttons }).confirm, [joy(2), 'Enter', 'NumpadEnter']);
});

test('joysticks : [Input] reçoit le bouton, garde la touche du clavier de VPX, oublie l’ancien relevé', () => {
  const buttons: CabinetButtons = { ...DEFAULT_BUTTONS, leftFlipper: joy(0), rightFlipper: joy(1), start: joy(2), exit: joy(3), leftMagna: joy(6), rightMagna: joy(7) };
  const first = planVpxSync(cabinetWith(buttons), devPcDisplays(), VPX_FIRST_RUN);
  const ini = first.nextIni!;
  assert.equal(input(ini, 'LeftFlipper'), `${joy(0)} | Key;225`);
  // Menu de VPX : le flipper change de ligne (UIUp), le MagnaSave annule (UILeft) ; touches de secours : celles des boutons.
  assert.equal(input(ini, 'UIUp'), `${joy(0)} | Key;225`);
  assert.equal(input(ini, 'UILeft'), `${joy(6)} | Key;224`);
  assert.equal(input(ini, 'Start'), `${joy(2)} | Key;30`);
  assert.equal(input(ini, 'ExitGame'), `${joy(3)} | Key;41`);
  // Le menu de VPX en partie : F12 ; les deux MagnaSave du joystick sont lus par Cyber Pinball.
  assert.equal(input(ini, 'InGameUI'), 'Key;69');
  assert.equal(describeMapping(input(ini, 'LeftFlipper'), 'LeftFlipper'), 'Bouton 1 du joystick ou Maj gauche');

  // Un bouton ajouté dans VPX : pas une modification à la main, rien à réécrire.
  const edited = ini.replace(`Mapping.LeftFlipper = ${joy(0)} | Key;225`, `Mapping.LeftFlipper = ${joy(0)} | Key;225 | ${joy(12)}`);
  const kept = planVpxSync(cabinetWith(buttons), devPcDisplays(), edited, undefined, { memory: first.memory });
  assert.deepEqual(kept.manualEdits, []);
  assert.deepEqual(kept.changes, []);
  // Relevé refait (étape « Boutons ») : flipper gauche sur un autre bouton. L'ancien part, celui ajouté dans VPX reste.
  const next = planVpxSync(cabinetWith({ ...buttons, leftFlipper: joy(10) }), devPcDisplays(), edited, undefined, { memory: first.memory, overwriteManual: isInputKey });
  assert.equal(input(next.nextIni!, 'LeftFlipper'), `${joy(10)} | Key;225 | ${joy(12)}`);
  assert.equal(input(next.nextIni!, 'LeftStagedFlipper'), `${joy(10)} | Key;225`);

  // Retour aux touches de l'encodeur : plus aucun bouton de joystick relevé.
  const back = planVpxSync(cabinetWith({ ...DEFAULT_BUTTONS }), devPcDisplays(), first.nextIni!, undefined, { memory: first.memory });
  assert.equal(input(back.nextIni!, 'LeftFlipper'), 'Key;225');
  assert.equal(input(back.nextIni!, 'InGameUI'), 'Key;69');
});

test('joysticks : touche du clavier de VPX prise par un autre bouton, le joystick seul', () => {
  // Lanceur du joystick, et Entrée (touche du lanceur dans VPX) donnée au Start de l'encodeur.
  const buttons: CabinetButtons = { ...DEFAULT_BUTTONS, plunger: joy(5), start: 'Enter' };
  const ini = planVpxSync(cabinetWith(buttons), devPcDisplays(), VPX_FIRST_RUN).nextIni!;
  assert.equal(input(ini, 'LaunchBall'), joy(5));
  assert.equal(input(ini, 'Start'), 'Key;40');
});

test('joysticks vus par VPX : relus dans vpinball.log, ceux des boutons qu’il n’a pas vus signalés', () => {
  const log = [
    `2026-10-24 21:12:03.120 INFO  [1234] [SDLInputHandler::OnJoystickAdded@287] Joystick connected: mjrnet Pinscape Controller #1 (SDL ID: 3, Axes: 6, Buttons: 32, Hats: 0, VPX UID: ${PINSCAPE})`,
    '2026-10-24 21:12:03.121 INFO  [1234] something else',
  ].join('\n');
  assert.deepEqual(joysticksInVpxLog(log), [{ id: PINSCAPE, name: 'mjrnet Pinscape Controller #1' }]);
  const buttons: CabinetButtons = { ...DEFAULT_BUTTONS, leftFlipper: joy(0) };
  assert.deepEqual(joysticksUnseenByVpx(buttons, joysticksInVpxLog(log)), []);
  const elsewhere = joystickCode(`SDLJoy_${'0'.repeat(32)}_1`, 0);
  assert.deepEqual(joysticksUnseenByVpx({ ...buttons, rightFlipper: elsewhere }, joysticksInVpxLog(log)), [`SDLJoy_${'0'.repeat(32)}_1`]);
  // VPX n'a vu aucun joystick (débranché pendant la partie) : rien à conclure.
  assert.deepEqual(joysticksUnseenByVpx(buttons, []), []);
});

test('relevé mixte : touches du clavier et boutons du joystick, librement d’un bouton à l’autre, enregistrés et écrits dans [Input]', () => {
  // Octobre 2026, vraie borne à Pinscape : les boutons du joystick se relevaient, plus les
  // touches du clavier. Les deux se relèvent par le même chemin (recordButton), dans l'ordre de l'assistant.
  const pressed: Record<string, string> = {
    leftFlipper: joy(0),
    rightFlipper: 'ShiftRight',
    start: joy(2),
    exit: 'Escape',
    credit: 'Digit5',
    plunger: joy(5),
    leftMagna: 'ControlLeft',
    rightMagna: joy(7),
    extraBall: 'Escape', // Exit : la borne n'a pas ce bouton
    pause: joy(15),
    tilt: joy(9),
    slamTilt: joy(10),
    nudgeLeft: 'KeyZ',
    nudgeRight: 'Escape',
    nudgeCenter: 'Escape',
    volumeDown: 'Minus',
    volumeUp: joy(14),
    volumeMute: joy(16),
    coinDoor: joy(17),
    serviceDown: joy(18),
    serviceUp: 'Escape',
  };
  let keys: CabinetButtons = {};
  for (const b of BUTTONS.filter((b) => !b.advanced)) {
    const record = recordButton(keys, b.id, pressed[b.id]!);
    assert.equal(record.refused, undefined, `${b.id} : ${record.refused}`);
    keys = record.keys;
  }
  assert.deepEqual(keys, Object.fromEntries(Object.entries(pressed).filter(([id, code]) => id === 'exit' || code !== 'Escape')));
  assert.deepEqual(buttonProblems(keys), []);
  assert.deepEqual(buttonKeys(keys), keys, 'un relevé mixte pilote l’interface tel quel');
  assert.deepEqual(navigationKeys({ buttons: keys }).next, ['ShiftRight', 'ArrowRight', 'ArrowDown']);
  assert.deepEqual(navigationKeys({ buttons: keys }).confirm, [joy(2), 'Enter', 'NumpadEnter']);
  // Une touche déjà prise passe au nouveau bouton, qu'elle vienne du clavier ou du joystick ; l'ancien est vidé.
  assert.deepEqual(recordButton(keys, 'credit', 'ShiftRight').taken?.id, 'rightFlipper');
  assert.equal(recordButton(keys, 'credit', 'ShiftRight').keys.rightFlipper, undefined);
  assert.deepEqual(recordButton(keys, 'credit', joy(0)).taken?.id, 'leftFlipper');
  assert.equal(recordButton(keys, 'credit', joy(0)).keys.credit, joy(0));

  // Enregistré dans cabinet.json, relu tel quel.
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-mixte-'));
  try {
    saveCabinet(home, cabinetWith(keys));
    assert.deepEqual(loadCabinet(home)!.buttons, keys);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }

  // [Input] : la touche du clavier pour les boutons du clavier, le bouton du joystick (et la touche de VPX) pour les autres.
  const ini = planVpxSync(cabinetWith(keys), devPcDisplays(), VPX_FIRST_RUN).nextIni!;
  assert.equal(input(ini, 'LeftFlipper'), `${joy(0)} | Key;225`);
  assert.equal(input(ini, 'RightFlipper'), 'Key;229');
  assert.equal(input(ini, 'Start'), `${joy(2)} | Key;30`);
  assert.equal(input(ini, 'ExitGame'), 'Key;41');
  assert.equal(input(ini, 'Credit1'), 'Key;34');
  assert.equal(input(ini, 'LaunchBall'), `${joy(5)} | Key;40`);
  assert.equal(input(ini, 'LeftMagna'), 'Key;224');
  assert.equal(input(ini, 'RightMagna'), `${joy(7)} | Key;228`);
  assert.equal(input(ini, 'Tilt'), `${joy(9)} | Key;23`);
  assert.equal(input(ini, 'SlamTilt'), `${joy(10)} | Key;74`);
  // Les boutons de volume sont lus par Cyber Pinball (son de Windows) : VPX n'en reçoit aucun.
  assert.equal(input(ini, 'VolumeUp'), 'Key;0');
  assert.equal(input(ini, 'VolumeDown'), 'Key;0');
  assert.equal(input(ini, 'Pause'), `${joy(15)} | Key;19`);
  // Le menu de VPX en partie : F12 (les MagnaSave, l'un au clavier, l'autre au joystick, sont lus par Cyber Pinball).
  assert.equal(input(ini, 'InGameUI'), 'Key;69');
});

test('clavier et joystick : le clavier suit les boutons du joystick, et l’assistant ne perd pas une touche en changeant d’écran', () => {
  const read = (...parts: string[]) => fs.readFileSync(path.join(__dirname, '..', '..', '..', '..', ...parts), 'utf8');
  // Chaque appui d'un bouton du joystick vérifie que le premier plan de Windows (le clavier) est à Cyber Pinball.
  const joystick = read('app', 'src', 'joystick-input.ts');
  assert.match(joystick, /function send\([\s\S]*?keyboardFollows\(win,[\s\S]*?listeners\.get\(win\)/);
  const foreground = read('app', 'src', 'foreground.ts');
  assert.match(foreground, /foregroundWindow\(\)[\s\S]*?process\.pid[\s\S]*?bringToFront\(/);
  assert.match(foreground, /if \(OFFSCREEN/, 'hors écran, jamais de premier plan');
  const wizard = read('app', 'src', 'wizard.ts');
  // L'assistant prend le clavier une fois ses fenêtres affichées.
  assert.match(wizard, /whenReadyToShow\(win[\s\S]{0,200}takeKeyboard\(\)/);
  assert.match(wizard, /function takeKeyboard\(\)[\s\S]*?keyboardFollows\(/);
  // Touches du clavier (relâchement compris, key-input.ts) et boutons du joystick arrivent au même traitement.
  assert.match(wizard, /onKeyInput\(\s*win,[\s\S]{0,200}handleKey\(input\)[\s\S]{0,100}handleKey\(input\)/);
  assert.match(wizard, /onJoystickInput\(win, \(input\) => void handleKey\(input\)\)/);
  // Le focus qui passe d'un écran de l'assistant à l'autre ne relâche pas les touches enfoncées.
  assert.doesNotMatch(wizard, /win\.on\('blur', \(\) => releaseKeys\(\)\)/);
  assert.match(wizard, /win\.on\('blur', [^\n]*isFocused\(\)[^\n]*releaseKeys\(\)/);
  // Le relevé passe par recordKey, sans distinguer clavier et joystick.
  assert.match(wizard, /function handleButtonKey[\s\S]*?recordKey\(/);
  // Un bouton obligatoire qui perd sa touche au profit d'un autre est redemandé, et le relevé le dit.
  assert.match(wizard, /function handleButtonKey[\s\S]*?if \(record\.taken\.required\) capture\.answered\.delete\(record\.taken\.id\)/);
  assert.match(wizard, /function handleButtonKey[\s\S]*?capture\.taken = record\.taken && takenNotice\(record\.taken, code\)/);
});

test('chaque bouton, du jeu et de l’interface, se relève sur une touche du clavier comme sur un bouton du joystick', () => {
  // Octobre 2026 : sur un PC sans boutons de borne, plus aucune touche du clavier ne se relevait.
  for (const set of [GAME_KEYS, INTERFACE_KEYS]) {
    for (const [i, item] of set.items.entries()) {
      // Une touche libre, que VPX connaît et qu'aucun autre bouton ne tient : F1, F2…
      const key = `F${(i % 24) + 1}`;
      assert.equal(sdlScancode(key) !== undefined, true, key);
      const byKey = recordKey(set, {}, item.id, key);
      assert.equal(byKey.refused, undefined, `${set.kind} ${item.id} : ${byKey.refused}`);
      assert.equal(byKey.keys[item.id], key);
      const byJoystick = recordKey(set, {}, item.id, joy(i));
      assert.equal(byJoystick.refused, undefined, `${set.kind} ${item.id} : ${byJoystick.refused}`);
      assert.equal(byJoystick.keys[item.id], joy(i));
      // Déjà prise par un autre bouton du même jeu : jamais refusée (13/11/2026 : une borne dont tous
      // les boutons sont pris ne pouvait plus en échanger) ; elle passe au nouveau, l'ancien est vidé et nommé.
      const other = set.items.find((b) => b.id !== item.id)!;
      const taken = recordKey(set, { [other.id]: key }, item.id, key);
      assert.equal(taken.refused, undefined, `${set.kind} ${item.id}`);
      assert.deepEqual(taken.keys, { [item.id]: key });
      assert.deepEqual(taken.taken, { id: other.id, label: other.label, required: other.required });
      assert.match(takenNotice(taken.taken!, key), new RegExp(`était le bouton ${other.label}`));
    }
  }
  // Tous les boutons pris : chacun peut encore changer de touche, en la prenant à un autre.
  for (const set of [GAME_KEYS, INTERFACE_KEYS]) {
    const full = Object.fromEntries(set.items.map((b, i) => [b.id, joy(i)]));
    for (const [i, item] of set.items.entries()) {
      const from = set.items[(i + 1) % set.items.length]!;
      const swap = recordKey(set, full, item.id, full[from.id]!);
      if (swap.skipped) continue; // le bouton qui passe, sur un facultatif
      assert.equal(swap.refused, undefined, `${set.kind} ${item.id} sur la touche de ${from.id}`);
      assert.equal(swap.keys[item.id], full[from.id]);
      assert.equal(swap.keys[from.id], undefined);
    }
  }
  // Un bouton obligatoire vidé est annoncé « à relever de nouveau » ; un facultatif, « sans bouton ».
  assert.match(takenNotice({ label: 'Start', required: true }, 'Digit1'), /Start est à relever de nouveau/);
  assert.match(takenNotice({ label: 'Pause', required: false }, 'KeyP'), /Pause n’a plus de touche/);
  // Le bouton qui passe (Exit, Retour), une fois relevé, passe un bouton facultatif ; un obligatoire le prend.
  const exit = 'Escape';
  assert.equal(recordKey(GAME_KEYS, { exit }, 'extraBall', exit).skipped, true);
  assert.equal(recordKey(GAME_KEYS, { exit }, 'plunger', exit).taken?.id, 'exit');
  // Crédit 1 est facultatif (au moins un monnayeur) : il passe comme les autres facultatifs.
  assert.equal(recordKey(GAME_KEYS, { exit }, 'credit', exit).skipped, true);
});

test('touches du clavier : le relâchement d’un appui traité arrive toujours (key-input.ts)', () => {
  // Annuler un appui dans before-input-event jette son relâchement (Chromium) : le relevé des
  // boutons, qui compte une touche à son relâchement, ne voyait plus le clavier, et le mode
  // invité gardait pour tenue une touche relâchée. Toute fenêtre qui lit les relâchements
  // passe donc par onKeyInput, dont la page annule elle-même les appuis traités.
  const dir = path.join(__dirname, '..', '..', '..', '..', 'app', 'src');
  const read = (file: string) => fs.readFileSync(path.join(dir, file), 'utf8');
  const keyInput = read('key-input.ts');
  assert.match(keyInput, /before-input-event[\s\S]*?handled\.set\(input\.code, down\(input\)\)[\s\S]*?keyUp[\s\S]*?up\(input\)/);
  assert.doesNotMatch(keyInput, /\.preventDefault\(\)/, 'onKeyInput n’annule jamais un appui');
  const preload = read('preload.ts');
  assert.match(preload, /addEventListener\(\s*'keydown',[\s\S]*?sendSync\('key-handled', event\.code\)\)\s*event\.preventDefault\(\)[\s\S]*?true,?\s*\)/, 'la page annule les appuis traités, en phase de capture');
  assert.match(keyInput, /KEY_HANDLED_CHANNEL = 'key-handled'/);
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.ts') && f !== 'key-input.ts')) {
    const text = read(file);
    // Aucun before-input-event ne lit les relâchements lui-même.
    for (const handler of text.matchAll(/on\('before-input-event', \([^)]*\) => \{[\s\S]*?\n\s*\}\);/g))
      assert.doesNotMatch(handler[0], /keyUp/, `${file} : relâchement lu dans before-input-event, passer par onKeyInput`);
    // onKeyInput : seulement pour une page qui charge preload.js, qui annule les appuis traités.
    if (/onKeyInput\(/.test(text)) assert.match(text, /'preload\.js'/, `${file} : onKeyInput sans preload.js`);
  }
  assert.match(read('wizard.ts'), /onKeyInput\(/);
  // Par le filtre des modificateurs (modifier-chords.ts), puis par le geste des réglages rapides de la
  // roue (wheel-chord.ts, qui rend chaque relâchement : roue-reglages-rapides.test.ts), jusqu'à handleKey et handleKeyUp.
  assert.match(read('frontend.ts'), /onKeyInput\(win, keyboardChords\.down, keyboardChords\.up\)/);
  assert.match(read('frontend.ts'), /const keyboardChords = createModifierChords<Input>\(\{ down: \(input\) => wheelChord\.down\(input\), up: \(input\) => wheelChord\.up\(input\), isShortcut: isAppShortcut \}\);/);
  assert.match(read('frontend.ts'), /const wheelChord = createWheelChord<Input>\(\{[^}]*down: \(input\) => handleKey\(input\),\s+up: \(input\) => handleKeyUp\(input\),/);
});

// ---------------------------------------------------------------------------
// Deux jeux de boutons : le jeu (VPX, [Input]) et l'interface (Cyber Pinball)

test('interface : sans boutons de l’interface, elle suit les flippers, Start et Exit du jeu (migration douce)', () => {
  assert.deepEqual(navigationButtons(undefined), { previous: 'ShiftLeft', next: 'ShiftRight', confirm: 'Digit1', back: 'Escape' });
  // Borne d'avant les boutons de l'interface : sa navigation reste sur ses boutons de jeu.
  const game: CabinetButtons = { ...DEFAULT_BUTTONS, leftFlipper: joy(0), rightFlipper: joy(1), start: joy(2), exit: joy(3) };
  assert.deepEqual(navigationButtons({ buttons: game }), { previous: joy(0), next: joy(1), confirm: joy(2), back: joy(3) });
  assert.deepEqual(defaultNavigation(game), navigationButtons({ buttons: game }));
  assert.deepEqual(navigationKeys({ buttons: game }).previous, [joy(0), 'ArrowLeft', 'ArrowUp']);
});

test('assistant complet : les boutons du jeu proposés sur ceux de l’interface, relevés d’abord', () => {
  const navigation = { previous: 'KeyJ', next: 'KeyL', confirm: 'Enter', back: 'KeyU', help: 'KeyB' };
  const game = gameFromNavigation(navigation);
  assert.equal(game.leftFlipper, 'KeyJ');
  assert.equal(game.rightFlipper, 'KeyL');
  assert.equal(game.start, 'Enter');
  assert.equal(game.exit, 'KeyU');
  // Les autres gardent la touche des encodeurs, sauf celle qu'un autre bouton du jeu a reprise : sans touche, à donner.
  assert.equal(game.credit, DEFAULT_BUTTONS.credit);
  assert.equal(game.plunger, undefined, 'Entrée est Start');
  assert.deepEqual(gameKeysTakenByNavigation(navigation), { plunger: 'Start' });
  // Un bouton de l'interface sans bouton du jeu (aide-mémoire…) ne retire rien : le même bouton sert aux deux.
  assert.equal(game.extraBall, 'KeyB', 'B, aide-mémoire au menu, reste Extra Ball en partie');
  assert.deepEqual(gameFromNavigation(undefined), DEFAULT_BUTTONS);
});

test('AltGr : le Ctrl gauche fantôme que Windows envoie juste avant Alt droit n’est pas un bouton', () => {
  assert.equal(altGrPhantomControl({ code: 'ControlLeft', at: 1000 }, 'AltRight', 1000), true);
  assert.equal(altGrPhantomControl({ code: 'ControlLeft', at: 1000 }, 'AltRight', 1000 + ALTGR_PHANTOM_MS), true);
  // Ctrl gauche appuyé exprès, puis Alt droit plus tard : deux boutons.
  assert.equal(altGrPhantomControl({ code: 'ControlLeft', at: 1000 }, 'AltRight', 1000 + ALTGR_PHANTOM_MS + 1), false);
  assert.equal(altGrPhantomControl({ code: 'ControlRight', at: 1000 }, 'AltRight', 1000), false);
  assert.equal(altGrPhantomControl({ code: 'ControlLeft', at: 1000 }, 'ShiftRight', 1000), false);
  assert.equal(altGrPhantomControl(undefined, 'AltRight', 1000), false);
  // Les touches modificatrices d'un encodeur sont toutes des boutons valables pour VPX (la touche Windows exceptée).
  for (const code of ['ControlLeft', 'ControlRight', 'ShiftLeft', 'ShiftRight', 'AltLeft', 'AltRight']) assert.equal(refusedKey(code), undefined, code);
});

test('PinOne en mode clavier : un MagnaSave mis sur l’aide-mémoire ou les réglages garde Ctrl en partie', () => {
  // 19/11/2026 : MagnaSave gauche « introuvable », sa ligne vide aux boutons du jeu.
  const navigation = { previous: 'ShiftLeft', next: 'ShiftRight', confirm: 'Digit1', back: 'Escape', help: 'ControlLeft', settings: 'ControlRight' };
  const game = gameFromNavigation(navigation);
  assert.equal(game.leftMagna, 'ControlLeft');
  assert.equal(game.rightMagna, 'ControlRight');
  assert.deepEqual(gameKeysTakenByNavigation(navigation), {});
  assert.deepEqual(buttonProblems(game), []);
  // Un MagnaSave pris comme Précédent de l'interface devient le flipper gauche du jeu : l'ancien
  // MagnaSave n'a plus de touche, et sa ligne le dit (repris par le flipper gauche).
  const magnaAsPrevious = { ...navigation, previous: 'ControlLeft', help: undefined };
  assert.equal(gameFromNavigation(magnaAsPrevious).leftMagna, undefined);
  assert.deepEqual(gameKeysTakenByNavigation(magnaAsPrevious), { leftMagna: 'Flipper gauche' });
  assert.equal(gameFromNavigation(magnaAsPrevious).leftFlipper, 'ControlLeft');
});

test('interface : ses boutons sont indépendants de ceux du jeu', () => {
  const buttons: CabinetButtons = { ...DEFAULT_BUTTONS, leftFlipper: joy(0), rightFlipper: joy(1), start: joy(2), exit: joy(3) };
  const navigation: NavigationButtons = { previous: 'KeyJ', next: 'KeyL', confirm: joy(9), back: 'KeyU', help: 'KeyI' };
  assert.deepEqual(navigationProblems(navigation), []);
  const keys = interfaceKeys({ buttons, navigation });
  assert.deepEqual(keys.previous, ['KeyJ', 'ArrowLeft', 'ArrowUp']);
  assert.deepEqual(keys.next, ['KeyL', 'ArrowRight', 'ArrowDown']);
  assert.deepEqual(keys.confirm, [joy(9), 'Enter', 'NumpadEnter']);
  assert.deepEqual(keys.exit, ['KeyU', 'Escape']);
  assert.deepEqual(keys.help, ['KeyI', 'KeyH', 'F1']);
  assert.deepEqual(keys.settings, ['KeyR']);
  // Les boutons du jeu ne pilotent plus l'interface.
  assert.ok(!Object.values(keys).flat().some((k) => [joy(0), joy(1), joy(2), joy(3)].includes(k)));
  // Relever le jeu autrement ne change pas l'interface.
  assert.deepEqual(navigationButtons({ buttons: { ...buttons, leftFlipper: 'KeyA' }, navigation }), navigation);
  // Un raccourci du clavier pris par un bouton, du jeu ou de l'interface, n'ouvre plus rien.
  assert.deepEqual(withoutButtonKeys(['KeyH', 'F1'], { buttons, navigation: { ...navigation, settings: 'F1' } }), ['KeyH']);
  assert.deepEqual(withoutButtonKeys(['KeyH', 'KeyT'], { buttons, navigation }), ['KeyH'], 'T est le tilt du jeu');
});

test('interface : les touches de secours du clavier gardent toujours leur rôle', () => {
  assert.match(refusedNavigationKey('previous', 'Enter')!, /Entrée reste la touche de secours « Valider »/);
  assert.match(refusedNavigationKey('confirm', 'Escape')!, /Échap reste la touche de secours « Retour et menu »/);
  assert.match(refusedNavigationKey('help', 'ArrowUp')!, /Flèche haut reste la touche de secours « Précédent »/);
  assert.equal(refusedNavigationKey('confirm', 'Enter'), undefined);
  assert.equal(refusedNavigationKey('back', 'Escape'), undefined);
  assert.match(refusedNavigationKey('next', 'Tab')!, /Tab est réservée/);
  assert.equal(refusedNavigationKey('next', joy(4)), undefined);
  // Relevé incohérent : l'interface revient sur les boutons du jeu, jamais impilotable.
  const twice: NavigationButtons = { previous: 'KeyJ', next: 'KeyJ', confirm: 'KeyK', back: 'KeyU' };
  assert.deepEqual(navigationProblems(twice), ['Précédent et Suivant : même touche (J)']);
  assert.deepEqual(navigationButtons({ navigation: twice }), navigationButtons(undefined));
  assert.deepEqual(navigationProblems({ previous: 'KeyJ', next: 'KeyL', confirm: 'KeyK' }), ['Retour et menu : aucune touche']);
});

test('interface : relevé au clavier et au joystick mélangés, Retour passe les facultatifs', () => {
  const pressed = ['KeyJ', joy(1), 'Enter', 'KeyU', 'KeyU', joy(5), joy(7), joy(6)];
  let keys: SetKeys = {};
  for (const [i, n] of NAVIGATION.entries()) {
    const record = recordKey(INTERFACE_KEYS, keys, n.id, pressed[i]!);
    assert.equal(record.refused, undefined, n.id);
    keys = record.keys;
  }
  assert.deepEqual(keys, { previous: 'KeyJ', next: joy(1), confirm: 'Enter', back: 'KeyU', settings: joy(5), desktop: joy(7), nightMode: joy(6) });
  // Une touche d'un autre bouton de l'interface passe au nouveau : Précédent, obligatoire, est à relever de nouveau.
  assert.deepEqual(recordKey(INTERFACE_KEYS, keys, 'help', 'KeyJ').taken, { id: 'previous', label: 'Précédent', required: true });
  // Le même bouton physique peut servir au jeu et à l'interface : chaque jeu ne refuse que ses propres doublons.
  assert.equal(recordKey(INTERFACE_KEYS, keys, 'help', 'ShiftLeft').refused, undefined);
  assert.deepEqual(keysToTry(INTERFACE_KEYS, keys, navigationButtons(undefined)), ['previous', 'next', 'confirm', 'back']);
  assert.deepEqual(keysToTry(INTERFACE_KEYS, keys, keys), []);
});

test('interface : enregistrée dans cabinet.json, absente de [Input], remise avec les touches par défaut', () => {
  const buttons: CabinetButtons = { ...DEFAULT_BUTTONS, leftFlipper: joy(0) };
  const navigation: NavigationButtons = { previous: 'KeyJ', next: 'KeyL', confirm: 'KeyK', back: 'KeyU' };
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-interface-'));
  try {
    saveCabinet(home, { ...cabinetWith(buttons), navigation });
    assert.deepEqual(loadCabinet(home)!.navigation, navigation);
    assert.deepEqual(loadCabinet(home)!.buttons, buttons);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
  // VPX ne lit que les boutons du jeu.
  const without = planVpxSync(cabinetWith(buttons), devPcDisplays(), VPX_FIRST_RUN).nextIni;
  const withNav = planVpxSync({ ...cabinetWith(buttons), navigation }, devPcDisplays(), VPX_FIRST_RUN).nextIni;
  assert.equal(withNav, without);
  assert.ok(!/Key;13\b|Key;15\b/.test(withNav ?? ''), 'ni J ni L dans [Input]');
  // Touches par défaut des encodeurs : les deux jeux.
  const reset = withDefaultButtons({ ...cabinetWith(buttons), navigation });
  assert.deepEqual(reset.buttons, DEFAULT_BUTTONS);
  assert.deepEqual(reset.navigation, { previous: 'ShiftLeft', next: 'ShiftRight', confirm: 'Digit1', back: 'Escape' });
});

test('bouton « Bureau Windows » de l’interface : facultatif, sans touche de secours, ouvre et referme le bureau', () => {
  const desktop = NAVIGATION.find((n) => n.id === 'desktop')!;
  assert.equal(desktop.required, false);
  assert.deepEqual(desktop.fallback, [], 'Ctrl+Maj+D, raccourci du clavier, se lit à part');
  // Sans bouton relevé, aucune touche (pas de lettre du clavier qui ouvrirait le bureau) ; relevé, son bouton seul.
  assert.deepEqual(interfaceKeys(undefined).desktop, []);
  const source = { buttons: { ...DEFAULT_BUTTONS }, navigation: { ...navigationButtons({ buttons: { ...DEFAULT_BUTTONS } }), desktop: joy(9) } };
  assert.deepEqual(interfaceKeys(source).desktop, [joy(9)]);
  // Ni MagnaSave ni bascule des zones sur le bouton du bureau.
  const magna = { ...source, buttons: { ...DEFAULT_BUTTONS, leftMagna: joy(9) } };
  assert.deepEqual(collectionKeys(magna).previous, []);
  assert.ok(!zoneSwitchKeys(magna).includes(joy(9)));
  // Le menu l'ouvre de n'importe quel écran, et au bureau le même bouton de joystick ramène le menu.
  const frontend = frontendSource();
  assert.match(frontend, /function handleKey[\s\S]*?if \(is\(KEYS\.desktop\)\) return[^\n]*restoreFromDesktop\(\)[^\n]*showDesktop\(\)/);
  assert.match(frontend, /function showDesktop[\s\S]*?desktopButton = watchDesktopButton\(/);
  assert.match(frontend, /function restoreFromDesktop[\s\S]*?desktopButton\?\.\(\);/);
  // Le geste est écrit là où il agit : aide-mémoire et entrée « Bureau Windows ».
  assert.match(frontend, /\['shortcut\.desktop'[^\n]*KEYS\.desktop/);
});

test('l’interface lit ses propres boutons partout, jamais ceux du jeu seuls', () => {
  const read = (...parts: string[]) => fs.readFileSync(path.join(__dirname, '..', '..', '..', '..', ...parts), 'utf8');
  for (const file of ['frontend.ts', 'vr-frontend.ts', 'vision3d-menu.ts', 'frontend-gate.ts', 'settings.ts', 'wizard.ts']) {
    const src = read('app', 'src', file);
    // navigationKeys, interfaceKeys, withoutButtonKeys reçoivent la borne (ses deux jeux), pas ses seuls boutons de jeu.
    assert.doesNotMatch(src, /(navigationKeys|interfaceKeys|withoutButtonKeys)\([^)]*\?\.buttons\b/, file);
    assert.doesNotMatch(src, /(navigationKeys|interfaceKeys)\(buttons\b/, file);
  }
  assert.match(frontendSource(), /function menuKeysFor\(cabinet: ButtonsSource\)[\s\S]*?interfaceKeys\(cabinet\)/);
});

test('fenêtre au-dessus du menu (« Récupérer ») : aucune fenêtre de la borne ne repasse devant elle', () => {
  // Vraie borne à Pinscape (0.1.3-essai.2) : au premier clic dans « Récupérer », le fronton
  // reprenait le focus et passait devant. Toute fenêtre mise « toujours au-dessus » doit
  // reprendre le focus quand une autre fenêtre de l'application le prend.
  const dir = path.join(__dirname, '..', '..', '..', '..', 'app', 'src');
  const onTop = fs.readdirSync(dir).filter((f) => f.endsWith('.ts') && /\.setAlwaysOnTop\(true/.test(fs.readFileSync(path.join(dir, f), 'utf8')));
  assert.ok(onTop.includes('acquire-window.ts'));
  // Témoin de l'enregistrement d'une partie et invitation d'un ami pendant la partie : au-dessus de
  // VPX, jamais focalisés ni cliquables ; reprendre le focus le volerait à VPX. Ils le disent par
  // leurs options, vérifiées ici. De même le pointeur du téléphone, sur la fenêtre « Récupérer » :
  // focalisé, il prendrait le clavier à la page qu'on pilote.
  const neverFocused = ['game-recording.ts', 'game-notice.ts', 'remote-pointer.ts', 'pointer-fallback.ts'];
  for (const f of neverFocused) {
    const source = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.match(source, /focusable: false,[\s\S]*?alwaysOnTop: true/, `${f} : fenêtre au-dessus non focalisable`);
    assert.match(source, /setIgnoreMouseEvents\(true\)/, `${f} : les clics la traversent`);
    assert.match(source, /showInactive\(\)/, `${f} : montrée sans prendre le focus`);
    assert.doesNotMatch(source, /\.focus\(\)|\.show\(\)/, `${f} : jamais de focus`);
  }
  // Pastille du volume de la borne, au menu comme en partie : la fenêtre de game-notice.ts, remise devant par elle.
  const badge = fs.readFileSync(path.join(dir, 'cabinet-volume.ts'), 'utf8');
  assert.match(badge, /\boverlay\(/,'cabinet-volume.ts : la fenêtre non focalisable de game-notice.ts');
  assert.doesNotMatch(badge, /\.focus\(\)|\.show\(\)|createWindow/, 'cabinet-volume.ts : jamais de focus');
  for (const f of onTop.filter((f) => !neverFocused.includes(f))) {
    const source = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.match(source, /app\.on\('browser-window-focus'[\s\S]*?app\.off\('browser-window-focus'/, `${f} : le focus pris par une autre fenêtre doit lui revenir`);
    assert.match(source, /\.moveTop\(\)/, `${f} : la fenêtre doit repasser devant`);
  }
  const acquire = fs.readFileSync(path.join(dir, 'acquire-window.ts'), 'utf8');
  // Gardée devant dès sa création, avec ses sorties toujours possibles (Exit sans focus, page figée).
  assert.match(acquire, /keepInFront\(win\);[\s\S]{0,2500}win\.on\('closed'/);
});

test('porte du monnayeur et ses boutons − et + : relevés, écrits dans [Input], dits par l’aide-mémoire', () => {
  // 12/11/2026, Medieval Madness trop faible sur le PinCab : le volume est celui de la ROM (NVRAM),
  // réglé porte ouverte par ses boutons − et + (VPMKeys.vbs : keyCoinDoor, keyDown, keyUp). Des
  // boutons libres de la borne doivent pouvoir les tenir, au joystick comme au clavier.
  assert.deepEqual(
    ['coinDoor', 'serviceDown', 'serviceUp'].map((id) => [buttonInfo(id as ButtonId).vpx, buttonInfo(id as ButtonId).required, DEFAULT_BUTTONS[id as ButtonId]]),
    [[['CoinDoor'], false, 'End'], [['Service2'], false, 'Digit8'], [['Service3'], false, 'Digit9']],
  );
  // Les touches par défaut sont celles de VPX : rien de réécrit sans relevé.
  assert.equal(VPX_INPUT_DEFAULTS.CoinDoor, sdlScancode('End'));
  assert.equal(VPX_INPUT_DEFAULTS.Service2, sdlScancode('Digit8'));
  assert.equal(VPX_INPUT_DEFAULTS.Service3, sdlScancode('Digit9'));

  let keys: CabinetButtons = { ...DEFAULT_BUTTONS };
  for (const [id, code] of [['coinDoor', joy(20)], ['serviceDown', joy(21)], ['serviceUp', 'KeyU']] as const) {
    const record = recordButton(keys, id, code);
    assert.equal(record.refused, undefined, `${id} : ${record.refused}`);
    keys = record.keys;
  }
  assert.deepEqual(buttonProblems(keys), []);
  const ini = planVpxSync(cabinetWith(keys), devPcDisplays(), VPX_FIRST_RUN).nextIni!;
  assert.equal(input(ini, 'CoinDoor'), `${joy(20)} | Key;77`, 'joystick : la touche Fin de VPX reste');
  assert.equal(input(ini, 'Service2'), `${joy(21)} | Key;37`);
  assert.equal(input(ini, 'Service3'), 'Key;24', 'clavier : la touche relevée remplace 9');
  assert.deepEqual(gameKeys(keys).find(([title]) => title === 'Volume du jeu : porte, −, +'), ['Volume du jeu : porte, −, +', 'Bouton 21 du joystick / Bouton 22 du joystick / U']);

  // Relevé fait avant ces boutons (cabinet.json sans eux) : Fin, 8 et 9 restent ceux de VPX.
  const before: CabinetButtons = { ...DEFAULT_BUTTONS, coinDoor: undefined, serviceDown: undefined, serviceUp: undefined };
  const old = planVpxSync(cabinetWith(before), devPcDisplays(), VPX_FIRST_RUN).nextIni!;
  for (const action of ['CoinDoor', 'Service2', 'Service3']) assert.equal(input(old, action) ?? `Key;${VPX_INPUT_DEFAULTS[action]}`, `Key;${VPX_INPUT_DEFAULTS[action]}`, action);
  assert.equal(gameKeys(before).some(([title]) => title.startsWith('Volume du jeu')), false);
});

test('réglages en partie : des MagnaSave restées au clavier sur une borne à manette n’enferment pas le joueur', () => {
  const joy = (n: number) => `SDLJoy_0300000000000000000000000000000a_3;${n}`;
  const borne: CabinetButtons = { leftFlipper: joy(7), rightFlipper: joy(8), plunger: joy(4), start: joy(0), credit: joy(5), exit: joy(6), leftMagna: 'KeyG', rightMagna: 'ControlRight' };
  // Un relevé valable : sinon les écrans retombent sur les touches par défaut (buttonKeys).
  assert.deepEqual(buttonProblems(borne), []);
  assert.equal(magnasInDoubt(borne), true);
  assert.deepEqual(inGameMenuChords(borne), [['credit', 'start'], ['leftMagna', 'rightMagna']]);
  assert.deepEqual(inGameMenuButtons(borne), ['credit', 'start']);
  assert.match(inGameHintText(borne), /Crédit et Start/);
  // MagnaSave câblées, borne au clavier, ou borne sans MagnaSave : une seule combinaison.
  const wired = { ...borne, leftMagna: joy(9), rightMagna: joy(10) };
  assert.deepEqual(inGameMenuChords(wired), [['leftMagna', 'rightMagna']]);
  assert.deepEqual(inGameMenuChords(buttonKeys(undefined)), [['leftMagna', 'rightMagna']]);
  assert.deepEqual(inGameMenuChords({ ...borne, leftMagna: '', rightMagna: '' }), [['credit', 'start']]);
  // Les phrases des écrans nomment la combinaison de la borne, pas une combinaison écrite d'avance.
  assert.equal(inGameMenuPhrase(borne), 'Crédit + Start');
  assert.equal(inGameMenuPhrase(wired), 'les deux MagnaSave');
  assert.equal(inGameMenuPhrase(undefined), 'les deux MagnaSave');
  for (const file of ['in-game-menu', 'library', 'menu-dmd', 'settings']) {
    const source = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', `${file}.ts`), 'utf8');
    assert.match(source, /\binGameMenuPhrase\(/, file);
    assert.doesNotMatch(source, /t\('[^'\n]*\(les deux MagnaSave|t\('[^'\n]*partie, les deux MagnaSave ensemble\)/, file);
  }
});
