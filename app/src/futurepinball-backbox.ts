// Suivi de la fenêtre de fronton de Future Pinball pendant une partie (18/12/2026) : posée sur l'écran du
// fronton de la borne, tel qu'il est à cet instant (futurepinball-backbox.ts du cœur). Sur le modèle de
// PinUP Player (placePupWindows) et de Pinball FX (placePinballFxBackglassWindow) : appelé chaque seconde,
// borné en déplacements (un jeu qui reprendrait sa place à chaque fois ne se bat pas avec nous), et
// bavard là où il faut apprendre : les fenêtres du jeu sont décrites au journal à chaque changement (au plus
// MAX_REPORTS fois), de quoi trancher la cause d'un fronton mal placé à la partie suivante.

import { describeGameWindow, futurePinballBackboxTargets, futurePinballOwnWindows, type Rect } from '@cyberpinball/core';
import type { WindowInfo } from '@cyberpinball/win-displays';

/** Déplacements au plus par partie. */
export const MAX_BACKBOX_MOVES = 40;
/** Descriptions des fenêtres du jeu au journal, au plus par partie. */
export const MAX_BACKBOX_REPORTS = 12;
/** Déplacements d'une même fenêtre au-delà desquels le jeu est dit la remettre ailleurs. */
export const BACKBOX_RESISTANCE = 3;

export interface BackboxWatchOptions {
  /** Processus du jeu (undefined : pas encore là). */
  pid(): number | undefined;
  /** Écrans des rôles tels qu'ils sont maintenant. */
  roleRect(role: 'playfield' | 'backglass'): Rect | undefined;
  windows(): WindowInfo[];
  moveWindow(w: WindowInfo, r: Rect): boolean;
  /** Une ligne de journal. */
  log(line: string): void;
}

/**
 * Le suivi : `tick()` à appeler régulièrement. Rend les places données (pour les tests).
 */
export function createFuturePinballBackboxWatch(opts: BackboxWatchOptions): { tick(): Rect[]; moves(): number } {
  let moves = 0;
  let reports = 0;
  let lastReport = '';
  const movedByWindow = new Map<bigint, number>();
  const resisted = new Set<bigint>();
  return {
    moves: () => moves,
    tick() {
      const pid = opts.pid();
      if (pid === undefined) return [];
      const all = opts.windows();
      const own = futurePinballOwnWindows(all, pid);
      // Ce que le jeu a fait de ses fenêtres, dit à chaque changement : la preuve à relire après la partie.
      const report = own.map(describeGameWindow).join(' ; ');
      if (report && report !== lastReport && reports < MAX_BACKBOX_REPORTS) {
        lastReport = report;
        reports++;
        const playfield = opts.roleRect('playfield');
        const backglass = opts.roleRect('backglass');
        const where = (r: Rect | undefined) => (r ? `${r.width} × ${r.height} en (${r.x}, ${r.y})` : 'aucun');
        opts.log(`fenêtres du jeu ${own.length} (${report}) ; écran du playfield ${where(playfield)}, écran du fronton ${where(backglass)}.`); // i18n-ignore : journal
      }
      if (moves >= MAX_BACKBOX_MOVES) return [];
      const placed: Rect[] = [];
      for (const { window, to } of futurePinballBackboxTargets(own, pid, opts.roleRect('playfield'), opts.roleRect('backglass'))) {
        if (moves >= MAX_BACKBOX_MOVES) break;
        const was = { ...window.rect };
        if (!opts.moveWindow(window, to)) continue;
        moves++;
        placed.push(to);
        opts.log(`fenêtre du fronton du jeu posée sur l'écran du fronton (${to.x}, ${to.y}, ${to.width} × ${to.height}), elle était en (${was.x}, ${was.y}, ${was.width} × ${was.height}).`); // i18n-ignore : journal
        const n = (movedByWindow.get(window.handle) ?? 0) + 1;
        movedByWindow.set(window.handle, n);
        if (n >= BACKBOX_RESISTANCE && !resisted.has(window.handle)) {
          resisted.add(window.handle);
          opts.log(`diagnostic : le jeu remet la fenêtre du fronton ailleurs (déplacée ${n} fois) ; elle est reposée jusqu'à ${MAX_BACKBOX_MOVES} fois.`); // i18n-ignore : journal
        }
      }
      return placed;
    },
  };
}
