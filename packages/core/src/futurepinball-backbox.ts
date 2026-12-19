// Fenêtre de fronton de Future Pinball pendant une partie (18/12/2026). Future Pinball ouvre, à côté de sa
// fenêtre du playfield, une seconde fenêtre : son fronton (l'image du fronton, le nom de la table, son petit
// DMD). Il la place d'après le NOM GDI d'un écran (BackboxMonitorID du registre) et la taille de ses réglages
// (SecondMonitorWidth/Height) ; or Windows renumérote et réarrange les écrans au passage du jeu en plein écran
// (PinCab, 20/11/2026 : DMD de y=90 à y=-979, fronton de x=5760 à x=3840). Sur une borne à fronton et à DMD,
// la fenêtre s'est retrouvée PETITE, au milieu de l'écran du DMD, le fronton gardant l'image du front-end.
//
// Quel que soit le mécanisme du jeu, la correction est celle de PinUP Player et de Pinball FX : pendant la
// partie, la fenêtre de fronton du jeu est posée sur tout l'écran du fronton, tel qu'il est à cet instant
// (roleRects), et dite au journal avec ce que le jeu avait fait (de quoi trancher la cause à la partie
// suivante). Logique pure ici ; le suivi pendant la partie est dans app/src/futurepinball-backbox.ts.

import type { Rect } from './model';

/** Ce qu'il faut savoir d'une fenêtre pour la ranger (WindowInfo de win-displays, sans sa dépendance). */
export interface BackboxWindowLike {
  handle: bigint;
  pid: number;
  title: string;
  className: string;
  visible: boolean;
  minimized: boolean;
  framed?: boolean;
  rect: Rect;
}

/** Classe des fenêtres de Future Pinball (relevée sur la borne : « Future Pinball », 3840 × 2160). */
export const FUTURE_PINBALL_WINDOW_CLASS = 'FuturePinball';

function overlap(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/** Les fenêtres visibles et de taille non nulle du jeu (processus `pid`). */
export function futurePinballOwnWindows<T extends BackboxWindowLike>(windows: readonly T[], pid: number): T[] {
  return windows.filter((w) => w.pid === pid && w.visible && !w.minimized && w.rect.width > 0 && w.rect.height > 0);
}

/**
 * La fenêtre du playfield parmi celles du jeu : celle qui recouvre le plus l'écran du playfield ; sans
 * recouvrement (le jeu l'a posée ailleurs aussi), la plus grande.
 */
export function futurePinballPlayfieldWindow<T extends BackboxWindowLike>(own: readonly T[], playfield: Rect | undefined): T | undefined {
  const area = (w: T) => w.rect.width * w.rect.height;
  const bySize = [...own].sort((a, b) => area(b) - area(a));
  if (!playfield) return bySize[0];
  const best = [...own].sort((a, b) => overlap(b.rect, playfield) - overlap(a.rect, playfield) || area(b) - area(a))[0];
  return best && overlap(best.rect, playfield) > 0 ? best : bySize[0];
}

/** Fenêtre du jeu qui peut être son fronton : sa classe ou son titre (« Future Pinball - Backbox »). */
export function isBackboxCandidate(w: BackboxWindowLike): boolean {
  return w.className === FUTURE_PINBALL_WINDOW_CLASS || /backbox|backglass/i.test(w.title);
}

/**
 * Fenêtre de fronton du jeu et sa place : tout l'écran du fronton, tel qu'il est maintenant. Les fenêtres du
 * jeu autres que celle du playfield, de la classe du jeu ou titrées « Backbox ». Une fenêtre déjà exactement
 * sur l'écran du fronton reste où elle est. undefined : pas d'écran de fronton (une borne sans fronton laisse
 * le jeu faire), ou rien à poser.
 */
export function futurePinballBackboxTargets<T extends BackboxWindowLike>(windows: readonly T[], pid: number, playfield: Rect | undefined, backglass: Rect | undefined): { window: T; to: Rect }[] {
  if (!backglass || backglass.width <= 0 || backglass.height <= 0) return [];
  const own = futurePinballOwnWindows(windows, pid);
  const main = futurePinballPlayfieldWindow(own, playfield);
  const out: { window: T; to: Rect }[] = [];
  for (const w of own) {
    if (w === main || !isBackboxCandidate(w)) continue;
    const same = w.rect.x === backglass.x && w.rect.y === backglass.y && w.rect.width === backglass.width && w.rect.height === backglass.height;
    if (!same) out.push({ window: w, to: { ...backglass } });
  }
  return out;
}

/** Une fenêtre du jeu en une ligne de journal : titre, classe, place, cadre. */
export function describeGameWindow(w: BackboxWindowLike): string {
  return `« ${w.title} » [${w.className}] ${w.rect.width} × ${w.rect.height} en (${w.rect.x}, ${w.rect.y})${w.framed ? ', avec cadre' : ''}`; // i18n-ignore : journal
}
