// PuP-Pack joué par une table de Future Pinball (PinEvent V2 : la table lance PinUP Player par son script,
// PinUpPlayer.exe, 50 s après le jeu) pendant une partie sur borne (19/12/2026). Trois constats de la partie MOTU :
//  1. le fronton de Future Pinball (« Backbox Display ») recouvrait les vidéos du pack : les fenêtres de PinUP
//     Player, au premier plan permanent ou non, ne passaient pas devant elle ;
//  2. le DMD recopié par dmdext (Future Pinball Intercept) était NOIR et cachait le DMD du pack : une table
//     PinEvent n'écrit pas de DMD natif, son DMD est celui du PuP-Pack (écran 5, FullDMD) ;
//  3. seules les fenêtres de PinUpDisplay.exe étaient posées sur leur écran, jamais celles de PinUpPlayer.exe.
// Logique pure ici ; le suivi pendant la partie est dans app/src/futurepinball-pup.ts.

import * as path from 'node:path';
import type { Rect } from './model';
import { pupScreenRole, pupWindowPlacement } from './futurepinball';
import { activePacks, pupVideosDir } from './pupdisabled';
import { packDriverMissing, type PinupInstall } from './fp-pupack';
import { findPackRoot, packScreens, pupDmdRoot, pupWindows } from './puppack';

export type PupRole = 'topper' | 'backglass' | 'dmd';

/** Ce que les PuP-Packs rangés dans le dossier d'une table dessinent (lus dans leurs screens.pup). */
export interface FuturePinballPackScreens {
  /** Noms des packs rangés avec la table. */
  packs: string[];
  /** Un pack dessine le fronton. */
  backglass: boolean;
  /** Un pack dessine le DMD sur l'écran 5 (FullDMD) : le DMD recopié par dmdext n'a alors rien à montrer ni à recouvrir. */
  fullDmd: boolean;
  /**
   * Packs rangés qui ne peuvent pas tourner (pilote de PinUP Player 2.0 absent) : ils ne comptent ni pour le fronton ni
   * pour le DMD, la table se joue comme sans PuP-Pack. Toujours vide quand PinUP Player n'est pas décrit (`pinup` absent).
   */
  unusable: FuturePinballUnusablePack[];
  /** Au moins un pack rangé peut tourner. */
  usable: boolean;
}

export interface FuturePinballUnusablePack {
  pack: string;
  /** Pilote exigé par le pack (usePuPDriver.ini) et absent du dossier de PinUP Player. */
  driver: string;
}

/**
 * Les PuP-Packs de la table (`<table>\pupvideos`) et les fenêtres qu'ils occupent ; vide : aucun pack rangé là.
 * `pinup` donné : un pack dont PinUP Player n'a pas le pilote exigé (PinUPDisplayX2.exe, PinUP Player 2.0) ne dessine rien
 * et n'est pas compté : sinon le fronton et le DMD, que le jeu devrait remplir, resteraient vides (PinCab, 19/12/2026).
 */
export function futurePinballPackScreens(folder: string | undefined, pinup?: PinupInstall): FuturePinballPackScreens {
  const out: FuturePinballPackScreens = { packs: [], backglass: false, fullDmd: false, unusable: [], usable: false };
  const videos = folder ? pupVideosDir(folder) : undefined;
  if (!videos) return out;
  for (const name of activePacks(folder!)) {
    out.packs.push(name);
    const dir = path.join(videos, name);
    const root = findPackRoot(dir) ?? dir;
    const driver = pinup ? packDriverMissing(root, pinup.pupVideos) : undefined;
    if (driver) {
      out.unusable.push({ pack: name, driver });
      continue;
    }
    out.usable = true;
    const screens = packScreens(root);
    if (!screens.length) continue;
    if (pupWindows(screens).backglass) out.backglass = true;
    if (pupDmdRoot(screens) === 5) out.fullDmd = true;
  }
  return out;
}

/** Ce qu'il faut savoir d'une fenêtre pour la ranger (WindowInfo de win-displays, sans sa dépendance). */
export interface PupWindowLike {
  handle: bigint;
  pid: number;
  title: string;
  visible: boolean;
  minimized: boolean;
  rect: Rect;
}

export interface FuturePinballPupInput<T extends PupWindowLike> {
  /** Fenêtres visibles, la plus haute de la pile d'abord (listWindows). */
  windows: readonly T[];
  /** Processus de PinUP Player (PinUpPlayer.exe, PinUpDisplay.exe). */
  pupPids: readonly number[];
  /** Processus du jeu et de dmdext : les fenêtres qui ne doivent pas rester devant celles du pack. */
  gamePids: readonly number[];
  roleRect(role: PupRole): Rect | undefined;
}

export interface FuturePinballPupPlan<T> {
  /** Fenêtres de PinUP Player à poser sur l'écran de leur rôle. */
  place: { window: T; role: PupRole; to: Rect }[];
  /** Fenêtres de PinUP Player passées devant une fenêtre du jeu qui les recouvre. */
  raise: { window: T; role: PupRole; over: T }[];
  /** Rôles qu'une fenêtre du pack occupe maintenant. */
  roles: PupRole[];
}

function overlaps(a: Rect, b: Rect): boolean {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0;
}

/**
 * Ce qu'il faut faire des fenêtres de PinUP Player pendant la partie : les poser chacune sur l'écran de son
 * rôle (pupScreenRole, pupWindowPlacement), et les passer devant toute fenêtre du jeu (ou de dmdext) qui
 * les recouvre et qui est plus haute qu'elles dans la pile (le fronton « Backbox Display » de Future Pinball).
 */
export function futurePinballPupPlan<T extends PupWindowLike>(input: FuturePinballPupInput<T>): FuturePinballPupPlan<T> {
  const plan: FuturePinballPupPlan<T> = { place: [], raise: [], roles: [] };
  const mine = input.windows.filter((w) => w.visible && !w.minimized && w.rect.width > 0 && w.rect.height > 0);
  for (const w of mine) {
    if (!input.pupPids.includes(w.pid)) continue;
    const role = pupScreenRole(w.title);
    if (!role) continue;
    if (!plan.roles.includes(role)) plan.roles.push(role);
    const to = pupWindowPlacement(w.rect, input.roleRect(role));
    if (to) plan.place.push({ window: w, role, to });
    const rect = to ?? w.rect;
    // Au-dessus d'elle dans la pile : les fenêtres qui précèdent la sienne dans la liste.
    const above = mine.slice(0, mine.indexOf(w));
    const over = above.find((o) => input.gamePids.includes(o.pid) && !input.pupPids.includes(o.pid) && overlaps(o.rect, rect));
    if (over) plan.raise.push({ window: w, role, over });
  }
  return plan;
}

/** Lignes de journal pour les packs inutilisables : ce qui manque, et ce que la partie fait à la place. */
export function describeUnusablePacks(screens: Pick<FuturePinballPackScreens, 'unusable'>): string[] {
  return screens.unusable.map(
    (u) => `PuP-Pack "${u.pack}" : il demande PinUP Player 2.0 (${u.driver}), absent du PinUP Player de la borne : ses écrans ne s'afficheront pas ; la table se joue comme sans PuP-Pack (fronton plein écran de BAM, DMD recopié par dmdext, pas de suivi des fenêtres de PinUP Player).`, // i18n-ignore : journal
  );
}
