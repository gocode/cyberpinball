// D'où viennent les scores d'une table, décidé à UN seul endroit. Avant le 19/12/2026, chaque écran décidait de
// son côté si une table de Future Pinball « donne ses scores » : la fiche la grisait d'office (« pas encore lus
// par Cyber Pinball »), le tableau lui disait « aucun tableau d'honneur lisible » et la publication la prenait
// pour une partie du VPX d'essai, alors que ses scores étaient bien relevés (futurepinball-scores.ts).
// Tout ce qui demande « cette table a-t-elle des scores relevés ? » passe maintenant par ici.

import type { TableEmulator } from './tables';

/**
 * Ce qui relève les scores d'une table : la mémoire de sa ROM ou son tableau d'honneur (VPX), la mémoire que
 * Future Pinball écrit à sa fermeture (futurepinball-scores.ts), ou rien (Pinball FX, FX3, Midnight : les jeux
 * de Zen ne donnent pas leurs scores).
 */
export type ScoreSource = 'vpx' | 'futurepinball' | 'none';

/** Le relevé qui s'applique à ce jeu ; une entrée sans jeu est une table de VPX. */
export function scoreSource(emulator: TableEmulator | string | undefined): ScoreSource {
  if (emulator === undefined || emulator === 'vpx') return 'vpx';
  if (emulator === 'futurepinball') return 'futurepinball';
  return 'none';
}

/** Les parties de cette table entrent au tableau des scores, aux classements, aux niveaux et aux badges. */
export const givesScores = (emulator: TableEmulator | string | undefined): boolean => scoreSource(emulator) !== 'none';

/**
 * Les parties de cette table sont jouées avec le VPX de Cyber Pinball, ou avec son éventuelle version d'essai (dont
 * les scores comptent pareil depuis le 22/12/2026, app/src/partie-comptee.ts). Une table de Future Pinball ne passe jamais par VPX.
 */
export const playedWithVpx = (emulator: TableEmulator | string | undefined): boolean => scoreSource(emulator) === 'vpx';

/**
 * Chaque partie jouée se lit-elle toute seule (sa mémoire est décrite) ? C'est le cas de Future Pinball, dont la
 * mémoire donne le score de chaque joueur à chaque fermeture ; pour VPX, cela dépend de la carte de la ROM.
 */
export const readsEveryGame = (emulator: TableEmulator | string | undefined): boolean => scoreSource(emulator) === 'futurepinball';
