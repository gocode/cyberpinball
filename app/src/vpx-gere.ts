// VPX classique géré par Cyber Pinball (vpx-gere.ts du cœur) : installation de la copie, registre de VPX 10.7 et
// 10.6 (emprunté le temps d'une partie, registre-emprunt.ts), inscription COM de VPinMAME et de B2S Server, migration
// des anciennes entrées.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  componentPaths,
  copyVpRegStorages,
  layoutOf,
  tLater,
  managedVpxFor,
  managedVpxId,
  managedVpxOfId,
  needsManagedMigration,
  peFileVersion,
  readInfo,
  readManagedMigration,
  readOtherVpx,
  vpxArchitecture,
  completeMusic,
  completeScripts,
  readVpxScript,
  vp10PlayerPlan,
  vpxChoiceOf,
  replaceVpxChoice,
  writeFileAtomic,
  writeManagedMigration,
  writeOtherVpx,
  type DownloadManager,
  type ManagedVpx,
  type OtherVpx,
  type RegistryValues,
  type VpxArch,
} from '@cyberpinball/core';
import { componentStatus, installComponent, loadManifest, type Component } from '@cyberpinball/installer';

export const VP10_PLAYER_KEY = 'HKCU\\Software\\Visual Pinball\\VP10\\Player';

/** Le registre, derrière une interface : les essais en fournissent un en mémoire. */
export interface RegistryPort {
  read(key: string): RegistryValues;
  write(key: string, name: string, value: number): void;
  /** Retire une valeur (la rendre absente, comme avant l'emprunt). */
  delete(key: string, name: string): void;
}

/** reg.exe : la lecture rend les valeurs REG_DWORD en nombres, les autres en texte. */
export const windowsRegistry: RegistryPort = {
  read(key) {
    const r = spawnSync('reg', ['query', key], { encoding: 'utf8', windowsHide: true });
    const values: RegistryValues = {};
    if (r.status !== 0) return values;
    for (const line of r.stdout.split(/\r?\n/)) {
      const m = /^\s+(\S+)\s+(REG_\w+)\s*(.*)$/.exec(line);
      if (!m) continue;
      values[m[1]!] = m[2] === 'REG_DWORD' ? Number.parseInt(m[3]!, 16) : m[3]!;
    }
    return values;
  },
  write(key, name, value) {
    const r = spawnSync('reg', ['add', key, '/v', name, '/t', 'REG_DWORD', '/d', String(value), '/f'], { encoding: 'utf8', windowsHide: true });
    if (r.status !== 0) throw new Error(r.stderr.trim() || `registry write failed: code ${r.status}`);
  },
  delete(key, name) {
    const r = spawnSync('reg', ['delete', key, '/v', name, '/f'], { encoding: 'utf8', windowsHide: true });
    if (r.status !== 0) throw new Error(r.stderr.trim() || `registry delete failed: code ${r.status}`);
  },
};

/** Inscription COM d'un ProgID dans l'architecture de la copie (HKLM ou HKCU, vue 64 ou 32 bits). */
export function comRegistered(progId: string, arch: VpxArch, run: (args: string[]) => number | null = (args) => spawnSync('reg', args, { windowsHide: true }).status): boolean {
  const view = arch === 'x64' ? '/reg:64' : '/reg:32';
  return ['HKLM', 'HKCU'].some((hive) => run(['query', `${hive}\\SOFTWARE\\Classes\\${progId}\\CLSID`, view]) === 0);
}

/** Ce que la copie gérée a besoin de trouver inscrit en COM (le médecin le dit à la fiche de la table). */
export const MANAGED_COM_PROGIDS = ['VPinMAME.Controller', 'B2S.Server'];

/** Les inscriptions COM qui manquent pour l'architecture de cette copie. */
export function missingCom(arch: VpxArch, run?: (args: string[]) => number | null): string[] {
  return MANAGED_COM_PROGIDS.filter((p) => !comRegistered(p, arch, run));
}

