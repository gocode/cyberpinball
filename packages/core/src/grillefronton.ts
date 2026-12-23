// Grille du fronton : sur une borne à deux écrans, le fronton porte le backglass en haut et le DMD
// (bande 4:1) en bas ; le noir de part et d'autre du DMD devient le panneau des haut-parleurs d'un
// vrai flipper. Le joueur choisit la forme des haut-parleurs, la matière de leur grille, le fond du
// panneau et les LED posées derrière la grille. Idée d'un joueur (proposition YZzVx88SFS, 20/12/2026) ;
// le dessin est dans app/renderer/grille-fronton.js.
//
// Règle : la grille ne se pose que dans le noir hors des zones (jamais sur le média d'un rôle), et
// seulement quand il y a la place pour deux haut-parleurs de part et d'autre du DMD.

import { t } from './i18n';
import type { ScreenZone } from './model';
import type { ScreenSurface } from './zones';

export type FrontGrilleShape = 'round' | 'oval' | 'rect' | 'slots' | 'flat';
export type FrontGrilleMaterial = 'metal' | 'cloth' | 'honeycomb';
/** Matière du panneau (tour 4 : séparée de sa couleur). */
export type FrontGrilleBackMaterial = 'brushed' | 'brushed-h' | 'carbon' | 'lacquer' | 'plain';
/** Couleur du panneau : la matière seule, les couleurs de la table, ou une teinte fixe (toujours sombre au rendu). */
/** Teintes du nuancier : chacune en trois profondeurs, de la plus sombre (1) à la plus soutenue (3). */
export const FRONT_GRILLE_HUES = ['graphite', 'slate', 'night', 'teal', 'pine', 'olive', 'copper', 'brick', 'plum'] as const;
export type FrontGrilleHue = (typeof FRONT_GRILLE_HUES)[number];
export type FrontGrilleTint = `${FrontGrilleHue}-${1 | 2 | 3}`;
/** natural : la matière seule ; black : noir pur ; table : les couleurs de la table ; sinon une case du nuancier. */
export type FrontGrilleBackColor = 'natural' | 'black' | 'table' | FrontGrilleTint;
/**
 * Placement du backglass sur le fronton, au-dessus de la bande des haut-parleurs :
 * ratio : proportions d'origine, agrandi jusqu'à toucher un bord, le panneau autour ;
 * stretch : étiré sur toute la zone ; behind : plein écran, étiré, son bas caché par le panneau des
 * haut-parleurs ; under : plein écran, étiré, sans panneau (les haut-parleurs et le DMD posés dessus).
 */
export type FrontGrilleBackglass = 'ratio' | 'stretch' | 'behind' | 'under';
export type FrontGrilleLeds = 'none' | 'ring' | 'matrix';
/** Ce que montre la zone du DMD avec la grille : le DMD seul (le plus lisible en bande), ou le Full DMD de la table. */
export type FrontGrilleDmdMedia = 'dmd' | 'fulldmd';
/** Marge entre le DMD et la grille : le DMD réduit au centre de sa zone, au menu comme en partie. */
export type FrontGrilleDmdMargin = 'none' | 'small' | 'medium' | 'large';
/** Densité des LED derrière la grille (anneau et matrice). */
export type FrontGrilleLedDensity = 'sparse' | 'dense' | 'max';

export const FRONT_GRILLE_SHAPES: readonly FrontGrilleShape[] = ['round', 'oval', 'rect', 'slots', 'flat'];
export const FRONT_GRILLE_MATERIALS: readonly FrontGrilleMaterial[] = ['metal', 'cloth', 'honeycomb'];
export const FRONT_GRILLE_BACK_MATERIALS: readonly FrontGrilleBackMaterial[] = ['brushed', 'brushed-h', 'carbon', 'lacquer', 'plain'];
const TINT_IDS = FRONT_GRILLE_HUES.flatMap((hue) => ([1, 2, 3] as const).map((depth): FrontGrilleTint => `${hue}-${depth}`));
/** L'ordre du nuancier : trois cases par ligne (naturelle, noir, table ; puis chaque teinte en trois profondeurs). */
export const FRONT_GRILLE_BACK_COLORS: readonly FrontGrilleBackColor[] = ['natural', 'black', 'table', ...TINT_IDS];
export const FRONT_GRILLE_BACKGLASS: readonly FrontGrilleBackglass[] = ['ratio', 'stretch', 'behind', 'under'];
export const FRONT_GRILLE_LEDS: readonly FrontGrilleLeds[] = ['none', 'ring', 'matrix'];
export const FRONT_GRILLE_DMD_MEDIA: readonly FrontGrilleDmdMedia[] = ['dmd', 'fulldmd'];
export const FRONT_GRILLE_DMD_MARGINS: readonly FrontGrilleDmdMargin[] = ['none', 'small', 'medium', 'large'];
export const FRONT_GRILLE_LED_DENSITIES: readonly FrontGrilleLedDensity[] = ['sparse', 'dense', 'max'];

