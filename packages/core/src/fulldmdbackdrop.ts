// Fond FullDMD de Cyber Pinball : sur l'écran FullDMD, autour de la bande des points du DMD du
// front-end, un fond animé dans les couleurs de la table (app/renderer/fond-fulldmd.js). Réglage
// de Borne > DMD, dans medias.json (MenuMediaSettings.fullDmdBackdrop). Règle d'or : le média
// FullDMD d'une table (vidéo ou image du joueur) n'est jamais remplacé sans qu'il l'ait choisi.

import type { DofEventClass, DofEventKind } from './dof-evenements-script';
import { t } from './i18n';
import { hexToRgb, hueDistance, oklchToHex, rgbToOklch } from './tabletint';

/** Réactions du fond (fond-fulldmd.js, event) : chaque élément de la table, et les moments de la partie. */
export type BackdropEventKind =
  | 'flipper'
  | 'sling'
  | 'bumper'
  | 'spinner'
  | 'ramp'
  | 'target'
  | 'kicker'
  | 'launch'
  | 'award'
  | 'flasher'
  | 'jackpot'
  | 'multiball'
  | 'drain'
  | 'gi'
  | 'tilt'
  | 'game-start';

/** Un évènement pour le fond : sa réaction, et de quel côté de la table il vient (-1 gauche, 0 centre, 1 droite). */
export interface BackdropEvent {
  kind: BackdropEventKind;
  side: -1 | 0 | 1;
}

/** Ce qui réagit à l'allumage de l'évènement DOF (le coup, l'impulsion) ; un rollover touche comme une cible, une bille servie part du kicker. */
const ON_EVENTS: Partial<Record<DofEventKind, BackdropEventKind>> = {
  flipper: 'flipper',
  sling: 'sling',
  bumper: 'bumper',
  target: 'target',
  rollover: 'target',
  spinner: 'spinner',
  ramp: 'ramp',
  kicker: 'kicker',
  'ball-start': 'kicker',
  flasher: 'flasher',
  award: 'award',
  jackpot: 'jackpot',
  multiball: 'multiball',
  tilt: 'tilt',
  drain: 'drain',
  'game-start': 'game-start',
};

/**
 * Réaction du fond FullDMD à un évènement de la partie (dof-evenements-jeu.ts : appel DOF du script,
 * bobine de la ROM, son, bouton de la borne). on : allumé, sinon éteint. undefined : le fond ne bouge pas
 * (fin de partie, mécanismes, évènement sans rôle, ou extinction d'un coup déjà montré).
 * Lanceur : la bille part à l'allumage, ou à l'extinction d'un lanceur tenu (bille posée puis envoyée).
 * Éclairage général : le fond baisse quand il s'éteint.
 */
export function backdropEventFor(c: DofEventClass, on: boolean): BackdropEvent | undefined {
  const side = c.side === 'left' ? -1 : c.side === 'right' ? 1 : 0;
  if (c.kind === 'launch') return on !== Boolean(c.held) ? { kind: 'launch', side } : undefined;
  if (c.kind === 'gi') return on ? undefined : { kind: 'gi', side };
  const kind = on ? ON_EVENTS[c.kind] : undefined;
  return kind ? { kind, side } : undefined;
}

/**
 * Quand le dessiner : seulement pour une table sans média FullDMD (défaut), toujours (le média
 * FullDMD de la table n'est alors plus montré au front-end), ou jamais (le noir d'avant).
 */
export type FullDmdBackdropMode = 'missing' | 'always' | 'off';

export const FULLDMD_BACKDROP_MODES: readonly FullDmdBackdropMode[] = ['missing', 'always', 'off'];

export const DEFAULT_FULLDMD_BACKDROP: FullDmdBackdropMode = 'missing';

export const FULLDMD_BACKDROP_LABELS: Record<FullDmdBackdropMode, string> = {
  get missing() {
    return t('tables sans média FullDMD');
  },
  get always() {
    return t('toutes les tables');
  },
  get off() {
    return t('aucun');
  },
};

export function isFullDmdBackdropMode(value: unknown): value is FullDmdBackdropMode {
  return FULLDMD_BACKDROP_MODES.includes(value as FullDmdBackdropMode);
}

/** Ce que l'écran du DMD montre pour la table : de quoi décider du fond. */
export interface FullDmdBackdropCase {
  /** L'écran du DMD est un FullDMD (16:9 ou proche) : il y a de la place autour de la bande. */
  fullDmd: boolean;
  /** La table a un média FullDMD (vidéo ou image) pour cet écran. */
  media: boolean;
  /** Réglage « DMD sur la roue » ouvert : les points se placent d'après le média, qui doit se voir. */
  editing?: boolean;
}

/**
 * Le fond de Cyber Pinball se dessine-t-il ? Jamais hors FullDMD ; jamais par-dessus un média du
 * joueur, sauf s'il a choisi « toutes les tables » ; jamais pendant le réglage des points d'une
 * table qui a un média (ils se placent d'après lui).
 */
export function fullDmdBackdropShown(mode: FullDmdBackdropMode, c: FullDmdBackdropCase): boolean {
  if (!c.fullDmd || mode === 'off') return false;
  if (!c.media) return true;
  return mode === 'always' && !c.editing;
}

/**
 * Monde du fond : une scène par famille de thèmes de table (app/renderer/fond-fulldmd.js), dans les
 * couleurs de la table, qui réagit à ce qui s'y passe. Circuit : les thèmes techniques, et toute
 * table dont le thème n'est pas connu.
 */