export interface ManagedHost {
  root: string;
  dataDir: string;
  ownVersion: string | undefined;
  log(line: string): void;
  /** L'écran de jeu de Cyber Pinball, undefined quand il n'est pas connu. */
  playfield(): { index: number; width: number; height: number } | undefined;
  /** Nombre d'écrans branchés. */
  displayCount(): number;
  /** La file des téléchargements : l'archive d'une copie y est suivie. */
  downloads?: () => DownloadManager | undefined;
}

function entryOf(root: string, m: ManagedVpx): Component | undefined {
  return loadManifest().find((c) => c.id === 'vpx-classique' && c.version === m.version);
}

/** L'exécutable de la copie quand elle est installée. */
export function managedExe(root: string, m: ManagedVpx): string | undefined {
  const entry = entryOf(root, m);
  return entry ? componentStatus(root, entry).executable : undefined;
}

/** L'entrée de liste d'une copie, installée ou à installer (chemin attendu, version du manifeste). */
export function managedEntry(root: string, m: ManagedVpx): OtherVpx {
  const installed = managedExe(root, m);
  let version = m.shown;
  if (installed) {
    try {
      // lecture entière : exécutable de VPX installé par nous, quelques dizaines de Mo
      version = peFileVersion(fs.readFileSync(installed)) ?? version;
    } catch {
      // le numéro du manifeste reste
    }
  }
  return {
    id: managedVpxId(m),
    exe: installed ?? path.join(componentPaths(root, 'emulators/vpx', m.version).version, m.exe),
    version,
    managed: true,
  };
}

/** L'entrée d'une copie gérée pour l'exécutable d'origine d'une table, ou undefined (série non gérée, ou celle de notre VPX). */
export function managedEntryFor(root: string, exe: string, exeVersion: string | undefined, ownVersion: string | undefined): OtherVpx | undefined {
  const m = managedVpxFor(exeVersion, vpxArchitecture(exe), ownVersion);
  return m ? managedEntry(root, m) : undefined;
}

/**
 * Complète le registre de VPX 10 pour la copie : les valeurs absentes seulement, d'après l'écran de jeu de Cyber Pinball.
 * `reg` est le port de l'emprunt d'une partie (openRegistryLoan) : jamais le registre directement, il est commun à
 * tous les VPX 10 du PC et doit être rendu à la fin.
 */
export function completeVp10Registry(host: ManagedHost, label: string, reg: RegistryPort): number {
  const field = host.playfield();
  if (!field) return 0;
  const plan = vp10PlayerPlan(reg.read(VP10_PLAYER_KEY), { Display: field.index, FullScreen: 1, Width: field.width, Height: field.height }, host.displayCount());
  let n = 0;
  for (const [name, value] of Object.entries(plan.add)) {
    reg.write(VP10_PLAYER_KEY, name, value);
    host.log(`VPX géré (${label}) : registre ${name} = ${value}, absent, écrit d'après les écrans de Cyber Pinball.`); // i18n-ignore : journal
    n++;
  }
  for (const fix of plan.fix) {
    reg.write(VP10_PLAYER_KEY, fix.name, fix.to);
    host.log(`VPX géré (${label}) : registre ${fix.name} = ${fix.from} corrigé en ${fix.to}, cet écran de jeu n'existe plus.`); // i18n-ignore : journal
    n++;
  }
  return n;
}

const listListeners: (() => void)[] = [];

/** La liste des autres VPX a été écrite ici : le menu qui la garde en mémoire la relit. */
export function onManagedListChanged(listener: () => void): void {
  listListeners.push(listener);
}

/** La liste avec l'entrée de la copie (remplacée si déjà là), écrite dans les données. */
export function registerManaged(host: ManagedHost, entry: OtherVpx, replacing?: string): OtherVpx[] {
  const list = readOtherVpx(host.dataDir).filter((v) => v.id !== entry.id && v.id !== replacing);
  const next = [...list, entry];
  writeOtherVpx(host.dataDir, next);
  for (const listener of listListeners) listener();
  return next;
}