/** Part de la hauteur de la zone du DMD laissée libre au-dessus et au-dessous (autant de chaque côté). */
export const FRONT_GRILLE_DMD_MARGIN_RATIO: Record<FrontGrilleDmdMargin, number> = { none: 0, small: 0.06, medium: 0.12, large: 0.2 };

/** Échelle du DMD dans sa zone : 1 sans marge. Les proportions restent celles de la zone (un DMD 4:1 la remplit encore). */
export const frontGrilleDmdScale = (margin: FrontGrilleDmdMargin): number => 1 - 2 * FRONT_GRILLE_DMD_MARGIN_RATIO[margin];

/** La zone du DMD réduite par la marge, centrée sur la zone d'origine (fractions de l'écran). */
export function frontGrilleDmdZone<Z extends { x: number; y: number; width: number; height: number }>(zone: Z, margin: FrontGrilleDmdMargin): Z {
  const k = frontGrilleDmdScale(margin);
  if (k === 1) return zone;
  const width = zone.width * k;
  const height = zone.height * k;
  return { ...zone, x: zone.x + (zone.width - width) / 2, y: zone.y + (zone.height - height) / 2, width, height };
}

/**
 * La couleur moyenne du panneau, telle qu'elle se voit : le rendu la garde (le relief de la matière
 * varie autour d'elle) au lieu de pousser une teinte vive. Tons sourds, jamais de panneau clair ;
 * black est le noir pur. Retour d'essai du 21/12/2026 : les six teintes vives étaient « violentes ».
 */
export const FRONT_GRILLE_TINTS: Record<Exclude<FrontGrilleBackColor, 'natural' | 'table'>, string> = {
  black: '#000000',
  'graphite-1': '#0b0c0e', 'graphite-2': '#16181b', 'graphite-3': '#23262a',
  'slate-1': '#0a0d12', 'slate-2': '#131a23', 'slate-3': '#1f2936',
  'night-1': '#070a17', 'night-2': '#0d142d', 'night-3': '#16214a',
  'teal-1': '#041110', 'teal-2': '#081f1d', 'teal-3': '#0f322f',
  'pine-1': '#06100a', 'pine-2': '#0c1d12', 'pine-3': '#152f1e',
  'olive-1': '#0f0e06', 'olive-2': '#1d1a0c', 'olive-3': '#2f2a14',
  'copper-1': '#130b05', 'copper-2': '#24150a', 'copper-3': '#3a2210',
  'brick-1': '#13070a', 'brick-2': '#230c11', 'brick-3': '#38141b',
  'plum-1': '#0e0813', 'plum-2': '#1b0f24', 'plum-3': '#2b1839',
};

/** Couleurs vives d'avant le nuancier : chacune retrouve sa teinte, en profondeur moyenne. */
const OLD_COLORS: Record<string, FrontGrilleBackColor> = { green: 'pine-2', red: 'brick-2', blue: 'night-2', violet: 'plum-2', orange: 'copper-2', teal: 'teal-2' };

export interface FrontGrilleSettings {
  /** La grille se dessine (oui par défaut : sans place autour du DMD, rien ne change). */
  on: boolean;
  shape: FrontGrilleShape;
  /** Matière de la grille posée sur le haut-parleur (sans effet sur les ouïes, découpées dans le panneau). */
  material: FrontGrilleMaterial;
  backMaterial: FrontGrilleBackMaterial;
  backColor: FrontGrilleBackColor;
  backglass: FrontGrilleBackglass;
  /** LED derrière la grille, vues à travers les trous : aucune, un anneau qui suit le bord, une matrice. */
  leds: FrontGrilleLeds;
  /** Zone du DMD : DMD seul par défaut (retour d'essai, 21/12/2026 : le plus visible à cette taille), ou le Full DMD. */
  dmdMedia: FrontGrilleDmdMedia;
  /** Marge entre le DMD et la grille (aucune par défaut : le DMD collé à la grille, validé sur la borne le 21/12/2026). */
  dmdMargin: FrontGrilleDmdMargin;
  /** Densité des LED : serrées par défaut (retour d'essai, 21/12/2026 : plus de LED, en anneau comme en matrice). */
  ledDensity: FrontGrilleLedDensity;
}

