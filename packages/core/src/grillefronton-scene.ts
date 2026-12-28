// Effets des LED de la Grille du fronton en partie : une scène propre au haut-parleur, nourrie par les
// mêmes évènements que les bandes (dof-evenements-script.ts, dof-scene.ts), mais dessinée dans sa forme.
//
// Retour d'essai (21/12/2026, Medieval Madness, matrice) : les effets des bandes, pensés de bas en haut,
// allumaient la moitié du haut-parleur avec une coupure nette, le reste éteint, « presque l'impression que
// c'est en panne » ; « beaucoup plus de variété », « épouser la forme de l'enceinte », des cercles
// concentriques, des balayages, du scintillement, « plus de dégradés, d'intensité et de couleur », « en
// respectant le jeu, sa couleur, ses évènements ».
//
// Ici, chaque LED a sa place dans l'enceinte : u, v de -1 à 1 (matrice, ellipse de la forme), ou son angle
// sur l'anneau. Les effets sont des ondes concentriques, des comètes qui tournent, des balayages, des
// spirales, des rayons, des éclats et des scintillements, tous à bords doux (aucune coupure franche), en
// dégradés des couleurs de la table. Entre deux évènements, une lueur lente aux couleurs de la table tourne
// dans l'enceinte : jamais tout éteint.
//
// Cohérence (retour d'essai, même jour, après l'essai v4 : « pas la foire fouille », « pas 10 animations différentes
// pour un même événement ») : sur une table, chaque évènement a SA forme et SA couleur, choisies une fois
// pour la partie (la forme d'après la table : les bumpers d'une autre table ont une autre forme), et ne
// varient d'un coup à l'autre que par le sens et le point de départ. La couleur suit d'abord la config DOF
// de la table (dofKindColors, dof-repli.ts), sinon une couleur de la table fixée pour cet évènement.

import type { DofEventKind, DofSide } from './dof-evenements-script';
import type { DofScenePalette } from './dof-scene';

type Rgb = readonly [number, number, number];

/** Les LED d'un haut-parleur : un anneau (height 1, width LED le long du bord) ou une matrice (lignes de haut en bas). */
export interface GrilleSceneGrid {
  width: number;
  height: number;
}

export interface GrilleScene {
  trigger(kind: DofEventKind, side: DofSide, now: number): void;
  release(kind: DofEventKind, side: DofSide, now: number): void;
  /** L'image d'un haut-parleur : 3 octets par LED, ligne par ligne, de haut en bas et de gauche à droite. */
  render(side: 'left' | 'right', grid: GrilleSceneGrid, now: number): Uint8Array;
}

/** Les formes d'effet ; chacune est douce partout (gaussiennes, lissages), en matrice comme en anneau. */
export type GrilleEffect =
  | 'ripple' // onde concentrique qui part du centre
  | 'implode' // onde qui revient vers le centre
  | 'comet' // comète qui tourne le long du bord
  | 'twin-comet' // deux comètes opposées
  | 'sweep' // balayage en travers, d'un bord à l'autre
  | 'spiral' // bras de spirale qui tournent
  | 'rays' // rayons qui tournent depuis le centre
  | 'burst' // éclat plein, cœur blanc, bord coloré
  | 'bloom' // disque qui s'ouvre du centre au bord
  | 'twinkle' // scintillement de LED au hasard
  | 'spot' // tache lumineuse posée au hasard
  | 'pulse' // battement de tout le haut-parleur
  | 'wheel' // roue de couleurs qui tourne
  | 'strobe'; // éclairs rapides

interface Recipe {
  effects: readonly GrilleEffect[];
  life: number;
  /** Couleurs : celles de la table (table) ou contrastées (contrast), rouge (alarm), or et blanc (gold). */
  colors: 'table' | 'contrast' | 'alarm' | 'gold';
  /** Force (0..1). */
  power: number;
}

/**
 * Familles d'effets par évènement. Ce qui arrive souvent reste dans les couleurs de la table (règle des
 * bandes, 25/11/2026) ; les grands moments ont des couleurs contrastées et des effets plus longs.
 */
