// Miniatures DWM (dwmapi) : le Gestionnaire de fenêtres du bureau dessine une zone d'une fenêtre d'un autre
// processus dans une de nos fenêtres, en direct et sans copie d'image (DwmRegisterThumbnail). Sert à répartir le
// backbox de Future Pinball sur deux écrans (app/src/futurepinball-decoupe.ts).
//
// DWM_THUMBNAIL_PROPERTIES (dwmapi.h, 48 octets) lue octet par octet, comme les autres structures de ce paquet :
// DWORD dwFlags ; RECT rcDestination ; RECT rcSource ; BYTE opacity (+ 3 de remplissage) ; BOOL fVisible ;
// BOOL fSourceClientAreaOnly.

import * as koffi from 'koffi';
import type { WindowInfo } from './windows';

const DWM_TNP_RECTDESTINATION = 0x1;
const DWM_TNP_RECTSOURCE = 0x2;
const DWM_TNP_OPACITY = 0x4;
const DWM_TNP_VISIBLE = 0x8;
const DWM_TNP_SOURCECLIENTAREAONLY = 0x10;
const PROPERTIES_SIZE = 48;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type NativeFn = (...args: any[]) => any;

interface DwmApi {
  DwmRegisterThumbnail: NativeFn;
  DwmUpdateThumbnailProperties: NativeFn;
  DwmUnregisterThumbnail: NativeFn;
}

let api: DwmApi | undefined;

function loadApi(): DwmApi {
  if (api) return api;
  const dwm = koffi.load('dwmapi.dll');
  api = {
    DwmRegisterThumbnail: dwm.func('int32_t __stdcall DwmRegisterThumbnail(void *destination, void *source, _Out_ intptr_t *thumbnail)'),
    DwmUpdateThumbnailProperties: dwm.func('int32_t __stdcall DwmUpdateThumbnailProperties(intptr_t thumbnail, void *properties)'),
    DwmUnregisterThumbnail: dwm.func('int32_t __stdcall DwmUnregisterThumbnail(intptr_t thumbnail)'),
  };
  return api;
}

export interface ThumbnailRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Une miniature posée : à désinscrire (unregisterThumbnail) quand elle ne sert plus. */
export interface Thumbnail {
  id: number;
}

/**
 * Inscrit une miniature de `source` (fenêtre d'un autre processus) dans `destination` (la nôtre). undefined : refusée
 * (une fenêtre qui n'existe plus, un bureau sans composition) ; `hresult` dit pourquoi.
 */
export function registerThumbnail(destination: WindowInfo, source: WindowInfo): { thumbnail: Thumbnail } | { hresult: number } {
  const out = [0];
  const hresult = loadApi().DwmRegisterThumbnail(destination.hwnd, source.hwnd, out) as number;
  return hresult === 0 && out[0] ? { thumbnail: { id: Number(out[0]) } } : { hresult: hresult >>> 0 };
}

/**
 * Règle la miniature : `source` la zone de la fenêtre d'origine (pixels de sa zone utile), `dest` où elle est
 * dessinée dans la zone utile de notre fenêtre. Opaque, visible, sans le cadre de la fenêtre d'origine.
 */
export function updateThumbnail(thumbnail: Thumbnail, dest: ThumbnailRect, source: ThumbnailRect): boolean {
  const props = Buffer.alloc(PROPERTIES_SIZE);
  props.writeUInt32LE(DWM_TNP_RECTDESTINATION | DWM_TNP_RECTSOURCE | DWM_TNP_OPACITY | DWM_TNP_VISIBLE | DWM_TNP_SOURCECLIENTAREAONLY, 0);
  const rect = (r: ThumbnailRect, at: number) => {
    props.writeInt32LE(Math.round(r.x), at);
    props.writeInt32LE(Math.round(r.y), at + 4);
    props.writeInt32LE(Math.round(r.x + r.width), at + 8);
    props.writeInt32LE(Math.round(r.y + r.height), at + 12);
  };
  rect(dest, 4);
  rect(source, 20);
  props.writeUInt8(255, 36);
  props.writeInt32LE(1, 40);
  props.writeInt32LE(1, 44);
  return (loadApi().DwmUpdateThumbnailProperties(thumbnail.id, props) as number) === 0;
}

export function unregisterThumbnail(thumbnail: Thumbnail): void {
  try {
    loadApi().DwmUnregisterThumbnail(thumbnail.id);
  } catch {
    // La miniature s'en va avec la fenêtre : rien à défaire.
  }
}
