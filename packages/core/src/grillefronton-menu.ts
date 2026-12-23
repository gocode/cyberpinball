// LED de la Grille du fronton à la roue : une animation par monde de la table, dans sa seule teinte.
//
// Retour d'essai, 22/12/2026, après l'essai v6 : à la roue, une « rosace multicolore arc-en-ciel » qui ne disait rien de
// la table ; il voulait retrouver « des trucs fun, stylés, des scintillements, des flashs, des effets par cercle
// concentrique », les « petites gouttes qui tombent un peu à la Matrix », et adapter l'animation à la thématique
// de la table, comme les fonds FullDMD par thème (fulldmdbackdrop.ts) : « une variété d'animations et en même
// temps une certaine stabilité par thématique ».
//
// Chaque monde a donc sa chorégraphie, celle de son fond FullDMD (app/renderer/fond-fulldmd.js), et elle seule : Circuit,
// les impulsions qui courent sur les pistes, la pluie « à la Matrix » ; Espace, le champ d'étoiles qui jaillit et
// scintille ; Tempête, la brume, les braises et les éclairs ; Abysses, les rayons, les caustiques et les bulles ; Vitesse,
// le tunnel de lumière ; Scène, les projecteurs ; Lumières, les ampoules et l'éventail ; Western, le soleil couchant, la
// chaleur et la poussière ; Sortilège, les filaments et la flamme. Après l'essai v7, le retour d'essai : « pas assez segmenté par
// thème, trop de même effet partout » ; les scintillements et la pluie ne sont plus qu'à leur monde. La table n'y change
// que la vitesse et le tirage, d'une même empreinte. Couleurs : la palette de la roue (grilleMenuPalette), une
// teinte et ses nuances ; le contraste vient de l'intensité (un fond bas, des éclats pleins), jamais d'une autre
// teinte. Les gestes du menu (une table arrive, sa fiche s'ouvre, l'ouverture) passent par-dessus, avec les formes
// de la scène de partie (grillefronton-scene.ts).

import type { DofScenePalette } from './dof-scene';
import type { FullDmdWorld } from './fulldmdbackdrop';
import { createGrilleScene, type GrilleSceneGrid } from './grillefronton-scene';

type Rgb = readonly [number, number, number];

/** Les gestes du menu : une table arrive à la roue, sa fiche s'ouvre, l'ouverture de Cyber Pinball. */
export type GrilleMenuGesture = 'arrive' | 'fiche' | 'intro';

export interface GrilleMenuScene {
  gesture(kind: GrilleMenuGesture, now: number): void;
  /** L'image d'un haut-parleur : 3 octets par LED, comme GrilleScene.render. */
  render(side: 'left' | 'right', grid: GrilleSceneGrid, now: number): Uint8Array;
}

export interface GrilleMenuOptions {
  /** Le monde de la table (backdropWorld) ; absent : Circuit, comme les fonds. */
  world?: FullDmdWorld;
  /** La table : vitesse et tirage propres, stables d'une visite à l'autre. */
  table?: string;
}

const WHITE: Rgb = [255, 255, 255];
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v: number) => {
  const x = clamp01(v);
  return x * x * (3 - 2 * x);
};
const frac = (v: number) => v - Math.floor(v);
const gauss = (d: number, w: number) => Math.exp(-(d * d) / (2 * w * w));
const noise = (a: number, b: number) => frac(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453);
const mix = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const angleGap = (a: number, b: number) => {
  const d = frac(a - b);
  return d > 0.5 ? 1 - d : d;
};

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Une LED du haut-parleur : son rang dans l'image (i), son rang miroir (k : le même pour une LED et sa jumelle de
 * l'autre haut-parleur, qui tirent donc les mêmes étincelles), colonne et ligne, place u, v (-1 à 1, v en haut),
 * rayon, angle (tours, 0 en haut).
 */
interface Spot {
  i: number;
  k: number;
  col: number;
  row: number;
  u: number;
  v: number;
  r: number;
  a: number;
}

