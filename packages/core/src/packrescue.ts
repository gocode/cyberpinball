// What a creator's "all-in-one" archive left around a PuP-Pack when it was copied whole into
// pupvideos\<pack> (Dark Princess, "Pack 2D": Tables\DarkPrincess.vpx, Tables\DarkPrincess.directb2s,
// Tables\music, Tables\DarkPrincess.UltraDMD, Options\2-ecrans\screens.pup, and the real pack in
// Tables\pupvideos\darkprincess_e312). Before the doctor moves the pack up and sends the rest to the
// recycle bin, each part goes where the table reads it, without overwriting anything there.

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { FileOp } from './fileops';
import { isDisplayVariant, isJunkName } from './puppack';
import { isPupFolderName } from './pupdisabled';

export interface PackRescue {
  /** Copies to make before the enclosing folder goes to the recycle bin (never replacing a file). */
  ops: FileOp[];
  /** What is taken back, relative to the table's folder (or to the pack for a variant), for display. */
  rescued: string[];
}

/**
 * Parts of a table's archive found in `dir` around the pack `root` (inside it), to take back:
 * - the .directb2s named like a .vpx of the table (the one next to a .vpx first), next to it;
 * - the music\ folder, as the table's music\ (merged, nothing replaced);
 * - the *.UltraDMD and *.FlexDMD folders, next to the table;
 * - display variants (a lone screens.pup, "Options\2-ecrans") into `packHome`\Options\<name>, where
 *   the pack's options are looked for; `packHome` is where the pack's root will be once moved up.
 */
export function rescueAroundPack(dir: string, root: string, folder: string, packHome: string): PackRescue {
  const ops: FileOp[] = [];
  const rescued: string[] = [];
  const tables = list(folder)
    .filter((d) => d.isFile() && d.name.toLowerCase().endsWith('.vpx'))
    .map((d) => d.name.slice(0, -4).toLowerCase());
  const backglasses: { file: string; byTable: boolean }[] = [];
  const keep = (from: string, to: string, label: string) => {
    if (fs.existsSync(to) && !fs.statSync(to).isDirectory()) return;
    ops.push({ op: 'copy', from, to, keep: true });
    rescued.push(label);
  };
  const visit = (current: string, depth: number) => {
    const entries = list(current).filter((d) => !isJunkName(d.name));
    const hasVpx = entries.some((d) => d.isFile() && d.name.toLowerCase().endsWith('.vpx'));
    for (const d of entries) {
      const p = path.join(current, d.name);
      const lower = d.name.toLowerCase();
      if (d.isFile()) {
        if (lower.endsWith('.directb2s') && tables.includes(lower.slice(0, -'.directb2s'.length))) backglasses.push({ file: p, byTable: hasVpx });
        continue;
      }
      // The pack itself stays as it is; a folder that holds it (Tables, Tables\pupvideos) is searched.
      if (!d.isDirectory() || path.relative(root, p) === '' || inside(p, root)) continue;
      if (inside(root, p)) {
        visit(p, depth);
        continue;
      }
      if (isPupFolderName(d.name)) continue;
      if (lower === 'music') keep(p, path.join(folder, 'music'), 'music');
      else if (lower.endsWith('.ultradmd') || lower.endsWith('.flexdmd')) keep(p, path.join(folder, d.name), d.name);
      else if (isDisplayVariant(p)) {
        if (!fs.existsSync(path.join(root, 'Options', d.name))) keep(p, path.join(packHome, 'Options', d.name), path.join('Options', d.name));
      } else if (depth > 0) visit(p, depth - 1);
    }
  };
  visit(dir, 3);
  // One backglass per table name: the main one (next to the .vpx in the archive) rather than a decorative one.
  for (const base of tables) {
    const found = backglasses.filter((b) => path.basename(b.file).toLowerCase() === `${base}.directb2s`).sort((a, b) => Number(b.byTable) - Number(a.byTable))[0];
    if (found) keep(found.file, path.join(folder, path.basename(found.file)), path.basename(found.file));
  }
  return { ops, rescued };
}

function inside(child: string, parent: string): boolean {
  const rel = path.relative(parent, child);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function list(dir: string): fs.Dirent[] {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}