/**
 * Prépare une copie : installée à côté sans repointer « current », inscrite dans la liste, scripts complétés d'après
 * l'installation d'origine (`originExe`), registre complété. Rend l'entrée.
 */
export async function prepareManaged(host: ManagedHost, m: ManagedVpx, originExe?: string, onProgress?: (received: number, total: number) => void): Promise<OtherVpx> {
  const component = entryOf(host.root, m);
  if (!component) throw new Error(`VPX ${m.version} absent du manifeste`); // i18n-ignore : journal
  const status = componentStatus(host.root, component);
  if (!status.installed) {
    host.log(`VPX géré : installation de VPX ${m.shown} (${m.arch}) dans ${status.paths.version}.`); // i18n-ignore : journal
    const archive = path.join(layoutOf(host.root).downloads, path.basename(new URL(component.url).pathname));
    const job = host.downloads?.()?.track({
      id: `vpx-gere-${m.version}`,
      kind: 'component',
      title: tLater('Visual Pinball X {version}', { version: m.shown }),
      source: { kind: 'http', label: 'github.com' },
      files: [{ ref: component.url, name: path.basename(archive), bytes: component.size, dest: archive, part: `${archive}.part` }],
      back: { screen: 'downloads' },
      resumable: true,
    });
    try {
      await installComponent(host.root, component, (received, total) => { job?.progress(received, total); onProgress?.(received, total); }, { activate: false });
    } catch (error) {
      job?.fail(fs.existsSync(`${archive}.part`) ? 'network' : 'http', (error as Error).message);
      throw error;
    }
    job?.done([{ index: 0, file: archive }]);
  }
  const known = readOtherVpx(host.dataDir).find((v) => v.id === managedVpxId(m))?.origins ?? [];
  const origin = originExe && fs.existsSync(originExe) ? path.dirname(originExe) : undefined;
  const origins = origin && !known.some((o) => o.toLowerCase() === origin.toLowerCase()) ? [...known, origin] : known;
  const entry: OtherVpx = { ...managedEntry(host.root, m), ...(origins.length ? { origins } : {}) };
  completeFromOrigins(entry, host.log);
  // Le registre de VPX 10 n'est plus complété ici : il est commun à tous les VPX 10 du PC, il s'emprunte le temps
  // d'une partie (registre-emprunt.ts, completeVp10Registry avec le port de l'emprunt).
  registerManaged(host, entry);
  return entry;
}

/**
 * Scripts et musiques des installations d'origine d'une copie gérée, complétés (seulement ce qui manque) : à sa
 * préparation et avant chaque partie, pour qu'une musique ou un script ajouté depuis chez l'autre installation suive.
 */
export function completeFromOrigins(entry: OtherVpx, log: (line: string) => void): void {
  if (!entry.managed) return;
  const own = path.dirname(entry.exe);
  for (const origin of entry.origins ?? []) {
    if (!fs.existsSync(origin)) continue;
    const scripts = completeScripts(origin, own);
    if (scripts.length) log(`VPX géré (${entry.id}) : ${scripts.length} script(s) .vbs repris de ${origin}.`); // i18n-ignore : journal
    const music = completeMusic(origin, own);
    if (music.length) log(`VPX géré (${entry.id}) : ${music.length} musique(s) reprise(s) de ${origin} (${music.slice(0, 5).join(', ')}${music.length > 5 ? '…' : ''}).`); // i18n-ignore : journal
  }
}

export interface MigrationTable {
  file: string;
  infoFile: string;
  info: { [key: string]: unknown };
}

/**
 * Migration, une fois par entrée : les VPX d'autres installations (10.7, 10.6) de la liste, et les tables qui les ont
 * choisis, passent sur la copie gérée de la même série et architecture ; le VPReg.stg de ces tables est recopié. Une
 * installation qui échoue (hors ligne) n'est pas notée : elle se retente au démarrage suivant. Rend le nombre d'entrées migrées.
 */
