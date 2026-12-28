// Version par défaut de chaque mode dans un groupe de versions d'un même jeu (gameversions.ts) : une version pour
// la réalité virtuelle, une pour les écrans (une table VR seule, et la même en 2D, non hybride). La roue montre
// toujours la version des écrans (la version par défaut) ; au lancement, une partie en VR prend la version choisie
// pour la VR. Sans choix pour la VR, la version par défaut reste celle de tous les modes.
//
// Le choix se garde dans le .info du dossier (CyberPinball.vrVersion, nom du .vpx en minuscules), à côté de
// CyberPinball.defaultVersion ; les autres champs sont conservés.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { gameGroupOf, gameVersionsInfoFile } from './gameversions';
import { readInfo, type TableEntry } from './tables';

/** La version choisie pour la VR dans un dossier : nom du .vpx en minuscules. */
export function chosenVrVersion(folder: string): string | undefined {
  const own = (readInfo(gameVersionsInfoFile(folder)).CyberPinball as { vrVersion?: unknown } | undefined)?.vrVersion;
  return typeof own === 'string' && own ? own.toLowerCase() : undefined;
}

/** Choisit la version de la VR d'un dossier, ou la retire (`undefined`) ; les autres champs du .info sont gardés. */
export function setVrVersion(folder: string, tableFile: string | undefined): void {
  const infoFile = gameVersionsInfoFile(folder);
  const info = readInfo(infoFile);
  const own: Record<string, unknown> = { ...(info.CyberPinball as Record<string, unknown> | undefined) };
  if (tableFile) own.vrVersion = path.basename(tableFile).toLowerCase();
  else delete own.vrVersion;
  if (Object.keys(own).length) info.CyberPinball = own;
  else delete info.CyberPinball;
  if (!tableFile && !fs.existsSync(infoFile)) return;
  writeFileAtomic(infoFile, JSON.stringify(info, null, 2) + '\n');
}

/** La version choisie pour la VR parmi celles du jeu de cette table (jamais l'autre jeu d'un dossier). */
export function vrVersionOf(table: Pick<TableEntry, 'file' | 'folder'>, all: readonly TableEntry[]): TableEntry | undefined {
  const group = gameGroupOf(table, all);
  const wanted = group ? chosenVrVersion(table.folder) : undefined;
  return wanted ? group!.members.find((m) => path.basename(m.file).toLowerCase() === wanted) : undefined;
}

/**
 * La table à lancer pour ce mode. Une partie en VR depuis la roue (la version des écrans) prend la version choisie
 * pour la VR ; une version lancée exprès (« Lancer cette version ») n'est jamais remplacée.
 */
export function versionForMode<T extends TableEntry>(table: T, all: readonly T[], vr: boolean): T {
  if (!vr) return table;
  const group = gameGroupOf(table, all);
  if (!group || group.members[0]!.file !== table.file) return table;
  const wanted = vrVersionOf(table, all);
  return (wanted && wanted.file !== table.file ? (all.find((a) => a.file === wanted.file) as T | undefined) : undefined) ?? table;
}
