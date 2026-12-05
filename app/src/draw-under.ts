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
  const held = covered.map((w) => w.webContents);
  for (const contents of held) {
    const count = holders.get(contents) ?? 0;
    if (count === 0) contents.setBackgroundThrottling(false);
    holders.set(contents, count + 1);
  }
  const titles = covered.map((w) => w.getTitle());
  overlay.once('closed', () => {
    for (const contents of held) {
      const count = (holders.get(contents) ?? 1) - 1;
      if (count > 0) {
        holders.set(contents, count);
        continue;
      }
      holders.delete(contents);
      if (!contents.isDestroyed()) contents.setBackgroundThrottling(true);
    }
  });
  return titles;
}
