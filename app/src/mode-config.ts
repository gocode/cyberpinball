// Au lancement d'une partie : les réglages des PuP-Packs de la table remis pour le mode de la partie (réalité virtuelle ou
// écrans), voir packages/core/src/modeconfig.ts. Fait avant les réparations du PuP-Pack (elles lisent les fichiers en place).

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  analysePack,
  appliedOption,
  configFilesOf,
  findPackRoot,
  isJunkName,
  isLink,
  modeStoreDir,
  optionTargetsOf,
  pupMemory,
  pupVideosDir,
  readDirentsFollowingLinks,
  setPupMemory,
  syncMode,
  syncPlayerFile,
  findNamedFile,
  writeFileAtomic,
  type ConfigMode,
  type TableEntry,
} from '@cyberpinball/core';

/** Les packs d'une table : [nom du dossier, racine du pack]. */
export function packRootsOf(folder: string): [string, string][] {
  const pupvideos = pupVideosDir(folder);
  if (!pupvideos) return [];
  return readDirentsFollowingLinks(pupvideos)
    .filter((d) => d.isDirectory() && !isJunkName(d.name))
    .flatMap((d): [string, string][] => {
      const root = findPackRoot(path.join(pupvideos, d.name));
      return root ? [[d.name, root]] : [];
    });
}

/**
 * Remet, pour chaque pack de la table, les réglages du mode de la partie. Un pack sans fichier de réglage est laissé.
 * PupVideos en lien (copies _2D / _VR du joueur) : rien n'est écrit, une écriture suivrait le lien dans la copie de l'autre mode.
 */
export function syncPackModes(table: TableEntry, opts: { dataDir: string; vr: boolean; log: (line: string) => void }): void {
  const pupvideos = pupVideosDir(table.folder);
  if (!pupvideos) return;
  const mode: ConfigMode = opts.vr ? 'vr' : 'screens';
  if (isLink(pupvideos)) {
    opts.log(`PuP-Pack (${table.id}) : PupVideos est un lien, réglages par mode non remis (aucune écriture ne suit le lien).`); // i18n-ignore : journal
    return;
  }
  for (const [pack, root] of packRootsOf(table.folder)) {
    try {
      const info = analysePack(root);
      const files = configFilesOf(root, optionTargetsOf(info.variants));
      if (!files.length) continue;
      const memory = pupMemory(table.info, pack);
      const option = appliedOption(info, memory?.option)?.variant.label;
      const result = syncMode(root, modeStoreDir(opts.dataDir, root), mode, files, option);
      if (result.action === 'first') opts.log(`PuP-Pack (${table.id}) : ${pack}, réglages du mode ${mode} gardés tels quels (${files.length} fichier(s)).`); // i18n-ignore : journal
      if (result.action !== 'switched') continue;
      opts.log(`PuP-Pack (${table.id}) : ${pack}, réglages du mode ${mode} remis (${result.restored.length} fichier(s) réécrits${result.option ? `, option « ${result.option} »` : ''}).`); // i18n-ignore : journal
      // Le médecin compare les fichiers à l'option retenue dans le .info : elle suit les réglages remis.
      if (result.restored.length && result.option && memory?.option !== result.option && fs.existsSync(table.infoFile)) {
        writeFileAtomic(table.infoFile, JSON.stringify(setPupMemory(table.info, pack, { ...(memory ?? {}), option: result.option, chosen: 'user' }), null, 2) + '\n');
      }
    } catch (error) {
      opts.log(`PuP-Pack (${table.id}) : réglages par mode de ${pack} impossibles (${(error as Error).message}).`); // i18n-ignore : journal
    }
  }
}

/**
 * DMDDevice.ini du joueur, à côté d'une DmdDevice(64).dll qui existe vraiment : dmdext lit son ini dans le dossier de la DLL chargée.
 * Dossiers : celui de PinMAME propre à la table (ou le commun, tablePinmameDir) et celui du registre (VPinMAME.Controller).
 * Pris tel quel, remis seulement quand le mode change, jamais lu. Aucune DLL, aucun fichier suivi.
 */
export function syncDmdIni(table: TableEntry, opts: { dirs: readonly string[]; dataDir: string; vr: boolean; log: (line: string) => void }): void {
  const mode: ConfigMode = opts.vr ? 'vr' : 'screens';
  for (const dir of opts.dirs) {
    try {
      const done = syncPlayerFile(dir, 'DMDDevice.ini', opts.dataDir, mode);
      if (done === 'kept') opts.log(`DMDDevice.ini (${table.id}) : suivi dans ${dir} (mode ${mode}, déjà en place).`); // i18n-ignore : journal
      if (done === 'first') opts.log(`DMDDevice.ini (${table.id}) : réglages du mode ${mode} gardés tels quels (${dir}).`); // i18n-ignore : journal
      if (done === 'switched') opts.log(`DMDDevice.ini (${table.id}) : réglages du mode ${mode} remis (${dir}).`); // i18n-ignore : journal
    } catch (error) {
      opts.log(`DMDDevice.ini (${table.id}) : réglages par mode impossibles (${(error as Error).message}).`); // i18n-ignore : journal
    }
  }
}

/** Les dossiers dont le DmdDevice.ini est suivi : ceux de la liste qui ont une DmdDevice.dll ou DmdDevice64.dll. */
export function dmdIniDirs(candidates: readonly (string | undefined)[]): string[] {
  const seen = new Set<string>();
  return candidates.filter((d): d is string => {
    if (!d || seen.has(path.resolve(d).toLowerCase())) return false;
    seen.add(path.resolve(d).toLowerCase());
    return Boolean(findNamedFile(d, 'DmdDevice64.dll') ?? findNamedFile(d, 'DmdDevice.dll'));
  });
}
