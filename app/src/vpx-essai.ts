// Mode d'essai de VPX : basculer, sur la même installation, entre le VPX de Cyber Pinball et une
// version d'essai (préversion de VPX décrite dans le manifeste avec « trial »), sans réinstaller.
//
// - Chaque version vit dans son dossier (emulators\vpx\<version>) ; la jonction « current » reste
//   sur le VPX de Cyber Pinball : le pare-feu, l'installeur et un retour arrière n'en dépendent pas.
// - Le choix tient dans <données>\vpx-essai.json ({ "version": "10.9.0-7328" }) : présent, les
//   parties lancent la version d'essai ; absent, le VPX de Cyber Pinball. Changer de mode
//   redémarre Cyber Pinball : tout ce qui lit la version au démarrage la relit.
// - La version d'essai a ses propres VPinballX.ini (dossier vpx-<majeure.mineure> à côté du
//   VPinballX.ini habituel), créés d'après ceux du VPX de Cyber Pinball au premier passage : elle
//   ne réécrit jamais ceux de l'autre version. Ses réglages de table vivent dans Table.vpx109.ini
//   (profil de VPX 10.9), la mémoire des ROM est prêtée le temps de chaque partie (vpx-essai-memoire.ts),
//   et elle range les scores des tables sans ROM dans user\VPReg.ini, que la 10.8.1 ignore.
//   Les tables, médias, ROM et réglages du front-end restent partagés.
// - Ouvert à tout joueur, en bêta, sur son choix seulement : le VPX de Cyber Pinball reste celui par
//   défaut, et les scores faits avec la version d'essai ne sont jamais publiés (frontend.ts).
import * as fs from 'node:fs';
import * as path from 'node:path';
import { componentPaths, IniDocument, readJsonFile, renameWithRetry, forgetOwnedMemory, writeFileAtomic, withoutVersionBoundKeys, type Locations } from '@cyberpinball/core';
import { activeComponent, compareSeriesVersions, installedComponents, loadManifest, readInstalledComponent, type Component } from '@cyberpinball/installer';

export const TRIAL_CHOICE_FILE = 'vpx-essai.json';

/** Les versions d'essai de VPX que le manifeste décrit. */
export function trialVpxEntries(manifest: Component[] = loadManifest()): Component[] {
  return manifest.filter((c) => c.id === 'vpx' && c.trial === true);
}

/**
 * Les versions d'essai à proposer : celles du manifeste, plus celles déjà installées qu'il ne décrit plus (une 7267
 * installée avant que le manifeste passe à la 7328, ou la version voisine que la porte de téléchargement a prise,
 * series.ts). Une voisine plus récente que l'entrée de sa série prend la place de l'entrée ; une plus ancienne reste en
 * plus, pour qu'on puisse la garder ou la quitter. Sans racine, seulement le manifeste.
 */
export function trialVpxChoices(root: string | undefined, manifest: Component[] = loadManifest()): Component[] {
  const entries = trialVpxEntries(manifest);
  const installed = root && entries[0] ? installedComponents(root, entries[0].installDir).filter((c) => c.id === 'vpx' && c.trial === true) : [];
  const choices = entries.map((entry) => {
    const newer = installed.filter((c) => c.version !== entry.version && c.series?.repo === entry.series?.repo && compareSeriesVersions(c.version, entry.version) > 0).sort((a, b) => compareSeriesVersions(b.version, a.version))[0];
    return newer ?? entry;
  });
  for (const c of installed.sort((a, b) => compareSeriesVersions(b.version, a.version))) if (!choices.some((k) => k.version === c.version)) choices.push(c);
  return choices;
}

/** La version d'essai choisie dans le fichier de choix, ou undefined (mode habituel). */
export function readTrialChoice(dataDir: string): string | undefined {
  const file = path.join(dataDir, TRIAL_CHOICE_FILE);
  if (!fs.existsSync(file)) return undefined;
  try {
    const version = (readJsonFile(file) as { version?: unknown }).version;
    return typeof version === 'string' && version ? version : undefined;
  } catch {
    return undefined;
  }
}

/** Enregistre le mode : une version d'essai, ou undefined pour revenir au VPX de Cyber Pinball. */
export function writeTrialChoice(dataDir: string, version: string | undefined): void {
  const file = path.join(dataDir, TRIAL_CHOICE_FILE);
  if (!version) {
    fs.rmSync(file, { force: true });
    return;
  }
  fs.mkdirSync(dataDir, { recursive: true });
  writeFileAtomic(file, JSON.stringify({ version, choisiLe: new Date().toISOString() }, null, 2) + '\n');
}

/** Dossier des VPinballX.ini d'une version d'essai : « vpx-10.9 » à côté du VPinballX.ini habituel. */
export function trialIniDir(baseIni: string, version: string): string {
  const minor = version.split(/[.-]/).slice(0, 2).join('.');
  return path.join(path.dirname(baseIni), `vpx-${minor}`);
}

