// Codes de sortie de scripts/publier.mjs que le train (scripts/publication-groupee.mjs) distingue d'un échec.
//
// LISTE_EN_RETARD : la release est publiée et les bornes d'aujourd'hui la lisent (plus haute étiquette) ; seules
// les bornes installées avant le 28/11/2026, qui ne lisent que les premières releases de la liste de GitHub, ne la
// voient pas encore. GitHub range cette liste par jour, puis par nom d'étiquette comme du texte : le jour (UTC) où le
// numéro gagne un chiffre (essai.99 puis essai.100), la nouvelle passe derrière les anciennes. La première publication
// d'un autre jour arrive en tête et les rattrape. Rien ne se relance sous le même numéro : pour le train, c'est un
// avertissement, et il publie le lot suivant sans s'arrêter (le 29/12/2026, la 0.3.1-essai.100 l'avait arrêté avec un
// lot vérifié en attente, et les sessions de ce lot avaient lu « publication ÉCHOUÉE »).
export const LISTE_EN_RETARD = 3;

/**
 * Les problèmes relevés après la publication (`unseen`, phrases de publier.mjs) se réduisent-ils au seul retard de
 * la liste des anciennes bornes ? `liste` : la phrase de ce retard, s'il y en a un.
 */
export function seulRetardDeListe(unseen, liste) {
  return Boolean(liste) && unseen.length === 1 && unseen[0] === liste;
}
