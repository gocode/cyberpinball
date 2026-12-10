// Content of an archive, element by element, and where each one goes: the screen "Contenu de
// l'archive" (app/src/archive-contenu.ts) shows it for every archive with several elements, the
// destination already filled in, and lets the user change it. Creators' "all-in-one" archives mix
// a table, a PuP-Pack, two backglasses, music, a DMD folder, images... (Dark Princess, "Pack 2D").
// The choice of a destination goes back to the plan through PlanOptions.assignments.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { imageDimensions, sniffImage } from './avatar';
import { isInside, pathKey, samePath } from './fileops';
import { t } from './i18n';
import type { RecognizedMedia } from './mediaimport';
import { mediaKind, mediaTypeInfo, type MediaType } from './medias';
import type { FileKind } from './tablefiles';
import type { ImportPlan, TablePlan } from './tableimport';

/** Where an element of an archive goes. */
export type ArchiveDest =
  | 'table'
  | 'pup'
  | 'backglass'
  | 'wheel'
  | 'dmd'
  | 'fulldmd'
  | 'topper'
  | 'playfield'
  | 'music'
  | 'altsound'
  | 'colors'
  | 'rom'
  | 'pov'
  | 'dmdFolder'
  /** Recognised media of another type (flyer, rules, loading video): stored with the medias. */
  | 'media'
  /** File of the table's folder (script, settings, doc): stored next to the table. */
  | 'other'
  | 'ignore';

/** An element found in the sources by the import, as recognised (or as assigned). */
export interface ArchiveElement {
  path: string;
  isDir: boolean;
  kind: FileKind;
  /** "DarkPrincess - Pack 2D.zip › Tables › music". */
  source: string;
  /** Index of its source. */
  pkg: number;
  /** Comes from an archive, or from a folder the user brought (not from an installation taken over). */
  unpacked: boolean;
  media?: MediaType;
  /** Destination chosen in the screen. */
  assigned?: ArchiveDest;
}

export interface ArchiveLine {
  path: string;
  isDir: boolean;
  pkg: number;
  /** Path inside the archive: "Tables › music". */
  name: string;
  /** What the plan does with it now. */
  dest: ArchiveDest;
  /** What it can become (dest included). */
  choices: ArchiveDest[];
  /** What the import recognised it as, before any choice ('other': nothing known). */
  recognised: ArchiveDest;
  /** Why this destination, when it is not obvious (set aside, identical, guessed from the shape). */
  reason?: string;
  /** Media type of a recognised media of another type ('media'). */
  media?: MediaType;
  /** Image or video to show: the file itself, or the first one in the folder. */
  preview?: { kind: 'image' | 'video'; file: string };
  /** Files in a folder (1 for a file). */
  files: number;
  bytes: number;
  /** A table identical to an installed one (same size and content sampled). */
  identical?: boolean;
  /** The destination was chosen by the user. */
  assigned: boolean;
  /** The destination chosen (by the user, or proposed by the screen). */
  assignedTo?: ArchiveDest;
  /** Recognised, but the plan has no place for it: noted in the log (archiveReport). */
  unplaced?: boolean;
}

const MEDIA_DEST: Partial<Record<ArchiveDest, MediaType>> = { wheel: 'Wheel', dmd: 'DMD', fulldmd: 'FullDMD', topper: 'Topper', playfield: 'Playfield' };
const DEST_OF_MEDIA: Partial<Record<MediaType, ArchiveDest>> = { Wheel: 'wheel', DMD: 'dmd', FullDMD: 'fulldmd', Topper: 'topper', Playfield: 'playfield', Backglass: 'backglass' };
const COLOR_FILE = /\.(crz|cromc|vni|pal|pac)$/i;
const VNI_FILE = /\.(vni|pal|pac)$/i;

/** Labels of the destinations, as the screen shows them. */
export function destLabel(dest: ArchiveDest, media?: MediaType): string {
  switch (dest) {
    case 'table':
      return t('Table');
    case 'pup':
      return t('PuP-Pack');
    case 'backglass':
      return t('Fronton (backglass)');
    case 'wheel':
      return t('Logo (wheel)');
    case 'dmd':
      return t('DMD');
    case 'fulldmd':
      return t('FullDMD');
    case 'topper':
      return t('Topper');
    case 'playfield':
      return t('Plateau');
    case 'music':
      return t('Musique');
    case 'altsound':
      return t('Sons alternatifs (altsound)');
    case 'colors':
      return t('Couleurs du DMD (Serum, PIN2DMD)');
    case 'rom':
      return t('ROM');
    case 'pov':
      return t('Point de vue (POV)');
    case 'dmdFolder':
      return t('Dossier UltraDMD ou FlexDMD');
    case 'media':
      return media ? t('Média : {type}', { type: mediaTypeInfo(media).label }) : t('Média');
    case 'other':
      return t('Dossier de la table');
    case 'ignore':
      return t('Ignorer');
  }
}

