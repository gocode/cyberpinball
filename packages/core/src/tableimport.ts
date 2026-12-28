// Adding tables: from files, folders or archives already
// unpacked, a plan is drawn up (what goes where, what is renamed or replaced),
// which the user approves before anything moves. Archives are unpacked
// by the application (Windows tar); everything here is independent of Windows.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { bestMatch, pupMemory, setPupMemory, tableFolderName, type ScriptFacts } from './doctor';
import { applyOps, isInside, moveToTrash, pathKey, pruneEmptyDirs, samePath, canLink, type FileOp, type OpContext } from './fileops';
import { t } from './i18n';
import { kindOfDest, type ArchiveDest, type ArchiveElement } from './archivecontent';
import {
  arrangeMedias,
  mediaFolder,
  mediaGameNames,
  mediaSubFolder,
  recognizeMedia,
  type IncomingMedia,
  type MediaFolder,
  type MediaFrontend,
  type RecognizedMedia,
} from './mediaimport';
import { mediaTypeInfo, type MediaType } from './medias';
import {
  analysePack,
  cabinetFullDmd,
  chooseVariant,
  pupDmdRoot,
  pupWindows,
  expectedPackNames,
  findPackRoot,
  holdsTable,
  isDisplayVariant,
  isJunkName,
  packWeight,
  variantForeignFolders,
  isPackRoot,
  traitsOf,
  type BatReport,
  describeSwitches,
  packDrawsDmd,
  pupSwitchesToEnable,
  playlistRenames,
  type PupCabinet,
  type PupVariant,
  type VariantChoice,
} from './puppack';
import { dirHasFiles, packFolderNames } from './pupnom';
import { listRoms, romFile, romHash, romKey, sameRomFile, tableRomsDir } from './romlibrary';
import { colorImportTarget } from './dmdcolors';
import { buildZip, isChipName, isRomZip, listRelative, readZipEntries, recognizeRomName, romContent, zipContentHash, type RomHints, type RomZipMember } from './romzip';
import { classifyDir, classifyFile, nameKey, type FileKind } from './tablefiles';
import { parseTableName, readInfo, type TableInfoFile } from './tables';
import { mergeFavorite } from './collections';
import { HISTORIC_ROM_ALIASES } from './vpmalias';
import { chosenAlias, IMPORTED_ALIAS_COMMENT, isHistoricAlias, readTableAliases, tableAliasFile, withAlias, type AliasLine } from './romalias';
import { sameGame, type CompanionReport } from './installation';
import { romAncestors } from './romfamily';
import { ipdbIdOf, matchVps, type VpsCandidate, type VpsDb } from './vps';
import { buildScriptPatch, readScriptPatch } from './scriptpatch';
import { compatFixesApplicable, compatFixesFound } from './scriptcompat';
import { scriptCode } from './vbscript';
import { readVpxScript } from './vpxinfo';
import { disabledPacks, PUP_DISABLED_FOLDER, PUP_FOLDER } from './pupdisabled';
import { installedPacks, patchedPack, type InstalledPack } from './puppatch';
import { distinctGames, folderVersions, identityOfName, identityOfNames, inheritedParts, namedLike, versionFolderName, type GameIdentity } from './tableversions';

export interface ImportSource {
  /** File or folder on the disk (an archive already unpacked is a folder). */
  path: string;
  /** Name shown to the user: the one of the original archive for an unpacked folder. */
  label?: string;
  /** move: the import folder is emptied; copy: the user's files are not touched. */
  mode: 'move' | 'copy';
  /**
   * With copy mode: the big files that do not change (.vpx, backglass, videos, images, sounds, ROM)
   * become hard links on the same volume, taking no extra space (hardlink.ts); the rest
   * is copied. An installation taken over (installation.ts): nothing changes there.
   */
  link?: boolean;
  /** Folder unpacked from an archive: it is a package, even if it contains only one file. */
  unpacked?: boolean;
  /**
   * .vpx this source is part of: found in the installation the table comes from
   * (its PuP-Pack in PUPVideos, its ROM in VPinMAME..., installation.ts). It goes to it.
   */
  owner?: string;
  /** Paths to leave aside in this folder: the other versions of a table, not ticked (installation.ts). */
  exclude?: string[];
}

/** Table already installed, to put an addition into (ROM, PuP videos...). */
export interface KnownTable {
  folder: string;
  title: string;
  manufacturer?: string;
  year?: number;
  roms: string[];
  /** DMD folder loaded by its script (ProjectFolder of FlexDMD or UltraDMD). */
  dmdFolder?: string;
  /** PuP-Pack names expected by its scripts (B2SInit, ROM...). */
  pupNames?: string[];
  /** VPS game of its .info: the folder is found even if VPS gives it another name. */
  vpsId?: string;
  /** Its .vpx whose script turns the PuP-Pack off ("usePUP = False"): turned on if the pack arrives. */
  pupOff?: string[];
}

export interface PlanOptions {
  /** Answer to "update or keep both", per table (key VersionQuestion.key). */
  versionChoices?: Map<string, VersionChoice>;
  tablesDir: string;
  /** Script of each .vpx to import (key: path in lower case), read by the application. */
  scripts?: Map<string, ScriptFacts>;
  existing?: KnownTable[];
  /** VPS database: folder name and information from the recognised game. */
  vps?: VpsDb;
  /**
   * User's choice, per table (key TableVps.key): identifier of the VPS game,
   * or null to keep the name deduced from the files.
   */
  vpsChoices?: Map<string, string | null>;
  /** Screens of the cabinet: default choice of the PuP-Packs' option. */
  cabinet?: PupCabinet;
  /** Option chosen by the user, per pack (key PackPlan.key). */
  pupChoices?: Map<string, string>;
  /**
   * ROM library (<root folder>\pinmame\roms): an imported ROM is stored there,
   * then linked into each table that plays it. Absent: the ROM goes into the table.
   */
  romLibrary?: string;
  /** Version kept per ROM (key RomImport.key): hash of the chosen content. */
  romChoices?: Map<string, string>;
  /**
   * VPS game of these files, when known (fetched from the catalogue for this game):
   * what is attached to no table goes to the table of this game, new or already
   * installed (a PuP-Pack fetched after the table, whose archive does not name the game).
   */
  vpsGame?: string;
  /**
   * Folder of an installed table chosen by the user (addition from the game page, or
   * from Downloads to a table): everything the import contains goes to it, the table
   * included, except what goes elsewhere by nature (a ROM enters the library).
   */
  target?: string;
  /**
   * What the takeover from another installation found for each .vpx (installationCompanions):
   * the VPinMAME alias under which its ROM was found, written in pinmame\alias.txt; the search
   * for a ROM not found, kept in the .info so that the game page says where it was looked for.
   */
  companions?: CompanionReport[];
  /**
   * Destination chosen for an element of an archive (screen "Contenu de l'archive",
   * archivecontent.ts), per path (pathKey): it replaces what the files say about it.
   */
  assignments?: Map<string, ArchiveDest>;
}

/** A version of a ROM: the library's one or an imported ROM. */
export interface RomImportVersion {
  hash: string;
  size: number;
  mtimeMs: number;
  /** "bibliothèque" (library), or where the imported file comes from. */
  label: string;
  inLibrary: boolean;
  /** Imported file that carries this content (zip, or folder of chips). */
  from?: string;
  mode?: 'move' | 'copy';
  /** Linked copy (ImportSource.link). */
  link?: boolean;
  /** Chips to rebuild into a flat zip: they were in a subfolder, or unpacked. */
  build?: RomZipMember[];
  /** Folder where the chips were ("t2_l8"), if the ROM is rebuilt flat. */
  folder?: string;
  /** Original name, when the ROM was recognised under another name ("Terminator 2 ROM"). */
  renamedFrom?: string;
  /** Comes from an unpacked archive: the working folder is erased after the import. */
  unpacked?: boolean;
}

/** What the import does with a ROM, with the library: stored once, linked wherever it is used. */
export interface RomImport {
  key: string;
  /** File name ("t2_l8.zip"). */
  name: string;
  /** Path in the library. */
  to: string;
  /** Contents present, from the most recent to the oldest. */
  versions: RomImportVersion[];
  /** Version kept (index in versions): the most recent, unless the user chose otherwise. */
  keep: number;
  decided: boolean;
  /** Imported files that are of no use (duplicates, discarded version): recycle bin if they are moved. */
  unused: { from: string; source: string; mode: 'move' | 'copy' }[];
  /**
   * Imported ROMs recognised from their content: chips in a subfolder (folder,
   * rebuilt flat), or archive with another name (renamedFrom). hash: their version.
   */
  recognized: { source: string; folder?: string; renamedFrom?: string; hash: string }[];
  /**
   * Tables that will receive a link. state: new (absent from the table), copy (identical copy
   * replaced), different (other version replaced, recycle bin), linked (already linked, nothing to do).
   * copy true: the table is on another volume, it receives a copy.
   */
  links: { folder: string; title: string; to: string; state: 'new' | 'copy' | 'different' | 'linked'; copy: boolean }[];
  ops: FileOp[];
}

/** What the import does with a PuP-Pack. */
export interface PackPlan {
  /** Key of the pack in the plan (destination in lower case), to remember the choice. */
  key: string;
  /** Name of the pack's original folder. */
  origin: string;
  /** Name of the folder in pupvideos: the one the plugin will look for. */
  name: string;
  /** Where the name comes from: the table's script, or the folder for lack of anything better. */
  nameFrom: 'script' | 'folder';
  /** Names the plugin will try, from the scripts. */
  expected: string[];
  /** The pack was in one folder too many ("rom\rom", archive folder). */
  flattened: boolean;
  /** Pack already installed, replaced as a whole (the old one goes to the recycle bin). */
  replaces?: string;
  /**
   * The pack of this name is disabled in the table (pupdisabled.ts): the new one takes its place
   * in pupvideos (off), and the table is still played without it until "Réactiver" (Re-enable).
   */
  disabled?: boolean;
  variants: PupVariant[];
  /** Option .bat files read without success: never run. */
  failedBats: BatReport[];
  choice: VariantChoice;
  /** The user has chosen the option. */
  decided: boolean;
  /** Useless files removed: ._*, .DS_Store, empty MP4s (relative to the pack). */
  junk: string[];
  /** The pack has no .pup and no option: only the script can drive it. */
  noPupFiles: boolean;
  /** Files renamed so that the PUP plugin starts its playlists like PinUP Player (playlistRenames). */
  renames: { from: string; to: string }[];
}

/**
 * The installation stops on this pack until the user picks an option: several options, none chosen
 * yet. Even when the cabinet makes one obvious, it is only proposed (preselected): people click through
 * the install without reading, then a pack set up for other screens "does not work" (report of
 * 27/11/2026). The option of an earlier installation of the same pack ("remembered") is kept: it was
 * chosen once. A .bat read without success always asks.
 */
export function packNeedsChoice(pack: Pick<PackPlan, 'decided' | 'variants' | 'choice' | 'failedBats'>): boolean {
  if (pack.decided || pack.variants.length < 2) return false;
  return pack.choice.reason !== 'remembered' || pack.failedBats.length > 0;
}

/** What becomes of a .vpx added to a game already installed: its own folder, or the replacement of one of its .vpx. */
export type VersionChoice = { mode: 'separate' } | { mode: 'update'; file: string };

/** The import brings another .vpx of an installed game. Without a choice, the plan shows both kept. */
export interface VersionQuestion {
  /** Key of the table in the plan (first incoming .vpx). */
  key: string;
  /** Folder of the installed game. */
  installedFolder: string;
  /** Its .vpx files, any of which the new one can replace. */
  installed: string[];
  choice?: VersionChoice;
}

/** What the VPS database says about a new table. */
export interface TableVps {
  /** Key of the table in the plan (first .vpx), to remember the choice. */
  key: string;
  /** Proposals, the most likely first. */
  candidates: VpsCandidate[];
  /** The first game is certain: kept without asking. */
  confident: boolean;
  /** Game kept (certain or chosen); absent: name deduced from the files. */
  chosen?: VpsCandidate;
  /** The user has chosen (a game, or the files' name). */
  decided: boolean;
  /** Name deduced from the files, proposed when the game is absent from the database. */
  fromFiles: { title: string; manufacturer?: string; year?: number; folderName: string };
}

