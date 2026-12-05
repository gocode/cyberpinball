// Orientation d'un écran sous Windows (paysage, portrait, retournés), comme dans
// Paramètres > Affichage, par ChangeDisplaySettingsExW. Par défaut, pour la session seulement :
// le réglage de Windows (celui du bureau, repris au redémarrage) ne change pas. CDS_UPDATEREGISTRY
// (`persist`) ne sert qu'à rendre à Windows une orientation qu'une version précédente avait
// enregistrée (app/src/display-orientation.ts).
//
// DEVMODEW est lu et écrit octet par octet, comme les structures de index.ts.

import * as koffi from 'koffi';
import { t, type Rotation } from '@cyberpinball/core';

const ENUM_CURRENT_SETTINGS = 0xffffffff;
/** Changement dynamique : pour la session, sans toucher au réglage de Windows. */
const CDS_DYNAMIC = 0;
const CDS_UPDATEREGISTRY = 0x1;
const CDS_TEST = 0x2;
const DM_DISPLAYORIENTATION = 0x00000080;
const DM_PELSWIDTH = 0x00080000;
const DM_PELSHEIGHT = 0x00100000;

// DEVMODEW (wingdi.h), variante affichage de l'union.
const DEVMODE_SIZE = 220;
const OFFSET_SIZE = 68;
const OFFSET_FIELDS = 72;
const OFFSET_ORIENTATION = 84;
const OFFSET_PELS_WIDTH = 172;
const OFFSET_PELS_HEIGHT = 176;

/** DMDO_DEFAULT, DMDO_90, DMDO_180, DMDO_270 : les mêmes quarts de tour que DisplayConfig. */
const DMDO: Record<Rotation, number> = { 0: 0, 90: 1, 180: 2, 270: 3 };

