// Contrôle parental des médias servis aux fenêtres (media-protocol.ts). Le cache (images tirées des
// .vpx et des .directb2s, musiques des ROM, vignettes) mélange les tables dans un même dossier : un
// fichier n'y est lisible que rattaché à une table autorisée. Tout code qui montre un fichier du
// cache pour une table le déclare donc par remember(), sinon le verrou le refuse.

import * as path from 'node:path';
import type { TableEntry } from '@cyberpinball/core';

export interface ParentalMediaContext {
  enabled(): boolean;
  damaged(): boolean;
  tables(): readonly TableEntry[];
  /** La table peut-elle être montrée (`remote` : au téléphone, jamais une table protégée) ? */
  allowed(table: TableEntry, remote: boolean): boolean;
  /** Dossiers de cache communs à toutes les tables. */
  sharedDirs(): (string | undefined)[];
}

const fileKey = (file: string) => path.resolve(file).toLowerCase();

export function createParentalMedia(ctx: ParentalMediaContext) {
  const owners = new Map<string, Set<string>>();

  function remember(table: TableEntry, file: string): void {
    const key = fileKey(file);
    let ids = owners.get(key);
    if (!ids) owners.set(key, (ids = new Set()));
    ids.add(table.id);
  }

  function mayRead(file: string, remote = false): boolean {
    if (!ctx.enabled()) return true;
    if (ctx.damaged()) return false;
    const resolved = fileKey(file);
    const allowed = (table: TableEntry) => ctx.allowed(table, remote);
    const ids = owners.get(resolved);
    if (ids && !ctx.tables().some((table) => ids.has(table.id) && allowed(table))) return false;
    const dir = fileKey(path.dirname(file));
    if (ctx.sharedDirs().some((folder) => folder && dir === fileKey(folder))) return ids !== undefined;
    return !ctx.tables().some((table) => !allowed(table) && table.id.includes('/') && resolved.startsWith(fileKey(table.folder) + path.sep));
  }

  return { remember, mayRead };
}