function spots(grid: GrilleSceneGrid, mirrored: boolean): Spot[] {
  const out: Spot[] = [];
  const ring = grid.height <= 1;
  for (let i = 0; i < grid.width * grid.height; i++) {
    if (ring) {
      // Anneau : la LED k à la place k / n, 0 en haut, sens horaire ; à droite, en miroir.
      const a = mirrored ? frac(1 - i / grid.width) : i / grid.width;
      out.push({ i, k: mirrored ? (grid.width - i) % grid.width : i, col: i, row: 0, u: Math.sin(a * 2 * Math.PI), v: Math.cos(a * 2 * Math.PI), r: 1, a });
    } else {
      const col = i % grid.width;
      const row = Math.floor(i / grid.width);
      const mc = mirrored ? grid.width - 1 - col : col;
      const x = ((col + 0.5) / grid.width) * 2 - 1;
      const u = mirrored ? -x : x;
      const v = 1 - ((row + 0.5) / grid.height) * 2;
      out.push({ i, k: row * grid.width + mc, col: mc, row, u, v, r: Math.hypot(u, v), a: frac(Math.atan2(u, v) / (2 * Math.PI)) });
    }
  }
  return out;
}

/**
 * Étincelle d'une LED : `rate` éclats par seconde et par LED, montée brève, extinction douce. Tirage propre à la
 * LED (son rang miroir) et à la table (seed) : les deux haut-parleurs scintillent en miroir l'un de l'autre.
 */
function sparkle(i: number, t: number, rate: number, seed: number, life = 0.45): number {
  const slot = 0.9;
  const x = t / slot + noise(i, seed);
  const n = Math.floor(x);
  if (noise(i * 7.13 + n * 0.37, seed + 3) >= rate * slot) return 0;
  const start = noise(i + n * 1.7, seed + 5) * (1 - life / slot);
  const p = (frac(x) - start) / (life / slot);
  if (p < 0 || p > 1) return 0;
  return p < 0.12 ? p / 0.12 : (1 - p) ** 2;
}

/** Profil d'une goutte qui tombe : tête vive (d = 0) et traîne qui s'éteint derrière elle (d > 0, en LED). */
function drop(d: number, trail: number): [number, number] {
  if (d < -1.2) return [0, 0];
  const head = gauss(d, 0.55);
  const tail = d > 0 && d < trail ? Math.exp((-3 * d) / trail) * smooth(d / 0.8) : 0;
  return [head, tail];
}

/** Pluie de LED : par colonne (matrice) ou par voie le long des deux moitiés de l'anneau, du haut vers le bas. */
function rain(s: Spot, grid: GrilleSceneGrid, t: number, o: { speed: number; trail: number; density: number; seed: number; up?: boolean }): [number, number] {
  const ring = grid.height <= 1;
  if (ring) {
    // 0 en haut, 1 en bas, la même chose des deux côtés de l'anneau ; trois voies par moitié.
    const along = s.a <= 0.5 ? s.a * 2 : (1 - s.a) * 2;
    const half = s.a <= 0.5 ? 0 : 1;
    const span = grid.width / 2;
    let head = 0;
    let tail = 0;
    for (let k = 0; k < 3; k++) {
      const period = ((span + o.trail) / o.speed) * (0.75 + 0.5 * noise(k + half * 3, o.seed));
      const x = t / period + noise(k * 3.1 + half, o.seed + 1);
      if (noise(Math.floor(x) + k * 11 + half * 5, o.seed + 2) > o.density) continue;
      const pos = frac(x) * (span + o.trail + 2) - 1;
      const at = (o.up ? 1 - along : along) * span;
      const [h, tl] = drop(pos - at, o.trail);
      head = Math.max(head, h);
      tail = Math.max(tail, tl);
    }
    return [head, tail];
  }
  const period = ((grid.height + o.trail) / o.speed) * (0.7 + 0.6 * noise(s.col, o.seed));
  const x = t / period + noise(s.col * 1.3, o.seed + 1);
  if (noise(Math.floor(x) + s.col * 17, o.seed + 2) > o.density) return [0, 0];
  const pos = frac(x) * (grid.height + o.trail + 2) - 1;
  const row = o.up ? grid.height - 1 - s.row : s.row;
  return drop(pos - row, o.trail);
}