/** Réglage par défaut : la maquette retenue (deux voies rondes, métal perforé, noir brossé, anneau de LED). */
export const DEFAULT_FRONT_GRILLE: FrontGrilleSettings = {
  on: true,
  shape: 'round',
  material: 'metal',
  backMaterial: 'brushed',
  backColor: 'natural',
  backglass: 'ratio',
  leds: 'ring',
  dmdMedia: 'dmd',
  dmdMargin: 'none',
  ledDensity: 'dense',
};

const pick = <T extends string>(list: readonly T[], value: unknown, fallback: T): T => (list.includes(value as T) ? (value as T) : fallback);

/** Ancien réglage unique du fond (phase 1) : noir brossé, carbone, couleurs de la table (sur du laqué). */
const OLD_BACK: Record<string, Pick<FrontGrilleSettings, 'backMaterial' | 'backColor'>> = {
  black: { backMaterial: 'brushed', backColor: 'natural' },
  carbon: { backMaterial: 'carbon', backColor: 'natural' },
  colors: { backMaterial: 'lacquer', backColor: 'table' },
};

export function normalizeFrontGrille(raw: unknown): FrontGrilleSettings {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_FRONT_GRILLE;
  const old = typeof r.back === 'string' ? OLD_BACK[r.back] : undefined;
  return {
    on: typeof r.on === 'boolean' ? r.on : d.on,
    shape: pick(FRONT_GRILLE_SHAPES, r.shape, d.shape),
    material: pick(FRONT_GRILLE_MATERIALS, r.material, d.material),
    backMaterial: pick(FRONT_GRILLE_BACK_MATERIALS, r.backMaterial, old?.backMaterial ?? d.backMaterial),
    backColor: pick(FRONT_GRILLE_BACK_COLORS, OLD_COLORS[r.backColor as string] ?? r.backColor, old?.backColor ?? d.backColor),
    backglass: pick(FRONT_GRILLE_BACKGLASS, r.backglass, d.backglass),
    leds: pick(FRONT_GRILLE_LEDS, r.leds, d.leds),
    dmdMedia: pick(FRONT_GRILLE_DMD_MEDIA, r.dmdMedia, d.dmdMedia),
    dmdMargin: pick(FRONT_GRILLE_DMD_MARGINS, r.dmdMargin, d.dmdMargin),
    ledDensity: pick(FRONT_GRILLE_LED_DENSITIES, r.ledDensity, d.ledDensity),
  };
}

export const FRONT_GRILLE_SHAPE_LABELS: Record<FrontGrilleShape, string> = {
  get round() { return t('ronds, deux voies'); },
  get oval() { return t('ovales'); },
  get rect() { return t('rectangles arrondis'); },
  get slots() { return t('ouïes'); },
  get flat() { return t('panneau seul'); },
};

export const FRONT_GRILLE_MATERIAL_LABELS: Record<FrontGrilleMaterial, string> = {
  get metal() { return t('métal perforé'); },
  get cloth() { return t('toile'); },
  get honeycomb() { return t('nid d’abeille'); },
};

export const FRONT_GRILLE_BACK_MATERIAL_LABELS: Record<FrontGrilleBackMaterial, string> = {
  get brushed() { return t('brossé vertical'); },
  get 'brushed-h'() { return t('brossé horizontal'); },
  get carbon() { return t('carbone'); },
  get lacquer() { return t('laqué lisse'); },
  get plain() { return t('uni'); },
};

export const FRONT_GRILLE_HUE_LABELS: Record<FrontGrilleHue, string> = {
  get graphite() { return t('graphite'); },
  get slate() { return t('ardoise'); },
  get night() { return t('bleu nuit'); },
  get teal() { return t('sarcelle'); },
  get pine() { return t('vert sapin'); },
  get olive() { return t('olive'); },
  get copper() { return t('cuivre'); },
  get brick() { return t('brique'); },
  get plum() { return t('prune'); },
};

