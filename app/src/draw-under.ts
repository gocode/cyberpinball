// Un calque transparent d'Electron qui reçoit la souris masque, pour Chromium, tout ce qu'il couvre :
// son occlusion native le croit opaque (fenêtre ni « layered » ni traversée par la souris). Une
// fenêtre de Cyber Pinball dessous, en plein écran, n'est alors plus dessinée et ses vidéos
// s'arrêtent : le fond du FullDMD passait au noir dès les réglages en partie, impossible d'y placer
// le DMD (05/12/2026). Mesuré sur un bureau caché : 0 image/s sous le calque, 60 une fois levé le
// frein d'arrière-plan de la fenêtre recouverte.
//
// Tout calque transparent sans setIgnoreMouseEvents(true) passe par keepDrawnUnder (garde :
// draw-under.test.ts). Un calque traversé par la souris ne masque rien.

import type { BrowserWindow, Rectangle } from 'electron';

type Contents = BrowserWindow['webContents'];

/** Nombre de calques qui tiennent chaque fenêtre dessinée : le frein revient avec le dernier fermé. */
const holders = new Map<Contents, number>();

/**
 * Garde la page dessinée (ni frein d'arrière-plan, ni pause des médias quand une fenêtre la recouvre) tant que
 * la retenue n'est pas rendue. Comptée : le frein ne revient qu'avec la dernière retenue rendue.
 */
export function keepContentsDrawn(contents: Contents): () => void {
  const count = holders.get(contents) ?? 0;
  if (count === 0) contents.setBackgroundThrottling(false);
  holders.set(contents, count + 1);
  let given = false;
  return () => {
    if (given) return;
    given = true;
    const left = (holders.get(contents) ?? 1) - 1;
    if (left > 0) return void holders.set(contents, left);
    holders.delete(contents);
    if (!contents.isDestroyed()) contents.setBackgroundThrottling(true);
  };
}

function overlaps(a: Rectangle, b: Rectangle): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/**
 * Tant que `overlay` existe, les fenêtres de `windows` qu'il recouvre (`bounds`) restent dessinées.
 * À appeler avant de montrer le calque. Rend les titres des fenêtres tenues, pour le journal.
 */
export function keepDrawnUnder(overlay: BrowserWindow, bounds: Rectangle, windows: readonly BrowserWindow[]): string[] {
  const covered = windows.filter(
    (w) => w !== overlay && !w.isDestroyed() && overlaps(w.getBounds(), bounds) && (holders.has(w.webContents) || w.webContents.getBackgroundThrottling()),
  );
  const releases = covered.map((w) => keepContentsDrawn(w.webContents));
  const titles = covered.map((w) => w.getTitle());
  overlay.once('closed', () => {
    for (const release of releases) release();
  });
  return titles;
}
