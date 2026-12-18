// Light update, made safe (17/12/2026: a player's cabinet, on the pre-release channel, lost Cyber
// Pinball six times out of eight updates: after each failure it no longer started at all, two
// CyberPinball.exe stayed in the Task Manager, and the next launch started the same update again).
//
// What this file holds, around app/src/maj-legere.ts (the helper that swaps app\resources\app):
// - repairAppDir: the folder of the application is never left absent or half replaced. The swap
//   (swapAppDir, update.ts) only renames folders; whatever state an interrupted or failed swap
//   leaves, the next process that runs (the next helper, the application itself) puts it right.
// - the files of the operation, next to the download (updateFiles): the helper's log, the marker of
//   the swap in progress (a launch made meanwhile waits for it, and says why) and the witness the
//   relaunched version writes once it really runs (the helper puts the old one back without it).
// - the failure guard, in the data folder: an update that failed is not started again at every
//   launch (updateFailures), waits growing with the failures, until one succeeds. An update
//   asked by hand is never blocked.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { renameWithRetry, writeFileAtomic, type RenameRetryOptions } from './atomicwrite';

/** Suffix of the folder kept aside during a swap (the old version). */
export const APP_PREVIOUS_SUFFIX = '.precedente';
/** Suffix of the folder holding the new version before it takes the place (same drive: a rename). */
export const APP_FRESH_SUFFIX = '.nouvelle';
/** Suffix of a replaced folder that did not hold a whole application, before it is erased. */
export const APP_BROKEN_SUFFIX = '.cassee';

/** Failure guard, in the data folder. */
export const UPDATE_FAILURES_FILE = 'mise-a-jour-echecs.json';

/** A folder that holds a whole application (what unpackAppPackage checks before a swap). */
export function isAppFolder(dir: string): boolean {
  return fs.existsSync(path.join(dir, 'package.json')) && fs.existsSync(path.join(dir, 'dist', 'main.js'));
}

function removeQuietly(dir: string): void {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    // Held for now: tried again at the next repair.
  }
}

export interface RepairResult {
  /** The old version (or the new one, whole) was put back in the place of the application. */
  restored: boolean;
  /** Leftovers erased (<app>.nouvelle, <app>.cassee). */
  removed: string[];
  /** The folder could not be put back: the message of the last error. */
  error?: string;
}

/**
 * Puts the application folder right after an interrupted or failed swap (process killed between two
 * renames, a rename refused, the old one not put back):
 * - absent, with the old version aside (<app>.precedente): the old one is put back;
 * - absent, with only a whole new version aside (<app>.nouvelle): that one takes the place;
 * - present but incomplete, with a whole old version aside: the old one is put back;
 * then <app>.nouvelle and <app>.cassee are erased. A whole application in place keeps its
 * <app>.precedente: removing it is done once the new version has shown it runs.
 * Never throws.
 */
export function repairAppDir(appDir: string, opts: RenameRetryOptions = {}): RepairResult {
  const previous = `${appDir}${APP_PREVIOUS_SUFFIX}`;
  const fresh = `${appDir}${APP_FRESH_SUFFIX}`;
  const broken = `${appDir}${APP_BROKEN_SUFFIX}`;
  const result: RepairResult = { restored: false, removed: [] };
  const move = (from: string, to: string) => renameWithRetry(from, to, { delaysMs: [100, 250, 500, 1_000, 2_000], ...opts });
  try {
    if (!fs.existsSync(appDir)) {
      const source = fs.existsSync(previous) ? previous : isAppFolder(fresh) ? fresh : undefined;
      if (source) {
        move(source, appDir);
        result.restored = true;
      }
    } else if (!isAppFolder(appDir) && isAppFolder(previous)) {
      removeQuietly(broken);
      move(appDir, broken);
      try {
        move(previous, appDir);
      } catch (error) {
        // The broken one back in its place rather than nothing.
        move(broken, appDir);
        throw error;
      }
      result.restored = true;
    }
  } catch (error) {
    result.error = (error as Error).message;
  }
  if (fs.existsSync(appDir)) {
    for (const leftover of [fresh, broken]) {
      if (!fs.existsSync(leftover)) continue;
      removeQuietly(leftover);
      if (!fs.existsSync(leftover)) result.removed.push(leftover);
    }
  }
  return result;
}

// ---------- Files of the operation, next to the download ----------

export interface UpdateFiles {
  /** The helper's log, appended to at each attempt. */
  log: string;
  /** The swap in progress: the helper's pid, the version, the start. */
  inProgress: string;
  /** Written by the relaunched version once it runs. */
  witness: string;
}

/** Files of the light update in the download folder of the update (updateDownloadsDir). */
export function updateFiles(downloadDir: string): UpdateFiles {
  return {
    log: path.join(downloadDir, 'maj-legere.txt'),
    inProgress: path.join(downloadDir, 'maj-legere.en-cours.json'),
    witness: path.join(downloadDir, 'maj-legere.temoin.json'),
  };
}

/** Environment variable by which the helper gives the relaunched application the path of the witness. */
export const UPDATE_WITNESS_ENV = 'CYBERPINBALL_MAJ_TEMOIN';

/** The helper is at work for at most this long: a marker older than that is a leftover. */
export const SWAP_MAX_MS = 10 * 60_000;

