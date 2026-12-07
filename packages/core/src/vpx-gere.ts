// VPX classique géré par Cyber Pinball : une table jouée chez une autre installation (PinUP Popper, PinballX) avec une
// série de VPX que le nôtre ne remplace pas (10.7, 10.6) se joue avec une copie de cette série, installée dans
// emulators\vpx\<version> et gérée ici, jamais avec le VPX de l'autre installation (décision du 29/11/2026).
//
// - Même série, même architecture que l'exécutable d'origine : 10.7 en 64 bits, 10.7 en 32 bits, 10.6 en 32 bits.
//   L'architecture se lit dans l'en-tête PE (VPinMAME et B2S Server sont inscrits par architecture, ce que
//   l'installation d'origine a préparé).
// - Une entrée de la liste (autres-vpx.json) porte `managed: true` ; le choix d'une table reste dans son .info.
// - Le registre de la copie (HKCU\Software\Visual Pinball\VP10) est celui de tous les VPX 10 du PC : il est complété
//   (vp10PlayerPlan) le temps d'une partie seulement, puis rendu comme il était (registre-emprunt.ts).
// - Le dossier scripts de la copie reçoit les .vbs de l'installation d'origine qui manquent ou sont plus récents.
// - Une migration, une seule fois par entrée, passe les anciennes entrées pointant vers une autre installation sur
//   la copie gérée (fichier d'état migration-vpx-gere.json).

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { ownVpxReplaces } from './autres-vpx';
import { mergeVpRegFiles, SAVES_BACKUP_SUFFIX } from './reprise-sauvegardes';
import { vpRegStorageNames } from './vpreg';

export type VpxArch = 'x64' | 'x86';

export interface ManagedVpx {
  /** Version du dossier installé et de l'entrée du manifeste (id « vpx-classique »). */
  version: string;
  /** « 10.7 » : les deux premiers nombres. */
  series: string;
  arch: VpxArch;
  /** Nom de l'exécutable installé. */
  exe: string;
  /** Version affichée avant l'installation : « 10.7.4 ». */
  shown: string;
}

/** Les copies que Cyber Pinball sait installer (même liste que les entrées « vpx-classique » du manifeste). */
export const MANAGED_VPX: ManagedVpx[] = [
  { version: '10.7.4-x64', series: '10.7', arch: 'x64', exe: 'VPinballX64.exe', shown: '10.7.4' },
  { version: '10.7.4-x86', series: '10.7', arch: 'x86', exe: 'VPinballX.exe', shown: '10.7.4' },
  { version: '10.6.2-x86', series: '10.6', arch: 'x86', exe: 'VPinballX.exe', shown: '10.6.2' },
];

/** Identifiant dans la liste des autres VPX et le .info des tables (« vpx-10.7.4-x64 »). */
export function managedVpxId(m: Pick<ManagedVpx, 'version'>): string {
  return `vpx-${m.version}`;
}

/** La copie gérée qu'une entrée de la liste désigne, ou undefined. */
export function managedVpxOfId(id: string): ManagedVpx | undefined {
  return MANAGED_VPX.find((m) => managedVpxId(m) === id);
}

/** « 10.7 » pour « 10.7.3.1 » et « 10.7.4-x64 » ; undefined si ce n'est pas une version de VPX 10. */
export function vpxSeries(version: string | undefined): string | undefined {
  const m = /^(10)[.-](\d+)/.exec(version ?? '');
  return m ? `${m[1]}.${m[2]}` : undefined;
}

/** L'architecture d'un exécutable d'après son en-tête PE (« PE\0\0 » puis le champ Machine), undefined si illisible. */
export function peArchitecture(head: Buffer): VpxArch | undefined {
  if (head.length < 0x40 || head.readUInt16LE(0) !== 0x5a4d) return undefined;
  const at = head.readUInt32LE(0x3c);
  if (at + 6 > head.length || head.readUInt32LE(at) !== 0x00004550) return undefined;
  const machine = head.readUInt16LE(at + 4);
  if (machine === 0x8664) return 'x64';
  if (machine === 0x014c) return 'x86';
  return undefined;
}

