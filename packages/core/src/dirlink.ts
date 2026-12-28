// Liens de dossier (jonction ou lien symbolique) : Windows et Node les rangent parmi les liens, pas parmi
// les dossiers (Dirent.isDirectory() est faux). Un joueur qui range PupVideos en lien vers PupVideos_2D ou
// PupVideos_VR (deux copies d'un pack, une par mode) avait donc une table « sans PuP-Pack » pour le médecin.
// Lecture seulement : rien ici n'écrit, ne déplace ni ne supprime, et rien ne suit un lien pour détruire.

import * as fs from 'node:fs';
import * as path from 'node:path';

/** Ce chemin est-il un lien (jonction ou lien symbolique) ? */
export function isLink(target: string): boolean {
  try {
    return fs.lstatSync(target).isSymbolicLink();
  } catch {
    return false;
  }
}

/** Un lien qui mène à un dossier existant (un lien cassé n'en est pas un). */
export function isDirectoryLink(target: string): boolean {
  try {
    return fs.lstatSync(target).isSymbolicLink() && fs.statSync(target).isDirectory();
  } catch {
    return false;
  }
}

/** Où mène ce lien, en chemin absolu ; undefined si ce n'est pas un lien. */
export function linkTarget(target: string): string | undefined {
  try {
    if (!fs.lstatSync(target).isSymbolicLink()) return undefined;
    return path.resolve(path.dirname(target), fs.readlinkSync(target));
  } catch {
    return undefined;
  }
}

/**
 * Le contenu d'un dossier, comme readdirSync(…, { withFileTypes: true }), mais un lien vers un dossier se
 * déclare dossier (isDirectory). Dossier absent ou illisible : liste vide.
 */
export function readDirentsFollowingLinks(dir: string): fs.Dirent[] {
  let list: fs.Dirent[];
  try {
    list = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return list.map((d) => {
    if (!d.isSymbolicLink() || !isDirectoryLink(path.join(dir, d.name))) return d;
    const asDirectory = Object.create(d) as fs.Dirent;
    asDirectory.isDirectory = () => true;
    return asDirectory;
  });
}
