// Place d'une table dans la roue. La liste des tables est reconstruite en cours de route (relecture des
// scores à la fin d'une partie, nouveau relevé du dossier) : un objet gardé en mémoire, comme celui de la
// carte de fin de partie, n'y est plus par identité. Une table se retrouve donc par son identifiant ;
// introuvable, la roue reste où elle est, jamais sur la première table (la relance par Start, juste après
// une partie, montrait le chargement et le backglass de la 24, 01/12/2026).

import type { TableEntry } from '@cyberpinball/core';

export function tableIndexOf(table: TableEntry | number, tables: readonly TableEntry[], current: number, log?: (line: string) => void): number {
  if (typeof table === 'number') return Math.max(0, Math.min(table, tables.length - 1));
  const found = tables.indexOf(table);
  if (found >= 0) return found;
  const byId = tables.findIndex((t) => t.id === table.id);
  if (byId >= 0) return byId;
  log?.(`Roue : la table ${table.id} n'est plus dans la liste, la roue reste sur la table ${current}.`); // i18n-ignore : journal
  return Math.max(0, Math.min(current, tables.length - 1));
}
