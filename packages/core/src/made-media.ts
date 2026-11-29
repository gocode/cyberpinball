// Médias fabriqués par Cyber Pinball, faute de vrai média (29/11/2026) : le fronton d'une table de
// Pinball FX composé du logo de la table sur son plateau assombri (app/src/made-backglass.ts). Ils
// vivent à part, dans medias\fabrique\, sous le nom qu'aurait le vrai : l'inventaire des médias
// (scanTableMedias) ne lit que medias\, si bien qu'un média fabriqué compte toujours comme
// « manquant » pour toutes les recherches (VPinMediaDB, sites, pack de frontons) et ne bloque jamais
// l'arrivée d'un vrai. La résolution (resolveMedia) ne le prend qu'à défaut d'un vrai média de la
// table, avant le média commun de la borne.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { MADE_MEDIA_DIR, mediaFileName, mediaMemory, setMediaMemory, tableMediaDir, type MediaType } from './medias';
import { readInfo, type TableEntry } from './tables';

/** Version de la recette du fronton fabriqué : un fronton d'une version plus ancienne se refait. */
export const MADE_BACKGLASS_VERSION = 1;

/** Ce que le .info retient d'un média fabriqué (CyberPinball.medias.made). */
export interface MadeMediaNote {
  /** Date de fabrication (ISO). */
  date: string;
  /** Version de la recette. */
  version: number;
  /** Noms des médias de la table qui ont servi (logo, plateau), sans leur dossier. */
  from: string[];
  /** Nom du fichier fabriqué, dans medias\fabrique. */
  file: string;
}

/** Où se range le média fabriqué de ce type (toujours un PNG). */
export function madeMediaPath(table: TableEntry, type: MediaType): string {
  return path.join(tableMediaDir(table), MADE_MEDIA_DIR, mediaFileName(table, type, 'png'));
}

/** Le média fabriqué de ce type, s'il existe. */
export function findMadeMedia(table: TableEntry, type: MediaType): string | undefined {
  const file = madeMediaPath(table, type);
  return fs.existsSync(file) ? file : undefined;
}

/** Note de fabrication lue dans le .info, si le fichier est encore là. */
export function madeMediaNote(table: TableEntry, type: MediaType): MadeMediaNote | undefined {
  const made = mediaMemory(table.info).made as Partial<Record<MediaType, MadeMediaNote>> | undefined;
  const note = made?.[type];
  return note && typeof note === 'object' && findMadeMedia(table, type) ? note : undefined;
}

/** Écrit la note de fabrication dans le .info, les autres champs conservés. */
export function noteMadeMedia(infoFile: string, type: MediaType, note: MadeMediaNote): void {
  const info = readInfo(infoFile);
  const memory = mediaMemory(info);
  const made = { ...(memory.made as Record<string, unknown> | undefined), [type]: note };
  writeFileAtomic(infoFile, JSON.stringify(setMediaMemory(info, { ...memory, made }), null, 2) + '\n');
}