export interface ImportStep {
  kind: FileKind;
  from: string;
  /** Where the element comes from, for display: "Terminator2.zip › t2_l8.zip". */
  source: string;
  to: string;
  /** Destination relative to the table's folder, for display. */
  target: string;
  mode: 'move' | 'copy';
  /** Linked copy (ImportSource.link): the linkable files become hard links on the same volume. */
  link?: boolean;
  isDir: boolean;
  renamed: boolean;
  /** An existing file will be replaced (and moved to the recycle bin), or a folder completed. */
  replaces: boolean;
  /** PuP-Pack: name, option, cleanup. */
  pack?: PackPlan;
  /** ROM rebuilt flat in pinmame\roms (without library); trashSource: the original goes to the recycle bin. */
  zip?: { files: RomZipMember[]; mtimeMs: number; trashSource: boolean };
  /**
   * Recognised presentation media (Popper, PinballX, VPinFE, "(Type)"): stored
   * as "medias\(Type) <folder>.ext". trash: media of the same type already there,
   * moved to the recycle bin first (other extension, other pages).
   */
  media?: { type: MediaType; page: number; frontend: MediaFrontend; trash: string[] };
}

export interface TablePlan {
  title: string;
  manufacturer?: string;
  year?: number;
  folderName: string;
  folder: string;
  /** false: addition for a table already installed. */
  isNew: boolean;
  steps: ImportStep[];
  infoFile: string;
  info: TableInfoFile;
  /** .info files brought by the import, merged into infoFile. */
  infoSources: { from: string; mode: 'move' | 'copy' }[];
  roms: string[];
  warnings: string[];
  /** Absent without a VPS database, and for an addition without a table. */
  vps?: TableVps;
  version?: VersionQuestion;
  /** Update of a version: the old .vpx goes to the recycle bin, what was named like it takes the new name. */
  replaced?: { vpx: string; renames: { from: string; to: string }[]; trash: string[] };
  /** Cyber Pinball .vbs files (PuP-Pack turned on) to write or to remove. */
  scripts: ScriptPatchPlan[];
  /** Alias lines to add to pinmame\alias.txt: the ROM taken over under the name VPinMAME gave it. */
  romAliases?: AliasLine[];
  /** Elements of the import set aside on purpose (second backglass of the same table): left where they are. */
  skipped?: { from: string; source: string; reason: string }[];
}

/** Cyber Pinball .vbs, next to an installed .vpx: the table's script, PuP-Pack turned on. */
export interface ScriptPatchPlan {
  to: string;
  /** Content, in latin1 (byte for byte); absent: the old Cyber Pinball .vbs goes to the recycle bin. */
  content?: string;
}

export interface ImportPlan {
  tables: TablePlan[];
  /** Elements that cannot be attached to a table: left where they are. */
  leftovers: { source: string; reason: string }[];
  ignored: string[];
  /** ROMs stored in the library and linked into the tables (empty without a library). */
  roms: RomImport[];
  /** Every element found in the sources, as recognised (or as assigned): the archive's content. */
  elements?: ArchiveElement[];
}

interface Item {
  path: string;
  isDir: boolean;
  kind: FileKind;
  parents: string[];
  pkg: number;
  source: string;
  mode: 'move' | 'copy';
  link?: boolean;
  /** Original name of an unpacked folder (archive that contains only the pack). */
  name?: string;
  /** Presentation media recognised from its name and its folder. */
  media?: RecognizedMedia;
  /** ROM recognised from its content: its name, and the chips to rebuild flat if needed. */
  rom?: RomItem;
  /** Comes from an unpacked archive (working folder). */
  unpacked: boolean;
  /** .vpx this element belongs to (ImportSource.owner). */
  owner?: string;
  /** Patch of a pack installed in the chosen table (puppatch.ts): merged into it, tree included. */
  patchOf?: { name: string; home: string };
  /**
   * Display variant shipped next to the pack (a lone screens.pup, "Options\2-ecrans"): stored
   * in the game's pack, in Options\<name>, and offered with its other variants.
   */
  variant?: boolean;
  /** Table set aside in the "Contenu de l'archive" screen (identical to the installed one): its parts still go to its game. */
  keepOut?: boolean;
  /** Destination chosen by the user: among two backglasses of a table, this one. */
  assigned?: boolean;
}

interface RomItem {
  /** Name of the ROM, without .zip ("t2_l8"). */
  name: string;
  /** Chips to put back at the root of a new zip: subfolder in the zip, or folder of chips. */
  build?: RomZipMember[];
  /** Folder where the chips were. */
  folder?: string;
  mtimeMs: number;
}

interface Game {
  vpx: Item[];
  others: Item[];
  key: string;
  title: string;
  manufacturer?: string;
  year?: number;
  folderName: string;
  folder: string;
  isNew: boolean;
  roms: string[];
  /** DMD folders loaded by the scripts of its versions. */
  dmdFolders: string[];
  /** PuP-Pack names expected from the scripts. */
  pupNames: string[];
  /** Already installed .vpx whose script turns the PuP-Pack off (KnownTable.pupOff). */
  pupOff?: string[];
  vps?: TableVps;
  /** VPS game kept, or the one of the .info of an installed table. */
  vpsId?: string;
  version?: VersionQuestion;
}

export function planImport(sources: ImportSource[], opts: PlanOptions): ImportPlan {
  const items: Item[] = [];
  const ignored: string[] = [];
  const dmdFolders = [
    ...[...(opts.scripts?.values() ?? [])].map((f) => f.dmdFolder),
    ...(opts.existing ?? []).map((k) => k.dmdFolder),
  ].filter((d): d is string => Boolean(d));
  const hints: RomHints = {
    wanted: uniqueNames([...[...(opts.scripts?.values() ?? [])].flatMap((f) => f.roms), ...(opts.existing ?? []).flatMap((k) => k.roms)]),
    known: knownRoms(opts.vps),
  };
  // Packs of the chosen table: a folder of the import that completes one is merged into it.
  const packs = opts.target ? installedPacks(opts.target) : [];
  const elements: ArchiveElement[] = [];
  const refused: { source: string; reason: string }[] = [];
  sources.forEach((src, pkg) => collect(src, pkg, items, ignored, dmdFolders, hints, packs, { assignments: opts.assignments, elements, refused }));

  const packages = sources.map((src) => ({ name: src.label ?? path.basename(src.path), isPack: src.unpacked || isDir(src.path) }));
  let games = groupGames(items.filter((i) => i.kind === 'table'), items, packages, opts);
  const leftovers: ImportPlan['leftovers'] = [];
  // Chosen table: the .vpx files of the import become versions of it, nothing goes into a new table.
  const target = opts.target ? games.find((g) => samePath(g.folder, opts.target!)) : undefined;
  if (target) {
    for (const g of games.filter((g) => g !== target && g.isNew)) {
      target.vpx.push(...g.vpx);
      target.roms = [...new Set([...target.roms, ...g.roms])];
      target.dmdFolders = [...new Set([...target.dmdFolders, ...g.dmdFolders])];
      target.pupNames = uniqueNames([...target.pupNames, ...g.pupNames]);
    }
    games = games.filter((g) => g === target || !g.isNew);
  }
  for (const g of games) askVersion(g, opts);
  leftovers.push(...refused);

  // With the library, a ROM does not belong to a table: it goes to the library.
  const romItems: { item: Item; owner?: Game }[] = [];
  const ofGame = opts.vpsGame ? games.filter((g) => g.vpsId === opts.vpsGame) : [];
  // By path: a search through every table for every item took seconds on a large import.
  const gameOfVpx = new Map<string, Game>();
  for (const g of games) for (const v of g.vpx) if (!gameOfVpx.has(pathKey(v.path))) gameOfVpx.set(pathKey(v.path), g);
  for (const item of items.filter((i) => i.kind !== 'table')) {
    const owned = item.owner ? gameOfVpx.get(pathKey(item.owner)) : undefined;
    const game = target ?? owned ?? assign(item, games, packages, opts.vps) ?? (ofGame.length === 1 ? ofGame[0] : undefined);
    if (opts.romLibrary && item.kind === 'rom' && (!item.isDir || item.rom)) romItems.push({ item, owner: game });
    else if (game) game.others.push(item);
    else leftovers.push({ source: item.source, reason: t('Je ne sais pas à quelle table il appartient : il reste où il est.') });
  }

  const planned = games.filter((g) => g.vpx.length || g.others.length);
  // The ROM each table really loads: the one its script asks for, or the game an alias of its installation points to.
  const aliasTargets = new Map<Game, string[]>();
  const aliasesOf = new Map<Game, AliasLine[]>();
  if (opts.companions?.length) {
    const reportsOf = new Map<string, CompanionReport[]>();
    for (const r of opts.companions) if (r.romAliases?.length || r.loadedRoms?.length) reportsOf.set(pathKey(r.vpx), [...(reportsOf.get(pathKey(r.vpx)) ?? []), r]);
    for (const g of games) {
      const reports = g.vpx.flatMap((v) => reportsOf.get(pathKey(v.path)) ?? []);
      const targets = [...reports.flatMap((r) => r.romAliases ?? []).map((a) => a.rom), ...reports.flatMap((r) => r.loadedRoms ?? [])];
      if (targets.length) aliasTargets.set(g, [...new Set(targets)]);
      const lines = reports.flatMap((r) => r.romAliases ?? []);
      if (lines.length) aliasesOf.set(g, lines);
    }
  }
  const roms = opts.romLibrary ? planRoms(romItems, games, planned, opts.romLibrary, opts.romChoices, aliasTargets, aliasesOf) : [];
  const linkedByFolder = new Map<string, string[]>();
  for (const r of roms) for (const folder of new Set(r.links.map((l) => pathKey(l.folder)))) linkedByFolder.set(folder, [...(linkedByFolder.get(folder) ?? []), r.key]);
  const linked = (g: Game) => linkedByFolder.get(pathKey(g.folder)) ?? [];
  return { tables: planned.map((g) => buildTablePlan(g, opts, linked(g))), leftovers, ignored, roms, elements };
}

/**
 * ROMs of the import: each one enters the library (the most recent version,
 * or the chosen one, if the library already has another one), then is linked into
 * all the tables that play it: those whose script asks for it and that have
 * none, those that already have a copy of it, and the one the import intends it for.
 * A new table whose ROM is already in the library receives it too.
 */