export async function migrateToManagedVpx(host: ManagedHost, tables: MigrationTable[]): Promise<number> {
  const state = readManagedMigration(host.dataDir);
  let migrated = 0;
  for (const entry of readOtherVpx(host.dataDir, host.ownVersion)) {
    if (!needsManagedMigration(entry, state, host.ownVersion)) continue;
    const m = managedVpxFor(entry.version, vpxArchitecture(entry.exe), host.ownVersion)!;
    try {
      const managed = await prepareManaged(host, m, entry.exe);
      const originDir = path.dirname(entry.exe);
      const mine = tables.filter((t) => vpxChoiceOf(t.info, t.file) === entry.id);
      for (const table of mine) {
        const script = readScript(table.file);
        if (script) copyVpRegStorages(originDir, path.dirname(managed.exe), script, host.log, `${path.basename(table.file)}`);
        // Relu sur le disque : plusieurs versions partagent le .info d'un dossier.
        const info = replaceVpxChoice(readInfo(table.infoFile), entry.id, managed.id);
        writeFileAtomic(table.infoFile, JSON.stringify(info, null, 2) + '\n');
        table.info = info;
      }
      registerManaged(host, managed, entry.id);
      state.done[entry.id] = managed.id;
      writeManagedMigration(host.dataDir, state);
      host.log(`VPX géré : ${entry.exe} (${entry.version}) remplacé par la copie ${managed.id}, ${mine.length} table${mine.length > 1 ? 's' : ''} passée${mine.length > 1 ? 's' : ''} dessus.`); // i18n-ignore : journal
      migrated++;
    } catch (error) {
      host.log(`VPX géré : migration de ${entry.exe} impossible pour l'instant (${(error as Error).message}), reprise au prochain démarrage.`); // i18n-ignore : journal
    }
  }
  return migrated;
}

function readScript(tableFile: string): string | undefined {
  try {
    // lecture entière : script de table, quelques centaines de Ko au plus
    return fs.readFileSync(tableFile.replace(/\.vpx$/i, '.vbs'), 'latin1');
  } catch {
    return readVpxScript(tableFile);
  }
}

/** Ce que l'écran des tables (library.ts) demande à la copie gérée. */
export interface ManagedVpxPort {
  /** L'entrée de la copie qui jouerait une table dont l'autre installation lançait cet exécutable ; undefined : aucune. */
  entryFor(exe: string, version: string | undefined): OtherVpx | undefined;
  /** Installe la copie (id « vpx-10.7.4-x64 ») si elle manque, complète scripts et registre, l'inscrit dans la liste. */
  prepare(id: string, originExe?: string, onProgress?: (received: number, total: number) => void): Promise<OtherVpx>;
  /** La liste des autres VPX a changé (installation, migration) : à relire. */
  onListChanged(listener: () => void): void;
  /** Inscriptions COM qui manquent pour l'architecture de cette copie (VPinMAME.Controller, B2S.Server) ; undefined : pas une copie gérée. */
  missingCom(id: string): { missing: string[]; bits: 32 | 64 } | undefined;
}

export function createManagedPort(host: () => ManagedHost | undefined): ManagedVpxPort {
  return {
    entryFor: (exe, version) => {
      const h = host();
      return h ? managedEntryFor(h.root, exe, version, h.ownVersion) : undefined;
    },
    prepare: (id, originExe, onProgress) => {
      const h = host();
      const m = managedVpxOfId(id);
      if (!h || !m) return Promise.reject(new Error(`VPX ${id} inconnu`)); // i18n-ignore : journal
      return prepareManaged(h, m, originExe, onProgress);
    },
    onListChanged: onManagedListChanged,
    missingCom: (id) => {
      const m = managedVpxOfId(id);
      return m ? { missing: missingCom(m.arch), bits: m.arch === 'x64' ? 64 : 32 } : undefined;
    },
  };
}
