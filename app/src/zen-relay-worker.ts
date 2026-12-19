// Le fil qui rejoue les boutons du joystick en touches pour un jeu qui ne lit que le clavier (Future Pinball,
// Pinball FX, Pinball FX3) : sa propre lecture SDL, sa propre attente de haute résolution, aucune minuterie de
// Node ni boucle d'événements du processus principal entre l'appui et la touche (zen-relay-loop.ts, zen-relay.ts).
// Regroupé dans son propre fichier à la fabrication (paquet-application.mjs, SEPARATE_SCRIPTS).
//
// Aucune écriture de fichier : pas de garde des liens physiques. Le journal part par message, le
// processus principal l'écrit où il écrit le sien.

import { parentPort, workerData } from 'node:worker_threads';
import { createFastSleeper, openJoysticks, raiseThreadPriority } from '@cyberpinball/win-displays';
import { runRelayLoop, type RelayConfig } from './zen-relay-loop';
import { windowsKeysSystem } from './zen-keys';

/** Ce que zen-relay.ts donne au fil au démarrage. */
export interface RelayWorkerData {
  /** Bibliothèque SDL à charger. */
  dll: string;
  config: RelayConfig;
  /** Int32 partagés : [0] pid du jeu (0 : aucun), [1] 1 = arrêter. */
  box: SharedArrayBuffer;
}

/** Un message du fil au processus principal. */
export type RelayWorkerMessage =
  | { type: 'log'; text: string }
  | { type: 'ready'; precise: boolean }
  | { type: 'failed'; error: string }
  | { type: 'done' };

const port = parentPort!;
const post = (message: RelayWorkerMessage) => port.postMessage(message);
const data = workerData as RelayWorkerData;
const box = new Int32Array(data.box);

// Le journal du relais (zen-keys.ts) passe par console.log : renvoyé tel quel au processus principal.
const asText = (args: unknown[]) => args.map((a) => (typeof a === 'string' ? a : String(a))).join(' ');
console.log = (...args: unknown[]) => post({ type: 'log', text: asText(args) });
console.warn = console.log;

try {
  const reader = openJoysticks(data.dll);
  const sleeper = createFastSleeper();
  raiseThreadPriority();
  const seen = new Set<string>();
  runRelayLoop(data.config, {
    reader,
    sleep: (ms) => sleeper.sleep(ms),
    now: () => performance.now(),
    stopped: () => Atomics.load(box, 1) === 1,
    windows: windowsKeysSystem,
    gamePid: () => Atomics.load(box, 0) || undefined,
    where: sleeper.precise ? 'en fil dédié, minuterie de haute résolution' : 'en fil dédié, minuterie à 1 ms', // i18n-ignore : journal
    report: (error) => {
      const text = error instanceof Error ? error.message : String(error);
      if (seen.size < 5 && !seen.has(text)) {
        seen.add(text);
        post({ type: 'log', text: `Relais des boutons : erreur dans le fil (${text}), il continue.` }); // i18n-ignore : journal
      }
    },
    started: ({ idle }) => {
      if (!idle) post({ type: 'ready', precise: sleeper.precise });
    },
  });
  sleeper.close();
  reader.close();
  post({ type: 'done' });
} catch (error) {
  post({ type: 'failed', error: (error as Error).message });
}
