// Fond FullDMD pendant la partie (app/renderer/fond-fulldmd.js) : quand le DMD de VPX est posé dans la bande
// du fond de Cyber Pinball (habillage backdrop, fulldmdframe.ts), le fond réagit à ce qui se passe sur la
// table. Les évènements viennent du fichier d'écoute de la partie (watchTapEvents, dof-evenements-jeu.ts :
// appels DOF du script, bobines de la ROM, sons, boutons de la borne), lus ici de notre côté ; chacun prend
// sa réaction (backdropEventFor) et part vers la fenêtre du DMD.

import { backdropEventFor, type BackdropEvent } from '@cyberpinball/core';
import { watchTapEvents, type DofTapDeps, type DofTapFile } from './dof-evenements-jeu';

/** Lecture toutes les 30 ms : le fond se dessine à 30 images par seconde en partie. */
const POLL_MS = 30;
/** Une même réaction du même côté, pas plus souvent (un spinner qui tourne, une rafale de bobines). */
const SAME_EVENT_MS = 60;

export interface BackdropGameDeps {
  /** Fichier d'écoute de la partie (openTap), déjà passé à VPX. */
  tap: Pick<DofTapFile, 'file'>;
  /** Script de la table (rôle des évènements) ; undefined : boutons et sons seulement. */
  script: string | undefined;
  watchButtons?: DofTapDeps['watchButtons'];
  plungerPull?: DofTapDeps['plungerPull'];
  /** Une réaction pour le fond de la fenêtre du DMD. */
  send(event: BackdropEvent): void;
  log(line: string): void;
  now?: () => number;
}

export interface BackdropGame {
  stop(): void;
}

export function startBackdropGame(deps: BackdropGameDeps): BackdropGame {
  const now = deps.now ?? Date.now;
  const last = new Map<string, number>();
  const counts = new Map<string, number>();
  const events = watchTapEvents(deps.tap, deps.script, { fromEnd: false, watchButtons: deps.watchButtons, plungerPull: deps.plungerPull }, (c, on) => {
    const ev = backdropEventFor(c, on);
    if (!ev) return;
    const key = `${ev.kind}:${ev.side}`;
    const at = now();
    if (at - (last.get(key) ?? -Infinity) < SAME_EVENT_MS) return;
    last.set(key, at);
    counts.set(ev.kind, (counts.get(ev.kind) ?? 0) + 1);
    deps.send(ev);
  });
  const timer = setInterval(() => events.pull(now()), POLL_MS);
  // Départ de la partie : le fond s'ouvre comme les bandes LED, sans attendre un bouton.
  deps.send({ kind: 'game-start', side: 0 });
  let stopped = false;
  return {
    stop() {
      if (stopped) return;
      stopped = true;
      clearInterval(timer);
      events.stop();
      const seen = [...counts].map(([kind, n]) => `${kind} ${n}`).join(', ');
      deps.log(`Fond FullDMD de la partie : ${seen || 'aucun évènement reçu'}.`); // i18n-ignore : journal
    },
  };
}