/**
 * Crée le dossier des .ini d'essai au premier passage, avec une copie des .ini du VPX de Cyber
 * Pinball (VPinballX.ini et ceux des configurations) : la version d'essai part des mêmes réglages,
 * puis vit sa vie. Un dossier déjà là n'est jamais écrasé.
 */
export function seedTrialIni(baseIni: string, version: string, dataDir?: string): string {
  const dir = trialIniDir(baseIni, version);
  if (!fs.existsSync(dir)) copyIniFiles(baseIni, dir, dataDir);
  else repairTransferredKeys(dir, dataDir);
  writeTrialProfile(dir, version);
  return dir;
}

/** Marque un dossier d'.ini d'essai dont les clés propres à une version de VPX (écrans, plugins) ne viennent plus d'une autre. */
const TRANSFER_MARK = '.cles-propres-a-la-version';

/**
 * Les .ini d'essai créés avant que la copie retire les clés propres à une version (vpx-ini-transfert.ts) portent les
 * écrans « Nom » de la 10.8.1 et ses Enable de plugins : la 10.9 y lit un écran qui n'existe pas (fenêtres toutes sur
 * l'écran du plateau). Une seule fois par dossier, ces clés sont retirées ; la synchronisation avant la partie les
 * réécrit au format de la 10.9. Le marqueur évite de défaire ce que VPX ou le joueur écrit ensuite.
 */
function repairTransferredKeys(dir: string, dataDir: string | undefined): void {
  const mark = path.join(dir, TRANSFER_MARK);
  if (fs.existsSync(mark)) return;
  stripVersionBoundKeys(dir, dataDir);
  writeFileAtomic(mark, 'version-bound-keys-removed\n');
}

function stripVersionBoundKeys(dir: string, dataDir: string | undefined): void {
  for (const name of fs.readdirSync(dir)) {
    if (!/\.ini$/i.test(name)) continue;
    const file = path.join(dir, name);
    const text = fs.readFileSync(file, 'utf8');
    const { text: next, removed } = withoutVersionBoundKeys(text);
    if (removed.length) writeFileAtomic(file, next);
    // Ce que la synchronisation avait écrit dans ce fichier ne vaut plus : sans cela, la clé absente passerait pour un retrait du joueur.
    if (dataDir) forgetOwnedMemory(dataDir, file);
  }
}

/** « .vpx109 » : suffixe des .ini de table de la version d'essai (Table.vpx109.ini). */
export function trialProfileName(version: string): string {
  return `.vpx${version.split(/[.-]/).slice(0, 2).join('')}`;
}

/** Pose le profil de table dans chaque .ini d'essai, y compris ceux créés après le premier passage. */
function writeTrialProfile(dir: string, version: string): void {
  const profile = trialProfileName(version);
  for (const name of fs.readdirSync(dir)) {
    if (!/\.ini$/i.test(name)) continue;
    const file = path.join(dir, name);
    const doc = IniDocument.parse(fs.readFileSync(file, 'utf8'));
    if (doc.get('Global', 'ProfileName') === profile) continue;
    doc.set('Global', 'ProfileName', profile);
    writeFileAtomic(file, doc.toString());
  }
}

function copyIniFiles(baseIni: string, dir: string, dataDir: string | undefined): void {
  const staging = `${dir}.creation`;
  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });
  const source = path.dirname(baseIni);
  if (fs.existsSync(source)) {
    for (const name of fs.readdirSync(source)) {
      if (!/\.ini$/i.test(name)) continue;
      const from = path.join(source, name);
      if (fs.statSync(from).isFile()) fs.copyFileSync(from, path.join(staging, name));
    }
  }
  // Les écrans et les plugins activés sont ceux de l'autre version : la synchronisation les écrira pour celle-ci.
  stripVersionBoundKeys(staging, undefined);
  writeFileAtomic(path.join(staging, TRANSFER_MARK), 'version-bound-keys-removed\n');
  renameWithRetry(staging, dir);
  // La mémoire se garde par chemin du fichier final, pas par celui de la copie de travail.
  if (dataDir) for (const name of fs.readdirSync(dir)) if (/\.ini$/i.test(name)) forgetOwnedMemory(dataDir, path.join(dir, name));
}

/** Les .ini de table d'un profil, à toute profondeur utile sous le dossier des tables. */
function profileTableInis(folder: string, suffix: string, depth = 3): string[] {
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(folder, e.name);
    if (e.isDirectory()) return depth > 0 ? profileTableInis(full, suffix, depth - 1) : [];
    return e.name.toLowerCase().endsWith(suffix) ? [full] : [];
  });
}

/**
 * « Reprendre les réglages » : la version d'essai repart de ceux du VPX de Cyber Pinball. Les
 * VPinballX.ini d'essai sont recopiés, ses .ini de table mis de côté (ils seront recréés d'après les
 * habituels à leur prochain usage). L'ancien état reste en « .avant-import ». Rien n'est touché côté
 * VPX de Cyber Pinball, ni la mémoire des ROM. Renvoie le nombre de tables concernées.
 */
