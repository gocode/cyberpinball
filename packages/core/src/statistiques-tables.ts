// Tables installées dans les statistiques d'usage (16/12/2026) : la liste des tables de la borne reliées à VPS (jeu VPS,
// fichier VPS reconnu, numéro de version), jointe au direct (statistiques.ts, `ev.it`), sous l'option « tables » : coupée,
// rien ne part. Le service la range par jour et l'agrège par table une fois le jour fini (une table compte une fois par
// borne, jamais par partie), puis efface les listes reçues (packages/service-telephone/statistiques.mjs).
//
// Aucun identifiant durable : la clé `k` est tirée au hasard chaque jour UTC, ne dérive de rien et ne sert qu'à ce que
// le même envoi reçu deux fois (réponse perdue, liste changée dans la journée) ne compte qu'une fois ce jour-là.
//
// Identité d'une table (16/12/2026, unifiée) : une table que le catalogue VPS reconnaît part avec son identité VPS
// ([jeu, fichier, version]) ; sinon avec l'empreinte SHA-256 de son fichier et un titre nettoyé tiré du nom du fichier
// ([empreinte, titre] : lettres et chiffres sans accent, une majuscule à chaque mot, 40 caractères au plus). Jamais de
// chemin. Le service compte les deux de la même façon, une fois par borne et par jour, et ne garde le titre d'un fichier
// que si au moins 3 bornes l'envoient le même jour (un nom de fichier personnel n'est jamais conservé). L'empreinte se
// calcule en arrière-plan et se garde (empreintes-fichiers.ts) : tant qu'elle n'est pas connue, la table ne part pas.

import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { parseTableName } from './tables';
import { TABLE_UPDATES_FILE, tableUpdateKey, type TableUpdateStore } from './tableupdates';

/** Une table reconnue par VPS : [jeu VPS, fichier VPS reconnu ou '', numéro de version ou '']. */
export type UsageInstalledVps = [string, string, string];
/** Une table hors catalogue VPS : [empreinte SHA-256 du fichier, titre nettoyé ou '']. */
export type UsageInstalledPrint = [string, string];
/** Une table installée, sous l'une ou l'autre identité. */
export type UsageInstalledTable = UsageInstalledVps | UsageInstalledPrint;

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
/** Empreinte SHA-256 d'un fichier, en hexadécimal minuscule. */
export const USAGE_INSTALLED_PRINT = /^[0-9a-f]{64}$/;
/** Le cache des empreintes des tables de la borne, dans le dossier de données (empreintes-fichiers.ts). */
export const USAGE_INSTALLED_PRINTS_FILE = 'empreintes-tables.json';
export const USAGE_INSTALLED_TITLE_MAX = 40;
/** Titre envoyable : des mots de lettres et chiffres ASCII, chacun commençant par une majuscule ou un chiffre. */
export const USAGE_INSTALLED_TITLE = /^(?=.{1,40}$)[A-Z0-9][A-Za-z0-9]*(?: [A-Z0-9][A-Za-z0-9]*)*$/;

const LIGATURES: Record<string, string> = { œ: 'oe', Œ: 'Oe', æ: 'ae', Æ: 'Ae', ß: 'ss', ø: 'o', Ø: 'O', ł: 'l', Ł: 'L', đ: 'd', Đ: 'D' };

/**
 * Le titre envoyable d'après le nom du fichier de la table (« 123456_Une Table d'Essai (Exemple 1990) v1.2.vpx » →
 * « Une Table Dessai ») : sans dossier, extension, préfixe de téléchargement, fabricant ni année ; accents retirés,
 * apostrophes ôtées, tout autre signe remplacé par un blanc, une majuscule au début de chaque mot, 40 caractères au plus
 * (coupé entre deux mots). '' s'il ne reste rien.
 */
export function usageInstalledTitle(fileName: string): string {
  const base = (fileName.split(/[\\/]/).pop() ?? '').replace(/\.[A-Za-z0-9]{1,6}$/, '');
  const words = parseTableName(base)
    .title.replace(/[œŒæÆßøØłŁđĐ]/g, (c) => LIGATURES[c] ?? ' ')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[\p{Pi}\p{Pf}'`]/gu, '')
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1));
  let title = '';
  for (const word of words) {
    const next = title ? `${title} ${word}` : word;
    if (next.length > USAGE_INSTALLED_TITLE_MAX) {
      if (!title) title = word.slice(0, USAGE_INSTALLED_TITLE_MAX);
      break;
    }
    title = next;
  }
  return title;
}

/** Un fichier de table de la borne (VPX), et son empreinte quand elle est calculée. */
export interface UsageInstalledFile {
  file: string;
  print?: string;
}

