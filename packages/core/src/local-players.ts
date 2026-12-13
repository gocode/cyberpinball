// Jouer à plusieurs sur la même borne : 2 à 4 joueurs sur une partie, chaque score et son XP allant
// au bon profil (12/12/2026).
//
// Ici, ce qui ne dépend d'aucun écran : les places (joueur 1 à 4), le groupe de la dernière fois, le
// nombre réel de joueurs, et l'écriture des scores et de l'XP dans les fichiers de chaque profil sans
// changer de profil. Une attribution se défait entièrement (revokeGame) : corriger ne compte jamais
// deux fois.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { celebrate, dayKey, gameGains, levelOf, levelsDir, loadLevels, saveLevels, tableKey, type GameFacts, type LevelState, type XpGain } from './levels';
import { profileDir } from './profiles';
import { loadScoreJournal, saveScoreJournal, scoreJournalFile, addPlayed, type PlayedScore } from './scoreboard';
import { readJsonFile } from './store';

export const LOCAL_SEATS_MIN = 2;
export const LOCAL_SEATS_MAX = 4;
/** Une place sans profil : rien n'est gardé pour elle. « # » ne peut pas être dans un identifiant de profil. */
export const GUEST_SEAT = '#invite';
export const LOCAL_GROUP_FILE = 'joueurs-locaux.json';

/** Une place : l'identifiant d'un profil, ou GUEST_SEAT. L'ordre est celui des joueurs 1 à 4. */
export type Seat = string;

// ---------------------------------------------------------------------------
// Les places et le groupe de la dernière fois

export function loadLocalGroup(dataDir: string): Seat[] {
  try {
    const raw = readJsonFile(path.join(dataDir, LOCAL_GROUP_FILE)) as { seats?: unknown } | null;
    return Array.isArray(raw?.seats) ? raw.seats.filter((s): s is string => typeof s === 'string').slice(0, LOCAL_SEATS_MAX) : [];
  } catch {
    return [];
  }
}

export function saveLocalGroup(dataDir: string, seats: readonly Seat[]): void {
  fs.mkdirSync(dataDir, { recursive: true });
  writeFileAtomic(path.join(dataDir, LOCAL_GROUP_FILE), JSON.stringify({ v: 1, seats }) + '\n');
}

/**
 * Les places à l'ouverture de l'écran de choix : le profil en cours, puis ceux de la dernière fois qui
 * existent encore. Il garde sa place d'alors (« Changer l'ordre » est retenu).
 */
export function initialSeats(current: string, candidates: readonly string[], last: readonly Seat[]): Seat[] {
  const kept: Seat[] = [];
  for (const s of last) {
    if (s !== GUEST_SEAT && s !== current && !candidates.includes(s)) continue;
    if (s !== GUEST_SEAT && kept.includes(s)) continue;
    kept.push(s);
  }
  if (!kept.includes(current)) kept.unshift(current);
  const out = kept.slice(0, LOCAL_SEATS_MAX);
  return out.includes(current) ? out : [current, ...out.slice(0, LOCAL_SEATS_MAX - 1)];
}

/** Ce qu'une place peut prendre : un profil pas déjà assis ailleurs, ou Invité. */
export function seatChoices(seats: readonly Seat[], index: number, candidates: readonly string[]): Seat[] {
  return [...candidates.filter((id) => !seats.some((s, i) => i !== index && s === id)), GUEST_SEAT];
}

/** « Changer l'ordre » : le joueur 2 commence, le joueur 1 passe en dernier. */
export function rotateSeats(seats: readonly Seat[]): Seat[] {
  return seats.length < 2 ? [...seats] : [...seats.slice(1), seats[0]!];
}

// ---------------------------------------------------------------------------
// La partie jouée

/**
 * Le nombre de joueurs vu dans les scores d'une séance (table-scores.ts : `player` et `of`), ou dit par
 * la mémoire de la ROM (`counted`). Rien de relevé et rien de dit : undefined, jamais 1.
 */
export function sessionPlayers(played: readonly PlayedScore[], counted?: number): number | undefined {
  const seen = Math.max(0, ...played.map((p) => Math.max(p.player ?? 1, p.of ?? 1)));
  const n = Math.min(LOCAL_SEATS_MAX, Math.max(seen, counted ?? 0));
  return n >= 1 ? n : undefined;
}

