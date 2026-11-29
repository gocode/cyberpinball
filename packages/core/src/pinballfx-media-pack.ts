// Pack communautaire des médias de Pinball FX (2023) pour LaunchBox (29/11/2026) : la seule source
// connue d'images de fronton pour presque toutes les tables (Zen n'en fournit aucune, la base VPS et
// VPUniverse n'en ont pas). Il faut un compte sur le forum de LaunchBox : Cyber Pinball ouvre la page,
// le joueur se connecte et télécharge lui-même, puis Cyber Pinball repère le zip (Téléchargements, ou
// choisi à la main) et n'en tire que les images de fronton, rangées comme fronton des tables du
// front-end qui n'en ont pas (app/src/pinballfx-pack.ts). Rien n'est remplacé.
//
// Ici : reconnaître le zip, et dans sa liste de fichiers, l'image de fronton de chaque table, par son
// numéro de table (« Table_33.png », nom du mode borne du jeu) ou par son titre.

import * as fs from 'node:fs';
import * as path from 'node:path';
import * as zlib from 'node:zlib';
import { readRange } from './boundedread';
import { placeMissingMedia, scanTableMedias } from './medias';
import { readZipEntries, type ZipEntry } from './romzip';
import type { TableEntry } from './tables';

/** Page du pack sur le forum de LaunchBox (compte obligatoire pour télécharger). */
export const PINBALLFX_PACK_PAGE = 'https://forums.launchbox-app.com/files/file/4407-zen-pinball-fx-steam-2023-media-pack-updated-as-of-may-16-2024-released-tables/';
/** Nom affiché du pack. */
export const PINBALLFX_PACK_TITLE = 'Zen Pinball FX (Steam 2023) Media Pack';
/** Origine notée dans le .info des frontons tirés du pack. */
export const PINBALLFX_PACK_ORIGIN = 'LaunchBox, Zen Pinball FX Media Pack';

/** Plus grosse image de fronton lue dans le pack (un PNG 1920 × 1080 pèse quelques Mo). */
export const PACK_IMAGE_MAX = 64 * 1024 * 1024;
/** Plus gros zip imbriqué lu (Cabinet.zip). */
export const PACK_NESTED_MAX = 2 * 1024 * 1024 * 1024;

/** Sorte d'image de fronton, de la plus sûre à la moins sûre. */
export type PackImageKind = 'cabinet' | 'backglass' | 'game-title';

export interface PackImage {
  /** Nom du fichier dans le zip (ou dans le zip imbriqué `nested`). */
  entry: string;
  /** Zip imbriqué qui le contient (« …/Cabinet.zip »), absent s'il est à même le pack. */
  nested?: string;
  tableId: number;
  kind: PackImageKind;
}

/** Les zips de `dir` qui ressemblent au pack (nom avec « pinball » et « fx » ou « zen »), les plus récents d'abord. */
export function pinballFxPackCandidates(dir: string): string[] {
  let names: string[];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return [];
  }
  return names
    .filter((n) => /\.zip$/i.test(n) && /pinball/i.test(n) && /fx|zen/i.test(n))
    .map((n) => path.join(dir, n))
    .map((file) => ({ file, at: statTime(file) }))
    .filter((x) => x.at > 0)
    .sort((a, b) => b.at - a.at)
    .map((x) => x.file);
}

function statTime(file: string): number {
  try {
    const s = fs.statSync(file);
    return s.isFile() ? s.mtimeMs : 0;
  } catch {
    return 0;
  }
}

/** Titre ramené à ses lettres et chiffres, sans accent ni article, pour comparer des noms de fichier. */
export function packTitleKey(title: string): string {
  return title
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(the|a|an)\b/g, ' ')
    .replace(/\s+/g, '');
}

/** Clé du titre d'un fichier d'image : sans dossier, extension, numéro LaunchBox (« -01 »), ni préfixe du jeu. */
function fileTitleKey(entry: string): string {
  const base = path.posix.basename(entry).replace(/\.[^.]+$/, '');
  const title = base
    .replace(/[-_ ]\d{1,2}$/, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/^(zen\s+)?pinball\s*fx\s*(\(?2023\)?)?\s*[-:_]?\s*/i, '');
  return packTitleKey(title);
}

/** Sorte d'image d'après son dossier dans le pack ; undefined : pas une image de fronton. */
function kindOf(entry: string, nested: boolean): PackImageKind | undefined {
  if (!/\.png$/i.test(entry)) return undefined;
  if (/(^|\/)Table_\d+\.png$/i.test(entry)) return 'cabinet';
  const dirs = path.posix.dirname(entry).toLowerCase();
  if (nested || /backglass|cabinet/.test(dirs)) return 'backglass';
  if (/game ?title/.test(dirs)) return 'game-title';
  return undefined;
}

