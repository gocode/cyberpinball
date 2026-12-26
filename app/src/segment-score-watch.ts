// Relevé du score d'une table à ROM dont la mémoire ne le donne pas (rapport du 15/12/2026 : Old Coney Island, Fox Lady,
// Paragon, Flash Gordon, Buck Rogers, Sinbad…) : les afficheurs à segments de PinMAME, tels que le joueur les voit sur
// le backglass. VPX corrigé (série 31) les donne par la page /api/segs de son inspector (127.0.0.1) ; le calcul est dans
// packages/core/src/segscore.ts, le suivi des parties dans gametracker.ts. La table n'est ni copiée ni modifiée.
//
// Dernier recours : table-scores.ts ne l'indique que pour une table qui n'a ni carte mémoire relevable ni script de relevé.
// Aucun relevé n'est un échec : la partie reste jouée, simplement sans score.

import { GameTracker, SegScoreReader, inspectorSegs, segLayoutKey, segScoreBlocks, type TrackedGame } from '@cyberpinball/core';
import type { SoloScoreWatch } from './solo-score-watch';

const POLL_MS = 500;

export interface SegmentScoreWatchOptions {
  port: number;
  log?(line: string): void;
  /** La table, pour le journal des parties (sans carte de fin de partie : une fin de partie est ici un silence des afficheurs, jamais sûre au point d'ouvrir une carte par-dessus la table). */
  tableId?: string;
  /** Une partie vient de finir ou d'être quittée. */
  onGame?(game: TrackedGame, finished: boolean): void;
  /** La table passe en partie. */
  onPlay?(): void;
  now?(): number;
  fetch?: typeof fetch;
}

export function watchSegmentScores(opts: SegmentScoreWatchOptions): SoloScoreWatch {
  const onGame = opts.onGame ?? ((g: TrackedGame, finished: boolean) => opts.log?.(`Relevé des afficheurs (${opts.tableId ?? '?'}) : partie ${finished ? 'finie' : 'quittée en cours'}, ${g.scores.join(' / ')} points.`)); // i18n-ignore : journal
  const now = opts.now ?? Date.now;
  const get = opts.fetch ?? fetch;
  const tracker = new GameTracker();
  const reader = new SegScoreReader();
  let read = false;
  let stopped = false;
  let busy = false;
  let lastIn: boolean | undefined;
  let playing = false;
  let layout = '';
  let missing = false;
  let lastRejected = '';

  async function poll(): Promise<void> {
    if (stopped || busy) return;
    busy = true;
    try {
      const response = await get(`http://127.0.0.1:${opts.port}/api/segs`, { signal: AbortSignal.timeout(800) });
      if (!response.ok) {
        // Un VPX d'avant la série 31 ne connaît pas la page : une ligne au journal, et on continue d'essayer sans bruit.
        if (!missing) opts.log?.(`Relevé des afficheurs : la page /api/segs répond ${response.status} (VPX sans le correctif 31), pas de score relevé.`); // i18n-ignore : journal
        missing = true;
        return;
      }
      missing = false;
      const displays = inspectorSegs(await response.json());
      const at = now();
      const seen = reader.read(displays, at);
      // La structure vue, une fois et à chaque changement : de quoi caler le relevé sur une table nouvelle.
      const blocks = segScoreBlocks(displays);
      const key = blocks.length ? segLayoutKey(blocks) : `aucun/${displays.length}`;
      if (key !== layout) {
        layout = key;
        const all = displays.map((d) => `${d.id}:${d.masks.length}x${[...new Set(d.types)].join('+')}`).join(' ');
        opts.log?.(`Relevé des afficheurs : ${displays.length} afficheurs (${all}), ${blocks.length} de score (${blocks.map((b) => b.id).join('/')}).`); // i18n-ignore : journal
      }
      if (!seen) return;
      if (seen.rejected) {
        // Une fois par nombre rejeté : les masques bruts, de quoi caler le relevé au prochain rapport.
        const rej = seen.rejected;
        const rk = `${rej.value}:${rej.masks.map((m) => m.masks.join(',')).join('|')}`;
        if (rk !== lastRejected) {
          lastRejected = rk;
          opts.log?.(`Relevé des afficheurs (${opts.tableId ?? '?'}) : lecture écartée, pas un score (${rej.reason}, ${rej.value}). Masques : ${rej.masks.map((m) => `${m.id}=[${m.masks.map((x) => '0x' + x.toString(16)).join(' ')}]`).join(' ')}.`); // i18n-ignore : journal
        }
      }
      read = true;
      const sample = seen.sample;
      const ended = tracker.feed(sample);
      if (ended) onGame(ended, ended.finished);
      if (sample.inGame && !playing) opts.onPlay?.();
      playing = sample.inGame;
      if (sample.inGame !== lastIn) opts.log?.(`Relevé des afficheurs : ${sample.inGame ? 'en partie' : 'attente'}, scores ${sample.scores.join('/')}.`); // i18n-ignore : journal
      lastIn = sample.inGame;
    } catch {
      // VPX charge encore la table, ou l'inspector ne répond pas : au prochain tour.
    } finally {
      busy = false;
    }
  }

  const timer = setInterval(() => void poll(), POLL_MS);
  void poll();
  return {
    via: 'afficheurs',
    games: () => tracker.games(),
    readable: () => read,
    stop() {
      if (!stopped) {
        stopped = true;
        clearInterval(timer);
        const last = tracker.stop(now());
        if (last) onGame(last, false);
      }
      return tracker.games();
    },
  };
}
