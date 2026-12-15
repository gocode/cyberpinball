// Ordre et affichage des médaillons de la roue (Menu système > Tables > Roue > « Médaillons de la
// roue », app/src/wheel-medallions-menu.ts), en logique pure. L'ordre est celui de la roue ; chaque
// médaillon garde son réglage « affiché » (mediaview.ts), que d'autres écrans changent aussi (les
// réglages du Juke-box). Ce qui retire un médaillon pour un moment (mode invité, jeu local) se
// décide dans frontend.ts et ne touche à rien d'enregistré.

import type { Medallion } from './jukebox-screens';

/** L'ordre d'une borne qui n'a rien rangé : celui dans lequel les médaillons sont arrivés dans la roue. */
export const DEFAULT_MEDALLION_ORDER: readonly Medallion[] = ['jukebox', 'catalogue', 'applications', 'games', 'community', 'arena', 'collections'];

/**
 * L'ordre par défaut des versions d'essai .120 à .125, où le Catalogue suivait l'Arène : enregistré tel
 * quel avant la version 2 de l'ordre, il n'est pas un choix du joueur (mediaview.ts le remplace une fois).
 */
export const ORDER_CATALOGUE_AFTER_ARENA: readonly Medallion[] = ['jukebox', 'applications', 'games', 'community', 'arena', 'catalogue', 'collections'];

/** 2 : le Catalogue se place par défaut juste après le Juke-box (un fichier sans cette marque garde l'ancien défaut à remplacer). */
export const MEDALLION_ORDER_VERSION = 2;

/** Le réglage « affiché » de chaque médaillon. */
export const MEDALLION_SETTING = {
  jukebox: 'jukebox',
  catalogue: 'catalogue',
  applications: 'applications',
  games: 'games',
  community: 'community',
  arena: 'arena',
  collections: 'collectionsMedallion',
} as const satisfies Record<Medallion, string>;

type MedallionFlags = Record<(typeof MEDALLION_SETTING)[Medallion], boolean>;

/** Ce que l'ordre lit et écrit dans les réglages de la roue. */
export type MedallionSettings = MedallionFlags & { medallionOrder: readonly Medallion[] };

/**
 * L'ordre lu d'un fichier : les médaillons connus, une fois chacun. Un absent (borne d'avant ce
 * réglage, médaillon ajouté par une version plus récente) prend sa place après celui qui le précède
 * dans l'ordre par défaut, en tête s'il n'en a aucun.
 */
export function normalizeMedallionOrder(raw: unknown): Medallion[] {
  const order: Medallion[] = [];
  for (const m of Array.isArray(raw) ? raw : []) {
    if (DEFAULT_MEDALLION_ORDER.includes(m as Medallion) && !order.includes(m as Medallion)) order.push(m as Medallion);
  }
  DEFAULT_MEDALLION_ORDER.forEach((m, i) => {
    if (order.includes(m)) return;
    const before = DEFAULT_MEDALLION_ORDER.slice(0, i)
      .reverse()
      .find((x) => order.includes(x));
    order.splice(before ? order.indexOf(before) + 1 : 0, 0, m);
  });
  return order;
}

/** Les médaillons affichés, dans l'ordre de la roue, puis les masqués. */
export function medallionShelves(s: MedallionSettings): { shown: Medallion[]; hidden: Medallion[] } {
  const order = normalizeMedallionOrder(s.medallionOrder);
  return { shown: order.filter((m) => s[MEDALLION_SETTING[m]]), hidden: order.filter((m) => !s[MEDALLION_SETTING[m]]) };
}

/**
 * Un médaillon monte (-1) ou descend (+1) d'une place dans la liste « Sur la roue », puis
 * « Masqués » : descendre sous le dernier affiché le masque, monter depuis les masqués le remet à la
 * fin de la roue. Rien à faire (déjà en tête, déjà masqué) : `undefined`.
 */
export function moveMedallion(s: MedallionSettings, medallion: Medallion, delta: -1 | 1): Partial<MedallionSettings> | undefined {
  const { shown, hidden } = medallionShelves(s);
  const flag = MEDALLION_SETTING[medallion];
  const others = hidden.filter((m) => m !== medallion);
  const at = shown.indexOf(medallion);
  if (at < 0) {
    if (delta > 0) return undefined;
    return { [flag]: true, medallionOrder: [...shown, medallion, ...others] };
  }
  const next = shown.filter((m) => m !== medallion);
  if (at + delta < 0) return undefined;
  if (at + delta > next.length) return { [flag]: false, medallionOrder: [...next, medallion, ...others] };
  next.splice(at + delta, 0, medallion);
  return { medallionOrder: [...next, ...hidden] };
}
