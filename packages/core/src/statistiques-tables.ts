// Tables installées dans les statistiques d'usage (16/12/2026) : la liste des tables de la borne reliées à VPS (jeu VPS,
// fichier VPS reconnu, numéro de version), jointe au direct (statistiques.ts, `ev.it`), sous l'option « tables » : coupée,
// rien ne part. Le service la range par jour et l'agrège par table une fois le jour fini (une table compte une fois par
// borne, jamais par partie), puis efface les listes reçues (packages/service-telephone/statistiques.mjs).
//
// Aucun identifiant durable : la clé `k` est tirée au hasard chaque jour UTC, ne dérive de rien et ne sert qu'à ce que
// le même envoi reçu deux fois (réponse perdue, liste changée dans la journée) ne compte qu'une fois ce jour-là.
// Jamais de chemin, de nom de fichier ni de titre : seulement des identifiants VPS et un numéro de version.

import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { TABLE_UPDATES_FILE, type TableUpdateStore } from './tableupdates';

/** Une table installée : [jeu VPS, fichier VPS reconnu ou '', numéro de version ou '']. */
export type UsageInstalledTable = [string, string, string];

/** L'envoi : la clé du jour et la liste. */
export interface UsageInstalled {
  k: string;
  l: UsageInstalledTable[];
}

/** Ce que la borne garde de l'envoi de sa liste, pour le jour UTC `d`. */
export interface UsageInstalledSent {
  d: string;
  /** Clé tirée au hasard pour ce jour, rejouée telle quelle à chaque renvoi du jour. */
  k: string;
  /** Empreinte de la dernière liste reçue par le service ce jour-là (locale, jamais envoyée). */
  h?: string;
  /** Le service a refusé l'envoi qui portait la liste (Worker pas encore à jour) : plus d'essai ce jour-là. */
  no?: true;
}

/** Plafond de la liste (le service applique le même). */
export const USAGE_INSTALLED_MAX = 5000;
/** Identifiant VPS (jeu ou fichier), comme vpsIdOf de table-declared.ts. */
export const USAGE_VPS_ID = /^(?=.*[A-Za-z])[A-Za-z0-9_-]{6,14}$/;
/** Numéro de version envoyable : des nombres, une lettre finale au plus (« 4.0.4 », « 1.2a »). Rien de libre. */
export const USAGE_INSTALLED_VERSION = /^\d{1,5}(\.\d{1,5}){0,3}[a-z]?$/;
export const USAGE_INSTALLED_KEY = /^[0-9a-f]{16}$/;

/** Le numéro de version envoyable d'après une version lue (« v4.0.4 » → « 4.0.4 ») ; sinon ''. */
export function usageInstalledVersion(version: unknown): string {
  if (typeof version !== 'string') return '';
  const v = version.trim().toLowerCase().replace(/^v\s*/, '');
  return USAGE_INSTALLED_VERSION.test(v) ? v : '';
}

/** La liste d'après l'état des mises à jour des tables (une entrée par table reliée à un jeu VPS) : triée, sans doublon, plafonnée. */
export function usageInstalledOf(store: TableUpdateStore): UsageInstalledTable[] {
  const seen = new Map<string, UsageInstalledTable>();
  for (const record of Object.values(store.tables ?? {})) {
    if (!record || typeof record.gameId !== 'string' || !USAGE_VPS_ID.test(record.gameId)) continue;
    const fileId = record.match?.kind === 'found' && USAGE_VPS_ID.test(record.match.fileId) ? record.match.fileId : '';
    const entry: UsageInstalledTable = [record.gameId, fileId, usageInstalledVersion(record.version)];
    seen.set(entry.join('\n'), entry);
  }
  return [...seen.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .slice(0, USAGE_INSTALLED_MAX)
    .map(([, e]) => e);
}

/** La liste de la borne, lue dans le dossier de données ; undefined tant que les tables n'ont jamais été comparées à VPS. */
export function usageInstalledTables(dataDir: string): UsageInstalledTable[] | undefined {
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(path.join(dataDir, TABLE_UPDATES_FILE), 'utf8'));
  } catch {
    return undefined;
  }
  const store = raw as TableUpdateStore;
  if (!store || store.version !== 1 || !store.tables || typeof store.tables !== 'object') return undefined;
  return usageInstalledOf(store);
}

/** Empreinte locale d'une liste : une liste inchangée ne repart pas dans la journée. */
export function usageInstalledHash(list: readonly UsageInstalledTable[]): string {
  return crypto.createHash('sha256').update(JSON.stringify(list)).digest('hex').slice(0, 16);
}

export function newUsageInstalledKey(): string {
  return crypto.randomBytes(8).toString('hex');
}

/** Relit ce qui est gardé dans le fichier local ; undefined si c'est illisible. */
export function readUsageInstalledSent(raw: unknown): UsageInstalledSent | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>;
  if (typeof o.d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.d) || typeof o.k !== 'string' || !USAGE_INSTALLED_KEY.test(o.k)) return undefined;
  return { d: o.d, k: o.k, ...(typeof o.h === 'string' && /^[0-9a-f]{16}$/.test(o.h) ? { h: o.h } : {}), ...(o.no === true ? { no: true as const } : {}) };
}

/** Vérifie la liste d'un envoi : le service fait la même vérification (statistiques.mjs, checkInstalled). */
export function usageInstalledOk(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const o = raw as Record<string, unknown>;
  if (!Object.keys(o).every((k) => k === 'k' || k === 'l')) return false;
  if (typeof o.k !== 'string' || !USAGE_INSTALLED_KEY.test(o.k)) return false;
  if (!Array.isArray(o.l) || o.l.length > USAGE_INSTALLED_MAX) return false;
  const seen = new Set<string>();
  for (const e of o.l) {
    if (!Array.isArray(e) || e.length !== 3 || !e.every((x) => typeof x === 'string')) return false;
    const [game, file, version] = e as string[];
    if (!USAGE_VPS_ID.test(game!) || (file !== '' && !USAGE_VPS_ID.test(file!)) || (version !== '' && !USAGE_INSTALLED_VERSION.test(version!))) return false;
    const key = e.join('\n');
    if (seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}
