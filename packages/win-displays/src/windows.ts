// Fenêtres et premier plan sous Windows : trouver les fenêtres d'un processus,
// savoir qui a le focus, et le reprendre malgré le verrou de premier plan.
//
// Windows n'autorise SetForegroundWindow qu'au processus qui a déjà le focus
// (ou à qui il l'a cédé). Un frontend qui lance VPX puis veut revenir doit donc :
// 1. céder explicitement le droit avant de lancer VPX (AllowSetForegroundWindow) ;
// 2. au retour, se rattacher au fil qui a le focus (AttachThreadInput), et en
//    dernier recours simuler un appui sur Alt, qui lève le verrou.

import * as koffi from 'koffi';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type NativeFn = (...args: any[]) => any;

const ASFW_ANY = 0xffffffff;
const SW_HIDE = 0;
const SW_SHOWNA = 8;
const SW_RESTORE = 9;
const WM_NULL = 0x0000;
const WM_CLOSE = 0x0010;
/** Délai de la sonde de réponse d'une fenêtre d'un autre processus (probe). */
const PROBE_MS = 100;
const WM_GETTEXT = 0x000d;
const WM_GETTEXTLENGTH = 0x000e;
const SMTO_ABORTIFHUNG = 0x0002;
/** Assez pour un rapport d'audit de VPX ; au-delà, le texte est tronqué. */
const MAX_CONTROL_TEXT = 65_536;
const VK_MENU = 0x12;
const SWP_NOSIZE = 0x0001;
const SWP_NOMOVE = 0x0002;
const SWP_NOZORDER = 0x0004;
const SWP_NOACTIVATE = 0x0010;
const SWP_NOOWNERZORDER = 0x0200;
const SWP_ASYNCWINDOWPOS = 0x4000;
const KEYEVENTF_KEYUP = 0x0002;
const GWL_EXSTYLE = -20;
const GWL_STYLE = -16;
const WM_COMMAND = 0x0111;
const WS_EX_TOPMOST = 0x0008;
const WS_CAPTION = 0x00c00000;
const WS_THICKFRAME = 0x00040000;
const WS_SYSMENU = 0x00080000;
const WS_MINIMIZEBOX = 0x00020000;
const WS_MAXIMIZEBOX = 0x00010000;
const SWP_FRAMECHANGED = 0x0020;

interface Api {
  EnumWindows: NativeFn;
  EnumChildWindows: NativeFn;
  FindWindowExW: NativeFn;
  GetWindowThreadProcessId: NativeFn;
  IsWindowVisible: NativeFn;
  IsIconic: NativeFn;
  GetWindowTextW: NativeFn;
  GetClassNameW: NativeFn;
  GetDlgCtrlID: NativeFn;
  GetWindowRect: NativeFn;
  GetForegroundWindow: NativeFn;
  SetForegroundWindow: NativeFn;
  BringWindowToTop: NativeFn;
  ShowWindow: NativeFn;
  ShowWindowAsync: NativeFn;
  AttachThreadInput: NativeFn;
  GetCurrentThreadId: NativeFn;
  AllowSetForegroundWindow: NativeFn;
  PostMessageW: NativeFn;
  SendMessageTimeoutW: NativeFn;
  keybd_event: NativeFn;
  SetCursorPos: NativeFn;
  GetCursorInfo: NativeFn;
  GetSystemMetrics: NativeFn;
  SetWindowPos: NativeFn;
  GetWindowLongPtrW: NativeFn;
  SetWindowLongPtrW: NativeFn;
  GetAsyncKeyState: NativeFn;
  IsHungAppWindow: NativeFn;
  SendInput: NativeFn;
  SetWindowPosAfter: NativeFn;
  MapVirtualKeyW: NativeFn;
  InitializeTouchInjection: NativeFn;
  InjectTouchInput: NativeFn;
  DwmGetWindowAttribute: NativeFn;
}

let api: Api | undefined;