/**
 * The kind an element takes when the user gives it a destination (collect, in tableimport.ts).
 * undefined: the destination does not apply to it (a folder cannot be a wheel), it stays as recognised.
 */
export function kindOfDest(dest: ArchiveDest, file: string, isDir: boolean, kind: FileKind): { kind: FileKind; media?: RecognizedMedia; keepOut?: boolean } | undefined {
  const media = (type: MediaType) => (isDir || !mediaKind(file) ? undefined : { kind: 'media' as const, media: forcedMedia(type, file) });
  switch (dest) {
    case 'ignore':
      // A table set aside stays a table for its parts: they still go to its game.
      return kind === 'table' ? { kind, keepOut: true } : { kind: 'ignored' };
    case 'table':
      return isDir ? undefined : { kind: 'table' };
    case 'backglass':
      return /\.directb2s$/i.test(file) ? { kind: 'backglass' } : media('Backglass');
    case 'wheel':
    case 'dmd':
    case 'fulldmd':
    case 'topper':
    case 'playfield':
      return media(MEDIA_DEST[dest]!);
    case 'colors':
      if (!isDir) return { kind: VNI_FILE.test(file) ? 'vni' : 'serum' };
      return { kind: listSafe(file).some((f) => /\.(crz|cromc)$/i.test(f)) ? 'serum' : 'vni' };
    case 'dmdFolder':
      return isDir ? { kind: 'dmdFolder' } : undefined;
    case 'media':
      return undefined;
    case 'pup':
    case 'music':
    case 'altsound':
    case 'rom':
    case 'pov':
    case 'other':
      return { kind: dest };
  }
}

function forcedMedia(type: MediaType, file: string): RecognizedMedia {
  return { type, frontend: 'vpx', ext: path.extname(file).slice(1).toLowerCase(), order: 0, foreign: false };
}

/** Destination of an element as the import recognised it. */
export function destOfElement(e: Pick<ArchiveElement, 'kind' | 'media'>): ArchiveDest {
  switch (e.kind) {
    case 'table':
    case 'backglass':
    case 'pup':
    case 'music':
    case 'altsound':
    case 'rom':
    case 'pov':
    case 'dmdFolder':
      return e.kind;
    case 'serum':
    case 'vni':
      return 'colors';
    case 'media':
      return (e.media && DEST_OF_MEDIA[e.media]) ?? 'media';
    case 'ignored':
      return 'ignore';
    default:
      return 'other';
  }
}

/** Destinations offered for an element, by its nature; the current one always among them. */
export function destChoices(file: string, isDir: boolean, current: ArchiveDest): ArchiveDest[] {
  const name = path.basename(file);
  const kind = isDir ? undefined : mediaKind(name);
  let choices: ArchiveDest[];
  if (isDir) choices = ['pup', 'music', 'altsound', 'colors', 'rom', 'dmdFolder', 'other', 'ignore'];
  else if (/\.vpx$/i.test(name)) choices = ['table', 'ignore'];
  else if (/\.directb2s$/i.test(name)) choices = ['backglass', 'ignore'];
  else if (kind === 'image' || kind === 'video') choices = ['wheel', 'backglass', 'dmd', 'fulldmd', 'topper', 'playfield', 'other', 'ignore'];
  else if (kind === 'audio') choices = ['music', 'other', 'ignore'];
  else if (COLOR_FILE.test(name)) choices = ['colors', 'other', 'ignore'];
  else if (/\.(zip|7z|rar)$/i.test(name)) choices = ['rom', 'colors', 'other', 'ignore'];
  else if (/\.(pov|ini)$/i.test(name)) choices = ['pov', 'other', 'ignore'];
  else choices = ['other', 'ignore'];
  return choices.includes(current) ? choices : [current, ...choices];
}

/**
 * Sources whose content the "Contenu de l'archive" screen shows: an unpacked archive (or folder)
 * with several elements. A lone table, a lone image: nothing to sort, no screen.
 */
