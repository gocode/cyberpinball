// Catalogue des créateurs : les compléments d'une table qui change de version (chantier 7). Quand une table est
// mise à jour (pastille « Mise à jour disponible ») ou remplacée par une version plus récente, la borne compare
// les compléments du Catalogue à la NOUVELLE version, sans rien installer :
//   - ceux que le joueur a déjà et qui ne vont plus avec elle sont signalés, avec leur remplaçant s'il existe ;
//   - ceux qui sont faits pour la nouvelle version passent en premier, puis l'ordre du plan d'ajout (creator-fit.ts :
//     même version, versions plus récentes, plus anciennes ; trois d'office, « Voir tout » pour le reste).
// Fonction pure : ce que le joueur a déjà installé est donné par l'appelant (reconnaissance des fichiers).

import type { CatalogIndex } from './creator-catalog';
import { firstSuggestions, suggestionsFor, type FitEntry, type FitSubject } from './creator-fit';

/** Un complément installé qui ne va plus avec la nouvelle version, et ce que le Catalogue propose à sa place. */
export interface StaleComplement {
  entry: FitEntry;
  /** Une création du même créateur, faite pour la nouvelle version, de la même catégorie ; undefined : rien à proposer. */
  replacement?: FitEntry;
}

export interface UpdateFitPlan {
  stale: StaleComplement[];
  /** Les compléments pas encore installés qui vont avec la nouvelle version, faits pour elle d'abord. */
  fresh: FitEntry[];
  /** Les trois d'office, et combien « Voir tout » montre en plus. */
  first: FitEntry[];
  more: number;
}

const norm = (text: string): string => text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** La création nomme précisément la version visée de la table (et pas seulement son jeu) : elle est faite pour elle. */
export const madeForVersion = (e: FitEntry): boolean => e.fit.rank === 0 && Boolean(e.fit.target?.vpsVersion || e.fit.target?.version);

/**
 * Le plan des compléments pour la table `subject` à sa nouvelle version. `installed` : les identifiants des créations
 * du Catalogue dont le joueur a déjà des fichiers pour cette table. Sans index (PC non invité) : plan vide.
 */
export function planUpdateFit(index: CatalogIndex | undefined, subject: FitSubject, installed: ReadonlySet<string>): UpdateFitPlan {
  const all = suggestionsFor(index, subject).filter((e) => e.fit.level !== 'autre-jeu');
  const available = all.filter((e) => !installed.has(e.work.id));
  const stale: StaleComplement[] = all
    .filter((e) => installed.has(e.work.id) && e.fit.level === 'autre-version')
    .map((entry) => {
      const sameKind = available.filter((x) => x.fit.rank === 0 && x.creator === entry.creator && x.kinds.some((k) => entry.kinds.includes(k)));
      const replacement = sameKind.find((x) => norm(x.work.titre) === norm(entry.work.titre)) ?? sameKind.sort((a, b) => Number(madeForVersion(b)) - Number(madeForVersion(a)))[0];
      return replacement ? { entry, replacement } : { entry };
    });
  // Faits pour la nouvelle version d'abord ; le tri est stable, l'ordre du plan d'ajout est gardé au sein de chaque groupe.
  const fresh = available
    .map((e, i) => ({ e, i }))
    .sort((a, b) => Number(madeForVersion(b.e)) - Number(madeForVersion(a.e)) || a.e.fit.rank - b.e.fit.rank || a.i - b.i)
    .map((x) => x.e);
  const { first, more } = firstSuggestions(fresh);
  return { stale, fresh, first, more };
}
