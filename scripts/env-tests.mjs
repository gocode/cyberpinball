// Les réglages que la console de pilotage pose dans son propre environnement, retirés de chaque processus de test
// (chargé par console-sur-stderr.mjs, que NODE_TEST_ARGS charge avant chaque fichier de test).
//
// Tout ce que lance la console en hérite : une session de correction, son npm run fusionner, le train qu'il démarre et
// les tests de ce train. Le 28/12/2026 à 10 h 31, PILOTAGE_SIGNATURES_MS (signatures de fichiers gardées 1,5 s dans la
// console) a fait échouer à coup sûr l'essai de fluidité de la console (« fichier changé : relu une fois ») à la porte
// d'un train lancé ainsi : la branche du lot, qui n'y touchait pas, a été écartée, et chaque lot suivant l'aurait été.
// CYBERPINBALL_CORE ferait charger aux tests le paquet de core construit par la console, pas celui de la branche.
// Un test qui veut l'un de ces réglages le pose lui-même.

export const PREFIXES_DE_LA_CONSOLE = ['PILOTAGE_', 'MESSAGERIE_'];
export const VARIABLES_DE_LA_CONSOLE = ['CYBERPINBALL_CORE', 'CYBERPINBALL_BORNE_DIR'];

/** Vrai pour un nom de variable que la console pose pour elle-même (casse ignorée, comme Windows). */
export const venueDeLaConsole = (nom) => {
  const n = String(nom).toUpperCase();
  return PREFIXES_DE_LA_CONSOLE.some((p) => n.startsWith(p)) || VARIABLES_DE_LA_CONSOLE.includes(n);
};

/** Retire de `env` les réglages de la console ; rend les noms retirés. */
export function environnementSansConsole(env = process.env) {
  const retirees = [];
  for (const nom of Object.keys(env)) {
    if (!venueDeLaConsole(nom)) continue;
    delete env[nom];
    retirees.push(nom);
  }
  return retirees;
}
