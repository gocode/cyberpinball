// « Revoir les didacticiels » (Menu système > Aide et infos > Commandes et didacticiels) : les gestes appris ou retirés sont de
// nouveau montrés (packages/core/src/didacticiel.ts), sur la roue puis à la prochaine partie.

import { resetLessons, t } from '@cyberpinball/core';
import type { ProvidedSystemItem } from './library';

/** Temps pendant lequel la ligne dit ce qui vient de se passer. */
const ANSWER_MS = 8000;

export function tutorialsItem(host: { dataDir: string; again(): void; changed(): void }): ProvidedSystemItem {
  let answer: { ok: boolean; until: number } | undefined;
  return {
    get detail() {
      if (!answer || Date.now() >= answer.until) return t('Les gestes de la roue et de la partie, montrés de nouveau');
      return answer.ok ? t('C’est fait : au retour sur la roue, puis à ta prochaine partie') : t('Impossible : le dossier des données refuse l’écriture');
    },
    run() {
      answer = { ok: resetLessons(host.dataDir), until: Date.now() + ANSWER_MS };
      if (answer.ok) host.again();
      setTimeout(() => host.changed(), ANSWER_MS + 50).unref();
      host.changed();
    },
  };
}