const RECIPES: Readonly<Record<DofEventKind, Recipe>> = {
  flipper: { effects: ['sweep', 'ripple', 'comet'], life: 520, colors: 'table', power: 0.95 },
  sling: { effects: ['burst', 'ripple', 'spot'], life: 360, colors: 'table', power: 0.9 },
  bumper: { effects: ['twinkle', 'ripple', 'burst', 'rays'], life: 420, colors: 'table', power: 1 },
  launch: { effects: ['spiral', 'comet', 'bloom'], life: 1100, colors: 'table', power: 1 },
  'ball-start': { effects: ['bloom', 'twin-comet'], life: 1100, colors: 'table', power: 0.9 },
  drain: { effects: ['implode', 'sweep'], life: 1300, colors: 'alarm', power: 1 },
  kicker: { effects: ['pulse', 'rays', 'implode'], life: 600, colors: 'table', power: 0.9 },
  target: { effects: ['spot', 'twinkle', 'ripple'], life: 380, colors: 'table', power: 0.85 },
  spinner: { effects: ['comet', 'twin-comet', 'spiral'], life: 600, colors: 'table', power: 0.85 },
  ramp: { effects: ['sweep', 'comet', 'spiral'], life: 800, colors: 'table', power: 0.95 },
  rollover: { effects: ['twinkle', 'spot'], life: 320, colors: 'table', power: 0.7 },
  award: { effects: ['strobe', 'burst', 'wheel'], life: 1100, colors: 'gold', power: 1 },
  jackpot: { effects: ['wheel', 'ripple', 'spiral'], life: 2200, colors: 'contrast', power: 1 },
  multiball: { effects: ['spiral', 'twin-comet', 'wheel'], life: 2800, colors: 'contrast', power: 1 },
  tilt: { effects: ['strobe', 'pulse'], life: 1400, colors: 'alarm', power: 1 },
  'game-start': { effects: ['bloom', 'wheel', 'spiral'], life: 1800, colors: 'contrast', power: 1 },
  'game-over': { effects: ['implode', 'pulse'], life: 2400, colors: 'table', power: 0.9 },
  flasher: { effects: ['burst', 'pulse'], life: 260, colors: 'table', power: 0.85 },
  gi: { effects: [], life: 0, colors: 'table', power: 0 },
  mech: { effects: [], life: 0, colors: 'table', power: 0 },
  other: { effects: ['spot', 'twinkle'], life: 300, colors: 'table', power: 0.7 },
};

/** Effets qui durent tant que l'évènement dure (flasher allumé, flipper tenu, au plus MAX_HOLD). */
const HOLDS: ReadonlySet<DofEventKind> = new Set(['flasher']);
const MAX_HOLD = 1200;
const DEBOUNCE = 90;
const MAX_ACTIVE = 40;
/** Lueur de fond entre les évènements : assez pour que l'enceinte vive, assez peu pour que les effets ressortent. */
const AMBIENT = 0.1;
/**
 * Courbe de l'éclat : au-dessus de 1, les tons moyens descendent et les pics restent pleins. Retour d'essai, 22/12/2026
 * (v6) : « un petit peu plus de contraste […] au niveau des couleurs, des dégradés » ; la v6 relevait les tons
 * moyens (0,8), ce qui aplatissait les dégradés.
 */
const CONTRAST = 1.15;

const WHITE: Rgb = [255, 255, 255];
const RED: Rgb = [255, 24, 0];
const ORANGE: Rgb = [255, 110, 0];
const GOLD: Rgb = [255, 176, 20];

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v: number) => {
  const x = clamp01(v);
  return x * x * (3 - 2 * x);
};
const frac = (v: number) => v - Math.floor(v);
const gauss = (d: number, w: number) => Math.exp(-(d * d) / (2 * w * w));
/** Reflet blanc d'un effet : discret, pour que la couleur reste lisible (un tiers de la valeur donnée). */
const glint = (c: Rgb, k: number): Rgb => mix(c, WHITE, k * 0.3);
const mix = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
/** Écart d'angle (tours) le plus court, de 0 à 0,5. */
const angleGap = (a: number, b: number) => {
  const d = frac(a - b);
  return d > 0.5 ? 1 - d : d;
};
const noise = (a: number, b: number) => frac(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453);

/** Dégradé cyclique (0..1) dans une suite de couleurs. */
function ramp(colors: readonly Rgb[], t: number): Rgb {
  const n = colors.length;
  const x = frac(t) * n;
  const i = Math.floor(x);
  return hueMix(colors[i % n]!, colors[(i + 1) % n]!, x - i);
}

/** Teinte (0..1), saturation, intensité. */
function hsv(c: Rgb): [number, number, number] {
  const max = Math.max(...c);
  const min = Math.min(...c);
  const d = max - min;
  let h = 0;
  if (d > 0) h = (max === c[0] ? ((c[1] - c[2]) / d + 6) % 6 : max === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4) / 6;
  return [h, max > 0 ? d / max : 0, max];
}

