/**
 * Same title, another game ("Time Machine (Data East 1988)" and "Time Machine (Zaccaria 1983)"),
 * and several versions of one game, each in its own folder.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { ScriptFacts } from './doctor';
import { safeName, type FileOp } from './fileops';
import { expectedPackNames } from './puppack';
import { PUP_FOLDER } from './pupdisabled';
import { ROM_ORIGIN_SUFFIX } from './romadjust';
import { nameKey } from './tablefiles';
import { ownIdentity, parseTableName, readInfo, type TableInfoFile } from './tables';

export interface GameIdentity {
  manufacturer?: string;
  year?: number;
}

/** Names under which one same company, or companies that became one, sign their tables. */
const MAKER_FAMILIES: readonly (readonly string[])[] = [
  ['williams', 'wms', 'bally', 'midway', 'ballymidway'],
  ['gottlieb', 'premier', 'mylstar', 'dgottlieb', 'dgottliebco'],
  ['dataeast', 'sega', 'stern'],
  ['chicagocoin', 'stern'],
];

const makerName = (maker: string): string => nameKey(maker).replace(/(pinball|electronics|manufacturing|mfg|inc|co)$/, '');

const writtenAlike = (a: string, b: string): boolean => a === b || (a.length >= 4 && b.includes(a)) || (b.length >= 4 && a.includes(b));

/**
 * Two names that say they are two different games. Only what both say counts: a name without
 * manufacturer or year contradicts nothing. Another manufacturer is another game, except the same
 * family around the same year (a Midway table also signed Bally). Years far apart are another game
 * even from one manufacturer ("Royal Flush" 1957 and 1976); one or two years apart is an author's slip.
 */
export function distinctGames(a: GameIdentity, b: GameIdentity): boolean {
  const years = a.year && b.year ? Math.abs(a.year - b.year) : undefined;
  if (years !== undefined && years > 2) return true;
  if (!a.manufacturer || !b.manufacturer) return false;
  const [x, y] = [makerName(a.manufacturer), makerName(b.manufacturer)];
  if (!x || !y || writtenAlike(x, y)) return false;
  if (years === 0 && (x === 'original' || y === 'original')) return true;
  const family = MAKER_FAMILIES.some((f) => f.includes(x) && f.includes(y));
  return !(family && years !== undefined && years <= 1);
}

/** Written where a manufacturer goes, but signing a release: "(VPW 2021)" says nothing of the game. */
const RELEASE_TAG = /^(vpw|vpx|vr|mod|vpin ?workshop)\b/i;

/** What a file or folder name says of its game: "(Zaccaria 1983)". */
export function identityOfName(name: string): GameIdentity {
  const { manufacturer, year } = parseTableName(name.replace(/\.(vpx|directb2s|zip|7z|rar)$/i, ''));
  return manufacturer && RELEASE_TAG.test(manufacturer) ? {} : { manufacturer, year };
}

/** First of these names that says a manufacturer or a year (the file, then its folder). */
export function identityOfNames(...names: (string | undefined)[]): GameIdentity {
  for (const name of names) {
    if (!name) continue;
    const id = identityOfName(name);
    if (id.manufacturer || id.year) return id;
  }
  return {};
}

/**
 * What tells a version apart from the others of its game: what its file name says after
 * "(Manufacturer Year)", otherwise what it says besides the title.
 */
export function versionTag(vpxBase: string, title: string): string {
  const parsed = parseTableName(vpxBase);
  if (parsed.manufacturer) return safeName(parsed.rest ?? '');
  const words = vpxBase.replace(/^\d{6,}_/, '').split(/[\s_]+/);
  const key = nameKey(title);
  let seen = '';
  let i = 0;
  while (i < words.length && key.startsWith(seen + nameKey(words[i]!))) seen += nameKey(words[i++]!);
  return safeName(seen === key ? words.slice(i).join(' ') : vpxBase);
}