const KIND_RANK: Record<PackImageKind, number> = { cabinet: 0, backglass: 1, 'game-title': 2 };

/**
 * Les images de fronton du pack, une par table (la plus sûre : numéro de table, puis « Backglass »,
 * puis « Game Title ») ; `nested` : nom du zip imbriqué qui contient ces entrées. Une image dont le
 * titre ne désigne aucune table, ou en désigne plusieurs, est laissée.
 */
export function planPinballFxPack(entries: readonly string[], tables: readonly { id: number; title: string }[], nested?: string): PackImage[] {
  const byKey = new Map<string, number[]>();
  for (const table of tables) {
    const key = packTitleKey(table.title);
    byKey.set(key, [...(byKey.get(key) ?? []), table.id]);
  }
  const ids = new Set(tables.map((x) => x.id));
  const best = new Map<number, PackImage>();
  for (const entry of entries) {
    const kind = kindOf(entry, Boolean(nested));
    if (!kind) continue;
    let tableId: number | undefined;
    const numbered = /(?:^|\/)Table_(\d+)\.png$/i.exec(entry);
    if (numbered) tableId = Number(numbered[1]);
    else {
      const found = byKey.get(fileTitleKey(entry));
      if (found?.length === 1) tableId = found[0];
    }
    if (tableId === undefined || !ids.has(tableId)) continue;
    const image: PackImage = { entry, tableId, kind, ...(nested ? { nested } : {}) };
    const had = best.get(tableId);
    // À sorte égale, le premier numéro (« -01 ») : l'image principale de LaunchBox.
    if (!had || KIND_RANK[kind] < KIND_RANK[had.kind] || (kind === had.kind && entry.localeCompare(had.entry, 'en', { numeric: true }) < 0)) best.set(tableId, image);
  }
  return [...best.values()].sort((a, b) => a.tableId - b.tableId);
}

/** Zips imbriqués du pack qui peuvent contenir des frontons (« Cabinet.zip », « … Backglass….zip »). */
export function packNestedZips(entries: readonly string[]): string[] {
  return entries.filter((e) => /\.zip$/i.test(e) && /cabinet|backglass/i.test(path.posix.basename(e)));
}

/** Contenu d'un fichier d'un zip (stocké ou deflate), borné à `max` octets. */
export function readZipEntryData(file: string, entry: ZipEntry, max: number): Buffer {
  if (entry.size > max || entry.compressedSize > max) throw new Error(`${entry.name}: ${entry.size} > ${max}`); // i18n-ignore : erreur interne, rattrapée par l'appelant
  const header = readRange(file, entry.offset, 30);
  if (header.length < 30 || header.readUInt32LE(0) !== 0x04034b50) throw new Error(`${entry.name}: bad header`); // i18n-ignore : zip abîmé, rattrapé par l'appelant
  const body = readRange(file, entry.offset + 30 + header.readUInt16LE(26) + header.readUInt16LE(28), entry.compressedSize);
  if (entry.method === 0) return body;
  if (entry.method === 8) return zlib.inflateRawSync(body);
  throw new Error(`${entry.name}: method ${entry.method}`); // i18n-ignore : compression non prise en charge, rattrapée par l'appelant
}

/** Copie un fichier d'un zip (même très gros) vers `to`, par morceaux, sans tout charger en mémoire. */
export function extractZipEntryTo(file: string, entry: ZipEntry, to: string, max: number): void {
  if (entry.size > max) throw new Error(`${entry.name}: ${entry.size} > ${max}`); // i18n-ignore : erreur interne
  const header = readRange(file, entry.offset, 30);
  if (header.length < 30 || header.readUInt32LE(0) !== 0x04034b50) throw new Error(`${entry.name}: bad header`); // i18n-ignore : zip abîmé
  const start = entry.offset + 30 + header.readUInt16LE(26) + header.readUInt16LE(28);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  const fd = fs.openSync(file, 'r');
  const out = fs.openSync(to, 'w');
  try {
    const chunk = 8 * 1024 * 1024;
    const buffer = Buffer.alloc(chunk);
    if (entry.method === 0) {
      for (let done = 0; done < entry.compressedSize; ) {
        const n = fs.readSync(fd, buffer, 0, Math.min(chunk, entry.compressedSize - done), start + done);
        if (n <= 0) throw new Error(`${entry.name}: truncated`); // i18n-ignore : zip tronqué
        fs.writeSync(out, buffer, 0, n);
        done += n;
      }
    } else if (entry.method === 8) {
      // Un Cabinet.zip compressé dans le pack : rare (une archive se compresse mal), lu d'un bloc borné.
      fs.writeSync(out, readZipEntryData(file, entry, max));
    } else throw new Error(`${entry.name}: method ${entry.method}`); // i18n-ignore : compression non prise en charge
  } finally {
    fs.closeSync(out);
    fs.closeSync(fd);
  }
}