export interface SwapMarker {
  pid: number;
  version: string;
  started: string;
}

export function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: it exists, but is not ours to signal.
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

export function writeSwapMarker(file: string, marker: SwapMarker): void {
  writeFileAtomic(file, `${JSON.stringify(marker)}\n`);
}

export function clearSwapMarker(file: string): void {
  fs.rmSync(file, { force: true });
}

/**
 * The swap in progress, if any: its helper still runs and began less than SWAP_MAX_MS ago. A
 * leftover (helper gone, or too old) is erased and gives undefined.
 */
export function activeSwap(file: string, now = Date.now(), alive: (pid: number) => boolean = pidAlive): SwapMarker | undefined {
  let marker: SwapMarker | undefined;
  try {
    marker = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, '')) as SwapMarker;
  } catch {
    return undefined;
  }
  const started = Date.parse(marker?.started ?? '');
  if (typeof marker?.pid === 'number' && Number.isFinite(started) && now - started < SWAP_MAX_MS && alive(marker.pid)) return marker;
  fs.rmSync(file, { force: true });
  return undefined;
}

/** The relaunched version says it runs: its version, its process. */
export function writeWitness(file: string, version: string): void {
  writeFileAtomic(file, `${JSON.stringify({ version, pid: process.pid, at: new Date().toISOString() })}\n`);
}

export function readWitnessVersion(file: string): string | undefined {
  try {
    const version = (JSON.parse(fs.readFileSync(file, 'utf8')) as { version?: unknown }).version;
    return typeof version === 'string' ? version : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Waits for the witness of `version`. 'seen': it is there. 'gone': `gone()` says the relaunched
 * process ended without writing it. 'late': the time is up.
 */
export async function waitForWitness(
  file: string,
  version: string,
  opts: { timeoutMs: number; pollMs?: number; gone?: () => boolean },
): Promise<'seen' | 'gone' | 'late'> {
  const end = Date.now() + opts.timeoutMs;
  for (;;) {
    if (readWitnessVersion(file) === version) return 'seen';
    if (opts.gone?.()) return readWitnessVersion(file) === version ? 'seen' : 'gone';
    if (Date.now() >= end) return 'late';
    await new Promise((r) => setTimeout(r, opts.pollMs ?? 500));
  }
}

// ---------- The helper's log, kept and shown ----------

/** Start of an attempt in the helper's log (the first line it writes). */
export const SWAP_LOG_START = 'Mise à jour légère vers '; // i18n-ignore : journal

/** The lines of the last attempt (from its start line) for `version`, at most `max`; empty if none. */
export function lastSwapLines(text: string, version: string, max = 60): string[] {
  const lines = text.split(/\r?\n/).filter(Boolean);
  let from = -1;
  lines.forEach((line, i) => {
    // One ISO date (24 characters) and a space, then the text.
    if (line.slice(25).startsWith(`${SWAP_LOG_START}${version} :`)) from = i;
  });
  return from < 0 ? [] : lines.slice(from, from + max);
}

// ---------- Failure guard ----------

export interface UpdateFailures {
  /** Failures since the last update that succeeded. */
  failures: number;
  /** Version the last failed attempt aimed at. */
  to: string;
  /** Date of the last failure (ISO 8601). */
  last: string;
}

/** Wait after a failure before the update starts again by itself at launch: 6 h, then 24 h, then 72 h. */
export function updateRetryDelayMs(failures: number): number {
  if (failures <= 0) return 0;
  return (failures === 1 ? 6 : failures === 2 ? 24 : 72) * 3_600_000;
}

export function loadUpdateFailures(dataDir: string): UpdateFailures | undefined {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(dataDir, UPDATE_FAILURES_FILE), 'utf8').replace(/^﻿/, '')) as Partial<UpdateFailures>;
    if (typeof raw.failures !== 'number' || raw.failures < 1 || typeof raw.last !== 'string' || !Number.isFinite(Date.parse(raw.last))) return undefined;
    return { failures: Math.floor(raw.failures), to: typeof raw.to === 'string' ? raw.to : '', last: raw.last };
  } catch {
    return undefined;
  }
}

/** One more failure: counted once per attempt (the startup that finds the attempt failed). */
export function recordUpdateFailure(dataDir: string, to: string, now = new Date()): UpdateFailures {
  const record: UpdateFailures = { failures: (loadUpdateFailures(dataDir)?.failures ?? 0) + 1, to, last: now.toISOString() };
  writeFileAtomic(path.join(dataDir, UPDATE_FAILURES_FILE), `${JSON.stringify(record, null, 2)}\n`);
  return record;
}

/** An update succeeded: the guard is lifted. */
export function clearUpdateFailures(dataDir: string): void {
  fs.rmSync(path.join(dataDir, UPDATE_FAILURES_FILE), { force: true });
}

/**
 * The update by itself at launch is held back: the last attempt failed less than
 * updateRetryDelayMs ago. Undefined when it may start. (An update asked for by hand ignores this.)
 */
export function autoUpdateHeldBack(dataDir: string, now = Date.now()): (UpdateFailures & { until: string }) | undefined {
  const record = loadUpdateFailures(dataDir);
  if (!record) return undefined;
  const until = Date.parse(record.last) + updateRetryDelayMs(record.failures);
  return now < until ? { ...record, until: new Date(until).toISOString() } : undefined;
}
