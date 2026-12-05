// La roue sans aucune table (décidé le 04/12/2026) : le front-end y arrive comme avec des tables, ses
// médaillons restent atteignables, et l'entrée « Ajouter une table » tient la place des tables. L'écran
// « Aucune table », qui remplaçait la roue (20/10/2026, quand elle ne portait que des tables), n'existe plus.
// VPX absent ou runtime Visual C++ manquant gardent leur message, qui passe avant.

import { t } from '@cyberpinball/core';

/** Identité de l'entrée d'ajout dans la roue (les médaillons ont la leur). */
export const ADD_TABLE_WHEEL_KEY = 'cyberpinball:ajouter-une-table';

/**
 * Le front-end revient à la roue, avec ou sans table : le seul endroit qui en décide. Aucun appelant
 * ne choisit un autre écran d'après le nombre de tables.
 */
export function backToWheel<S extends { phase: string; message?: unknown }>(state: S): Omit<S, 'phase' | 'message'> & { phase: 'menu'; message: undefined } {
  return { ...state, phase: 'menu', message: undefined };
}

/**
 * Places que la roue donne aux tables, après les médaillons : celles de la collection montrée ; sur une
 * borne sans aucune table, une seule, l'entrée d'ajout.
 */
export function wheelSlots(installed: number, shown: number): number {
  return installed ? shown : 1;
}

/** L'entrée d'ajout parmi les places de la roue. */
export function addTableNeighbor(offset: number) {
  return { offset, key: ADD_TABLE_WHEEL_KEY, title: t('Ajouter une table'), addTable: true as const };
}

/** Ce que la roue dit sous l'entrée d'ajout choisie, à la place du titre et du fabricant d'une table. */
export function addTableCard() {
  return { title: t('Ajouter une table'), subtitle: t('Aucune table pour le moment'), addTable: true as const, favorite: false, plays: 0 };
}

/** Pied de la roue sur l'entrée d'ajout ; Start et Exit absents quand le mode invité les ferme. */
export function addTableFooter(keys: { confirm?: string; exit?: string }): [string, string?][] {
  return [
    [t('Flippers : choisir')],
    ...(keys.confirm ? [[t('Valider : ajouter'), keys.confirm] as [string, string]] : []),
    ...(keys.exit ? [[t('Retour : Menu système'), keys.exit] as [string, string]] : []),
  ];
}
