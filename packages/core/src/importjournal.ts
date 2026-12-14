// Import reprenable : la copie d'une installation (des centaines de tables reprises d'une ancienne
// installation) avance table par table, note ce qui est fini sur le disque, et reprend où elle
// s'est arrêtée après n'importe quelle interruption (disque plein, fermeture, veille, plantage).
//
// Défaut constaté : « Installer » copiait tout d'un bloc, sans trace. Une coupure laissait des tables
// à moitié installées après une longue attente, et relancer refaisait tout (ou échouait sur les
// originaux déjà déplacés).
//
// Le principe, en quatre invariants (fixés par import-reprenable.test.ts) :
//  1. Le journal est écrit avant la copie : travail.json (le plan, une fois) et etat.json (petit,
//     réécrit après chaque table, jamais à moitié : writeFileAtomic).
//  2. Aucun fichier n'est visible à moitié : une copie s'écrit sous un nom provisoire puis se
//     renomme (copytree.ts), le .info d'une table s'écrit en dernier.
//  3. Reprendre refait la table interrompue sans rien dupliquer : ce qui est arrivé (mêmes octets)
//     reste, le reste se complète, les noms provisoires sont balayés (sweepPartialCopies).
//  4. Le résultat d'une reprise est celui d'une copie sans coupure. L'installation d'origine n'est
//     jamais modifiée par le journal : il ne lit que le plan, et ne touche qu'à ses propres fichiers.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { findPartialCopies } from './copytree';
import { applyOps, isInside, moveToTrash, pruneEmptyDirs, sizeOf, type FileOp } from './fileops';
import { applyRomImport, tableImportActions, type ImportAction, type ImportContext, type RomImport, type TablePlan } from './tableimport';

/** Ce que « Installer » copie : les tables, puis les ROM, puis les archives déplacées. */
export interface InstallJob extends ImportContext {
  tables: TablePlan[];
  roms: RomImport[];
  /** Archives importées en déplacement : à la corbeille une fois leur contenu en place. */
  archives: string[];
}

export type InstallUnitKind = 'table' | 'rom' | 'archive';

/** Où en est la copie : rendu à chaque table, au début et à la fin. */
export interface InstallProgress {
  /** Rang de l'élément (1 pour le premier), sur `total`. */
  index: number;
  total: number;
  kind: InstallUnitKind;
  label: string;
  /** Tables : rang de la table sur le nombre de tables. */
  tableIndex?: number;
  tables: number;
  /** Taille déjà traitée, élément en cours non compris tant qu'il n'est pas fini. */
  bytes: number;
  phase: 'start' | 'done';
  /** Reprise d'un import interrompu. */
  resumed: boolean;
}

/** Ce qui est écrit sur le disque après chaque élément. */
export interface JournalState {
  version: 1;
  id: string;
  startedAt: string;
  updatedAt: string;
  total: number;
  /** Éléments finis : les `next` premiers. */
  next: number;
  bytes: number;
  /** Élément commencé, pas fini : ses morceaux finis, à ne pas refaire. */
  current?: { unit: number; done: string[] };
  status: 'running' | 'stopped' | 'done';
  error?: string;
}

/** Un import resté inachevé, tel que le lancement suivant le propose. */
export interface PendingInstall {
  id: string;
  startedAt: string;
  updatedAt: string;
  tables: number;
  tablesDone: number;
  total: number;
  done: number;
  bytes: number;
  /** Titre de la table interrompue au milieu. */
  interrupted?: string;
  error?: string;
  /** La copie est finie ; ce qui la suit (cadrage d'origine, médias, collections) ne l'est pas (app/src/import-suite.ts). */
  finishing?: boolean;
}

export interface InstallHooks {
  onProgress?: (progress: InstallProgress) => void;
  /** Avant chaque morceau d'un élément (essais : une coupure à chaque étape). */
  beforeAction?: (unit: number, key: string) => void;
}

const JOB_FILE = 'travail.json';
const STATE_FILE = 'etat.json';

