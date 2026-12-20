// Scores des parties de Future Pinball (19/12/2026) : ce que le jeu a écrit dans la mémoire de la table
// (packages/core/src/futurepinball-scores.ts) entre le Start et sa fermeture, rendu au tableau des scores de la table
// (table-scores.ts), d'où partent classements, défis, niveau et badges comme pour VPX.
//
// FP n'a rien à relever en direct : il écrit sa mémoire en se fermant. On en garde les octets au Start, on les relit
// quand le jeu s'est fermé. Chaque table qui ne donne pas de score le dit au journal, avec la raison.
//
// Rien ici n'écrit dans la fpRAM : elle n'est que lue.

import * as fs from 'node:fs';
import { fpRamFile, fpRamPlayed, fpScoreGapText, type FpScoreGap, type PlayedScore, type TableEntry } from '@cyberpinball/core';
import type { TableScores } from './table-scores';

/** La mémoire d'une table avant la partie. */
export interface FpScoresSnapshot {
  /** Le fichier de mémoire de la table (fpRAM). */
  file: string;
  /** Ses octets au Start ; absents si le fichier n'existait pas encore. */
  bytes?: Buffer;
}

export interface FuturePinballScoresOptions {
  tableScores: Pick<TableScores, 'keep' | 'noteUnread' | 'clearUnread'>;
  log?(line: string): void;
  now?(): Date;
  /** Les octets d'un fichier, undefined s'il manque ou ne se lit pas (remplacé dans les essais). */
  read?(file: string): Buffer | undefined;
  /** Attente entre deux lectures de la mémoire d'après quand elle n'a pas changé (le jeu l'écrit en se fermant). */
  settleMs?: number;
  sleep?(ms: number): Promise<void>;
}

export interface FuturePinballScores {
  /** Au Start : la mémoire de la table, pour reconnaître au retour la partie qui vient d'être jouée. */
  snapshot(table: Pick<TableEntry, 'file'>, gameDir: string): FpScoresSnapshot;
  /** Quand FP s'est fermé : les scores de la partie, gardés ; ce qui a été gardé. */
  finish(table: TableEntry, before: FpScoresSnapshot): Promise<PlayedScore[]>;
}

/** Une mémoire de table fait quelques ko : au-delà, ce n'est pas elle. */
const MAX_BYTES = 1 << 20;

/** Relectures de la mémoire d'après quand elle n'a pas changé : le jeu a pu l'écrire un instant après sa fermeture. */
const RETRIES = 2;

function readFile(file: string): Buffer | undefined {
  try {
    if (fs.statSync(file).size > MAX_BYTES) return undefined;
    // lecture entière : mémoire d'une table de Future Pinball (fpRAM), quelques ko
    return fs.readFileSync(file);
  } catch {
    return undefined;
  }
}

/** Les raisons qui disent que la table ne donnera sans doute pas de score : la fiche le montre. */
const UNREADABLE: readonly FpScoreGap[] = ['no-file', 'unreadable', 'unknown-schema'];

export function createFuturePinballScores(opts: FuturePinballScoresOptions): FuturePinballScores {
  const read = opts.read ?? readFile;
  const log = (line: string) => opts.log?.(line);
  const now = () => opts.now?.() ?? new Date();
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const settleMs = opts.settleMs ?? 1000;

  return {
    snapshot(table, gameDir) {
      const file = fpRamFile(gameDir, table.file);
      const bytes = read(file);
      return { file, ...(bytes ? { bytes } : {}) };
    },

    async finish(table, before) {
      const at = now().toISOString();
      let after = read(before.file);
      let played = fpRamPlayed(before.bytes, after, at);
      // Mémoire pas encore changée : le jeu peut l'écrire un instant après sa fermeture (vu à 3 s sur la borne).
      for (let i = 0; i < RETRIES && played.gap && (played.gap === 'unchanged' || played.gap === 'no-file'); i++) {
        await sleep(settleMs);
        after = read(before.file);
        played = fpRamPlayed(before.bytes, after, at);
      }
      if (played.gap) {
        log(`Tableau des scores (${table.id}) : Future Pinball, ${fpScoreGapText(played.gap, before.file)}.`); // i18n-ignore : journal
        if (UNREADABLE.includes(played.gap)) opts.tableScores.noteUnread(table);
        return [];
      }
      opts.tableScores.clearUnread(table);
      return opts.tableScores.keep(table, played.scores);
    },
  };
}