function loadApi(): Api {
  if (api) return api;
  const user32 = koffi.load('user32.dll');
  const kernel32 = koffi.load('kernel32.dll');
  const dwmapi = koffi.load('dwmapi.dll');
  koffi.proto('bool __stdcall CP_EnumWindowsProc(void *hwnd, intptr_t lParam)');
  api = {
    EnumWindows: user32.func('bool __stdcall EnumWindows(CP_EnumWindowsProc *callback, intptr_t lParam)'),
    EnumChildWindows: user32.func('bool __stdcall EnumChildWindows(void *parent, CP_EnumWindowsProc *callback, intptr_t lParam)'),
    FindWindowExW: user32.func('void * __stdcall FindWindowExW(void *parent, void *after, str16 className, str16 title)'),
    GetWindowThreadProcessId: user32.func('uint32_t __stdcall GetWindowThreadProcessId(void *hwnd, _Out_ uint32_t *pid)'),
    IsWindowVisible: user32.func('bool __stdcall IsWindowVisible(void *hwnd)'),
    IsIconic: user32.func('bool __stdcall IsIconic(void *hwnd)'),
    GetWindowTextW: user32.func('int __stdcall GetWindowTextW(void *hwnd, void *buffer, int max)'),
    GetClassNameW: user32.func('int __stdcall GetClassNameW(void *hwnd, void *buffer, int max)'),
    GetDlgCtrlID: user32.func('int __stdcall GetDlgCtrlID(void *hwnd)'),
    GetWindowRect: user32.func('bool __stdcall GetWindowRect(void *hwnd, void *rect)'),
    GetForegroundWindow: user32.func('void * __stdcall GetForegroundWindow()'),
    SetForegroundWindow: user32.func('bool __stdcall SetForegroundWindow(void *hwnd)'),
    BringWindowToTop: user32.func('bool __stdcall BringWindowToTop(void *hwnd)'),
    ShowWindow: user32.func('bool __stdcall ShowWindow(void *hwnd, int cmd)'),
    ShowWindowAsync: user32.func('bool __stdcall ShowWindowAsync(void *hwnd, int cmd)'),
    AttachThreadInput: user32.func('bool __stdcall AttachThreadInput(uint32_t attach, uint32_t attachTo, bool on)'),
    GetCurrentThreadId: kernel32.func('uint32_t __stdcall GetCurrentThreadId()'),
    AllowSetForegroundWindow: user32.func('bool __stdcall AllowSetForegroundWindow(uint32_t pid)'),
    PostMessageW: user32.func('bool __stdcall PostMessageW(void *hwnd, uint32_t msg, uintptr_t wParam, intptr_t lParam)'),
    SendMessageTimeoutW: user32.func(
      'intptr_t __stdcall SendMessageTimeoutW(void *hwnd, uint32_t msg, uintptr_t wParam, void *lParam, uint32_t flags, uint32_t timeout, _Out_ uintptr_t *result)',
    ),
    keybd_event: user32.func('void __stdcall keybd_event(uint8_t vk, uint8_t scan, uint32_t flags, uintptr_t extra)'),
    SetCursorPos: user32.func('bool __stdcall SetCursorPos(int x, int y)'),
    GetCursorInfo: user32.func('bool __stdcall GetCursorInfo(void *info)'),
    GetSystemMetrics: user32.func('int __stdcall GetSystemMetrics(int index)'),
    SetWindowPos: user32.func('bool __stdcall SetWindowPos(void *hwnd, void *after, int x, int y, int cx, int cy, uint32_t flags)'),
    GetWindowLongPtrW: user32.func('intptr_t __stdcall GetWindowLongPtrW(void *hwnd, int index)'),
    SetWindowLongPtrW: user32.func('intptr_t __stdcall SetWindowLongPtrW(void *hwnd, int index, intptr_t value)'),
    GetAsyncKeyState: user32.func('int16_t __stdcall GetAsyncKeyState(int vk)'),
    IsHungAppWindow: user32.func('bool __stdcall IsHungAppWindow(void *hwnd)'),
    SendInput: user32.func('uint32_t __stdcall SendInput(uint32_t count, void *inputs, int size)'),
    SetWindowPosAfter: user32.func('bool __stdcall SetWindowPos(void *hwnd, intptr_t after, int x, int y, int cx, int cy, uint32_t flags)'),
    MapVirtualKeyW: user32.func('uint32_t __stdcall MapVirtualKeyW(uint32_t code, uint32_t mapType)'),
    InitializeTouchInjection: user32.func('bool __stdcall InitializeTouchInjection(uint32_t count, uint32_t mode)'),
    InjectTouchInput: user32.func('bool __stdcall InjectTouchInput(uint32_t count, void *contacts)'),
    DwmGetWindowAttribute: dwmapi.func('int32_t __stdcall DwmGetWindowAttribute(void *hwnd, uint32_t attribute, void *value, uint32_t size)'),
  };
  return api;
}

export interface WindowInfo {
  /** Pointeur natif (HWND), à repasser aux autres fonctions de ce module. */
  hwnd: unknown;
  /** Valeur numérique du HWND, pour comparer et journaliser. */
  handle: bigint;
  pid: number;
  threadId: number;
  title: string;
  className: string;
  visible: boolean;
  /**
   * Masquée par DWM alors que `visible` reste vrai : « Démarrer », « Rechercher » et « Expérience d’entrée Windows »
   * fermés, en plein écran en tête de pile, ou une fenêtre d’un autre bureau virtuel. Rien n’est dessiné.
   */
  cloaked?: boolean;
  /** Réduite dans la barre des tâches. */
  minimized: boolean;
  /** Au premier plan permanent (WS_EX_TOPMOST), comme la barre des tâches devant une fenêtre ordinaire. */
  topmost: boolean;
  /** Avec sa barre de titre et son cadre (WS_CAPTION) : fenêtre en mode fenêtré, par opposition à sans bordure. */
  framed?: boolean;
  rect:{ x: number; y: number; width: number; height: number };
}

function isCloaked(w: Api, hwnd: unknown): boolean {
  const value = Buffer.alloc(4);
  // DWMWA_CLOAKED ; un échec (DWM absent) laisse la fenêtre pour ce qu'elle dit d'elle.
  return (w.DwmGetWindowAttribute(hwnd, 14, value, 4) as number) === 0 && value.readUInt32LE(0) !== 0;
}

