// Les variables d'environnement remises à VPX pour une partie, réunies en un seul endroit : la salle (casque), le score
// du DMD (dmd-score.ts) et l'écoute des évènements (dof-evenements-jeu.ts). Chacune passait son propre « env » à
// launchVpx, et le dernier remplaçait les autres en entier : dès qu'une partie avait un score réglé sur le DMD, la table
// ne savait plus où écrire ses appels DOF, donc ni toys, ni LED, ni fond animé (essai.63 à essai.81, 13/12/2026).

/** Les variables de toutes les sources ; undefined quand aucune n'en donne. */
export function vpxEnvironment(...sources: (Readonly<Record<string, string>> | undefined)[]): Record<string, string> | undefined {
  const env: Record<string, string> = {};
  for (const source of sources) {
    for (const [name, value] of Object.entries(source ?? {})) {
      // Deux sources pour une même variable : une des deux fonctions serait muette, sans que rien ne le dise.
      if (env[name] !== undefined && env[name] !== value) console.warn(`Lancement de VPX : variable ${name} donnée deux fois, la dernière valeur l'emporte.`); // i18n-ignore : journal
      env[name] = value;
    }
  }
  return Object.keys(env).length ? env : undefined;
}
