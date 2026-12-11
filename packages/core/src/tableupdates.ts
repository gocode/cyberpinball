// Mises à jour des tables installées (05/12/2026) : la fiche VPS d'où vient chaque table est
// reconnue une seule fois, puis comparée à la base VPS déjà en cache (vps.ts) chaque fois qu'elle
// change. Aucune requête par table : une seule source, quel que soit le nombre de tables
// (VPUniverse et VPForums refusent les robots, et VPUniverse n'accorde qu'une recherche toutes les
// 90 s à un visiteur).
//
// Reconnaissance : la provenance notée à l'installation (CyberPinball.source) d'abord ; sinon le jeu
// VPS de la table et un score sur chaque version de ce jeu : part d'auteurs en commun, édition
// retrouvée dans le nom (ou son sigle : « GE »), numéro de version cohérent. L'ancienne règle (« la première version qui a un
// auteur en commun ») se trompait : JPSalas signe les 8 versions de JP's Space Cadet, et une Galaxy
// Edition 1.1 se voyait proposer la v7.0 classique, une autre édition. Dans le doute, rien n'est
// inventé : le joueur choisit une fois parmi les candidates.
//
// Le résultat est gardé par table (taille et date du fichier) dans <données>\mises-a-jour-tables.json :
// un .vpx n'est relu que s'il a changé.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { compareVersions, tableUpdate, vpxVersions, type TableSource, type TableUpdate } from './acquisition';
import { writeFileAtomic } from './atomicwrite';
import { vpsKey, type VpsDb, type VpsGame, type VpsTableFile } from './vps';

export const TABLE_UPDATES_FILE = 'mises-a-jour-tables.json';

/** Ce que la table dit d'elle-même : nom, fichier, auteurs (.info ou .vpx), version écrite dans le .vpx. */
export interface TableVersionFacts {
  title?: string;
  fileName: string;
  authors: string[];
  version?: string;
}

/** La version VPS d'une table : reconnue, à confirmer par le joueur parmi des candidates, ou introuvable. */
export type VersionMatch =
  | { kind: 'found'; fileId: string; by: 'source' | 'score' | 'player' }
  | { kind: 'unsure'; candidates: string[] }
  | { kind: 'none'; by?: 'player' };

/** Score à partir duquel une version est reconnue, et l'écart qu'il lui faut avec la suivante. */
const FOUND = 0.5;
const MARGIN = 0.2;
/** En dessous, une version n'est pas même proposée. */
const CANDIDATE = 0.25;
const MAX_CANDIDATES = 4;

/** Auteurs d'un champ libre (« JPSalas, Mesterial & BadGuysGetDead ») : clés comparables. */
export function authorKeys(list: readonly string[]): Set<string> {
  const keys = new Set<string>();
  for (const item of list) {
    for (const part of item.split(/[,/&+;]|\band\b|\bet\b/i)) {
      const k = vpsKey(part);
      if (k.length >= 3) keys.add(k);
    }
  }
  return keys;
}

/** Mots qui distinguent une édition (« Galaxy Edition » → galaxy). */
function editionWords(edition: string): string[] {
  return edition
    .split(/\s+/)
    .map((w) => vpsKey(w))
    .filter((w) => w.length >= 3 && w !== 'edition' && w !== 'version');
}

/** Sigle d'une édition de deux mots ou plus (« Galaxy Edition » → ge), cherché comme mot entier du nom. */
function editionInitials(edition: string): string | undefined {
  const words = edition.split(/[\s\-_]+/).filter((w) => /^[a-z0-9]/i.test(w));
  return words.length >= 2 ? words.map((w) => w[0]!.toLowerCase()).join('') : undefined;
}

const major = (v: string) => /^\D*(\d+)/.exec(v)?.[1];

/**
 * Score de chaque version VPX du jeu pour cette table, de la plus probable à la moins probable.
 * Auteurs : la part de ceux que nomme la table qui signent cette version (un auteur qui signe
 * toutes les versions ne départage rien), plus un dixième de leur ressemblance (Jaccard), qui
 * range sans jamais suffire à décider (MARGIN).
 */
