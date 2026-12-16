// Tables installées des statistiques (option « tables », packages/core/src/statistiques-tables.ts) : la liste complète des
// tables VPX de la borne, chacune sous son identité VPS si le catalogue la reconnaît, sinon sous l'empreinte SHA-256 de son
// fichier. Les empreintes se calculent en arrière-plan, une table à la fois, lues doucement, jamais pendant une partie
// (le calcul en cours s'arrête dès qu'une partie se charge), et se gardent par chemin, taille et date dans un cache de la
// borne (<données>\empreintes-tables.json, comme celui des parties en ligne, qui est au profil) : un fichier inchangé ne
// se relit jamais.
//
// Rien ne part tant que la première passe n'est pas finie (la liste ne change pas à chaque battement pendant qu'elle
// avance), ni tant que les tables n'ont jamais été comparées à VPS (une table reconnue partirait d'abord sous son empreinte).

import { createHash } from 'node:crypto';
import * as path from 'node:path';
import {
  filePrints,
  isVpxTable,
  readUsageInstalledStore,
  sha256Gently,
  tableUpdateKey,
  USAGE_INSTALLED_PRINTS_FILE,
  USAGE_VPS_ID,
  usageInstalledOf,
  type TableEntry,
  type TableUpdateStore,
  type UsageInstalledTable,
} from '@cyberpinball/core';

export interface InstalledTablesOptions {
  dataDir: string;
  /** Les tables de la borne (le scan du front-end). */
  tables: () => readonly Pick<TableEntry, 'file' | 'emulator'>[];
  /** Vrai pendant une partie (chargement compris) : aucune lecture de fichier. */
  busy: () => boolean;
  /** Pause entre deux blocs de 1 Mio lus (défaut 4 ms). */
  pauseMs?: number;
  /** Attente quand une partie occupe la borne, avant de reprendre (défaut 30 s). */
  waitMs?: number;
  /** Une passe au plus toutes les … tant que les tables ne changent pas (défaut 6 h) : un fichier modifié est revu. */
  everyMs?: number;
  now?: () => number;
}

export interface InstalledTables {
  /** La liste à joindre au direct ; undefined tant qu'elle n'est pas prête. Lance une passe si besoin, sans l'attendre. */
  list(): UsageInstalledTable[] | undefined;
  /** La passe en cours (essais). */
  idle(): Promise<void>;
}

export function createInstalledTables(o: InstalledTablesOptions): InstalledTables {
  const prints = filePrints(path.join(o.dataDir, USAGE_INSTALLED_PRINTS_FILE));
  const now = o.now ?? Date.now;
  const pauseMs = o.pauseMs ?? 4;
  const waitMs = o.waitMs ?? 30_000;
  const everyMs = o.everyMs ?? 6 * 3_600_000;
  /** Empreintes de la dernière passe finie, par chemin en minuscules. */
  let ready: Map<string, string> | undefined;
  let readyShape = '';
  let readyAt = 0;
  let running: Promise<void> | undefined;

  const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms).unref?.());

  /** Les tables à reconnaître par leur empreinte : les VPX que l'état des mises à jour ne relie à aucun jeu VPS. */
  function unlinked(store: TableUpdateStore, files: readonly string[]): string[] {
    return files.filter((file) => {
      const gameId = store.tables[tableUpdateKey(file)]?.gameId;
      return typeof gameId !== 'string' || !USAGE_VPS_ID.test(gameId);
    });
  }

  async function pass(files: readonly string[], shape: string): Promise<void> {
    const found = new Map<string, string>();
    for (const file of files) {
      for (;;) {
        while (o.busy()) await sleep(waitMs);
        const print = await prints.of(file, (f) => sha256Gently(f, { busy: o.busy, pauseMs }));
        if (print) found.set(file.toLowerCase(), print);
        // Abandonnée parce qu'une partie a commencé : reprise après elle. Illisible : la table ne part pas.
        if (print || !o.busy()) break;
      }
    }
    ready = found;
    readyShape = shape;
    readyAt = now();
  }

  return {
    list() {
      const files = o
        .tables()
        .filter((t) => isVpxTable(t) && t.file.toLowerCase().endsWith('.vpx'))
        .map((t) => t.file);
      const store = readUsageInstalledStore(o.dataDir);
      if (!store) return undefined; // jamais comparées à VPS
      const todo = unlinked(store, files);
      const shape = createHash('sha256').update(todo.map((f) => f.toLowerCase()).sort().join('\n')).digest('hex');
      if (!running && (shape !== readyShape || now() - readyAt > everyMs)) {
        running = pass(todo, shape)
          .catch(() => undefined)
          .finally(() => {
            running = undefined;
          });
      }
      if (!ready) return undefined;
      const known = ready;
      return usageInstalledOf(store, files.map((file) => ({ file, print: known.get(file.toLowerCase()) })));
    },
    idle() {
      return running ?? Promise.resolve();
    },
  };
}