/** Éclair : un ou deux coups par fenêtre de quelques secondes, deux à trois battements, une branche plus vive. */
function lightning(s: Spot, ring: boolean, t: number, seed: number): number {
  const slot = 3.4;
  const n = Math.floor(t / slot);
  if (noise(n, seed) > 0.8) return 0;
  const start = noise(n, seed + 1) * (slot - 0.8);
  const lt = t - n * slot - start;
  if (lt < 0 || lt > 0.75) return 0;
  const env = Math.max(gauss(lt - 0.03, 0.025), 0.8 * gauss(lt - 0.15, 0.03), 0.55 * Math.exp(-(lt - 0.24) * 7) * smooth((lt - 0.2) / 0.04));
  // Les deux haut-parleurs en miroir : un coup sur deux plus fort.
  const here = noise(n, seed + 2) < 0.5 ? 1 : 0.6;
  if (ring) return env * here * (0.55 + 0.45 * noise(s.k, n));
  // Branche : une ligne brisée du haut vers le bas, douce de part et d'autre.
  const k = (1 - s.v) * 3;
  const j = Math.floor(k);
  const x0 = (noise(n, seed + j * 3) - 0.5) * 0.9;
  const x1 = (noise(n, seed + (j + 1) * 3) - 0.5) * 0.9;
  const branch = gauss(s.u - (x0 + (x1 - x0) * smooth(k - j)), 0.22);
  return env * here * (0.3 + 0.7 * branch);
}

/** Comète sur le bord : tête à l'angle `head` (tours), traîne derrière elle dans le sens `dir`. */
function edgeComet(s: Spot, ring: boolean, head: number, dir: number, length: number): number {
  const behind = frac((head - s.a) * dir);
  const tail = behind < length ? (1 - behind / length) ** 2 : 0;
  const tip = gauss(angleGap(s.a, head), 0.012);
  const w = Math.max(tip, tail * 0.8);
  return ring ? w : w * gauss(s.r - 0.95, 0.16);
}

/** Points qui filent du centre vers le bord (matrice), plus gros et plus vifs en s'éloignant. */
function warp(s: Spot, t: number, speed: number, seed: number): number {
  let w = 0;
  for (let k = 0; k < 9; k++) {
    const x = t * speed + noise(k, seed);
    const n = Math.floor(x);
    const theta = noise(k + n * 0.73, seed + 1) * 2 * Math.PI;
    const d = frac(x) ** 1.6 * 1.45;
    const du = s.u - Math.sin(theta) * d;
    const dv = s.v - Math.cos(theta) * d;
    w = Math.max(w, gauss(Math.hypot(du, dv), 0.07 + d * 0.06) * smooth(d / 0.25));
  }
  return w;
}

/** Bruit lisse (valeur interpolée) : une flamme, une brume, un balancement sans à-coup. */
function vnoise(x: number, seed: number): number {
  const n = Math.floor(x);
  return noise(n, seed) + (noise(n + 1, seed) - noise(n, seed)) * smooth(x - n);
}

/** Anneaux qui convergent du bord vers le centre (le tunnel de Vitesse) ; sur l'anneau, du bas vers le haut. */
function tunnel(s: Spot, ring: boolean, t: number, period: number, width: number): number {
  const r = ring ? 1 - angleGap(s.a, 0) * 2 : s.r;
  let w = 0;
  for (let j = 0; j < 3; j++) {
    const radius = 1.45 * (1 - frac(t / period + j / 3));
    w = Math.max(w, gauss(r - radius, width) * smooth(radius / 0.35));
  }
  return w;
}

/** Caustiques : le réseau de lumière qui danse au fond de l'eau. */
function caustic(u: number, v: number, t: number): number {
  const c = (Math.sin(u * 4.1 + t * 0.9) + Math.sin(v * 3.6 - t * 0.7) + Math.sin((u + v) * 2.7 + t * 1.2)) / 3;
  return Math.abs(c) ** 1.6;
}

