// Un fichier de réglage du joueur, hors des PuP-Packs, gardé par mode de jeu (VR, écrans) : le DMDDevice.ini du dossier
// VPinMAME que VPX utilise. Même mécanisme que les PuP-Packs (modeconfig.ts) : un instantané par mode, pris tel quel,
// remis au lancement quand le mode change. Son contenu n'est jamais lu ni interprété ; le fichier du joueur n'est
// réécrit que si le mode a changé.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { modeStoreDir, syncMode, type ConfigMode } from './modeconfig';

/** Le nom du fichier tel qu'il est écrit dans ce dossier (casse libre sous Windows), s'il y est. */
export function findNamedFile(dir: string, name: string): string | undefined {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).find((d) => d.isFile() && d.name.toLowerCase() === name.toLowerCase())?.name;
  } catch {
    return undefined;
  }
}

/**
 * Avant une partie du mode `mode` : le fichier `name` de `dir` est celui de ce mode. Rien n'est fait si le dossier n'a pas
 * le fichier et qu'aucun instantané n'existe. Renvoie ce qui a été fait (`switched` : le fichier du joueur a été réécrit).
 */
export function syncPlayerFile(dir: string, name: string, dataDir: string, mode: ConfigMode): 'first' | 'kept' | 'switched' | 'absent' {
  const present = findNamedFile(dir, name);
  const store = modeStoreDir(dataDir, path.join(dir, name));
  // Un dossier sans le fichier : un instantané du mode peut le remettre, sinon il n'y a rien à garder.
  if (!present && !fs.existsSync(path.join(store, mode))) return 'absent';
  return syncMode(dir, store, mode, [present ?? name]).action;
}
