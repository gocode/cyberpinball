// Boutons lus quelle que soit la fenêtre au premier plan (volume, cabinet-volume.ts ; mode nuit,
// modenuit-bouton.ts) et pris un moment par autre chose : une partie de Diapason où ils jouent un
// couloir, ou l'écran qui attend un bouton. Pris, un appui ne compte pas, et le reste jusqu'à son
// relâchement : une note tenue quand le morceau finit ne règle pas le son.

export interface ReservedButtons {
  /** Le bouton est enfoncé et libre : son appui compte. */
  free(code: string, held: boolean): boolean;
}

export function createReservedButtons(reserved: (code: string) => boolean): ReservedButtons {
  const taken = new Set<string>();
  return {
    free(code, held) {
      if (!held) {
        taken.delete(code);
        return false;
      }
      if (reserved(code)) taken.add(code);
      return !taken.has(code);
    },
  };
}
