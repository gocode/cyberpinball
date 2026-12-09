// Fenêtres de PinUP Player pendant une partie d'un VPX qui le lance lui-même (objet COM du script de la
// table) : PinUP les place d'après son PinUpPlayer.ini, commun à toutes les tables. Chez un joueur venu de
// PinUP Popper, ce fichier date de Popper : si Windows a depuis rangé les écrans autrement, le fronton du
// PuP-Pack s'ouvre sur l'écran DMD et l'inverse (PinCab, 09/12/2026, Big Trouble : écran 2 en (3840, 0),
// devenu l'écran DMD ; l'écran 5 en (5760, 0), devenu le fronton).
//
// Prudence : rien ne bouge quand le fichier est cohérent avec les écrans de la borne (la place de l'écran
// de PinUP tombe sur l'écran du même rôle). Sinon, ses fenêtres sont reportées sur le bon écran en gardant
// leur place relative (celles qui s'y posent par CustomPos comprises), sans réglage de PinUP modifié.

import type { Rect } from './model';
import { parseScreens, type PupScreen } from './puppack';

export type PupPlayerRole = 'topper' | 'backglass' | 'dmd';

/** Écrans de PinUP qui ont un rôle sur la borne : 0 topper, 2 fronton, 5 FullDMD (pupScreenRole). */
export const PUP_PLAYER_ROLE_DISPLAYS: ReadonlyArray<readonly [number, PupPlayerRole]> = [
  [0, 'topper'],
  [2, 'backglass'],
  [5, 'dmd'],
];

/** Plus de déplacements d'une même fenêtre : PinUP qui la remettrait sans cesse en place ne se bat pas avec nous. */
export const PUP_PLAYER_MAX_MOVES = 10;

/**
 * Places des écrans de PinUP dans PinUpPlayer.ini : [INFO] pour l'écran 0, [INFO1], [INFO2]… pour les
 * suivants (ScreenXPos, ScreenYPos, ScreenWidth, ScreenHeight). Un écran sans taille est ignoré.
 */
export function parsePinupPlayerIni(text: string): Map<number, Rect> {
  const found = new Map<number, Rect>();
  let current: number | undefined;
  let values: Record<string, number> = {};
  const flush = () => {
    if (current === undefined) return;
    const { screenxpos: x, screenypos: y, screenwidth: width, screenheight: height } = values;
    if ([x, y, width, height].every((v) => v !== undefined && Number.isFinite(v)) && width! > 0 && height! > 0) {
      found.set(current, { x: x!, y: y!, width: width!, height: height! });
    }
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const section = /^\[(.+)\]$/.exec(line);
    if (section) {
      flush();
      const m = /^INFO(\d*)$/i.exec(section[1]!.trim());
      current = m ? (m[1] ? Number(m[1]) : 0) : undefined;
      values = {};
      continue;
    }
    const kv = /^([^=;]+)=(.*)$/.exec(line);
    if (current !== undefined && kv) values[kv[1]!.trim().toLowerCase()] = Number.parseInt(kv[2]!.trim(), 10);
  }
  flush();
  return found;
}

/** Dossier de l'exécutable d'une ligne de commande (« "C:\…\PinUpDisplay.exe" -x » ou sans guillemets). */
export function exeDirOfCommandLine(commandLine: string | undefined): string | undefined {
  const cmd = commandLine?.trim();
  if (!cmd) return undefined;
  const exe = cmd.startsWith('"') ? cmd.slice(1, cmd.indexOf('"', 1) > 0 ? cmd.indexOf('"', 1) : undefined) : /^(.+?\.exe)\b/i.exec(cmd)?.[1] ?? cmd.split(/\s+/)[0]!;
  const cut = Math.max(exe.lastIndexOf('\\'), exe.lastIndexOf('/'));
  return cut > 0 ? exe.slice(0, cut) : undefined;
}

const center = (r: Rect) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
const inside = (p: { x: number; y: number }, r: Rect) => p.x >= r.x && p.x < r.x + r.width && p.y >= r.y && p.y < r.y + r.height;

/** Écran de PinUP posé ailleurs que sur l'écran de son rôle : sa place dans le fichier, et celle du rôle. */
export interface PupDisplayShift {
  display: number;
  role: PupPlayerRole;
  from: Rect;
  to: Rect;
}

/**
 * Écrans de PinUP (0, 2, 5) dont la place du fichier ne tombe pas sur l'écran de leur rôle (son centre hors de
 * l'écran du rôle, ou hors de tout écran). Un écran cohérent, ou un rôle que la borne n'a pas, n'en fait pas partie.
 */
