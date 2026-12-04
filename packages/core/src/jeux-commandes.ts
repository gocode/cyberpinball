// Jeux (04/12/2026) : les boutons de la borne traduits en touches que le jeu attend. Chaque jeu a un
// modèle (Course, Plateforme, Tir, ou Aucun pour un jeu qui lit lui-même une manette) et ses réglages
// bouton par bouton. Aucun pilote à installer : ce sont des touches du clavier envoyées au jeu quand il a
// le premier plan (app/src/jeux-lancement.ts).
//
// Un encodeur clavier garde sa touche physique, que le jeu reçoit aussi : seule la touche prévue est
// ajoutée, et seulement quand elle diffère.

import { buttonKeys, windowsVk, type ButtonsSource } from './buttons';
import { t } from './i18n';
import type { ButtonId } from './model';
import { joystickKeysFor } from './pinballfx-cabinet';

export type GameButton = Extract<ButtonId, 'leftFlipper' | 'rightFlipper' | 'leftMagna' | 'rightMagna' | 'plunger' | 'start' | 'exit'>;

/** Boutons réglables, dans l'ordre des écrans. Exit : l'appui bref seulement ; tenu, il quitte toujours le jeu. */
export const GAME_BUTTONS: readonly GameButton[] = ['leftFlipper', 'rightFlipper', 'leftMagna', 'rightMagna', 'plunger', 'start', 'exit'];

/** Exit tenu ce temps : le jeu se ferme, la roue revient. */
export const GAME_EXIT_HOLD_MS = 1000;

export function gameButtonLabel(button: GameButton): string {
  switch (button) {
    case 'leftFlipper':
      return t('Flipper gauche');
    case 'rightFlipper':
      return t('Flipper droit');
    case 'leftMagna':
      return t('MagnaSave gauche');
    case 'rightMagna':
      return t('MagnaSave droit');
    case 'plunger':
      return t('Lanceur');
    case 'start':
      return 'Start';
    case 'exit':
      return t('Exit, appui bref');
  }
}

/** Touche envoyée par bouton (KeyboardEvent.code) ; '' : rien. */
export type GameKeys = Record<GameButton, string>;

export type GameProfile = 'course' | 'plateforme' | 'tir' | 'aucun';
export const GAME_PROFILES: readonly GameProfile[] = ['course', 'plateforme', 'tir', 'aucun'];

export function gameProfileLabel(profile: GameProfile): string {
  switch (profile) {
    case 'course':
      return t('Course');
    case 'plateforme':
      return t('Plateforme');
    case 'tir':
      return t('Tir');
    case 'aucun':
      return t('Aucun (manette)');
  }
}

const ARROWS = { leftFlipper: 'ArrowLeft', rightFlipper: 'ArrowRight', leftMagna: 'ArrowDown', rightMagna: 'ArrowUp' } as const;

export const PROFILE_KEYS: Readonly<Record<GameProfile, Readonly<GameKeys>>> = {
  course: { ...ARROWS, plunger: 'Space', start: 'Escape', exit: 'Escape' },
  plateforme: { ...ARROWS, plunger: 'Space', start: 'Enter', exit: 'Escape' },
  tir: { ...ARROWS, plunger: 'KeyZ', start: 'KeyX', exit: 'Escape' },
  aucun: { leftFlipper: '', rightFlipper: '', leftMagna: '', rightMagna: '', plunger: '', start: '', exit: 'Escape' },
};

/** Touches proposées dans la liste d'un bouton. */
export const GAME_KEY_CHOICES: readonly string[] = [
  '',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Space',
  'Enter',
  'Escape',
  'ShiftLeft',
  'ControlLeft',
  'AltLeft',
  'Tab',
  'Backspace',
  'KeyA',
  'KeyC',
  'KeyD',
  'KeyE',
  'KeyP',
  'KeyQ',
  'KeyR',
  'KeyS',
  'KeyV',
  'KeyW',
  'KeyX',
  'KeyZ',
  'Digit1',
  'Digit5',
  'F1',
  'F2',
  'F5',
];

export function gameKeyLabel(code: string): string {
  switch (code) {
    case '':
      return t('Rien');
    case 'ArrowLeft':
      return t('Flèche gauche');
    case 'ArrowRight':
      return t('Flèche droite');
    case 'ArrowUp':
      return t('Flèche haut');
    case 'ArrowDown':
      return t('Flèche bas');
    case 'Space':
      return t('Espace');
    case 'Enter':
      return t('Entrée');
    case 'Escape':
      return t('Échap');
    case 'ShiftLeft':
      return t('Maj');
    case 'ControlLeft':
      return t('Ctrl');
    case 'AltLeft':
      return 'Alt';
    case 'Tab':
      return 'Tab';
    case 'Backspace':
      return t('Retour arrière');
  }
  const letter = /^Key([A-Z])$/.exec(code)?.[1];
  if (letter) return letter;
  const digit = /^Digit(\d)$/.exec(code)?.[1];
  if (digit) return digit;
  return code;
}

export interface GameBindings {
  /** Bouton de joystick de la borne → touches à tenir dans le jeu tant qu'il est enfoncé. */
  joystick: Map<string, string[]>;
  /** Touche d'un encodeur clavier → touches à ajouter à la sienne. */
  keyboard: Map<string, string[]>;
  /** Exit : son code sur la borne, et la touche d'un appui bref ('' : rien à envoyer). */
  exit: { code: string; key: string };
}

/** Ce qu'il faut envoyer au jeu pour chaque bouton de la borne. */
export function gameBindings(source: ButtonsSource, keys: Readonly<GameKeys>): GameBindings {
  const cabinet = buttonKeys(source?.buttons);
  const table: Partial<Record<ButtonId, string[]>> = {};
  const keyboard = new Map<string, string[]>();
  for (const button of GAME_BUTTONS) {
    const key = keys[button];
    if (button === 'exit' || !key || windowsVk(key) === undefined) continue;
    table[button] = [key];
    const code = cabinet[button];
    if (!code || code.startsWith('SDLJoy_') || windowsVk(code) === undefined || windowsVk(code) === windowsVk(key)) continue;
    keyboard.set(code, [...new Set([...(keyboard.get(code) ?? []), key])]);
  }
  const code = cabinet.exit ?? '';
  // Un encodeur qui envoie déjà cette touche : le jeu l'a reçue, rien à ajouter.
  const native = Boolean(code) && !code.startsWith('SDLJoy_') && windowsVk(code) === windowsVk(keys.exit);
  return { joystick: joystickKeysFor(source, table), keyboard, exit: { code, key: native || windowsVk(keys.exit) === undefined ? '' : keys.exit } };
}