const DEPTH_LABELS = { get 1() { return t('profond'); }, get 2() { return t('sombre'); }, get 3() { return t('soutenu'); } } as Record<1 | 2 | 3, string>;

/** Le nom d'une couleur du panneau : « sarcelle sombre » pour une case du nuancier. */
export function frontGrilleBackColorLabel(color: FrontGrilleBackColor): string {
  if (color === 'natural') return t('naturelle');
  if (color === 'black') return t('noir pur');
  if (color === 'table') return t('couleurs de la table');
  const [hue, depth] = color.split('-') as [FrontGrilleHue, string];
  return t('{hue} {depth}', { hue: FRONT_GRILLE_HUE_LABELS[hue], depth: DEPTH_LABELS[Number(depth) as 1 | 2 | 3] });
}

export const FRONT_GRILLE_BACK_COLOR_LABELS = Object.defineProperties(
  {} as Record<FrontGrilleBackColor, string>,
  Object.fromEntries(FRONT_GRILLE_BACK_COLORS.map((color) => [color, { enumerable: true, get: () => frontGrilleBackColorLabel(color) }])),
);

export const FRONT_GRILLE_BACKGLASS_LABELS: Record<FrontGrilleBackglass, string> = {
  get ratio() { return t('au-dessus, proportions d’origine'); },
  get stretch() { return t('au-dessus, étiré'); },
  get behind() { return t('plein écran, derrière le panneau'); },
  get under() { return t('plein écran, haut-parleurs posés dessus'); },
};

/** Le fond en quelques mots : la matière, et sa couleur quand elle n'est pas naturelle. */
export function frontGrilleBackLabel(s: Pick<FrontGrilleSettings, 'backMaterial' | 'backColor'>): string {
  const material = FRONT_GRILLE_BACK_MATERIAL_LABELS[s.backMaterial];
  return s.backColor === 'natural' ? material : t('{material}, {color}', { material, color: FRONT_GRILLE_BACK_COLOR_LABELS[s.backColor] });
}

export const FRONT_GRILLE_LED_LABELS: Record<FrontGrilleLeds, string> = {
  get none() { return t('aucune'); },
  get ring() { return t('anneau'); },
  get matrix() { return t('matrice'); },
};

export const FRONT_GRILLE_DMD_MEDIA_LABELS: Record<FrontGrilleDmdMedia, string> = {
  get dmd() { return t('DMD seul'); },
  get fulldmd() { return t('Full DMD'); },
};

export const FRONT_GRILLE_DMD_MARGIN_LABELS: Record<FrontGrilleDmdMargin, string> = {
  get none() { return t('aucune, collé à la grille'); },
  get small() { return t('fine'); },
  get medium() { return t('moyenne'); },
  get large() { return t('large'); },
};

export const FRONT_GRILLE_LED_DENSITY_LABELS: Record<FrontGrilleLedDensity, string> = {
  get sparse() { return t('espacées'); },
  get dense() { return t('serrées'); },
  get max() { return t('très serrées'); },
};

/** Résumé du réglage pour la ligne du Menu système. */
export function frontGrilleSummary(s: FrontGrilleSettings): string {
  if (!s.on) return t('masquée');
  if (s.shape === 'flat') return t('{shape}, {back}', { shape: FRONT_GRILLE_SHAPE_LABELS.flat, back: frontGrilleBackLabel(s) });
  return t('{shape}, {material}, LED : {leds}', {
    shape: FRONT_GRILLE_SHAPE_LABELS[s.shape],
    material: s.shape === 'slots' ? frontGrilleBackLabel(s) : FRONT_GRILLE_MATERIAL_LABELS[s.material],
    leds: FRONT_GRILLE_LED_LABELS[s.leds],
  });
}

