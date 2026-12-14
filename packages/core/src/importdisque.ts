// Annonce du disque avant l'analyse d'une installation reprise (« Depuis une autre installation ») :
// ce que l'import fera de la place, estimé en secondes d'après les seules parties que l'index de
// l'installation connaît (dossier de la table, ROM, PuP-Pack, médias : tableCompanions sans script).
// Même disque que Cyber Pinball : liens physiques, presque rien en plus. Autre disque : tout est
// dupliqué, la place libre avant et après est dite. Le plan d'ajout garde le calcul exact
// (importspace.ts) ; ceci n'est qu'une estimation, dite « environ ».

import * as path from 'node:path';
import { sameVolume, sizeOf } from './fileops';
import { diskSpace } from './health';
import { IMPORT_SPACE_MARGIN } from './importspace';
import { indexInstallationMedias, tableCompanions, withDirCache, type InstallationLayout, type InstallationTable } from './installation';
import type { IncomingMedia } from './mediaimport';

export interface ImportDiskEstimate {
  /** Les tables cochées et leurs parties sont sur le disque de Cyber Pinball : liens physiques. */
  sameDisk: boolean;
  /** Racines des disques (« D:\ »). */
  from: string;
  to: string;
  tables: number;
  /** Octets de toutes les parties connues (dossiers, ROM, PuP-Packs, médias), chacune comptée une fois. */
  total: number;
  /** Octets que l'import écrira sur le disque de Cyber Pinball : 0 sur le même disque (liens), `total` sinon. */
  need: number;
  /** Place libre du disque de Cyber Pinball ; absente s'il ne répond pas. */
  free?: number;
  /** `free - need` (jamais négative) ; absente si `free` l'est. */
  after?: number;
  /** Vrai si `need` et la marge dépassent la place libre. */
  short: boolean;
}

export interface ImportDiskOptions {
  /** Index des médias de l'installation (déjà lu pour la liste). */
  medias?: Map<string, IncomingMedia[]>;
  /** Taille d'une partie (dossier ou fichier), gardée d'un calcul à l'autre : cocher une table de plus ne relit rien. */
  sizes?: Map<string, number>;
  /** Parties d'une table (essais) ; par défaut tableCompanions sans script. */
  parts?: (vpx: string) => string[];
  /** Place libre du disque d'un dossier (essais). */
  free?: (dir: string) => number | undefined;
  /** Même disque (essais) ; par défaut sameVolume. */
  same?: (a: string, b: string) => boolean;
}

const rootOf = (p: string) => path.parse(path.resolve(p)).root.toUpperCase();

/**
 * Estimation de la place d'une reprise de ces tables vers `dest` (dossier de Cyber Pinball). Chaque
 * partie n'est mesurée qu'une fois (une ROM ou un PuP-Pack partagé n'est pas compté deux fois) et
 * jamais parcourue au-delà de la taille de son dossier.
 */
export function importDiskEstimate(layout: InstallationLayout, chosen: InstallationTable[], dest: string, opts: ImportDiskOptions = {}): ImportDiskEstimate {
  const sizes = opts.sizes ?? new Map<string, number>();
  const size = (p: string) => {
    const key = p.toLowerCase();
    let n = sizes.get(key);
    if (n === undefined) sizes.set(key, (n = sizeOf(p)));
    return n;
  };
  const read = () => {
    const parts = opts.parts ?? ((vpx: string) => tableCompanions(vpx, layout, undefined, (opts.medias ??= indexInstallationMedias(layout))).found.map((c) => c.path));
    const seen = new Set<string>();
    let total = 0;
    for (const table of chosen) {
      for (const p of new Set([table.vpx, ...parts(table.vpx)])) {
        const key = path.resolve(p).toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        total += size(p);
      }
    }
    return total;
  };
  const total = opts.parts ? read() : withDirCache(read);
  const sameDisk = (opts.same ?? sameVolume)(layout.tables, dest);
  const need = sameDisk ? 0 : total;
  const free = (opts.free ?? ((dir: string) => diskSpace(dir)?.free))(dest);
  return {
    sameDisk,
    from: rootOf(layout.tables),
    to: rootOf(dest),
    tables: chosen.length,
    total,
    need,
    ...(free !== undefined ? { free, after: Math.max(0, free - need) } : {}),
    short: free !== undefined && need > 0 && need + IMPORT_SPACE_MARGIN > free,
  };
}