/** Liste des fichiers d'un zip, ou undefined s'il n'est pas lisible (réexportée pour l'appli). */
export function packEntries(file: string): ZipEntry[] | undefined {
  return readZipEntries(file);
}

export interface PackImportReport {
  /** Le zip n'est pas lisible, ou n'a aucune image de fronton reconnue. */
  unreadable?: boolean;
  /** Images de fronton reconnues dans le pack (une par table du catalogue). */
  found: number;
  /** Frontons rangés : titre de la table du front-end. */
  placed: string[];
  /** Tables du front-end qui avaient déjà un fronton (rien remplacé). */
  kept: number;
  /** Tables de Pinball FX du front-end sans image dans le pack. */
  missing: string[];
  /** Images illisibles. */
  failed: string[];
}

/**
 * Range les frontons du pack comme média Backglass des tables de Pinball FX du front-end qui n'en ont
 * pas (placeMissingMedia : rien n'est remplacé), source notée dans le .info. `workDir` : dossier de
 * travail, vidé à la fin (zip imbriqué, image en attente). `catalog` : numéros et titres du jeu.
 */
export function importPinballFxPack(
  zip: string,
  tables: readonly { table: TableEntry; infoFile: string; id: number }[],
  catalog: readonly { id: number; title: string }[],
  workDir: string,
): PackImportReport {
  const report: PackImportReport = { found: 0, placed: [], kept: 0, missing: [], failed: [] };
  const entries = readZipEntries(zip);
  if (!entries) return { ...report, unreadable: true };
  fs.mkdirSync(workDir, { recursive: true });
  try {
    // Les images à même le pack, puis celles des zips imbriqués (Cabinet.zip) : la plus sûre par table.
    const sources: { zip: string; entries: ZipEntry[]; plan: PackImage[] }[] = [{ zip, entries, plan: planPinballFxPack(entries.map((e) => e.name), catalog) }];
    for (const name of packNestedZips(entries.map((e) => e.name))) {
      const entry = entries.find((e) => e.name === name);
      if (!entry) continue;
      const inner = path.join(workDir, `imbrique-${sources.length}.zip`);
      try {
        extractZipEntryTo(zip, entry, inner, PACK_NESTED_MAX);
      } catch {
        report.failed.push(name);
        continue;
      }
      const innerEntries = readZipEntries(inner);
      if (innerEntries) sources.push({ zip: inner, entries: innerEntries, plan: planPinballFxPack(innerEntries.map((e) => e.name), catalog, name) });
    }
    const best = new Map<number, { image: PackImage; zip: string; entries: ZipEntry[] }>();
    for (const source of sources) {
      for (const image of source.plan) {
        const had = best.get(image.tableId);
        if (!had || KIND_RANK[image.kind] < KIND_RANK[had.image.kind]) best.set(image.tableId, { image, zip: source.zip, entries: source.entries });
      }
    }
    report.found = best.size;
    if (!best.size) return { ...report, unreadable: true };
    for (const { table, infoFile, id } of tables) {
      const pick = best.get(id);
      if (!pick) {
        report.missing.push(table.title);
        continue;
      }
      if (scanTableMedias(table).some((m) => m.type === 'Backglass')) {
        report.kept++;
        continue;
      }
      const entry = pick.entries.find((e) => e.name === pick.image.entry);
      const staged = path.join(workDir, `fronton-${id}.png`); // i18n-ignore : fichier de travail
      try {
        if (!entry) throw new Error('entry'); // i18n-ignore : interne
        const data = readZipEntryData(pick.zip, entry, PACK_IMAGE_MAX);
        if (!isPng(data)) throw new Error('not png'); // i18n-ignore : interne
        fs.writeFileSync(staged, data);
        const placed = placeMissingMedia(table, infoFile, 'Backglass', staged, { origin: PINBALLFX_PACK_ORIGIN, url: PINBALLFX_PACK_PAGE, key: pick.image.nested ? `${pick.image.nested}/${pick.image.entry}` : pick.image.entry });
        if (placed) report.placed.push(table.title);
        else report.kept++;
      } catch {
        report.failed.push(table.title);
      } finally {
        fs.rmSync(staged, { force: true });
      }
    }
    return report;
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

function isPng(data: Buffer): boolean {
  return data.length > 8 && data.readUInt32BE(0) === 0x89504e47 && data.readUInt32BE(4) === 0x0d0a1a0a;
}
