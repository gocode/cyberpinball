// Indice des réglages en partie : les deux MagnaSave ensemble ouvrent le menu de Cyber Pinball
// pendant une partie (dmdplace.ts, inGameMenuButtons), mais rien ne le disait au moment de jouer.
// Une ligne par-dessus VPX (game-notice.ts), sur les premières parties seulement, qui part pour de
// bon dès que le joueur a ouvert le menu une fois : un geste non écrit n'existe pas pour lui, mais
// un rappel à chaque partie deviendrait du bruit.
//
// Ce module garde le décompte (un petit fichier dans les données, écrit d'un seul coup) et
// l'horloge de la ligne ; le front-end la pose (frontend.ts, menuCorner) quand la zone des
// notifications l'autorise (par-dessus VPX, aucune autre notification) et ferme le menu → `used()`.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { buttonInfo, inGameMenuButtons } from './buttons';
import { t } from './i18n';
import type { CabinetButtons } from './model';
import type { NoticeView } from './notices';

/** Fichier du décompte, dans le dossier des données. */
export const IN_GAME_HINT_FILE = 'astuce-reglages-partie.json';
/** Nombre de parties où la ligne est montrée, si le joueur n'ouvre jamais le menu. */
export const IN_GAME_HINT_MAX_GAMES = 3;
/** Attente après le début de la partie (la table est à l'écran, la bille n'est pas encore lancée). */
export const IN_GAME_HINT_DELAY_MS = 8000;
/** Durée de la ligne. */
export const IN_GAME_HINT_SHOW_MS = 10000;

export interface InGameHintState {
  /** Parties où la ligne a vraiment été montrée. */
  shown: number;
  /** Le joueur a ouvert le menu au moins une fois : il le connaît. */
  used: boolean;
}

/** Le décompte lu ; un fichier absent ou abîmé vaut « rien montré » (la ligne reviendra, sans gravité). */
export function readInGameHint(dataDir: string): InGameHintState {
  try {
    const raw: unknown = JSON.parse(fs.readFileSync(path.join(dataDir, IN_GAME_HINT_FILE), 'utf8'));
    const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const shown = typeof o.shown === 'number' && Number.isFinite(o.shown) && o.shown >= 0 ? Math.floor(o.shown) : 0;
    return { shown, used: o.used === true };
  } catch {
    return { shown: 0, used: false };
  }
}

function writeInGameHint(dataDir: string, state: InGameHintState): void {
  try {
    writeFileAtomic(path.join(dataDir, IN_GAME_HINT_FILE), JSON.stringify(state, null, 2) + '\n');
  } catch {
    // Dossier des données en lecture seule : la ligne reviendra, sans gravité.
  }
}

/** La ligne est encore due : le menu n'a jamais été ouvert, et elle n'a pas été montrée assez de fois. */
export function inGameHintDue(state: InGameHintState): boolean {
  return !state.used && state.shown < IN_GAME_HINT_MAX_GAMES;
}

/** Le texte, avec les vrais boutons de la borne (Crédit et Start quand elle n'a pas de MagnaSave). */
export function inGameHintText(keys: CabinetButtons): string {
  const ids = inGameMenuButtons(keys);
  if (ids[0] === 'leftMagna') return t('Réglages en partie (DMD, affichage…) : appuie sur les deux MagnaSave ensemble.');
  // Sans MagnaSave, le premier bouton est un monnayeur : dans une phrase il se dit « Crédit », son nom
  // à la configuration (« 1 crédit », « 1/2 crédit ») se lirait comme une quantité.
  return t('Réglages en partie (DMD, affichage…) : appuie sur {a} et {b} ensemble.', { a: t('Crédit'), b: buttonInfo(ids[1]!).label });
}

export interface InGameHintOptions {
  dataDir: string;
  /** Rediffuse l'écran : la ligne doit apparaître, ou partir. */
  refresh(): void;
  now?(): number;
  /** Essais : horloge remplacée. */
  setTimer?(fn: () => void, ms: number): unknown;
  clearTimer?(timer: unknown): void;
}

export interface InGameHint {
  /** Une partie sur les écrans commence (ni VR, ni mode invité : le front-end le décide). */
  start(keys: CabinetButtons): void;
  /** La partie est finie. */
  stop(): void;
  /** Le joueur a ouvert le menu : la ligne ne reviendra plus. */
  used(): void;
  /**
   * La ligne à poser maintenant, ou undefined. À n'appeler que quand elle peut vraiment s'afficher :
   * la première fois d'une partie, elle compte comme montrée.
   */
  view(): NoticeView | undefined;
}

export function createInGameHint(opts: InGameHintOptions): InGameHint {
  const now = opts.now ?? Date.now;
  const setTimer = opts.setTimer ?? ((fn, ms) => {
    const timer = setTimeout(fn, ms);
    timer.unref?.();
    return timer;
  });
  const clearTimer = opts.clearTimer ?? ((timer) => clearTimeout(timer as NodeJS.Timeout));
  let current: { text: string; startedAt: number; counted: boolean; timers: unknown[] } | undefined;

  function stop(): void {
    for (const timer of current?.timers ?? []) clearTimer(timer);
    current = undefined;
  }

  return {
    start(keys) {
      stop();
      if (!inGameHintDue(readInGameHint(opts.dataDir))) return;
      const game = { text: inGameHintText(keys), startedAt: now(), counted: false, timers: [] as unknown[] };
      game.timers.push(setTimer(opts.refresh, IN_GAME_HINT_DELAY_MS), setTimer(opts.refresh, IN_GAME_HINT_DELAY_MS + IN_GAME_HINT_SHOW_MS));
      current = game;
    },
    stop,
    used() {
      const state = readInGameHint(opts.dataDir);
      if (!state.used) writeInGameHint(opts.dataDir, { ...state, used: true });
      const wasShown = current !== undefined;
      stop();
      if (wasShown) opts.refresh();
    },
    view() {
      if (!current) return undefined;
      const elapsed = now() - current.startedAt;
      if (elapsed < IN_GAME_HINT_DELAY_MS || elapsed >= IN_GAME_HINT_DELAY_MS + IN_GAME_HINT_SHOW_MS) return undefined;
      if (!current.counted) {
        current.counted = true;
        const state = readInGameHint(opts.dataDir);
        writeInGameHint(opts.dataDir, { ...state, shown: state.shown + 1 });
      }
      return { id: 'in-game-hint', icon: 'gear', tone: 'info', title: current.text };
    },
  };
}
