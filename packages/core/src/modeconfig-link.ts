// Reprise d'une installation qui sépare déjà les modes à la main : PupVideos est un lien (jonction ou lien symbolique)
// vers PupVideos_2D ou PupVideos_VR, deux copies du pack, chacune avec ses réglages.
//
// Cyber Pinball ne touche jamais à ces dossiers : il les LIT pour en tirer l'instantané des réglages de chaque mode
// (modeconfig.ts), sans rien déplacer, écrire ni mettre à la corbeille, et ne change rien au lien. Tant que PupVideos est
// un lien, le changement de mode n'écrit pas dans le pack (une écriture suivrait le lien jusque dans la copie de l'autre
// mode) : les instantanés repris servent quand le joueur remplace le lien par un vrai dossier.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { isDirectoryLink, linkTarget, readDirentsFollowingLinks } from './dirlink';
import { captureMode, configFilesOf, modeStoreDir, optionTargetsOf, type ConfigMode } from './modeconfig';
import { analysePack, appliedOption, findPackRoot } from './puppack';

export interface PupLinkInfo {
  /** Le lien lui-même (<table>\pupvideos). */
  link: string;
  /** Où il mène aujourd'hui. */
  target: string;
  /** Le mode de la copie où il mène, d'après le nom du dossier (…_VR, …_2D). */
  current?: ConfigMode;
  /** Les copies voisines reconnues, par mode. */
  copies: Partial<Record<ConfigMode, string>>;
}

/** Le mode que dit le nom d'une copie : « PupVideos_VR », « pupvideos-2d »… */
export function modeOfCopyName(name: string): ConfigMode | undefined {
  if (/(^|[\s_.-])vr$/i.test(name)) return 'vr';
  if (/(^|[\s_.-])(2d|ecrans?|écrans?|screens?)$/i.test(name)) return 'screens';
  return undefined;
}

/**
 * Le dossier des PuP-Packs de la table est-il un lien ? Si oui : où il mène, et les copies par mode que l'on trouve à côté
 * du lien et à côté de sa cible (un dossier dont le nom finit par _VR ou _2D). Un lien cassé ou qui ne mène pas à un dossier : rien.
 */
export function detectPupLink(pupvideos: string): PupLinkInfo | undefined {
  if (!isDirectoryLink(pupvideos)) return undefined;
  const target = linkTarget(pupvideos);
  if (!target) return undefined;
  const copies: Partial<Record<ConfigMode, string>> = {};
  const look = (dir: string) => {
    for (const d of readDirentsFollowingLinks(dir)) {
      if (!d.isDirectory()) continue;
      const full = path.join(dir, d.name);
      if (full.toLowerCase() === pupvideos.toLowerCase() || !/pup/i.test(d.name)) continue;
      const mode = modeOfCopyName(d.name);
      if (mode && !copies[mode]) copies[mode] = full;
    }
  };
  look(path.dirname(pupvideos));
  look(path.dirname(target));
  const current = modeOfCopyName(path.basename(target));
  // La copie où mène le lien est celle de son mode, même si son voisinage ne la nomme pas.
  if (current && !copies[current]) copies[current] = target;
  return { link: pupvideos, target, ...(current ? { current } : {}), copies };
}

export interface LinkImport {
  /** Packs dont au moins un instantané a été pris. */
  packs: string[];
  /** Instantanés pris : [pack, mode]. */
  taken: [string, ConfigMode][];
}

/**
 * Prend, dans chaque copie, l'instantané des réglages de chaque pack pour le mode de la copie. Lecture seule sur les
 * copies ; les instantanés vont sous le dossier de données, rangés comme ceux d'un pack ordinaire (sous le chemin du
 * pack vu par le lien, `<pupvideos>\<pack>`).
 */
export function importLinkedModes(info: PupLinkInfo, dataDir: string): LinkImport {
  const out: LinkImport = { packs: [], taken: [] };
  for (const mode of ['screens', 'vr'] as const) {
    const copy = info.copies[mode];
    if (!copy || !fs.existsSync(copy)) continue;
    for (const d of readDirentsFollowingLinks(copy)) {
      if (!d.isDirectory()) continue;
      const packDir = path.join(copy, d.name);
      const root = findPackRoot(packDir);
      if (!root) continue;
      const analysed = analysePack(root);
      const files = configFilesOf(root, optionTargetsOf(analysed.variants));
      if (!files.length) continue;
      // Le même pack vu par le lien : sa racine est la même, relative au dossier du pack.
      const viaLink = path.join(info.link, d.name, path.relative(packDir, root));
      captureMode(root, modeStoreDir(dataDir, viaLink), mode, files, appliedOption(analysed)?.variant.label);
      out.taken.push([d.name, mode]);
      if (!out.packs.includes(d.name)) out.packs.push(d.name);
    }
  }
  return out;
}