/** Faisceau d'un projecteur posé en (ox, oy), orienté vers `angle` (radians, 0 vers le haut) : clair au pied. */
function beam(s: Spot, ox: number, oy: number, angle: number, width: number): number {
  const du = s.u - ox;
  const dv = s.v - oy;
  const d = Math.hypot(du, dv);
  const off = Math.atan2(du, dv) - angle;
  const gap = Math.atan2(Math.sin(off), Math.cos(off));
  return gauss(gap, width) * (1 - smooth((d - 1.2) / 1.6));
}

/** Poussière qui dérive de gauche à droite (vers l'extérieur sur l'anneau) : grains doux, lents. */
function dust(s: Spot, ring: boolean, t: number, seed: number): number {
  let w = 0;
  for (let k = 0; k < 6; k++) {
    const x = t * (0.07 + 0.05 * noise(k, seed)) + noise(k, seed + 1);
    const n = Math.floor(x);
    if (ring) {
      const a = frac(noise(k + n, seed + 2) + frac(x) * 0.3);
      w = Math.max(w, gauss(angleGap(s.a, a), 0.02) * Math.sin(frac(x) * Math.PI));
    } else {
      const pu = -1.3 + frac(x) * 2.6;
      const pv = -0.9 + noise(k + n * 3, seed + 2) * 1.4 + 0.12 * Math.sin(t * 0.8 + k);
      w = Math.max(w, gauss(Math.hypot(s.u - pu, s.v - pv), 0.12) * Math.sin(frac(x) * Math.PI));
    }
  }
  return w;
}

type Paint = (rgb: Rgb, w: number) => void;

/** Ce qu'un monde peint sur une LED, à l'instant t (secondes depuis l'arrivée de la table). */
type WorldPainter = (s: Spot, ctx: { grid: GrilleSceneGrid; ring: boolean; t: number; seed: number; pace: number; p: DofScenePalette; deep: Rgb; glow: Rgb }, paint: Paint) => void;

/**
 * Un monde, une signature, celle de son fond FullDMD (app/renderer/fond-fulldmd.js), et aucun effet emprunté aux
 * autres : les scintillements sont à l'Espace, la pluie de LED au Circuit (retour d'essai, 22/12/2026, essai v7 : « trop de
 * même effet partout »).
 */
