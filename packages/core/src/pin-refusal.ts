// Pourquoi un PIN est refusé : un seul texte, le même partout où un PIN de profil ou celui du profil principal
// est demandé (« Qui joue ? », Menu système, gestion des profils). Un refus dit toujours pourquoi : PIN faux,
// attente après trop d'essais (avec le temps qui reste), vérification déjà en cours, contrôle parental
// illisible, ou PIN juste donné depuis un profil Enfant ou Invité. Et la ligne de journal de chaque essai,
// sans jamais le PIN, pour reconnaître après coup un PIN juste refusé (retour d'essai du 11/12/2026).

import { t } from './i18n';
import type { PinResult } from './parental';

export type PinRefusal = Exclude<PinResult, 'ok'>;

/** Le texte montré au joueur pour ce refus ; `waitSeconds` : ce qui reste de l'attente (0 : inconnu). */
export function pinRefusalText(result: PinRefusal, waitSeconds = 0): string {
  switch (result) {
    case 'incorrect':
      return t('PIN incorrect.');
    case 'wait':
      return waitSeconds > 0
        ? t('Trop d’essais : réessaie dans {seconds} s.', { seconds: waitSeconds })
        : t('Trop d’essais : réessaie dans un instant.');
    case 'busy':
      return t('Un PIN est déjà en cours de vérification : réessaie dans un instant.');
    case 'guest':
      return t('PIN juste, mais il n’ouvre rien depuis un profil Enfant ou Invité : choisis le profil principal dans « Qui joue ? ».');
    case 'storage':
      return t('Le PIN n’a pas pu être vérifié : le contrôle parental n’a pas pu être enregistré.');
    case 'locked':
      return t('Le PIN du profil principal ne peut pas être vérifié : le contrôle parental est illisible ou sans PIN.');
  }
}

/**
 * La ligne de journal d'un essai de PIN : où il a été demandé, pour quel profil, le résultat et ce qui l'explique
 * (secondes d'attente, raison du verrou). Le PIN n'y figure jamais, ni sa longueur.
 */
export function pinLogLine(where: string, profile: string, result: PinResult, detail?: string): string {
  const said = result === 'ok' ? 'accepté' : `refusé (${result})`; // i18n-ignore : journal
  return `Profils : PIN de « ${profile} » ${said}, ${where}${detail ? ` ; ${detail}` : ''}.`; // i18n-ignore : journal
}