export function importOwnSettings(baseIni: string, version: string, tablesDir: string | undefined, dataDir?: string): number {
  const dir = trialIniDir(baseIni, version);
  const aside = `${dir}.avant-import`;
  fs.rmSync(aside, { recursive: true, force: true });
  if (fs.existsSync(dir)) renameWithRetry(dir, aside);
  seedTrialIni(baseIni, version, dataDir);
  const inis = tablesDir ? profileTableInis(tablesDir, `${trialProfileName(version)}.ini`) : [];
  for (const file of inis) renameWithRetry(file, `${file}.avant-import`);
  return inis.length;
}

export interface VpxInUse {
  version: string;
  /** Entrée du manifeste, undefined pour une version qu'il ne décrit pas. */
  entry: Component | undefined;
  /** Dossier de la version (jamais la jonction pour une version d'essai). */
  dir: string;
  trial: boolean;
}

function readInstalledTrial(dir: string, version: string): Component | undefined {
  const marked = readInstalledComponent(dir);
  return marked && marked.id === 'vpx' && marked.trial === true && marked.version === version ? marked : undefined;
}

/**
 * La version d'essai à utiliser, si le mode est choisi, installée, décrite par le manifeste ou par son marqueur d'installation.
 * Sinon undefined : on reste sur le VPX de Cyber Pinball.
 */
export function trialVpxInUse(root: string, dataDir: string, opts: { manifest?: Component[] } = {}): VpxInUse | undefined {
  const version = readTrialChoice(dataDir);
  return version ? trialVpxByVersion(root, version, opts) : undefined;
}

/** Une version d'essai précise, si elle est installée et connue (manifeste ou marqueur d'installation). */
export function trialVpxByVersion(root: string, version: string, opts: { manifest?: Component[] } = {}): VpxInUse | undefined {
  // Le manifeste d'abord ; sinon le marqueur de la version installée (une 7267 gardée après le passage à la 7328, ou
  // la voisine que la porte de téléchargement a prise : le manifeste n'en parle pas).
  const sample = trialVpxEntries(opts.manifest)[0];
  if (!sample) return undefined;
  const dir = componentPaths(root, sample.installDir, version).version;
  if (!fs.existsSync(dir)) return undefined;
  const entry = trialVpxEntries(opts.manifest).find((c) => c.version === version) ?? readInstalledTrial(dir, version);
  if (!entry) return undefined;
  return { version, entry, dir, trial: true };
}

/**
 * La version installée que veut dire « VPX d'essai » pour une table : celle du mode de la borne si elle est installée,
 * sinon la plus récente des versions d'essai installées. undefined : aucune version d'essai installée.
 */
export function installedTrialVpx(root: string | undefined, dataDir: string, opts: { manifest?: Component[] } = {}): VpxInUse | undefined {
  if (!root) return undefined;
  const wanted = readTrialChoice(dataDir);
  const versions = [...(wanted ? [wanted] : []), ...trialVpxChoices(root, opts.manifest).map((c) => c.version)];
  for (const version of versions) {
    const found = trialVpxByVersion(root, version, opts);
    if (found) return found;
  }
  return undefined;
}

/** Le VPX d'une partie en cours, choisi pour sa table (par partie, et non plus pour toute la borne) ; undefined : le mode de la borne. */
export type GameVpx = { kind: 'own' } | { kind: 'trial'; version: string };
let gameVpx: GameVpx | undefined;

/** Pose (ou retire, avec undefined) le VPX de la partie en cours : vpxInUse, les .ini et le profil de table le suivent. */
export function setGameVpx(next: GameVpx | undefined): void {
  gameVpx = next;
}

export function currentGameVpx(): GameVpx | undefined {
  return gameVpx;
}

/** La version de VPX que les parties lancent : celle d'essai si elle s'applique, sinon la version active. */
export function vpxInUse(loc: Locations, opts: { manifest?: Component[] } = {}): VpxInUse | undefined {
  if (!loc.root) return undefined;
  const trial = gameVpx ? (gameVpx.kind === 'trial' ? trialVpxByVersion(loc.root, gameVpx.version, opts) : undefined) : trialVpxInUse(loc.root, loc.dataDir, opts);
  return trial ?? ownVpx(loc);
}

/** Le VPX de Cyber Pinball (jonction « current »), même quand une version d'essai fait les parties. */
export function ownVpx(loc: Locations): VpxInUse | undefined {
  if (!loc.root) return undefined;
  const active = activeComponent(loc.root, 'vpx');
  if (!active) return undefined;
  const sample = active.entry ?? loadManifest().find((c) => c.id === 'vpx');
  if (!sample) return undefined;
  return { version: active.version, entry: active.entry, dir: componentPaths(loc.root, sample.installDir, active.version).current, trial: false };
}
