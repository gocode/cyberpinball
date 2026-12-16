// Branchement de la matrice de LED derrière le plateau au front-end (rendu pur : packages/core/src/led-backboard.ts).
// Donne à led-animations.ts, pour une table, ce que la matrice peut en montrer : son titre, et l'image de
// sa roue (le logo que la roue affiche) lue par le convertisseur hors écran (media-convert.ts), réduite à
// 192 pixels de large : une matrice n'en a jamais plus de 96.

import type { BackboardContent } from '@cyberpinball/core';
import type { Converter } from './media-convert';

/** Largeur de lecture de l'image : de quoi réduire proprement vers 96 LED, sans garder une grande image en mémoire. */
export const BACKBOARD_READ_WIDTH = 192;

export interface BackboardSourceOptions {
  /** Titre et fichier de l'image de roue de la table de cette clé (son chemin sur le disque) ; undefined : table inconnue. */
  table: (key: string) => { title: string; wheelFile?: string } | undefined;
  converter: () => Pick<Converter, 'mediaFrames'>;
}

export type BackboardSource = (key: string) => Promise<Omit<BackboardContent, 'key'> | undefined>;

export function createBackboardSource(options: BackboardSourceOptions): BackboardSource {
  return async (key) => {
    const table = options.table(key);
    if (!table) return undefined;
    let image: BackboardContent['image'];
    if (table.wheelFile) {
      try {
        const got = await options.converter().mediaFrames(table.wheelFile, [0], BACKBOARD_READ_WIDTH);
        const first = got.images[0];
        if (first) image = { width: first.width, height: first.height, data: first.data };
      } catch {
        // Image absente ou illisible : le titre défile à sa place.
      }
    }
    return { title: table.title, ...(image ? { image } : {}) };
  };
}
