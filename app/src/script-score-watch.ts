// Relevé du score en direct d'une table sans ROM (packages/core/src/scriptscore.ts) : VPX corrigé
// (série 27, correctif 27-variables-du-script.patch) lit, sur le fil du script, les variables globales
// demandées dans un fichier et écrit leurs valeurs dans un autre, au plus quatre fois par seconde.
// Ce module pose les deux fichiers, puis relit le second deux fois par seconde : le suivi
// (gametracker.ts) en tire les parties de la session, comme pour une table à ROM (solo-score-watch.ts).
// La table n'est ni copiée ni modifiée.
//
// Aucun relevé n'est un échec : le tableau d'honneur de la table (VPReg.stg), lu à la fermeture, reste.

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { GameTracker, parseScriptVars, ScriptScoreDecoder, scriptScoreNames, scriptVarsRequest, type ScriptScoreRecipe, type ScriptVarsOutput, type TrackedGame } from '@cyberpinball/core';
import type { SoloScoreWatch } from './solo-score-watch';

/** Variables d'environnement lues par VPX corrigé 27 (ScriptVarsWatch.h). */
export const SCRIPT_VARS_ENV = 'CYBERPINBALL_SCRIPT_VARS';
export const SCRIPT_VARS_OUT_ENV = 'CYBERPINBALL_SCRIPT_VARS_OUT';
const POLL_MS = 500;

export interface ScriptVarsFiles {
  /** Les noms demandés, un par ligne. */
  request: string;
  /** Les valeurs, réécrites par VPX (fichier entier remplacé d'un coup). */
  output: string;
  env: Record<string, string>;
  /** Les fichiers de la partie retirés, une fois VPX parti. */
  remove(): void;
}

/** Les fichiers d'une partie ; undefined si le dossier temporaire refuse l'écriture. */
export function openScriptVars(recipe: ScriptScoreRecipe, dir: string = os.tmpdir()): ScriptVarsFiles | undefined {
  const base = path.join(dir, `cyberpinball-script-${process.pid}-${Date.now()}`);
  const request = `${base}.txt`;
  const output = `${base}.json`;
  try {
    fs.writeFileSync(request, scriptVarsRequest(recipe));
  } catch {
    return undefined;
  }
  return {
    request,
    output,
    env: { [SCRIPT_VARS_ENV]: request, [SCRIPT_VARS_OUT_ENV]: output },
    remove() {
      for (const file of [request, output, `${output}.tmp`]) fs.rmSync(file, { force: true });
    },
  };
}

export interface ScriptScoreWatchOptions {
  files: Pick<ScriptVarsFiles, 'output'>;
  recipe: ScriptScoreRecipe;
  log?(line: string): void;
  /** Une partie vient de finir ou d'être quittée. */
  onGame?(game: TrackedGame, finished: boolean): void;
  /** La table passe en partie. */
  onPlay?(): void;
  now?(): number;
  /** Lecture du fichier des valeurs (essais) ; undefined tant qu'il n'existe pas. */
  read?(file: string): string | undefined;
}

function readIfExists(file: string): string | undefined {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return undefined;
  }
}

export function watchScriptScores(opts: ScriptScoreWatchOptions): SoloScoreWatch {
  const now = opts.now ?? Date.now;
  const read = opts.read ?? readIfExists;
  const tracker = new GameTracker();
  const decoder = new ScriptScoreDecoder(opts.recipe);
  let text: string | undefined;
  let output: ScriptVarsOutput | undefined;
  let readable = false;
  let unreadableSaid = false;
  let stopped = false;
  let lastIn: boolean | undefined;
  let playing = false;

  function poll(): void {
    const raw = read(opts.files.output);
    if (raw !== undefined && raw !== text) {
      text = raw;
      output = parseScriptVars(raw) ?? output;
    }
    if (!output) return;
    // Les mêmes valeurs relues à chaque tour : VPX ne réécrit le fichier que quand elles changent, et le suivi a
    // besoin du temps qui passe pour clore une partie finie.
    const at = now();
    const sample = decoder.decode(output, at);
    if (!sample) {
      if (!unreadableSaid) opts.log?.(`Relevé en direct (script) : variable du score illisible (${scriptScoreNames(opts.recipe).join(', ')}), score lu à la fermeture seulement.`); // i18n-ignore : journal
      unreadableSaid = true;
      return;
    }
    readable = true;
    const ended = tracker.feed(sample);
    if (ended) opts.onGame?.(ended, ended.finished);
    if (sample.inGame && !playing) opts.onPlay?.();
    playing = sample.inGame;
    if (sample.inGame !== lastIn) opts.log?.(`Relevé en direct (script) : ${sample.inGame ? 'en partie' : 'attente'} bille ${sample.ball} scores ${sample.scores.join('/')}.`); // i18n-ignore : journal
    lastIn = sample.inGame;
  }

  const safePoll = () => {
    if (stopped) return;
    try {
      poll();
    } catch {
      // Fichier en cours de remplacement : au prochain tour.
    }
  };
  const timer = setInterval(safePoll, POLL_MS);
  safePoll();
  return {
    games: () => tracker.games(),
    readable: () => readable,
    stop() {
      if (!stopped) {
        // VPX écrit un dernier relevé en se fermant : il est lu avant l'arrêt.
        safePoll();
        stopped = true;
        clearInterval(timer);
        const last = tracker.stop(now());
        if (last) opts.onGame?.(last, false);
      }
      return tracker.games();
    },
  };
}