interface Unit {
  kind: InstallUnitKind;
  label: string;
  bytes: number;
  folders: string[];
  actions(resume: boolean): ImportAction[];
}

function unitsOf(job: InstallJob): Unit[] {
  const ctx: ImportContext = { trashDir: job.trashDir, cleanupRoots: job.cleanupRoots };
  const units: Unit[] = [];
  for (const table of job.tables) {
    units.push({
      kind: 'table',
      label: table.title,
      bytes: table.steps.filter((s) => !s.zip).reduce((sum, s) => sum + sizeOf(s.from), 0),
      folders: [table.folder],
      actions: () => tableImportActions(table, ctx),
    });
  }
  for (const rom of job.roms) {
    units.push({
      kind: 'rom',
      label: rom.name,
      bytes: rom.versions[rom.keep]?.size ?? 0,
      folders: [path.dirname(rom.to), ...rom.links.map((l) => l.folder)],
      actions: () => [{ key: 'rom', run: (resume) => applyRomResuming(rom, ctx, resume) }],
    });
  }
  job.archives.forEach((archive, i) => {
    units.push({
      kind: 'archive',
      label: path.basename(archive),
      bytes: 0,
      folders: [],
      actions: () => [{ key: `a${i}`, run: () => void (fs.existsSync(archive) && moveToTrash(archive, ctx)) }],
    });
  });
  return units;
}

/** Les opérations d'une ROM, rejouées après une coupure : ce qui est fait est laissé, ce qui manque se fait. */
function applyRomResuming(rom: RomImport, ctx: ImportContext, resume: boolean): void {
  if (!resume) return applyRomImport(rom, ctx);
  const ops = rom.ops
    .filter((o) => !((o.op === 'trash' || o.op === 'delete') && !fs.existsSync(o.path)))
    .filter((o) => !(o.op === 'move' && !fs.existsSync(o.from) && !fs.existsSync(o.to)))
    // Un zip refait dont les pièces ont déjà été rangées ailleurs : il est fini.
    .filter((o) => !(o.op === 'zip' && fs.existsSync(o.to) && o.files.some((f) => !fs.existsSync(f.from))))
    .map((o): FileOp => (o.op === 'move' || o.op === 'copy' ? { ...o, resume: true } : o));
  applyOps(ops, ctx);
  for (const from of [rom.versions[rom.keep]?.from, ...rom.unused.map((u) => u.from)]) {
    if (!from) continue;
    const root = ctx.cleanupRoots.find((r) => isInside(from, r));
    if (root) pruneEmptyDirs(path.dirname(from), root);
  }
}

// ---------- Journal sur le disque ----------

function readJson<T>(file: string): T | undefined {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
  } catch {
    return undefined;
  }
}

function writeState(dir: string, state: JournalState): void {
  state.updatedAt = new Date().toISOString();
  writeFileAtomic(path.join(dir, STATE_FILE), JSON.stringify(state) + '\n');
}

/** Le journal d'un import inachevé, s'il y en a un : travail et état lisibles tous les deux. */
export function pendingInstall(dir: string): PendingInstall | undefined {
  const state = readJson<JournalState>(path.join(dir, STATE_FILE));
  const job = readJson<InstallJob>(path.join(dir, JOB_FILE));
  if (!state || !job || state.version !== 1 || state.status === 'done' || state.next >= state.total) return undefined;
  const tablesDone = Math.min(state.next, job.tables.length);
  const current = state.current?.unit;
  return {
    id: state.id,
    startedAt: state.startedAt,
    updatedAt: state.updatedAt,
    tables: job.tables.length,
    tablesDone,
    total: state.total,
    done: state.next,
    bytes: state.bytes,
    ...(current !== undefined && current < job.tables.length ? { interrupted: job.tables[current]!.title } : {}),
    ...(state.error ? { error: state.error } : {}),
  };
}