const WORLDS: Readonly<Record<FullDmdWorld, WorldPainter>> = {
  // Circuit : des pistes de circuit imprimé et les impulsions qui y courent vers le DMD, la pluie « à la Matrix ».
  circuit: (s, c, paint) => {
    const trace = c.ring ? 0 : s.col % 2 === 0 ? 0.08 : 0;
    paint(c.deep, 0.14 + trace);
    const [head, tail] = rain(s, c.grid, c.t, { speed: 10 * c.pace, trail: c.ring ? 10 : 7, density: 0.9, seed: c.seed });
    paint(c.p.primary, Math.min(1, tail * 1.2));
    paint(c.p.accent, head);
  },
  // Espace : on file dans un champ d'étoiles qui jaillit du centre, la nébuleuse derrière, les étoiles qui scintillent.
  espace: (s, c, paint) => {
    paint(c.deep, 0.1 + 0.1 * gauss(s.u + 0.4 * Math.sin(c.t * 0.13), 0.7) * gauss(s.v - 0.3 * Math.cos(c.t * 0.11), 0.8));
    paint(c.glow, sparkle(s.k, c.t, 0.22, c.seed, 0.8));
    if (c.ring) {
      const slot = 4.2 / c.pace;
      const n = Math.floor(c.t / slot);
      const lt = c.t / slot - n;
      if (noise(n, c.seed) < 0.7 && lt < 0.4) paint(c.p.accent, edgeComet(s, true, frac(noise(n, c.seed + 4) + (lt / 0.4) * 0.6), 1, 0.12) * Math.sin((lt / 0.4) * Math.PI));
    } else {
      const w = warp(s, c.t, 0.55 * c.pace, c.seed);
      paint(c.p.accent, w);
    }
  },
  // Tempête : la brume qui roule, les braises qui montent, et les éclairs francs. Pas de pluie : elle est au Circuit.
  tempete: (s, c, paint) => {
    const mist = 0.5 + 0.5 * Math.sin(s.u * 2.3 - c.t * 0.7 * c.pace + Math.sin(s.v * 1.7 + c.t * 0.4));
    paint(c.deep, 0.08 + 0.14 * mist);
    // Les braises, sur la matrice seulement : sur l'anneau, des points qui courent rappelleraient le Circuit.
    if (!c.ring) {
      const [ember] = rain(s, c.grid, c.t, { speed: 2.6 * c.pace, trail: 0.6, density: 0.4, seed: c.seed, up: true });
      paint(c.p.secondary, ember * (0.55 + 0.45 * vnoise(c.t * 6 + s.k, c.seed + 7)));
    } else {
      // Sur l'anneau, l'orage dans les nuages : un pan de l'anneau s'allume de l'intérieur et vacille, ailleurs à chaque fois.
      const slot = 1.6 / c.pace;
      const n = Math.floor(c.t / slot);
      const lt = (c.t - n * slot) / slot;
      const flick = lt < 0.35 ? Math.exp(-lt * 9) * (0.6 + 0.4 * Math.sin(lt * 90)) : 0;
      paint(c.p.accent, gauss(angleGap(s.a, noise(n, c.seed + 9)), 0.07) * clamp01(flick * 1.4));
    }
    paint(mix(c.p.accent, WHITE, 0.5), lightning(s, c.ring, c.t, c.seed));
  },
  // Abysses : les rayons qui descendent de la surface, les caustiques qui dansent, les bulles qui montent.
  abysses: (s, c, paint) => {
    const t = c.t * c.pace;
    if (c.ring) {
      paint(c.deep, 0.12 + 0.2 * caustic(Math.sin(s.a * 2 * Math.PI) * 1.5, s.v * 1.5, t));
      // Sur l'anneau, les reflets de la surface : la lumière glisse lentement par le haut.
      paint(c.p.primary, caustic(Math.sin(s.a * 2 * Math.PI) * 3, s.v * 3, t * 2.6) * smooth((s.v + 0.8) / 1.4));
    } else {
      paint(c.deep, 0.12 + 0.32 * caustic(s.u * 1.4, s.v * 1.4, t) * (0.4 + 0.6 * (1 - s.v) / 2));
      const shaft = Math.max(gauss(frac((s.u + s.v * 0.35) * 0.9 - t * 0.05) - 0.5, 0.09), 0.7 * gauss(frac((s.u + s.v * 0.35) * 0.9 + 0.43 - t * 0.04) - 0.5, 0.07));
      paint(c.p.primary, shaft * smooth((s.v + 1.2) / 2.2) * 0.75);
    }
    if (!c.ring) {
      const [bubble] = rain(s, c.grid, c.t, { speed: 4 * c.pace, trail: 0.4, density: 0.4, seed: c.seed, up: true });
      paint(c.p.accent, bubble);
    }
  },
  // Vitesse : le tunnel de lumière qui file vers le DMD (des anneaux qui se resserrent), des comètes sur l'anneau.
  vitesse: (s, c, paint) => {
    paint(c.deep, 0.1 + 0.06 * Math.sin(c.t * 2.4 - s.r * 4));
    if (c.ring) {
      paint(c.p.primary, edgeComet(s, true, frac(c.t * 0.9 * c.pace), 1, 0.3));
      paint(c.p.accent, edgeComet(s, true, frac(0.5 - c.t * 1.3 * c.pace), -1, 0.18));
    } else {
      const w = tunnel(s, false, c.t, 0.9 / c.pace, 0.11);
      paint(c.p.primary, w);
      // Les lignes de fuite : huit rayons qui tournent lentement, plus vifs au bord.
      paint(c.p.accent, gauss(frac(s.a * 8 + c.t * 0.1) - 0.5, 0.1) * smooth((s.r - 0.45) / 0.6) * 0.6);
    }
  },
  // Scène : les projecteurs qui balaient la fumée depuis le bas, un battement sourd dans la fumée.
  scene: (s, c, paint) => {
    const beat = frac((c.t * 2 * c.pace) / 1);
    paint(c.deep, 0.1 + 0.08 * Math.exp(-beat * 5) + 0.05 * Math.sin(s.u * 2 + c.t * 0.5));
    if (c.ring) {
      paint(c.p.primary, edgeComet(s, true, frac(0.5 + 0.28 * Math.sin(c.t * 0.9 * c.pace)), 1, 0.06) * 0.9 + 0.5 * gauss(angleGap(s.a, frac(0.5 + 0.28 * Math.sin(c.t * 0.9 * c.pace))), 0.06));
      paint(c.p.accent, gauss(angleGap(s.a, frac(0.5 - 0.3 * Math.sin(c.t * 0.7 * c.pace + 1.3))), 0.06));
    } else {
      paint(c.p.primary, beam(s, -0.85, -1.15, 0.55 * Math.sin(c.t * 0.8 * c.pace), 0.16));
      paint(c.p.accent, beam(s, 0.85, -1.15, 0.6 * Math.sin(c.t * 0.65 * c.pace + 2), 0.14));
    }
  },
  // Lumières : les ampoules qui courent sur le bord comme une enseigne, l'éventail de rayons au milieu.
  lumieres: (s, c, paint) => {
    paint(c.deep, 0.12);
    const n = c.ring ? c.grid.width : 32;
    const pos = s.a * n + c.t * 7 * c.pace;
    const bulb = gauss(frac(pos / 4) - 0.5, 0.13);
    const odd = Math.floor(pos / 4) % 2 === 0;
    const edge = c.ring ? 1 : gauss(s.r - 0.95, 0.15);
    paint(odd ? c.p.primary : c.p.accent, bulb * edge);
    if (!c.ring) {
      const fan = Math.atan2(s.u, s.v + 1.3) / Math.PI;
      const ray = gauss(frac(fan * 7 + c.t * 0.12 * c.pace) - 0.5, 0.12);
      paint(c.p.secondary, ray * (1 - edge) * 0.7);
    }
  },
  // Western : le soleil couchant qui chauffe le bas, la chaleur qui ondule, la poussière qui passe.
  western: (s, c, paint) => {
    const low = c.ring ? (1 - s.v) / 2 : smooth((0.6 - s.v) / 1.6);
    const shimmer = c.ring ? 0 : 0.12 * Math.sin(s.v * 9 + c.t * 3 * c.pace);
    paint(c.deep, 0.08 + 0.34 * low * (0.88 + 0.12 * Math.sin(c.t * 0.7)));
    if (!c.ring) paint(c.p.primary, gauss(Math.hypot(s.u + shimmer, s.v + 0.85), 0.45) * (0.75 + 0.25 * Math.sin(c.t * 0.5)));
    else paint(c.p.primary, gauss(angleGap(s.a, 0.5), 0.12) * (0.75 + 0.25 * Math.sin(c.t * 0.5)));
    // La chaleur qui monte du sol en lignes ondulantes, au-dessus du soleil.
    if (!c.ring) paint(c.p.secondary, gauss(frac(s.v * 2.5 + 0.2 * Math.sin(s.u * 5 + c.t * 2) - c.t * 0.5 * c.pace) - 0.5, 0.09) * low * 0.7);
    paint(c.glow, dust(s, c.ring, c.t * c.pace, c.seed) * 0.8);
  },
  // Sortilège : des filaments de lumière qui ondulent comme une fumée enchantée, et la flamme magique au bord.
  sortilege: (s, c, paint) => {
    paint(c.deep, 0.1);
    const t = c.t * c.pace;
    if (c.ring) {
      const flame = vnoise(s.a * 10 + t * 0.8, c.seed) * vnoise(t * 3 + s.k * 0.7, c.seed + 3);
      paint(c.p.primary, 0.25 + 0.75 * flame);
      paint(c.p.accent, gauss(Math.sin(s.a * 2 * Math.PI * 2 + t * 1.1), 0.25) * 0.6);
    } else {
      let fil = 0;
      for (let j = 0; j < 3; j++) {
        const y = 0.55 * Math.sin(s.u * 2.2 + t * 0.9 + j * 2.1) * Math.cos(t * 0.3 + j);
        fil = Math.max(fil, gauss(s.v - y, 0.12) * (0.6 + 0.4 * Math.sin(t * 0.7 + j)));
      }
      paint(c.p.accent, fil);
      const tongue = vnoise(s.a * 12 - t * 0.6, c.seed) * vnoise(t * 2.5 + s.a * 5, c.seed + 3);
      paint(c.p.primary, gauss(s.r - 0.98, 0.16) * (0.3 + 0.7 * tongue));
    }
  },
};