export type FullDmdWorld = 'espace' | 'tempete' | 'abysses' | 'vitesse' | 'scene' | 'lumieres' | 'western' | 'sortilege' | 'circuit';

export const FULLDMD_WORLDS: readonly FullDmdWorld[] = ['espace', 'tempete', 'abysses', 'vitesse', 'scene', 'lumieres', 'western', 'sortilege', 'circuit'];

export const DEFAULT_FULLDMD_WORLD: FullDmdWorld = 'circuit';

/** Mots des thèmes de Virtual Pinball Spreadsheet (en anglais) qui appellent chaque monde, du plus parlant au plus vague. */
const WORLD_WORDS: readonly [FullDmdWorld, RegExp][] = [
  ['espace', /\b(space|outer space|sci-?fi|science fiction|aliens?|galax\w*|planets?|astronaut\w*|rockets?|ufos?|martians?|star trek|star wars)\b/],
  ['tempete', /\b(horror|monsters?|vampires?|zombies?|ghosts?|haunted|halloween|occult|supernatural|undead|demons?|apocalyp\w*|scary)\b/],
  ['abysses', /\b(pirates?|nautical|ocean|sea|aquatic|underwater|fishing|beach|surfing|surf|island|sharks?|submarines?)\b/],
  ['vitesse', /\b(racing|auto racing|cars?|motorcycles?|motor ?sports?|trucks?|speed|sports?|basketball|football|soccer|baseball|hockey|golf|bowling|skateboarding|skiing|olympics?|boxing|wrestling)\b/],
  ['scene', /\b(music|rock|rock n roll|rock and roll|bands?|concerts?|disco|dance|dancing|singers?|celebrit\w*)\b/],
  ['lumieres', /\b(casino|gambling|cards?|poker|circus|carnival|amusement park|fair|fairground|party|cabaret|las vegas|billiards|pool)\b/],
  ['western', /\b(western|cowboys?|wild west|desert|frontier|outlaws?|rodeo)\b/],
  ['sortilege', /\b(fantasy|medieval|magic|wizards?|witch\w*|dragons?|mytholog\w*|myths?|knights?|swords?|sorcer\w*|legends?|fairy|fairies)\b/],
  ['circuit', /\b(robots?|technology|computers?|cyber\w*|video games?|futur\w*|machines?)\b/],
];

/**
 * Monde d'une table d'après ses thèmes VPS, dans leur ordre (le premier qui en appelle un l'emporte),
 * sinon d'après les mots de son titre ; rien de parlant : Circuit.
 */
export function backdropWorld(themes: readonly string[] | undefined, title?: string): FullDmdWorld {
  const match = (text: string) => WORLD_WORDS.find(([, words]) => words.test(text.toLowerCase()))?.[0];
  for (const theme of themes ?? []) {
    const world = match(theme);
    if (world) return world;
  }
  return (title && match(title)) || DEFAULT_FULLDMD_WORLD;
}

/** Couleurs de la marque, pour une table sans couleur mesurée : sarcelle et vert signal. */
export const BACKDROP_BRAND_COLORS: readonly string[] = ['#19c3b3', '#8be23a'];

/** Au plus trois couleurs dans le fond : au-delà, il devient bigarré. */
export const BACKDROP_MAX_COLORS = 3;

/** Clarté et chroma minimale des fils : lisibles sur le noir, assez franches pour dire la table. */
const BACKDROP_L = 0.72;
const BACKDROP_MIN_CHROMA = 0.12;
/** Deux teintes plus proches que ça ne font qu'une. */
const SAME_HUE = 22;
/** Une couleur plus terne que ça (gris, blanc) ne dit rien de la table. */
const DULL_CHROMA = 0.04;

/**
 * Palette du fond d'après la couleur mesurée de la table (TableTint : `leds`, ses couleurs
 * dominantes, sinon `color`) : chaque couleur ramenée à une même clarté, les teintes trop
 * proches fondues, au plus trois. Une seule teinte : ses deux voisines (±40°) l'accompagnent, le
 * fond reste dans la couleur de la table. Rien de mesuré : la sarcelle et le vert de la marque.
 */
export function backdropPalette(tint: { color?: string; leds?: readonly string[] } | undefined): string[] {
  const sources = [...(tint?.leds ?? []), ...(tint?.color ? [tint.color] : [])].filter((c) => /^#[0-9a-f]{6}$/i.test(c));
  const hues: { hue: number; chroma: number }[] = [];
  for (const hex of sources) {
    const [, chroma, hue] = rgbToOklch(...hexToRgb(hex));
    if (chroma < DULL_CHROMA) continue;
    if (hues.some((h) => hueDistance(h.hue, hue) < SAME_HUE)) continue;
    hues.push({ hue, chroma });
    if (hues.length === BACKDROP_MAX_COLORS) break;
  }
  if (!hues.length) return [...BACKDROP_BRAND_COLORS];
  if (hues.length === 1) {
    const [only] = hues;
    hues.push({ hue: (only!.hue + 40) % 360, chroma: only!.chroma }, { hue: (only!.hue + 320) % 360, chroma: only!.chroma });
  }
  return hues.map((h) => oklchToHex(BACKDROP_L, Math.max(BACKDROP_MIN_CHROMA, h.chroma), h.hue));
}
