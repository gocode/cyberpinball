// Lancement d'un programme que Windows peut refuser. Node rend la plupart des refus par l'événement
// « error », mais en lève certains (« spawn UNKNOWN », rapport du 27/12/2026 : la même table s'est lancée
// juste avant et juste après) : l'exception traversait toute la préparation de la partie, sans message et
// sans retour à l'écran des tables. Un refus passager est réessayé une fois ; sinon il est rendu à l'appelant.

import { isElevationRefusal } from '@cyberpinball/core';

/** Attente avant le second essai : le temps qu'un antivirus ou une mise à jour rende le fichier. */
const RETRY_AFTER_MS = 250;

const pause = (ms: number): void => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

export function startProgram<T>(start: () => T, log: (line: string) => void, wait: (ms: number) => void = pause): { child: T } | { error: Error } {
  try {
    return { child: start() };
  } catch (error) {
    // Droits d'administrateur exigés : un second essai donnerait la même réponse.
    if (isElevationRefusal(error)) return { error: error as Error };
    log(`[avertissement] Lancement refusé par Windows (${(error as Error).message}) : second essai.`); // i18n-ignore : journal
  }
  wait(RETRY_AFTER_MS);
  try {
    return { child: start() };
  } catch (error) {
    return { error: error as Error };
  }
}
