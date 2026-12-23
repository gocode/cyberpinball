// La veille du PC pendant le train de fusion (scripts/publication-groupee.mjs --train).
//
// Pourquoi (23/12/2026) : le train fabrique une préversion en 45 min à plus d'une heure (VPX corrigé compris) ;
// une mise en veille du PC fige tout, sans erreur, et la préversion sort des heures plus tard. Le train demande donc
// à Windows de ne pas mettre le PC en veille d'inactivité tant qu'il travaille (lot, porte rapide, publication,
// envoi, suite lente), et la rend dès qu'il est au repos.
//
// Une demande d'état d'exécution (SetThreadExecutionState, ES_CONTINUOUS | ES_SYSTEM_REQUIRED) :
// - jamais ES_DISPLAY_REQUIRED : l'écran reste libre de s'éteindre ;
// - aucun réglage de Windows touché (ni plan d'alimentation, ni powercfg) ;
// - elle appartient au fil du processus qui l'a faite : si le train meurt, Windows la retire seul ;
// - hors Windows, rien n'est demandé.
//
// Limite connue (23/12/2026, journal Système) : elle ne retient que la veille d'INACTIVITÉ. Elle est sans effet sur une
// veille voulue (fermeture du capot, bouton d'alimentation ou de veille, API d'une application : motifs « Button or
// Lid » et « Application API » de Kernel-Power 42). Détail : la fiche « Train figé par une mise en veille du PC » de la base
// interne des problèmes.

import { createRequire } from 'node:module';

/** Les drapeaux de SetThreadExecutionState (winbase.h). */
export const ES_CONTINUOUS = 0x80000000;
export const ES_SYSTEM_REQUIRED = 0x00000001;
export const ES_DISPLAY_REQUIRED = 0x00000002;

/** La demande tenue : le système reste éveillé, l'écran non (jamais ES_DISPLAY_REQUIRED). */
export const ETAT_TENU = (ES_CONTINUOUS | ES_SYSTEM_REQUIRED) >>> 0;
/** La demande rendue : ES_CONTINUOUS seul efface la précédente du fil. */
export const ETAT_RENDU = ES_CONTINUOUS;

/**
 * L'appel Windows, par koffi (déjà une dépendance : packages/win-displays) : drapeaux -> état précédent du fil, 0 si Windows
 * refuse. Jette si koffi ou kernel32 ne se chargent pas. Il doit toujours être appelé depuis le même fil (le principal) :
 * la demande appartient au fil qui l'a faite.
 */
export function appelWindows({ require = createRequire(import.meta.url) } = {}) {
  const koffi = require('koffi');
  const SetThreadExecutionState = koffi.load('kernel32.dll').func('uint32_t __stdcall SetThreadExecutionState(uint32_t esFlags)');
  return (drapeaux) => SetThreadExecutionState(drapeaux);
}

/**
 * La demande de veille d'un processus : `prendre()` à l'entrée au travail, `rendre()` au repos. Jamais d'erreur : si Windows
 * ou koffi refusent, le journal le dit et le train travaille sans la demande.
 * `plateforme` et `appel` sont là pour les essais ; `say` écrit au journal du train.
 */
export function creerVeille({ plateforme = process.platform, appel, say = () => {} } = {}) {
  let tenue = false;
  return {
    /** La demande est-elle tenue en ce moment ? */
    get tenue() {
      return tenue;
    },
    /** Rend true si la demande est tenue (déjà, ou à l'instant). Hors Windows : false, sans rien dire. */
    prendre() {
      if (tenue) return true;
      if (plateforme !== 'win32') return false;
      try {
        appel ??= appelWindows();
        if (!appel(ETAT_TENU)) throw new Error('Windows a refusé la demande');
      } catch (error) {
        say(`Veille : demande impossible (${error.message}) ; le PC peut se mettre en veille pendant le train.`);
        return false;
      }
      tenue = true;
      say('Veille : le PC reste éveillé tant que le train travaille (l\'écran reste libre de s\'éteindre).');
      return true;
    },
    /** Rend la demande, si elle était tenue. */
    rendre() {
      if (!tenue) return false;
      tenue = false;
      try {
        appel(ETAT_RENDU);
      } catch {
        // Le fil finira de toute façon par la perdre ; le journal dit ce qui compte : le train est au repos.
      }
      say('Veille : demande rendue, le PC peut se mettre en veille.');
      return true;
    },
  };
}
