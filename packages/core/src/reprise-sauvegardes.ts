// Reprise des sauvegardes restées dans l'installation d'origine d'une table (PinUP Popper, PinballY, dossier de VPX).
//
// Avant 0.2.5, une table reprise d'une autre installation pouvait se jouer avec le VPX de celle-ci (« Autres versions
// de VPX »). Ce VPX écrivait chez lui : la mémoire de la ROM (records, réglages du jeu) dans le dossier nvram de son
// VPinMAME, et ce que le script garde (SaveValue : options, tableau d'honneur) dans son VPReg.stg commun à toutes ses
// tables. Depuis, une table de la même série se joue avec le VPX de Cyber Pinball (autres-vpx.ts), qui lit les siens :
// sans reprise, le joueur retrouverait ses records d'avant ces parties.
//
// Une passe, une seule fois par borne (fichier d'état dans les données), sur les tables VPX qui jouent avec notre VPX
// et dont l'installation d'origine est retrouvée. La plus récente des deux sauvegardes l'emporte :
// - nvram : <rom>.nv d'origine recopié s'il est plus récent que le nôtre (date du fichier) ; jamais quand c'est le
//   même fichier (lien physique posé à l'ajout) ;
// - VPReg.stg : fusion stockage par stockage, jamais le fichier entier. Celui d'origine est commun à toutes les tables
//   de l'autre installation ; le nôtre est à la table (highscores.ts). Seuls les stockages que le script emploie sont
//   pris, et seulement ceux que Windows a datés après la dernière écriture du nôtre (il date chaque stockage écrit ;
//   la date du fichier commun, elle, change à chaque partie de n'importe quelle table). Nos autres stockages restent.
// Avant de remplacer un fichier, l'ancien est gardé à côté (« .avant-reprise »). Une ligne au journal par fichier
// recopié, puis le total.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { vpxChoiceOf } from './autres-vpx';
import { writeCompoundFile, type CfbStorage } from './cfbwrite';
import { scriptFacts } from './doctor';
import { vpRegFile } from './highscores';
import { readVpRegStorages, vpRegStorageNames } from './vpreg';
import { readVpxScript } from './vpxinfo';

/** Fichier d'état, dans le dossier des données : la passe a eu lieu sur cette borne. */
export const SAVES_RECOVERY_FILE = 'reprise-sauvegardes.json';

/** Suffixe de la copie de l'ancien fichier, gardée à côté avant d'être remplacé. */
export const SAVES_BACKUP_SUFFIX = '.avant-reprise';

export interface SavesTable {
  id: string;
  /** Le .vpx de la table. */
  file: string;
  folder: string;
  info: { [key: string]: unknown };
}

/** Ce que l'installation d'origine d'une table garde pour elle. */
export interface OriginSaves {
  /** « PinUPSystem » : pour le journal. */
  from: string;
  /** Dossiers nvram de son VPinMAME. */
  nvramDirs: string[];
  /** Son VPReg.stg commun (<VPX>\User\VPReg.stg). */
  vpRegFiles: string[];
  /** Jeu que son VPinMAME charge pour ce nom de ROM (VPMAlias.txt) ; undefined : le même. */
  romAlias?(rom: string): string | undefined;
}

export interface SavesDeps {
  dataDir: string;
  /** L'installation d'origine de cette table (retrouvée comme à l'ajout) ; undefined : table pas reprise, ou introuvable. */
  findOrigin(tableFile: string): OriginSaves | undefined;
  /** Dossier PinMAME où la table garde sa mémoire avec notre VPX (tablePinmameDir) ; undefined : aucun. */
  pinmameDir(folder: string): string | undefined;
  /** Le script de la table ; par défaut son .vbs, sinon celui du .vpx. */
  script?(tableFile: string): string | undefined;
  log(line: string): void;
  now?(): string;
}

export interface SavesRecord {
  at: string;
  /** Tables dont l'installation d'origine a été retrouvée. */
  tables: number;
  /** Fichiers recopiés. */
  files: number;
}