/** L'architecture de l'exécutable d'origine : son en-tête, à défaut son nom (VPinballX64.exe, VPinballX_GL64.exe). */
export function vpxArchitecture(exe: string): VpxArch {
  try {
    const fd = fs.openSync(exe, 'r');
    try {
      const head = Buffer.alloc(8192);
      const n = fs.readSync(fd, head, 0, head.length, 0);
      const arch = peArchitecture(head.subarray(0, n));
      if (arch) return arch;
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    // illisible ou absent : le nom décide
  }
  return /64\.exe$/i.test(path.basename(exe)) ? 'x64' : 'x86';
}

/**
 * La copie gérée pour un exécutable d'origine : même série, même architecture ; 10.6 n'existe qu'en 32 bits (repli,
 * que le médecin signale si les inscriptions manquent). undefined : série que Cyber Pinball ne gère pas, ou celle que
 * son propre VPX remplace (`ownVersion`).
 */
export function managedVpxFor(version: string | undefined, arch: VpxArch, ownVersion?: string): ManagedVpx | undefined {
  const series = vpxSeries(version);
  if (!series || (version && ownVpxReplaces(version, ownVersion))) return undefined;
  return MANAGED_VPX.find((m) => m.series === series && m.arch === arch) ?? (arch === 'x64' ? MANAGED_VPX.find((m) => m.series === series) : undefined);
}

// ---------------------------------------------------------------------------
// Registre : compléter sans écraser

export type RegistryValues = Record<string, string | number>;

export interface Vp10PlayerPlan {
  /** Valeurs absentes, à écrire. */
  add: Record<string, number>;
  /** Un écran de jeu qui n'existe plus, ramené à celui de Cyber Pinball. */
  fix: { name: string; from: number; to: number }[];
}

/**
 * Ce qu'il faut écrire sous HKCU\Software\Visual Pinball\VP10\Player : seulement les valeurs absentes (`wanted`, d'après
 * les écrans de Cyber Pinball). La seule valeur déjà là qui se corrige est l'écran de jeu (Display) quand il n'existe
 * plus (`displayCount` écrans branchés). Ces valeurs sont empruntées avec les sorties du son (vp10-son.ts) : rendues à
 * la fin de la partie, jamais laissées chez un autre VPX 10 du PC.
 */
export function vp10PlayerPlan(existing: RegistryValues, wanted: Record<string, number>, displayCount: number): Vp10PlayerPlan {
  const plan: Vp10PlayerPlan = { add: {}, fix: [] };
  const has = (name: string) => Object.keys(existing).some((k) => k.toLowerCase() === name.toLowerCase());
  const valueOf = (name: string) => existing[Object.keys(existing).find((k) => k.toLowerCase() === name.toLowerCase()) ?? ''];
  for (const [name, value] of Object.entries(wanted)) {
    if (!has(name)) plan.add[name] = value;
  }
  const display = valueOf('Display');
  if (typeof display === 'number' && displayCount > 0 && display >= displayCount && wanted.Display !== undefined && wanted.Display < displayCount) {
    plan.fix.push({ name: 'Display', from: display, to: wanted.Display });
  }
  return plan;
}

// ---------------------------------------------------------------------------
// Scripts

function folderIn(dir: string, lower: string): string | undefined {
  try {
    const name = fs.readdirSync(dir).find((n) => n.toLowerCase() === lower);
    return name && fs.statSync(path.join(dir, name)).isDirectory() ? path.join(dir, name) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Complète le dossier scripts de la copie avec les .vbs de l'installation d'origine qui y manquent ou sont plus
 * récents (les tables y lisent leurs scripts compagnons). Rend les noms recopiés ; rien ne s'efface.
 */
export function completeScripts(originExeDir: string, ownDir: string): string[] {
  const from = folderIn(originExeDir, 'scripts');
  if (!from) return [];
  const to = folderIn(ownDir, 'scripts') ?? path.join(ownDir, 'scripts');
  const copied: string[] = [];
  for (const name of fs.readdirSync(from)) {
    if (!/\.vbs$/i.test(name)) continue;
    const source = path.join(from, name);
    const target = path.join(to, name);
    try {
      const a = fs.statSync(source);
      if (!a.isFile()) continue;
      let have: fs.Stats | undefined;
      try {
        have = fs.statSync(target);
      } catch {
        have = undefined;
      }
      if (have && have.mtimeMs >= a.mtimeMs) continue;
      fs.mkdirSync(to, { recursive: true });
      fs.copyFileSync(source, target);
      fs.utimesSync(target, a.atime, a.mtime);
      copied.push(name);
    } catch {
      // un fichier illisible n'arrête pas les autres
    }
  }
  return copied;
}

// ---------------------------------------------------------------------------
// Musiques

function linkOrCopy(source: string, target: string): void {
  try {
    fs.linkSync(source, target);
  } catch {
    fs.copyFileSync(source, target);
  }
}

function completeTree(from: string, to: string, prefix: string, done: string[]): void {
  let names: string[];
  try {
    names = fs.readdirSync(from);
  } catch {
    return;
  }
  let have: Set<string> | undefined;
  for (const name of names) {
    const source = path.join(from, name);
    try {
      const st = fs.statSync(source);
      if (st.isDirectory()) {
        completeTree(source, path.join(to, name), `${prefix}${name}/`, done);
        continue;
      }
      if (!st.isFile()) continue;
      have ??= new Set((fs.existsSync(to) ? fs.readdirSync(to) : []).map((n) => n.toLowerCase()));
      if (have.has(name.toLowerCase())) continue;
      fs.mkdirSync(to, { recursive: true });
      linkOrCopy(source, path.join(to, name));
      done.push(`${prefix}${name}`);
    } catch {
      // un fichier illisible n'arrête pas les autres
    }
  }
}

/**
 * Complète le dossier Music de la copie avec celui de l'installation d'origine : les tables y lisent leurs musiques
 * (PlayMusic « Halloween/AH01.mp3 » cherché dans <dossier de VPX>\Music). Sans elles, VPX affiche « BASS cannot load »
 * et la table reste muette (Halloween 1978-1981, PinCab, 29/11/2026). Les fichiers sont liés (lien physique, aucune
 * place prise) quand le disque le permet, copiés sinon ; rien ne s'efface, un fichier déjà là est gardé.
 */
export function completeMusic(originExeDir: string, ownDir: string): string[] {
  const from = folderIn(originExeDir, 'music');
  if (!from) return [];
  const done: string[] = [];
  completeTree(from, folderIn(ownDir, 'music') ?? path.join(ownDir, 'Music'), '', done);
  return done;
}

// ---------------------------------------------------------------------------
// VPReg.stg

/** VPReg.stg d'une installation de VPX : <dossier de l'exécutable>\User\VPReg.stg. */
export function vpRegOfVpx(exeDir: string): string {
  return path.join(exeDir, 'User', 'VPReg.stg');
}

/**
 * Recopie dans le VPReg.stg de la copie gérée les stockages (ceux que le script emploie) du VPReg.stg d'origine que
 * Windows a datés après la dernière écriture du nôtre : même règle que la reprise des sauvegardes. Le plus récent
 * l'emporte ; l'ancien fichier est gardé à côté (.avant-reprise). Rend les stockages repris.
 */
export function copyVpRegStorages(originExeDir: string, ownExeDir: string, script: string, log: (line: string) => void, label: string): string[] {
  const names = vpRegStorageNames(script);
  if (!names.length) return [];
  const origin = vpRegOfVpx(originExeDir);
  if (!fs.existsSync(origin)) return [];
  const done = mergeVpRegFiles(vpRegOfVpx(ownExeDir), [origin], names);
  if (!done?.taken.length) return [];
  log(`VPX géré (${label}) : VPReg.stg, ${done.taken.map((n) => `« ${n} »`).join(', ')} repris de ${originExeDir}${done.hadTarget ? ` (l'ancien gardé en VPReg.stg${SAVES_BACKUP_SUFFIX})` : ''}.`); // i18n-ignore : journal
  return done.taken;
}

// ---------------------------------------------------------------------------
// Migration, une seule fois par entrée

export const MANAGED_MIGRATION_FILE = 'migration-vpx-gere.json';

export interface ManagedMigrationState {
  /** Ancien identifiant → identifiant de la copie gérée. */
  done: Record<string, string>;
}

export function readManagedMigration(dataDir: string): ManagedMigrationState {
  try {
    // lecture entière : petit fichier d'état
    const raw = JSON.parse(fs.readFileSync(path.join(dataDir, MANAGED_MIGRATION_FILE), 'utf8')) as { done?: unknown };
    const done: Record<string, string> = {};
    if (raw.done && typeof raw.done === 'object') {
      for (const [k, v] of Object.entries(raw.done)) if (typeof v === 'string') done[k] = v;
    }
    return { done };
  } catch {
    return { done: {} };
  }
}

export function writeManagedMigration(dataDir: string, state: ManagedMigrationState): void {
  fs.mkdirSync(dataDir, { recursive: true });
  writeFileAtomic(path.join(dataDir, MANAGED_MIGRATION_FILE), JSON.stringify(state, null, 2) + '\n');
}

/** Une entrée de la liste à migrer : d'une autre installation (pas gérée), d'une série que Cyber Pinball gère. */
export function needsManagedMigration(entry: { id: string; exe: string; version: string; managed?: boolean }, state: ManagedMigrationState, ownVersion?: string): boolean {
  if (entry.managed || state.done[entry.id]) return false;
  return managedVpxFor(entry.version, vpxArchitecture(entry.exe), ownVersion) !== undefined;
}
