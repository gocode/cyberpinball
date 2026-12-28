// Réglages d'un PuP-Pack par mode de jeu (réalité virtuelle / écrans).
//
// Un pack se règle pour une disposition d'écrans : la borne, ou la pièce VR. Un joueur qui passe de l'une à l'autre
// échangeait à la main les fichiers de réglage de son pack (parfois deux copies du pack, PupVideos_2D et PupVideos_VR,
// reliées par un lien). Chaque pack étant fait autrement, Cyber Pinball ne cherche pas à comprendre ses .pup : il en
// garde, pour chaque mode, un instantané des seuls fichiers de réglage (les .pup de la racine du pack et les fichiers
// que copient ses options : quelques Ko, jamais les médias), et remet celui du mode de la partie quand il diffère de
// celui en place.
//
// Règles :
// - le premier instantané d'un mode est pris tel quel (les fichiers en place) ;
// - ce que le joueur règle pendant qu'il est dans un mode change l'instantané de CE mode (relevé avant de changer de mode) ;
// - une écriture est atomique (writeFileAtomic) ; rien n'est supprimé : un fichier absent de l'instantané reste en place ;
// - les instantanés sont rangés dans le dossier de données de Cyber Pinball, jamais dans le dossier de la table.

import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { readDirentsFollowingLinks } from './dirlink';

export type ConfigMode = 'vr' | 'screens';
export const CONFIG_MODES: readonly ConfigMode[] = ['vr', 'screens'];

/** Au-delà, ce n'est plus un fichier de réglage (une vidéo d'option) : il n'est pas gardé. */
export const CONFIG_FILE_LIMIT = 4 * 1024 * 1024;

export interface ModeManifest {
  at: string;
  /** L'option du pack que cet instantané représente, quand on la connaît. */
  option?: string;
  /** Fichiers gardés, relatifs à la racine du pack. */
  files: string[];
}

interface StoreState {
  /** Le mode dont les réglages sont en place dans le pack. */
  active?: ConfigMode;
}

/** Dossier des instantanés d'un pack : un par racine de pack (chemin en minuscules), sous le dossier de données. */
export function modeStoreDir(dataDir: string, packRoot: string): string {
  const key = crypto.createHash('sha1').update(path.resolve(packRoot).toLowerCase()).digest('hex').slice(0, 16);
  return path.join(dataDir, 'modes', key);
}

const lower = (rel: string): string => rel.replace(/\\/g, '/').toLowerCase();

/**
 * Les fichiers de réglage d'un pack : ses .pup de la racine et les fichiers que ses options y copient, quand ils
 * sont là et assez petits. Noms relatifs à la racine, tels qu'ils sont écrits sur le disque.
 */
export function configFilesOf(root: string, optionTargets: readonly string[] = []): string[] {
  const found = new Map<string, string>();
  const add = (rel: string) => {
    const full = path.join(root, rel);
    try {
      const stat = fs.statSync(full);
      if (stat.isFile() && stat.size <= CONFIG_FILE_LIMIT) found.set(lower(rel), rel);
    } catch {
      /* absent : rien à garder */
    }
  };
  for (const d of readDirentsFollowingLinks(root)) if (d.isFile() && /\.pup$/i.test(d.name)) add(d.name);
  for (const rel of optionTargets) add(rel);
  return [...found.values()].sort();
}

/** Ce que les options d'un pack écrivent à sa racine (leurs fichiers de destination). */
export function optionTargetsOf(variants: readonly { copies: readonly { to: string }[] }[]): string[] {
  return [...new Set(variants.flatMap((v) => v.copies.map((c) => c.to)))];
}

const manifestFile = (store: string, mode: ConfigMode): string => path.join(store, mode, 'manifest.json');
const keptFile = (store: string, mode: ConfigMode, rel: string): string => path.join(store, mode, 'files', rel);
const stateFile = (store: string): string => path.join(store, 'state.json');

function readJson<T>(file: string): T | undefined {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
  } catch {
    return undefined;
  }
}

/** L'instantané d'un mode, s'il y en a un. */
export function readModeManifest(store: string, mode: ConfigMode): ModeManifest | undefined {
  const manifest = readJson<ModeManifest>(manifestFile(store, mode));
  return manifest && Array.isArray(manifest.files) ? manifest : undefined;
}

/** Le mode dont les réglages sont en place dans le pack (celui de la dernière partie, ou du dernier réglage). */
export function activeMode(store: string): ConfigMode | undefined {
  const active = readJson<StoreState>(stateFile(store))?.active;
  return active === 'vr' || active === 'screens' ? active : undefined;
}

function setActive(store: string, mode: ConfigMode): void {
  writeFileAtomic(stateFile(store), JSON.stringify({ active: mode } satisfies StoreState, null, 2) + '\n');
}

function sameBytes(a: Buffer, b: Buffer | undefined): boolean {
  return b !== undefined && a.equals(b);
}

function readBuffer(file: string): Buffer | undefined {
  try {
    if (fs.statSync(file).size > CONFIG_FILE_LIMIT) return undefined;
    return fs.readFileSync(file); // lecture entière : un fichier de réglage, borné à CONFIG_FILE_LIMIT juste avant
  } catch {
    return undefined;
  }
}

