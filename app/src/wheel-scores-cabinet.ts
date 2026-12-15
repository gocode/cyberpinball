// Les scores de la borne sur une table, un par profil (scores de la roue, wheel-scores.ts) :
// le meilleur score de chaque profil (hors invité et hors scores d'usine), avec le nom du profil.
// Sans profil, le dossier de données seul : le joueur de la borne.

import {
  factoryScore,
  loadPlayerProfiles,
  loadScoreJournal,
  ownScores,
  profileDir,
  scoreJournalFile,
  t,
  type PlayedScore,
} from '@cyberpinball/core';
import { profileName } from './profile-picker';
import { profileCard } from './profiles-bridge';
import type { CabinetScore } from './wheel-scores';
import * as path from 'node:path';

/** Le meilleur score d'une liste de parties qui sont bien au joueur, hors score d'usine. */
export function bestOwn(played: readonly PlayedScore[]): number | undefined {
  let best: number | undefined;
  for (const p of ownScores(played)) if (!factoryScore(p.score) && (best === undefined || p.score > best)) best = p.score;
  return best;
}

/**
 * Du meilleur au moins bon. `tableId` : TableEntry.id (clé du journal des scores). `playerDir` : le
 * dossier du joueur en cours, marqué `me`. `fallback` : le meilleur score du dossier principal quand
 * la borne n'a aucun profil lisible.
 */
export function cabinetLadder(dataDir: string, tableId: string, playerDir: string, fallback?: { score: number | undefined; name: string }): CabinetScore[] {
  const ladder: CabinetScore[] = [];
  for (const profile of loadPlayerProfiles(dataDir)) {
    if (profile.type === 'invite') continue;
    const played = loadScoreJournal(scoreJournalFile(profileDir(dataDir, profile.id))).journal.tables[tableId] ?? [];
    const score = bestOwn(played);
    if (score === undefined) continue;
    const card = profileCard(dataDir, profile);
    const me = path.resolve(profileDir(dataDir, profile.id)) === path.resolve(playerDir);
    ladder.push({ score, name: profileName(card), face: card.avatar, ...(me ? { me: true as const } : {}) });
  }
  if (ladder.length) return ladder.sort((a, b) => b.score - a.score);
  return fallback?.score ? [{ score: fallback.score, name: fallback.name || t('Borne'), me: true }] : [];
}