export type LocalOutcome =
  /** Partie à un, comme d'habitude. */
  | 'solo'
  /** Le choix d'avant la partie vaut : le bilan directement. */
  | 'assign'
  /** « Qui a joué ? ». */
  | 'ask';

export function localOutcome(chosen: readonly Seat[] | undefined, players: number | undefined): LocalOutcome {
  // Aucun score relevé : rien à donner à personne.
  if (players === undefined) return 'solo';
  if (!chosen || chosen.length < LOCAL_SEATS_MIN) return players >= LOCAL_SEATS_MIN ? 'ask' : 'solo';
  return chosen.length === players ? 'assign' : 'ask';
}

/** Les places proposées par « Qui a joué ? » : le choix s'il y en a un, complété avec la dernière fois. */
export function proposedSeats(players: number, chosen: readonly Seat[] | undefined, current: string, candidates: readonly string[], last: readonly Seat[]): Seat[] {
  const base = chosen ?? initialSeats(current, candidates, last);
  return Array.from({ length: players }, (_, i) => base[i] ?? GUEST_SEAT);
}

/** « Ne garder que le mien » : les autres places passent à Invité ; absent de la partie, je prends la première. */
export function onlyMine(seats: readonly Seat[], current: string): Seat[] {
  const mine = Math.max(0, seats.indexOf(current));
  return seats.map((_, i) => (i === mine ? current : GUEST_SEAT));
}

/** Les scores du joueur `index` (0 : joueur 1) dans la séance. */
export const seatScores = (played: readonly PlayedScore[], index: number): PlayedScore[] => played.filter((p) => (p.player ?? 1) === index + 1);

// ---------------------------------------------------------------------------
// Les scores

const samePlayed = (a: PlayedScore, b: PlayedScore) => a.at === b.at && a.score === b.score && (a.player ?? 1) === (b.player ?? 1);

/**
 * Range les scores de la séance chez leurs joueurs : retirés du journal de tous ceux qui les avaient
 * (`holders`, dont l'hôte), puis écrits chez le profil de leur place. Sans profil (Invité, place non
 * donnée), ils restent au journal de la borne en cours, marqués à personne (`given: false`).
 */
export function assignScores(dataDir: string, table: string, played: readonly PlayedScore[], seats: readonly Seat[], host: string, holders: readonly string[], now = new Date()): void {
  const owners = new Map<string, PlayedScore[]>();
  for (const p of played) {
    const seat = seats[(p.player ?? 1) - 1];
    const owner = seat && seat !== GUEST_SEAT ? seat : undefined;
    const to = owner ?? host;
    const { given: _g, ...kept } = p;
    owners.set(to, [...(owners.get(to) ?? []), { ...kept, profile: to, given: owner !== undefined }]);
  }
  for (const id of new Set([host, ...holders, ...owners.keys()])) {
    const file = scoreJournalFile(profileDir(dataDir, id));
    const read = loadScoreJournal(file, now);
    // Un journal d'une version plus récente se lit sans s'écrire.
    if (read.newer) continue;
    const before = read.journal.tables[table] ?? [];
    const without = before.filter((p) => !played.some((q) => samePlayed(p, q)));
    const added = owners.get(id) ?? [];
    if (without.length === before.length && !added.length) continue;
    if (without.length) read.journal.tables[table] = without;
    else delete read.journal.tables[table];
    addPlayed(read.journal, table, added, now);
    saveScoreJournal(file, read.journal);
  }
}

// ---------------------------------------------------------------------------
// L'XP

/** Ce qu'une partie a ajouté au niveau d'un joueur, de quoi le reprendre en entier. */
export interface GameGrant {
  gains: XpGain[];
  day: string;
  xp: number;
  seconds: number;
  games: number;
  table: string;
  best?: { was?: number; now: number };
  bestPaid?: { was?: string; now: string };
  beaten: number;
  doubled: number;
  nightOwl: boolean;
  vr: boolean;
  vision3d: boolean;
}

