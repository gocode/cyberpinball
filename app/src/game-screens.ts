// Écrans de la borne pendant une partie (packages/core/src/gamescreens.ts) : chaque fenêtre du
// front-end suit l'écran de son rôle quand un jeu change la définition d'un écran, et la fenêtre
// d'un jeu autre que VPX qui dessine sur un écran (mode borne de Pinball FX et de Pinball FX3,
// fenêtres annexes de Future Pinball) repasse devant celle du front-end. Rien n'est activé :
// le premier plan reste au jeu. frontend.ts n'en reçoit que le branchement.

import { screen, type BrowserWindow } from 'electron';
import {
  followDisplays,
  hiddenVpxWindows,
  gameScreens,
  misplacedWindows,
  screenSurfaces,
  surfaceRoleRects,
  windowsOverSpike,
  type ObservedDisplay,
  type RoleDisplays,
  type RoleId,
  type RoleRect,
  type ScreenZone,
  type StackedWindow,
} from '@cyberpinball/core';
import { listWindows, placeWindowBelow, type WindowInfo } from '@cyberpinball/win-displays';
import { coverDisplay } from './cover-display';
import { createRetakeGuard, FOCUS_RETAKE_LIMIT } from './focus-guard';
import { isShown, OFFSCREEN, windowRect } from './offscreen';
import { nameScreen } from './screen-guard';

export interface FollowScreensInput {
  /** Écran de chaque rôle tel que le front-end le connaît (menuAssignments). */
  assignments: RoleDisplays;
  zones: Partial<Record<RoleId, ScreenZone>>;
  /** Fenêtre de chaque écran, par le rôle qui la nomme (openWindows). */
  windows: ReadonlyMap<RoleId, BrowserWindow>;
  /** Écrans relus maintenant (observedDisplays). */
  observed: readonly ObservedDisplay[];
  /** Nom d'un rôle dans le journal (« fronton », « DMD »…). */
  label: (role: RoleId) => string;
  log: (line: string) => void;
}

const where = (d: ObservedDisplay) => `${d.bounds.width} × ${d.bounds.height} en ${d.bounds.x}, ${d.bounds.y}`; // i18n-ignore : journal

/**
 * Écrans changés (définition, place, sens), pendant une partie comme au menu : chaque fenêtre du
 * front-end est reposée sur l'écran de son rôle, reconnu à son identité et non à ses anciennes
 * coordonnées. Une fenêtre trouvée sur l'écran d'un autre rôle est notée dans le journal. Rend les
 * nouvelles assignations et zones des rôles, ou undefined si rien n'a bougé.
 */
export function followScreens(input: FollowScreensInput): { assignments: RoleDisplays; roleRects: RoleRect[] } | undefined {
  if (OFFSCREEN) return undefined;
  const { assignments, moved } = followDisplays(input.assignments, input.observed);
  const rects: Partial<Record<RoleId, { x: number; y: number; width: number; height: number }>> = {};
  // Une fenêtre cachée ou réduite (mode bureau) n'est sur aucun écran : seules les fenêtres affichées sont vérifiées.
  for (const [role, win] of input.windows) if (isShown(win) && !win.isMinimized()) rects[role] = screen.dipToScreenRect(win, win.getBounds());
  const misplaced = misplacedWindows(assignments, rects, input.observed);
  for (const m of misplaced) {
    const own = assignments[m.role]!;
    input.log(`Écrans : la fenêtre du ${input.label(m.role)} est ${m.on ? `sur l’écran ${where(m.on)}` : 'hors de tout écran'} au lieu du sien (${where(own)}) ; reposée sur son écran.`); // i18n-ignore : journal
  }
  if (!moved.length && !misplaced.length) return undefined;
  for (const m of moved) input.log(`Écrans : l’écran du ${input.label(m.role)} est passé de ${where(m.from)} à ${where(m.to)} (définition changée par un jeu, écran rebranché ou tourné) ; sa fenêtre le suit.`); // i18n-ignore : journal
  const surfaces = screenSurfaces(assignments, input.zones);
  // Seules les fenêtres concernées sont reposées : une reprise du plein écran se verrait.
  const concerned = new Set<RoleId>([...moved.map((m) => m.role), ...misplaced.map((m) => m.role)]);
  for (const s of surfaces) {
    const win = input.windows.get(s.role);
    if (!win || win.isDestroyed() || ![s.role, ...s.parts.map((p) => p.role)].some((r) => concerned.has(r))) continue;
    const bounds = windowRect(s.display.bounds);
    coverDisplay(win, bounds);
    nameScreen(bounds, input.label(s.role));
  }
  return { assignments, roleRects: surfaceRoleRects(surfaces) };
}

