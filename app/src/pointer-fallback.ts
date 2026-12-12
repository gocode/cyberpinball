// Pointeur de Cyber Pinball dessiné quand Windows ne montre pas le sien (borne sans souris) pendant
// un pilotage au téléphone ou aux boutons : petite fenêtre transparente, au-dessus de tout (Edge
// compris), que la souris traverse et qui ne prend jamais le focus. Règles : core/pointervisible.ts.

import { screen, type BrowserWindow } from 'electron';
import { POINTER_FOLLOW_MS, POINTER_SETTLE_MS, pointerFollowStart, pointerFollowStep, type PointerFollow } from '@cyberpinball/core';
import { cursorStatus, onCursorMoved } from '@cyberpinball/win-displays';
import { createWindow, OFFSCREEN, windowRect } from './offscreen';

/** Côté de la fenêtre, en points ; la pointe de la flèche est en haut à gauche. */
const SIZE = 48;
const PAGE =
  'data:text/html;charset=utf-8,' +
  encodeURIComponent(
    '<!doctype html><html style="background:transparent;overflow:hidden;cursor:none"><body style="margin:0">' +
      '<svg width="48" height="48" viewBox="0 0 48 48"><path d="M1 1 L1 36 L10 28 L16 43 L24 39.5 L18 25 L30 25 Z" fill="#fff" stroke="#000" stroke-width="2.5" stroke-linejoin="round"/></svg></body></html>',
  );

let started = false;
let follow: PointerFollow | undefined;
let timer: NodeJS.Timeout | undefined;
let drawn: BrowserWindow | undefined;
/** Écartée : sur ce PC, cette fenêtre transparente cache la page (paint-check.ts). */
let removed = false;

/** Retire la flèche et n'en dessine plus ; false si elle n'était pas affichée (rien ne change alors). */
export function removeDrawnPointer(): boolean {
  if (!drawn || drawn.isDestroyed()) return false;
  removed = true;
  stop();
  return true;
}

/** La flèche n'était pas en cause : elle revient au prochain déplacement. */
export function restoreDrawnPointer(): void {
  removed = false;
}

/**
 * Suit chaque déplacement du pointeur demandé par Cyber Pinball. Hors écran, rien : aucun pointeur
 * n'est déplacé pendant un essai.
 */
export function startPointerFallback(): void {
  if (OFFSCREEN || started || process.platform !== 'win32') return;
  started = true;
  onCursorMoved((x, y) => {
    if (removed) return;
    const now = Date.now();
    follow = follow ? { ...follow, x, y, movedAt: now } : pointerFollowStart(x, y, now);
    timer ??= setTimeout(tick, POINTER_SETTLE_MS);
  });
}

function tick(): void {
  timer = undefined;
  if (!follow) return;
  let status;
  try {
    status = cursorStatus();
  } catch (error) {
    console.warn(`Pointeur : état du curseur illisible (${(error as Error).message})`); // i18n-ignore : journal
    return stop();
  }
  // Illisible un instant (demande d'autorisation de Windows) : on repasse, jusqu'au repos.
  if (!status) status = { state: 'showing' as const, mousePresent: true, x: follow.x, y: follow.y };
  const r = pointerFollowStep(follow, status, Date.now());
  follow = r.follow;
  if (r.log) console.log(r.log);
  if (r.done) return stop();
  if (r.draw) show(r.draw);
  else hide();
  timer = setTimeout(tick, POINTER_FOLLOW_MS);
}

function stop(): void {
  follow = undefined;
  hide();
}

function hide(): void {
  const win = drawn;
  drawn = undefined;
  if (win && !win.isDestroyed()) win.destroy();
}

function show(at: { x: number; y: number }): void {
  const point = screen.screenToDipPoint(at);
  if (drawn && !drawn.isDestroyed()) {
    drawn.setPosition(Math.round(point.x), Math.round(point.y));
    // Edge ramené devant à chaque clic : le pointeur repasse au-dessus.
    drawn.moveTop();
    return;
  }
  // Rectangle en pixels physiques, à la taille voulue à l'échelle de cet écran.
  const side = Math.round(SIZE * screen.getDisplayNearestPoint(point).scaleFactor);
  const bounds = { x: at.x, y: at.y, width: side, height: side };
  const win = createWindow({
    ...windowRect(bounds),
    title: 'Cyber Pinball — Pointeur', // i18n-ignore : titre d'une fenêtre sans cadre, vu au journal seul
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    focusable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    backgroundColor: '#00000000',
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.setIgnoreMouseEvents(true);
  win.setAlwaysOnTop(true, 'screen-saver');
  win.webContents.once('did-finish-load', () => {
    if (win.isDestroyed()) return;
    win.showInactive();
  });
  // Fermée par d'autres (une partie se lance : closeTopmostWindows) : le suivi s'arrête.
  win.on('closed', () => {
    if (drawn !== win) return;
    drawn = undefined;
    follow = undefined;
  });
  void win.loadURL(PAGE).catch(() => undefined);
  drawn = win;
}
