// Processus principal figé pour de bon (borne, 20/12/2026 : le journal de Cyber Pinball s'arrête en pleine partie
// UnSpike, plus aucune touche ne répond). watchEventLoop (event-loop-watch.ts) ne note un arrêt qu'une fois qu'il
// est fini : un blocage sans fin ne laisse aucune trace. Ici, un fil à part (worker) lit un compteur que le
// processus principal incrémente chaque seconde ; compteur arrêté depuis `staleMs` pendant une partie : le fil
// écrit lui-même la ligne au journal, et celle de la reprise s'il y en a une.
//
// Sans electron : testé seul.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { Worker } from 'node:worker_threads';

const STUCK = 'Processus principal figé depuis {n} s pendant la partie : plus aucune écriture au journal, touches et boutons ne passent plus (le jeu tourne peut-être encore).'; // i18n-ignore : journal
const RESUMED = 'Processus principal repris après {n} s sans réponse.'; // i18n-ignore : journal

const WORKER = `
const { workerData } = require('node:worker_threads');
const fs = require('node:fs');
const path = require('node:path');
const cells = new Int32Array(workerData.buffer);
let last = Atomics.load(cells, 0);
let since = Date.now();
let reported = false;
const write = (level, text) => {
  try {
    fs.mkdirSync(path.dirname(workerData.file), { recursive: true });
    fs.appendFileSync(workerData.file, new Date().toISOString() + ' [' + level + '] ' + text + '\\n', 'utf8');
  } catch {}
};
setInterval(() => {
  const beat = Atomics.load(cells, 0);
  const now = Date.now();
  if (beat !== last) {
    if (reported) write('avertissement', workerData.resumed.replace('{n}', String(Math.round((now - since) / 1000))));
    last = beat; since = now; reported = false;
    return;
  }
  if (!reported && Atomics.load(cells, 1) === 1 && now - since >= workerData.staleMs) {
    reported = true;
    write('avertissement', workerData.stuck.replace('{n}', String(Math.round((now - since) / 1000))));
  }
}, workerData.pollMs);
`;

export interface FreezeWatch {
  /** La partie est en cours (le fil ne signale un blocage que pendant elle). */
  setActive(active: boolean): void;
  stop(): void;
}

let current: FreezeWatch | undefined;

/** La partie commence ou finit : le fil ne signale un blocage que pendant elle (sans effet tant que startFreezeWatch n'a pas tourné). */
export function setFreezeWatchActive(active: boolean): void {
  current?.setActive(active);
}

export function startFreezeWatch(o: { file: string; staleMs?: number; beatMs?: number; pollMs?: number }): FreezeWatch {
  const buffer = new SharedArrayBuffer(8);
  const cells = new Int32Array(buffer);
  const beat = setInterval(() => Atomics.add(cells, 0, 1), o.beatMs ?? 1000);
  beat.unref();
  let worker: Worker | undefined;
  try {
    fs.mkdirSync(path.dirname(o.file), { recursive: true });
    worker = new Worker(WORKER, { eval: true, workerData: { buffer, file: o.file, stuck: STUCK, resumed: RESUMED, staleMs: o.staleMs ?? 10_000, pollMs: o.pollMs ?? 1000 } });
    worker.on('error', () => undefined);
    worker.unref();
  } catch {
    // Pas de fil : la surveillance manque, rien d'autre.
  }
  current = {
    setActive: (active) => void Atomics.store(cells, 1, active ? 1 : 0),
    stop: () => {
      clearInterval(beat);
      void worker?.terminate();
    },
  };
  return current;
}
