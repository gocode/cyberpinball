// Copie d'une fenêtre ou d'un rectangle de l'écran en mémoire (GDI), sans rien afficher : lire à
// l'image le score du jeu Stern (app/src/unspike-dmd-score.ts). Les octets rendus sont du BGRA, de haut en bas.

import * as koffi from 'koffi';

import type { Rect } from '@cyberpinball/core';

const SRCCOPY = 0x00cc0020;
const CAPTUREBLT = 0x40000000;
const PW_RENDERFULLCONTENT = 0x2;
const DIB_RGB_COLORS = 0;
const DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 = -4;
/** Au-delà, ce n'est plus une fenêtre de jeu (mémoire). */
const MAX_SIDE = 8192;

export interface CapturedFrame {
  width: number;
  height: number;
  /** BGRA, 4 octets par pixel, ligne du haut d'abord. */
  data: Uint8Array;
  /** Comment l'image a été prise. */
  method: 'fenetre' | 'ecran';
}

function load() {
  const user32 = koffi.load('user32.dll');
  const gdi = koffi.load('gdi32.dll');
  return {
    GetDC: user32.func('void * __stdcall GetDC(void *hwnd)'),
    ReleaseDC: user32.func('int __stdcall ReleaseDC(void *hwnd, void *dc)'),
    PrintWindow: user32.func('bool __stdcall PrintWindow(void *hwnd, void *dc, uint32_t flags)'),
    SetThreadDpiAwarenessContext: user32.func('intptr_t __stdcall SetThreadDpiAwarenessContext(intptr_t value)'),
    CreateCompatibleDC: gdi.func('void * __stdcall CreateCompatibleDC(void *dc)'),
    CreateCompatibleBitmap: gdi.func('void * __stdcall CreateCompatibleBitmap(void *dc, int width, int height)'),
    SelectObject: gdi.func('void * __stdcall SelectObject(void *dc, void *object)'),
    DeleteObject: gdi.func('bool __stdcall DeleteObject(void *object)'),
    DeleteDC: gdi.func('bool __stdcall DeleteDC(void *dc)'),
    BitBlt: gdi.func('bool __stdcall BitBlt(void *dest, int x, int y, int width, int height, void *source, int sx, int sy, uint32_t rop)'),
    GetDIBits: gdi.func('int __stdcall GetDIBits(void *dc, void *bitmap, uint32_t start, uint32_t lines, void *bits, void *info, uint32_t usage)'),
  };
}

let api: ReturnType<typeof load> | undefined;

/** Pas de pixel de couleur (écran éteint, fenêtre que PrintWindow n'a pas pu dessiner) : image noire d'un bout à l'autre. */
export function isBlank(data: Uint8Array): boolean {
  for (let i = 0; i < data.length; i += 4 * 37) {
    if (data[i]! > 6 || data[i + 1]! > 6 || data[i + 2]! > 6) return false;
  }
  return true;
}

function frameOf(w: ReturnType<typeof load>, dc: unknown, bitmap: unknown, width: number, height: number): Uint8Array | undefined {
  const info = Buffer.alloc(40);
  info.writeUInt32LE(40, 0);
  info.writeInt32LE(width, 4);
  info.writeInt32LE(-height, 8); // négatif : de haut en bas
  info.writeUInt16LE(1, 12);
  info.writeUInt16LE(32, 14);
  const data = Buffer.alloc(width * height * 4);
  const lines = w.GetDIBits(dc, bitmap, 0, height, data, info, DIB_RGB_COLORS) as number;
  return lines === height ? new Uint8Array(data.buffer, data.byteOffset, data.length) : undefined;
}

/**
 * Le rectangle `rect` (pixels du bureau) : par PrintWindow quand `hwnd` est donné et que la fenêtre se dessine (même
 * recouverte), sinon la copie de l'écran à cet endroit. undefined : rien de lisible (jamais d'exception).
 */
export function captureRegion(rect: Rect, hwnd?: unknown): CapturedFrame | undefined {
  return capture(rect, hwnd);
}

/**
 * Copie de l'écran à cet endroit, jamais de PrintWindow : la fenêtre copiée ne reçoit aucun message, donc
 * rien à repeindre ni à clignoter (le jeu Stern d'UnSpike est une fenêtre GL qui redessine seule).
 */
export function captureScreen(rect: Rect): CapturedFrame | undefined {
  return capture(rect, undefined);
}

function capture(rect: Rect, hwnd: unknown): CapturedFrame | undefined {
  if (process.platform !== 'win32') return undefined;
  const width = Math.round(rect.width);
  const height = Math.round(rect.height);
  if (width < 8 || height < 8 || width > MAX_SIDE || height > MAX_SIDE) return undefined;
  const w = (api ??= load());
  const before = w.SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2) as number;
  const screen = w.GetDC(null);
  if (!screen) return undefined;
  const mem = w.CreateCompatibleDC(screen);
  const bitmap = w.CreateCompatibleBitmap(screen, width, height);
  const old = mem && bitmap ? w.SelectObject(mem, bitmap) : undefined;
  try {
    if (!mem || !bitmap) return undefined;
    if (hwnd && w.PrintWindow(hwnd, mem, PW_RENDERFULLCONTENT)) {
      const data = frameOf(w, mem, bitmap, width, height);
      if (data && !isBlank(data)) return { width, height, data, method: 'fenetre' };
    }
    if (!w.BitBlt(mem, 0, 0, width, height, screen, Math.round(rect.x), Math.round(rect.y), SRCCOPY | CAPTUREBLT)) return undefined;
    const data = frameOf(w, mem, bitmap, width, height);
    return data ? { width, height, data, method: 'ecran' } : undefined;
  } catch {
    return undefined;
  } finally {
    if (old) w.SelectObject(mem, old);
    if (bitmap) w.DeleteObject(bitmap);
    if (mem) w.DeleteDC(mem);
    w.ReleaseDC(null, screen);
    if (before) w.SetThreadDpiAwarenessContext(before);
  }
}
