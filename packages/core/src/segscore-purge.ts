// Retrait des faux scores des afficheurs à segments. Avant la 0.3.1-essai.65, le même nombre montré
// par plusieurs afficheurs de joueurs au repos (2 000 000 sur Canasta 86) était pris pour le score de
// chacun. La lecture est corrigée (segscore.ts, uniformScore) ; ici, ce qui a déjà été enregistré :
// - le journal des scores de la borne (et de chaque profil), une seule fois, au démarrage ;
// - les classements reçus : une borne pas encore à jour relaie encore ces scores, ils sont refusés.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { PROFILES_DIR } from './profiles';
import { loadScoreJournal, saveScoreJournal, scoreJournalFile, type PlayedScore, type ScoreJournal } from './scoreboard';
import type { TableEntry } from './tables';

/** Marque « purge faite », sous le dossier des données. */
export const FAKE_PURGE_FILE = 'purge-faux-scores.json';
/** Copie du journal tel qu'il était, posée à côté de lui avant d'en retirer des lignes. */
export const FAKE_PURGE_BACKUP = '.avant-faux-scores';

// ---------------------------------------------------------------------------
// Classements : les seuls scores prouvés faux (rapports de joueurs, journaux des bornes), par
// table, nombre et heure. Jamais plus large que la preuve.

const REVOKED: readonly (readonly [title: string, score: number, ...times: string[]])[] = [
  ['Canasta 86', 2_000_000, '2026-12-22T21:42:19Z', '2026-12-22T21:42:25Z', '2026-12-22T21:45:39Z', '2026-12-23T08:34:54Z', '2026-12-23T08:37:23Z'],
  ['The Beatles', 538_180, '2026-12-20T19:54:17Z'],
  ['The Beatles', 629_620, '2026-12-23T09:40:09Z', '2026-12-23T09:48:26Z', '2026-12-23T09:50:51Z', '2026-12-24T11:54:53Z', '2026-12-24T11:59:13Z'],
  ['The Beatles', 707_490, '2026-12-24T12:03:16Z'],
  ['Gold Ball', 357_090, '2026-12-20T20:23:14Z'],
  ['Gamatron', 195_520, '2026-12-19T20:29:07Z'],
  ['The Witcher', 2_500_000, '2026-12-20T18:00:18Z'],
  ['Lady Luck', 5_000_000, '2026-12-19T16:45:43Z', '2026-12-19T16:45:47Z', '2026-12-19T16:47:37Z'],
];
/** Écart toléré entre l'heure notée au journal et celle du score publié. */
const REVOKED_WINDOW_MS = 30_000;

export function isRevokedScore(s: { table: { title: string }; score: number; at: string }): boolean {
  const title = s.table.title.toLowerCase();
  const at = Date.parse(s.at);
  return REVOKED.some(([name, score, ...times]) => score === s.score && name.toLowerCase() === title && times.some((t) => Math.abs(Date.parse(t) - at) <= REVOKED_WINDOW_MS));
}

// ---------------------------------------------------------------------------
// Journal de la borne

/**
 * Lignes d'une même partie (même table, même instant), tous journaux confondus : fausses si trois
 * joueurs au moins y ont exactement le même nombre. À deux, une égalité reste possible : gardée.
 */
function isFakeGame(lines: readonly PlayedScore[]): boolean {
  const first = lines[0];
  if (!first || lines.length < 3 || first.score <= 0) return false;
  if (!lines.every((l) => l.how === 'rom' && l.score === first.score)) return false;
  return new Set(lines.map((l) => l.player ?? 1)).size === lines.length;
}

interface Journal {
  file: string;
  journal: ScoreJournal;
}

function journals(dataDir: string, now: Date): Journal[] {
  let profiles: string[] = [];
  try {
    profiles = fs.readdirSync(path.join(dataDir, PROFILES_DIR)).map((id) => path.join(dataDir, PROFILES_DIR, id));
  } catch {
    // Borne à un seul profil.
  }
  const out: Journal[] = [];
  for (const dir of [dataDir, ...profiles]) {
    const file = scoreJournalFile(dir);
    if (!fs.existsSync(file)) continue;
    const read = loadScoreJournal(file, now);
    // Un journal d'une version plus récente se lit sans s'écrire.
    if (!read.newer) out.push({ file, journal: read.journal });
  }
  return out;
}

export interface FakePurge {
  dataDir: string;
  /** Les tables de la borne ; aucune (disque absent) : la purge attend le prochain démarrage. */
  tables: readonly TableEntry[];
  /** Table relevée par les afficheurs : les seules touchées. */
  isSegment: (table: TableEntry) => boolean;
  now?: Date;
  log: (line: string) => void;
}

/** Retire les faux scores du journal, une seule fois ; rend le nombre de lignes retirées. Rien n'est envoyé nulle part. */
export function purgeSegmentFakes({ dataDir, tables, isSegment, now = new Date(), log }: FakePurge): number {
  const marker = path.join(dataDir, FAKE_PURGE_FILE);
  try {
    if (!dataDir || !tables.length || fs.existsSync(marker)) return 0;
    const all = journals(dataDir, now);
    const listed = new Set(all.flatMap((j) => Object.keys(j.journal.tables)));
    let removed = 0;
    const changed = new Set<Journal>();
    for (const table of tables.filter((t) => listed.has(t.id) && isSegment(t))) {
      const games = new Map<string, PlayedScore[]>();
      for (const j of all) for (const line of j.journal.tables[table.id] ?? []) games.set(line.at, [...(games.get(line.at) ?? []), line]);
      const fake = new Set([...games.values()].filter(isFakeGame).flat());
      if (!fake.size) continue;
      for (const j of all) {
        const before = j.journal.tables[table.id] ?? [];
        const after = before.filter((line) => !fake.has(line));
        if (after.length === before.length) continue;
        if (after.length) j.journal.tables[table.id] = after;
        else delete j.journal.tables[table.id];
        changed.add(j);
      }
      removed += fake.size;
      log(`Faux scores des afficheurs (${table.id}) : ${fake.size} ligne(s) retirée(s).`); // i18n-ignore : journal
    }
    for (const { file, journal } of changed) {
      const backup = `${file}${FAKE_PURGE_BACKUP}`;
      if (!fs.existsSync(backup)) writeFileAtomic(backup, fs.readFileSync(file, 'utf8'));
      saveScoreJournal(file, journal);
    }
    fs.mkdirSync(dataDir, { recursive: true });
    writeFileAtomic(marker, `${JSON.stringify({ v: 1, at: now.toISOString(), removed })}\n`);
    return removed;
  } catch (error) {
    log(`Faux scores des afficheurs : purge remise au prochain démarrage (${(error as Error).message}).`); // i18n-ignore : journal
    return 0;
  }
}
