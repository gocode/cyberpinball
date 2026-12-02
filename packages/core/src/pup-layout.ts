// Where the PUP plugin of Cyber Pinball draws each screen of a screens.pup (patched Cyber
// Pinball 18, PUPScreen::GetWindowScreenNum and PUPManager::Render).
//
// The first value of a CustomPos names a physical display, as in PinUP Player (0 topper, 1 DMD,
// 2 backglass, 3 playfield, 4 music, 5 full DMD, 6 4:3 backglass), never the pack screen of the
// same number: Pulp Fiction positions its screen 5 on 2 and other screens on 5, which stay on
// the full DMD. The table is fixed: nothing is read from a PinUP Player installation. A display
// the cabinet lacks shows nothing. Values 7 to 98 follow the pack screen of that number.

import type { PupScreen } from './puppack';

/** VPX windows the PUP plugin draws in. */
export type PupWindow = 'topper' | 'backglass' | 'dmd';

/** Displays of a window, in the order the plugin prefers them (PUPManager::Render). */
const WINDOW_DISPLAYS: Record<PupWindow, [number] | [number, number]> = { topper: [0], backglass: [2, 6], dmd: [5, 1] };

const LAST_DISPLAY = 6;
/** From 99 on, the plugin ignores the CustomPos: the screen keeps the whole of its own display. */
export const PUP_UNSUPPORTED_SOURCE = 99;

export interface PupLayout {
  /** Screens the plugin holds: the last line of each number, and the parents it creates. */
  screens: Map<number, PupScreen>;
  /** Number of the display that shows screen `num` (7 or more: none). */
  display(num: number): number;
}

function position(screen: PupScreen | undefined): number | undefined {
  return screen?.parent !== undefined && screen.parent < PUP_UNSUPPORTED_SOURCE ? screen.parent : undefined;
}

function drawsImages(screen: PupScreen): boolean {
  return !/^(off|musiconly)$/i.test(screen.mode);
}

/** Screens linked as PUPManager::AddScreen links them. */
export function pupLayout(lines: PupScreen[]): PupLayout {
  const screens = new Map<number, PupScreen>();
  const parents = new Map<number, number>();
  const add = (screen: PupScreen) => {
    screens.set(screen.num, screen);
    const source = position(screen);
    if (source === undefined || source === screen.num) return;
    if (!screens.has(source)) add({ num: source, description: '', mode: source === 3 ? 'Off' : source === 4 ? 'MusicOnly' : 'ForceBack' });
    // PUPScreen::AddChild refuses a screen already above its new parent (Pulp Fiction: 5 on 2, 2 on 5).
    // A refused or absent position leaves the parent of the line it replaces.
    for (let above: number | undefined = source; above !== undefined; above = parents.get(above)) if (above === screen.num) return;
    parents.set(screen.num, source);
  };
  lines.forEach(add);
  const display = (num: number): number => {
    const screen = screens.get(num);
    const source = position(screen);
    const parent = parents.get(num);
    // Flag 6 (PinUP Player 2.0): the screen is drawn inside its parent, wherever it is.
    const hosted = screen?.flag === 6 && parent !== undefined;
    if (!hosted && source !== undefined && source >= 0 && source <= LAST_DISPLAY) return source;
    return parent === undefined ? num : display(parent);
  };
  return { screens, display };
}

/** Displays whose screens a window draws: empty when the pack draws nothing there. */
export function pupDrawnDisplays(layout: PupLayout, window: PupWindow): number[] {
  const all = [...layout.screens.values()];
  const hasContent = (display: number) => all.some((s) => drawsImages(s) && layout.display(s.num) === display);
  const [main, fallback] = WINDOW_DISPLAYS[window];
  const drawn = hasContent(main) ? main : fallback !== undefined && hasContent(fallback) ? fallback : undefined;
  if (drawn === undefined) return [];
  const other = drawn === main ? fallback : main;
  const positionedOn = (num: number, source: number) => position(layout.screens.get(num)) === source;
  // Two displays sharing a window show together when the pack positions the screen of one on the other.
  return other !== undefined && (positionedOn(drawn, other) || positionedOn(other, drawn)) ? [drawn, other] : [drawn];
}

export interface PupPlacement {
  num: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Screens a window of `width` × `height` pixels shows, with their rectangles (PUPCustomPos::ScaledRect). */
export function pupPlacements(lines: PupScreen[], window: PupWindow, width: number, height: number): PupPlacement[] {
  const layout = pupLayout(lines);
  const displays = pupDrawnDisplays(layout, window);
  const scaled = (percent: number, size: number) => Math.trunc(Math.fround(Math.fround(percent / 100) * size));
  return [...layout.screens.values()]
    .filter((s) => drawsImages(s) && displays.includes(layout.display(s.num)))
    .map((s) => {
      const r = position(s) !== undefined ? s.rect : undefined;
      return r ? { num: s.num, x: scaled(r.x, width), y: scaled(r.y, height), w: scaled(r.w, width), h: scaled(r.h, height) } : { num: s.num, x: 0, y: 0, w: width, h: height };
    })
    .sort((a, b) => a.num - b.num);
}