function describe(w: Api, hwnd: unknown): WindowInfo {
  const pid = [0];
  const threadId = w.GetWindowThreadProcessId(hwnd, pid) as number;
  const text = Buffer.alloc(512);
  const textLen = w.GetWindowTextW(hwnd, text, 256) as number;
  const cls = Buffer.alloc(512);
  const clsLen = w.GetClassNameW(hwnd, cls, 256) as number;
  const rect = Buffer.alloc(16);
  w.GetWindowRect(hwnd, rect);
  const left = rect.readInt32LE(0);
  const top = rect.readInt32LE(4);
  return {
    hwnd,
    handle: BigInt(koffi.address(hwnd)),
    pid: pid[0]!,
    threadId,
    title: text.toString('utf16le', 0, textLen * 2),
    className: cls.toString('utf16le', 0, clsLen * 2),
    visible: Boolean(w.IsWindowVisible(hwnd)),
    cloaked: isCloaked(w, hwnd),
    minimized: Boolean(w.IsIconic(hwnd)),
    topmost: (Number(w.GetWindowLongPtrW(hwnd, GWL_EXSTYLE)) & WS_EX_TOPMOST) !== 0,
    framed: (Number(w.GetWindowLongPtrW(hwnd, GWL_STYLE)) & WS_CAPTION) === WS_CAPTION,
    rect: { x: left, y: top, width: rect.readInt32LE(8) - left, height: rect.readInt32LE(12) - top },
  };
}

/** Fenêtres de premier niveau, dans l'ordre de superposition (la plus haute d'abord). */
export function listWindows(filter?: (w: WindowInfo) => boolean): WindowInfo[] {
  const w = loadApi();
  const found: WindowInfo[] = [];
  w.EnumWindows((hwnd: unknown) => {
    const info = describe(w, hwnd);
    if (!filter || filter(info)) found.push(info);
    return true;
  }, 0);
  return found;
}

/** Fenêtres visibles d'un processus. */
export function visibleWindowsOf(pid: number): WindowInfo[] {
  return listWindows((info) => info.pid === pid && info.visible);
}

/** Fenêtre de premier niveau de ce HWND (valeur de BrowserWindow.getNativeWindowHandle()), si elle existe encore. */
export function windowOfHandle(handle: bigint): WindowInfo | undefined {
  return listWindows((w) => w.handle === handle)[0];
}

export function foregroundWindow(): WindowInfo | undefined {
  const w = loadApi();
  const hwnd = w.GetForegroundWindow();
  return hwnd ? describe(w, hwnd) : undefined;
}

/**
 * Processus de la fenêtre au premier plan, sans rien lire d'autre (titre, classe, rectangle : une dizaine
 * d'appels de moins que foregroundWindow). Pour le chemin d'un appui de bouton, où chaque appel se paie.
 */
export function foregroundProcessId(): number | undefined {
  const w = loadApi();
  const hwnd = w.GetForegroundWindow();
  if (!hwnd) return undefined;
  const pid = [0];
  w.GetWindowThreadProcessId(hwnd, pid);
  return pid[0] || undefined;
}

/** Autorise n'importe quel processus (VPX en particulier) à prendre le premier plan. */
export function allowAnyForeground(): void {
  loadApi().AllowSetForegroundWindow(ASFW_ANY);
}

/**
 * La fenêtre d'un autre processus lit-elle ses messages ? WM_NULL avec délai court (SMTO_ABORTIFHUNG) :
 * faux dès qu'elle ne répond pas dans PROBE_MS. SetForegroundWindow, AttachThreadInput, BringWindowToTop et
 * ShowWindow envoient des messages à son fil et attendent : sur un VPX qui charge sans lire ses messages
 * (UnSpike, borne, 20/12/2026), le processus principal restait figé jusqu'à la mort de VPX (254 s).
 */
export function respondsInTime(hwnd: unknown): boolean {
  const result = [0];
  return Boolean(loadApi().SendMessageTimeoutW(hwnd, WM_NULL, 0, null, SMTO_ABORTIFHUNG, PROBE_MS, result));
}

/** Met une fenêtre au premier plan ; renvoie true si elle l'a vraiment obtenu. */
export function bringToFront(target: WindowInfo): boolean {
  const w = loadApi();
  // Rien de synchrone vers une fenêtre qui ne lit pas ses messages, ni vers celle qui a le premier plan.
  if (!respondsInTime(target.hwnd)) return false;
  const front = w.GetForegroundWindow();
  if (front && !respondsInTime(front)) return false;
  if (w.IsIconic(target.hwnd)) w.ShowWindowAsync(target.hwnd, SW_RESTORE);
  const isFront = () => foregroundWindow()?.handle === target.handle;

  w.SetForegroundWindow(target.hwnd);
  if (isFront()) return true;

  const fg = foregroundWindow();
  const me = w.GetCurrentThreadId() as number;
  const attached = fg && fg.threadId !== me ? w.AttachThreadInput(me, fg.threadId, true) : false;
  try {
    // Un appui sur Alt lève le verrou de premier plan pour le processus appelant. Seul appel à keybd_event :
    // sans code de balayage, VPX 10.9 ne le voit pas, et ne le prend pas pour une touche de son jeu.
    w.keybd_event(VK_MENU, 0, 0, 0);
    w.keybd_event(VK_MENU, 0, KEYEVENTF_KEYUP, 0);
    w.BringWindowToTop(target.hwnd);
    w.SetForegroundWindow(target.hwnd);
  } finally {
    if (attached && fg) w.AttachThreadInput(me, fg.threadId, false);
  }
  return isFront();
}

