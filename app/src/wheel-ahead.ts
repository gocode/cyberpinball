// Les tables qui vont entrer dans la roue. Elle montre neuf places (jukebox-screens.ts, medallionWheel) ;
// bouton tenu, jusqu'à 25 tables passent par seconde (wheel-repeat.ts). Sans avance, le logo de chacune
// n'était demandé qu'au moment où elle paraissait : un fichier un peu long à lire, et la roue défilait à
// vide (12/12/2026). Les logos des tables suivantes partent donc d'avance, surtout du côté où la roue va.

import { medallionWheelMove, type MedallionWheelInput } from '@cyberpinball/core';

/** Places dessinées de part et d'autre du choix. */
const DRAWN = 4;
/** Tables chargées au-delà des places dessinées, dans le sens du défilement : plus d'une seconde d'avance à pleine vitesse. */
export const WHEEL_AHEAD = 28;
/** Dans l'autre sens : de quoi faire demi-tour. */
export const WHEEL_BEHIND = 5;

/** Les tables (leur rang dans la collection) à charger d'avance, la plus proche d'abord ; aucune déjà dessinée. */
export function tablesAhead(wheel: MedallionWheelInput, direction: 1 | -1): number[] {
  const at = (offset: number) => {
    const entry = medallionWheelMove(wheel, offset);
    return entry && 'table' in entry ? entry.table : undefined;
  };
  const drawn = new Set<number | undefined>([undefined]);
  for (let offset = -DRAWN; offset <= DRAWN; offset++) drawn.add(at(offset));
  const found: number[] = [];
  const add = (from: number, count: number) => {
    for (let k = 1; k <= count; k++) {
      const table = at(from * (DRAWN + k));
      if (drawn.has(table)) continue;
      drawn.add(table);
      found.push(table!);
    }
  };
  add(direction, WHEEL_AHEAD);
  add(-direction, WHEEL_BEHIND);
  return found;
}
