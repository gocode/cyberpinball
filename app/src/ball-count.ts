// Nombre de billes par partie d'une table installée (packages/core/src/ballcount.ts) : sa ROM
// (le .nv à côté de la table, sinon dans le dossier PinMAME commun, lu d'après la carte de Pinball
// Memory Maps, en cache dans <données>\cache\cartes-memoire), sinon son script et ses réglages
// enregistrés (VPReg.stg, ou VPReg.ini sous VPX 10.9 : readTableValues). Calculé à la demande, pour la partie en direct et les classements ; jamais
// deviné.
//
// Sans electron à l'exécution : les tests du cœur le chargent avec un faux téléchargement.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { ballGap, loadedRoms, loadRomMemory, rankingBalls, readTableValues, readVpxScript, tableBallCount, type BallCount, type BallCountInput, type BallGap, type MemoryMapOptions, type TableEntry } from '@cyberpinball/core';

export interface BallCountsOptions {
  dataDir: string;
  romsOf?(table: TableEntry): readonly string[];
  /** Dossiers PinMAME communs (avec nvram\), après celui de la table. */
  pinmameDirs?(): readonly string[];
  fetch?: MemoryMapOptions['fetch'];
}

export function createBallCounts(opts: BallCountsOptions): {
  /** Ce que la table joue : la partie entre amis compare ce nombre. */
  of(table: TableEntry): Promise<BallCount | undefined>;
  /** Ce qui range un score en ligne (rankingBalls). */
  ranked(table: TableEntry): Promise<BallCount | undefined>;
  /** Pourquoi le nombre de billes en ligne manque (journal) ; undefined : il est connu. */
  gap(table: TableEntry): Promise<BallGap | undefined>;
} {
  const cacheDir = path.join(opts.dataDir, 'cache', 'cartes-memoire');
  const input = (table: TableEntry): BallCountInput => {
    // Le jeu que PinMAME charge (alias.txt de la table) : sa mémoire et sa carte, pas celles du nom demandé.
    const roms = loadedRoms(table.folder, opts.romsOf?.(table) ?? []);
    const dirs = [path.join(table.folder, 'pinmame'), ...(opts.pinmameDirs?.() ?? [])];
    return {
      roms,
      ...(roms.length ? {} : { script: readVpxScript(table.file), saved: readTableValues(table) }),
      nv: (rom) => {
        for (const dir of dirs) {
          try {
            // lecture entière : mémoire d'une ROM (.nv), quelques ko
            return fs.readFileSync(path.join(dir, 'nvram', `${rom.toLowerCase()}.nv`));
          } catch {
            // Pas ici : le dossier suivant.
          }
        }
        return undefined;
      },
      memory: (rom) => loadRomMemory(cacheDir, rom, opts.fetch ? { fetch: opts.fetch } : {}),
    };
  };
  const counts = {
    async of(table: TableEntry) {
      try {
        return await tableBallCount(input(table));
      } catch {
        return undefined;
      }
    },
  };
  return { of: counts.of, ranked: async (table) => rankingBalls(await counts.of(table)),
    gap: async (table) => {
      try {
        return await ballGap(input(table));
      } catch {
        return 'unreadable';
      }
    },
  };
}