/**
 * Texte d'un contrôle par WM_GETTEXT. GetWindowTextW ne lit, pour la fenêtre d'un autre
 * processus, que le texte donné à sa création : rien pour une zone d'édition remplie
 * ensuite (le rapport d'audit de VPX, le message de « Script Runtime Error »).
 * SMTO_ABORTIFHUNG : un processus bloqué ne bloque pas l'appelant.
 */
function controlText(w: Api, hwnd: unknown): string | undefined {
  const result = [0];
  if (!w.SendMessageTimeoutW(hwnd, WM_GETTEXTLENGTH, 0, null, SMTO_ABORTIFHUNG, 200, result)) return undefined;
  const length = Math.min(Number(result[0]), MAX_CONTROL_TEXT);
  if (length === 0) return '';
  const buffer = Buffer.alloc((length + 1) * 2);
  if (!w.SendMessageTimeoutW(hwnd, WM_GETTEXT, length + 1, buffer, SMTO_ABORTIFHUNG, 200, result)) return undefined;
  return buffer.toString('utf16le', 0, Math.min(Number(result[0]), length) * 2);
}

/** Contrôle d'une boîte de dialogue d'un autre processus. */
export interface DialogControl {
  hwnd: unknown;
  className: string;
  /** GWL_STYLE : pour un bouton, son type (case à cocher, bouton radio, bouton à presser…). */
  style: number;
  /** GetDlgCtrlID : le numéro que la boîte reçoit dans WM_COMMAND quand on le presse. */
  id: number;
  text: string;
}

/** Contrôles d'une fenêtre, dans l'ordre de Windows : texte (WM_GETTEXT), classe, style et numéro. */
export function windowControls(target: WindowInfo): DialogControl[] {
  const w = loadApi();
  const controls: DialogControl[] = [];
  w.EnumChildWindows(
    target.hwnd,
    (hwnd: unknown) => {
      const info = describe(w, hwnd);
      controls.push({
        hwnd,
        className: info.className,
        style: Number(w.GetWindowLongPtrW(hwnd, GWL_STYLE)) >>> 0,
        id: Number(w.GetDlgCtrlID(hwnd)),
        text: (controlText(w, hwnd) ?? info.title).trim(),
      });
      return true;
    },
    0,
  );
  return controls;
}

/** Textes d'une fenêtre et de ses contrôles : le message d'une boîte de dialogue, par exemple. */
export function windowTexts(target: WindowInfo): string[] {
  return windowControls(target)
    .map((c) => c.text)
    .filter(Boolean);
}

/**
 * Presse le bouton `control` d'une boîte de dialogue d'un autre processus, comme un clic : la boîte
 * reçoit WM_COMMAND (BN_CLICKED, numéro du bouton, son HWND). Posté, pas envoyé : un VPX occupé
 * ne bloque pas le menu. Vérifié sur la boîte VPinMAME.WSHDlg de core.vbs : elle se ferme en
 * gardant l'état de ses cases.
 */
export function pressDialogButton(dialog: WindowInfo, control: Pick<DialogControl, 'hwnd' | 'id'>): boolean {
  return Boolean(loadApi().PostMessageW(dialog.hwnd, WM_COMMAND, control.id & 0xffff, BigInt(koffi.address(control.hwnd))));
}

/**
 * La fenêtre ne répond plus : son fil ne traite plus ses messages depuis 5 s (ce qui fait afficher
 * à Windows « ne répond pas »).
 */
export function isHung(target: WindowInfo): boolean {
  return Boolean(loadApi().IsHungAppWindow(target.hwnd));
}

/** Demande poliment la fermeture d'une fenêtre (comme le bouton ×). */
export function closeWindow(target: WindowInfo): void {
  loadApi().PostMessageW(target.hwnd, WM_CLOSE, 0, 0);
}

/** Masque une fenêtre sans la fermer : son processus continue comme si elle était là. */
export function hideWindow(target: WindowInfo): void {
  loadApi().ShowWindowAsync(target.hwnd, SW_HIDE);
}

/** Réaffiche une fenêtre masquée, sans l'activer. */
export function showWindowInactive(target: WindowInfo): void {
  loadApi().ShowWindowAsync(target.hwnd, SW_SHOWNA);
}

/**
 * Déplace la fenêtre d'un autre processus en (x, y), pixels physiques du bureau, à la même
 * taille : sans l'activer ni changer sa place dans la pile, et sans attendre son processus
 * (SWP_ASYNCWINDOWPOS : la demande est postée à son fil, un VPX occupé ne bloque pas le menu).
 */
