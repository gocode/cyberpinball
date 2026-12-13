// Ce que chaque joueur a fait des tables : favoris, parties, dernière partie, temps de jeu ; et le
// classement de la famille.
//
// Le profil principal les garde dans les .info des tables, comme avant (compatibilité avec les autres
// front-ends). Un profil ajouté les a dans <son dossier>\stats-tables.json ; au scan, ils remplacent
// en mémoire ceux du .info (`table.info.User`), que tout l'écran des tables lit déjà. `statsDir` absent :
// le profil principal.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { renameWithRetry, writeFileAtomic } from './atomicwrite';
import { setFavorite } from './collections';
import { loadPlayerProfiles, MAIN_PROFILE_ID, profileDir, type PlayerProfile } from './profiles';
import { inPeriod, loadScoreJournal, scoreJournalFile, type PlayedScore, type ScorePeriod } from './scoreboard';
import { readJsonFile } from './store';
import { infoFileFor, readInfo, recordPlay, type TableEntry, type TableInfoFile } from './tables';

export interface PlayerTableStats {
  Favorite?: number;
  StartCount?: number;
  LastRun?: string;
  RunTime?: number;
}

type Stats = Record<string, PlayerTableStats>;

const statsFile = (statsDir: string) => path.join(statsDir, 'stats-tables.json');

function load(statsDir: string): Stats {
  try {
    const raw = readJsonFile(statsFile(statsDir)) as { tables?: unknown } | null;
    return raw?.tables && typeof raw.tables === 'object' ? (raw.tables as Stats) : {};
  } catch {
    return {};
  }
}

function update(statsDir: string, table: string, apply: (old: PlayerTableStats) => PlayerTableStats): void {
  const file = statsFile(statsDir);
  // Fichier illisible : mis de côté plutôt qu'écrasé.
  if (fs.existsSync(file)) {
    try {
      readJsonFile(file);
    } catch {
      renameWithRetry(file, `${file}.illisible-${Date.now()}`);
    }
  }
  const tables = load(statsDir);
  tables[table] = apply(tables[table] ?? {});
  fs.mkdirSync(statsDir, { recursive: true });
  writeFileAtomic(file, JSON.stringify({ v: 1, tables }) + '\n');
}

/** Les mêmes tables, vues par ce joueur. Principal : la liste elle-même. */
export function withPlayerStats<T extends TableEntry>(tables: T[], statsDir: string | undefined): T[] {
  if (!statsDir) return tables;
  const stats = load(statsDir);
  return tables.map((table) => {
    const { Favorite: _f, StartCount: _s, LastRun: _l, RunTime: _r, ...kept } = table.info.User ?? {};
    return { ...table, info: { ...table.info, User: { ...kept, ...stats[table.id] } } };
  });
}

/** Relue du disque après une partie, vue par ce joueur. */
export function rereadTable<T extends TableEntry>(table: T, statsDir: string | undefined): T {
  return withPlayerStats([{ ...table, info: readInfo(table.infoFile) }], statsDir)[0]!;
}

export function setPlayerFavorite(statsDir: string | undefined, table: TableEntry, tablesDir: string, on: boolean): void {
  if (!statsDir) setFavorite(infoFileFor(table, tablesDir), on);
  else update(statsDir, table.id, (old) => ({ ...old, Favorite: on ? 1 : 0 }));
}

export function recordPlayerPlay(statsDir: string | undefined, table: TableEntry, startedAt: Date, seconds: number): TableInfoFile | undefined {
  if (!statsDir) return recordPlay(table, startedAt, seconds);
  update(statsDir, table.id, (old) => ({
    ...old,
    StartCount: (old.StartCount ?? 0) + 1,
    LastRun: startedAt.toISOString(),
    RunTime: Math.round((old.RunTime ?? 0) + seconds),
  }));
  return undefined;
}

// ---------------------------------------------------------------------------
// La famille

export interface FamilyScore {
  profile: PlayerProfile;
  /** Place (1 : le meilleur) ; deux scores égaux partagent la même. */
  rank: number;
  score: number;
  at: string;
  initials?: string;
}

/**
 * Pour une table, le meilleur score de chaque profil de la borne. Un score sans profil est au
 * principal ; les joueurs 2 à 4 d'une partie ne comptent qu'une fois attribués (local-players.ts).
 */
export function familyScores(dataDir: string, table: string, period: ScorePeriod = 'all', now = new Date(), profiles: readonly PlayerProfile[] = loadPlayerProfiles(dataDir)): FamilyScore[] {
  const best = new Map<string, PlayedScore>();
  for (const { id } of profiles) {
    for (const played of loadScoreJournal(scoreJournalFile(profileDir(dataDir, id)), now).journal.tables[table] ?? []) {
      if (!(played.given ?? (played.player ?? 1) === 1) || !inPeriod(played.at, period, now)) continue;
      const owner = played.profile ?? MAIN_PROFILE_ID;
      if (played.score > (best.get(owner)?.score ?? 0)) best.set(owner, played);
    }
  }
  const lines = profiles.flatMap((profile) => {
    const found = best.get(profile.id);
    return found ? [{ profile, score: found.score, at: found.at, ...(found.initials ? { initials: found.initials } : {}) }] : [];
  });
  lines.sort((a, b) => b.score - a.score || Date.parse(a.at) - Date.parse(b.at));
  return lines.map((line) => ({ rank: 1 + lines.filter((o) => o.score > line.score).length, ...line }));
}