function fromHsv(h: number, s: number, v: number): Rgb {
  const k = (n: number) => (n + h * 6) % 6;
  const f = (n: number) => v * (1 - s * Math.max(0, Math.min(k(n), 4 - k(n), 1)));
  return [f(5), f(3), f(1)];
}

/**
 * Dégradé de a vers b le long du cercle des teintes (le plus court chemin) : entre deux teintes opposées
 * (bleu et orange), le mélange droit passait par le gris, et sa teinte basculait d'une LED à l'autre.
 */
function hueMix(a: Rgb, b: Rgb, k: number): Rgb {
  const [ha, sa, va] = hsv(a);
  const [hb, sb, vb] = hsv(b);
  // Un blanc ou un gris n'a pas de teinte : il prend celle de l'autre bout.
  const h0 = sa < 0.05 ? hb : ha;
  const h1 = sb < 0.05 ? ha : hb;
  let d = h1 - h0;
  if (d > 0.5) d -= 1;
  if (d < -0.5) d += 1;
  return fromHsv(frac(h0 + d * k), sa + (sb - sa) * k, va + (vb - va) * k);
}

/** Saturation (0..1) d'une couleur. */
function satOf(c: Rgb): number {
  const max = Math.max(...c);
  return max > 0 ? (max - Math.min(...c)) / max : 0;
}

/** La même teinte et la même intensité, à la saturation voulue (le canal le plus faible monte ou descend). */
function withSat(c: Rgb, want: number): Rgb {
  const max = Math.max(...c);
  const min = Math.min(...c);
  if (max <= 0 || max - min < 1) return c;
  const s = clamp01(want);
  return [0, 1, 2].map((i) => max * (1 - s * (1 - (c[i]! - min) / (max - min)))) as unknown as Rgb;
}

interface Active {
  kind: DofEventKind;
  side: DofSide;
  start: number;
  released?: number;
  effect: GrilleEffect;
  life: number;
  power: number;
  colors: readonly Rgb[];
  /** Tirage propre à ce coup (places des étincelles). */
  seed: number;
  /** Place fixe de l'évènement dans ses couleurs (0..1) : le même évènement garde la même teinte. */
  tone: number;
  /** Sens (1 ou -1) et angle de départ (tours) tirés au hasard. */
  dir: number;
  angle: number;
}

/** Une LED : sa place (u à droite, v en haut, -1 à 1), son rayon et son angle (0 en haut, sens horaire, en tours). */
interface Led {
  u: number;
  v: number;
  r: number;
  a: number;
  i: number;
  ring: boolean;
}

const layouts = new Map<string, Led[]>();
function layout(grid: GrilleSceneGrid): Led[] {
  const id = `${grid.width}x${grid.height}`;
  let list = layouts.get(id);
  if (list) return list;
  list = [];
  const ring = grid.height <= 1;
  for (let i = 0; i < grid.width * grid.height; i++) {
    if (ring) {
      // Anneau (grille-fronton.js) : la LED k à la place k / n, 0 en haut au centre, sens horaire.
      const a = i / grid.width;
      list.push({ u: Math.sin(a * 2 * Math.PI), v: Math.cos(a * 2 * Math.PI), r: 1, a, i, ring: true });
    } else {
      const col = i % grid.width;
      const row = Math.floor(i / grid.width);
      const u = ((col + 0.5) / grid.width) * 2 - 1;
      const v = 1 - ((row + 0.5) / grid.height) * 2;
      list.push({ u, v, r: Math.hypot(u, v), a: frac(Math.atan2(u, v) / (2 * Math.PI)), i, ring: false });
    }
  }
  if (layouts.size > 8) layouts.clear();
  layouts.set(id, list);
  return list;
}

export interface GrilleSceneOptions {
  /** La table (nom, ROM) : elle fixe la forme de chaque évènement, la même d'une partie à l'autre. */
  table?: string;
  /** Couleurs de la config DOF de la table, par sorte d'évènement (dofKindColors). */
  colors?: Partial<Record<DofEventKind, Rgb>>;
  /** Forme imposée à un évènement (essais, et les gestes du menu). */
  effects?: Partial<Record<DofEventKind, GrilleEffect>>;
  /** Éclat de la lueur de fond, de 0 à 1 (0,14 en partie ; plus au menu, où elle est tout l'affichage). */
  ambient?: number;
  random?: () => number;
}

