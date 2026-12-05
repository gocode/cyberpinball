// Variables d'environnement des essais et du développement, et relance propre de Cyber Pinball.
//
// Toutes les variables CYBERPINBALL_* sont des réglages d'essai, de démonstration ou de développement
// (docs/manuel : bac à sable, table imposée, pilote automatique, langue des captures…) : une borne
// normale n'en a aucune. Le 29/11/2026, un essai de Ghostbusters (CYBERPINBALL_STRESS,
// CYBERPINBALL_TABLE…) a lancé le veilleur de la relance par Start, qui a gardé ces variables : chaque
// appui long sur Start rouvrait Cyber Pinball en essai, droit sur Ghostbusters, fermé tout seul après
// la partie chronométrée. Invariants : un processus qui survit à l'essai (le veilleur) n'est pas lancé
// par un essai, et ce qu'il relance plus tard ne reçoit aucune de ces variables.

type Env = Readonly<Record<string, string | undefined>>;

/** Préfixe des variables d'essai (Windows ignore la casse des noms : la comparaison aussi). */
const TRIAL_PREFIX = 'CYBERPINBALL_';

/** Variables d'outils d'essai sans préfixe : le lanceur de tests de Node, le mode Node d'Electron. */
const TRIAL_EXTRA = ['NODE_TEST_CONTEXT', 'ELECTRON_RUN_AS_NODE'];

/** Variables qui font d'un lancement un essai sans opérateur (pilote, capture, banc, bac à sable). */
export const TRIAL_DRIVER_VARS = ['CYBERPINBALL_AUTOPILOT', 'CYBERPINBALL_CAPTURE', 'CYBERPINBALL_STRESS', 'CYBERPINBALL_HOME', 'CYBERPINBALL_HORS_ECRAN', 'NODE_TEST_CONTEXT'];

const isTrialName = (name: string): boolean => {
  const upper = name.toUpperCase();
  return upper.startsWith(TRIAL_PREFIX) || TRIAL_EXTRA.includes(upper);
};

/** Noms des variables d'essai présentes (avec une valeur), triés. */
export function trialEnvVars(env: Env): string[] {
  return Object.keys(env)
    .filter((name) => isTrialName(name) && env[name] !== undefined && env[name] !== '')
    .sort();
}

/** Lancement d'essai : une variable qui pilote un essai est présente (casse ignorée). */
export function trialLaunch(env: Env): boolean {
  const present = new Set(trialEnvVars(env).map((name) => name.toUpperCase()));
  return TRIAL_DRIVER_VARS.some((name) => present.has(name));
}

/**
 * Environnement d'un lancement normal de Cyber Pinball : celui de Windows, sans aucune variable
 * d'essai. Pour tout lancement décidé plus tard par l'utilisateur (relance par Start).
 */
export function appLaunchEnv(env: Env): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(env)) if (value !== undefined && !isTrialName(name)) out[name] = value;
  return out;
}

/**
 * Variables que Cyber Pinball pose lui-même en fonctionnement normal (mode débogage en partie,
 * borne dédiée, autres front-ends acceptés, volume du PuP-Pack en partie), et qu'une relance hérite : pas la trace d'un essai.
 */
export const SET_BY_APP = ['CYBERPINBALL_CADENCE_DIRECTE', 'CYBERPINBALL_BORNE_DEDIEE', 'CYBERPINBALL_AUTRES_MENUS_ACCEPTES', 'CYBERPINBALL_SON_DIRECT'];

/** Variables de Windows ou d'Electron qui ne disent rien d'un essai au démarrage. */
const NOT_WORTH_NOTING = ['ELECTRON_RUN_AS_NODE', ...SET_BY_APP];

/**
 * Ligne du journal au démarrage : variables d'essai vues. Hors essai (aucune variable qui pilote un
 * essai), c'est un avertissement : un processus resté d'un essai les a sans doute transmises.
 */
export function trialEnvNotice(env: Env): { warn: boolean; text: string } | undefined {
  const names = trialEnvVars(env).filter((name) => !NOT_WORTH_NOTING.includes(name.toUpperCase()));
  if (!names.length) return undefined;
  if (trialLaunch(env)) return { warn: false, text: `Lancement d'essai : ${names.join(', ')}.` }; // i18n-ignore : journal
  return { warn: true, text: `Variables d'essai au démarrage hors essai, laissées sans doute par un processus d'essai (veilleur ?) : ${names.join(', ')}.` }; // i18n-ignore : journal
}
