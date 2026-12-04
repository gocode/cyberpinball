// Le champ qui a le clavier dans la fenêtre d'un autre programme (Edge de la connexion à Google, des
// Applications), pour la télécommande (phone-remote.ts). Cyber Pinball ne lit pas la page d'Edge : il
// demande à Windows (UI Automation, win-displays) si ce champ masque un mot de passe. Sans cela, le
// téléphone montrait en clair le mot de passe tapé dans la connexion à Google (essai du 04/12/2026).
//
// La lecture tourne dans un fil (external-field-worker.ts) : une seule à la fois, abandonnée au-delà
// d'un délai (le fil est alors remplacé), jamais d'attente sur le fil principal.

import * as path from 'node:path';
import { Worker } from 'node:worker_threads';

export type ExternalFieldKind = 'password' | 'text';

/** Au-delà, la lecture est abandonnée (programme figé) : pas de champ connu, le fil est remplacé. */
export const EXTERNAL_FIELD_TIMEOUT_MS = 1500;

export interface ExternalFieldReader {
  /** Le champ qui a le clavier dans le processus `pid` ; undefined : aucun, ou inconnu. Une lecture déjà en cours est partagée. */
  read(pid: number): Promise<ExternalFieldKind | undefined>;
  stop(): void;
}

export function createExternalFieldReader(script = path.join(__dirname, 'external-field-worker.js'), timeoutMs = EXTERNAL_FIELD_TIMEOUT_MS): ExternalFieldReader {
  let worker: Worker | undefined;
  let pending: Promise<ExternalFieldKind | undefined> | undefined;
  let count = 0;

  function drop(): void {
    const w = worker;
    worker = undefined;
    if (w) void w.terminate().catch(() => undefined);
  }

  function start(): Worker {
    if (worker) return worker;
    const w = new Worker(script);
    w.unref();
    // Un fil qui tombe (koffi absent, Windows sans UI Automation) : le suivant repart de zéro.
    w.on('error', () => worker === w && drop());
    w.on('exit', () => {
      if (worker === w) worker = undefined;
    });
    worker = w;
    return w;
  }

  function read(pid: number): Promise<ExternalFieldKind | undefined> {
    if (pending) return pending;
    if (process.platform !== 'win32' || !Number.isInteger(pid) || pid <= 0) return Promise.resolve(undefined);
    const id = ++count;
    pending = new Promise<ExternalFieldKind | undefined>((resolve) => {
      let w: Worker;
      try {
        w = start();
      } catch {
        resolve(undefined);
        return;
      }
      const done = (kind: ExternalFieldKind | undefined) => {
        clearTimeout(timer);
        w.off('message', onMessage);
        w.off('exit', onExit);
        resolve(kind);
      };
      const onMessage = (m: { id: number; kind: unknown }) => {
        if (m?.id === id) done(m.kind === 'password' || m.kind === 'text' ? m.kind : undefined);
      };
      const onExit = () => done(undefined);
      const timer = setTimeout(() => {
        // Programme figé : la lecture en cours ne reviendra pas à temps, le fil est remplacé.
        if (worker === w) drop();
        done(undefined);
      }, timeoutMs);
      w.on('message', onMessage);
      w.on('exit', onExit);
      w.postMessage({ id, pid });
    }).finally(() => {
      pending = undefined;
    });
    return pending;
  }

  return {
    read,
    stop: () => {
      pending = undefined;
      drop();
    },
  };
}
