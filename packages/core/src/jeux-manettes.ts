// Manettes dans les jeux d'arcade (12/12/2026) : Cyber Pinball lit la manette (SDL, joystick.ts) et envoie
// au jeu les touches des actions, comme il le fait des boutons de la borne. Une seule voie pour tout :
// aucun bouton n'agit deux fois, la carte de la borne n'est jamais prise pour le joueur 1, et chaque
// bouton se règle. La première manette est le joueur 1, la deuxième le joueur 2.
//
// Les réglages valent pour tous les jeux d'arcade et pour toutes les manettes du même modèle (leur GUID) :
// deux manettes identiques changent de rang au gré des branchements, pas leurs boutons.

import { buttonKeys, COIN_BUTTONS, joystickGuid, keyLabel, windowsVk, type ButtonsSource } from './buttons';
import { t } from './i18n';
import { GAME_BUTTONS } from './jeux-commandes';
import { isJoystickCode } from './pinballfx-cabinet';

export type PadButton = 'south' | 'east' | 'west' | 'north' | 'back' | 'start' | 'leftShoulder' | 'rightShoulder' | 'up' | 'down' | 'left' | 'right';

/** Une manette que SDL reconnaît : le code de chacun de ses boutons, et les axes de son stick gauche. */
export interface PadLayout {
  buttons: Partial<Record<PadButton, string>>;
  stick?: { x: number; y: number };
}

export interface PadDevice {
  /** Identifiant de VPX : « SDLJoy_<GUID>_<rang> ». */
  id: string;
  name: string;
  axes?: number;
  /** Absent : un joystick que SDL ne connaît pas, à régler bouton par bouton. */
  pad?: PadLayout;
}

/** Par modèle de manette (GUID) : bouton (le code sans l'appareil) → touche de l'action. */
export type PadSettings = Readonly<Record<string, Readonly<Record<string, string>>>>;

/** Les actions d'un jeu d'arcade, sous la touche du joueur 1, et la touche de la même action pour le joueur 2. */
export const PLAYER_TWO_KEYS: Readonly<Record<string, string>> = {
  Digit5: 'Digit6',
  Digit1: 'Digit2',
  ControlLeft: 'KeyH',
  AltLeft: 'KeyU',
  Space: 'KeyP',
  Numpad1: 'F13',
  Numpad3: 'F14',
  Numpad9: 'F15',
  ArrowLeft: 'KeyD',
  ArrowRight: 'KeyG',
  ArrowUp: 'KeyR',
  ArrowDown: 'KeyF',
};

const PAD_KEYS: Readonly<Record<PadButton, string>> = {
  south: 'ControlLeft',
  east: 'AltLeft',
  west: 'Space',
  north: 'Numpad1',
  leftShoulder: 'Numpad3',
  rightShoulder: 'Numpad9',
  back: 'Digit5',
  start: 'Digit1',
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
};

const suffixOf = (device: string, code: string) => code.slice(device.length + 1);
const ownerOf = (code: string) => code.slice(0, code.indexOf(';'));

/** Les boutons conseillés d'une manette reconnue ; vide : un joystick à régler. */
export function defaultPadKeys(device: PadDevice): Record<string, string> {
  const keys: Record<string, string> = {};
  for (const [button, code] of Object.entries(device.pad?.buttons ?? {}) as [PadButton, string][]) keys[suffixOf(device.id, code)] = PAD_KEYS[button];
  return keys;
}

/** Les boutons de cette manette : ceux que le joueur a réglés, sinon les conseillés. */
export function padKeysOf(device: PadDevice, settings: PadSettings | undefined): Readonly<Record<string, string>> {
  return settings?.[joystickGuid(device.id) ?? ''] ?? defaultPadKeys(device);
}

/** La manette branchée d'où vient ce bouton ; un bouton de jeu de la borne n'en est pas un. */
export function padOf(pads: readonly PadDevice[], source: ButtonsSource, code: string): PadDevice | undefined {
  if (!isJoystickCode(code) || cabinetCodes(source).has(code)) return undefined;
  const id = ownerOf(code);
  return pads.find((p) => p.id === id);
}

/**
 * Les codes des boutons de jeu et des monnayeurs de la borne. Un bouton de manette qui ne sert qu'à naviguer dans Cyber
 * Pinball (A pour valider) n'en est pas un : dans un jeu d'arcade, il tire.
 */
function cabinetCodes(source: ButtonsSource): Set<string> {
  const cabinet = buttonKeys(source?.buttons);
  return new Set([...GAME_BUTTONS, ...COIN_BUTTONS].map((b) => cabinet[b]).filter((c): c is string => Boolean(c)));
}

/**
 * Donne l'action `key` au bouton `code` de la manette. Si ce que ce bouton faisait n'est plus sur aucun
 * autre, il passe au bouton qui tenait `key` : les deux échangent, comme sur la borne (assignGameKey).
 */
export function assignPadKey(settings: PadSettings | undefined, device: PadDevice, code: string, key: string): PadSettings {
  const guid = joystickGuid(device.id);
  if (!guid) return settings ?? {};
  const keys = { ...padKeysOf(device, settings) };
  const button = suffixOf(device.id, code);
  const old = keys[button];
  if (old === key) return settings ?? {};
  const holder = Object.keys(keys).find((b) => b !== button && keys[b] === key);
  keys[button] = key;
  if (old && holder && !Object.values(keys).includes(old)) keys[holder] = old;
  return { ...settings, [guid]: keys };
}