/**
 * Partie d'un jeu autre que VPX : rôles que le jeu occupe (ses seules fenêtres comptent), et ses
 * fenêtres cachées par le front-end repassées devant (placeWindowBelow, sans activation ni
 * déplacement). `seen` : fenêtres du jeu déjà signalées pendant cette partie (une ligne chacune).
 */
export function watchGameWindows(input: { zones: readonly RoleRect[]; stack: readonly WindowInfo[]; ownPid: number; gamePids: readonly number[]; game: string; seen: Set<bigint>; label: (role: RoleId) => string; log: (line: string) => void; ignored?: (stack: readonly WindowInfo[]) => WindowInfo | undefined }): RoleId[] {
  const { occupied, hidden } = gameScreens<WindowInfo & StackedWindow>(input.zones, input.stack, input.ownPid, input.gamePids, (() => { const skipped = input.ignored?.(input.stack); return skipped ? (w) => w.handle === skipped.handle : undefined; })());
  for (const h of hidden) {
    // De la plus basse à la plus haute : l'ordre des fenêtres du front-end entre elles est gardé.
    for (const ours of h.ours) placeWindowBelow(ours, h.game);
    if (input.seen.has(h.game.handle)) continue;
    input.seen.add(h.game.handle);
    input.log(`Partie : « ${h.game.title || '(sans titre)'} » de ${input.game} dessine sur le ${input.label(h.role)} ; le front-end passe derrière.`); // i18n-ignore : journal
  }
  return occupied;
}

/**
 * Partie VPX : son fronton, son DMD ou son topper caché par une fenêtre du front-end repasse devant elle, sans
 * activation ni déplacement (hiddenVpxWindows). `seen` : fenêtres déjà signalées, une ligne chacune par partie.
 */
export function uncoverVpxWindows(input: { stack: readonly WindowInfo[]; ownPid: number; seen: Set<bigint>; label: (role: RoleId) => string; log: (line: string) => void }): void {
  for (const h of hiddenVpxWindows<WindowInfo & StackedWindow>(input.stack, input.ownPid)) {
    for (const ours of h.ours) placeWindowBelow(ours, h.game);
    if (input.seen.has(h.game.handle)) continue;
    input.seen.add(h.game.handle);
    input.log(`[avertissement] Partie : « ${h.game.title} » (${input.label(h.role)}) était cachée par ${h.ours.map((o) => `« ${o.title} »`).join(', ')} ; le front-end repasse derrière.`); // i18n-ignore : journal
  }
}

const spikeTopGuard = createRetakeGuard({ ...FOCUS_RETAKE_LIMIT, max: 40 });

/** Un PuP-Pack ou le ScoreView de VPX repassé devant la fenêtre du jeu Stern (UnSpike) est remis derrière elle (borné : focus-guard.ts). */
export function keepSpikeOnTop(stack: readonly WindowInfo[], ownPid: number): string[] {
  const found = windowsOverSpike(stack, ownPid);
  if (!found) return [];
  if (!spikeTopGuard.allow(Date.now())) {
    if (spikeTopGuard.justTripped()) console.log('[avertissement] Partie : une fenêtre repasse sans cesse devant le jeu Stern (plus de 40 remises derrière en 10 s) ; Cyber Pinball cesse de la remettre pendant 10 s.'); // i18n-ignore : journal
    return [];
  }
  for (const w of found.over) placeWindowBelow(w, found.spike);
  return found.over.map((w) => w.title || w.className);
}

