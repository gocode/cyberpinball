// Classement en ligne d'une partie à plusieurs sur la borne (14/12/2026) : chaque score part
// sous le profil de son joueur, signé avec la clé de ce profil.
//
// Un score signé ne se reprend pas : les autres bornes le gardent. Les scores attendent donc ici, dans
// un fichier de la borne, tant que les places peuvent encore être corrigées (« Corriger les joueurs »),
// et ne partent qu'une fois le bilan quitté (app/src/local-players.ts).
//
// Signer ne demande pas d'entrer dans le profil : sa clé est dans son social.json. Une seule identité
// reste connectée ; le score est écrit dans le classements.json de son joueur, d'où il repart à chaque
// connexion de ce profil.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { avatarHashOf, readAvatarFile, type AvatarImage } from './avatar';
import { levelsDir, loadLevels } from './levels';
import { GUEST_SEAT, seatScores, type Seat } from './local-players';
import { playerNetwork, profileIdentity } from './profile-online';
import { loadPlayerProfiles, profileDir } from './profiles';
import { knownCountry, loadRankings, mergeRankings, rankingsFile, saveRankings, signScore, verifyScore, type RankedScore } from './rankings';
import type { PlayedScore } from './scoreboard';
import { parseSocialState, socialFile, type SocialState } from './social';
import { readJsonFile } from './store';

export const PENDING_SCORES_FILE = 'scores-a-publier.json';
/** Bien plus qu'une soirée : au-delà, les plus anciens partent. */
const PENDING_MAX = 200;

/** La version exacte de la table jouée, telle qu'elle est classée. */
export type RankedGame = Pick<RankedScore, 'board' | 'balls' | 'table'>;

/** Un score qui attend de partir sous la clé de `profile` ; `game` : la partie, remplacée en entier par une correction. */
export interface PendingScore {
  game: string;
  profile: string;
  score: RankedGame & Pick<RankedScore, 'score' | 'at' | 'how'>;
}

const pendingFile = (dataDir: string) => path.join(dataDir, PENDING_SCORES_FILE);

export function loadPendingScores(dataDir: string): PendingScore[] {
  try {
    const raw = readJsonFile(pendingFile(dataDir)) as { scores?: unknown } | null;
    return Array.isArray(raw?.scores)
      ? raw.scores.filter((s): s is PendingScore => !!s && typeof s.game === 'string' && typeof s.profile === 'string' && !!s.score && typeof s.score === 'object')
      : [];
  } catch {
    return [];
  }
}

export function savePendingScores(dataDir: string, scores: readonly PendingScore[]): void {
  if (!scores.length) return fs.rmSync(pendingFile(dataDir), { force: true });
  fs.mkdirSync(dataDir, { recursive: true });
  writeFileAtomic(pendingFile(dataDir), JSON.stringify({ v: 1, scores: scores.slice(-PENDING_MAX) }) + '\n');
}

/** Les scores d'une partie, à la place de ceux qu'elle avait déjà en attente. */
export function holdScores(dataDir: string, game: string, scores: readonly Omit<PendingScore, 'game'>[]): void {
  const before = loadPendingScores(dataDir);
  const others = before.filter((s) => s.game !== game);
  if (others.length === before.length && !scores.length) return;
  savePendingScores(dataDir, [...others, ...scores.map((s) => ({ game, ...s }))]);
}

/**
 * Ce qui peut partir d'une partie dont les places sont choisies : rien pour l'Invité, ni pour un record
 * du tableau d'honneur, qui ne dit pas quel joueur l'a fait.
 */
export function seatsToPublish(played: readonly PlayedScore[], seats: readonly Seat[], game: RankedGame): Omit<PendingScore, 'game'>[] {
  return seats.flatMap((profile, i) =>
    profile === GUEST_SEAT
      ? []
      : seatScores(played, i)
          .filter((p) => seats.length < 2 || p.how !== 'record' || p.player !== undefined)
          .map((p) => ({ profile, score: { board: game.board, ...(game.balls ? { balls: game.balls } : {}), table: game.table, score: p.score, at: p.at, how: p.how } })),
  );
}

/** Ce profil peut avoir des scores au classement : il a une identité en ligne ; jamais un Enfant ni un Invité. */
export function profileRanked(dataDir: string, id: string): boolean {
  const profile = loadPlayerProfiles(dataDir).find((p) => p.id === id);
  return !!profile && profile.type !== 'enfant' && profile.type !== 'invite' && profileIdentity(profile);
}

export type ProfilePublication =
  /** Signé et gardé chez son joueur ; `relay` : ce profil est en ligne, la borne peut l'envoyer tout de suite. */
  | { outcome: 'sent'; score: RankedScore; relay: boolean; avatar?: AvatarImage }
  /** Rien à publier, et rien à attendre : profil jamais mis en ligne, Enfant, partage coupé, score refusé. */
  | { outcome: 'never' }
  /** Sa clé ou son classement ne se lit pas maintenant : à reprendre plus tard. */
  | { outcome: 'later' };

/** Publie un score sous un profil qui n'est pas celui en cours. Republier le même score ne l'ajoute pas deux fois. */
export function publishForProfile(dataDir: string, id: string, score: PendingScore['score'], opts: { country?: string; now?: Date } = {}): ProfilePublication {
  const now = opts.now ?? new Date();
  if (!profileRanked(dataDir, id)) return { outcome: 'never' };
  const dir = profileDir(dataDir, id);
  let state: SocialState | undefined;
  try {
    // Jamais loadSocial : il créerait une clé neuve là où celle du joueur manque.
    state = parseSocialState(JSON.parse(fs.readFileSync(socialFile(dir), 'utf8')));
  } catch {
    state = undefined;
  }
  if (!state) return { outcome: 'later' };
  if (!state.enabled || state.shareScores === false) return { outcome: 'never' };
  const country = knownCountry(state.country) ? state.country : opts.country;
  const avatar = state.avatar ? avatarHashOf(state.avatar) : undefined;
  const { xp } = loadLevels(levelsDir(dir), now).state;
  // Relu comme le ferait une autre borne : un score qu'elles refuseraient ne s'écrit pas.
  const signed = verifyScore(signScore(state.key, { ...score, name: state.name, ...(country ? { country } : {}), ...(avatar ? { avatar } : {}), xp }), now);
  if (!signed) return { outcome: 'never' };
  const file = rankingsFile(dir);
  const { store, newer } = loadRankings(file, now);
  if (newer) return { outcome: 'later' };
  if (mergeRankings(store, [signed], state.key.publicKey, now).length) saveRankings(file, store);
  const profile = loadPlayerProfiles(dataDir).find((p) => p.id === id)!;
  const image = state.avatar ? readAvatarFile(dir, state.avatar) : undefined;
  return { outcome: 'sent', score: signed, relay: playerNetwork(dataDir, profile) !== 'off', ...(image ? { avatar: image } : {}) };
}