/** #rrggbb ou rrggbb en RVB ; autre chose : undefined. */
function hexRgb(hex: string | undefined): Rgb | undefined {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex ?? '').trim());
  if (!m) return undefined;
  const n = parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * La couleur en LED : même teinte, pleine intensité et saturation relevée. Une couleur mesurée sur un visuel
 * est souvent terne (ocre, bleu gris) ; telle quelle, une LED la montre pâle, presque blanche (retour d'essai,
 * 22/12/2026, matrice : « beaucoup trop pâles », « on a du mal à distinguer les couleurs »).
 */
function vivid(c: Rgb): Rgb {
  const max = Math.max(...c);
  if (max <= 0) return [255, 255, 255];
  const sat = (max - Math.min(...c)) / max;
  return withSat(c, Math.min(1, 0.55 + 0.6 * sat));
}

/**
 * Palette de la grille : les couleurs de la table et elles seules (retour d'essai, 22/12/2026, sur Terror et Fish
 * Tales : « les couleurs ne sont pas toujours bien respectées »). La palette des bandes complétait une table
 * d'une ou deux couleurs par des teintes voisines sur le cercle (du vert sur une table rouge) ; ici, il ne
 * manque jamais qu'une nuance de la même teinte, plus claire ou plus profonde.
 */
export function grillePalette(color: string | undefined, measured?: readonly string[]): DofScenePalette {
  const given: Rgb[] = [];
  for (const c of measured ?? []) {
    const rgb = hexRgb(c);
    // Les couleurs presque noires ou presque grises ne disent rien de la table sur des LED.
    if (!rgb || Math.max(...rgb) < 40 || Math.max(...rgb) - Math.min(...rgb) < 24) continue;
    given.push(vivid(rgb));
    if (given.length === 3) break;
  }
  if (!given.length) {
    const own = hexRgb(color);
    given.push(own && Math.max(...own) - Math.min(...own) >= 24 ? vivid(own) : [0, 230, 190]);
  }
  const first = given[0]!;
  if (given.length === 1) given.push(mix(first, WHITE, 0.35));
  if (given.length === 2) given.push(mix(first, given[1]!, 0.5));
  return { primary: given[0]!, secondary: given[1]!, accent: given[2]! };
}

/** Deux teintes plus éloignées que ça (en tours, 30°) ne sont plus des nuances l'une de l'autre (rouge et or). */
const MENU_HUE_GAP = 0.085;

/**
 * Palette de la roue : UNE teinte, celle de la table (sa couleur au menu, TableTint.color, sinon la plus présente
 * de son visuel), et ses nuances. Retour d'essai, 22/12/2026 (v6) : les trois couleurs dominantes du visuel, souvent
 * éloignées sur le cercle, tournaient en « rosace multicolore arc-en-ciel qui correspond pas du tout à la
 * table ». Une deuxième couleur mesurée n'entre que si elle est voisine (moins de 30°) ; l'éclat est la même
 * teinte, éclaircie de blanc.
 */
export function grilleMenuPalette(color: string | undefined, measured?: readonly string[]): DofScenePalette {
  const vivids: Rgb[] = [];
  for (const c of [color, ...(measured ?? [])]) {
    const rgb = hexRgb(c);
    if (!rgb || Math.max(...rgb) < 40 || Math.max(...rgb) - Math.min(...rgb) < 24) continue;
    vivids.push(vivid(rgb));
  }
  const primary: Rgb = vivids[0] ?? [0, 230, 190];
  const [h, sat, v] = hsv(primary);
  const near = vivids.slice(1).find((c) => {
    const gap = Math.abs(hsv(c)[0] - h);
    return Math.min(gap, 1 - gap) <= MENU_HUE_GAP && Math.abs(hsv(c)[0] - h) > 0.01;
  });
  // Sans voisine mesurée : la même teinte décalée de 15°, un peu moins saturée (une nuance, pas une autre couleur).
  const secondary: Rgb = near ?? fromHsv(frac(h + 0.04), sat * 0.8, v);
  return { primary, secondary, accent: mix(primary, WHITE, 0.6) };
}

/** Empreinte (FNV-1a) d'un texte, de 0 à 2³² - 1. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Ordre du choix des formes : les évènements fréquents d'abord, chacun prenant si possible une forme qu'un
 * autre évènement fréquent n'a pas déjà (un bumper et un sling de la même table ne se ressemblent pas).
 */
const FREQUENT: readonly DofEventKind[] = ['bumper', 'sling', 'flipper', 'target', 'rollover', 'spinner', 'kicker', 'ramp', 'flasher'];