/** Rectangle en fractions de l'écran (0 à 1). */
export interface FrontGrilleRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Où dessiner : la bande du panneau, et la place du DMD dedans (fractions de l'écran du fronton). */
export interface FrontGrilleLayout {
  band: FrontGrilleRect;
  dmd: FrontGrilleRect;
}

/** La bande ne monte pas au-delà de 1,6 fois la hauteur du DMD : au-delà, des haut-parleurs démesurés. */
const MAX_BAND_OVER_DMD = 1.6;
/** Chaque côté doit loger un haut-parleur : au moins 0,6 fois la hauteur de la bande. */
const MIN_SIDE_OVER_BAND = 0.6;
/** Le DMD est une bande (4:1 environ) : au moins 2,5 fois plus large que haute. */
const MIN_DMD_RATIO = 2.5;
/** En dessous, la grille serait illisible. */
const MIN_BAND_PX = 60;

const EPS = 0.002;

function overlaps(a: ScreenZone, b: FrontGrilleRect): boolean {
  return a.x < b.x + b.width - EPS && b.x < a.x + a.width - EPS && a.y < b.y + b.height - EPS && b.y < a.y + a.height - EPS;
}

/**
 * Place de la grille sur un écran du front-end : seulement un écran sans playfield qui porte le
 * backglass et, dessous, la bande du DMD, avec du noir libre de part et d'autre. La bande va du bas
 * du backglass au bas de l'écran, ramenée autour du DMD si elle est bien plus haute que lui ; aucune
 * autre zone ne doit la toucher. undefined : pas de grille sur cet écran.
 */
export function frontGrilleLayout(surface: Pick<ScreenSurface, 'playfield' | 'parts' | 'display'>): FrontGrilleLayout | undefined {
  if (surface.playfield) return undefined;
  const dmd = surface.parts.find((p) => p.role === 'dmd')?.zone;
  const backglass = surface.parts.find((p) => p.role === 'backglass')?.zone;
  if (!dmd || !backglass) return undefined;
  const { width: W, height: H } = surface.display.bounds;
  if (!(W > 0 && H > 0)) return undefined;
  const dmdW = dmd.width * W;
  const dmdH = dmd.height * H;
  if (!(dmdH > 0) || dmdW / dmdH < MIN_DMD_RATIO) return undefined;
  const top = backglass.y + backglass.height;
  if (top > dmd.y + EPS || dmd.y + dmd.height > 1 + EPS) return undefined;
  // Bande : du bas du backglass au bas de l'écran, au plus 1,6 fois le DMD, centrée sur lui.
  const free = 1 - top;
  const height = Math.min(free, dmd.height * MAX_BAND_OVER_DMD);
  const center = dmd.y + dmd.height / 2;
  const y = Math.min(Math.max(center - height / 2, top), 1 - height);
  const band = { x: 0, y, width: 1, height };
  if (band.height * H < MIN_BAND_PX) return undefined;
  const side = Math.min(dmd.x, 1 - dmd.x - dmd.width) * W;
  if (side < band.height * H * MIN_SIDE_OVER_BAND) return undefined;
  if (surface.parts.some((p) => p.role !== 'dmd' && p.role !== 'backglass' && overlaps(p.zone, band))) return undefined;
  if (overlaps(backglass, band)) return undefined;
  return { band, dmd: { x: dmd.x, y: dmd.y, width: dmd.width, height: dmd.height } };
}

/** Ce que reçoit la fenêtre du fronton pour dessiner la grille. */
export interface FrontGrilleView extends FrontGrilleLayout {
  shape: FrontGrilleShape;
  material: FrontGrilleMaterial;
  backMaterial: FrontGrilleBackMaterial;
  /** natural, table, ou la teinte fixe en #rrggbb. */
  backColor: 'natural' | 'table' | string;
  backglass: FrontGrilleBackglass;
  leds: FrontGrilleLeds;
  ledDensity: FrontGrilleLedDensity;
  /** Échelle du DMD dans sa zone (marge) : la fenêtre la pose sur la zone du DMD en CSS. view.dmd est déjà réduit. */
  dmdScale: number;
  /** Couleurs de la table (au plus trois) : LED, reflets du cerclage, fond aux couleurs de la table. */
  colors: string[];
}

/** La grille à dessiner sur cet écran ; undefined : masquée, ou pas de place. */
export function frontGrilleView(settings: FrontGrilleSettings, layout: FrontGrilleLayout | undefined, colors: readonly string[]): FrontGrilleView | undefined {
  if (!settings.on || !layout) return undefined;
  const { on: _on, backColor, dmdMargin, dmdMedia: _media, ...look } = settings;
  const tint = backColor === 'natural' || backColor === 'table' ? backColor : FRONT_GRILLE_TINTS[backColor];
  return { ...layout, dmd: frontGrilleDmdZone(layout.dmd, dmdMargin), ...look, dmdScale: frontGrilleDmdScale(dmdMargin), backColor: tint, colors: [...colors].slice(0, 3) };
}
