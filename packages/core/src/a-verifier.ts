// « Vérifier plus tard » : après un grand import, le diagnostic de chaque table ne s'enchaîne plus (1 500
// tables, 1 500 écrans). Les tables encore jamais vues par le diagnostic sont gardées ici, dans une liste
// qui survit au redémarrage ; la première fois qu'on en lance une, son diagnostic passe avant la partie
// (réparations automatiques faites, arrêt seulement si une question bloque), puis elle sort de la liste.
// Une table sort aussi dès que le diagnostic l'a montrée (écran de vérification, fiche) ou qu'elle est
// supprimée. Fichier : a-verifier.json (registre des données, portée machine : la liste suit les tables).

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { readJsonFile } from './store';
import { samePath } from './fileops';

/**
 * Jusqu'à ce nombre de tables installées, le diagnostic s'enchaîne comme avant, juste après l'import ;
 * au-delà, il est proposé « avant la première partie » (par défaut) ou « maintenant, table par table ».
 */
export const DIAGNOSE_NOW_UP_TO = 3;

export interface UnverifiedEntry {
  /** Le .vpx de la table. */
  file: string;
  /** Quand elle a été importée (ISO). */
  at: string;
}

export interface UnverifiedStore {
  version: 1;
  entries: UnverifiedEntry[];
}

export function verifyFile(dataDir: string): string {
  return path.join(dataDir, 'a-verifier.json');
}

export function loadUnverified(dataDir: string): UnverifiedStore {
  try {
    const raw = readJsonFile(verifyFile(dataDir)) as Partial<UnverifiedStore> | undefined;
    const entries = Array.isArray(raw?.entries) ? raw!.entries.filter((e): e is UnverifiedEntry => Boolean(e && typeof e.file === 'string' && typeof e.at === 'string')) : [];
    return { version: 1, entries };
  } catch {
    return { version: 1, entries: [] };
  }
}

export function saveUnverified(dataDir: string, store: UnverifiedStore): void {
  writeFileAtomic(verifyFile(dataDir), JSON.stringify(store, null, 2) + '\n');
}

/** Ajoute des tables : une table déjà notée est remplacée, jamais doublée. */
export function addUnverified(store: UnverifiedStore, files: string[], now: Date): UnverifiedStore {
  const kept = store.entries.filter((e) => !files.some((f) => samePath(f, e.file)));
  return { version: 1, entries: [...kept, ...files.map((file) => ({ file, at: now.toISOString() }))] };
}

/** Retire des tables (vérifiées, ou qui ont changé de place : tous les chemins donnés). */
export function removeUnverified(store: UnverifiedStore, files: string[]): UnverifiedStore {
  return { version: 1, entries: store.entries.filter((e) => !files.some((f) => samePath(f, e.file))) };
}

export function isUnverified(store: UnverifiedStore, file: string): boolean {
  return store.entries.some((e) => samePath(e.file, file));
}

/** La liste contre le disque : une table supprimée n'attend plus rien. `gone` : ce qui en est sorti. */
export function checkUnverified(store: UnverifiedStore, exists: (file: string) => boolean = fs.existsSync): { store: UnverifiedStore; gone: UnverifiedEntry[] } {
  const gone = store.entries.filter((e) => !exists(e.file));
  return gone.length ? { store: { version: 1, entries: store.entries.filter((e) => !gone.includes(e)) }, gone } : { store, gone };
}
