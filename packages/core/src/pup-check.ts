// Check of a PuP-Pack: what in its screens.pup may place a video elsewhere than its author saw
// it with PinUP Player, and the media it calls that it does not have. For the maintainer (a
// library or a set of packs passed in one go): nothing here is a fault of the player's.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { PUP_UNSUPPORTED_SOURCE } from './pup-layout';
import { parseScreens, type PupScreen } from './puppack';
import { missingPackFiles } from './pupfiles';

export type PupScreensIssue =
  /** Positioned on a display whose own screen is positioned somewhere else. */
  | { kind: 'chain'; screen: number; source: number; sourceOn: number }
  /** Several lines for one screen: the last one wins. */
  | { kind: 'duplicate'; screen: number }
  /** A visible screen whose rectangle goes beyond its window: that part is not seen. */
  | { kind: 'overflow'; screen: number }
  /** Source 99 and above: the plugin ignores the whole CustomPos. */
  | { kind: 'unsupportedSource'; screen: number; source: number };

/** Percent of tolerance before a rectangle counts as going beyond its window. */
const ROUNDING = 0.5;

export function pupScreensIssues(lines: PupScreen[]): PupScreensIssue[] {
  const issues: PupScreensIssue[] = [];
  const last = new Map<number, PupScreen>();
  for (const screen of lines) {
    if (last.has(screen.num) && !issues.some((i) => i.kind === 'duplicate' && i.screen === screen.num)) issues.push({ kind: 'duplicate', screen: screen.num });
    last.set(screen.num, screen);
  }
  for (const screen of last.values()) {
    const source = screen.parent;
    if (source === undefined) continue;
    if (source >= PUP_UNSUPPORTED_SOURCE) {
      issues.push({ kind: 'unsupportedSource', screen: screen.num, source });
      continue;
    }
    const sourceOn = source === screen.num ? undefined : last.get(source)?.parent;
    if (sourceOn !== undefined && sourceOn !== source && sourceOn < PUP_UNSUPPORTED_SOURCE) issues.push({ kind: 'chain', screen: screen.num, source, sourceOn });
    const r = screen.rect;
    if (r && !/^(off|musiconly)$/i.test(screen.mode) && (r.x < -ROUNDING || r.y < -ROUNDING || r.x + r.w > 100 + ROUNDING || r.y + r.h > 100 + ROUNDING))
      issues.push({ kind: 'overflow', screen: screen.num });
  }
  return issues;
}

/** The pack whose root is `root`, with the option in place. */
export function checkPupPack(root: string): { screens: PupScreensIssue[]; missing: string[] } {
  let text = '';
  const entry = fs.readdirSync(root).find((name) => name.toLowerCase() === 'screens.pup');
  if (entry) text = fs.readFileSync(path.join(root, entry), 'latin1');
  return { screens: pupScreensIssues(parseScreens(text)), missing: missingPackFiles(root) };
}