export function moveWindow(target: WindowInfo, x: number, y: number): boolean {
  const flags = SWP_NOACTIVATE | SWP_NOZORDER | SWP_NOSIZE | SWP_NOOWNERZORDER | SWP_ASYNCWINDOWPOS;
  return Boolean(loadApi().SetWindowPos(target.hwnd, null, Math.round(x), Math.round(y), 0, 0, flags));
}

/**
 * Pose la fenêtre d'un autre processus sur `rect` (pixels physiques du bureau), position et taille,
 * sans l'activer ni changer sa place dans la pile, et sans attendre son processus (comme
 * moveWindow). VPX 10.8.1 suit une fenêtre annexe redimensionnée de l'extérieur : SDL lui envoie
 * SDL_EVENT_WINDOW_RESIZED, et il refait sa surface de rendu (player.cpp, Window::OnResized).
 */
export function setWindowBounds(target: WindowInfo, rect: { x: number; y: number; width: number; height: number }): boolean {
  const flags = SWP_NOACTIVATE | SWP_NOZORDER | SWP_NOOWNERZORDER | SWP_ASYNCWINDOWPOS;
  return Boolean(loadApi().SetWindowPos(target.hwnd, null, Math.round(rect.x), Math.round(rect.y), Math.max(1, Math.round(rect.width)), Math.max(1, Math.round(rect.height)), flags));
}

/**
 * Retire la barre de titre, le cadre et les boutons réduire / agrandir d'une fenêtre d'un autre
 * processus (une fenêtre fenêtrée passe sans bordure). Sa place et sa taille ne bougent pas : la
 * zone utile s'agrandit du cadre. À suivre d'un setWindowBounds pour la caler sur son écran.
 */
export function stripWindowFrame(target: WindowInfo): boolean {
  const w = loadApi();
  const style = Number(w.GetWindowLongPtrW(target.hwnd, GWL_STYLE)) >>> 0;
  const next = (style & ~(WS_CAPTION | WS_THICKFRAME | WS_SYSMENU | WS_MINIMIZEBOX | WS_MAXIMIZEBOX)) >>> 0;
  if (next === style) return false;
  w.SetWindowLongPtrW(target.hwnd, GWL_STYLE, next | 0);
  const flags = SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_FRAMECHANGED | SWP_ASYNCWINDOWPOS;
  return Boolean(w.SetWindowPos(target.hwnd, null, 0, 0, 0, 0, flags));
}

/**
 * Touches du clavier enfoncées en ce moment, quel que soit le premier plan (GetAsyncKeyState) :
 * pendant une partie, VPX a le clavier, et Cyber Pinball lit ainsi ses propres combinaisons.
 * `vks` : codes de touche virtuelle de Windows ; rend ceux qui sont enfoncés.
 */
export function keysDown(vks: readonly number[]): number[] {
  const w = loadApi();
  return vks.filter((vk) => ((w.GetAsyncKeyState(vk) as number) & 0x8000) !== 0);
}

/** Temps entre l'appui et le relâchement d'une frappe de tapKey, comme un doigt sur une touche. */
export const TAP_HOLD_MS = 50;

/**
 * Appuie puis relâche une touche (code de touche virtuelle) pour la fenêtre au premier plan, comme
 * un vrai clavier (setKeyDown : code de balayage compris) : F12 rend à VPX l'ouverture de son propre
 * menu. Jamais keybd_event sans code de balayage : VPX 10.9 (SDL3) ignore une telle touche (essai
 * sur le PinCab, 23/12/2026 : F12 sans code, aucun effet ; avec, le menu réagit). Rend false si
 * Windows a refusé l'appui : rien n'est parti.
 */
export function tapKey(vk: number): boolean {
  if (!setKeyDown(vk, true)) return false;
  setTimeout(() => setKeyDown(vk, false), TAP_HOLD_MS);
  return true;
}

/** Taille d'une structure INPUT de Windows en 64 bits (type, puis l'union dont MOUSEINPUT est la plus grande). */
const INPUT_SIZE = 40;
const INPUT_KEYBOARD = 1;
const KEYEVENTF_UNICODE = 0x0004;
const VK_RETURN = 0x0d;

/** Une frappe (appui puis relâche) en structures INPUT : caractère Unicode (`unit`) ou touche virtuelle (`vk`). */
function keyInputs(key: { unit: number } | { vk: number }): Buffer {
  const buf = Buffer.alloc(INPUT_SIZE * 2);
  for (const [i, up] of [false, true].entries()) {
    const at = i * INPUT_SIZE;
    buf.writeUInt32LE(INPUT_KEYBOARD, at);
    if ('vk' in key) buf.writeUInt16LE(key.vk, at + 8);
    else buf.writeUInt16LE(key.unit, at + 10);
    buf.writeUInt32LE(('vk' in key ? 0 : KEYEVENTF_UNICODE) | (up ? KEYEVENTF_KEYUP : 0), at + 12);
  }
  return buf;
}

/**
 * Tape du texte dans la fenêtre au premier plan, comme un clavier (SendInput) : chaque caractère
 * en Unicode (accents, symboles, émojis par leurs deux moitiés UTF-16), le saut de ligne par la
 * touche Entrée. Sert à la télécommande quand la page est dans un vrai navigateur (Edge) : un
 * clavier à distance, pas un pilotage de la page. Rend le nombre de frappes acceptées.
 */
