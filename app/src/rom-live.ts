// La ROM que PinMAME n'a pas pu démarrer, vue pendant la partie (packages/core/src/romstart.ts) : VPX reste ouvert sur
// une table muette, sans DMD, et le joueur ne sait pas pourquoi avant de la quitter (Twilight Zone d'un joueur,
// 05/12/2026 : tz_94ch absente, rapport « Aucun problème détecté »). Le journal de VPX est relu toutes les
// quelques secondes, seulement ce que la partie y a écrit ; le même constat que le retour de partie et le
// diagnostic (romStartFailure), dit tout de suite.
//
// Pas de seuil de durée : ce qui tranche est la ligne « Failed to start emulation of rom » (précédée des
// « <fichier> NOT FOUND »), jamais le temps passé. Une partie qui se finit vite, une table sans ROM, un fichier
// absent d'une ROM qui a démarré (« New PinMAME game started ») ne la produisent pas. La fenêtre d'observation
// est celle où PinMAME démarre : au lancement du script, à la fin du chargement de la table (jusqu'à une minute
// ou deux sur une borne lente) ; au-delà, on cesse de lire.

import * as fs from 'node:fs';
import { repairMojibake, romStartFailure, type RomStartFailure } from '@cyberpinball/core';

/** Délai entre deux relectures du journal. */
export const ROM_LIVE_POLL_MS = 2000;
/** Passé ce délai depuis le lancement, PinMAME n'a plus de raison de démarrer : plus de relecture. */
export const ROM_LIVE_WATCH_MS = 5 * 60_000;

export interface RomLiveOptions {
  /** vpinball.log. */
  file: string;
  /** Taille du journal au lancement : ce qui est avant n'est pas de cette partie. */
  from: number;
  onFailure: (failure: RomStartFailure, afterMs: number) => void;
  pollMs?: number;
  watchMs?: number;
  now?: () => number;
}

/**
 * Suit le journal : `onFailure` une seule fois, quand la même ROM est restée non démarrée sur deux relectures de
 * suite (un script qui se rabat aussitôt sur une autre ROM écrit « New PinMAME game started » entre les deux).
 */
export function watchRomStart(opts: RomLiveOptions): { stop: () => void } {
  const now = opts.now ?? Date.now;
  const startedAt = now();
  let offset = opts.from;
  let text = '';
  let seen: string | undefined;
  let timer: NodeJS.Timeout | undefined;
  const stop = () => {
    if (timer) clearInterval(timer);
    timer = undefined;
  };
  const read = () => {
    let size: number;
    try {
      size = fs.statSync(opts.file).size;
    } catch {
      return;
    }
    // Journal recommencé entre-temps : tout ce qu'il contient est de cette partie.
    if (size < offset) {
      offset = 0;
      text = '';
    }
    if (size === offset) return;
    const fd = fs.openSync(opts.file, 'r');
    try {
      const buffer = Buffer.alloc(size - offset);
      fs.readSync(fd, buffer, 0, buffer.length, offset);
      offset = size;
      text += buffer.toString('utf8');
    } finally {
      fs.closeSync(fd);
    }
  };
  const tick = () => {
    const elapsed = now() - startedAt;
    if (elapsed > (opts.watchMs ?? ROM_LIVE_WATCH_MS)) return stop();
    try {
      read();
    } catch {
      return;
    }
    // La dernière ligne, pas encore finie, attend la relecture suivante.
    const lines = repairMojibake(text).split(/\r?\n/);
    lines.pop();
    if (lines.some((line) => /\bNew PinMAME game started\b/.test(line))) return stop();
    const failure = romStartFailure(lines);
    if (!failure) return void (seen = undefined);
    const key = `${failure.rom}|${failure.missing.join('|')}`;
    if (seen !== key) {
      seen = key;
      return;
    }
    stop();
    opts.onFailure(failure, elapsed);
  };
  timer = setInterval(tick, opts.pollMs ?? ROM_LIVE_POLL_MS);
  timer.unref?.();
  return { stop };
}