/**
 * Relève les fichiers en place comme instantané du mode. `option` : l'option qu'ils représentent, si on la connaît
 * (sinon celle déjà notée est gardée tant que les fichiers n'ont pas changé).
 */
export function captureMode(root: string, store: string, mode: ConfigMode, files: readonly string[], option?: string): void {
  const before = readModeManifest(store, mode);
  let changed = !before || before.files.length !== files.length || before.files.some((f, i) => f !== files[i]);
  for (const rel of files) {
    const data = readBuffer(path.join(root, rel));
    if (!data) continue;
    if (!sameBytes(data, readBuffer(keptFile(store, mode, rel)))) {
      writeFileAtomic(keptFile(store, mode, rel), data);
      changed = true;
    }
  }
  // Un fichier qui n'est plus un réglage du pack n'est plus gardé.
  for (const rel of before?.files ?? []) if (!files.includes(rel)) fs.rmSync(keptFile(store, mode, rel), { force: true });
  const nextOption = option ?? (changed ? undefined : before?.option);
  if (!changed && nextOption === before?.option) return;
  const manifest: ModeManifest = { at: new Date().toISOString(), files: [...files], ...(nextOption ? { option: nextOption } : {}) };
  writeFileAtomic(manifestFile(store, mode), JSON.stringify(manifest, null, 2) + '\n');
}

/** Remet dans le pack les fichiers de l'instantané qui diffèrent de ceux en place. Renvoie les fichiers réécrits. */
export function restoreMode(root: string, store: string, mode: ConfigMode): string[] {
  const manifest = readModeManifest(store, mode);
  if (!manifest) return [];
  const written: string[] = [];
  for (const rel of manifest.files) {
    const kept = readBuffer(keptFile(store, mode, rel));
    if (!kept) continue;
    if (sameBytes(kept, readBuffer(path.join(root, rel)))) continue;
    writeFileAtomic(path.join(root, rel), kept);
    written.push(rel);
  }
  return written;
}

export interface ModeSync {
  /** first : premier instantané du mode, pris tel quel ; kept : même mode, instantané relevé ; switched : instantané de ce mode remis. */
  action: 'first' | 'kept' | 'switched';
  /** Fichiers réécrits dans le pack. */
  restored: string[];
  /** L'option de l'instantané remis, quand on la connaît. */
  option?: string;
}

/**
 * Avant une partie du mode `mode` : les réglages du pack sont ceux de ce mode.
 * `option` : l'option reconnue en place maintenant (relevée avec les fichiers, pour l'afficher ensuite).
 */
export function syncMode(root: string, store: string, mode: ConfigMode, files: readonly string[], option?: string): ModeSync {
  const active = activeMode(store);
  // Les fichiers en place sont ceux du dernier mode : ce que le joueur y a réglé change l'instantané de ce mode-là.
  if (active && active !== mode) captureMode(root, store, active, files, option);
  const mine = readModeManifest(store, mode);
  if (active === mode || !mine) {
    captureMode(root, store, mode, files, option);
    setActive(store, mode);
    return { action: !mine ? 'first' : 'kept', restored: [], ...(option ? { option } : {}) };
  }
  const restored = restoreMode(root, store, mode);
  setActive(store, mode);
  return { action: 'switched', restored, ...(mine.option ? { option: mine.option } : {}) };
}

/**
 * Retient une option pour un mode qui n'est pas celui en place : l'instantané du mode reçoit les fichiers de l'option
 * (`copies` : de et vers, relatifs à la racine du pack) par-dessus ce qu'il gardait, sinon par-dessus les fichiers en place.
 * Pour le mode en place, l'option s'applique au pack (l'appelant), puis syncMode ou captureMode la relève.
 */
export function setModeOption(root: string, store: string, mode: ConfigMode, files: readonly string[], copies: readonly { from: string; to: string }[], label: string): void {
  if (!readModeManifest(store, mode)) captureMode(root, store, mode, files);
  const manifest = readModeManifest(store, mode)!;
  const names = new Map(manifest.files.map((f) => [lower(f), f]));
  for (const c of copies) {
    const data = readBuffer(path.join(root, c.from));
    if (!data) throw new Error(`${c.from} introuvable`); // i18n-ignore : erreur technique, relayée par l'écran des options
    writeFileAtomic(keptFile(store, mode, c.to), data);
    names.set(lower(c.to), c.to);
  }
  const next: ModeManifest = { at: new Date().toISOString(), option: label, files: [...names.values()].sort() };
  writeFileAtomic(manifestFile(store, mode), JSON.stringify(next, null, 2) + '\n');
}

/** Ce que l'écran des options montre : l'option retenue pour chaque mode, et le mode dont les réglages sont en place. */
export function modeSummary(store: string): { active?: ConfigMode; vr?: ModeManifest; screens?: ModeManifest } {
  const vr = readModeManifest(store, 'vr');
  const screens = readModeManifest(store, 'screens');
  const active = activeMode(store);
  return { ...(active ? { active } : {}), ...(vr ? { vr } : {}), ...(screens ? { screens } : {}) };
}