export function typeText(text: string): number {
  const w = loadApi();
  let sent = 0;
  for (const part of text.split('')) {
    const inputs = part === '\n' ? keyInputs({ vk: VK_RETURN }) : keyInputs({ unit: part.charCodeAt(0) });
    sent += (w.SendInput(2, inputs, INPUT_SIZE) as number) / 2;
  }
  return sent;
}

export interface KeyModifiers {
  shift?: boolean;
  ctrl?: boolean;
  alt?: boolean;
}

const MODIFIER_VK = { shift: 0x10, ctrl: 0x11, alt: 0x12 } as const;

/**
 * Appuie puis relâche une touche virtuelle par SendInput (Tab, Entrée, Retour arrière…) pour la
 * fenêtre au premier plan, les modificateurs tenus pendant la frappe (Maj+Tab, Ctrl+A, Alt+Gauche).
 */
export function pressKey(vk: number, mods: KeyModifiers = {}): boolean {
  const held = (Object.keys(MODIFIER_VK) as (keyof KeyModifiers)[]).filter((m) => mods[m]).map((m) => keyInputs({ vk: MODIFIER_VK[m] }));
  const all = Buffer.concat([...held.map((b) => b.subarray(0, INPUT_SIZE)), keyInputs({ vk }), ...held.reverse().map((b) => b.subarray(INPUT_SIZE))]);
  const count = all.length / INPUT_SIZE;
  return (loadApi().SendInput(count, all, INPUT_SIZE) as number) === count;
}

const KEYEVENTF_EXTENDEDKEY = 0x0001;
const MAPVK_VK_TO_VSC = 0;
/**
 * Touches du bloc étendu du clavier : sans le drapeau, Windows les prendrait pour celles du pavé
 * numérique (flèches) ou pour leur jumelle de gauche (Ctrl et Alt droits).
 */
const EXTENDED_VKS = new Set([0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28, 0x2d, 0x2e, 0x5b, 0x5c, 0x5d, 0x6f, 0xa3, 0xa5]);

/**
 * Appuie (`down`) ou relâche une touche pour la fenêtre au premier plan, comme un vrai clavier
 * (SendInput, code de touche virtuelle et code de balayage) : un jeu qui distingue Maj gauche et
 * Maj droite, ou les flèches du pavé numérique, les lit comme celles d'un clavier. La touche reste
 * enfoncée jusqu'au relâchement : un flipper tenu reste levé.
 */
export function setKeyDown(vk: number, down: boolean): boolean {
  const w = loadApi();
  const buf = keyboardInput(vk, (w.MapVirtualKeyW(vk, MAPVK_VK_TO_VSC) as number) & 0xffff, down);
  return (w.SendInput(1, buf, INPUT_SIZE) as number) === 1;
}

/**
 * Structure INPUT d'une touche comme un vrai clavier : code de touche virtuelle, code de balayage
 * (`scan`) et drapeau du bloc étendu. Exportée pour les essais.
 */
export function keyboardInput(vk: number, scan: number, down: boolean): Buffer {
  const buf = Buffer.alloc(INPUT_SIZE);
  buf.writeUInt32LE(INPUT_KEYBOARD, 0);
  buf.writeUInt16LE(vk, 8);
  buf.writeUInt16LE(scan, 10);
  buf.writeUInt32LE((EXTENDED_VKS.has(vk) ? KEYEVENTF_EXTENDEDKEY : 0) | (down ? 0 : KEYEVENTF_KEYUP), 12);
  return buf;
}

const INPUT_MOUSE = 0;
const MOUSE_FLAGS = { left: [0x0002, 0x0004], right: [0x0008, 0x0010] } as const;
const MOUSEEVENTF_WHEEL = 0x0800;
const MOUSEEVENTF_HWHEEL = 0x1000;

function mouseInput(flags: number, data = 0): Buffer {
  const buf = Buffer.alloc(INPUT_SIZE);
  buf.writeUInt32LE(INPUT_MOUSE, 0);
  buf.writeInt32LE(data, 16);
  buf.writeUInt32LE(flags, 20);
  return buf;
}

/** Clic (simple ou double) là où est le pointeur de la souris, comme une vraie souris (SendInput). */
export function mouseClick(button: 'left' | 'right' = 'left', count = 1): boolean {
  const [down, up] = MOUSE_FLAGS[button];
  const parts: Buffer[] = [];
  for (let i = 0; i < Math.max(1, Math.min(3, count)); i++) parts.push(mouseInput(down), mouseInput(up));
  return (loadApi().SendInput(parts.length, Buffer.concat(parts), INPUT_SIZE) as number) === parts.length;
}

/**
 * Molette sous le pointeur, au sens de sendInputEvent d'Electron (comme Windows) : `dy` positif
 * remonte la page, `dx` positif va vers la gauche ; 120 par cran.
 */