export function archivePackages(plan: ImportPlan): number[] {
  const count = new Map<number, number>();
  for (const e of plan.elements ?? []) if (e.unpacked) count.set(e.pkg, (count.get(e.pkg) ?? 0) + 1);
  return [...count].filter(([, n]) => n >= 2).map(([pkg]) => pkg);
}

/**
 * The plan with what the screen proposes on its own (proposedAssignments) applied, and its lines.
 * `replan` makes the plan again with the given assignments. Without an archive to show: the plan
 * as it is, no lines.
 */
export function withProposals(plan: ImportPlan, assignments: Map<string, ArchiveDest> | undefined, replan: (assignments: Map<string, ArchiveDest>) => ImportPlan): { plan: ImportPlan; lines?: ArchiveLine[]; assignments?: Map<string, ArchiveDest> } {
  const pkgs = archivePackages(plan);
  if (!pkgs.length) return { plan, ...(assignments ? { assignments } : {}) };
  let lines = archiveLines(plan, pkgs);
  // A place already chosen (by the player, or proposed on an earlier pass) is never proposed again.
  const proposed = [...proposedAssignments(lines)].filter(([key]) => !assignments?.has(key));
  if (!proposed.length) return { plan, lines, ...(assignments ? { assignments } : {}) };
  const merged = new Map([...proposed, ...(assignments ?? [])]);
  const again = replan(merged);
  lines = archiveLines(again, pkgs);
  return { plan: again, lines, assignments: merged };
}

/**
 * One line per element of the sources, with the destination the plan gives it: a step, a part
 * set aside (second backglass), or nothing (left where it is, with why).
 */
export function archiveLines(plan: ImportPlan, pkgs?: number[]): ArchiveLine[] {
  const elements = (plan.elements ?? []).filter((e) => !pkgs || pkgs.includes(e.pkg));
  const steps = plan.tables.flatMap((tp) => tp.steps.map((step) => ({ step, table: tp })));
  const skipped = plan.tables.flatMap((tp) => (tp.skipped ?? []).map((s) => ({ ...s, table: tp })));
  return elements.map((e): ArchiveLine => {
    const recognised = destOfElement(e);
    let dest = recognised;
    let reason: string | undefined;
    const set = skipped.find((s) => samePath(s.from, e.path));
    // The step of the element itself, otherwise one of its parts (a display variant stored file by file).
    const inside = steps.filter(({ step }) => isInside(step.from, e.path));
    const placed = steps.find(({ step }) => samePath(step.from, e.path)) ?? inside.find(({ step }) => step.kind === e.kind) ?? inside[0];
    const table = set?.table ?? placed?.table;
    let unplaced = false;
    if (set) {
      dest = 'ignore';
      reason = set.reason;
    } else if (e.kind === 'ignored') reason = e.assigned ? undefined : t('pas une partie de la table : laissé de côté');
    else if (!placed && e.kind !== 'info' && !(e.kind === 'rom' && plan.roms.length)) {
      // Nowhere: the plan says why (its leftovers, a warning about this element); otherwise a
      // choice of the player that does not apply, or an element with no known place.
      dest = 'ignore';
      const warning = plan.tables.flatMap((tp) => tp.warnings).find((w) => w.startsWith(`${e.source} : `));
      reason = plan.leftovers.find((l) => l.source === e.source)?.reason ?? warning?.slice(e.source.length + 3);
      if (!reason && e.assigned) reason = t('« {dest} » ne s’applique pas à cet élément : choisis une autre destination', { dest: destLabel(e.assigned) });
      if (!reason) {
        reason = t('sans place connue : laissé où il est');
        unplaced = true;
      }
    } else if (e.kind === 'pup' && placed && /[\\/]Options[\\/]/.test(placed.step.target) && !placed.step.pack) {
      reason = t('variante d’écrans, rangée dans Options du PuP-Pack');
    }
    const identical = e.kind === 'table' && !e.isDir ? sameAsInstalled(e.path, table) : undefined;
    if (identical && set) reason = t('identique à la table installée');
    // An element read inside another (the backglass a creator put in a display variant) counts on its own line only.
    const nested = e.isDir ? new Set(elements.filter((o) => o !== e && isInside(o.path, e.path) && !samePath(o.path, e.path)).map((o) => pathKey(o.path))) : undefined;
    const size = measure(e.path, e.isDir, nested);
    return {
      path: e.path,
      isDir: e.isDir,
      pkg: e.pkg,
      name: e.source.split(' › ').slice(1).join(' › ') || e.source,
      dest,
      choices: destChoices(e.path, e.isDir, dest),
      recognised,
      ...(reason ? { reason } : {}),
      ...(dest === 'media' && e.media ? { media: e.media } : {}),
      ...(previewOf(e.path, e.isDir) ?? {}),
      files: size.files,
      bytes: size.bytes,
      ...(identical ? { identical } : {}),
      assigned: Boolean(e.assigned),
      ...(e.assigned ? { assignedTo: e.assigned } : {}),
      ...(unplaced ? { unplaced } : {}),
    };
  });
}

