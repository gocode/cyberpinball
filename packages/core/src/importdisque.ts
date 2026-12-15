// Annonce du disque avant l'analyse d'une installation reprise (« Depuis une autre installation ») :
// ce que l'import fera de la place, estimé en secondes d'après les seules parties que l'index de
// l'installation connaît (dossier de la table, ROM, PuP-Pack, médias : tableCompanions sans script).
// Même disque que Cyber Pinball : liens physiques, presque rien en plus. Autre disque : tout est
// dupliqué, la place libre avant et après est dite. Le plan d'ajout garde le calcul exact
// (importspace.ts) ; ceci n'est qu'une estimation, dite « environ ».

import * as path from 'node:path';
import { canLink, sameVolume, sizeOf, volumeSupportsLinks } from './fileops';
import { diskSpace } from './health';
import { IMPORT_SPACE_MARGIN } from './importspace';
import { indexInstallationMedias, tableCompanions, withDirCache, type InstallationLayout, type InstallationTable } from './installation';
import type { IncomingMedia } from './mediaimport';

export interface ImportDiskEstimate {
  /** Les tables cochées et leurs parties peuvent être liées (même disque ET disque qui sait faire des liens physiques). */
  sameDisk: boolean;
  /** Même disque mais sans liens physiques (exFAT, FAT32, dossier réseau) : tout est copié, la place est comptée en entier. */
  noLinks?: boolean;
  /** Le disque de Cyber Pinball ne sait pas faire de liens (même si l'installation reprise est ailleurs). */
  destNoLinks?: boolean;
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
  /** Vrai si le temps imparti a été atteint : les tables restantes sont extrapolées sur la moyenne de tables réparties sur toute la liste ; rappelé avec les mêmes caches, le calcul continue où il s'est arrêté jusqu'au chiffre complet. */
  partial?: boolean;
}

/** Temps maximal d'une estimation (ms) : « en quelques secondes », même pour 1 500 tables (mesuré le 14/12/2026 : 9 à 12 s sans limite, 27 à 33 s à disque froid). */
export const IMPORT_ESTIMATE_BUDGET_MS = 3000;

export interface ImportDiskOptions {
  /** Index des médias de l'installation (déjà lu pour la liste). */
  medias?: Map<string, IncomingMedia[]>;
  /** Taille d'une partie (dossier ou fichier), gardée d'un calcul à l'autre : cocher une table de plus ne relit rien. */
  sizes?: Map<string, number>;
  /** Parties de chaque table déjà cherchées (gardées d'un calcul à l'autre : un clic de plus ne relit aucun dossier). */
  partsCache?: Map<string, string[]>;
  /** Temps imparti (ms) ; par défaut IMPORT_ESTIMATE_BUDGET_MS. */
  budgetMs?: number;
  /** Parties d'une table (essais) ; par défaut tableCompanions sans script. */
  parts?: (vpx: string) => string[];
  /** Place libre du disque d'un dossier (essais). */
  free?: (dir: string) => number | undefined;
  /** Même disque (essais) ; par défaut sameVolume. */
  same?: (a: string, b: string) => boolean;
}

/** Rangs 0..n-1 dans un ordre réparti (renversement des bits) : tout début de la suite couvre toute la liste, pas ses premières tables. */
export function spreadOrder(n: number): number[] {
  let bits = 0;
  while (1 << bits < n) bits++;
  const order: number[] = [];
  for (let i = 0; i < 1 << bits; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b);
    if (r < n) order.push(r);
  }
  return order;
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
    const find = opts.parts ?? ((vpx: string) => tableCompanions(vpx, layout, undefined, (opts.medias ??= indexInstallationMedias(layout))).found.map((c) => c.path));
    const cache = opts.partsCache;
    const parts = (vpx: string) => {
      const key = vpx.toLowerCase();
      let p = cache?.get(key);
      if (!p) {
        p = find(vpx);
        cache?.set(key, p);
      }
      return p;
    };
    const deadline = Date.now() + (opts.budgetMs ?? IMPORT_ESTIMATE_BUDGET_MS);
    const seen = new Set<string>();
    let total = 0;
    let done = 0;
    let fresh = 0;
    for (const rank of spreadOrder(chosen.length)) {
      const table = chosen[rank]!;
      // Seules les tables encore jamais cherchées coûtent du temps : le calcul suivant reprend où celui-ci s'est arrêté.
      const known = cache?.has(table.vpx.toLowerCase()) ?? false;
      if (!known) {
        if (fresh >= 20 && Date.now() > deadline) return { total: Math.round((total / done) * chosen.length), partial: true };
        fresh++;
      }
      for (const p of new Set([table.vpx, ...parts(table.vpx)])) {
        const key = path.resolve(p).toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        total += size(p);
      }
      done++;
    }
    return { total, partial: false };
  };
  const { total, partial } = opts.parts ? read() : withDirCache(read);
  // opts.same (essais) remplace tout le critère ; sinon : « peut-on lier de A vers B » (canLink), qui regarde aussi le système de fichiers.
  const sameDisk = (opts.same ?? canLink)(layout.tables, dest);
  const noLinks = !opts.same && !sameDisk && sameVolume(layout.tables, dest);
  const destNoLinks = !opts.same && !sameDisk && !volumeSupportsLinks(dest);
  const need = sameDisk ? 0 : total;
  const free = (opts.free ?? ((dir: string) => diskSpace(dir)?.free))(dest);
  return {
    sameDisk,
    ...(noLinks ? { noLinks } : {}),
    ...(destNoLinks ? { destNoLinks } : {}),
    from: rootOf(layout.tables),
    to: rootOf(dest),
    tables: chosen.length,
    total,
    need,
    ...(free !== undefined ? { free, after: Math.max(0, free - need) } : {}),
    short: free !== undefined && need > 0 && need + IMPORT_SPACE_MARGIN > free,
    ...(partial ? { partial } : {}),
  };
}