export function mouseWheel(dx: number, dy: number): boolean {
  const parts: Buffer[] = [];
  if (Math.round(dy)) parts.push(mouseInput(MOUSEEVENTF_WHEEL, Math.round(dy)));
  if (Math.round(dx)) parts.push(mouseInput(MOUSEEVENTF_HWHEEL, -Math.round(dx)));
  if (!parts.length) return true;
  return (loadApi().SendInput(parts.length, Buffer.concat(parts), INPUT_SIZE) as number) === parts.length;
}

// POINTER_TOUCH_INFO (Windows 8+, x64) : POINTER_INFO (96 octets) puis le contact tactile ; 144 octets.
const TOUCH_INFO_SIZE = 144;
const PT_TOUCH = 2;
const POINTER_FLAG_INRANGE = 0x2;
const POINTER_FLAG_INCONTACT = 0x4;
const POINTER_FLAG_DOWN = 0x10000;
const POINTER_FLAG_UPDATE = 0x20000;
const POINTER_FLAG_UP = 0x40000;
/** Aucune pastille de retour visuel sur l'écran de la borne. */
const TOUCH_FEEDBACK_NONE = 3;
const TOUCH_MASK_ALL = 0x7; // zone de contact, orientation, pression
let touchReady: boolean | undefined;

/** Le contenu de POINTER_TOUCH_INFO pour un doigt (identifiant 0) à (x, y) ; exporté pour les essais. */
export function touchContact(phase: 'down' | 'move' | 'up', x: number, y: number): Buffer {
  const buf = Buffer.alloc(TOUCH_INFO_SIZE);
  const px = Math.round(x);
  const py = Math.round(y);
  const flags = phase === 'down' ? POINTER_FLAG_DOWN | POINTER_FLAG_INRANGE | POINTER_FLAG_INCONTACT : phase === 'move' ? POINTER_FLAG_UPDATE | POINTER_FLAG_INRANGE | POINTER_FLAG_INCONTACT : POINTER_FLAG_UP;
  buf.writeUInt32LE(PT_TOUCH, 0);
  buf.writeUInt32LE(0, 4); // pointerId
  buf.writeUInt32LE(flags, 12);
  buf.writeInt32LE(px, 32); // ptPixelLocation
  buf.writeInt32LE(py, 36);
  buf.writeUInt32LE(TOUCH_MASK_ALL, 100);
  // rcContact : une pointe de doigt de 4 × 4 pixels.
  buf.writeInt32LE(px - 2, 104);
  buf.writeInt32LE(py - 2, 108);
  buf.writeInt32LE(px + 2, 112);
  buf.writeInt32LE(py + 2, 116);
  buf.writeUInt32LE(90, 136); // orientation
  buf.writeUInt32LE(phase === 'up' ? 0 : 32, 140); // pression
  return buf;
}

/**
 * Un doigt sur l'écran, par l'injection tactile de Windows (InjectTouchInput) : `down`, des `move`, puis `up`, en
 * pixels physiques du bureau. La fenêtre sous le doigt le reçoit comme celui d'un écran tactile : une page qui
 * attend un vrai glissement (TikTok au rendu mobile) défile, ce que la molette ne fait pas. Rend faux quand
 * Windows refuse l'injection (la molette reste alors le recours de l'appelant).
 */
export function touchPoint(phase: 'down' | 'move' | 'up', x: number, y: number): boolean {
  const w = loadApi();
  touchReady ??= Boolean(w.InitializeTouchInjection(1, TOUCH_FEEDBACK_NONE));
  if (!touchReady) return false;
  return Boolean(w.InjectTouchInput(1, touchContact(phase, x, y)));
}

const HWND_TOPMOST = -1;
const HWND_NOTOPMOST = -2;

/**
 * Met (ou retire) une fenêtre d'un autre processus au premier plan permanent, sans l'activer ni
 * la déplacer : la page de connexion d'Edge reste devant les fenêtres de la borne sur son écran.
 */
export function setTopmost(target: WindowInfo, on: boolean): boolean {
  const flags = SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE | SWP_NOOWNERZORDER;
  return Boolean(loadApi().SetWindowPosAfter(target.hwnd, on ? HWND_TOPMOST : HWND_NOTOPMOST, 0, 0, 0, 0, flags));
}

/**
 * Range `target` juste sous `after` dans la pile des fenêtres, sans l'activer, la déplacer ni la
 * redimensionner : une barre des tâches passée devant une fenêtre du menu retourne derrière elle
 * (screen-guard.ts). Sous une fenêtre ordinaire, elle perd son premier plan permanent, comme
 * l'Explorateur le fait lui-même devant une fenêtre plein écran active ; il le lui rend à la
 * bascule suivante. Rien n'est enregistré dans Windows.
 */
export function placeWindowBelow(target: WindowInfo, after: WindowInfo): boolean {
  const flags = SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE | SWP_NOOWNERZORDER | SWP_ASYNCWINDOWPOS;
  return Boolean(loadApi().SetWindowPos(target.hwnd, after.hwnd, 0, 0, 0, 0, flags));
}

