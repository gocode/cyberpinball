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
export type FrontGrilleBackColor = 'natural' | 'table' | 'teal' | 'green' | 'red' | 'blue' | 'violet' | 'orange';
/**
 * Placement du backglass sur le fronton, au-dessus de la bande des haut-parleurs :
 * ratio : proportions d'origine, agrandi jusqu'à toucher un bord, le panneau autour ;
 * stretch : étiré sur toute la zone ; behind : plein écran, étiré, son bas caché par le panneau des
 * haut-parleurs ; under : plein écran, étiré, sans panneau (les haut-parleurs et le DMD posés dessus).
 */
export type FrontGrilleBackglass = 'ratio' | 'stretch' | 'behind' | 'under';
export type FrontGrilleLeds = 'none' | 'ring' | 'matrix';

export const FRONT_GRILLE_SHAPES: readonly FrontGrilleShape[] = ['round', 'oval', 'rect', 'slots', 'flat'];
export const FRONT_GRILLE_MATERIALS: readonly FrontGrilleMaterial[] = ['metal', 'cloth', 'honeycomb'];
export const FRONT_GRILLE_BACK_MATERIALS: readonly FrontGrilleBackMaterial[] = ['brushed', 'brushed-h', 'carbon', 'lacquer', 'plain'];
export const FRONT_GRILLE_BACK_COLORS: readonly FrontGrilleBackColor[] = ['natural', 'table', 'teal', 'green', 'red', 'blue', 'violet', 'orange'];
export const FRONT_GRILLE_BACKGLASS: readonly FrontGrilleBackglass[] = ['ratio', 'stretch', 'behind', 'under'];
export const FRONT_GRILLE_LEDS: readonly FrontGrilleLeds[] = ['none', 'ring', 'matrix'];

/** Teintes fixes du panneau (maquettes du tour 4) ; le rendu les assombrit, jamais de panneau clair. */
export const FRONT_GRILLE_TINTS: Record<Exclude<FrontGrilleBackColor, 'natural' | 'table'>, string> = {
  teal: '#1fb5ad',
  green: '#2fae4e',
  red: '#d8263a',
  blue: '#2a6cf0',
  violet: '#8a3cf0',
  orange: '#ff7a1a',
};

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
    backColor: pick(FRONT_GRILLE_BACK_COLORS, r.backColor, old?.backColor ?? d.backColor),
    backglass: pick(FRONT_GRILLE_BACKGLASS, r.backglass, d.backglass),
    leds: pick(FRONT_GRILLE_LEDS, r.leds, d.leds),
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

export const FRONT_GRILLE_BACK_COLOR_LABELS: Record<FrontGrilleBackColor, string> = {
  get natural() { return t('naturelle'); },
  get table() { return t('couleurs de la table'); },
  get teal() { return t('sarcelle'); },
  get green() { return t('vert'); },
  get red() { return t('rouge'); },
  get blue() { return t('bleu'); },
  get violet() { return t('violet'); },
  get orange() { return t('orange'); },
};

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
  /** Couleurs de la table (au plus trois) : LED, reflets du cerclage, fond aux couleurs de la table. */
  colors: string[];
}

/** La grille à dessiner sur cet écran ; undefined : masquée, ou pas de place. */
export function frontGrilleView(settings: FrontGrilleSettings, layout: FrontGrilleLayout | undefined, colors: readonly string[]): FrontGrilleView | undefined {
  if (!settings.on || !layout) return undefined;
  const { on: _on, backColor, ...look } = settings;
  const tint = backColor === 'natural' || backColor === 'table' ? backColor : FRONT_GRILLE_TINTS[backColor];
  return { ...layout, ...look, backColor: tint, colors: [...colors].slice(0, 3) };
}
