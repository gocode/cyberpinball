// Côté processus principal du relais des boutons en fil dédié (zen-relay-worker.ts) : lance le fil au début
// de la partie, lui donne le pid du jeu, relaie son journal, l'arrête à la fin de la partie, et rend la main au
// relais du processus principal (zen-keys.ts, bridgeZenKeysIn) si le fil ne démarre pas ou tombe en route.
//
// Le fil ne partage rien avec le processus principal que deux entiers (pid du jeu, drapeau d'arrêt) : le
// processus principal peut être occupé (fenêtres, réseau, roue) sans retarder une touche.

import * as path from 'node:path';
import { Worker } from 'node:worker_threads';
import { sdlLibraryIn, setKeyDown } from '@cyberpinball/win-displays';
import { locations, vpxInstall } from './paths';
import { relayKeyVks } from './zen-keys';
import type { RelayConfig } from './zen-relay-loop';
import type { RelayWorkerData, RelayWorkerMessage } from './zen-relay-worker';

/** Le fil annonce qu'il lit les boutons dans ce délai, sinon c'est le processus principal qui relaie. */
export const READY_TIMEOUT_MS = 6000;
/** À l'arrêt, le fil a ce délai pour relâcher ses touches et écrire son journal avant d'être coupé. */
export const STOP_TIMEOUT_MS = 2500;
/** Le pid du jeu est recopié dans le fil toutes les 50 ms (il apparaît et disparaît avec la partie). */
const PID_SYNC_MS = 50;

/** Ce que le relais prend au monde extérieur : un essai y met des faux. */
export interface RelayHost {
  /** Bibliothèque SDL de VPX ; undefined : introuvable. */
  sdlLibrary(): string | undefined;
  /** Lance le fil ; lève si le fichier du fil manque ou si les données ne partent pas. */
  startThread(data: RelayWorkerData): RelayThread;
  /** Relâche une touche virtuelle. */
  release(vk: number): void;
}

export interface RelayThread {
  on(event: 'message', listener: (message: RelayWorkerMessage) => void): void;
  on(event: 'error', listener: (error: Error) => void): void;
  on(event: 'exit', listener: () => void): void;
  terminate(): Promise<unknown> | unknown;
}

const realHost: RelayHost = {
  sdlLibrary: () => {
    // Essais : la bibliothèque d'un VPX installé ailleurs que dans le bac à sable (comme joystick-input.ts).
    const install = vpxInstall(locations());
    return process.env.CYBERPINBALL_SDL ?? (install && sdlLibraryIn(path.dirname(install.exe)));
  },
  startThread: (data) => {
    const worker = new Worker(path.join(__dirname, 'zen-relay-worker.js'), { workerData: data });
    worker.unref();
    return worker as unknown as RelayThread;
  },
  release: (vk) => void setKeyDown(vk, false),
};

/**
 * Lance le relais en fil pour une partie ; rend l'arrêt. `fallback` lance le relais du processus principal
 * et rend son arrêt : appelé une seule fois, si le fil est introuvable, tombe, ou ne démarre pas à temps.
 */
export function startZenRelay(config: RelayConfig, gamePid: () => number | undefined, fallback: () => () => void, host: RelayHost = realHost): () => void {
  const label = config.other?.name ?? 'Jeu de Zen'; // i18n-ignore : journal
  const box = new Int32Array(new SharedArrayBuffer(8));
  const syncPid = () => Atomics.store(box, 0, gamePid() ?? 0);
  let fallbackStop: (() => void) | undefined;
  let thread: RelayThread | undefined;
  let stopping = false;
  let ready = false;
  let exited = false;
  const timers: NodeJS.Timeout[] = [];
  const later = (run: () => void, ms: number, repeat = false) => {
    const timer = repeat ? setInterval(run, ms) : setTimeout(run, ms);
    timer.unref();
    timers.push(timer);
    return timer;
  };
  const clearTimers = () => {
    for (const timer of timers) {
      clearTimeout(timer);
      clearInterval(timer);
    }
    timers.length = 0;
  };
  /** Le fil n'est plus là : ses touches éventuellement tenues sont relâchées, il est coupé. */
  const dropThread = () => {
    const t = thread;
    thread = undefined;
    if (!t) return;
    Atomics.store(box, 1, 1);
    try {
      void Promise.resolve(t.terminate()).catch(() => undefined);
    } catch {
      // Déjà sorti.
    }
    try {
      for (const vk of relayKeyVks(config.source, config.game, config.other)) host.release(vk);
    } catch {
      // Relâchement de précaution : sans effet s'il échoue.
    }
  };
  const useFallback = (reason: string) => {
    if (stopping || fallbackStop) return;
    clearTimers();
    dropThread();
    console.log(`${label} : relais des boutons en fil dédié indisponible (${reason}), relais du processus principal à la place.`); // i18n-ignore : journal
    try {
      fallbackStop = fallback();
    } catch (error) {
      console.warn(`${label} : relais des boutons impossible (${(error as Error).message}).`); // i18n-ignore : journal
      fallbackStop = () => undefined;
    }
  };

  const dll = host.sdlLibrary();
  if (!dll) {
    useFallback('bibliothèque SDL introuvable'); // i18n-ignore : journal
    return () => fallbackStop?.();
  }
  try {
    syncPid();
    thread = host.startThread({ dll, config, box: box.buffer as SharedArrayBuffer });
  } catch (error) {
    useFallback((error as Error).message);
    return () => fallbackStop?.();
  }
  const mine = thread;
  mine.on('message', (message) => {
    if (thread !== mine) return;
    if (message.type === 'log') console.log(message.text);
    else if (message.type === 'ready') {
      ready = true;
      console.log(`${label} : relais des boutons lu par un fil dédié${message.precise ? ', minuterie de haute résolution' : ', minuterie à 1 ms (repli)'}.`); // i18n-ignore : journal
    }
    else if (message.type === 'failed') useFallback(message.error);
  });
  mine.on('error', (error) => thread === mine && useFallback(error.message));
  mine.on('exit', () => {
    exited = true;
    // Sorti sans qu'on l'ait demandé : avant ou après avoir démarré, une partie ne reste pas sans boutons.
    // (Fil sans bouton à lire : il sort tout de suite, sans avoir annoncé qu'il lit : rien à reprendre.)
    if (thread === mine && !stopping && ready) useFallback('le fil du relais s\'est arrêté'); // i18n-ignore : journal
  });
  later(syncPid, PID_SYNC_MS, true);
  later(() => {
    if (!ready && !exited && thread === mine && !stopping) useFallback('le fil n\'a pas démarré à temps'); // i18n-ignore : journal
  }, READY_TIMEOUT_MS);

  return () => {
    if (stopping) return;
    stopping = true;
    clearTimers();
    if (fallbackStop) return fallbackStop();
    if (!thread) return;
    Atomics.store(box, 1, 1);
    if (exited) return;
    // Le fil relâche ses touches et écrit son journal à son arrêt ; coupé au bout de STOP_TIMEOUT_MS s'il ne sort pas.
    const t = thread;
    const cut = setTimeout(() => {
      if (!exited) {
        console.log(`${label} : le fil du relais des boutons ne s'est pas arrêté, il est coupé.`); // i18n-ignore : journal
        dropThread();
      }
    }, STOP_TIMEOUT_MS);
    cut.unref();
    t.on('exit', () => clearTimeout(cut));
  };
}
