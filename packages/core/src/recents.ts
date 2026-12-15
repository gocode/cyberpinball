// Récents : tout fichier téléchargé, du plus récent au plus ancien, où qu'il ait été rangé,
// comme l'option « Récents » d'un téléphone (15/12/2026 : après une installation ratée, il
// fallait chercher partout le fichier reçu).
//
// Trois sources, fusionnées en une liste :
// - la zone de téléchargements (<racine>\downloads), décrite par downloadInventory ;
// - les fichiers que le gestionnaire de téléchargements a écrits ailleurs (dossier d'une table,
//   médias, jeux…) : il les note à chaque fin dans le journal des reçus
//   (<données>\telechargements-recus.json), qui survit au retrait des terminés de la file ;
//   les terminés encore dans la file comptent aussi (reçus avant ce journal) ;
// - les fichiers des 30 derniers jours de Téléchargements de Windows, marqués à part.
// Un fichier déplacé ou effacé depuis disparaît de la liste, sans erreur.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { isPartialDownload } from './acquisition';
import { downloadInventory, downloadKind, insideDownloads, isInternalDownload, type DownloadEntry, type DownloadSources } from './downloads';
import type { DownloadJob, DownloadJobKind } from './downloadqueue';
import { readStoredText, say, t, type StoredText } from './i18n';
import { readJsonFile } from './store';

/** Un fichier reçu par le gestionnaire de téléchargements, là où il a été écrit. */
export interface ReceivedNote {
  file: string;
  /** Fin du téléchargement. */
  at: string;
  /** Téléchargement qui l'a reçu (sa suite, « Installer dans ma bibliothèque », tant qu'il est dans la file). */
  job: string;
  kind: DownloadJobKind;
  /** « Toute la table : Attack from Mars » (dit par say). */
  title: StoredText;
  /** « Bruno », « vpuniverse.com ». */
  source: string;
  /** Table de la borne pour laquelle il a été demandé (écran de retour). */
  table?: string;
}

export const RECEIVED_LOG = 'telechargements-recus.json';
/** Au plus, fichiers gardés dans le journal (les plus anciens partent d'abord). */
export const RECEIVED_MAX = 1000;
/** Téléchargements de Windows : fichiers montrés depuis ce temps. */
export const WINDOWS_RECENT_MS = 30 * 24 * 3600_000;

/**
 * Sortes jamais notées : les morceaux du Juke-box (des centaines par playlist, retrouvés dans le
 * Juke-box) noieraient les tables et les médias.
 */
const NOT_NOTED: readonly DownloadJobKind[] = ['jukebox'];

export function receivedLogFile(dataDir: string): string {
  return path.join(dataDir, RECEIVED_LOG);
}

/** Le journal des reçus ; vide s'il est absent ou illisible (jamais une erreur). */
export function readReceived(dataDir: string): ReceivedNote[] {
  const file = receivedLogFile(dataDir);
  try {
    if (!fs.existsSync(file)) return [];
    const raw = readJsonFile(file) as { files?: unknown };
    if (!Array.isArray(raw.files)) return [];
    return (raw.files as ReceivedNote[]).flatMap((n) => {
      if (!n || typeof n.file !== 'string' || typeof n.at !== 'string' || typeof n.job !== 'string') return [];
      return [{ ...n, title: readStoredText(n.title) ?? '', source: typeof n.source === 'string' ? n.source : '' }];
    });
  } catch {
    return [];
  }
}

/** Fichiers reçus d'un téléchargement fini : ceux qui ont été écrits (pas les sautés). */
export function receivedFromJob(job: DownloadJob): ReceivedNote[] {
  if (job.state !== 'done' || NOT_NOTED.includes(job.kind)) return [];
  const at = job.finished ?? job.updated;
  const table = 'table' in job.back && job.back.screen !== 'friend-library' ? job.back.table : undefined;
  return job.files
    .filter((f) => f.done && !f.skipped && f.file)
    .map((f) => ({ file: path.resolve(f.file!), at, job: job.id, kind: job.kind, title: job.title, source: job.source.label, ...(table ? { table } : {}) }));
}

