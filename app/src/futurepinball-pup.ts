// Suivi des fenêtres de PinUP Player pendant une partie de Future Pinball (19/12/2026) : chacune posée sur l'écran de
// son rôle, passée devant le fronton du jeu qui la recouvre, et dmdext arrêté dès qu'un PuP-Pack dessine le DMD
// (futurepinball-pup.ts du cœur : les trois constats de la partie MOTU). Appelé chaque seconde ; borné, pour
// qu'un jeu qui reprendrait sa place ne fasse pas une bataille sans fin.

import { futurePinballPupPlan, type PupRole, type Rect } from '@cyberpinball/core';
import type { WindowInfo } from '@cyberpinball/win-displays';

/** Pose d'une même fenêtre de PinUP Player au plus, par partie. */
export const MAX_PUP_MOVES = 20;
/** Passages devant le jeu d'une même fenêtre de PinUP Player au plus, par partie. */
export const MAX_PUP_RAISES = 60;

export interface PupWatchOptions {
  /** Processus de PinUP Player (PinUpPlayer.exe et PinUpDisplay.exe) à cet instant. */
  pupPids(): number[];
  /** Processus du jeu et de dmdext : leurs fenêtres ne doivent pas recouvrir celles du pack. */
  gamePids(): (number | undefined)[];
  roleRect(role: PupRole): Rect | undefined;
  /** Fenêtres visibles, la plus haute d'abord. */
  windows(): WindowInfo[];
  moveWindow(w: WindowInfo, r: Rect): boolean;
  /** Passe la fenêtre devant les autres, sans l'activer (setTopmost). */
  raiseWindow(w: WindowInfo): boolean;
  /** Ferme le DMD recopié par dmdext : un PuP-Pack a pris l'écran DMD. Appelé une fois. */
  stopDmdMirror?(): void;
  log(line: string): void;
}

export function createFuturePinballPupWatch(opts: PupWatchOptions): { tick(): void; roles(): PupRole[] } {
  const moved = new Map<bigint, number>();
  const raised = new Map<bigint, number>();
  let dmdStopped = false;
  let roles: PupRole[] = [];
  return {
    roles: () => roles,
    tick() {
      const pupPids = opts.pupPids();
      if (!pupPids.length) {
        roles = [];
        return;
      }
      const plan = futurePinballPupPlan({
        windows: opts.windows(),
        pupPids,
        gamePids: opts.gamePids().filter((p): p is number => p !== undefined),
        roleRect: opts.roleRect,
      });
      roles = plan.roles;
      if (plan.roles.includes('dmd') && !dmdStopped) {
        dmdStopped = true;
        opts.stopDmdMirror?.();
        opts.log(`un PuP-Pack dessine le DMD (écran 5 de PinUP Player) : le DMD recopié par dmdext, qui n'a pas de DMD natif à montrer sur une table PinEvent, est arrêté.`); // i18n-ignore : journal
      }
      for (const { window, to } of plan.place) {
        const n = (moved.get(window.handle) ?? 0) + 1;
        if (n > MAX_PUP_MOVES) continue;
        moved.set(window.handle, n);
        if (!opts.moveWindow(window, to)) continue;
        opts.log(`fenêtre ${window.title} de PinUP Player posée sur son écran (${to.x}, ${to.y}, ${to.width} × ${to.height}), elle était en (${window.rect.x}, ${window.rect.y}, ${window.rect.width} × ${window.rect.height}).`); // i18n-ignore : journal
      }
      for (const { window, over } of plan.raise) {
        const n = (raised.get(window.handle) ?? 0) + 1;
        if (n > MAX_PUP_RAISES) continue;
        raised.set(window.handle, n);
        if (!opts.raiseWindow(window)) continue;
        if (n === 1) opts.log(`fenêtre ${window.title} de PinUP Player passée devant « ${over.title} » (${over.className}) du jeu, qui la recouvrait.`); // i18n-ignore : journal
      }
    },
  };
}