/** Folder of one more version, next to `folderName`: "Terminator 2 (Williams 1991) VPW 1.2". Never a taken one. */
export function versionFolderName(folderName: string, vpxBase: string, title: string, taken: (name: string) => boolean): string {
  const head = parseTableName(folderName);
  // The folder it comes next to may itself be one version more: its own tag is not repeated.
  const base = head.manufacturer && head.rest ? folderName.slice(0, folderName.lastIndexOf(head.rest)).trim() : folderName;
  const tag = versionTag(vpxBase, title);
  const first = tag ? `${base} ${tag}` : `${base} 2`;
  let name = first;
  for (let n = 2; taken(name); n++) name = `${first} (${n})`;
  return name;
}

/** The .vpx files of a folder. */
export function folderVersions(folder: string): string[] {
  try {
    return fs.readdirSync(folder).filter((f) => /\.vpx$/i.test(f));
  } catch {
    return [];
  }
}

/** The files and folders of `folder` named like this .vpx, and not like a longer one ("Foo.v2" beside "Foo"). */
export function namedLike(folder: string, vpxFile: string): string[] {
  const stem = (f: string) => f.replace(/\.vpx$/i, '').toLowerCase();
  const base = stem(path.basename(vpxFile));
  const longer = folderVersions(folder).map(stem).filter((o) => o.startsWith(`${base}.`));
  return fs.readdirSync(folder).filter((f) => {
    const lower = f.toLowerCase();
    return lower.startsWith(`${base}.`) && !longer.some((o) => lower.startsWith(`${o}.`));
  });
}

/** A part of the folder a version leaves that it still needs: copied into its own folder, never moved. */
export interface InheritedPart {
  kind: 'rom' | 'pinmame' | 'nvram' | 'serum' | 'altsound' | 'pup' | 'dmdFolder' | 'music' | 'backglass' | 'media';
  from: string;
  /** Destination relative to the new folder. */
  target: string;
  isDir: boolean;
}

/**
 * What the table of a .vpx takes along from the folder it shared: what its script asks for (ROM and
 * what goes with it, PuP-Pack, DMD folder). A version of the same game also takes the shared
 * backglass, music and media; another game takes none of them, they show the wrong one.
 */
export function inheritedParts(from: string, facts: ScriptFacts | undefined, to: { folder: string; vpxBase: string; sameGame: boolean }): InheritedPart[] {
  const out: InheritedPart[] = [];
  const entries = (dir: string): fs.Dirent[] => {
    try {
      return fs.readdirSync(path.join(from, dir), { withFileTypes: true });
    } catch {
      return [];
    }
  };
  const add = (kind: InheritedPart['kind'], rel: string, names: readonly string[], target = (name: string) => path.join(rel, name)) => {
    const wanted = names.map((n) => n.toLowerCase());
    for (const e of entries(rel)) {
      if (wanted.includes(e.name.toLowerCase())) out.push({ kind, from: path.join(from, rel, e.name), target: target(e.name), isDir: e.isDirectory() });
    }
  };
  const roms = facts?.roms ?? [];
  add('rom', path.join('pinmame', 'roms'), roms.map((r) => `${r}.zip`));
  // With the memory, the copy kept before Cyber Pinball changed its settings (romadjust.ts).
  add('nvram', path.join('pinmame', 'nvram'), roms.flatMap((r) => [`${r}.nv`, `${r}.nv${ROM_ORIGIN_SUFFIX}`]));
  add('pinmame', path.join('pinmame', 'cfg'), roms.map((r) => `${r}.cfg`));
  if (roms.length) add('pinmame', 'pinmame', ['alias.txt']);
  add('serum', path.join('pinmame', 'altcolor'), roms);
  add('altsound', path.join('pinmame', 'altsound'), roms);
  add('altsound', 'altsound', roms);
  add('pup', PUP_FOLDER, expectedPackNames(facts));
  if (facts?.dmdFolder) add('dmdFolder', '', [facts.dmdFolder], (name) => name);
  if (!to.sameGame) return out;
  add('music', '', ['music'], (name) => name);
  const folderName = path.basename(from);
  add('backglass', '', [`${folderName}.directb2s`], () => `${to.vpxBase}.directb2s`);
  // Media named after the folder serve every version in it: the one that leaves keeps them.
  const newName = path.basename(to.folder);
  for (const e of entries('medias')) {
    const m = /^(\([^()]+\)\s*)(.*?)([ _-]?\d{1,3})?(\.[^.]+)$/.exec(e.name);
    if (!e.isFile() || !m) continue;
    const whole = e.name.slice(m[1]!.length, e.name.length - m[4]!.length);
    const page = whole.toLowerCase() === folderName.toLowerCase() ? '' : m[2]!.toLowerCase() === folderName.toLowerCase() ? (m[3] ?? '') : undefined;
    if (page !== undefined) out.push({ kind: 'media', from: path.join(from, 'medias', e.name), target: path.join('medias', `${m[1]}${newName}${page}${m[4]}`), isDir: false });
  }
  return out;
}