/** Relit les réglages du fichier ; undefined : aucun. */
export function parsePadSettings(raw: unknown): PadSettings | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const settings: Record<string, Record<string, string>> = {};
  for (const [guid, buttons] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^[0-9a-f]{32}$/.test(guid) || !buttons || typeof buttons !== 'object') continue;
    const keys = Object.entries(buttons as Record<string, unknown>).filter((e): e is [string, string] => /^\d+(;[ox];-?[\d.]+)?$/i.test(e[0]) && typeof e[1] === 'string' && windowsVk(e[1]) !== undefined);
    if (keys.length) settings[guid] = Object.fromEntries(keys);
  }
  return Object.keys(settings).length ? settings : undefined;
}

/** Un stick lu comme une croix : l'appareil, ses axes, et le bouton fictif de chaque direction. */
export interface PadStick {
  device: string;
  x: number;
  y: number;
  codes: Record<'left' | 'right' | 'up' | 'down', string>;
}

export interface PadBindings {
  /** Bouton (ou direction de stick) → touches à tenir. */
  joystick: Map<string, string[]>;
  sticks: PadStick[];
}

/**
 * Ce que les manettes branchées envoient au jeu. Un bouton de la borne garde son rôle sur la borne, même
 * s'il est sur une manette ; une telle manette joue avec le joueur 1 et ne prend pas de rang. `sensors` :
 * les appareils dont un axe est le lanceur ou le capteur de secousses, jamais pris pour un stick.
 */
export function padBindings(pads: readonly PadDevice[], settings: PadSettings | undefined, source: ButtonsSource, sensors: readonly string[] = []): PadBindings {
  const taken = cabinetCodes(source);
  const cabinetDevices = new Set([...taken].filter(isJoystickCode).map(ownerOf));
  const joystick = new Map<string, string[]>();
  const sticks: PadStick[] = [];
  let player = 0;
  for (const device of pads) {
    const keys = Object.entries(padKeysOf(device, settings));
    if (!keys.length) continue;
    const onCabinet = cabinetDevices.has(device.id);
    if (!onCabinet) player++;
    if (!onCabinet && player > 2) continue;
    const keyFor = (key: string) => (!onCabinet && player === 2 ? (PLAYER_TWO_KEYS[key] ?? key) : key);
    for (const [button, key] of keys) {
      const code = `${device.id};${button}`;
      if (!taken.has(code)) joystick.set(code, [keyFor(key)]);
    }
    // Un encodeur d'arcade que SDL ne connaît pas, une fois réglé : son joystick est sur les deux premiers axes.
    const stick = device.pad ? device.pad.stick : !onCabinet && (device.axes ?? 0) >= 2 ? { x: 0, y: 1 } : undefined;
    if (!stick || sensors.includes(device.id)) continue;
    const codes = { left: `${device.id};stick-left`, right: `${device.id};stick-right`, up: `${device.id};stick-up`, down: `${device.id};stick-down` };
    for (const direction of ['left', 'right', 'up', 'down'] as const) joystick.set(codes[direction], [keyFor(PAD_KEYS[direction])]);
    sticks.push({ device: device.id, ...stick, codes });
  }
  return { joystick, sticks };
}

/** Le stick est poussé au-delà de `STICK_ON` ; il revient au repos sous `STICK_OFF` (pas de battement entre les deux). */
const STICK_ON = 0.5;
const STICK_OFF = 0.4;

/** Les directions que tient le stick, `held` étant celles d'avant. */
export function stickDirections(x: number, y: number, held: ReadonlySet<string>): Set<'left' | 'right' | 'up' | 'down'> {
  const on = new Set<'left' | 'right' | 'up' | 'down'>();
  const push = (name: 'left' | 'right' | 'up' | 'down', value: number) => {
    if (value >= (held.has(name) ? STICK_OFF : STICK_ON)) on.add(name);
  };
  push('left', -x);
  push('right', x);
  push('up', -y);
  push('down', y);
  return on;
}

const ARROWS = { up: '↑', down: '↓', left: '←', right: '→' } as const;
const XBOX = { south: 'A', east: 'B', west: 'X', north: 'Y', leftShoulder: 'LB', rightShoulder: 'RB', back: 'Back', start: 'Start' } as const;
const PLAYSTATION = { south: '✕', east: '○', west: '□', north: '△', leftShoulder: 'L1', rightShoulder: 'R1', back: 'Share', start: 'Options' } as const;

/** Le nom d'un bouton de manette tel qu'il est écrit dessus (« Manette : A »), sinon son numéro. */
export function padButtonLabel(device: PadDevice, code: string): string {
  const button = (Object.entries(device.pad?.buttons ?? {}) as [PadButton, string][]).find(([, c]) => c === code)?.[0];
  if (!button) return keyLabel(code);
  const names = /dualshock|dualsense|playstation|\bps[345]\b/i.test(device.name) ? PLAYSTATION : XBOX;
  return t('Manette : {button}', { button: { ...names, ...ARROWS }[button] });
}

/** Les boutons de cette manette qui font l'action `key`, nommés pour le joueur. */
export function padButtonsDoing(device: PadDevice, settings: PadSettings | undefined, source: ButtonsSource, key: string): string[] {
  const taken = cabinetCodes(source);
  return Object.entries(padKeysOf(device, settings))
    .filter(([button, k]) => k === key && !taken.has(`${device.id};${button}`))
    .map(([button]) => padButtonLabel(device, `${device.id};${button}`));
}
