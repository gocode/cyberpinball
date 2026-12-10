// Ce qui compose une table, d'après l'organisation officielle « un dossier par
// table » de VPX 10.8.1 (docs/FileLayout.md) : où chaque sorte de fichier doit
// se trouver dans le dossier de la table, et ce qui est présent dans un dossier.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { t } from './i18n';
import { isPupFolderName, PUP_FOLDER } from './pupdisabled';
import { findPackRoot, holdsTable, isJunkName } from './puppack';
import { romContent } from './romzip';
import { readScriptPatchFile } from './scriptpatch';

export type FileKind =
  | 'table'
  | 'backglass'
  | 'rom'
  | 'nvram'
  | 'pinmame'
  | 'pup'
  | 'serum'
  | 'vni'
  | 'altsound'
  | 'music'
  | 'tableIni'
  | 'pov'
  | 'scriptOverride'
  | 'script'
  | 'info'
  | 'media'
  | 'dmdFolder'
  | 'user'
  | 'doc'
  | 'other'
  | 'ignored';

export const KIND_LABELS: Record<FileKind, string> = {
  get table() {
    return t('Table VPX');
  },
  backglass: 'Backglass',
  rom: 'ROM',
  get nvram() {
    return t('Sauvegarde PinMAME');
  },
  get pinmame() {
    return t('Réglages PinMAME');
  },
  get pup() {
    return t('Vidéos PuP');
  },
  get serum() {
    return t('Couleurs DMD (Serum)');
  },
  get vni() {
    return t('Couleurs DMD (VNI)');
  },
  get altsound() {
    return t('Sons alternatifs');
  },
  get music() {
    return t('Musique');
  },
  get tableIni() {
    return t('Réglages de la table');
  },
  get pov() {
    return t('Point de vue');
  },
  get scriptOverride() {
    return t('Script de remplacement');
  },
  get script() {
    return t('Script complémentaire');
  },
  get info() {
    return t('Informations');
  },
  get media() {
    return t('Médias du frontend');
  },
  get dmdFolder() {
    return t('Contenu FlexDMD / UltraDMD');
  },
  get user() {
    return t('Données enregistrées');
  },
  get doc() {
    return t('Documentation');
  },
  get other() {
    return t('Autre fichier');
  },
  get ignored() {
    return t('Ignoré');
  },
};

const DOC_EXT = new Set(['.txt', '.pdf', '.md', '.rtf', '.doc', '.docx', '.htm', '.html', '.url']);
const AUDIO_EXT = new Set(['.mp3', '.ogg', '.wav', '.flac']);
const SERUM_EXT = new Set(['.crz', '.crom', '.cromc']);
const VNI_EXT = new Set(['.vni', '.pal', '.pac']);
const DMD_ASSET_EXT = new Set(['.fnt', '.png', '.gif', '.apng', '.bmp', '.jpg']);
export const ARCHIVE_EXT = new Set(['.zip', '.7z', '.rar']);
const IGNORED_FILES = new Set(['crash.txt', 'crash.dmp', 'thumbs.db', 'desktop.ini', '.ds_store']);
const IGNORED_DIRS = new Set(['cache', '__macosx', '.git']);
/** Journaux et rapports que VPX, B2S, DOF ou PinMAME écrivent à côté d'une table : jamais repris avec elle. */
const IGNORED_EXT = new Set(['.tmp', '.log', '.dmp']);

/**
 * Une archive .zip est-elle une ROM (à ranger dans la bibliothèque) ou un paquet à
 * déballer ? Une ROM ne contient que des puces, toutes dans un même dossier : à la
 * racine, ou dans un sous-dossier (« t2_l8.zip › t2_l8 › t2_l8.rom »), qui sera
 * refaite à plat à l'import (romzip.ts).
 */
export function classifyArchive(name: string, entries: string[]): 'rom' | 'pack' {
  if (path.extname(name).toLowerCase() !== '.zip') return 'pack';
  return romContent(entries) ? 'rom' : 'pack';
}