/** Note les fichiers d'un téléchargement fini (le gestionnaire l'appelle à chaque fin). */
export function noteReceived(dataDir: string, job: DownloadJob): void {
  const fresh = receivedFromJob(job);
  if (!fresh.length) return;
  const keys = new Set(fresh.map((n) => n.file.toLowerCase()));
  // Un fichier reçu de nouveau (même chemin) ne garde que sa dernière réception ; un fichier disparu est oublié.
  const kept = readReceived(dataDir).filter((n) => !keys.has(n.file.toLowerCase()) && fs.existsSync(n.file));
  const files = [...kept, ...fresh].slice(-RECEIVED_MAX);
  fs.mkdirSync(dataDir, { recursive: true });
  writeFileAtomic(receivedLogFile(dataDir), `${JSON.stringify({ files }, null, 2)}\n`);
}

export interface RecentSources extends Omit<DownloadSources, 'windows'> {
  /** Dossier des données : le journal des reçus y est. */
  dataDir: string;
  /** La file du gestionnaire : ses terminés comptent (reçus avant le journal). */
  jobs?: readonly DownloadJob[];
  /** Téléchargements de Windows (absent : pas montré). */
  windowsDir?: string;
  now?: Date;
}

/** Ce qu'on dit d'un fichier reçu par le gestionnaire : pour quelle table, par quel téléchargement. */
function receivedUse(n: ReceivedNote, tableName?: (file: string) => string | undefined): DownloadEntry['use'] {
  const table = n.table ? (tableName?.(n.table) ?? path.basename(n.table, path.extname(n.table))) : undefined;
  return { state: 'kept', text: table ? t('Reçu pour {table} : {title}', { table, title: say(n.title) }) : t('Reçu : {title}', { title: say(n.title) }) };
}

/**
 * Récents : la zone de téléchargements, les fichiers que le gestionnaire a rangés ailleurs et
 * ceux du dernier mois de Téléchargements de Windows, en une liste du plus récent au plus ancien.
 * Ce qui est rangé hors de la zone est marqué `outside` : « Tout vider » n'y touche jamais.
 */
export function recentDownloads(src: RecentSources): DownloadEntry[] {
  const now = src.now ?? new Date();
  const base = downloadInventory({ ...src, windows: src.windowsDir ? { dir: src.windowsDir, since: new Date(now.getTime() - WINDOWS_RECENT_MS) } : undefined });
  const key = (f: string) => path.resolve(f).toLowerCase();
  const byFile = new Map(base.map((e) => [key(e.file), e]));
  // Le plus récent d'abord : un fichier reçu deux fois garde sa dernière réception.
  const notes = [...readReceived(src.dataDir), ...(src.jobs ?? []).flatMap(receivedFromJob)].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const out = [...base];
  for (const n of notes) {
    const k = key(n.file);
    const known = byFile.get(k);
    if (known) {
      // Déjà décrit (zone, Windows) : il garde sa description ; sans usage connu, il dit d'où il vient.
      known.job ??= n.job;
      if (known.use.state === 'none') known.use = receivedUse(n, src.tableName);
      if (!known.source && n.source) known.source = n.source;
      continue;
    }
    const name = path.basename(n.file);
    if (isPartialDownload(name)) continue;
    if (insideDownloads(src.downloadsDir, n.file) && isInternalDownload(path.relative(path.resolve(src.downloadsDir), path.resolve(n.file)))) continue;
    let stat: fs.Stats;
    try {
      stat = fs.statSync(n.file);
    } catch {
      continue; // Déplacé ou effacé depuis : plus dans la liste.
    }
    if (!stat.isFile()) continue;
    const entry: DownloadEntry = {
      file: path.resolve(n.file),
      name,
      size: stat.size,
      mtimeMs: Date.parse(n.at) || stat.mtimeMs,
      origin: 'received',
      kind: downloadKind(name),
      use: receivedUse(n, src.tableName),
      job: n.job,
      outside: true,
      ...(n.source ? { source: n.source } : {}),
    };
    byFile.set(k, entry);
    out.push(entry);
  }
  return out.sort((a, b) => b.mtimeMs - a.mtimeMs || a.name.localeCompare(b.name));
}