/** Le numéro de version envoyable d'après une version lue (« v4.0.4 » → « 4.0.4 ») ; sinon ''. */
export function usageInstalledVersion(version: unknown): string {
  if (typeof version !== 'string') return '';
  const v = version.trim().toLowerCase().replace(/^v\s*/, '');
  return USAGE_INSTALLED_VERSION.test(v) ? v : '';
}

/** Clé d'unicité d'une entrée : l'identité VPS entière, ou l'empreinte seule (un fichier ne compte qu'une fois par borne). */
const entryKey = (e: readonly string[]): string => (e.length === 2 ? `#${e[0]}` : e.join('\n'));

function vpsEntryOf(record: TableUpdateStore['tables'][string] | undefined): UsageInstalledVps | undefined {
  if (!record || typeof record.gameId !== 'string' || !USAGE_VPS_ID.test(record.gameId)) return undefined;
  const fileId = record.match?.kind === 'found' && USAGE_VPS_ID.test(record.match.fileId) ? record.match.fileId : '';
  return [record.gameId, fileId, usageInstalledVersion(record.version)];
}

/**
 * La liste, triée, sans doublon, plafonnée. Sans `files` : chaque table reliée à un jeu VPS dans l'état des mises à jour.
 * Avec `files` (les tables de la borne) : chaque table sous son identité VPS si l'état la relie à un jeu, sinon sous son
 * empreinte et son titre ; une table dont l'empreinte n'est pas encore calculée ne part pas.
 */
export function usageInstalledOf(store: TableUpdateStore, files?: readonly UsageInstalledFile[]): UsageInstalledTable[] {
  const seen = new Map<string, UsageInstalledTable>();
  const add = (entry: UsageInstalledTable) => {
    const key = entryKey(entry);
    const had = seen.get(key);
    // Le même fichier sous deux noms : le plus petit titre, pour une liste qui ne dépend pas de l'ordre du dossier.
    if (!had || (entry.length === 2 && entry[1] !== '' && (had[1] === '' || entry[1] < had[1]!))) seen.set(key, entry);
  };
  if (!files) {
    for (const record of Object.values(store.tables ?? {})) {
      const entry = vpsEntryOf(record);
      if (entry) add(entry);
    }
  } else {
    for (const f of files) {
      const entry = vpsEntryOf(store.tables?.[tableUpdateKey(f.file)]);
      if (entry) add(entry);
      else if (typeof f.print === 'string' && USAGE_INSTALLED_PRINT.test(f.print)) add([f.print, usageInstalledTitle(f.file)]);
    }
  }
  return [...seen.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .slice(0, USAGE_INSTALLED_MAX)
    .map(([, e]) => e);
}

/** La liste de la borne, lue dans le dossier de données ; undefined tant que les tables n'ont jamais été comparées à VPS. */
export function usageInstalledTables(dataDir: string, files?: readonly UsageInstalledFile[]): UsageInstalledTable[] | undefined {
  const store = readUsageInstalledStore(dataDir);
  return store && usageInstalledOf(store, files);
}

/** L'état des mises à jour des tables tel qu'écrit ; undefined tant que les tables n'ont jamais été comparées à VPS. */
export function readUsageInstalledStore(dataDir: string): TableUpdateStore | undefined {
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(path.join(dataDir, TABLE_UPDATES_FILE), 'utf8'));
  } catch {
    return undefined;
  }
  const store = raw as TableUpdateStore;
  if (!store || store.version !== 1 || !store.tables || typeof store.tables !== 'object') return undefined;
  return store;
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

/** Vérifie la liste d'un envoi (les deux identités) : le service fait la même vérification (statistiques.mjs, checkInstalled). */
export function usageInstalledOk(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const o = raw as Record<string, unknown>;
  if (!Object.keys(o).every((k) => k === 'k' || k === 'l')) return false;
  if (typeof o.k !== 'string' || !USAGE_INSTALLED_KEY.test(o.k)) return false;
  if (!Array.isArray(o.l) || o.l.length > USAGE_INSTALLED_MAX) return false;
  const seen = new Set<string>();
  for (const e of o.l) {
    if (!Array.isArray(e) || (e.length !== 3 && e.length !== 2) || !e.every((x) => typeof x === 'string')) return false;
    if (e.length === 2) {
      const [print, title] = e as string[];
      if (!USAGE_INSTALLED_PRINT.test(print!) || (title !== '' && !USAGE_INSTALLED_TITLE.test(title!))) return false;
    } else {
      const [game, file, version] = e as string[];
      if (!USAGE_VPS_ID.test(game!) || (file !== '' && !USAGE_VPS_ID.test(file!)) || (version !== '' && !USAGE_INSTALLED_VERSION.test(version!))) return false;
    }
    const key = entryKey(e as string[]);
    if (seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}