/** Two title keys of one game: the same start (5 letters, half of the shorter one) or one inside the other. */
function titlesAlike(a: string, b: string): boolean {
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return writtenAlike(a, b) || (n >= 5 && n * 2 >= Math.min(a.length, b.length));
}

const titleOf = (name: string): string => nameKey(parseTableName(name.replace(/\.vpx$/i, '')).title);

/**
 * .vpx of a folder that are other games by their title alone, when no manufacturer or year tells them apart: a
 * collection put in one table folder (a Tables folder imported whole: 75 games under "24 (Stern 2009)", player
 * report of 14/12/2026). Versions named apart from their game ("TZ 2.0" and "TZ VR" in "Twilight Zone") stay
 * versions: only when at least three different titles, unlike the folder's, sit in it. Names of the files, in lower case.
 */
export function strangersByTitle(folderName: string, versions: readonly string[]): Set<string> {
  const own = titleOf(folderName);
  const odd = versions.filter((v) => !titlesAlike(titleOf(v), own));
  const titles: string[] = [];
  for (const v of odd) if (!titles.some((t) => titlesAlike(t, titleOf(v)))) titles.push(titleOf(v));
  return new Set(titles.length >= STRANGE_TITLES ? odd.map((v) => v.toLowerCase()) : []);
}

/** Different titles that make a folder a collection rather than one game's versions. */
const STRANGE_TITLES = 3;

export interface OwnFolderPlan {
  folder: string;
  /** The .vpx is another game than the folder says. */
  otherGame: boolean;
  ops: FileOp[];
}

/**
 * Does this .vpx, in this folder, need a folder of its own? Another game than the folder's, or one
 * more version of its game (every .vpx but the one the folder is named after, otherwise the first).
 */
