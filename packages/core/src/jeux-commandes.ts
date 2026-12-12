// Jeux (04/12/2026) : les boutons de la borne traduits en touches que le jeu attend. Chaque jeu a un
// modèle (Course, Plateforme, Tir, ou Aucun pour un jeu qui lit lui-même une manette) et ses réglages
// bouton par bouton. Aucun pilote à installer : ce sont des touches du clavier envoyées au jeu quand il a
// le premier plan (app/src/jeux-lancement.ts).
//
// Les boutons de navigation de la borne (Précédent, Suivant, Valider, Retour) naviguent aussi dans les
// jeux (05/12/2026) : ils passent avant tout le reste, les autres actions du jeu prennent les boutons
// libres, Start en dernier recours (gameLayout).
//
// Un encodeur clavier garde sa touche physique, que le jeu reçoit aussi : seule la touche prévue est
// ajoutée, et seulement quand elle diffère.

import { buttonKeys, navigationButtons, windowsVk, type ButtonsSource } from './buttons';
import { t } from './i18n';
import type { ButtonId } from './model';
import { isJoystickCode, joystickKeysFor } from './pinballfx-cabinet';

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

/** Une action du jeu hors navigation, et le bouton où elle tombe le mieux. */
export interface GameAction {
  key: string;
  button: GameButton;
}

/**
 * Ce qu'un jeu attend. Ses menus se parcourent aux flèches et se quittent par Échap ; `validate` est la
 * touche qui y valide ('' : le jeu lit lui-même une manette). `actions` : le reste, du plus utile au moins
 * utile, car une borne dont la navigation occupe les MagnaSave n'a pas toujours de bouton pour tout.
 */
export interface GameControls {
  validate: string;
  actions: readonly GameAction[];
  /** La touche de pause d'un jeu qu'Échap quitte : Échap ne lui est jamais envoyée, Exit bref envoie la pause. */
  pause?: string;
  /** Ce que fait chaque touche dans ce jeu, dans l'ordre où l'écran des commandes les montre. */
  readonly moves?: readonly GameMove[];
}

/** Une action du jeu, nommée pour le joueur. */
export interface GameMove {
  key: string;
  label: string;
}

export const PROFILE_CONTROLS: Readonly<Record<GameProfile, GameControls>> = {
  course: { validate: 'Enter', actions: [{ key: 'ArrowUp', button: 'rightMagna' }, { key: 'ArrowDown', button: 'leftMagna' }, { key: 'Space', button: 'plunger' }] },
  plateforme: { validate: 'Enter', actions: [{ key: 'Space', button: 'plunger' }, { key: 'ArrowDown', button: 'leftMagna' }, { key: 'ArrowUp', button: 'rightMagna' }] },
  tir: { validate: 'KeyZ', actions: [{ key: 'KeyX', button: 'plunger' }, { key: 'ArrowUp', button: 'rightMagna' }, { key: 'ArrowDown', button: 'leftMagna' }, { key: 'KeyZ', button: 'plunger' }] },
  aucun: { validate: '', actions: [] },
};

/**
 * Un jeu d'arcade d'un émulateur (MAME, 10/12/2026) : les touches par défaut de l'émulateur. Les boutons 4
 * à 6 passent par le pavé numérique : MAME lit l'emplacement des touches, et Z n'est pas au même endroit sur
 * un clavier AZERTY (app/src/mame.ts lui dit où les lire). Valider (Start) est « 1 joueur », les flippers sont gauche et droite, les MagnaSave le
 * crédit et le tir ; Exit bref met en pause. Les actions qui ne trouvent pas de bouton sur la borne sont
 * sur la manette (jeux-manettes.ts), et toutes se règlent.
 */
export const ARCADE_CONTROLS: GameControls = {
  validate: 'Digit1',
  pause: 'F5',
  actions: [
    { key: 'Digit5', button: 'leftMagna' },
    { key: 'ControlLeft', button: 'plunger' },
    { key: 'AltLeft', button: 'rightMagna' },
    { key: 'Space', button: 'start' },
  ],
  get moves(): readonly GameMove[] {
    return [
      { key: 'ArrowLeft', label: t('Gauche') },
      { key: 'ArrowRight', label: t('Droite') },
      { key: 'ArrowUp', label: t('Vers le haut') },
      { key: 'ArrowDown', label: t('Vers le bas') },
      { key: 'Digit5', label: t('Crédit') },
      { key: 'Digit1', label: t('1 joueur') },
      { key: 'ControlLeft', label: t('Tir, bouton 1') },
      { key: 'AltLeft', label: t('Bouton 2') },
      { key: 'Space', label: t('Bouton 3') },
      { key: 'Numpad1', label: t('Bouton 4') },
      { key: 'Numpad3', label: t('Bouton 5') },
      { key: 'Numpad9', label: t('Bouton 6') },
      { key: 'F5', label: t('Pause') },
    ];
  },
};

export interface GameLayout {
  /** Touche envoyée par bouton de jeu de la borne. */
  keys: GameKeys;
  /** Boutons de navigation qui ne sont aucun bouton de jeu : code sur la borne et touche. */
  others: [string, string][];
}

/** Où vont les actions dont le bouton naturel est pris ; Start en dernier recours. */
const SPARE: readonly GameButton[] = ['plunger', 'leftMagna', 'rightMagna', 'leftFlipper', 'rightFlipper', 'start'];

