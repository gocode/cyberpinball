/**
 * Patch d'un PuP-Pack déjà installé (traduction, vidéos refaites) : une archive sans screens.pup
 * dont un dossier porte le nom du pack (« BigTrouble\… »), ou dont les sous-dossiers sont ceux du pack.
 * Il se fond dans pupvideos\<pack>, arborescence comprise, en remplaçant les fichiers du même nom.
 * Avant, ses vidéos partaient à plat à la racine de la table et le pack restait en anglais.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { findPackRoot, isJunkName } from './puppack';
import { PUP_DISABLED_FOLDER, PUP_FOLDER } from './pupdisabled';

export interface InstalledPack {
  /** Nom du dossier du pack (« BigTrouble »). */
  name: string;
  /** pupvideos, ou le dossier des packs désactivés. */
  home: string;
  /** Chemins relatifs des fichiers du pack, en minuscules (« backglass\intro.mp4 »). */
  files: Set<string>;
  /** Chemins relatifs de ses dossiers, en minuscules. */
  dirs: Set<string>;
}

/** Packs installés dans le dossier d'une table, actifs puis désactivés. */
export function installedPacks(folder: string): InstalledPack[] {
  const packs: InstalledPack[] = [];
  for (const home of [PUP_FOLDER, PUP_DISABLED_FOLDER]) {
    for (const d of dirents(path.join(folder, home))) {
      if (!d.isDirectory() || isJunkName(d.name)) continue;
      // Le pack actif l'emporte sur une copie désactivée du même nom.
      if (packs.some((p) => p.name.toLowerCase() === d.name.toLowerCase())) continue;
      const { files, dirs } = tree(path.join(folder, home, d.name));
      packs.push({ name: d.name, home, files, dirs });
    }
  }
  return packs;
}

/**
 * Pack installé que le dossier `dir` vient compléter, ou undefined.
 * Un pack complet (screens.pup) n'est pas un patch : il remplace l'ancien, comme avant.
 * name : nom du dossier, ou de l'archive déballée. byLayout : sans le nom du pack, le dossier est reconnu à ses sous-dossiers, tous présents
 * dans le pack, et à au moins un fichier qui y est déjà (réservé à la racine d'une archive).
 */
export function patchedPack(dir: string, packs: InstalledPack[], { name = path.basename(dir), byLayout = false }: { name?: string; byLayout?: boolean } = {}): InstalledPack | undefined {
  if (!packs.length || findPackRoot(dir, 2)) return undefined;
  const top = dirents(dir).filter((d) => !isJunkName(d.name));
  if (top.some((d) => d.isFile() && /\.vpx$/i.test(d.name))) return undefined;
  const named = packs.find((p) => p.name.toLowerCase() === name.toLowerCase());
  if (named) return named;
  if (!byLayout) return undefined;
  const subs = top.filter((d) => d.isDirectory()).map((d) => d.name.toLowerCase());
  if (!subs.length) return undefined;
  const { files } = tree(dir);
  const fits = packs.filter((p) => subs.every((s) => p.dirs.has(s)) && [...files].some((f) => p.files.has(f)));
  return fits.length === 1 ? fits[0] : undefined;
}

function tree(root: string): { files: Set<string>; dirs: Set<string> } {
  const files = new Set<string>();
  const dirs = new Set<string>();
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(root, { recursive: true, withFileTypes: true });
  } catch {
    // Dossier illisible : rien de reconnu.
  }
  for (const e of entries) {
    const rel = path.relative(root, path.join(e.parentPath, e.name)).toLowerCase();
    (e.isDirectory() ? dirs : files).add(rel);
  }
  return { files, dirs };
}

function dirents(dir: string): fs.Dirent[] {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}
