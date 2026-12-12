// Fenêtre du pointeur du téléphone (phone-remote.ts) : transparente, sans focus ni bouton dans la
// barre des tâches, que les clics et la souris de la borne traversent, posée sur tout le contenu de
// la fenêtre « Récupérer » (overlayContent) et rattachée à elle (au-dessus d'elle, réduite et fermée
// avec elle). Elle n'existe que pendant qu'un téléphone pilote : sur certains PC, une fenêtre
// transparente de la taille de l'écran s'affiche opaque et noire, et cachait la page même sans
// téléphone (rapport du 12/12/2026). Elle dessine le pointeur à chaque image de l'écran (app/renderer/remote-pointer.js) : une
// petite vue déplacée à chaque geste suivait les paquets du Wi-Fi par à-coups (essai réel du
// 06/11/2026). Cette petite vue reste le repli, quand la mesure dit que le grand calque cache la page
// (paint-check.ts). Jamais focalisée : elle ne volerait pas le clavier à la page (buttons.test.ts).

import * as path from 'node:path';
import type { BrowserWindow } from 'electron';
import { overlayContent, overlayPart } from './cover-display';
import { createWindow } from './offscreen';

/** Petit pointeur : côté de sa fenêtre, et la pointe dedans (la flèche et l'anneau du clic y tiennent). */
const SMALL = 72;
export const SMALL_TIP = 22;

/** Pose la petite fenêtre du pointeur, sa pointe en `at` (pixels du contenu de `parent`). */
export function placeSmallPointer(win: BrowserWindow, parent: BrowserWindow, at: { x: number; y: number }): void {
  overlayPart(win, parent, { x: at.x - SMALL_TIP, y: at.y - SMALL_TIP, width: SMALL, height: SMALL });
}

/**
 * Crée la fenêtre du pointeur sur `parent` ; `loaded` une fois sa page prête (et la fenêtre montrée).
 * `small` : la pointe de départ d'une petite fenêtre, déplacée par placeSmallPointer ; absent, elle couvre `parent`.
 */
export function pointerWindow(parent: BrowserWindow, rendererDir: string, loaded: (win: BrowserWindow) => void, small?: { x: number; y: number }): BrowserWindow {
  const win = createWindow({
    parent,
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
    webPreferences: { preload: path.join(__dirname, 'remote-pointer-preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
  });
  win.setIgnoreMouseEvents(true);
  win.setAlwaysOnTop(true, 'screen-saver');
  win.webContents.setAudioMuted(true);
  if (small) placeSmallPointer(win, parent, small);
  else overlayContent(win, parent);
  win.webContents.once('did-finish-load', () => {
    if (win.isDestroyed()) return;
    win.showInactive();
    loaded(win);
  });
  void win.loadFile(path.join(rendererDir, 'remote-pointer.html')).catch(() => undefined);
  return win;
}