/** La forme de chaque évènement pour une table : une seule par évènement, tirée de sa famille d'après la table. */
export function grilleSceneSignature(table: string, forced: Partial<Record<DofEventKind, GrilleEffect>> = {}): Partial<Record<DofEventKind, GrilleEffect>> {
  const out: Partial<Record<DofEventKind, GrilleEffect>> = {};
  const used = new Set<GrilleEffect>();
  const kinds = [...FREQUENT, ...(Object.keys(RECIPES) as DofEventKind[]).filter((k) => !FREQUENT.includes(k))];
  for (const kind of kinds) {
    const family = RECIPES[kind].effects;
    if (!family.length) continue;
    const start = hash(`${table}/${kind}`) % family.length;
    let pick = forced[kind];
    if (!pick) {
      pick = family[start]!;
      if (FREQUENT.includes(kind))
        for (let j = 0; j < family.length; j++) {
          const e = family[(start + j) % family.length]!;
          if (!used.has(e)) {
            pick = e;
            break;
          }
        }
    }
    if (FREQUENT.includes(kind)) used.add(pick);
    out[kind] = pick;
  }
  return out;
}

export function createGrilleScene(palette: DofScenePalette, options: GrilleSceneOptions | (() => number) = {}): GrilleScene {
  const o: GrilleSceneOptions = typeof options === 'function' ? { random: options } : options;
  const random = o.random ?? Math.random;
  const tableKey = o.table ?? palette.primary.join(',');
  const table: Rgb[] = [palette.primary, palette.secondary, palette.accent];
  const ambient = o.ambient ?? AMBIENT;
  const sets: Record<Recipe['colors'], readonly Rgb[]> = {
    table,
    // Les grands moments : les couleurs de la table, éclaircies de blanc ; jamais la teinte opposée, qui
    // mettait du vert sur une table rouge.
    contrast: [palette.primary, palette.accent, palette.secondary],
    alarm: [RED, ORANGE, mix(RED, palette.primary, 0.3)],
    gold: [GOLD, WHITE, mix(GOLD, palette.primary, 0.4)],
  };
  const signature = grilleSceneSignature(tableKey, o.effects);
  /**
   * Les couleurs d'un évènement, fixes pour la partie : celle du DOF de la table et ses nuances ; sinon, pour
   * ce qui arrive souvent, une couleur de la table et sa voisine ; les grands moments gardent leurs couleurs.
   */
  const colorsOf = new Map<DofEventKind, readonly Rgb[]>();
  function eventColors(kind: DofEventKind): readonly Rgb[] {
    let c = colorsOf.get(kind);
    if (c) return c;
    const dof = o.colors?.[kind];
    const recipe = RECIPES[kind];
    if (dof) c = [dof, mix(dof, WHITE, 0.12), mix(dof, palette.primary, 0.25)];
    else if (recipe.colors === 'table') {
      const i = hash(`${tableKey}/${kind}/couleur`) % table.length;
      c = [table[i]!, mix(table[i]!, table[(i + 1) % table.length]!, 0.6)];
    } else c = sets[recipe.colors];
    colorsOf.set(kind, c);
    return c;
  }
  let actives: Active[] = [];
  let seed = 1;
  const last = new Map<string, number>();
  const startedAt = new Map<string, number>();

  function end(a: Active): number {
    if (!HOLDS.has(a.kind)) return a.start + a.life;
    if (a.released === undefined) return a.start + MAX_HOLD;
    return a.released + Math.max(150, a.life - (a.released - a.start));
  }

  /** Force (0..1) et couleur d'un effet sur une LED, à l'instant t (ms depuis son départ). */
  function shade(a: Active, led: Led, t: number, mirrored: boolean): [Rgb, number] {
    const p = clamp01(t / a.life);
    // Le haut-parleur droit en miroir du gauche : un balayage part du centre de la borne ou y revient.
    const u = mirrored ? -led.u : led.u;
    const ang = mirrored ? frac(1 - led.a) : led.a;
    const fade = 1 - smooth((p - 0.55) / 0.45);
    const attack = smooth(t / 60);
    const ring = led.ring;
    // Au cœur de la matrice, l'angle change vite d'une LED à l'autre : les effets en angle s'y fondent en un éclat uni.
    const core = ring ? 1 : smooth((led.r - 0.1) / 0.65);
    const c = a.colors;
    const base = ramp(c, a.tone * 0.17);
    switch (a.effect) {
      case 'ripple':
      case 'implode': {
        // Onde concentrique douce, sa couleur glisse du centre au bord ; une seconde onde suit, plus faible.
        const out = a.effect === 'ripple';
        // Sur l'anneau, l'onde part d'un point du bord et s'étend des deux côtés (ou y revient) ; dans la matrice,
        // du centre au bord. Un effet long envoie une onde toutes les 650 ms.
        const r = ring ? angleGap(ang, a.angle) * 2 : led.r;
        const reach = ring ? 1.4 : 1.7;
        const period = Math.min(a.life, 650);
        const q = (t % period) / period;
        const front = out ? -0.2 + q * reach : reach - 0.2 - q * reach;
        const w = 0.17;
        const f = Math.max(gauss(r - front, w), 0.5 * gauss(r - (front + (out ? -0.45 : 0.45)), w));
        const col = glint(ramp(c, a.tone * 0.17 + r * 0.25), 0.3 * gauss(r - front, w));
        return [col, f * attack * fade];
      }
      case 'comet':
      case 'twin-comet': {
        // Tête claire qui tourne le long du bord, longue traîne en dégradé ; l'intérieur reçoit son reflet.
        const turns = a.effect === 'comet' ? 1.1 : 0.8;
        const head = a.angle + a.dir * p * turns;
        const heads = a.effect === 'comet' ? [head] : [head, head + 0.5];
        const tail = 0.34;
        let best = 0;
        let lag = 1;
        for (const h of heads) {
          const behind = frac(a.dir * (h - ang)); // 0 sur la tête, croît le long de la traîne
          const ahead = 1 - behind; // juste devant la tête
          const trail = behind < tail ? (1 - behind / tail) ** 1.5 : 0;
          const lead = gauss(ahead < 0.5 ? ahead : 1, ring ? 0.025 : 0.05);
          const f = Math.max(trail, lead);
          if (f > best) {
            best = f;
            // Devant la tête, la couleur de la tête : pas de saut de couleur entre la tête et la LED qui la précède.
            lag = trail >= lead ? Math.min(1, behind / tail) : 0;
          }
        }
        const depth = ring ? 1 : 0.12 + 0.88 * smooth((led.r - 0.2) / 0.75);
        const col = glint(ramp(c, a.tone * 0.23 + lag * 0.6), 0.45 * (1 - smooth(lag * 3)));
        return [col, (best * depth + (1 - core) * 0.15) * fade * attack];
      }
      case 'sweep': {
        // Front droit qui traverse l'enceinte (angle tiré), bord doux, traîne en dégradé de couleur.
        const dirAngle = a.angle * 2 * Math.PI;
        const s = u * Math.sin(dirAngle) + led.v * Math.cos(dirAngle); // -1.4 .. 1.4
        const front = -1.6 + p * 3.4;
        const d = front - s;
        const f = d >= 0 ? Math.exp(-d / 0.6) : gauss(d, 0.16);
        const col = glint(ramp(c, (s + 1.5) / 3 + a.tone * 0.1), 0.35 * gauss(d, 0.14));
        return [col, f * fade];
      }
      case 'spiral': {
        // Bras de spirale qui tournent et s'enroulent ; les couleurs de la table d'un bras à l'autre.
        const arms = 3;
        const k = arms * ang + a.dir * (led.r * 1.2 - p * 3.5);
        const d = angleGap(frac(k), 0) * 2; // 0 sur un bras, 1 entre deux
        // Sur la matrice, le creux entre deux bras garde de la lumière : 24 LED de large ne font pas un bras fin sans marche.
        const arm = ring ? gauss(d, 0.3) : 0.3 + 0.7 * gauss(d, 0.5) * (0.4 + 0.6 * smooth(led.r / 0.9));
        const f = arm * core + 0.45 * (1 - core);
        // Au centre de la matrice, l'angle change vite d'une LED à l'autre : les couleurs des bras s'y fondent
        // dans la couleur de base (sans quoi deux voisines y passeraient de l'or au blanc).
        const col = mix(base, ramp(c, k / arms + a.tone * 0.1), core * (ring ? 1 : smooth(led.r / 0.45)));
        return [col, f * fade * attack];
      }
      case 'rays': {
        // Rayons depuis le centre qui tournent lentement, plus clairs au cœur.
        const n = ring ? 6 : 4;
        const d = angleGap(frac(n * ang + a.dir * p * 1.5), 0) * 2;
        const ray = gauss(d, 0.4) * (ring ? 0.9 : 1 - 0.4 * smooth(led.r / 1.4));
        const wide = ring ? 1 : smooth((led.r - 0.1) / 0.65);
        const f = ray * wide + 0.8 * (1 - wide);
        const col = glint(mix(base, ramp(c, ang + a.tone * 0.13), wide), ring ? 0.1 : 0.3 * (1 - wide));
        return [col, f * fade * attack];
      }
      case 'burst': {
        // Éclat plein : cœur presque blanc, bord dans la couleur, puis extinction douce.
        const decay = (1 - p) ** 1.8;
        const col = glint(base, ring ? 0.3 : 0.6 * (1 - smooth(led.r / 1.1)));
        return [col, decay * (ring ? 0.95 : 1 - 0.35 * smooth(led.r / 1.3)) * attack];
      }
      case 'bloom': {
        // Disque qui s'ouvre du centre jusqu'au bord, en dégradé du centre (accent) au bord (principale).
        const radius = smooth(p / 0.6) * (ring ? 1.4 : 1.8);
        const f = ring ? smooth(p / 0.45) : 1 - smooth((led.r - radius) / 0.6 + 0.5);
        const col = glint(ramp(c, a.tone * 0.31 + led.r * 0.3), ring ? 0 : 0.3 * gauss(led.r - radius, 0.16));
        return [col, f * fade];
      }
      case 'twinkle': {
        // Étincelles posées au hasard dans l'enceinte, chacune s'ouvre et s'éteint, en couleurs de la table.
        const slot = Math.floor(t / 60);
        let f = 0;
        let mixR = 0, mixG = 0, mixB = 0, weight = 0;
        for (let k = Math.max(0, slot - 3); k <= slot; k++) {
          const age = (t - k * 60) / 240;
          if (age > 1) continue;
          const life = Math.sin(Math.PI * clamp01(age));
          for (let j = 0; j < 3; j++) {
            const n = k * 3 + j;
            const sa = noise(a.seed, n);
            const sr = Math.sqrt(noise(n, a.seed + 7));
            const dist = ring ? angleGap(ang, sa) * 5 : Math.hypot(u - Math.sin(sa * 2 * Math.PI) * sr, led.v - Math.cos(sa * 2 * Math.PI) * sr);
            const g = gauss(dist, ring ? 0.13 : 0.18) * life;
            f = Math.max(f, g);
            // Couleurs des étincelles mêlées en proportion : deux étincelles voisines se fondent l'une dans l'autre.
            const h = ramp(c, noise(n, 3));
            mixR += h[0] * g; mixG += h[1] * g; mixB += h[2] * g; weight += g;
          }
        }
        const col = mix(weight > 1e-6 ? [mixR / weight, mixG / weight, mixB / weight] : c[0]!, WHITE, 0.1 * f);
        return [col, f * fade];
      }
      case 'spot': {
        // Tache ronde posée au hasard, qui s'ouvre et s'éteint.
        const su = Math.sin(a.angle * 2 * Math.PI) * 0.55, sv = Math.cos(a.angle * 2 * Math.PI) * 0.55;
        const dist = ring ? angleGap(ang, a.angle) * 4 : Math.hypot(u - su, led.v - sv);
        const f = gauss(dist, 0.34 + 0.3 * p) * (1 - p) ** 1.1;
        const col = glint(ramp(c, a.tone * 0.37 + dist * 0.4), 0.4 * gauss(dist, 0.24));
        return [col, f * attack];
      }
      case 'pulse': {
        // Deux battements de tout le haut-parleur, plus forts au bord (anneau) ou au cœur (matrice).
        const beat = Math.sin(Math.PI * clamp01((p * 2.2) % 1)) ** 2;
        const col = ramp(c, a.tone * 0.19 + led.r * 0.3 + p * 0.3);
        return [col, beat * (ring ? 1 : 0.55 + 0.45 * (1 - smooth(led.r / 1.4))) * fade];
      }
      case 'wheel': {
        // Roue de couleurs qui tourne : tout le cercle des couleurs du moment, en dégradé continu.
        const col = mix(base, ramp(c, ang + a.dir * p * 1.6 + led.r * 0.2), core);
        const swell = 0.75 + 0.25 * Math.sin(p * Math.PI * 6 + led.r * 3);
        return [col, swell * fade * attack * (ring ? 1 : 0.6 + 0.4 * smooth(led.r))];
      }
      case 'strobe': {
        // Éclairs : forts, courts, de couleur changeante, puis une lueur qui s'éteint.
        const beat = Math.floor(t / 80);
        const on = t < a.life * 0.55 ? (beat % 2 === 0 ? 1 : 0.08) : 0.5 * (1 - p);
        const col = beat % 3 === 0 ? WHITE : ramp(c, beat * 0.37);
        return [col, on];
      }
    }
  }

  function applies(a: Active, side: 'left' | 'right'): number {
    if (a.side === 'center' || a.side === side) return 1;
    // L'évènement d'un côté passe aussi, plus faible, de l'autre : les deux haut-parleurs vivent ensemble.
    return 0.3;
  }

  return {
    trigger(kind, side, now) {
      const recipe = RECIPES[kind];
      if (!recipe.effects.length) return;
      const key = `${kind}/${side}`;
      const prev = last.get(key);
      last.set(key, now);
      if (prev !== undefined && now - prev < DEBOUNCE) return;
      if (HOLDS.has(kind) && actives.some((a) => a.kind === kind && a.side === side && a.released === undefined)) return;
      // Cohérence : la forme de cet évènement pour cette table ; d'un coup à l'autre, seuls le sens et le départ changent.
      const effect = signature[kind] ?? recipe.effects[0]!;
      actives = actives.filter((a) => now < end(a));
      // Un flipper part du côté où il est : le balayage monte de son coin, la comète part de son bord.
      const sideAngle = side === 'left' ? 0.62 : side === 'right' ? 0.38 : random();
      const angle = effect === 'sweep' && kind === 'flipper' ? 0.5 + (random() - 0.5) * 0.25 : effect === 'comet' && kind === 'flipper' ? sideAngle : random();
      const tone = (hash(`${tableKey}/${kind}/ton`) % 1000) / 1000; // i18n-ignore : clé de hachage
      actives.push({ kind, side, start: now, effect, life: recipe.life, power: recipe.power, colors: eventColors(kind), seed: seed++, tone, dir: random() < 0.5 ? 1 : -1, angle });
      if (actives.length > MAX_ACTIVE) actives.splice(0, actives.length - MAX_ACTIVE);
    },
    release(kind, side, now) {
      for (const a of actives) if (a.kind === kind && a.side === side && HOLDS.has(kind) && a.released === undefined) a.released = now;
    },
    render(side, grid, now) {
      // Horloge de Windows reculée : un effet né plus d'une seconde dans le futur s'efface au lieu de rester allumé.
      actives = actives.filter((a) => now < end(a) && a.start - now <= 1000);
      const leds = layout(grid);
      const out = new Uint8Array(leds.length * 3);
      const mirrored = side === 'right';
      if (!startedAt.has(side)) startedAt.set(side, now);
      const age = now - startedAt.get(side)!;
      // Somme des effets en « écran » (1 - (1 - a)(1 - b)) : les lumières se mêlent en dégradés sans saturer d'un coup.
      for (const led of leds) {
        // Lueur de fond : un dégradé des couleurs de la table qui tourne lentement et respire.
        const ang = mirrored ? frac(1 - led.a) : led.a;
        const amb = ambient * (0.65 + 0.35 * Math.sin(age / 1700 + led.r * 2)) * (grid.height <= 1 ? 1 : 0.5 + 0.5 * smooth(led.r));
        const base = ramp(table, ang + age / 9000);
        // Teinte : moyenne des couleurs pesée par le carré de leur force (l'effet le plus fort donne la
        // couleur) ; éclat : cumul en « écran ». Une somme canal par canal de teintes différentes blanchissait.
        let level = amb;
        let wr = (base[0] / 255) * amb * amb;
        let wg = (base[1] / 255) * amb * amb;
        let wb = (base[2] / 255) * amb * amb;
        for (const a of actives) {
          const k = applies(a, side) * a.power;
          if (k <= 0) continue;
          const [col, f] = shade(a, led, Math.max(0, now - a.start), mirrored);
          const w = clamp01(f) * k;
          if (w <= 0.002) continue;
          const m = Math.max(col[0], col[1], col[2]) / 255;
          level = 1 - (1 - level) * (1 - m * w);
          wr += (col[0] / 255) * w * w;
          wg += (col[1] / 255) * w * w;
          wb += (col[2] / 255) * w * w;
        }
        const top = Math.max(wr, wg, wb);
        // Éclat en courbe CONTRAST : les dégradés creusés, les pics francs, le noir reste noir.
        const scale = top > 0 ? clamp01(level) ** CONTRAST / top : 0;
        out[led.i * 3] = Math.round(clamp01(wr * scale) * 255);
        out[led.i * 3 + 1] = Math.round(clamp01(wg * scale) * 255);
        out[led.i * 3 + 2] = Math.round(clamp01(wb * scale) * 255);
      }
      return out;
    },
  };
}

/** Pour les essais : les formes possibles d'un évènement. */
export function grilleSceneEffects(kind: DofEventKind): readonly GrilleEffect[] {
  return RECIPES[kind].effects;
}