/** Vitesse propre à la table, de 0,85 à 1,15 : la même table bouge toujours de la même façon. */
function paceOf(table: string): number {
  return 0.85 + ((hash(`${table}/allure`) % 1000) / 1000) * 0.3;
}

export function createGrilleMenuScene(palette: DofScenePalette, options: GrilleMenuOptions = {}): GrilleMenuScene {
  const world = WORLDS[options.world ?? 'circuit'];
  const table = options.table ?? 'menu';
  const seed = (hash(table) % 997) + 1;
  const pace = paceOf(table);
  // Le fond : la teinte de la table, profonde ; l'éclat des étincelles : sa nuance claire.
  const deep = mix(palette.primary, [0, 0, 0], 0.15);
  const glow = mix(palette.accent, WHITE, 0.25);
  const gestures = createGrilleScene(palette, { table, ambient: 0, effects: { 'ball-start': 'bloom', target: 'ripple', 'game-start': 'bloom' } });
  let born: number | undefined;
  const layouts = new Map<string, Spot[]>();
  return {
    gesture(kind, now) {
      born ??= now;
      gestures.trigger(kind === 'arrive' ? 'ball-start' : kind === 'fiche' ? 'target' : 'game-start', 'center', now);
    },
    render(side, grid, now) {
      born ??= now;
      const t = (now - born) / 1000;
      const key = `${side}/${grid.width}x${grid.height}`;
      let list = layouts.get(key);
      if (!list) layouts.set(key, (list = spots(grid, side === 'right')));
      const ring = grid.height <= 1;
      const ctx = { grid, ring, t, seed, pace, p: palette, deep, glow };
      const over = gestures.render(side, grid, now);
      const out = new Uint8Array(list.length * 3);
      for (const s of list) {
        // Comme la scène de partie : la teinte suit l'apport le plus fort (moyenne pesée par le carré des forces),
        // l'éclat cumule en « écran ».
        let level = 0;
        let wr = 0;
        let wg = 0;
        let wb = 0;
        world(s, ctx, (rgb, w) => {
          const f = clamp01(w);
          if (f <= 0.002) return;
          const m = Math.max(rgb[0], rgb[1], rgb[2]) / 255;
          level = 1 - (1 - level) * (1 - m * f);
          wr += (rgb[0] / 255) * f * f;
          wg += (rgb[1] / 255) * f * f;
          wb += (rgb[2] / 255) * f * f;
        });
        const top = Math.max(wr, wg, wb);
        const scale = top > 0 ? clamp01(level) ** 0.8 / top : 0;
        for (let ch = 0; ch < 3; ch++) {
          const mine = clamp01((ch === 0 ? wr : ch === 1 ? wg : wb) * scale) * 255;
          const g = over[s.i * 3 + ch]!;
          // Le geste du menu par-dessus, en « écran » : il éclaire sans éteindre l'animation dessous.
          out[s.i * 3 + ch] = Math.round(255 - ((255 - mine) * (255 - g)) / 255);
        }
      }
      return out;
    },
  };
}