/** La passe déjà faite sur cette borne, ou undefined. */
export function savesRecoveryOf(dataDir: string): SavesRecord | undefined {
  try {
    // lecture entière : petit fichier d'état
    const raw = JSON.parse(fs.readFileSync(path.join(dataDir, SAVES_RECOVERY_FILE), 'utf8')) as Partial<SavesRecord>;
    return typeof raw.at === 'string' ? { at: raw.at, tables: Number(raw.tables) || 0, files: Number(raw.files) || 0 } : undefined;
  } catch {
    return undefined;
  }
}

function statOf(file: string): fs.Stats | undefined {
  try {
    return fs.statSync(file);
  } catch {
    return undefined;
  }
}

function defaultScript(tableFile: string): string | undefined {
  try {
    // lecture entière : script de table, quelques centaines de Ko au plus
    return fs.readFileSync(tableFile.replace(/\.vpx$/i, '.vbs'), 'latin1');
  } catch {
    return readVpxScript(tableFile);
  }
}

/** L'ancien fichier gardé à côté, puis le nouveau contenu, chacun d'une écriture qu'une coupure ne tronque pas. */
export function replaceKeepingOld(file: string, data: Buffer): void {
  if (statOf(file)) {
    // lecture entière : sauvegarde de ROM ou VPReg.stg d'une table, quelques Ko
    writeFileAtomic(file + SAVES_BACKUP_SUFFIX, fs.readFileSync(file));
  } else fs.mkdirSync(path.dirname(file), { recursive: true });
  writeFileAtomic(file, data);
}

