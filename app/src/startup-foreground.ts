// Démarrage : le playfield prend vraiment le premier plan de Windows, et le journal dit quand.
//
// À l'ouverture de session ou à la relance par le bouton Start, Windows refuse souvent le premier
// plan à un processus qui vient de naître ; win.focus() seul n'y change rien, et le clavier va au
// bureau (« Program Manager ») pendant plusieurs secondes : les boutons « ne répondent pas pendant
// un moment ». On insiste donc (takeForeground, qui reprend le premier plan par bringToFront)
// tant que le premier plan est au bureau, jusqu'à CLAIM_MAX_MS, sans jamais le prendre à une autre
// application (une fenêtre ouverte entre-temps garde son premier plan). Aucun import d'electron :
// testé seul (premier-plan-demarrage.test.ts).

import type { ForegroundHolder } from './foreground-state';

/** Pause entre deux séries d'essais (une série dure environ 1,5 s). */
export const CLAIM_RETRY_MS = 500;
/** Au-delà, le premier plan est dit « jamais arrivé » au journal. */
export const CLAIM_MAX_MS = 30_000;

export interface ClaimDeps {
  /** Une série d'essais de premier plan (takeForeground) ; vrai si une fenêtre de Cyber Pinball l'a. */
  take(): Promise<boolean>;
  holder(): ForegroundHolder;
  wait(ms: number): Promise<void>;
  /** Secondes depuis le lancement du processus. */
  seconds(): number;
  log(line: string): void;
  warn(line: string): void;
  /** Hors écran, aucune fenêtre n'a de premier plan à prendre. */
  offscreen: boolean;
  /** Vrai quand une partie a pris la suite : il n'y a plus rien à reprendre. */
  cancelled?(): boolean;
}

export type ClaimResult = 'taken' | 'elsewhere' | 'never' | 'offscreen' | 'cancelled';

/** Le démarrage ne se fait qu'une fois : une fenêtre rouverte plus tard (quart de tour, relance du menu) n'en refait pas le compte rendu. */
let ran = false;

export async function claimForegroundAtStart(deps: ClaimDeps): Promise<ClaimResult> {
  if (deps.offscreen || ran) return deps.offscreen ? 'offscreen' : 'cancelled';
  ran = true;
  const started = deps.seconds();
  const since = () => (deps.seconds() - started).toFixed(1);
  const at = () => deps.seconds().toFixed(1);
  for (let series = 1; ; series++) {
    if (deps.cancelled?.()) return 'cancelled';
    if ((await deps.take()) || deps.holder().kind === 'ours') {
      deps.log(`Démarrage : premier plan de Windows pris ${at()} s après le lancement (${series} série(s) d'essais).`); // i18n-ignore : journal
      return 'taken';
    }
    const holder = deps.holder();
    if (holder.kind !== 'desktop') {
      deps.warn(`Démarrage : premier plan de Windows resté à ${holder.label} ${at()} s après le lancement ; Cyber Pinball ne le lui prend pas.`); // i18n-ignore : journal
      return 'elsewhere';
    }
    if (deps.seconds() - started >= CLAIM_MAX_MS / 1000) {
      deps.warn(`Démarrage : premier plan de Windows jamais arrivé en ${since()} s, resté à ${holder.label} ; le clavier va au bureau.`); // i18n-ignore : journal
      return 'never';
    }
    await deps.wait(CLAIM_RETRY_MS);
  }
}