function planRoms(romItems: { item: Item; owner?: Game }[], games: Game[], planned: Game[], library: string, choices = new Map<string, string>(), aliasTargets = new Map<Game, string[]>(), aliasesOf = new Map<Game, AliasLine[]>()): RomImport[] {
  const stored = listRoms(library);
  // Each table's ROM folder and disk are read once: once per ROM and per table, a large
  // import froze the process for minutes (400 tables: 160,000 folder listings).
  const folders = new Map<string, ReturnType<typeof listRoms>>();
  const romsIn = (folder: string) => {
    let present = folders.get(folder);
    if (!present) folders.set(folder, (present = listRoms(tableRomsDir(folder))));
    return present;
  };
  const volumes = new Map<string, boolean>();
  const onLibraryVolume = (folder: string) => {
    let same = volumes.get(folder);
    if (same === undefined) volumes.set(folder, (same = canLink(library, folder)));
    return same;
  };
  const byKey = new Map<string, { item: Item; owner?: Game }[]>();
  for (const r of romItems) {
    const key = romKey(r.item.rom?.name ?? path.basename(r.item.path));
    byKey.set(key, [...(byKey.get(key) ?? []), r]);
  }
  // The games a table loads: what its script asks for, what an alias of its installation points to,
  // what the import brings for it. Their parents (a clone holds only the chips that differ) are needed too.
  const ownedKeys = new Map<Game, string[]>();
  for (const [key, incoming] of byKey) for (const r of incoming) if (r.owner) ownedKeys.set(r.owner, [...(ownedKeys.get(r.owner) ?? []), key]);
  // What its script makes it load: an alias goes before the ROM asked for, which is no longer needed once the alias's one is within reach.
  const playedOf = (g: Game) => {
    const reachable = (k: string) => byKey.has(k) || stored.has(k) || romsIn(g.folder).has(k);
    const aliases = new Map((aliasesOf.get(g) ?? []).filter((a) => reachable(romKey(a.rom))).map((a) => [romKey(a.alias), romKey(a.rom)]));
    return [...new Set(g.roms.map((r) => aliases.get(romKey(r)) ?? romKey(r)))];
  };
  const loadedCache = new Map<Game, string[]>();
  const loadedOf = (g: Game) => {
    let keys = loadedCache.get(g);
    if (!keys) loadedCache.set(g, (keys = [...new Set([...playedOf(g), ...(aliasTargets.get(g) ?? []).map(romKey), ...(ownedKeys.get(g) ?? [])])]));
    return keys;
  };
  // ROM already in the library that a table of the import asks for, without having or receiving it.
  for (const g of planned) {
    const present = romsIn(g.folder);
    const played = playedOf(g);
    if (!played.length || played.some((k) => byKey.has(k) || present.has(k))) continue;
    const inLibrary = [...played, ...(aliasTargets.get(g) ?? []).map(romKey)].find((k) => stored.has(k));
    if (inLibrary && !byKey.has(inLibrary)) byKey.set(inLibrary, []);
  }
  // Parents, already in the library, of a clone that the table plays (it has it, receives it, or the library has it).
  for (const g of planned) {
    const present = romsIn(g.folder);
    for (const loaded of loadedOf(g)) {
      if (!byKey.has(loaded) && !present.has(loaded) && !stored.has(loaded)) continue;
      for (const parent of romAncestors(loaded)) if (!byKey.has(parent) && !present.has(parent) && stored.has(parent)) byKey.set(parent, []);
    }
  }

  const result: RomImport[] = [];
  for (const [key, incoming] of byKey) {
    const storedFile = stored.get(key);
    const first = incoming[0]?.item;
    const name = storedFile ? path.basename(storedFile.path) : `${first?.rom?.name ?? path.basename(first!.path).replace(/\.zip$/i, '')}.zip`;
    const to = path.join(library, name);
    const versions: RomImportVersion[] = [];
    if (storedFile) versions.push({ hash: romHash(storedFile), size: storedFile.size, mtimeMs: storedFile.mtimeMs, label: t('bibliothèque'), inLibrary: true });
    const recognized: RomImport['recognized'] = [];
    for (const { item } of incoming) {
      const version = importedVersion(item);
      if (!version) continue;
      if (version.folder || version.renamedFrom) recognized.push({ source: item.source, folder: version.folder, renamedFrom: version.renamedFrom, hash: version.hash });
      if (!versions.some((v) => v.hash === version.hash)) versions.push(version);
    }
    // The most recent first; at equal date, the library's one.
    versions.sort((a, b) => b.mtimeMs - a.mtimeMs || Number(b.inLibrary) - Number(a.inLibrary));
    const chosen = choices.get(key);
    const picked = chosen ? versions.findIndex((v) => v.hash === chosen) : -1;
    const keep = picked >= 0 ? picked : 0;
    const kept = versions[keep]!;

    const ops: FileOp[] = [];
    // The kept version enters the library; the old one there goes to the recycle bin.
    // Chips in a subfolder or unpacked are rebuilt into a flat zip.
    if (!kept.inLibrary && kept.build) {
      ops.push({ op: 'zip', to, files: kept.build, mtimeMs: kept.mtimeMs });
      if (kept.mode === 'move' && !kept.unpacked) ops.push({ op: 'trash', path: kept.from! });
    } else if (!kept.inLibrary) ops.push(transferOp(kept.mode!, kept.from!, to, kept.link));
    const unused = incoming
      .filter(({ item }) => item.path !== kept.from)
      .map(({ item }) => ({ from: item.path, source: item.source, mode: item.mode }));
    for (const u of unused) if (u.mode === 'move') ops.push({ op: 'trash', path: u.from });

    // Tables that play it: already a copy, asked for by the script without having any, or recipient of the import.
    const links: RomImport['links'] = [];
    const owners = new Set(incoming.map((r) => r.owner).filter((g): g is Game => Boolean(g)));
    for (const g of games) {
      const present = romsIn(g.folder);
      const own = present.get(key);
      const played = playedOf(g);
      const asked = [...played, ...(aliasTargets.get(g) ?? []).map(romKey)];
      const wants = asked.includes(key) && !(played.length ? played : asked).some((k) => present.has(k));
      // Parent of a game this table loads (its own copy, the one the import brings, or the library's).
      const parentOfLoaded = !own && loadedOf(g).some((l) => (byKey.has(l) || present.has(l)) && romAncestors(l).includes(key));
      if (!own && !wants && !parentOfLoaded && !owners.has(g)) continue;
      const target = own?.path ?? path.join(tableRomsDir(g.folder), name);
      let state: RomImport['links'][number]['state'] = 'new';
      if (own) {
        if (kept.inLibrary && storedFile && sameRomFile(own, storedFile)) state = 'linked';
        else state = romHash(own) === kept.hash ? 'copy' : 'different';
      }
      links.push({ folder: g.folder, title: g.title, to: target, state, copy: !onLibraryVolume(g.folder) });
      if (state !== 'linked') ops.push({ op: 'link', from: to, to: target });
    }
    result.push({ key, name, to, versions, keep, decided: picked >= 0, unused, recognized, links, ops });
  }
  return result.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

/** Version of an imported ROM: the zip as is, or the flat zip to be rebuilt (its hash in advance). */
function importedVersion(item: Item): RomImportVersion | undefined {
  const rom = item.rom;
  const base = { label: item.source, inLibrary: false, from: item.path, mode: item.mode, unpacked: item.unpacked, ...(item.link ? { link: true } : {}) };
  const original = path.basename(item.path).replace(/\.zip$/i, '');
  const renamedFrom = rom && !item.isDir && original.toLowerCase() !== rom.name.toLowerCase() ? original : undefined;
  if (rom?.build) {
    try {
      const data = buildZip(rom.build);
      const hash = zipContentHash(data)!;
      return { ...base, hash, size: data.length, mtimeMs: rom.mtimeMs, build: rom.build, folder: rom.folder, ...(renamedFrom ? { renamedFrom } : {}) };
    } catch {
      // Damaged zip: stored as is rather than lost; a folder has nothing to store.
      if (item.isDir) return undefined;
    }
  }
  const file = romFile(item.path);
  if (!file) return undefined;
  return { ...base, hash: romHash(file), size: file.size, mtimeMs: file.mtimeMs, ...(renamedFrom ? { renamedFrom } : {}) };
}

/** Known ROM names: those of the VPS database, and the old VPinMAME names. */
function knownRoms(vps?: VpsDb): Set<string> {
  const names = new Set<string>();
  for (const [alias, rom] of HISTORIC_ROM_ALIASES) {
    names.add(alias.toLowerCase());
    names.add(rom.toLowerCase());
  }
  for (const g of vps?.games ?? []) for (const r of g.romFiles ?? []) if (r.version?.trim()) names.add(r.version.trim().toLowerCase());
  return names;
}

/**
 * ROM of a .zip: its name from its content (archive "T2 ROM.zip" that contains
 * t2_l8.rom), and its chips to put back at the root if they are in a subfolder.
 * A file that is not a readable zip keeps its name and stays as is.
 */
function describeRomZip(file: string, hints: RomHints): RomItem {
  const stem = path.basename(file).replace(/\.zip$/i, '');
  const mtimeMs = romFile(file)?.mtimeMs ?? 0;
  const entries = readZipEntries(file);
  const content = entries && romContent(entries.map((e) => e.name));
  if (!content) return { name: stem, mtimeMs };
  const folders = content.dir ? content.dir.split('/').reverse() : [];
  const name = recognizeRomName({ names: [path.basename(file), ...folders], chips: content.chips }, hints, true) ?? stem;
  if (!content.dir) return { name, mtimeMs };
  return { name, mtimeMs, folder: content.dir, build: content.chips.map((c) => ({ from: file, entry: c, name: path.basename(c) })) };
}

/**
 * Folder that contains only an unpacked ROM (its chips, in a single folder):
 * its name comes from the folder, from the archive it comes out of or from the chips; without a
 * recognised name (ROM asked for by a table, known ROM), guess accepts a name that looks like a ROM.
 */
function romFolder(dir: string, names: string[], hints: RomHints, guess: boolean): RomItem | undefined {
  const rel = listRelative(dir, 64);
  const content = rel && romContent(rel);
  if (!content) return undefined;
  const folders = content.dir ? content.dir.split('/').reverse() : [];
  const name = recognizeRomName({ names: [...names, ...folders], chips: content.chips }, hints, guess);
  if (!name) return undefined;
  const chips = content.chips.map((c) => path.join(dir, ...c.split('/')));
  return {
    name,
    mtimeMs: Math.max(...chips.map((c) => romFile(c)?.mtimeMs ?? 0)),
    folder: content.dir || path.basename(dir),
    build: chips.map((c) => ({ from: c, name: path.basename(c) })),
  };
}

/** Stores a ROM of the plan in the library and links it into its tables (after applyImport of the tables). */
export function applyRomImport(rom: RomImport, ctx: ImportContext): void {
  applyOps(rom.ops, ctx);
  for (const from of [rom.versions[rom.keep]?.from, ...rom.unused.map((u) => u.from)]) {
    if (!from) continue;
    const root = ctx.cleanupRoots.find((r) => isInside(from, r));
    if (root) pruneEmptyDirs(path.dirname(from), root);
  }
}

function collect(
  src: ImportSource,
  pkg: number,
  items: Item[],
  ignored: string[],
  dmdFolders: string[],
  hints: RomHints,
  packs: InstalledPack[] = [],
  content: { assignments?: Map<string, ArchiveDest>; elements?: ArchiveElement[]; refused?: { source: string; reason: string }[] } = {},
): void {
  const label = src.label ?? path.basename(src.path);
  const unpacked = Boolean(src.unpacked);
  // An archive, or a folder the user brought (a download already unpacked, a folder dropped): its
  // elements are shown one by one. Not the parts found in an installation taken over.
  const bundle = unpacked || (isDir(src.path) && !src.owner && !src.link);
  const owner = { ...(src.owner ? { owner: src.owner } : {}), ...(src.link && src.mode === 'copy' ? { link: true } : {}) };
  const excluded = (p: string) => src.exclude?.some((x) => samePath(x, p) || isInside(p, x)) ?? false;
  const assigned = (p: string) => content.assignments?.get(pathKey(p));
  const push = (p: string, dir: boolean, kind: FileKind, parents: string[], source: string, media?: RecognizedMedia) => {
    if (excluded(p)) return;
    // Destination chosen in the "Contenu de l'archive" screen: it replaces what the name says.
    const dest = assigned(p);
    const forced = dest ? kindOfDest(dest, p, dir, kind) : undefined;
    if (forced) {
      kind = forced.kind;
      media = forced.media;
    }
    // Archive that is not a PinMAME ROM: never stored as a ROM. In a "roms" folder
    // (Spike 2 image of VPinSPA, VPinMame\roms\spagb100.zip), it keeps its place; elsewhere, it is
    // the archive the table comes from, or a spare backglass already unpacked next to it: left alone.
    if (kind === 'rom' && !dir && !forced && !isRomZip(p)) {
      kind = parents.some((d) => d.toLowerCase() === 'roms') ? 'other' : 'ignored';
      // A zip named like a ROM that is not taken as one: said, with the file that betrays it.
      const odd = readZipEntries(p)?.map((e) => e.name).find((n) => !n.endsWith('/') && !isChipName(n));
      content.refused?.push({ source, reason: t('Archive non reprise comme ROM : elle contient « {file} », qui n’est pas une puce de ROM.', { file: odd ?? path.basename(p) }) });
    }
    content.elements?.push({ path: p, isDir: dir, kind, source, pkg, unpacked: bundle, ...(media ? { media: media.type } : {}), ...(dest ? { assigned: dest } : {}) });
    if (kind === 'ignored') ignored.push(source);
    else {
      const rom = kind === 'rom' && !dir ? describeRomZip(p, hints) : undefined;
      const variant = kind === 'pup' && dir && parents.length > 0 && isDisplayVariant(p);
      const keepOut = forced?.keepOut;
      items.push({ path: p, isDir: dir, kind, parents, pkg, source, mode: src.mode, unpacked, ...owner, ...(media ? { media } : {}), ...(rom ? { rom } : {}), ...(variant ? { variant } : {}), ...(keepOut ? { keepOut } : {}), ...(dest ? { assigned: true } : {}) });
    }
  };
  const pushRom = (p: string, parents: string[], source: string, rom: RomItem) => {
    content.elements?.push({ path: p, isDir: true, kind: 'rom', source, pkg, unpacked: bundle });
    items.push({ path: p, isDir: true, kind: 'rom', parents, pkg, source, mode: src.mode, unpacked, ...owner, rom });
  };
  const pushPatch = (p: string, parents: string[], source: string, pack: InstalledPack) => {
    content.elements?.push({ path: p, isDir: true, kind: 'pup', source, pkg, unpacked: bundle });
    items.push({ path: p, isDir: true, kind: 'pup', parents, pkg, source, mode: src.mode, unpacked, ...owner, patchOf: { name: pack.name, home: pack.home } });
  };
  // Folders above a selection ("…\POPMedia\Visual Pinball X\Wheel"): they say how to read the media.
  const above = src.unpacked ? [] : path.resolve(src.path).split(/[\\/]+/).filter(Boolean).slice(0, -1);
  if (!isDir(src.path)) {
    const name = path.basename(src.path);
    const media = src.unpacked ? undefined : recognizeMedia(name, mediaFolder(above.at(-1) ?? '', above.slice(0, -1)));
    // Settings of a ROM taken alone from VPinMAME\cfg (installation.ts): stored in the table's pinmame\cfg, where PinMAME reads them.
    if (!src.unpacked && /\.cfg$/i.test(name) && above.at(-1)?.toLowerCase() === 'cfg') return push(src.path, false, 'pinmame', ['pinmame', 'cfg'], label);
    push(src.path, false, media ? 'media' : classifyFile(name), [], label, media);
    return;
  }
  // The whole import completes a pack of the chosen table: named like it, or with its subfolders.
  const patch = patchedPack(src.path, packs, { name: src.unpacked ? label.replace(/\.(zip|7z|rar)$/i, '') : path.basename(src.path), byLayout: true });
  if (patch) {
    pushPatch(src.path, [], label, patch);
    return;
  }
  const isDmdFolder = (name: string) => dmdFolders.some((d) => d.toLowerCase() === name.toLowerCase());
  const start =src.unpacked || isDmdFolder(path.basename(src.path)) ? undefined : mediaFolder(path.basename(src.path), above);
  // The folder above counts: "PUPVideos\TheMatrix", "VPinMAME\altsound\t2_l8" chosen alone.
  const own = src.unpacked || start ? undefined : classifyDir(path.basename(src.path), src.path, above.slice(-1), dmdFolders);
  const context = src.unpacked ? [] : [...above, path.basename(src.path)];
  if (own) {
    push(src.path, true, own, [], label);
    return;
  }
  // Archive that directly contains the pack (screens.pup at its root): it gives the pack its name.
  // Never an archive that ships a table, even two levels down: it is read file by file.
  if (src.unpacked && isPackRoot(src.path) && !holdsTable(src.path)) {
    content.elements?.push({ path: src.path, isDir: true, kind: 'pup', source: label, pkg, unpacked: bundle });
    items.push({ path: src.path, isDir: true, kind: 'pup', parents: [], pkg, source: label, mode: src.mode, unpacked, ...owner, name: label.replace(/\.(zip|7z|rar)$/i, '') });
    return;
  }
  // Archive (.7z, .rar) or folder that contains only a ROM: its chips will make a flat zip.
  const whole = romFolder(src.path, [src.unpacked ? label : path.basename(src.path)], hints, true);
  if (whole) {
    pushRom(src.path, [], label, whole);
    return;
  }
  // Media stored the Popper way, the PinballX way or in medias\ are read file by file.
  const walk = (dir: string, parents: string[], folder?: MediaFolder) => {
    const dirents = fs.readdirSync(dir, { withFileTypes: true });
    const siblings = dirents.filter((d) => d.isDirectory()).map((d) => d.name);
    for (const dirent of dirents) {
      const p = path.join(dir, dirent.name);
      const source = [label, ...parents, dirent.name].join(' › ');
      if (excluded(p)) continue;
      if (dirent.isDirectory() && assigned(p)) {
        // Folder given a destination in the "Contenu de l'archive" screen: taken whole.
        push(p, true, 'other', parents, source);
        if (assigned(p) === 'pup' && isDisplayVariant(p)) for (const sub of variantForeignFolders(p)) walk(path.join(p, sub), [...parents, dirent.name, sub]);
        continue;
      }
      if (dirent.isDirectory()) {
        const patch = folder ? undefined : patchedPack(p, packs);
        if (patch) {
          pushPatch(p, parents, source, patch);
          continue;
        }
        const inner = folder
          ? mediaSubFolder(folder, dirent.name)
          : isDmdFolder(dirent.name)
            ? undefined
            : mediaFolder(dirent.name, [...context, ...parents], siblings);
        if (inner) {
          walk(p, [...parents, dirent.name], inner);
          continue;
        }
        const kind = classifyDir(dirent.name, p, parents, dmdFolders);
        // Folder of chips ("t2_l8", "roms\t2_l8"): a ROM, never scattered in the table.
        const rom = kind ? undefined : romFolder(p, [dirent.name], hints, (parents.at(-1) ?? '').toLowerCase() === 'roms');
        if (kind) {
          push(p, true, kind, parents, source);
          // A display variant holds only its .pup: what the creator put in it for the table (a
          // backglass) is read on its own ("Options\2-ecrans\Backglass-decoratif").
          if (kind === 'pup' && isDisplayVariant(p)) for (const sub of variantForeignFolders(p)) walk(path.join(p, sub), [...parents, dirent.name, sub]);
        } else if (rom) pushRom(p, parents, source, rom);
        else walk(p, [...parents, dirent.name]);
      } else {
        const media = recognizeMedia(dirent.name, folder);
        push(p, false, media ? 'media' : classifyFile(dirent.name, parents), parents, source, media);
      }
    }
  };
  walk(src.path, [], start);
}

/**
 * The .vpx files of a same game (same title, or same package and the same game) make up a single table.
 * A package (folder, archive) holds the versions of one table, but it can also be a whole collection
 * (a Tables folder of an old installation, dropped as is): there, only the .vpx that are versions of
 * one another, or of the package's own name, go together. Otherwise 37 different games ended up in
 * one table folder, under the title of one of them.
 */
function groupGames(vpx: Item[], items: Item[], packages: { name: string; isPack: boolean }[], opts: PlanOptions): Game[] {
  let groups: Item[][] = [];
  // Names that say their manufacturer or year first: a bare name joins one of them without bridging two games.
  const said = (i: Item) => Boolean(vpxIdentity(i).manufacturer || vpxIdentity(i).year);
  const apart = (a: Item[], b: Item[]) => a.some((x) => b.some((y) => distinctGames(vpxIdentity(x), vpxIdentity(y))));
  for (const item of [...vpx.filter(said), ...vpx.filter((i) => !said(i))]) {
    const related = (o: Item) => vpxKey(o) === vpxKey(item) || (o.pkg === item.pkg && packages[item.pkg]!.isPack && versionsOfOneGame(o, item, packages[item.pkg]!.name));
    // Merged when it links several groups (A ~ B, B ~ C): the order of the files changes nothing.
    // Never two different games, even through a file that resembles both.
    let merged = [item];
    const used: Item[][] = [];
    for (const g of groups.filter((g) => g.some(related))) {
      if (apart(g, merged)) continue;
      merged = [...g, ...merged];
      used.push(g);
    }
    groups = groups.filter((g) => !used.includes(g));
    groups.push(merged);
  }
  // A package speaks for a game (its name, its backglasses) only when it holds that game alone. A collection (the
  // Tables folder of another installation) speaks for none: the backglass "24 (Stern 2009)" of one of them made
  // every table without a manufacturer in its name "24" (VPS match), 75 tables in one folder (player report, 14/12/2026).
  const tablesIn = countBy(vpx.map((v) => String(v.pkg)));
  const games = groups.map((group) => {
    const sole = (pkg: number) => packages[pkg]!.isPack && group.filter((v) => v.pkg === pkg).length === tablesIn.get(String(pkg));
    return describeGame(group, items, packages, sole, opts);
  });
  // Existing tables: an addition (ROM alone, PuP videos...) may be intended for them.
  const folders = new Set(games.map((g) => pathKey(g.folder)));
  for (const known of opts.existing ?? []) {
    if (folders.has(pathKey(known.folder))) continue;
    folders.add(pathKey(known.folder));
    games.push({
      vpx: [],
      others: [],
      key: nameKey(known.title),
      title: known.title,
      ...knownIdentity(known),
      folderName: path.basename(known.folder),
      folder: known.folder,
      isNew: false,
      roms: known.roms,
      dmdFolders: known.dmdFolder ? [known.dmdFolder] : [],
      pupNames: known.pupNames ?? [],
      vpsId: known.vpsId,
      pupOff: known.pupOff,
    });
  }
  return games;
}

/** Manufacturer and year a .vpx says: by its name, otherwise by its folder in the import. */
function vpxIdentity(item: Item): GameIdentity {
  return identityOfNames(path.basename(item.path, path.extname(item.path)), item.parents.at(-1));
}

/** Manufacturer and year of an installed table: its .info, otherwise its folder's name. */
function knownIdentity(known: KnownTable): GameIdentity {
  const folder = identityOfName(path.basename(known.folder));
  return { manufacturer: known.manufacturer ?? folder.manufacturer, year: known.year ?? folder.year };
}

/**
 * Another .vpx of a game already installed: each version has its own folder (backglass, media,
 * PuP-Pack, sounds, settings, favourite), unless the player says it replaces one.
 */
function askVersion(game: Game, opts: PlanOptions): void {
  // A table set aside (identical to the installed one): its parts complete the installed game.
  if (!game.vpx.length || game.isNew || game.vpx.every((v) => v.keepOut)) return;
  const installed = folderVersions(game.folder);
  const incoming = game.vpx.map((v) => path.basename(v.path).toLowerCase());
  // The same file name again: a refresh of that version.
  if (!installed.length || installed.some((f) => incoming.includes(f.toLowerCase()))) return;
  const key = game.vpx[0]!.path.toLowerCase();
  const choice = opts.versionChoices?.get(key);
  game.version = { key, installedFolder: game.folder, installed: installed.map((f) => path.join(game.folder, f)), ...(choice ? { choice } : {}) };
  if (choice?.mode === 'update') return;
  const base = path.basename(game.vpx[0]!.path, path.extname(game.vpx[0]!.path));
  game.folderName = versionFolderName(game.folderName, base, game.title, (n) => fs.existsSync(path.join(opts.tablesDir, n)));
  game.folder = path.join(opts.tablesDir, game.folderName);
  game.isNew = true;
  const facts = game.vpx.map((v) => opts.scripts?.get(v.path.toLowerCase()));
  game.roms = [...new Set(facts.flatMap((f) => f?.roms ?? []))];
  game.dmdFolders = facts.map((f) => f?.dmdFolder).filter((d): d is string => Boolean(d));
  game.pupNames = uniqueNames(facts.flatMap((f) => packFolderNames(expectedPackNames(f))));
  game.pupOff = undefined;
}

function vpxKey(item: Item): string {
  return nameKey(parseTableName(path.basename(item.path, path.extname(item.path))).title);
}

/** Two .vpx of a same package are versions of one game: similar titles, or both like the name of the package. */
function versionsOfOneGame(a: Item, b: Item, packName: string): boolean {
  const [ka, kb] = [vpxKey(a), vpxKey(b)];
  if (sameGame(ka, kb)) return true;
  const pack = nameKey(parseTableName(packName.replace(/\.(zip|7z|rar)$/i, '')).title);
  return pack.length >= 5 && sameGame(ka, pack) && sameGame(kb, pack);
}

function describeGame(vpx: Item[], items: Item[], packages: { name: string; isPack: boolean }[], sole: (pkg: number) => boolean, opts: PlanOptions): Game {
  const candidates = [
    ...vpx.map((v) => path.basename(v.path, path.extname(v.path))),
    ...new Set(vpx.filter((v) => sole(v.pkg)).map((v) => packages[v.pkg]!.name.replace(/\.(zip|7z|rar)$/i, ''))),
    ...vpx.flatMap((v) => v.parents),
  ].map(parseTableName);
  // The most complete name (manufacturer and year), then the most readable (with spaces).
  const best = [...candidates].sort((a, b) => score(b) - score(a))[0]!;
  const manufacturer = best.manufacturer ?? candidates.find((c) => c.manufacturer)?.manufacturer;
  const year = best.year ?? candidates.find((c) => c.year)?.year;
  const fromFiles = { title: best.title, manufacturer, year, folderName: tableFolderName(best.title, manufacturer, year) };
  const roms = [...new Set(vpx.flatMap((v) => opts.scripts?.get(v.path.toLowerCase())?.roms ?? []))];
  const dmdFolders = vpx.map((v) => opts.scripts?.get(v.path.toLowerCase())?.dmdFolder).filter((d): d is string => Boolean(d));
  const pupNames = uniqueNames(vpx.flatMap((v) => packFolderNames(expectedPackNames(opts.scripts?.get(v.path.toLowerCase())))));
  const vps = opts.vps ? describeVps(vpx, items, packages, sole, roms, fromFiles, opts) : undefined;
  // The VPS game kept gives the name; otherwise, the one deduced from the files.
  const game = vps?.chosen?.game;
  const named = game ? { title: game.name, manufacturer: game.manufacturer, year: game.year } : fromFiles;
  const folderName = tableFolderName(named.title, named.manufacturer, named.year);
  const keys = [nameKey(named.title), nameKey(fromFiles.title)];
  const folders = [folderName, fromFiles.folderName].map((f) => f.toLowerCase());
  const matching = (opts.existing ?? []).filter(
    (k) => (game && k.vpsId === game.id) || folders.includes(path.basename(k.folder).toLowerCase()) || (keys.includes(nameKey(k.title)) && !distinctGames(named, knownIdentity(k))),
  );
  // Several folders of this game (its versions): the one that has this .vpx, then the one of this name.
  const files = vpx.map((v) => path.basename(v.path).toLowerCase());
  const known =
    matching.find((k) => folderVersions(k.folder).some((f) => files.includes(f.toLowerCase()))) ??
    matching.find((k) => folders.includes(path.basename(k.folder).toLowerCase())) ??
    matching[0];
  return {
    vpx,
    others: [],
    key: nameKey(fromFiles.title),
    title: known?.title ?? named.title,
    manufacturer: named.manufacturer,
    year: named.year,
    folderName: known ? path.basename(known.folder) : folderName,
    folder: known?.folder ?? path.join(opts.tablesDir, folderName),
    isNew: !known,
    roms: [...new Set([...roms, ...(known?.roms ?? [])])],
    dmdFolders: [...new Set([...dmdFolders, ...(known?.dmdFolder ? [known.dmdFolder] : [])])],
    pupNames: uniqueNames([...pupNames, ...(known?.pupNames ?? [])]),
    vps,
    vpsId: game?.id ?? known?.vpsId,
    pupOff: known?.pupOff,
  };
}

/** VPS game of a table: recognised from its files and its ROM, or chosen by the user. */
function describeVps(
  vpx: Item[],
  items: Item[],
  packages: { name: string; isPack: boolean }[],
  sole: (pkg: number) => boolean,
  roms: string[],
  fromFiles: TableVps['fromFiles'],
  opts: PlanOptions,
): TableVps {
  const pkgs = new Set(vpx.map((v) => v.pkg));
  // The backglass of the same package often carries the full name ("Terminator2(Williams1991)"). In a collection,
  // only the one named like one of its .vpx: the others are other games'.
  const stems = new Set(vpx.map((v) => path.basename(v.path, path.extname(v.path)).toLowerCase()));
  const backglasses = items.filter(
    (i) => i.kind === 'backglass' && pkgs.has(i.pkg) && (sole(i.pkg) || stems.has(path.basename(i.path, path.extname(i.path)).toLowerCase())),
  );
  const names = [
    ...vpx.map((v) => path.basename(v.path)),
    ...backglasses.map((b) => path.basename(b.path)),
    ...[...pkgs].filter((p) => sole(p)).map((p) => packages[p]!.name),
    ...vpx.flatMap((v) => v.parents),
  ];
  const match = matchVps(opts.vps!, { names, roms });
  const key = vpx[0]!.path.toLowerCase();
  const choice = opts.vpsChoices?.get(key);
  let chosen = match.confident ? match.candidates[0] : undefined;
  if (choice === null) chosen = undefined;
  else if (choice) {
    const game = opts.vps!.games.find((g) => g.id === choice);
    chosen = match.candidates.find((c) => c.game.id === choice) ?? (game ? { game, score: 0 } : chosen);
  }
  return { key, candidates: match.candidates, confident: match.confident, chosen, decided: choice !== undefined, fromFiles };
}

function score(p: { title: string; manufacturer?: string; year?: number }): number {
  return (p.manufacturer ? 4 : 0) + (p.year ? 4 : 0) + (p.title.includes(' ') ? 2 : 0) + Math.min(p.title.length, 40) / 100;
}

function assign(item: Item, games: Game[], packages: { name: string; isPack: boolean }[], vps?: VpsDb): Game | undefined {
  // 1. In the same package as a single table.
  const inPackage = games.filter((g) => g.vpx.some((v) => v.pkg === item.pkg));
  if (inPackage.length === 1 && packages[item.pkg]!.isPack) return inPackage[0];
  if (item.media) return assignMedia(item.media, games, vps);
  // Named exactly like the .vpx of one table: its backglass, its settings.
  const own = path.basename(item.path).replace(/\.[^.]+$/, '').toLowerCase();
  const stemmed = games.filter((g) => g.vpx.some((v) => path.basename(v.path, path.extname(v.path)).toLowerCase() === own));
  if (stemmed.length === 1) return stemmed[0];
  // 2. Named like the ROM of a table (ROM, colours, alternative sounds, PuP videos),
  // or like the pack its script loads.
  const name = (item.kind === 'pup' ? packOrigin(item) : (item.rom?.name ?? path.basename(item.path).replace(/\.[^.]+$/, ''))).toLowerCase();
  const parent = (item.parents.at(-1) ?? '').toLowerCase();
  const byRom = games.find((g) => g.roms.some((r) => r.toLowerCase() === name || (parent && r.toLowerCase() === parent)));
  if (byRom) return byRom;
  // DMD folder loaded by a table's script, even if named a little differently ("GooniesDMD").
  if (item.kind === 'dmdFolder') {
    const own = dmdStem(path.basename(item.path));
    const close = (d: string) => {
      const wanted = dmdStem(d);
      return wanted === own || (Math.min(wanted.length, own.length) >= 4 && (wanted.includes(own) || own.includes(wanted)));
    };
    const byDmd =
      games.find((g) => g.dmdFolders.some((d) => d.toLowerCase() === path.basename(item.path).toLowerCase())) ??
      games.find((g) => g.dmdFolders.some(close));
    if (byDmd) return byDmd;
  }
  if (item.kind === 'pup') {
    const byPack = games.find((g) => g.pupNames.some((n) => n.toLowerCase() === name));
    if (byPack) return byPack;
  }
  // 3. Named like the table.
  const said = identityOfNames(name, parent);
  const fits = games.filter((g) => !distinctGames(said, g));
  const key = nameKey(parseTableName(name).title);
  if (key.length >= 3) {
    const byName = fits.find((g) => g.key.length >= 3 && (key === g.key || key.startsWith(g.key) || g.key.startsWith(key)));
    if (byName) return byName;
  }
  // 4. A single new table in the import: everything goes to it.
  const fresh = fits.filter((g) => g.isNew);
  return fresh.length === 1 ? fresh[0] : undefined;
}

/**
 * Game of a media file from the name it carries (game name with Popper and PinballX,
 * "(Type) <name>", table folder for VPinFE): name of a .vpx or of the
 * folder, ROM, title, game recognised by the VPS database. A media file named after a
 * game absent from the import stays where it is; a media file without a game name (bg.png
 * alone) goes to the only new table of the import.
 */
function assignMedia(media: RecognizedMedia, games: Game[], vps?: VpsDb): Game | undefined {
  const names = mediaGameNames(media.game);
  if (!names.length) {
    const fresh = games.filter((g) => g.isNew);
    return fresh.length === 1 ? fresh[0] : undefined;
  }
  const lower = names.map((n) => n.toLowerCase());
  const only = (found: Game[]) => (found.length === 1 ? found[0] : undefined);
  const stem = (v: Item) => path.basename(v.path, path.extname(v.path)).toLowerCase();
  const byName = only(games.filter((g) => lower.includes(g.folderName.toLowerCase()) || g.vpx.some((v) => lower.includes(stem(v)))));
  if (byName) return byName;
  const byRom = only(games.filter((g) => g.roms.some((r) => lower.includes(r.toLowerCase()))));
  if (byRom) return byRom;
  for (const n of names) {
    const key = nameKey(parseTableName(n).title);
    if (key.length < 3) continue;
    const fits = games.filter((g) => !distinctGames(identityOfName(n), g));
    const byTitle =
      only(fits.filter((g) => key === g.key || key === nameKey(g.title))) ??
      only(fits.filter((g) => g.key.length >= 3 && (key.startsWith(g.key) || g.key.startsWith(key))));
    if (byTitle) return byTitle;
  }
  if (vps) {
    for (const n of names) {
      const m = matchVps(vps, { names: [n] });
      const byVps = m.confident ? only(games.filter((g) => g.vpsId === m.candidates[0]!.game.id)) : undefined;
      if (byVps) return byVps;
    }
  }
  return undefined;
}

/** Name of a DMD folder without its suffix: "TheGooniesDMD" → "thegoonies". */
function dmdStem(name: string): string {
  return nameKey(name).replace(/(ultradmd|flexdmd|dmd)$/, '');
}

/** linkedRoms: ROMs (keys) that the library will link into this table. */
function buildTablePlan(game: Game, opts: PlanOptions, linkedRoms: string[] = []): TablePlan {
  const steps: ImportStep[] = [];
  const warnings: string[] = [];
  const infoSources: TablePlan['infoSources'] = [];
  const vpxBases = [
    ...game.vpx.map((v) => path.basename(v.path, path.extname(v.path)).toLowerCase()),
    ...listSafe(game.folder)
      .filter((f) => f.toLowerCase().endsWith('.vpx'))
      .map((f) => f.slice(0, -4).toLowerCase()),
  ];
  const add = (item: Item, target: string, from = item.path): ImportStep | undefined => {
    const to = path.join(game.folder, target);
    if (steps.some((s) => samePath(s.to, to))) {
      warnings.push(t('{source} : un autre fichier va déjà à « {target} », celui-ci reste où il est.', { source: item.source, target }));
      return undefined;
    }
    const base = path.basename(from);
    const step: ImportStep = {
      kind: item.kind,
      from,
      source: item.source,
      to,
      target,
      mode: item.mode,
      ...(item.link ? { link: true } : {}),
      isDir: item.isDir,
      renamed: path.basename(target) !== base,
      replaces: fs.existsSync(to),
    };
    steps.push(step);
    return step;
  };
  // A file without a known place keeps its position relative to the .vpx of its package:
  // a subfolder that the script loads (images, sounds, DMD) is not emptied into the root.
  // Without a .vpx to place it, a file from a subfolder stays where it is: emptied flat into the table,
  // the 257 videos of a PuP-Pack patch lost their tree (and the ones of the same name, their place).
  const keepPlace = (item: Item, name: string): string | undefined => {
    const home = game.vpx
      .filter((v) => v.pkg === item.pkg && v.parents.length <= item.parents.length && v.parents.every((p, i) => p.toLowerCase() === item.parents[i]!.toLowerCase()))
      .sort((a, b) => b.parents.length - a.parents.length)[0];
    if (home) return path.join(...item.parents.slice(home.parents.length), name);
    if (item.parents.length) {
      unplaced.push(item.parents.join('\\'));
      return undefined;
    }
    return name;
  };
  const unplaced: string[] = [];

  // The .info is named like the folder: it applies to all the versions.
  const infoFile = path.join(game.folder, `${game.folderName}.info`);
  const info: TableInfoFile = readInfo(infoFile);

  const skipped: NonNullable<TablePlan['skipped']> = [];
  for (const item of game.vpx) {
    if (item.keepOut) skipped.push({ from: item.path, source: item.source, reason: t('mis de côté dans le contenu de l’archive') });
    else add(item, path.basename(item.path));
  }

  // Backglass: the one named like a table stays as is; the best of the
  // others takes the folder's name, shared between all the versions of the table.
  // Display variants shipped next to the pack ("Options\2-ecrans"): stored in it and offered with its own.
  const shipped = game.others.filter((i) => i.kind === 'pup' && i.variant);
  // One pack per name: the player's choice, otherwise the one named as the script asks, then the
  // most complete (what it plays, its media). The others going to the same place are set aside, with why.
  const packs = game.others.filter((i) => i.kind === 'pup' && !i.variant && !i.patchOf);
  const packItem = packs.find((i) => i.assigned) ?? bestPack(packs, game);
  const packRivals = new Set(packItem ? packs.filter((i) => i !== packItem && samePackName(i, packItem, game)) : []);

  const b2s = game.others.filter((i) => i.kind === 'backglass');
  const named = b2s.filter((i) => vpxBases.includes(path.basename(i.path, path.extname(i.path)).toLowerCase()));
  // Two backglasses for the same .vpx (the main one next to it, a "decorative" one without scores):
  // one only, the decorative one when the pack shows the scores on the cabinet's FullDMD.
  for (const group of groupBy(named, (i) => path.basename(i.path).toLowerCase())) {
    const home = (i: Item) => game.vpx.some((v) => v.pkg === i.pkg && samePath(path.dirname(v.path), path.dirname(i.path)));
    const main = group.find(home) ?? group.find((i) => !DECORATIVE_B2S.test([...i.parents, path.basename(i.path)].join(' '))) ?? group[0]!;
    const decorative = group.find((i) => i !== main && DECORATIVE_B2S.test([...i.parents, path.basename(i.path)].join(' ')));
    const picked = group.find((i) => i.assigned);
    const kept = picked ?? (group.length > 1 && decorative && scoresOnFullDmd(packItem, shipped, opts.cabinet) ? decorative : main);
    add(kept, path.basename(kept.path));
    for (const other of group.filter((i) => i !== kept)) {
      skipped.push({ from: other.path, source: other.source, reason: kept === decorative ? t('backglass sans scores choisi : le PuP-Pack les affiche sur le FullDMD') : t('un autre backglass de cette table est choisi') });
    }
  }
  const rest = b2s.filter((i) => !named.includes(i));
  if (rest.length) {
    const bestName = bestMatch(
      rest.map((i) => path.basename(i.path)),
      [game.title, ...game.vpx.map((v) => path.basename(v.path))],
    );
    const best = rest.find((i) => path.basename(i.path) === bestName)!;
    if (!named.length) add(best, `${game.folderName}.directb2s`);
    for (const item of rest.filter((i) => named.length || i !== best)) {
      warnings.push(t("Backglass supplémentaire « {name} » : VPX ne l'affichera pas, il est rangé quand même.", { name: path.basename(item.path) }));
      add(item, path.basename(item.path));
    }
  }

  const incomingMedias: IncomingMedia[] = [];
  for (const item of game.others) {
    const name = path.basename(item.path);
    const stem = name.replace(/\.[^.]+$/, '');
    switch (item.kind) {
      case 'backglass':
        break;
      case 'rom': {
        // Without a library, the ROM goes into the table; rebuilt flat if its chips were in a folder.
        const step = add(item, path.join('pinmame', 'roms', item.rom ? `${item.rom.name}.zip` : name));
        if (step && item.rom?.build) {
          step.zip = { files: item.rom.build, mtimeMs: item.rom.mtimeMs, trashSource: item.mode === 'move' && !item.unpacked };
          step.isDir = false;
          warnings.push(t('ROM « {rom} » reconnue dans le dossier « {folder} » : refaite à plat dans pinmame\\roms, comme PinMAME la lit.', { rom: item.rom.name, folder: item.rom.folder ?? '' }));
        }
        break;
      }
      case 'nvram':
        add(item, path.join('pinmame', 'nvram', name));
        break;
      case 'pinmame': {
        const at = item.parents.findIndex((p) => p.toLowerCase() === 'pinmame');
        add(item, path.join('pinmame', ...item.parents.slice(at + 1), name));
        break;
      }
      case 'pup':
        if (item.variant && packItem) break; // Stored with its pack (planPack).
        if (packRivals.has(item)) {
          skipped.push({ from: item.path, source: item.source, reason: packItem!.assigned ? t('un autre PuP-Pack est choisi pour cette table') : t('un PuP-Pack plus complet est choisi pour cette table') });
          break;
        }
        if (!item.variant && !item.patchOf && !dirHasFiles(item.path)) {
          // An empty folder is not a pack: no pupvideos\<name> is created for it.
          skipped.push({ from: item.path, source: item.source, reason: t('dossier de PuP-Pack sans aucun fichier') });
          warnings.push(t('{source} : le dossier de PuP-Pack « {pack} » ne contient aucun fichier, il n’est pas copié.', { source: item.source, pack: path.basename(item.path) }));
          break;
        }
        if (item.variant) {
          // Display variant without a pack in the import: into the pack already installed, never in its place.
          const installed = installedPackOf(game);
          if (installed) {
            if (addVariant(add, item, path.join(PUP_FOLDER, installed, 'Options', name))) warnings.push(t('{source} : variante d’écrans rangée avec le PuP-Pack « {pack} », dans Options.', { source: item.source, pack: installed }));
            break;
          }
        }
        if (item.patchOf) {
          // Patch: merged into the installed pack, its files replace those of the same name (to the recycle bin).
          const step = add(item, path.join(item.patchOf.home, item.patchOf.name));
          if (step) {
            step.replaces = true;
            warnings.push(t('{source} complète le PuP-Pack « {pack} » : ses fichiers y remplacent ceux du même nom, dossiers compris.', { source: item.source, pack: item.patchOf.name }));
          }
        } else planPack(item, game, opts, info, add, item === packItem ? shipped : []);
        break;
      case 'altsound':
        add(item, path.join('altsound', name));
        break;
      case 'serum':
      case 'vni': {
        // Rangées sous le nom de la ROM jouée, avec les noms de fichiers que VPX lit (dmdcolors.ts) :
        // une colorisation PIN2DMD déposée seule finissait dans vni\pin2dmd, jamais chargée.
        const played = game.roms.length === 1 ? game.roms[0] : game.roms.find((r) => linkedRoms.includes(romKey(r)) || game.others.some((o) => o.kind === 'rom' && o.rom?.name.toLowerCase() === r.toLowerCase()));
        add(item, colorImportTarget(item.kind, name, item.isDir, game.roms, played));
        break;
      }
      case 'media':
        // Recognised media: renamed "(Type) <folder>", further down with the others of the same type.
        if (item.media) incomingMedias.push({ from: item.path, source: item.source, media: item.media });
        else add(item, item.isDir ? 'medias' : path.join('medias', name));
        break;
      case 'music':
        // "music" folder: it becomes the table's one; a subfolder (VisualPinball\Music\Akira) keeps its name there,
        // as the script asks for it (PlayMusic "Akira\track.mp3").
        add(item, item.isDir ? (name.toLowerCase() === 'music' ? 'music' : path.join('music', name)) : path.join('music', ...musicParents(item.parents), name));
        break;
      case 'script':
        if (!item.isDir && vpxBases.includes(stem.toLowerCase())) {
          item.kind = 'scriptOverride';
          warnings.push(t("« {name} » remplace le script de la table : garde-le seulement si l'auteur le demande.", { name }));
          add(item, name);
        } else add(item, item.isDir ? 'scripts' : path.join('scripts', name));
        break;
      case 'tableIni':
      case 'pov': {
        // Un POV en .ini (« <table> POV.ini ») garde un nom de POV : il ne prend jamais la place du .ini de la table,
        // dont le médecin reprend seulement la vue (povview.ts).
        if (item.kind === 'pov' && /\.ini$/i.test(name)) add(item, game.vpx.length === 1 ? `${path.basename(game.vpx[0]!.path, '.vpx')} POV.ini` : name);
        else if (vpxBases.includes(stem.toLowerCase())) add(item, name);
        else if (game.vpx.length === 1 && nameKey(parseTableName(stem).title).startsWith(game.key.slice(0, 4))) {
          add(item, `${path.basename(game.vpx[0]!.path, '.vpx')}${path.extname(name)}`);
        } else add(item, name);
        break;
      }
      case 'info':
        infoSources.push({ from: item.path, mode: item.mode });
        break;
      case 'user':
        add(item, 'user');
        break;
      case 'dmdFolder': {
        // The script loads a precise name: a folder named otherwise ("GooniesDMD") takes this name.
        const target = item.isDir && game.dmdFolders.length === 1 ? game.dmdFolders[0]! : keepPlace(item, name);
        if (target) add(item, target);
        break;
      }
      default: {
        const target = keepPlace(item, name);
        if (target) add(item, target);
      }
    }
  }
  // One line per folder left out, not one per file.
  for (const [folder, count] of countBy(unplaced)) {
    warnings.push(t('{count} fichier(s) de « {folder} » sans place connue dans la table : ils ne sont pas importés, plutôt que versés à plat dans son dossier.', { count, folder }));
  }

  // Media: one per type (all the pages of the flyer and of the rules), the old one of the same type to the recycle bin.
  if (incomingMedias.length) {
    const vpxNames = [...new Set([...game.vpx.map((v) => path.basename(v.path, path.extname(v.path))), ...listSafe(game.folder).filter((f) => /\.vpx$/i.test(f)).map((f) => f.slice(0, -4))])];
    const dest = { dir: path.join(game.folder, 'medias'), name: game.folderName, names: [game.folderName, ...vpxNames] };
    const { planned, skipped: mediaSkipped } = arrangeMedias(dest, incomingMedias);
    for (const m of planned) {
      const item = game.others.find((i) => i.path === m.from)!;
      const step = add(item, path.join('medias', m.target));
      if (!step) continue;
      step.media = { type: m.type, page: m.page, frontend: m.frontend, trash: m.trash };
      step.replaces = m.replaces;
    }
    for (const s of mediaSkipped) warnings.push(t('{source} : {reason}', { source: s.source, reason: s.reason }));
  }

  for (const src of infoSources) {
    const extra = readInfo(src.from);
    info.Info = { ...extra.Info, ...info.Info };
    if (extra.User && !info.User) info.User = extra.User;
    // The favourite of an installation taken over applies here, even when the table already has its statistics.
    else info.User = mergeFavorite(info, extra).User;
  }
  info.Info = { ...info.Info };
  info.Info.Title ??= game.title;
  if (game.manufacturer) info.Info.Manufacturer ??= game.manufacturer;
  if (game.year) info.Info.Year ??= game.year;
  if (game.vps?.chosen) {
    const { game: vps, table } = game.vps.chosen;
    info.Info.VPSId ??= vps.id;
    if (table?.authors?.length) info.Info.Authors ??= [...table.authors];
    const ipdb = ipdbIdOf(vps);
    if (ipdb) info.Info.IPDBId ??= ipdb;
  }
  // Option and original name of each pack: the option is applied again when the pack is updated.
  for (const pack of steps.flatMap((s) => (s.pack ? [s.pack] : []))) {
    const memory = { ...(pack.choice.chosen ? { option: pack.choice.chosen.label } : {}), origin: pack.origin };
    info.CyberPinball = setPupMemory(info, pack.name, memory).CyberPinball;
  }

  // Takeover from another installation: what it said about the ROM of these .vpx files.
  const reports = (opts.companions ?? []).filter((r) => game.vpx.some((v) => samePath(v.path, r.vpx)));
  const romsPresent = [...steps.filter((s) => s.kind === 'rom').map((s) => path.basename(s.to, '.zip').toLowerCase()), ...linkedRoms];
  const romsInstalled = listSafe(path.join(game.folder, 'pinmame', 'roms')).map((f) => f.replace(/\.zip$/i, '').toLowerCase());
  const present = (n: string) => romsPresent.includes(n.toLowerCase()) || romsInstalled.includes(n.toLowerCase());
  // An alias is written only if its ROM arrives. The player's own wins over the ROM asked for, as in VPinMAME;
  // an old name of VPinMAME (nobody chose it) gives way to it. A ROM chosen since for this table is never undone.
  const ownAliases = readTableAliases(game.folder).text;
  const romAliases: AliasLine[] = [];
  for (const a of reports.flatMap((r) => r.romAliases ?? [])) {
    if (romAliases.some((x) => x.alias.toLowerCase() === a.alias.toLowerCase())) continue;
    if (chosenAlias(ownAliases, a.alias)) continue;
    if (present(a.rom) && !(isHistoricAlias(a) && present(a.alias))) romAliases.push(a);
    // Nothing is left aside without a word: the player sees why the alias of his installation did not follow.
    else if (!present(a.rom)) warnings.push(t('Alias « {alias} » de VPinMAME non repris : sa ROM « {rom} » n’arrive pas avec la table.', { alias: a.alias, rom: a.rom }));
  }
  for (const r of reports) {
    if (!r.menuRom || !game.roms.length) continue;
    const asked = game.roms[0]!;
    const played = romAliases.find((a) => a.alias.toLowerCase() === asked.toLowerCase())?.rom ?? asked;
    warnings.push(t('L’installation donne la ROM « {menu} » à cette table, mais son script joue « {rom} » : c’est {rom} qui est reprise. Si tu jouais avec {menu}, ajoute-la, puis choisis-la dans Gérer la table.', { menu: r.menuRom, rom: played }));
  }
  // A clone holds only the chips that differ from its parent: the parent (and its own) must be there too.
  for (const played of new Set([...game.roms, ...romAliases.map((a) => a.rom)])) {
    if (!romsPresent.includes(played.toLowerCase())) continue; // already installed: a zip merged by hand is not second-guessed
    const lacking = romAncestors(played).filter((p) => !present(p));
    if (lacking.length) warnings.push(t('La ROM « {rom} » est un clone : sa parente « {parent} » n’est ni dans l’import ni dans la bibliothèque, PinMAME ne démarrera pas la table.', { rom: played, parent: lacking[0]! }));
  }
  const has = (r: string) => present(r) || romAliases.some((a) => a.alias.toLowerCase() === r.toLowerCase());
  const romOk = !game.roms.length || game.roms.some(has);
  if (!romOk) warnings.push(t("La ROM « {rom} » n'est pas dans l'import : la table ne démarrera pas sans elle.", { rom: game.roms[0]! }));
  // What the installation gives this table (its script's ROM, or its menu's when the script does not say): never left silent.
  const installationRoms = [...new Set(reports.flatMap((r) => r.loadedRoms ?? []))];
  if (romOk && installationRoms.length && !installationRoms.some(has)) warnings.push(t('La ROM « {rom} » de l’installation reprise n’arrive pas avec la table : elle ne démarrera pas sans elle.', { rom: installationRoms[0]! }));
  // The game page will say where the ROM was looked for at the takeover; a ROM arrived since erases the note.
  const search = reports.find((r) => r.romSearch)?.romSearch;
  const cp = { ...((info.CyberPinball as Record<string, unknown> | undefined) ?? {}) };
  if (search && !romOk) cp.RomSearch = { Roms: search.roms, Dirs: search.dirs, From: search.from };
  else delete cp.RomSearch;
  // The ROM the installation gave it, when its script does not name one: the diagnosis can then check it (and link it) later.
  if (installationRoms.length && !game.roms.length) cp.InstallationRoms = installationRoms;
  if (Object.keys(cp).length) info.CyberPinball = cp;
  else delete info.CyberPinball;
  if (!game.isNew && !game.vpx.length && !steps.length) warnings.push(t('Rien à ajouter à cette table.'));
  // Its own folder: what the script asks for and the import does not bring comes from the installed version.
  if (game.version && !samePath(game.version.installedFolder, game.folder)) {
    const facts = opts.scripts?.get(game.version.key);
    const base = path.basename(game.vpx[0]!.path, path.extname(game.vpx[0]!.path));
    for (const part of inheritedParts(game.version.installedFolder, facts, { folder: game.folder, vpxBase: base, sameGame: true })) {
      const to = path.join(game.folder, part.target);
      if (steps.some((s) => samePath(s.to, to) || (part.kind === 'backglass' && s.kind === 'backglass'))) continue;
      if (part.kind === 'rom' && linkedRoms.includes(romKey(path.basename(part.from)))) continue;
      if (part.kind === 'media' && steps.some((s) => s.media && part.target.toLowerCase().includes(`(${mediaTypeInfo(s.media.type).type.toLowerCase()})`))) continue;
      steps.push({ kind: part.kind, from: part.from, source: path.relative(opts.tablesDir, part.from), to, target: part.target, mode: 'copy', link: true, isDir: part.isDir, renamed: path.basename(part.from) !== path.basename(to), replaces: fs.existsSync(to) });
    }
  }
  const replaced = replacedVersion(game, steps);
  const scripts = planScriptPatches(game, steps, opts, warnings);

  return {
    title: info.Info.Title ?? game.title,
    manufacturer: game.manufacturer,
    year: game.year,
    folderName: game.folderName,
    folder: game.folder,
    isNew: game.isNew && !fs.existsSync(game.folder),
    steps,
    infoFile,
    info,
    infoSources,
    roms: game.roms,
    warnings,
    vps: game.vps,
    scripts,
    ...(game.version ? { version: game.version } : {}),
    ...(replaced ? { replaced } : {}),
    ...(romAliases.length ? { romAliases } : {}),
    ...(skipped.length ? { skipped } : {}),
  };
}

/**
 * Update of an installed version: its .vpx goes to the recycle bin; its backglass, settings and
 * point of view take the name of the new one, unless the import brings them; its script (.vbs) does
 * not carry over to another table file.
 */
function replacedVersion(game: Game, steps: ImportStep[]): TablePlan['replaced'] {
  const choice = game.version?.choice;
  if (choice?.mode !== 'update') return undefined;
  const old = path.basename(choice.file);
  if (!game.version!.installed.some((f) => samePath(f, choice.file))) return undefined;
  const oldBase = old.replace(/\.vpx$/i, '');
  const newBase = path.basename(game.vpx[0]!.path, path.extname(game.vpx[0]!.path));
  const renames: { from: string; to: string }[] = [];
  const trash: string[] = [];
  for (const name of namedLike(game.folder, old)) {
    const from = path.join(game.folder, name);
    if (name.toLowerCase() === old.toLowerCase()) continue;
    const to = path.join(game.folder, `${newBase}${name.slice(oldBase.length)}`);
    if (/\.vbs$/i.test(name) || fs.existsSync(to) || steps.some((s) => samePath(s.to, to))) trash.push(from);
    else renames.push({ from, to });
  }
  return { vpx: choice.file, renames, trash };
}

/**
 * PuP-Pack turned off by the script ("usePUP = False"): turned on in a .vbs put next to
 * the table (scriptpatch.ts), without touching the table, as soon as the pack is there. When
 * a table is updated, the Cyber Pinball .vbs is rebuilt from the new script,
 * or removed if it is no longer of use. A .vbs from elsewhere is never replaced.
 */
function planScriptPatches(game: Game, steps: ImportStep[], opts: PlanOptions, warnings: string[]): ScriptPatchPlan[] {
  // A disabled pack (pupdisabled.ts) does not count: nothing is turned on for it.
  const packs = [...steps.flatMap((s) => (s.pack && !s.pack.disabled ? [s.pack.name] : [])), ...listSafe(path.join(game.folder, PUP_FOLDER))].map((n) => n.toLowerCase());
  const incoming = steps.flatMap((s) => (s.pack && !s.pack.disabled ? [s.pack.name.toLowerCase()] : []));
  const disabledNames = disabledPacks(game.folder).map((n) => n.toLowerCase());
  const out: ScriptPatchPlan[] = [];
  /**
   * Does the pack the table will load occupy the DMD window? From the option kept for
   * an arriving pack, otherwise from the pack already stored; then the PuP-DMD is turned on with it.
   */
  const drawsDmd = (names: string[]): boolean => {
    if (opts.cabinet && !opts.cabinet.dmd) return false;
    const same = (n: string) => names.some((m) => m.toLowerCase() === n.toLowerCase());
    const step = steps.find((s) => s.pack && same(s.pack.name));
    if (step?.pack) return step.pack.choice.chosen?.traits.windows?.dmd ?? packDrawsDmd(step.from);
    const there = listSafe(path.join(game.folder, PUP_FOLDER)).find(same);
    return there !== undefined && packDrawsDmd(path.join(game.folder, PUP_FOLDER, there));
  };
  const consider = (source: string, vpx: string, names: string[], off: boolean, packsThere: string[]) => {
    const to = vpx.replace(/.vpx$/i, '.vbs');
    const file = path.basename(to);
    if (steps.some((s) => samePath(s.to, to))) return;
    const existing = readLatin1(to);
    const own = existing !== undefined ? readScriptPatch(existing) : undefined;
    const ours = own !== undefined;
    if (existing !== undefined && !ours) return;
    // The script is read again when the pack is there, even if a kept reading saw nothing turned off.
    const packThere = names.some((n) => packsThere.includes(n.toLowerCase()));
    if (!packThere && !ours) return;
    const script = readVpxScript(source);
    // Disabled pack: the table is played with its script as is, without a switch turned on.
    const disabledHere = !packThere && names.some((n) => disabledNames.includes(n.toLowerCase()));
    const switches = script !== undefined && !disabledHere ? pupSwitchesToEnable(scriptCode(script), drawsDmd(names)) : [];
    const wanted = packThere && (off || switches.length > 0);
    if (!wanted && !ours) return;
    const sw = switches[0];
    // The fixes for core.vbs (scriptcompat.ts) follow the rebuilt .vbs; alone, they keep it.
    const compat = script !== undefined ? [...new Set([...compatFixesFound(scriptCode(script)), ...compatFixesApplicable(own?.compat ?? [], scriptCode(script))])] : [];
    if (!switches.length && compat.length) {
      const kept = buildScriptPatch(script!, [], undefined, undefined, compat);
      if (kept !== undefined && kept !== existing) out.push({ to, content: kept });
      return;
    }
    const content = script !== undefined && switches.length ? buildScriptPatch(script, switches, undefined, undefined, compat) : undefined;
    if (content !== undefined && content === existing) return;
    const params = { table: game.title, file, values: describeSwitches(switches, 'value'), enables: describeSwitches(switches, 'enable') };
    if (content) {
      out.push({ to, content });
      warnings.push(t('Le script de « {table} » coupe le PuP-Pack ({values}) : Cyber Pinball l’allume dans {file}, sans modifier la table.', params));
    } else if (ours) {
      out.push({ to });
      warnings.push(
        disabledHere
          ? t('{file}, écrit par Cyber Pinball pour le PuP-Pack, part à la corbeille : le pack de « {table} » est désactivé.', params)
          : t('{file}, écrit par Cyber Pinball pour l’ancienne version de la table, part à la corbeille : le nouveau script ne coupe plus le PuP-Pack.', params),
      );
    } else if (sw) {
      warnings.push(t('Le script de « {table} » coupe le PuP-Pack ({values}) : mets {enables} dans son script.', params));
    } else if (wanted) {
      warnings.push(t('Le script de « {table} » coupe le PuP-Pack : il faudra l’allumer dans son script.', params));
    }
  };
  for (const step of steps.filter((s) => s.kind === 'table')) {
    const facts = opts.scripts?.get(step.from.toLowerCase());
    consider(step.from, step.to, packFolderNames(expectedPackNames(facts)), Boolean(facts?.pup?.disabledBy), packs);
  }
  // Table already installed: only if the pack arrives with this import.
  for (const vpx of game.pupOff ?? []) {
    if (steps.some((s) => s.kind === 'table' && samePath(s.to, vpx))) continue;
    consider(vpx, vpx, game.pupNames, true, incoming);
  }
  return out;
}

function readLatin1(file: string): string | undefined {
  try {
    return fs.readFileSync(file, 'latin1');
  } catch {
    return undefined;
  }
}

export interface ImportContext extends OpContext {
  /** Source folders to clean up once emptied (import folder, unpacking folder). */
  cleanupRoots: string[];
}

/** Runs the approved plan of a table. */
export function applyImport(plan: TablePlan, ctx: ImportContext): void {
  for (const action of tableImportActions(plan, ctx)) action.run(false);
}

/**
 * One piece of the installation of a table, which the resumable import (importjournal.ts) runs one
 * at a time. run(true) resumes after an interruption: what is already in place is not redone, and
 * what the interruption left at half is finished (copies never show a half file: copytree.ts).
 * The journal writes down the end of each piece: one that is done is never run again (the one that
 * sends the old content to the trash before the new one arrives could not be).
 */
export interface ImportAction {
  key: string;
  run(resume: boolean): void;
}

/** The approved plan of a table, as the actions applyImport runs, in order. */
export function tableImportActions(plan: TablePlan, ctx: ImportContext): ImportAction[] {
  const actions: ImportAction[] = [];
  const ops = (key: string, build: (resume: boolean) => FileOp[]) => {
    actions.push({ key, run: (resume) => applyOps(build(resume), ctx) });
  };
  const resumed = (op: FileOp, resume: boolean): FileOp => (resume && (op.op === 'move' || op.op === 'copy') ? { ...op, resume: true } : op);
  // The option of a pack is applied once everything is in place: a display variant shipped
  // next to the pack (Options\2-ecrans) only arrives in it after the pack itself.
  plan.steps.forEach((s, i) => {
    // A pack is replaced as a whole: never a mix of old and new files. What is to go is read now, before
    // anything of the plan is written (it is the same folder the pack arrives in).
    const trash: FileOp[] = [];
    if (s.pack?.replaces && fs.existsSync(s.pack.replaces)) trash.push({ op: 'trash', path: s.pack.replaces });
    for (const old of s.media?.trash ?? []) if (fs.existsSync(old)) trash.push({ op: 'trash', path: old });
    if (trash.length) ops(`x${i}`, () => trash.filter((o) => o.op !== 'trash' || fs.existsSync(o.path)));
    if (s.zip) {
      const zip = s.zip;
      ops(`s${i}`, () => [{ op: 'zip', to: s.to, files: zip.files, mtimeMs: zip.mtimeMs }]);
      if (zip.trashSource) ops(`z${i}`, () => (fs.existsSync(s.from) ? [{ op: 'trash', path: s.from }] : []));
      return;
    }
    ops(`s${i}`, (resume) => [resumed(transferOp(s.mode, s.from, s.to, s.link), resume)]);
  });
  plan.steps.forEach((s, i) => {
    if (s.pack) {
      const pack = s.pack;
      ops(`p${i}`, (resume) => packOps(s.to, pack).filter((o) => !(o.op === 'trash' && !fs.existsSync(o.path)) && !(resume && o.op === 'move' && !fs.existsSync(o.from))).map((o) => resumed(o, resume)));
    }
  });
  if (plan.replaced) {
    const { vpx, renames, trash } = plan.replaced;
    ops('r', (resume) => [...renames.map((r): FileOp => resumed({ op: 'move', ...r }, resume)), ...[...trash, vpx].filter((p) => fs.existsSync(p)).map((p): FileOp => ({ op: 'trash', path: p }))]);
  }
  ops('w', () => (plan.scripts ?? []).flatMap((s): FileOp[] => (s.content !== undefined ? [{ op: 'write', path: s.to, content: s.content, encoding: 'latin1' }] : fs.existsSync(s.to) ? [{ op: 'trash', path: s.to }] : [])));
  actions.push({
    key: 'f',
    run: () => {
      // ROM taken over under the name VPinMAME gave it (VPMAlias.txt, old name): the PinMAME plugin
      // of VPX only reads the table's pinmame\alias.txt, next to pinmame\roms.
      if (plan.romAliases?.length) {
        let text = readTableAliases(plan.folder).text;
        for (const a of plan.romAliases) text = withAlias(text, a.alias, a.rom, IMPORTED_ALIAS_COMMENT);
        fs.mkdirSync(path.dirname(tableAliasFile(plan.folder)), { recursive: true });
        writeFileAtomic(tableAliasFile(plan.folder), text);
      }
      // The .info comes last: a table whose .info is there was installed whole (importjournal.ts).
      writeFileAtomic(plan.infoFile, JSON.stringify(plan.info, null, 2) + '\n');
      for (const src of plan.infoSources) {
        if (src.mode === 'move' && fs.existsSync(src.from) && !samePath(src.from, plan.infoFile)) moveToTrash(src.from, ctx);
      }
      for (const step of [...plan.steps, ...plan.infoSources.map((s) => ({ from: s.from, mode: s.mode }))]) {
        if (step.mode !== 'move') continue;
        const root = ctx.cleanupRoots.find((r) => isInside(step.from, r));
        if (root) pruneEmptyDirs(path.dirname(step.from), root);
      }
    },
  });
  fs.mkdirSync(plan.folder, { recursive: true });
  return actions;
}

/** Copy (linked or not) or move of an element of the import. */
function transferOp(mode: 'move' | 'copy', from: string, to: string, link?: boolean): FileOp {
  return mode === 'copy' && link ? { op: 'copy', from, to, link: true } : { op: mode, from, to };
}

/** Once the pack is in place: removal of the useless files, then the option kept, copied as its .bat would do. */
function packOps(dir: string, pack: PackPlan): FileOp[] {
  const v = pack.choice.chosen;
  return [
    ...pack.junk.map((j) => ({ op: 'delete' as const, path: path.join(dir, j) })),
    ...(v?.copies ?? []).map((c) => ({ op: 'copy' as const, from: path.join(dir, c.from), to: path.join(dir, c.to) })),
    ...(v?.deletes ?? []).map((d) => ({ op: 'trash' as const, path: path.join(dir, d) })),
    ...pack.renames.map((r) => ({ op: 'move' as const, from: path.join(dir, r.from), to: path.join(dir, r.to) })),
  ];
}

type AddStep = (item: Item, target: string, from?: string) => ImportStep | undefined;

/** Folder name a pack takes in pupvideos: the one the script asks for, otherwise its own (planPack). */
function packName(item: Item, game: Game): string {
  const origin = packOrigin(item);
  return game.pupNames.find((n) => n.toLowerCase() === origin.toLowerCase()) ?? game.pupNames[0] ?? origin;
}

function samePackName(a: Item, b: Item, game: Game): boolean {
  return packName(a, game).toLowerCase() === packName(b, game).toLowerCase();
}

/**
 * Pack of the game among several (a creator's archive, a pack and its light version): the one
 * named as the script asks, then the heaviest (packWeight), then the first found.
 */
function bestPack(packs: Item[], game: Game): Item | undefined {
  if (packs.length < 2) return packs[0];
  const named = (i: Item) => game.pupNames.some((n) => n.toLowerCase() === packOrigin(i).toLowerCase());
  // A folder without any file never wins over one that has some, even under the name the script gives.
  const score = (i: Item) => (dirHasFiles(i.path) ? (named(i) ? 1000 : 0) + packWeight(i.path) : -1);
  return packs.reduce((best, i) => (score(i) > score(best) ? i : best));
}

/**
 * Stores a display variant in `target`: the folder whole, or, when the creator put parts of the
 * table in it (a backglass: variantForeignFolders), everything but those, read on their own.
 */
function addVariant(add: AddStep, v: Item, target: string): ImportStep | undefined {
  const foreign = variantForeignFolders(v.path).map((n) => n.toLowerCase());
  if (!foreign.length) return add(v, target);
  let first: ImportStep | undefined;
  for (const d of fs.readdirSync(v.path, { withFileTypes: true })) {
    if (foreign.includes(d.name.toLowerCase()) || isJunkName(d.name)) continue;
    const step = add({ ...v, path: path.join(v.path, d.name), isDir: d.isDirectory() }, path.join(target, d.name));
    first ??= step;
  }
  return first;
}

/** Original name of a pack: the one of its real root, or of the archive that contained only it. */
function packOrigin(item: Item): string {
  const root = findPackRoot(item.path) ?? item.path;
  return item.name && samePath(root, item.path) ? item.name : path.basename(root);
}

/**
 * Stores a PuP-Pack in pupvideos\<expected name>: name read in the script (B2SInit,
 * then the ROM), nesting flattened, useless files removed, option chosen
 * by default from the cabinet or taken over from the previous installation.
 */
function planPack(item: Item, game: Game, opts: PlanOptions, info: TableInfoFile, add: AddStep, outer: Item[] = []): void {
  const root = findPackRoot(item.path) ?? item.path;
  const origin = packOrigin(item);
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const expected = game.pupNames;
  const name = expected.find((n) => same(n, origin)) ?? expected[0] ?? origin;
  // A disabled pack stays so: its update is stored with it, never in pupvideos.
  const disabled = disabledPacks(game.folder).some((f) => same(f, name));
  const home = disabled ? PUP_DISABLED_FOLDER : PUP_FOLDER;
  const pupvideos = path.join(game.folder, home);
  const existing = listSafe(pupvideos).find((f) => same(f, name));
  const step = add(item, path.join(home, name), root);
  if (!step) return;
  const analysis = analysePack(root);
  // Display variants shipped next to the pack: in its Options folder, offered like its own
  // options (installed, optionFolders finds them there).
  const offered = outerVariants(root, analysis.variants, outer);
  for (const v of outer) {
    if (!addVariant(add, v, path.join(home, name, 'Options', path.basename(v.path)))) continue;
    const variant = offered.get(v);
    if (variant) analysis.variants.push(variant);
  }
  const key = step.to.toLowerCase();
  const picked = opts.pupChoices?.get(key);
  const remembered = existing ? pupMemory(info, name)?.option : undefined;
  // An option that leaves the backglass to the .directb2s ("B2S Users") only applies if the table has one.
  const tableBackglass = game.others.some((i) => i.kind === 'backglass') || listSafe(game.folder).some((f) => f.toLowerCase().endsWith('.directb2s'));
  const cabinet = opts.cabinet && { ...opts.cabinet, tableBackglass };
  let choice = chooseVariant(analysis.variants, cabinet, remembered);
  const chosen = picked ? analysis.variants.find((v) => v.label === picked) : undefined;
  if (chosen) choice = { chosen, confident: true, reason: choice.reason };
  step.renamed = path.basename(step.to) !== origin;
  step.replaces = Boolean(existing);
  step.pack = {
    key,
    origin,
    name,
    nameFrom: expected.length ? 'script' : 'folder',
    expected,
    flattened: !samePath(root, item.path),
    replaces: existing ? path.join(pupvideos, existing) : undefined,
    ...(disabled ? { disabled } : {}),
    variants: analysis.variants,
    failedBats: analysis.bats.filter((b) => !b.ok),
    choice,
    decided: Boolean(chosen),
    junk: analysis.junk,
    noPupFiles: !analysis.pupFiles.length && !analysis.variants.length,
    renames: playlistRenames(root).map((r) => ({ from: r.from, to: r.to })),
  };
}

/**
 * Variants offered for the display variants shipped next to a pack, once stored in its
 * Options\<name>. One that repeats a variant of the pack (same screens.pup, same name) is
 * stored without being offered twice.
 */
function outerVariants(root: string, own: PupVariant[], outer: Item[]): Map<Item, PupVariant> {
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const screensOf = (file: string) => readTextSafe(file).replace(/\s+/g, ' ').trim();
  const seen = own.flatMap((v) => v.copies.filter((c) => same(c.to, 'screens.pup')).map((c) => screensOf(path.join(root, c.from))));
  const labels = own.map((v) => v.label);
  const offered = new Map<Item, PupVariant>();
  for (const v of outer) {
    const base = path.basename(v.path);
    const screens = listSafe(v.path).find((f) => same(f, 'screens.pup')) ?? 'screens.pup';
    const content = screensOf(path.join(v.path, screens));
    if (seen.includes(content) || labels.some((l) => same(l, base))) continue;
    seen.push(content);
    labels.push(base);
    const folder = path.join('Options', base);
    const variant = { label: base, folder, copies: [{ from: path.join(folder, screens), to: 'screens.pup' }], deletes: [] };
    offered.set(v, { ...variant, traits: traitsOf(v.path, { ...variant, copies: [{ from: screens, to: 'screens.pup' }] }) });
  }
  return offered;
}

/**
 * The game's pack, with the option the cabinet calls for, shows the scores on a FullDMD that
 * the cabinet has: the creator's "decorative" backglass (without scores) is then the right one.
 */
function scoresOnFullDmd(pack: Item | undefined, outer: Item[], cabinet: PupCabinet | undefined): boolean {
  if (!pack || !cabinet || !cabinetFullDmd(cabinet)) return false;
  const root = findPackRoot(pack.path) ?? pack.path;
  const analysis = analysePack(root);
  const variants = [...analysis.variants, ...outerVariants(root, analysis.variants, outer).values()];
  const chosen = chooseVariant(variants, cabinet).chosen;
  if (chosen) return Boolean(chosen.traits.windows?.dmd && chosen.traits.fullDmd);
  return pupWindows(analysis.screens).dmd && pupDmdRoot(analysis.screens) === 5;
}

/** A backglass the creator ships as an alternative without scores ("Backglass-decoratif"). */
const DECORATIVE_B2S = /d[ée]cor|deco\b|no[ -]?(score|dmd)|sans[ -]?(score|dmd)|without[ -]?(score|dmd)/i;

/** Folders of a track under "music" ("music\Akira"): kept, the script names them. */
function musicParents(parents: string[]): string[] {
  const at = parents.findIndex((p) => p.toLowerCase() === 'music');
  return at >= 0 ? parents.slice(at + 1) : [];
}

function uniqueNames(names: string[]): string[] {
  const out: string[] = [];
  for (const n of names) if (n && !out.some((o) => o.toLowerCase() === n.toLowerCase())) out.push(n);
  return out;
}

function isDir(p: string): boolean {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

function readTextSafe(file: string): string {
  try {
    return fs.readFileSync(file, 'latin1');
  } catch {
    return '';
  }
}

/** Pack already installed in the table's pupvideos: the one the script expects, otherwise the only one. */
function installedPackOf(game: Game): string | undefined {
  const installed = listSafe(path.join(game.folder, PUP_FOLDER)).filter((f) => isDir(path.join(game.folder, PUP_FOLDER, f)));
  return game.pupNames.map((n) => installed.find((f) => f.toLowerCase() === n.toLowerCase())).find((f) => f !== undefined) ?? (installed.length === 1 ? installed[0] : undefined);
}

function listSafe(dir: string): string[] {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
}

/** Groups in order of first appearance. */
function groupBy<T>(values: T[], key: (v: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const v of values) groups.set(key(v), [...(groups.get(key(v)) ?? []), v]);
  return [...groups.values()];
}

function countBy(values: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return counts;
}