/** Les touches d'un jeu sur cette borne : la navigation d'abord, les autres actions sur les boutons libres. */
export function gameLayout(source: ButtonsSource, controls: GameControls): GameLayout {
  const cabinet = buttonKeys(source?.buttons);
  const nav = navigationButtons(source);
  const keys: Partial<GameKeys> = {};
  const others: [string, string][] = [];
  const manette = !controls.validate;
  const roles: [string | undefined, string][] = manette
    ? [[nav.back, 'Escape']]
    : [
        [nav.previous, 'ArrowLeft'],
        [nav.next, 'ArrowRight'],
        [nav.confirm, controls.validate],
        [nav.back, controls.pause ?? 'Escape'],
      ];
  for (const [code, key] of roles) {
    if (!code) continue;
    const button = GAME_BUTTONS.find((b) => cabinet[b] === code);
    // Sans Échap, le bouton Retour reste libre pour une action du jeu : la pause est sur Exit bref.
    if (button) {
      if (key !== controls.pause) keys[button] ??= key;
    } else if (!others.some(([c]) => c === code)) others.push([code, key]);
  }
  const free = (button: GameButton) => keys[button] === undefined;
  const sent = (key: string) => Object.values(keys).includes(key) || others.some(([, k]) => k === key);
  if (!manette) {
    for (const action of controls.actions) {
      if (sent(action.key)) continue;
      const button = free(action.button) ? action.button : SPARE.find(free);
      if (button) keys[button] = action.key;
    }
    // Les boutons restés libres reprennent leur geste naturel, même déjà envoyé ailleurs.
    const natural: GameAction[] = [...controls.actions, { key: 'ArrowLeft', button: 'leftFlipper' }, { key: 'ArrowRight', button: 'rightFlipper' }];
    if (controls.pause) natural.push({ key: controls.pause, button: 'start' });
    for (const action of natural) {
      if (free(action.button)) keys[action.button] = action.key;
    }
  }
  keys.exit ??= controls.pause ?? 'Escape';
  return { keys: { ...NO_KEYS, ...keys }, others };
}

const NO_KEYS: Readonly<GameKeys> = { leftFlipper: '', rightFlipper: '', leftMagna: '', rightMagna: '', plunger: '', start: '', exit: '' };

const profileKeys = (profile: GameProfile): Readonly<GameKeys> => gameLayout(undefined, PROFILE_CONTROLS[profile]).keys;

/** Les touches de chaque modèle sur une borne aux boutons d'origine (Valider sur Start, Retour sur Exit). */
export const PROFILE_KEYS: Readonly<Record<GameProfile, Readonly<GameKeys>>> = {
  course: profileKeys('course'),
  plateforme: profileKeys('plateforme'),
  tir: profileKeys('tir'),
  aucun: profileKeys('aucun'),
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
  'Numpad1',
  'Numpad3',
  'Numpad9',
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
  const pad = /^Numpad(\d)$/.exec(code)?.[1];
  if (pad) return t('Pavé {n}', { n: pad });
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

/** Ce qu'il faut envoyer au jeu pour chaque bouton de la borne ; `others` : voir GameLayout. */
export function gameBindings(source: ButtonsSource, keys: Readonly<GameKeys>, others: GameLayout['others'] = []): GameBindings {
  const cabinet = buttonKeys(source?.buttons);
  const table: Partial<Record<ButtonId, string[]>> = {};
  const keyboard = new Map<string, string[]>();
  for (const button of GAME_BUTTONS) {
    const key = keys[button];
    if (button === 'exit' || !key || windowsVk(key) === undefined) continue;
    table[button] = [key];
    const code = cabinet[button];
    if (!code || isJoystickCode(code) || windowsVk(code) === undefined || windowsVk(code) === windowsVk(key)) continue;
    keyboard.set(code, [...new Set([...(keyboard.get(code) ?? []), key])]);
  }
  const joystick = joystickKeysFor(source, table);
  for (const [code, key] of others) {
    if (windowsVk(key) === undefined) continue;
    if (isJoystickCode(code)) joystick.set(code, [key]);
    // Le jeu reçoit déjà cette touche : rien à ajouter, mais le bouton reste surveillé (téléphone à accepter, écran rallumé).
    else if (windowsVk(code) !== undefined) keyboard.set(code, windowsVk(code) === windowsVk(key) ? [] : [key]);
  }
  const code = cabinet.exit ?? '';
  // Un encodeur qui envoie déjà cette touche : le jeu l'a reçue, rien à ajouter.
  const native = Boolean(code) && !code.startsWith('SDLJoy_') && windowsVk(code) === windowsVk(keys.exit);
  return { joystick, keyboard, exit: { code, key: native || windowsVk(keys.exit) === undefined ? '' : keys.exit } };
}

/** Le bouton de jeu de la borne qui porte ce code ; undefined : aucun (il ne peut rien envoyer à un jeu). */
export function gameButtonOf(source: ButtonsSource, code: string): GameButton | undefined {
  const cabinet = buttonKeys(source?.buttons);
  return GAME_BUTTONS.find((b) => cabinet[b] === code);
}

/**
 * Donne l'action `key` au bouton `button`. Si ce que ce bouton faisait n'est plus envoyé par aucun autre,
 * il passe au bouton qui tenait `key` : les deux échangent. `sentElsewhere` : les touches des boutons de
 * navigation hors des boutons de jeu. Rend les boutons à changer.
 */
export function assignGameKey(keys: Readonly<GameKeys>, button: GameButton, key: string, sentElsewhere: readonly string[] = []): Partial<GameKeys> {
  const old = keys[button];
  if (old === key) return {};
  const changes: Partial<GameKeys> = { [button]: key };
  const kept = !old || sentElsewhere.includes(old) || GAME_BUTTONS.some((b) => b !== button && keys[b] === old);
  const holder = GAME_BUTTONS.find((b) => b !== button && keys[b] === key);
  if (!kept && holder) changes[holder] = old;
  return changes;
}