export function scoreVersions(game: VpsGame, facts: TableVersionFacts): { file: VpsTableFile; score: number }[] {
  const files = vpxVersions(game);
  const mine = authorKeys(facts.authors);
  const raw = `${facts.title ?? ''} ${path.basename(facts.fileName, path.extname(facts.fileName))}`;
  const text = vpsKey(raw);
  const tokens = new Set(raw.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
  const hit = (f: VpsTableFile) => {
    if (!f.edition) return false;
    const words = editionWords(f.edition);
    if (words.length > 0 && words.every((w) => text.includes(w))) return true;
    const initials = editionInitials(f.edition);
    return initials !== undefined && initials.length >= 2 && tokens.has(initials);
  };
  const hits = new Set(files.filter(hit).map((f) => f.id));
  return files
    .map((file) => {
      const theirs = authorKeys(file.authors ?? []);
      let score: number;
      if (mine.size && theirs.size) {
        const shared = [...theirs].filter((a) => mine.has(a)).length;
        score = shared / mine.size + (0.1 * shared) / (mine.size + theirs.size - shared);
      } else {
        score = CANDIDATE;
      }
      if (hits.has(file.id)) score += 0.5;
      else if (hits.size) score -= 0.5;
      if (facts.version && file.version) {
        const cmp = compareVersions(file.version, facts.version);
        if (cmp === 0) score += 0.3;
        else if (major(file.version) !== undefined && major(file.version) === major(facts.version)) score += 0.15;
      }
      return { file, score };
    })
    .sort((a, b) => b.score - a.score || (b.file.updatedAt ?? 0) - (a.file.updatedAt ?? 0));
}

/** La version VPS (fichier du jeu `game`) dont vient la table, d'après ce qu'elle dit d'elle-même. */
export function identifyVpsFile(game: VpsGame, facts: TableVersionFacts): VersionMatch {
  const scored = scoreVersions(game, facts);
  const best = scored[0];
  if (!best || best.score < CANDIDATE) return { kind: 'none' };
  const second = scored[1];
  if (!second ? best.score >= CANDIDATE : best.score >= FOUND && best.score - second.score >= MARGIN) return { kind: 'found', fileId: best.file.id, by: 'score' };
  const floor = Math.max(CANDIDATE, best.score - 0.3);
  return { kind: 'unsure', candidates: scored.filter((s) => s.score >= floor).slice(0, MAX_CANDIDATES).map((s) => s.file.id) };
}

// ---------- Ce qui est gardé par table ----------

export interface TableUpdateRecord {
  /** Taille et date du fichier de la table quand il a été lu : un autre fichier, et tout se refait. */
  size: number;
  mtime: number;
  gameId: string;
  match: VersionMatch;
  /** Version écrite dans le .vpx. */
  version?: string;
  /** Version déclarée (table-declared.ts) quand le fichier a été lu : si elle change, la table est reconnue de nouveau. */
  declared?: string;
  /**
   * Dernière version de VPS que le joueur a vue (versionKey) : la liste ou l'écran de la table ouverts, la
   * pastille s'éteint, même sans rien installer (06/12/2026) ; une version plus récente la rallume.
   */
  seen?: string;
  /** Ancien « Ignorer cette version » (0.2.6-essai.51), lu comme `seen`. */
  ignored?: string;
}

export interface TableUpdateStore {
  version: 1;
  /** Clé : chemin de la table (tableUpdateKey). */
  tables: Record<string, TableUpdateRecord>;
}

export function tableUpdateKey(file: string): string {
  return path.resolve(file).toLowerCase();
}

export function readTableUpdateStore(dataDir: string): TableUpdateStore {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(dataDir, TABLE_UPDATES_FILE), 'utf8')) as TableUpdateStore;
    if (parsed && parsed.version === 1 && parsed.tables && typeof parsed.tables === 'object') return parsed;
  } catch {
    // Absent ou illisible : tout se reconnaît de nouveau.
  }
  return { version: 1, tables: {} };
}

export function writeTableUpdateStore(dataDir: string, store: TableUpdateStore): void {
  fs.mkdirSync(dataDir, { recursive: true });
  writeFileAtomic(path.join(dataDir, TABLE_UPDATES_FILE), JSON.stringify(store, null, 1) + '\n');
}

/** Une version publiée chez VPS, telle que « vue » la retient. */
export function versionKey(file: VpsTableFile): string {
  return `${file.version ?? ''}@${file.updatedAt ?? 0}`;
}

/**
 * Mise à jour en attente pour une table : sa provenance, sinon la version reconnue. Elle reste dans la
 * liste tant qu'elle n'est pas installée, vue ou non (tableUpdateSeen décide de la pastille).
 */
export function pendingTableUpdate(db: VpsDb, record: TableUpdateRecord | undefined, source: TableSource | undefined, declared?: { version?: string; updatedAt?: number }): TableUpdate | undefined {
  if (source) return tableUpdate(db, { source, declared });
  if (record?.match.kind === 'found') return tableUpdate(db, { vpsGameId: record.gameId, tableFileId: record.match.fileId, version: record.version, declared });
  return undefined;
}

/** Le joueur a déjà vu cette version : plus de pastille rouge pour elle. */
export function tableUpdateSeen(record: TableUpdateRecord | undefined, update: TableUpdate): boolean {
  const key = versionKey(update.latest);
  return record?.seen === key || record?.ignored === key;
}
