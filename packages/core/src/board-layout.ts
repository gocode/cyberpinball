// Reconnaissance des cartes de borne qui portent un lanceur et un accéléromètre : ce que l'assistant
// propose sans que le joueur ait à choisir les axes (étapes « Lanceur » et « Nudge et tilt »).
//
// Une carte de borne se présente à Windows comme un joystick à six axes dont la disposition est celle
// du Pinscape de VPX (SDLInputHandler.h) : accéléromètre en X et Y, lanceur en Z, puis RX, RY (vitesse
// des secousses) et RZ (vitesse du lanceur). La DudesCab (RP2040, VID 2e8a PID 106f) reprend cette
// disposition ; les autres cartes à six axes sont proposées aussi, sauf les manettes de jeu.
// Rien ici ne dépend d'une borne en particulier : un nom, un VID:PID ou un nombre d'axes.

import { joystickGuid } from './buttons';

export type BoardKind = 'pinscape' | 'dudescab' | 'six-axes' | 'other';

export interface BoardInfo {
  /** Identifiant de VPX (« SDLJoy_<GUID>_<rang> »), s'il y en a un. */
  device?: string;
  /** Nom donné par SDL. */
  name?: string;
  /** Nombre d'axes lus. */
  axes?: number;
}

/** VID:PID de la DudesCab (« L'atelier d'Arnoz DudesCab Gamepad », RP2040). */
export const DUDESCAB_ID = { vid: 0x2e8a, pid: 0x106f } as const;

/** Nombre d'axes d'une carte à la disposition d'un Pinscape : X, Y, Z, RX, RY, RZ. */
export const MOTION_BOARD_AXES = 6;

/**
 * VID et PID d'un joystick d'après son GUID SDL : deux octets chacun, petit boutisme, aux octets 4
 * et 8 (« 03003772 8a2e0000 6f100000 … » : 2e8a, 106f). Undefined si le GUID n'en porte pas
 * (GUID de pilote sans VID, composé de deux zéros).
 */
export function joystickVidPid(device: string): { vid: number; pid: number } | undefined {
  const guid = joystickGuid(device);
  if (!guid) return undefined;
  const word = (byte: number) => parseInt(guid.slice(byte * 2 + 2, byte * 2 + 4) + guid.slice(byte * 2, byte * 2 + 2), 16);
  const vid = word(4);
  const pid = word(8);
  return vid && pid ? { vid, pid } : undefined;
}

/** Manettes de jeu : six axes aussi (deux sticks et deux gâchettes), mais aucun accéléromètre. */
const GAMEPAD_NAME = /xbox|dualshock|dualsense|wireless controller|joy-?con|switch pro|steam (controller|deck)|stadia|playstation|8bitdo|logitech (rumble|dual)/i;

/** Quelle carte est-ce ? Le nom et le VID:PID d'abord, puis le nombre d'axes. */
export function boardKind(board: BoardInfo): BoardKind {
  const name = board.name ?? '';
  if (/^mjrnet Pinscape Controller/i.test(name)) return 'pinscape';
  const id = board.device ? joystickVidPid(board.device) : undefined;
  if (/dudescab/i.test(name) || (id && id.vid === DUDESCAB_ID.vid && id.pid === DUDESCAB_ID.pid)) return 'dudescab';
  if ((board.axes ?? 0) >= MOTION_BOARD_AXES && !GAMEPAD_NAME.test(name)) return 'six-axes';
  return 'other';
}

/** Une carte reconnue comme carte de borne (Pinscape, DudesCab, ou tout joystick à six axes qui n'est pas une manette). */
export function isMotionBoard(board: BoardInfo): boolean {
  return boardKind(board) !== 'other';
}

/**
 * Une carte dont on sait la disposition (Pinscape, DudesCab) : son accéléromètre est en X et Y
 * sans qu'il faille le vérifier. Une autre carte à six axes se propose, mais le test des coups
 * relève ses axes.
 */
export function hasKnownLayout(board: BoardInfo): boolean {
  const kind = boardKind(board);
  return kind === 'pinscape' || kind === 'dudescab';
}