/**
 * Lines for the log (and so the reports): the elements left without a known place, and the
 * player's choices that differ from what the screen proposed (`proposed`: path key → the
 * destination shown before the player's first choice), applied or not. Each new layout of a
 * creator comes back this way, to enrich the corpus.
 */
export function archiveReport(label: string, lines: ArchiveLine[], proposed: ReadonlyMap<string, ArchiveDest> = new Map()): string[] {
  const out: string[] = [];
  for (const l of lines) {
    if (l.unplaced) out.push(`Contenu de l'archive « ${label} » : « ${l.name} » sans place connue (${l.isDir ? `dossier, ${l.files} fichier(s)` : 'fichier'}).`); // i18n-ignore : journal
    const before = proposed.get(pathKey(l.path));
    if (!before || !l.assignedTo || l.assignedTo === before) continue;
    const outcome = l.dest === l.assignedTo ? 'appliqué' : `non appliqué : ${l.reason ?? 'sans raison'}`; // i18n-ignore : journal
    out.push(`Contenu de l'archive « ${label} » : « ${l.name} » proposé ${before}, le joueur choisit ${l.assignedTo} (${outcome}).`); // i18n-ignore : journal
  }
  return out;
}

/**
 * What the screen proposes on its own, on top of what the plan recognises: a table identical to
 * the installed one is set aside; a loose image goes where its name, otherwise its shape, says.
 * Only the lines the user has not changed.
 */
export function proposedAssignments(lines: ArchiveLine[]): Map<string, ArchiveDest> {
  const proposed = new Map<string, ArchiveDest>();
  for (const line of lines) {
    if (line.assigned) continue;
    if (line.identical && line.dest !== 'ignore') proposed.set(pathKey(line.path), 'ignore');
    else if (!line.isDir && line.recognised === 'other' && mediaKind(line.path) === 'image') {
      const guess = guessImage(line.path);
      if (guess) proposed.set(pathKey(line.path), guess.dest);
    }
  }
  return proposed;
}

/**
 * Destination of a loose image: from its name ("wheel", "dmd", "topper", "backglass"...), then from
 * its shape: square or transparent, a wheel; about 4:1, a DMD; 4:3 or 16:9, a backglass.
 */
export function guessImage(file: string): { dest: ArchiveDest; by: 'name' | 'shape' } | undefined {
  const name = path.basename(file, path.extname(file)).toLowerCase();
  const byName: [RegExp, ArchiveDest][] = [
    [/wheel|logo/, 'wheel'],
    [/full ?dmd/, 'fulldmd'],
    [/(^|[^a-z])dmd([^a-z]|$)/, 'dmd'],
    [/topper/, 'topper'],
    [/back ?glass|(^|[^a-z])(bg|b2s)([^a-z]|$)|fronton/, 'backglass'],
    [/play ?field|plateau|(^|[^a-z])pf([^a-z]|$)/, 'playfield'],
  ];
  const named = byName.find(([re]) => re.test(name));
  if (named) return { dest: named[1], by: 'name' };
  const head = readHead(file, 64 * 1024);
  const ext = head && sniffImage(head);
  const size = head && ext ? imageDimensions(head, ext) : undefined;
  if (!size?.width || !size.height) return undefined;
  const ratio = size.width / size.height;
  // PNG with an alpha channel (colour type 4 or 6): a cut-out logo, unless it has the shape of a
  // backglass (many backglasses are exported with an alpha channel they do not use).
  const transparent = ext === 'png' && (head![25] === 6 || head![25] === 4);
  const backglassShape = (ratio >= 1.2 && ratio <= 1.45) || (ratio >= 1.65 && ratio <= 1.9);
  if (Math.abs(ratio - 1) < 0.15 || (transparent && ratio > 0.6 && ratio < 1.7 && !backglassShape)) return { dest: 'wheel', by: 'shape' };
  if (ratio >= 3.2 && ratio <= 4.8) return { dest: 'dmd', by: 'shape' };
  if (backglassShape) return { dest: 'backglass', by: 'shape' };
  return undefined;
}

