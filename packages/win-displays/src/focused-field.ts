// Le champ qui a le clavier dans la fenêtre d'un autre programme (Edge de la connexion à Google, des
// Applications), tel que Windows le décrit par UI Automation : un mot de passe, un champ de texte, ou
// rien. Cyber Pinball ne lit pas la page d'Edge (lancé sans débogage, comme un navigateur ordinaire) :
// sans cela, la télécommande ne sait pas qu'elle tape un mot de passe et le montre en clair.
//
// Lecture seule. Appels par la table de méthodes (koffi.call), indices d'UIAutomationClient.h. À
// appeler hors du fil principal (external-field-worker.ts) : un programme figé fait attendre UI
// Automation plusieurs secondes.

import * as koffi from 'koffi';

const CLSCTX_INPROC_SERVER = 0x1;
const COINIT_MULTITHREADED = 0x0;
const CLSID_CUIAUTOMATION = 'FF48DBA4-60EF-4201-AA87-54103EEF594E';
const IID_IUIAUTOMATION = '30CBE57D-D9D0-452A-AB13-7AC5AC4825EE';

// Indices (IUnknown : 0 QueryInterface, 1 AddRef, 2 Release).
const RELEASE = 2;
const ELEMENT_FROM_HANDLE = 6;
/** IUIAutomation : CompareElements 3, CompareRuntimeIds 4, GetRootElement 5, ElementFromHandle 6, ElementFromPoint 7, GetFocusedElement 8. */
const GET_FOCUSED_ELEMENT = 8;
/** IUIAutomationElement : … GetCachedChildren 19, get_CurrentProcessId 20, get_CurrentControlType 21, … get_CurrentIsContentElement 34, get_CurrentIsPassword 35. */
export const ELEMENT_PROCESS_ID = 20;
export const ELEMENT_CONTROL_TYPE = 21;
export const ELEMENT_IS_PASSWORD = 35;
/** UIA_EditControlTypeId : un champ où l'on tape (input, textarea). */
const UIA_EDIT = 50004;

export type FocusedFieldKind = 'password' | 'text';

interface Api {
  CoInitializeEx: (reserved: null, flags: number) => number;
  CoCreateInstance: (clsid: unknown, outer: null, ctx: number, iid: unknown, out: unknown[]) => number;
  proto: Record<'release' | 'getFocused' | 'fromHandle' | 'getInt', koffi.TypeObject>;
}

let api: Api | undefined;
let automation: unknown;

function loadApi(): Api {
  if (api) return api;
  const ole32 = koffi.load('ole32.dll');
  koffi.struct('UIA_GUID', { d1: 'uint32_t', d2: 'uint16_t', d3: 'uint16_t', d4: koffi.array('uint8_t', 8) });
  api = {
    CoInitializeEx: ole32.func('int32_t __stdcall CoInitializeEx(void *reserved, uint32_t flags)'),
    CoCreateInstance: ole32.func('int32_t __stdcall CoCreateInstance(UIA_GUID *clsid, void *outer, uint32_t ctx, UIA_GUID *iid, _Out_ void **out)'),
    proto: {
      release: koffi.proto('uint32_t __stdcall UIA_Release(void *self)'),
      getFocused: koffi.proto('int32_t __stdcall UIA_GetFocusedElement(void *self, _Out_ void **element)'),
      fromHandle: koffi.proto('int32_t __stdcall UIA_ElementFromHandle(void *self, void *hwnd, _Out_ void **element)'),
      getInt: koffi.proto('int32_t __stdcall UIA_GetInt(void *self, _Out_ int32_t *value)'),
    },
  };
  // Fil à part : appartement multithread, comme UI Automation le recommande (déjà fait : S_FALSE).
  api.CoInitializeEx(null, COINIT_MULTITHREADED);
  return api;
}

function guid(text: string) {
  const h = text.replace(/-/g, '');
  return { d1: parseInt(h.slice(0, 8), 16), d2: parseInt(h.slice(8, 12), 16), d3: parseInt(h.slice(12, 16), 16), d4: Array.from({ length: 8 }, (_, i) => parseInt(h.slice(16 + i * 2, 18 + i * 2), 16)) };
}

function call(self: unknown, index: number, proto: koffi.TypeObject, ...args: unknown[]): number {
  const table = koffi.decode(self, 'void *');
  const fn = koffi.decode(table, index * koffi.sizeof('void *'), 'void *');
  return koffi.call(fn, proto, self, ...args) as number;
}

/** Ce que Windows dit de l'élément qui a le clavier : son processus, son genre, s'il masque un mot de passe. */
export interface FocusedElement {
  pid: number;
  controlType: number;
  isPassword: boolean;
}

/** Demande un élément à UI Automation (`find`) et le lit ; undefined si elle ne répond pas. */
function readElement(find: (w: Api, out: unknown[]) => number): FocusedElement | undefined {
  if (process.platform !== 'win32') return undefined;
  try {
    const w = loadApi();
    if (!automation) {
      const out: unknown[] = [null];
      if (w.CoCreateInstance(guid(CLSID_CUIAUTOMATION), null, CLSCTX_INPROC_SERVER, guid(IID_IUIAUTOMATION), out) < 0 || !out[0]) return undefined;
      automation = out[0];
    }
    const out: unknown[] = [null];
    if (find(w, out) < 0 || !out[0]) return undefined;
    const element = out[0];
    try {
      const read = (index: number): number | undefined => {
        const v = [0];
        return call(element, index, w.proto.getInt, v) < 0 ? undefined : v[0];
      };
      const pid = read(ELEMENT_PROCESS_ID);
      const controlType = read(ELEMENT_CONTROL_TYPE);
      if (pid === undefined || controlType === undefined) return undefined;
      return { pid, controlType, isPassword: (read(ELEMENT_IS_PASSWORD) ?? 0) !== 0 };
    } finally {
      call(element, RELEASE, w.proto.release);
    }
  } catch {
    // ole32 introuvable, UI Automation indisponible : rien de connu.
    return undefined;
  }
}

/** L'élément qui a le clavier sur tout le bureau ; undefined si UI Automation ne répond pas. */
export function focusedElement(): FocusedElement | undefined {
  return readElement((w, out) => call(automation, GET_FOCUSED_ELEMENT, w.proto.getFocused, out));
}

/**
 * L'élément d'une fenêtre désignée par son handle, visible ou non : mêmes lectures que
 * `focusedElement`, sans dépendre de ce qui a le clavier sur le bureau (essais).
 */
export function elementOfWindow(hwnd: bigint): FocusedElement | undefined {
  return readElement((w, out) => call(automation, ELEMENT_FROM_HANDLE, w.proto.fromHandle, hwnd, out));
}

/**
 * Le champ qui a le clavier dans le processus `pid` (la fenêtre d'Edge) : « password » s'il masque ce
 * qu'on tape, « text » pour un autre champ de saisie, undefined s'il n'y en a pas (ou s'il est dans
 * un autre programme).
 */
export function focusedFieldOf(pid: number, element = focusedElement()): FocusedFieldKind | undefined {
  if (!element || element.pid !== pid) return undefined;
  if (element.isPassword) return 'password';
  return element.controlType === UIA_EDIT ? 'text' : undefined;
}