// Codes DISP_CHANGE_* (winuser.h).
const DISP_CHANGE: Record<number, string> = {
  get 1() {
    return t('redémarrage nécessaire');
  },
  get [-1]() {
    return t('le pilote a refusé');
  },
  get [-2]() {
    return t('mode non pris en charge');
  },
  get [-3]() {
    return t('réglage non enregistré');
  },
  get [-4]() {
    return t('options invalides');
  },
  get [-5]() {
    return t('paramètre invalide');
  },
  get [-6]() {
    return t('mode double écran refusé');
  },
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type NativeFn = (...args: any[]) => any;

interface Api {
  EnumDisplaySettingsExW: NativeFn;
  ChangeDisplaySettingsExW: NativeFn;
}

let api: Api | undefined;

function loadApi(): Api {
  if (api) return api;
  const user32 = koffi.load('user32.dll');
  api = {
    EnumDisplaySettingsExW: user32.func(
      'bool __stdcall EnumDisplaySettingsExW(const char16_t *device, uint32_t mode, void *devMode, uint32_t flags)',
    ),
    ChangeDisplaySettingsExW: user32.func(
      'long __stdcall ChangeDisplaySettingsExW(const char16_t *device, void *devMode, void *hwnd, uint32_t flags, void *param)',
    ),
  };
  return api;
}

function currentMode(w: Api, gdiName: string): Buffer {
  const mode = Buffer.alloc(DEVMODE_SIZE);
  mode.writeUInt16LE(DEVMODE_SIZE, OFFSET_SIZE);
  if (!w.EnumDisplaySettingsExW(gdiName, ENUM_CURRENT_SETTINGS, mode, 0)) {
    throw new Error(t("Écran {name} introuvable : Windows ne donne pas son mode d'affichage.", { name: gdiName }));
  }
  return mode;
}

function orientationOf(mode: Buffer): Rotation {
  const dmdo = mode.readUInt32LE(OFFSET_ORIENTATION);
  return ((dmdo & 3) * 90) as Rotation;
}

/** Mode à demander : seules l'orientation et la définition changent, Windows garde le reste. */
function modeFor(current: Buffer, rotation: Rotation): Buffer {
  const mode = Buffer.from(current);
  const width = current.readUInt32LE(OFFSET_PELS_WIDTH);
  const height = current.readUInt32LE(OFFSET_PELS_HEIGHT);
  // Au quart de tour, la largeur et la hauteur de l'image s'échangent.
  const swap = (orientationOf(current) - rotation) % 180 !== 0;
  mode.writeUInt32LE(DM_DISPLAYORIENTATION | DM_PELSWIDTH | DM_PELSHEIGHT, OFFSET_FIELDS);
  mode.writeUInt32LE(DMDO[rotation], OFFSET_ORIENTATION);
  mode.writeUInt32LE(swap ? height : width, OFFSET_PELS_WIDTH);
  mode.writeUInt32LE(swap ? width : height, OFFSET_PELS_HEIGHT);
  return mode;
}

function change(w: Api, gdiName: string, mode: Buffer, flags: number): number {
  return w.ChangeDisplaySettingsExW(gdiName, mode, null, flags, null) as number;
}

function describe(code: number): string {
  return t('{reason}, code {code}', { reason: Object.hasOwn(DISP_CHANGE, code) ? DISP_CHANGE[code]! : t('erreur inconnue'), code });
}

/**
 * Taille de l'image d'un écran dans le mode en cours : après rotation, en pixels physiques (celle du
 * bureau). undefined quand Windows ne donne pas le mode.
 */
export function displayResolution(gdiName: string): { width: number; height: number } | undefined {
  try {
    const mode = currentMode(loadApi(), gdiName);
    return { width: mode.readUInt32LE(OFFSET_PELS_WIDTH), height: mode.readUInt32LE(OFFSET_PELS_HEIGHT) };
  } catch {
    return undefined;
  }
}

/** Orientation actuelle d'un écran, désigné par son nom GDI (« \\.\DISPLAY13 »). */
export function displayOrientation(gdiName: string): Rotation {
  if (process.platform !== 'win32') throw new Error(t("L'orientation des écrans ne se règle que sous Windows."));
  return orientationOf(currentMode(loadApi(), gdiName));
}

export interface OrientationOptions {
  /** Aussi dans le réglage de Windows (CDS_UPDATEREGISTRY), repris au redémarrage. Faux par défaut. */
  persist?: boolean;
}

/**
 * Change l'orientation d'un écran et renvoie celle qu'il avait. Windows essaie
 * d'abord le mode à blanc (CDS_TEST) ; après l'application, l'orientation est
 * relue, et si elle n'est pas celle demandée, l'écran revient à son orientation
 * d'origine et une erreur explique pourquoi. Sans `persist`, rien n'est écrit :
 * un redémarrage du PC rend l'orientation de Windows.
 */
export function setDisplayOrientation(gdiName: string, rotation: Rotation, options: OrientationOptions = {}): Rotation {
  if (process.platform !== 'win32') throw new Error(t("L'orientation des écrans ne se règle que sous Windows."));
  const flags = options.persist ? CDS_UPDATEREGISTRY : CDS_DYNAMIC;
  const w = loadApi();
  const original = currentMode(w, gdiName);
  const before = orientationOf(original);
  if (before === rotation) return before;

  const wanted = modeFor(original, rotation);
  const tested = change(w, gdiName, wanted, CDS_TEST);
  if (tested !== 0) throw new Error(t("Windows refuse de tourner l'écran {name} ({reason}).", { name: gdiName, reason: describe(tested) }));

  const applied = change(w, gdiName, wanted, flags);
  const after = orientationOf(currentMode(w, gdiName));
  if (applied === 0 && after === rotation) return before;

  // Windows a refusé ou fait autre chose : on remet l'écran comme il était.
  const restored = after === before ? 0 : change(w, gdiName, modeFor(currentMode(w, gdiName), before), flags);
  const reason = applied !== 0 ? describe(applied) : t('orientation relue : {after}° au lieu de {wanted}°', { after, wanted: rotation });
  const state = restored === 0 ? t("orientation d'origine ({before}°) rétablie", { before }) : t("orientation d'origine non rétablie ({reason})", { reason: describe(restored) });
  throw new Error(t("Windows n'a pas tourné l'écran {name} ({reason}) ; {state}.", { name: gdiName, reason, state }));
}

const OFFSET_DISPLAY_FREQUENCY = 184;

/**
 * Fréquence en cours d'un écran et la plus haute que Windows propose à sa définition actuelle
 * (les modes de EnumDisplaySettingsExW, dans un sens ou dans l'autre pour un écran tourné).
 * undefined : Windows ne donne pas son mode.
 */
export function displayRefresh(gdiName: string): { hz: number; maxHz: number } | undefined {
  if (process.platform !== 'win32') return undefined;
  const w = loadApi();
  let current: Buffer;
  try {
    current = currentMode(w, gdiName);
  } catch {
    return undefined;
  }
  const width = current.readUInt32LE(OFFSET_PELS_WIDTH);
  const height = current.readUInt32LE(OFFSET_PELS_HEIGHT);
  const hz = current.readUInt32LE(OFFSET_DISPLAY_FREQUENCY);
  let maxHz = hz;
  const mode = Buffer.alloc(DEVMODE_SIZE);
  for (let i = 0; i < 2000; i++) {
    mode.fill(0);
    mode.writeUInt16LE(DEVMODE_SIZE, OFFSET_SIZE);
    if (!w.EnumDisplaySettingsExW(gdiName, i, mode, 0)) break;
    const mw = mode.readUInt32LE(OFFSET_PELS_WIDTH);
    const mh = mode.readUInt32LE(OFFSET_PELS_HEIGHT);
    if ((mw === width && mh === height) || (mw === height && mh === width)) maxHz = Math.max(maxHz, mode.readUInt32LE(OFFSET_DISPLAY_FREQUENCY));
  }
  return hz > 1 ? { hz, maxHz } : undefined;
}