/** nvram de la table : le <rom>.nv d'origine quand il est plus récent que le nôtre. Rend le nombre de fichiers recopiés. */
function recoverNvram(table: SavesTable, origin: OriginSaves, roms: string[], deps: SavesDeps): number {
  const own = deps.pinmameDir(table.folder);
  if (!own) return 0;
  let copied = 0;
  for (const rom of roms) {
    // La mémoire est au nom du jeu que VPinMAME charge (l'alias d'abord), sinon au nom du script.
    const names = [...new Set([origin.romAlias?.(rom), rom].filter((n): n is string => Boolean(n)))];
    const source = names.flatMap((n) => origin.nvramDirs.map((d) => path.join(d, `${n}.nv`))).find((f) => statOf(f)?.isFile());
    if (!source) continue;
    const from = statOf(source)!;
    const target = path.join(own, 'nvram', path.basename(source));
    const mine = statOf(target);
    // Le même fichier (lien physique de l'ajout) : rien à reprendre.
    if (mine && mine.ino && mine.ino === from.ino && mine.dev === from.dev) continue;
    if (mine && from.mtimeMs <= mine.mtimeMs) continue;
    // lecture entière : sauvegarde de ROM, quelques Ko
    replaceKeepingOld(target, fs.readFileSync(source));
    // La date de la sauvegarde reste celle de la partie qui l'a écrite.
    fs.utimesSync(target, from.atime, from.mtime);
    copied++;
    deps.log(`Reprise des sauvegardes (${table.id}) : mémoire de la ROM ${path.basename(source)} recopiée de ${origin.from}, plus récente que celle de Cyber Pinball${mine ? ` (l'ancienne gardée en ${path.basename(target)}${SAVES_BACKUP_SUFFIX})` : ''}.`); // i18n-ignore : journal
  }
  return copied;
}

/**
 * Fusionne dans `target` les stockages de VPReg.stg d'origine (`names`) que Windows a datés après la dernière écriture
 * de `target` ; l'ancien fichier est gardé à côté. Rend les stockages repris (vide : rien n'a changé) et si `target`
 * existait. undefined : `target` est illisible, jamais remplacé à l'aveugle.
 */
export function mergeVpRegFiles(target: string, originFiles: string[], names: string[]): { taken: string[]; hadTarget: boolean } | undefined {
  const mine = statOf(target);
  const ours = mine ? readVpRegStorages(target) : [];
  if (!ours) return undefined;
  const taken = new Map<string, CfbStorage>();
  for (const file of originFiles) {
    for (const s of readVpRegStorages(file, names) ?? []) {
      const key = s.name.toLowerCase();
      // Sans date, rien ne dit qu'il est plus récent.
      if (!s.modified) continue;
      const have = ours.some((o) => o.name.toLowerCase() === key) ? mine!.mtimeMs : 0;
      if (s.modified <= have) continue;
      const before = taken.get(key);
      if (!before || s.modified > before.modified!) taken.set(key, s);
    }
  }
  if (!taken.size) return { taken: [], hadTarget: Boolean(mine) };
  const merged = [...ours.filter((o) => !taken.has(o.name.toLowerCase())), ...taken.values()];
  replaceKeepingOld(target, writeCompoundFile({ storages: merged }));
  return { taken: [...taken.values()].map((s) => s.name), hadTarget: Boolean(mine) };
}

/** VPReg.stg de la table : ses stockages datés d'après la dernière écriture du nôtre. Rend 1 si le fichier a été réécrit. */
function recoverVpReg(table: SavesTable, origin: OriginSaves, script: string, deps: SavesDeps): number {
  const names = vpRegStorageNames(script);
  if (!names.length) return 0;
  const done = mergeVpRegFiles(vpRegFile(table), origin.vpRegFiles, names);
  if (!done?.taken.length) return 0;
  const list = done.taken.map((n) => `« ${n} »`).join(', ');
  deps.log(`Reprise des sauvegardes (${table.id}) : VPReg.stg, ${list} repris de ${origin.from}, plus récent que celui de Cyber Pinball${done.hadTarget ? ` (l'ancien gardé en VPReg.stg${SAVES_BACKUP_SUFFIX})` : ''}.`); // i18n-ignore : journal
  return 1;
}

/**
 * La passe de reprise, une fois par borne. Rend ce qui a été fait ; undefined quand elle a déjà eu lieu.
 * Ne porte que sur les tables VPX qui jouent avec notre VPX (aucun autre VPX choisi dans leur .info).
 */
export function recoverOtherSaves(tables: SavesTable[], deps: SavesDeps): SavesRecord | undefined {
  if (savesRecoveryOf(deps.dataDir)) return undefined;
  const record: SavesRecord = { at: deps.now?.() ?? new Date().toISOString(), tables: 0, files: 0 };
  for (const table of tables) {
    if (!/\.vpx$/i.test(table.file) || vpxChoiceOf(table.info, table.file)) continue;
    try {
      const origin = deps.findOrigin(table.file);
      if (!origin) continue;
      record.tables++;
      const script = (deps.script ?? defaultScript)(table.file);
      if (!script) continue;
      const facts = scriptFacts(script);
      record.files += recoverNvram(table, origin, facts.usesPinmame ? facts.roms : [], deps) + recoverVpReg(table, origin, script, deps);
    } catch (error) {
      deps.log(`Reprise des sauvegardes (${table.id}) : impossible (${(error as Error).message}).`); // i18n-ignore : journal
    }
  }
  deps.log(
    record.files
      ? `Reprise des sauvegardes : ${record.files} fichier${record.files > 1 ? 's' : ''} recopié${record.files > 1 ? 's' : ''} depuis les installations d'origine (${record.tables} table${record.tables > 1 ? 's' : ''} reprise${record.tables > 1 ? 's' : ''} vue${record.tables > 1 ? 's' : ''}).` // i18n-ignore : journal
      : `Reprise des sauvegardes : rien de plus récent dans les installations d'origine (${record.tables} table${record.tables > 1 ? 's' : ''} reprise${record.tables > 1 ? 's' : ''} vue${record.tables > 1 ? 's' : ''}).`, // i18n-ignore : journal
  );
  fs.mkdirSync(deps.dataDir, { recursive: true });
  writeFileAtomic(path.join(deps.dataDir, SAVES_RECOVERY_FILE), JSON.stringify(record, null, 2) + '\n');
  return record;
}