export function planOwnFolder(vpx: string, tablesDir: string, facts?: ScriptFacts, reserved?: Set<string>): OwnFolderPlan | undefined {
  const folder = path.dirname(vpx);
  if (path.resolve(folder).toLowerCase() === path.resolve(tablesDir).toLowerCase()) return undefined;
  const versions = folderVersions(folder).sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
  if (versions.length < 2) return undefined;
  const file = path.basename(vpx);
  const base = file.replace(/\.vpx$/i, '');
  const folderName = path.basename(folder);
  const folderIdentity = identityOfName(folderName);
  // A folder that says no manufacturer takes the identity of its first .vpx that says one.
  const reference = folderIdentity.manufacturer || folderIdentity.year ? folderIdentity : identityOfNames(...versions.map((v) => v.replace(/\.vpx$/i, '')));
  const identity = identityOfName(base);
  const strangers = strangersByTitle(folderName, versions);
  const otherGame = distinctGames(identity, reference) || strangers.has(file.toLowerCase());
  const main =
    versions.find((v) => v.slice(0, -4).toLowerCase() === folderName.toLowerCase()) ??
    versions.find((v) => !distinctGames(identityOfName(v), reference) && !strangers.has(v.toLowerCase()));
  if (!otherGame && file.toLowerCase() === main?.toLowerCase()) return undefined;
  const parsed = parseTableName(base);
  const taken = (name: string) => fs.existsSync(path.join(tablesDir, name)) || (reserved?.has(name.toLowerCase()) ?? false);
  let name: string;
  if (otherGame) {
    const said = [parsed.manufacturer, parsed.year].filter(Boolean).join(' ');
    const own = safeName(said ? `${parsed.title} (${said})` : parsed.title) || 'Table';
    name = taken(own) ? versionFolderName(own, base, parsed.title, taken) : own;
  } else name = versionFolderName(folderName, base, parseTableName(folderName).title, taken);
  reserved?.add(name.toLowerCase());
  const target = path.join(tablesDir, name);
  const moved = namedLike(folder, file);
  const ops: FileOp[] = moved.map((f) => ({ op: 'move', from: path.join(folder, f), to: path.join(target, f) }));
  // Its media named after its .vpx follow it.
  const medias = path.join(folder, 'medias');
  const own = fs.existsSync(medias) ? fs.readdirSync(medias).filter((f) => f.toLowerCase().includes(`) ${base.toLowerCase()}.`)) : [];
  for (const f of own) ops.push({ op: 'move', from: path.join(medias, f), to: path.join(target, 'medias', f) });
  const hasB2s = moved.some((f) => f.toLowerCase() === `${base.toLowerCase()}.directb2s`);
  for (const part of inheritedParts(folder, facts, { folder: target, vpxBase: base, sameGame: !otherGame })) {
    if (part.kind === 'backglass' && hasB2s) continue;
    // Heavy files are linked (isLinkable: never what a game writes); media never replace those that moved.
    ops.push({ op: 'copy', from: part.from, to: path.join(target, part.target), ...(part.kind === 'media' ? { keep: true } : { link: true }) });
  }
  // A version of the same game keeps what is known of it (VPS game, authors), not the statistics.
  const shared: TableInfoFile = readInfo(path.join(folder, `${folderName}.info`));
  // The title the player gave to this version alone goes with it, even for another game.
  const given = ownIdentity(shared, vpx);
  const known = { ...(otherGame ? {} : shared.Info), ...given };
  if (Object.keys(known).length && !moved.some((f) => f.toLowerCase() === `${base.toLowerCase()}.info`)) {
    ops.push({ op: 'write', path: path.join(target, `${name}.info`), content: `${JSON.stringify({ Info: known }, null, 2)}\n` });
  }
  return { folder: target, otherGame, ops };
}

/**
 * Every game of a folder that holds several, each to its own folder at once: one repair for a whole collection
 * (75 tables), not one per table. `scriptOf`: what each script asks for (ROM, PuP-Pack), which goes with it; a
 * game whose script is unknown keeps its place, to be repaired from its own sheet once read.
 */
export function planFolderSplit(folder: string, tablesDir: string, scriptOf: (vpx: string) => ScriptFacts | undefined): { ops: FileOp[]; games: number } {
  const reserved = new Set<string>();
  const ops: FileOp[] = [];
  const games: { title: string; folder: string; dests: Set<string> }[] = [];
  for (const v of folderVersions(folder).sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))) {
    const vpx = path.join(folder, v);
    const facts = scriptOf(vpx);
    if (!facts) continue;
    const own = planOwnFolder(vpx, tablesDir, facts, reserved);
    if (!own?.otherGame) continue;
    const title = titleOf(v);
    const game = games.find((g) => titlesAlike(g.title, title));
    if (!game) {
      games.push({ title, folder: own.folder, dests: new Set(own.ops.map((op) => destOf(op).toLowerCase())) });
      ops.push(...own.ops);
      continue;
    }
    // Another version of a game already given its folder goes in with it (one medallion, decision of 13/12/2026);
    // the folder's .info and the parts both ask for (ROM, PuP-Pack) come once.
    reserved.delete(path.basename(own.folder).toLowerCase());
    for (const op of own.ops) {
      if (op.op === 'write') continue;
      const moved = retarget(op, own.folder, game.folder);
      const dest = destOf(moved).toLowerCase();
      if (op.op === 'copy' && game.dests.has(dest)) continue;
      game.dests.add(dest);
      ops.push(moved);
    }
  }
  return { ops, games: games.length };
}

const destOf = (op: FileOp): string => ('to' in op ? op.to : 'path' in op ? op.path : '');

function retarget(op: FileOp, from: string, to: string): FileOp {
  const under = (p: string) => (p.toLowerCase().startsWith(`${from}${path.sep}`.toLowerCase()) ? to + p.slice(from.length) : p);
  if ('to' in op) return { ...op, to: under(op.to) };
  return op;
}