export function grantOf(before: LevelState, after: LevelState, gains: readonly XpGain[], facts: GameFacts): GameGrant {
  const day = dayKey(facts.at);
  const key = tableKey(facts.table);
  const a = after.days[day];
  const b = before.days[day];
  return {
    gains: [...gains],
    day,
    xp: (a?.xp ?? 0) - (b?.xp ?? 0),
    seconds: (a?.seconds ?? 0) - (b?.seconds ?? 0),
    games: (a?.games ?? 0) - (b?.games ?? 0),
    table: key,
    ...(after.bests[key] !== before.bests[key] ? { best: { ...(before.bests[key] !== undefined ? { was: before.bests[key] } : {}), now: after.bests[key]! } } : {}),
    ...(after.bestPaid[key] !== before.bestPaid[key] ? { bestPaid: { ...(before.bestPaid[key] !== undefined ? { was: before.bestPaid[key] } : {}), now: after.bestPaid[key]! } } : {}),
    beaten: after.beaten - before.beaten,
    doubled: after.doubled - before.doubled,
    nightOwl: after.nightOwl && !before.nightOwl,
    vr: after.vr && !before.vr,
    vision3d: after.vision3d && !before.vision3d,
  };
}

/** Le niveau sans cette partie. Les badges déjà reçus restent (ils sont publiés). */
export function revokeGame(state: LevelState, g: GameGrant): LevelState {
  const gains = [...state.gains];
  let taken = 0;
  for (const gain of g.gains) {
    const i = gains.findIndex((o) => o.kind === gain.kind && o.at === gain.at && o.xp === gain.xp && o.table === gain.table);
    if (i >= 0) gains.splice(i, 1);
    taken += gain.xp;
  }
  const today = state.days[g.day];
  const days = { ...state.days };
  if (today) days[g.day] = { ...today, xp: Math.max(0, today.xp - g.xp), seconds: Math.max(0, today.seconds - g.seconds), games: Math.max(0, today.games - g.games) };
  const bests = { ...state.bests };
  if (g.best && bests[g.table] === g.best.now) {
    if (g.best.was === undefined) delete bests[g.table];
    else bests[g.table] = g.best.was;
  }
  const bestPaid = { ...state.bestPaid };
  if (g.bestPaid && bestPaid[g.table] === g.bestPaid.now) {
    if (g.bestPaid.was === undefined) delete bestPaid[g.table];
    else bestPaid[g.table] = g.bestPaid.was;
  }
  const xp = Math.max(0, state.xp - taken);
  // Un moment à montrer qui ne tient plus : retiré avec les XP.
  const { pending, ...rest } = state;
  const kept = pending && (pending.badges.length || pending.start || levelOf(xp).level > levelOf(pending.from).level) ? { pending: { ...pending, to: xp } } : {};
  return {
    ...rest,
    ...kept,
    xp,
    gains,
    days,
    bests,
    bestPaid,
    beaten: Math.max(0, state.beaten - g.beaten),
    doubled: Math.max(0, state.doubled - g.doubled),
    nightOwl: g.nightOwl ? false : state.nightOwl,
    vr: g.vr ? false : state.vr,
    vision3d: g.vision3d ? false : state.vision3d,
  };
}

/** La partie au niveau d'un profil qui n'est pas en cours : son fichier, sans changer de profil. */
export function grantToProfile(dataDir: string, id: string, facts: GameFacts): GameGrant | undefined {
  const dir = levelsDir(profileDir(dataDir, id));
  const read = loadLevels(dir, facts.at);
  if (read.newer) return undefined;
  const before = read.state;
  const newTable = before.bests[tableKey(facts.table)] === undefined;
  const r = gameGains(before, { ...facts, newTable });
  let next = r.state;
  if (levelOf(next.xp).level > levelOf(before.xp).level) next = celebrate(next, before.xp, [], facts.at);
  saveLevels(dir, next);
  return grantOf(before, next, r.gains, facts);
}

export function revokeFromProfile(dataDir: string, id: string, grant: GameGrant, now = new Date()): void {
  const dir = levelsDir(profileDir(dataDir, id));
  const read = loadLevels(dir, now);
  if (!read.newer) saveLevels(dir, revokeGame(read.state, grant));
}
