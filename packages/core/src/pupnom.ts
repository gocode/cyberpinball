/**
 * Nom et contenu d'un dossier de PuP-Pack à l'import (issue 16 de brentgl, 10/12/2026) :
 * un nom d'exemple du modèle de script ne sert jamais de dossier, et un dossier sans fichier
 * n'est ni un pack à copier ni un dossier à créer.
 */
import fs from 'node:fs';
import path from 'node:path';
import { isJunkName, isPlaceholderPackName } from './puppack';

/** Noms de dossier possibles : le nom d'exemple du modèle de script ("pup-pack_name") n'en est jamais un. */
export function packFolderNames(names: readonly string[]): string[] {
  return names.filter((n) => n && !isPlaceholderPackName(n));
}

/** Le dossier contient au moins un fichier utile (sous-dossiers compris, jusqu'à `depth` niveaux). */
export function dirHasFiles(dir: string, depth = 4): boolean {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return false;
  }
  return entries.some((d) => {
    if (isJunkName(d.name) || /^(thumbs\.db|desktop\.ini)$/i.test(d.name)) return false;
    if (d.isDirectory()) return depth > 0 && dirHasFiles(path.join(dir, d.name), depth - 1);
    return true;
  });
}