/** Abandonne l'import inachevé : le journal s'efface, ce qui est installé reste, les fichiers provisoires partent. */
export function discardInstall(dir: string): void {
  const job = readJson<InstallJob>(path.join(dir, JOB_FILE));
  if (job) for (const table of job.tables) sweepPartialCopies(table.folder);
  fs.rmSync(dir, { recursive: true, force: true });
}

// ---------- Fichiers à moitié ----------

/** Les efface ; rend ceux qui sont partis. Un fichier tenu ouvert par un autre programme reste (et sera revu). */
export function sweepPartialCopies(folder: string): string[] {
  const gone: string[] = [];
  for (const file of findPartialCopies(folder)) {
    try {
      fs.rmSync(file, { force: true });
      gone.push(file);
    } catch {
      // Tenu ouvert : le prochain balayage le reprend.
    }
  }
  return gone;
}

// ---------- Exécution ----------

export class InstallPendingError extends Error {}

/**
 * Commence l'installation : le journal d'abord, puis la copie table par table. Une erreur arrête la
 * copie et garde le journal : l'import se reprend (resumeInstall).
 */
export function runInstall(dir: string, job: InstallJob, hooks: InstallHooks = {}): void {
  if (pendingInstall(dir)) throw new InstallPendingError('Un import inachevé attend d’être repris ou abandonné.'); // i18n-ignore : erreur de programmation
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const units = unitsOf(job);
  writeFileAtomic(path.join(dir, JOB_FILE), JSON.stringify(job));
  const now = new Date().toISOString();
  const state: JournalState = { version: 1, id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, startedAt: now, updatedAt: now, total: units.length, next: 0, bytes: 0, status: 'running' };
  writeState(dir, state);
  execute(dir, job, units, state, hooks, false);
}

/** Reprend l'import inachevé là où il s'est arrêté. Faux s'il n'y en a pas. */
export function resumeInstall(dir: string, hooks: InstallHooks = {}): boolean {
  const state = readJson<JournalState>(path.join(dir, STATE_FILE));
  const job = readJson<InstallJob>(path.join(dir, JOB_FILE));
  if (!state || !job || !pendingInstall(dir)) return false;
  const units = unitsOf(job);
  state.status = 'running';
  delete state.error;
  execute(dir, job, units, state, hooks, true);
  return true;
}

function execute(dir: string, job: InstallJob, units: Unit[], state: JournalState, hooks: InstallHooks, resumed: boolean): void {
  const tables = job.tables.length;
  const report = (i: number, phase: 'start' | 'done') => {
    const unit = units[i]!;
    hooks.onProgress?.({ index: i + 1, total: units.length, kind: unit.kind, label: unit.label, ...(unit.kind === 'table' ? { tableIndex: i + 1 } : {}), tables, bytes: state.bytes, phase, resumed });
  };
  try {
    for (let i = state.next; i < units.length; i++) {
      const unit = units[i]!;
      // L'élément commencé avant la coupure : ses fichiers provisoires partent, ses morceaux notés ne sont pas refaits.
      const resume = state.current?.unit === i;
      if (resume) for (const folder of unit.folders) sweepPartialCopies(folder);
      const doneKeys = resume ? state.current!.done : [];
      state.current = { unit: i, done: doneKeys };
      writeState(dir, state);
      report(i, 'start');
      for (const action of unit.actions(resume)) {
        if (doneKeys.includes(action.key)) continue;
        hooks.beforeAction?.(i, action.key);
        action.run(resume);
        doneKeys.push(action.key);
        writeState(dir, state);
      }
      state.next = i + 1;
      state.bytes += unit.bytes;
      delete state.current;
      writeState(dir, state);
      report(i, 'done');
    }
  } catch (error) {
    state.status = 'stopped';
    state.error = (error as Error).message;
    try {
      writeState(dir, state);
    } catch {
      // Disque plein : l'état d'avant la coupure suffit pour reprendre.
    }
    throw error;
  }
  // Fini : le journal part. Les noms provisoires d'une écriture atomique oubliée dans son dossier aussi.
  fs.rmSync(dir, { recursive: true, force: true });
}
