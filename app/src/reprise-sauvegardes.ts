// Reprise des sauvegardes restées dans l'installation d'origine des tables (packages/core/src/reprise-sauvegardes.ts) :
// une fois par borne, en tâche de fond après le démarrage. L'installation d'origine est seulement lue.

import * as path from 'node:path';
import { recoverOtherSaves, romAliasOf, tablePinmameDir, type SavesRecord, type SavesTable } from '@cyberpinball/core';
import { findOriginInstallation } from './origin-framing';

/** La passe, sur les tables de `root` ; undefined quand elle a déjà eu lieu sur cette borne. */
export function runSavesRecovery(tables: SavesTable[], root: string, dataDir: string, log: (line: string) => void = (line) => console.log(line)): SavesRecord | undefined {
  return recoverOtherSaves(tables, {
    dataDir,
    findOrigin: (file) => {
      const origin = findOriginInstallation(file, [root]);
      if (!origin) return undefined;
      const layout = origin.layout;
      return { from: layout.root, nvramDirs: layout.nvramDirs, vpRegFiles: layout.vpRegFiles ?? [], romAlias: (rom) => romAliasOf(layout, rom) };
    },
    pinmameDir: (folder) => tablePinmameDir(folder, path.join(root, 'pinmame')),
    log,
  });
}
