// Un bouton de l'interface lu aussi en partie (le mode nuit) ne partage jamais sa touche avec un bouton
// du jeu : un appui ferait les deux. Rapport d'un joueur (13/12/2026) : le mode nuit de l'interface sur
// son bouton Exit ; chaque sortie de partie allumait ou éteignait le mode nuit.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buttonProblems,
  DEFAULT_BUTTONS,
  defaultNavigation,
  inGameClashes,
  joystickCode,
  NAVIGATION,
  navigationButtons,
  recordKey,
  refusedInGameKey,
  withoutInGameClashes,
  INTERFACE_KEYS,
} from '../buttons';
import type { CabinetButtons, NavigationButtons } from '../model';

const DEVICE = `SDLJoy_${'0'.repeat(32)}_1`;
const EXIT = joystickCode(DEVICE, 6);
const OTHER = joystickCode(DEVICE, 12);
const buttons: CabinetButtons = { ...DEFAULT_BUTTONS, exit: EXIT };
const navigation: NavigationButtons = { ...defaultNavigation(DEFAULT_BUTTONS), nightMode: EXIT };

test('les boutons du jeu de l’essai sont valables', () => {
  assert.deepEqual(buttonProblems(buttons), []);
});

test('seul le mode nuit est lu en partie parmi les boutons de l’interface', () => {
  assert.deepEqual(NAVIGATION.filter((n) => n.inGame).map((n) => n.id), ['nightMode']);
});

test('le mode nuit de l’interface sur Exit est repéré', () => {
  const clashes = inGameClashes(navigation, buttons);
  assert.equal(clashes.length, 1);
  assert.equal(clashes[0]!.id, 'nightMode');
  assert.equal(clashes[0]!.game, 'exit');
  assert.equal(clashes[0]!.code, EXIT);
});

test('le bouton avancé « Mode nuit » du jeu sur la même touche n’est pas un doublon', () => {
  assert.deepEqual(inGameClashes({ ...navigation, nightMode: OTHER }, { ...buttons, nightMode: OTHER }), []);
});

test('un bouton de l’interface qui ne sert pas en partie peut partager la touche d’un bouton du jeu', () => {
  const { nightMode: _, ...withoutNight } = navigation;
  assert.deepEqual(inGameClashes({ ...withoutNight, help: EXIT }, buttons), []);
  assert.equal(refusedInGameKey('help', EXIT, buttons), undefined);
});

test('le doublon n’est pas en vigueur et ne s’enregistre pas', () => {
  assert.equal(navigationButtons({ buttons, navigation }).nightMode, undefined);
  assert.equal(withoutInGameClashes(navigation, buttons).nightMode, undefined);
  assert.equal(withoutInGameClashes(navigation, buttons).back, navigation.back);
  assert.equal(navigationButtons({ buttons, navigation: { ...navigation, nightMode: OTHER } }).nightMode, OTHER);
});

test('l’assistant refuse le mode nuit de l’interface sur un bouton du jeu', () => {
  assert.match(refusedInGameKey('nightMode', EXIT, buttons) ?? '', /Exit/);
  assert.equal(refusedInGameKey('nightMode', OTHER, buttons), undefined);
  // Retour passe toujours ce bouton facultatif (recordKey), même s'il est aussi un bouton du jeu.
  assert.equal(recordKey(INTERFACE_KEYS, navigation, 'nightMode', navigation.back!).skipped, true);
});