const MOUSEEVENTF_MOVE = 0x0001;
const MOUSEEVENTF_VIRTUALDESK = 0x4000;
const MOUSEEVENTF_ABSOLUTE = 0x8000;
const SM_MOUSEPRESENT = 19;
const SM_XVIRTUALSCREEN = 76;
const SM_YVIRTUALSCREEN = 77;
const SM_CXVIRTUALSCREEN = 78;
const SM_CYVIRTUALSCREEN = 79;
const CURSOR_SHOWING = 0x1;
const CURSOR_SUPPRESSED = 0x2;
const CURSORINFO_SIZE = 24;

/** Les appels de Windows d'un déplacement du pointeur, remplaçables pour les essais (jamais de vraie entrée). */
export interface PointerCalls {
  metric(index: number): number;
  sendInput(count: number, inputs: Buffer, size: number): number;
  setCursorPos(x: number, y: number): boolean;
}

/** Déplacement absolu sur tout le bureau (tous les écrans), en entrée souris : coordonnées de 0 à 65535. */
export function absoluteMoveInput(x: number, y: number, desktop: { x: number; y: number; width: number; height: number }): Buffer {
  const scale = (v: number, origin: number, size: number) => Math.max(0, Math.min(65535, Math.round(((v - origin) * 65535) / Math.max(1, size - 1))));
  const buf = mouseInput(MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK);
  buf.writeInt32LE(scale(x, desktop.x, desktop.width), 8);
  buf.writeInt32LE(scale(y, desktop.y, desktop.height), 12);
  return buf;
}

/**
 * Le déplacement lui-même : une vraie entrée souris (SetCursorPos seul laisse le curseur invisible
 * quand Windows l'a supprimé, après un doigt ou sans souris), puis SetCursorPos pour le pixel exact.
 */
export function movePointerWith(calls: PointerCalls, x: number, y: number): boolean {
  const px = Math.round(x);
  const py = Math.round(y);
  const desktop = { x: calls.metric(SM_XVIRTUALSCREEN), y: calls.metric(SM_YVIRTUALSCREEN), width: calls.metric(SM_CXVIRTUALSCREEN), height: calls.metric(SM_CYVIRTUALSCREEN) };
  const sent = calls.sendInput(1, absoluteMoveInput(px, py, desktop), INPUT_SIZE) === 1;
  const placed = calls.setCursorPos(px, py);
  return sent || placed;
}

const cursorListeners = new Set<(x: number, y: number) => void>();

/** Prévient à chaque déplacement demandé par Cyber Pinball (pointeur dessiné si Windows n'en montre pas). */
export function onCursorMoved(listener: (x: number, y: number) => void): () => void {
  cursorListeners.add(listener);
  return () => void cursorListeners.delete(listener);
}

/**
 * Place le pointeur de la souris en (x, y), pixels physiques du bureau : sur une borne, une
 * fenêtre qui se lit à la souris l'amène sous le pointeur, qui pouvait être sur un écran
 * qui le cache. Seul chemin de Cyber Pinball pour déplacer le pointeur.
 */
export function setCursorPosition(x: number, y: number): boolean {
  const w = loadApi();
  const moved = movePointerWith(
    {
      metric: (i) => w.GetSystemMetrics(i) as number,
      sendInput: (count, inputs, size) => w.SendInput(count, inputs, size) as number,
      setCursorPos: (px, py) => Boolean(w.SetCursorPos(px, py)),
    },
    x,
    y,
  );
  for (const listener of cursorListeners) listener(Math.round(x), Math.round(y));
  return moved;
}

/** CURSORINFO relu : l'état du curseur et sa place ; exporté pour les essais. */
export function readCursorInfo(buf: Buffer): { state: 'showing' | 'hidden' | 'suppressed'; x: number; y: number } {
  const flags = buf.readUInt32LE(4);
  const state = flags & CURSOR_SHOWING ? 'showing' : flags & CURSOR_SUPPRESSED ? 'suppressed' : 'hidden';
  return { state, x: buf.readInt32LE(16), y: buf.readInt32LE(20) };
}

/** Ce que Windows fait du curseur (GetCursorInfo) et s'il détecte une souris ; undefined si illisible (bureau sécurisé). */
export function cursorStatus(): { state: 'showing' | 'hidden' | 'suppressed'; mousePresent: boolean; x: number; y: number } | undefined {
  const w = loadApi();
  const buf = Buffer.alloc(CURSORINFO_SIZE);
  buf.writeUInt32LE(CURSORINFO_SIZE, 0);
  if (!w.GetCursorInfo(buf)) return undefined;
  return { ...readCursorInfo(buf), mousePresent: (w.GetSystemMetrics(SM_MOUSEPRESENT) as number) !== 0 };
}

/**
 * Barres des tâches de Windows, visibles ou masquées : celle de l'écran principal et celle de
 * chaque autre écran. Par leur classe (FindWindowEx) : assez léger pour être relu souvent.
 */
export function taskbarWindows(): WindowInfo[] {
  const w = loadApi();
  const found: WindowInfo[] = [];
  for (const className of ['Shell_TrayWnd', 'Shell_SecondaryTrayWnd']) {
    for (let hwnd = w.FindWindowExW(null, null, className, null); hwnd; hwnd = w.FindWindowExW(null, hwnd, className, null)) found.push(describe(w, hwnd));
  }
  return found;
}
