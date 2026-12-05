// Musique de fond des tables reprise des anciennes installations, avant et après chaque partie VPX
// (packages/core/src/musique-reprise.ts décide et copie ; ici, le branchement et la mémoire de la session).
// Une piste cherchée sans succès ne l'est plus de la session : la recherche (bornée, 2,5 s au plus) ne
// retarde pas chaque lancement d'une table dont la musique n'existe nulle part sur ce PC.

import * as path from 'node:path';
import { legacyBaseDirs, missingMusic, musicNotFound, recoverMusic } from '@cyberpinball/core';

const searched = new Set<string>();

export interface MusicGame {
  /** Le fichier .vpx que VPX charge : il cherche la musique dans son dossier « music ». */
  tableFile: string;
  /** Nom de la table, au journal. */
  label: string;
  /** Exécutable de VPX : son dossier « music » est le second endroit où VPX cherche. */
  vpxExe: string | undefined;
  /** Dossier des tables de la bibliothèque : une autre table peut avoir la même musique. */
  tablesDir?: string;
  log: (line: string) => void;
  /** Les pistes du script, retenues par la reprise d'avant la partie pour celle d'après. */
  tracks?: readonly string[];
  /** Racines de recherche (essais) ; par défaut les anciennes installations de ce PC. */
  bases?: () => string[];
}

const vpxDirOf = (game: MusicGame) => (game.vpxExe ? path.dirname(game.vpxExe) : undefined);

function recover(game: MusicGame, missing: readonly string[], when: 'avant' | 'après'): void { // i18n-ignore : journal
  const folder = path.dirname(game.tableFile);
  const todo = missing.filter((m) => !searched.has(`${folder}|${m}`.toLowerCase()));
  if (!todo.length) return;
  try {
    const bases = [...(game.bases ?? (() => legacyBaseDirs()))(), ...(game.tablesDir ? [game.tablesDir] : [])];
    const r = recoverMusic(todo, folder, bases, game.label, when, { dir: vpxDirOf(game), tracks: game.tracks ?? [] });
    for (const name of r.notFound) {
      for (const m of todo) if (m.toLowerCase().startsWith(name.toLowerCase())) searched.add(`${folder}|${m}`.toLowerCase());
    }
    if (r.line) game.log(r.line);
  } catch (error) {
    game.log(`Musique de la table (${game.label}) : reprise impossible (${(error as Error).message}).`); // i18n-ignore : journal
  }
}

/** Avant la partie : les pistes du script (`tracks`, ScriptFacts.music) que VPX ne trouverait pas. Ne lève jamais. */
export function musicBeforeGame(game: MusicGame, tracks: readonly string[] | undefined): void {
  if (!tracks?.length) return;
  game.tracks = tracks;
  let missing: string[];
  try {
    missing = missingMusic(tracks, path.dirname(game.tableFile), vpxDirOf(game));
  } catch {
    return;
  }
  if (missing.length) recover(game, missing, 'avant');
}

/** Après la partie : les pistes que VPX a dites introuvables (lignes de vpinball.log de la partie). Ne lève jamais. */
export function musicAfterGame(game: MusicGame, lines: readonly string[]): void {
  const missing = musicNotFound(lines);
  if (missing.length) recover(game, missing, 'après'); // i18n-ignore : journal
}

/** Pour les essais : oublie les recherches sans succès. */
export function forgetMusicSearches(): void {
  searched.clear();
}