export function pupDisplayShifts(info: ReadonlyMap<number, Rect>, roleRect: (role: PupPlayerRole) => Rect | undefined): PupDisplayShift[] {
  const shifts: PupDisplayShift[] = [];
  for (const [display, role] of PUP_PLAYER_ROLE_DISPLAYS) {
    const from = info.get(display);
    const to = roleRect(role);
    if (!from || !to || to.width <= 0 || to.height <= 0) continue;
    if (inside(center(from), to)) continue;
    shifts.push({ display, role, from, to });
  }
  return shifts;
}

/** Report de `rect` de la place `from` à la place `to` : même place relative (une simple translation à taille égale). */
export function shiftRect(rect: Rect, from: Rect, to: Rect): Rect {
  const sx = to.width / from.width;
  const sy = to.height / from.height;
  return {
    x: Math.round(to.x + (rect.x - from.x) * sx),
    y: Math.round(to.y + (rect.y - from.y) * sy),
    width: Math.round(rect.width * sx),
    height: Math.round(rect.height * sy),
  };
}

/**
 * Écran de PinUP d'une fenêtre d'après son titre (« PUPSCREEN12 », « PUPOVERLAY2 ») : celui que nomme son
 * CustomPos dans screens.pup (la première valeur désigne l'écran de PinUP où elle se pose), sinon le sien.
 * undefined : titre inconnu.
 */
export function pupWindowDisplay(title: string, screens: readonly PupScreen[] | undefined): { display: number; sure: boolean } | undefined {
  const m = /^PUP(?:SCREEN|OVERLAY)(\d+)$/i.exec(title.trim());
  if (!m) return undefined;
  const num = Number(m[1]);
  const line = screens ? [...screens].reverse().find((s) => s.num === num) : undefined;
  if (line?.parent !== undefined) return { display: line.parent, sure: true };
  // Sans screens.pup, un écran qui n'a pas de rôle peut se poser dans un autre (CustomPos) : pas sûr.
  return { display: num, sure: Boolean(line) || PUP_PLAYER_ROLE_DISPLAYS.some(([d]) => d === num) };
}

export interface PupPlayerWindow {
  /** Identifiant stable de la fenêtre (HWND). */
  key: bigint | number | string;
  title: string;
  rect: Rect;
}

export interface PupPlayerMove<W extends PupPlayerWindow> {
  window: W;
  to: Rect;
  shift: PupDisplayShift;
}

/**
 * Suivi d'une partie : à chaque relevé des fenêtres visibles de PinUP Player, celles qui sont encore sur la place
 * d'un écran décalé (pupDisplayShifts) et y appartiennent sont reportées sur l'écran de son rôle. L'écran d'une
 * fenêtre vient de son titre et de screens.pup ; à défaut, de la place du fichier qui la contient (la plus petite
 * des écrans 0, 2 et 5, cohérents compris : une fenêtre d'un écran bien placé ne bouge pas), et alors une seule
 * fois (reportée, elle pourrait tomber dans la place d'un autre écran décalé).
 */
export function createPupPlayerPlacer(info: ReadonlyMap<number, Rect>, roleRect: (role: PupPlayerRole) => Rect | undefined, screensPup?: string) {
  const shifts = pupDisplayShifts(info, roleRect);
  const places = PUP_PLAYER_ROLE_DISPLAYS.flatMap(([display]) => {
    const from = info.get(display);
    return from ? [{ display, from }] : [];
  });
  const screens = screensPup ? parseScreens(screensPup) : undefined;
  const moves = new Map<PupPlayerWindow['key'], number>();
  return {
    shifts,
    tick<W extends PupPlayerWindow>(windows: readonly W[]): PupPlayerMove<W>[] {
      if (!shifts.length) return [];
      const out: PupPlayerMove<W>[] = [];
      for (const w of windows) {
        if (w.rect.width <= 0 || w.rect.height <= 0) continue;
        const count = moves.get(w.key) ?? 0;
        if (count >= PUP_PLAYER_MAX_MOVES) continue;
        const named = pupWindowDisplay(w.title, screens);
        let shift: PupDisplayShift | undefined;
        if (named?.sure) {
          shift = shifts.find((s) => s.display === named.display);
        } else {
          if (count > 0) continue;
          const c = center(w.rect);
          const place = places.filter((p) => inside(c, p.from)).sort((a, b) => a.from.width * a.from.height - b.from.width * b.from.height)[0];
          shift = place && shifts.find((s) => s.display === place.display);
        }
        if (!shift || !inside(center(w.rect), shift.from)) continue;
        const to = shiftRect(w.rect, shift.from, shift.to);
        moves.set(w.key, count + 1);
        out.push({ window: w, to, shift });
      }
      return out;
    },
  };
}
