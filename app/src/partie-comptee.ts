// Une partie compte-t-elle ? Une seule règle pour tout ce qui suit une partie : classements national et mondial,
// ligue, défis, tables du jour, carte de fin de partie et carte de la ligue (frontend.ts, ligue-menu.ts).
//
// Le VPX qui a joué la table n'en fait pas partie (décision du 22/12/2026) : une partie avec le VPX d'essai 10.9
// compte comme une partie avec le VPX 10.8.1 de Cyber Pinball. La version classée (`board`) vient des empreintes du
// .vpx et du script, jamais de la version de VPX : les deux vont dans les mêmes classements. Jusqu'au 22/12, le
// VPX d'essai était écarté (autre physique), sous deux règles qui ne lisaient pas la même chose (mode de la borne,
// ou choix de la table) ; la carte de la ligue disait « Prête » pour une partie qui ne pouvait pas compter.
//
// Restent écartés : le mode invité (la partie n'est à personne) et la partie à plusieurs sur la borne, dont chaque
// score part ensuite sous le profil de son joueur (local-players.ts), jamais sous celui du profil en cours.
// Sans electron à l'exécution : les tests chargent ce module tel quel.
import { t } from '@cyberpinball/core';

export interface GameCountFacts {
  /** Mode invité. */
  guest: boolean;
  /** Plusieurs joueurs à la table : les scores attendent de savoir à qui ils sont. */
  several?: boolean;
}

export type GameNotCounted = 'guest' | 'several';

/** Pourquoi cette partie ne compte pas sous le profil en cours ; undefined : elle compte. */
export function gameNotCounted(facts: GameCountFacts): GameNotCounted | undefined {
  if (facts.guest) return 'guest';
  if (facts.several) return 'several';
  return undefined;
}

/** La raison, dite au joueur (carte de fin de partie, carte de la ligue). */
export function gameNotCountedText(why: GameNotCounted): string {
  return why === 'guest' ? t('Mode invité : pas de classement') : t('Partie à plusieurs : chaque score compte pour son joueur');
}