/** Comparaison de noms insensible à la casse, aux espaces et à la ponctuation. */
export function nameKey(name: string): string {
  return name
    .replace(/^\d{6,}_/, '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/** Ce qu'il y a dans le dossier d'une table, pour la fiche. */
export interface TableInventory {
  versions: string[];
  /** Backglass que VPX chargera pour ce fichier (nommé comme la table ou comme le dossier). */
  backglass?: string;
  /** Autres .directb2s présents mais que VPX ne chargera pas. */
  strayBackglasses: string[];
  roms: string[];
  pup: string[];
  serum: string[];
  vni: string[];
  altsound: string[];
  music: number;
  tableIni: boolean;
  /** Un .vbs venu d'ailleurs remplace le script de la table. */
  scriptOverride: boolean;
  /**
   * Le .vbs est celui de Cyber Pinball (scriptpatch.ts) : le script de la table, PuP-Pack allumé
   * (`pup`), corrigé pour le core.vbs actuel (`compat`, scriptcompat.ts) ; undefined sinon.
   */
  scriptPatched?: { pup: boolean; compat: boolean };
  medias: number;
  crashReports: string[];
}

export function inventory(tableFile: string, ownFolder: boolean): TableInventory {
  const folder = path.dirname(tableFile);
  const base = path.basename(tableFile).replace(/\.vpx$/i, '');
  const files = listSafe(folder);
  const lower = (f: string) => f.toLowerCase();
  const b2s = files.filter((f) => lower(f).endsWith('.directb2s'));
  const backglass = companion(folder, base, ownFolder, '.directb2s');
  const patch = readScriptPatchFile(path.join(folder, `${base}.vbs`));
  return {
    versions: files.filter((f) => lower(f).endsWith('.vpx')),
    backglass: backglass ? path.basename(backglass) : undefined,
    strayBackglasses: ownFolder ? b2s.filter((f) => !backglass || lower(f) !== lower(path.basename(backglass))) : [],
    roms: ownFolder ? listSafe(path.join(folder, 'pinmame', 'roms')).filter((f) => lower(f).endsWith('.zip')) : [],
    pup: ownFolder ? listDirs(path.join(folder, PUP_FOLDER)) : [],
    serum: ownFolder ? listDirs(path.join(folder, 'serum')) : [],
    vni: ownFolder ? listDirs(path.join(folder, 'vni')) : [],
    altsound: ownFolder ? listDirs(path.join(folder, 'altsound')) : [],
    music: ownFolder ? countFiles(path.join(folder, 'music')) : 0,
    tableIni: fs.existsSync(path.join(folder, `${base}.ini`)),
    scriptOverride: fs.existsSync(path.join(folder, `${base}.vbs`)) && !patch,
    scriptPatched: patch ? { pup: Boolean(patch.switches.length || patch.loader || patch.capture), compat: Boolean(patch.compat?.length) } : undefined,
    medias: ownFolder ? countFiles(path.join(folder, 'medias')) : 0,
    crashReports: ownFolder ? files.filter((f) => ['crash.txt', 'crash.dmp'].includes(lower(f))) : [],
  };
}

/**
 * Fichier compagnon tel que VPX le cherche : d'abord nommé comme la table,
 * puis comme le dossier qui la contient.
 */
export function companion(folder: string, tableBase: string, ownFolder: boolean, ext: string): string | undefined {
  const candidates = [`${tableBase}${ext}`];
  if (ownFolder) candidates.push(`${path.basename(folder)}${ext}`);
  const files = listSafe(folder);
  for (const wanted of candidates) {
    const found = files.find((f) => f.toLowerCase() === wanted.toLowerCase());
    if (found) return path.join(folder, found);
  }
  return undefined;
}

/** Un .ini de POV porte « pov » dans son nom (« <table> POV.ini ») ; le .ini de la table, nommé comme elle, n'en est jamais un. */
export function isPovIniName(name: string): boolean {
  return /\.ini$/i.test(name) && /(^|[^a-z])pov([^a-z]|$)/i.test(name.replace(/\.ini$/i, ''));
}

/** Sorte d'un fichier isolé, d'après son nom et le dossier qui le contient. */
export function classifyFile(name: string, parents: string[] = []): FileKind {
  const lower = name.toLowerCase();
  const ext = path.extname(lower);
  const parent = (parents.at(-1) ?? '').toLowerCase();
  const inside = (dir: string) => parents.some((p) => p.toLowerCase() === dir);
  if (IGNORED_FILES.has(lower) || IGNORED_EXT.has(ext) || isJunkName(lower)) return 'ignored';
  if (ext === '.vpx') return 'table';
  if (ext === '.directb2s') return 'backglass';
  if (ext === '.zip') return 'rom';
  if (ext === '.nv') return 'nvram';
  if (inside('pinmame')) return 'pinmame';
  if (SERUM_EXT.has(ext)) return 'serum';
  if (VNI_EXT.has(ext)) return 'vni';
  if (ext === '.vbs') return 'script';
  // « <table> POV.ini » (POV de la communauté, VPX 10.8) : un point de vue, pas les réglages de la table (povview.ts).
  if (ext === '.ini') return isPovIniName(name) ? 'pov' : 'tableIni';
  if (ext === '.pov') return 'pov';
  if (ext === '.info') return 'info';
  if (inside('medias')) return 'media';
  if (AUDIO_EXT.has(ext) || parent === 'music') return 'music';
  if (DOC_EXT.has(ext)) return 'doc';
  return 'other';
}

/**
 * Sorte d'un dossier qu'on range d'un seul bloc, ou undefined s'il faut regarder dedans.
 * dmdFolders : dossiers DMD que les scripts des tables chargent (ProjectFolder).
 */
export function classifyDir(name: string, dir: string, parents: string[] = [], dmdFolders: string[] = []): FileKind | undefined {
  const lower = name.toLowerCase();
  const parent = (parents.at(-1) ?? '').toLowerCase();
  if (IGNORED_DIRS.has(lower)) return 'ignored';
  if (isPupFolderName(parent)) return 'pup';
  if (parent === 'altsound') return 'altsound';
  if (parent === 'serum') return 'serum';
  if (parent === 'vni') return 'vni';
  // VPinMAME\altcolor\<rom> : les couleurs d'une ROM, Serum (.cRZ) ou PIN2DMD (.pal, .vni).
  if (parent === 'altcolor') {
    const inside = listSafe(dir).map((f) => path.extname(f).toLowerCase());
    if (inside.some((e) => SERUM_EXT.has(e))) return 'serum';
    if (inside.some((e) => VNI_EXT.has(e))) return 'vni';
  }
  if (lower === 'music' || parent === 'music') return 'music';
  if (lower === 'medias') return 'media';
  if (lower === 'scripts') return 'script';
  if (lower === 'user') return 'user';
  if (lower.endsWith('.ultradmd') || lower.endsWith('.flexdmd')) return 'dmdFolder';
  if (dmdFolders.some((d) => d.toLowerCase() === lower)) return 'dmdFolder';
  const files = listSafe(dir).map((f) => f.toLowerCase());
  // Dossier FlexDMD sans extension (« TheGooniesDMD ») : images et polices bitmap.
  if (lower.endsWith('dmd') && files.some((f) => DMD_ASSET_EXT.has(path.extname(f)))) return 'dmdFolder';
  // PuP-Pack : .pup à la racine, options seules, ou pack imbriqué (« rom\rom »). Jamais le
  // dossier d'une table (« Pack 2D\Tables\x.vpx ») : son pack est plus bas, dans pupvideos\.
  if (!holdsTable(dir) && findPackRoot(dir, 2)) return 'pup';
  if (files.some((f) => ['altsound.csv', 'g-sound.csv'].includes(f))) return 'altsound';
  return undefined;
}

function listSafe(dir: string): string[] {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
}

function listDirs(dir: string): string[] {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
  } catch {
    return [];
  }
}

function countFiles(dir: string): number {
  try {
    return fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((d) => d.isFile()).length;
  } catch {
    return 0;
  }
}
