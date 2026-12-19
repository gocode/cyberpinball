// La boucle du relais des boutons en fil dédié (zen-relay-worker.ts) : lit les boutons du joystick, rend
// leurs touches au jeu (bridgeZenKeysIn, zen-keys.ts) et ne dort que RELAY_POLL_MS entre deux lectures.
//
// Pourquoi une boucle à part : le sondage du processus principal (joystick-input.ts) tournait sur
// setInterval(10) de Node, donc sur la minuterie de Windows. Mesuré le 18/12/2026 sur le PinCab : 15,4 ms
// (médiane) quand Windows ignore la demande de 10 ms, ce qui est le cas du front-end pendant une partie
// (fenêtres masquées) ; le flip de Future Pinball partait de 7 ms (moyenne) à 15 ms (pire cas) après l'appui.
// Ici : aucune minuterie de Node, une attente de haute résolution (fast-timer.ts), un appui lu en 1,1 ms
// (médiane) et 1,3 ms (99e centile) dans le même cas.
//
// Sans Electron ni koffi : la lecture, l'attente et le système de Windows sont donnés, pour qu'un essai
// y mette les siens.

import { joystickCode, type ButtonsSource, type ZenGameKey } from '@cyberpinball/core';
import type { JoystickReader } from '@cyberpinball/win-displays';
import { DelayStats } from './relay-stats';
import { bridgeZenKeysIn, type ZenKeysSystem, type ZenOtherGame } from './zen-keys';

/**
 * Attente entre deux lectures des boutons. Invariant (essai zen-relay) : jamais plus de 2 ms, sans quoi le
 * relais ne vaut plus le sondage de 10 ms qu'il remplace. À 0,5 ms la minuterie rend 1,1 ms : la lecture
 * suivante part ~1,1 ms plus tard, pour ~2 % d'un cœur sur la borne.
 */
export const RELAY_POLL_MS = 0.5;

/** Au-delà, l'écart entre deux lectures n'est plus une cadence mais une pause (machine en veille, fil gelé) : non compté. */
const GAP_MAX_MS = 1000;

export interface RelayConfig {
  source: ButtonsSource;
  game?: ZenGameKey;
  other?: ZenOtherGame;
}

export interface RelayLoopEnvironment {
  reader: Pick<JoystickReader, 'poll'>;
  /** Bloque environ `ms`. */
  sleep(ms: number): void;
  /** Heure en ms (monotone). */
  now(): number;
  /** Vrai quand le relais doit s'arrêter (partie finie). */
  stopped(): boolean;
  /** Ce que Windows donne au relais : premier plan, touches, table du jeu. */
  windows: Pick<ZenKeysSystem, 'foregroundPid' | 'key' | 'keysDown' | 'focusTable' | 'foregroundReport'>;
  gamePid: () => number | undefined;
  /** Où le relais s'exécute, pour le journal. */
  where: string;
  /** Une erreur de la boucle, notée une fois par message distinct (le relais continue). */
  report(error: unknown): void;
  /** Appelée une fois le relais en route (touches à rejouer trouvées) : `idle` vrai s'il n'y a rien à lire. */
  started?(info: { idle: boolean }): void;
}

interface Scheduled {
  at: number;
  run: () => void;
  /** Période d'une tâche répétée ; absent : une seule fois. */
  every?: number;
  cancelled: boolean;
}

/** Lit et relaie jusqu'à `stopped()`, puis arrête proprement le relais (touches relâchées, journal). */
export function runRelayLoop(config: RelayConfig, env: RelayLoopEnvironment): void {
  const listeners = new Set<(code: string, down: boolean) => void>();
  const tasks = new Set<Scheduled>();
  const gaps = new DelayStats();
  const schedule = (ms: number, run: () => void, every?: number): Scheduled => {
    const task: Scheduled = { at: env.now() + ms, run, every, cancelled: false };
    tasks.add(task);
    return task;
  };
  const system: ZenKeysSystem = {
    ...env.windows,
    now: env.now,
    watch: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    every: (ms, tick) => {
      const task = schedule(ms, tick, ms);
      return () => {
        task.cancelled = true;
        tasks.delete(task);
      };
    },
    after: (ms, run) => void schedule(ms, run),
    readCadence: () => {
      const summary = gaps.summary();
      return summary ? { where: env.where, summary } : undefined;
    },
  };
  const stop = bridgeZenKeysIn(config.source, env.gamePid, system, config.game, config.other);
  env.started?.({ idle: listeners.size === 0 && tasks.size === 0 });
  try {
    if (listeners.size === 0 && tasks.size === 0) return;
    let last = 0;
    while (!env.stopped()) {
      const at = env.now();
      if (last && at - last < GAP_MAX_MS) gaps.add(at - last);
      last = at;
      try {
        for (const e of env.reader.poll()) {
          const code = joystickCode(e.device, e.button, e.axis);
          for (const listener of [...listeners]) listener(code, e.down);
        }
      } catch (error) {
        env.report(error);
      }
      for (const task of [...tasks]) {
        if (task.cancelled || at < task.at) continue;
        if (task.every !== undefined) task.at = at + task.every;
        else tasks.delete(task);
        try {
          task.run();
        } catch (error) {
          env.report(error);
        }
      }
      env.sleep(RELAY_POLL_MS);
    }
  } finally {
    stop();
  }
}