/** The .vpx is identical to a version installed in the table's folder: same size, same content at the start, middle and end. */
function sameAsInstalled(vpx: string, table: TablePlan | undefined): boolean {
  if (!table) return false;
  const folders = [table.folder, table.version?.installedFolder].filter((f): f is string => Boolean(f));
  const installed = [...new Set([...folders.flatMap((f) => listSafe(f).filter((n) => /\.vpx$/i.test(n)).map((n) => path.join(f, n))), ...(table.version?.installed ?? [])])];
  const size = fs.statSync(vpx, { throwIfNoEntry: false })?.size;
  if (size === undefined) return false;
  return installed.some((other) => !samePath(other, vpx) && fs.statSync(other, { throwIfNoEntry: false })?.size === size && sampledEqual(vpx, other, size));
}

function sampledEqual(a: string, b: string, size: number): boolean {
  const chunk = 64 * 1024;
  const offsets = [...new Set([0, Math.max(0, Math.floor(size / 2) - chunk / 2), Math.max(0, size - chunk)])];
  let fa: number | undefined;
  let fb: number | undefined;
  try {
    fa = fs.openSync(a, 'r');
    fb = fs.openSync(b, 'r');
    const ba = Buffer.alloc(chunk);
    const bb = Buffer.alloc(chunk);
    for (const at of offsets) {
      const na = fs.readSync(fa, ba, 0, chunk, at);
      const nb = fs.readSync(fb, bb, 0, chunk, at);
      if (na !== nb || !ba.subarray(0, na).equals(bb.subarray(0, nb))) return false;
    }
    return true;
  } catch {
    return false;
  } finally {
    if (fa !== undefined) fs.closeSync(fa);
    if (fb !== undefined) fs.closeSync(fb);
  }
}

/** The file itself, or the first image (otherwise video) in the folder, a few levels down. */
function previewOf(file: string, isDir: boolean): { preview: ArchiveLine['preview'] } | undefined {
  if (!isDir) {
    const kind = mediaKind(file);
    return kind === 'image' || kind === 'video' ? { preview: { kind, file } } : undefined;
  }
  let video: string | undefined;
  let seen = 0;
  const visit = (dir: string, depth: number): string | undefined => {
    const entries = listEntries(dir);
    for (const d of entries) {
      if (++seen > 400) return undefined;
      if (!d.isFile()) continue;
      const kind = mediaKind(d.name);
      if (kind === 'image') return path.join(dir, d.name);
      if (kind === 'video') video ??= path.join(dir, d.name);
    }
    if (depth === 0) return undefined;
    for (const d of entries) {
      if (!d.isDirectory()) continue;
      const found = visit(path.join(dir, d.name), depth - 1);
      if (found) return found;
    }
    return undefined;
  };
  const image = visit(file, 3);
  if (image) return { preview: { kind: 'image', file: image } };
  return video ? { preview: { kind: 'video', file: video } } : undefined;
}

/** Files and bytes of an element (counted up to 20 000 files), without the elements nested in it (`skip`: path keys). */
function measure(file: string, isDir: boolean, skip?: ReadonlySet<string>): { files: number; bytes: number } {
  if (!isDir) return { files: 1, bytes: fs.statSync(file, { throwIfNoEntry: false })?.size ?? 0 };
  let files = 0;
  let bytes = 0;
  const stack = [file];
  while (stack.length && files < 20000) {
    const dir = stack.pop()!;
    for (const d of listEntries(dir)) {
      const p = path.join(dir, d.name);
      if (skip?.size && skip.has(pathKey(p))) continue;
      if (d.isDirectory()) stack.push(p);
      else if (d.isFile()) {
        files++;
        bytes += fs.statSync(p, { throwIfNoEntry: false })?.size ?? 0;
      }
    }
  }
  return { files, bytes };
}

function readHead(file: string, length: number): Buffer | undefined {
  let fd: number | undefined;
  try {
    fd = fs.openSync(file, 'r');
    const buffer = Buffer.alloc(length);
    const n = fs.readSync(fd, buffer, 0, length, 0);
    return buffer.subarray(0, n);
  } catch {
    return undefined;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

function listEntries(dir: string): fs.Dirent[] {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}

function listSafe(dir: string): string[] {
  return listEntries(dir).map((d) => d.name);
}