/** Boîte de dialogue de Windows (erreur de script de VPX) : jamais cachée derrière l'écran de chargement. */
const DIALOG_CLASS = '#32770';

export interface CoverGameInput {
  title: string;
  ownPid: number;
  gamePid: number | undefined;
  log: (line: string) => void;
  /** Pile des fenêtres affichées (de la plus haute à la plus basse) et mise derrière, remplaçables pour les essais. */
  list?: () => WindowInfo[];
  below?: (target: WindowInfo, after: WindowInfo) => boolean;
  everyMs?: number;
  checkMs?: number;
}

/**
 * Table UnSpike dont le jeu Stern démarre : la fenêtre `title` du front-end (son écran de chargement) reste
 * devant la table, sans passer « au-dessus de tout » ni prendre le focus : les fenêtres du jeu qui la
 * recouvrent sont glissées derrière elle. release() la repasse sous la table.
 */
export function coverGame(input: CoverGameInput): { release(): void } {
  const list = input.list ?? (() => listWindows((w) => w.visible));
  const below = input.below ?? placeWindowBelow;
  const read = () => {
    const stack = list();
    const at = stack.findIndex((w) => w.pid === input.ownPid && w.title === input.title);
    const ours = stack[at];
    const over = ours ? stack.slice(0, at).filter((w) => w.pid === input.gamePid && !w.minimized && w.className !== DIALOG_CLASS) : [];
    return { stack, ours, over };
  };
  let lost = false;
  let check: NodeJS.Timeout | undefined;
  const guard = createRetakeGuard({ ...FOCUS_RETAKE_LIMIT, max: 40 });
  const hold = () => {
    const { ours, over } = read();
    if (!ours) {
      if (!lost) input.log(`[avertissement] Table Stern : écran de chargement non posé devant le jeu, fenêtre « ${input.title} » introuvable.`); // i18n-ignore : journal
      lost = true;
      return;
    }
    if (!over.length) return;
    // Dispute du premier plan (VPX 10.9 et son ScoreView, 20/12/2026) : trop de remises derrière en peu de temps, pause.
    if (!guard.allow(Date.now())) {
      if (guard.justTripped()) input.log(`[avertissement] Table Stern : l’écran de chargement et le jeu se disputent le premier plan (plus de 40 remises derrière en 10 s) ; l’écran cesse de les remettre pendant 10 s.`); // i18n-ignore : journal
      return;
    }
    // De la plus basse à la plus haute : leur ordre entre elles est gardé.
    const moved = [...over].reverse().filter((w) => below(w, ours)).length;
    if (check) return;
    input.log(`Table Stern : écran de chargement posé devant le jeu (${moved} fenêtre(s) du jeu glissée(s) derrière sur ${over.length}).`); // i18n-ignore : journal
    check = setTimeout(() => {
      const left = read().over;
      if (left.length) input.log(`[avertissement] Table Stern : l’écran de chargement ne tient pas, encore devant : ${left.map((w) => w.title || w.className).join(', ')}.`); // i18n-ignore : journal
    }, input.checkMs ?? 1000);
  };
  hold();
  const timer = setInterval(hold, input.everyMs ?? 200);
  return {
    release() {
      clearInterval(timer);
      clearTimeout(check);
      const { stack, ours } = read();
      // Jeu déjà fermé (partie quittée) : rien à faire.
      const lowest = stack.filter((w) => w.pid === input.gamePid && !w.minimized).at(-1);
      if (ours && lowest) below(ours, lowest);
    },
  };
}
