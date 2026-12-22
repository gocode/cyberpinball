// Matrice de LED derrière le plateau (backboard) traitée comme un petit écran, hors partie : le logo de la
// table choisie à la roue, réduit à la taille de la matrice, ou son titre qui défile quand l'image ne se
// lit pas à cette taille. Rendu pur : une image décodée en entrée, des octets rouge-vert-bleu par LED en
// sortie (par la géométrie de la bande, ledXY : une matrice en serpentin ou en plusieurs dalles se
// traite comme une autre). Aucun port, aucun fichier, aucune horloge cachée.
//
// Les images sont en RVB d'écran (sRVB) : comme l'ambiance, la composition se fait avant le gamma 2,
// appliqué une fois à la fin, avec la luminosité réglée en plafond (led-luminosite.ts).

import { ledDitherByte, ledLevelGain } from './led-luminosite';
import { ledXY, type LedGrid } from './led-live';

type Rgb = [number, number, number];

/** Image décodée : 4 octets par pixel (rouge, vert, bleu, opacité), la ligne du haut d'abord. */
export interface BackboardImage {
  width: number;
  height: number;
  data: ArrayLike<number>;
  /** Les couleurs sont déjà multipliées par l'opacité (Electron `toBitmap`) : à poser sur le noir telles quelles. */
  premultiplied?: boolean;
}

/** Image de la matrice : 3 octets par pixel, la ligne du haut d'abord (0 : en haut à gauche). */
export interface MatrixPixels {
  width: number;
  height: number;
  data: Uint8Array;
}

// ---------------------------------------------------------------------------
// Image -> pixels de la matrice
// ---------------------------------------------------------------------------

const toLinear = (v: number) => v ** 2.2;
const fromLinear = (v: number) => Math.max(0, v) ** (1 / 2.2);

/** Sous ce niveau (0 à 1), un pixel est du fond : il reste éteint. */
const BLACK_POINT = 0.07;
/** Gain maximal du relèvement du contraste. */
const MAX_GAIN = 5;

export interface FittedImage {
  pixels: MatrixPixels;
  /** Le logo se lit à cette taille ; sinon le titre défile à sa place. */
  readable: boolean;
}

/**
 * Image réduite à `width` x `height` LED : posée sur le noir, fond uni opaque retiré, marges coupées,
 * rééchantillonnée par moyenne de surface en lumière linéaire (un trait fin garde son éclat), centrée sans
 * déformation, contraste relevé, fond noir éteint. `readable` dit si le résultat se lit.
 */
export function fitImageToMatrix(image: BackboardImage, width: number, height: number): FittedImage {
  const out: MatrixPixels = { width, height, data: new Uint8Array(width * height * 3) };
  const iw = Math.floor(image.width);
  const ih = Math.floor(image.height);
  if (width < 2 || height < 2 || iw < 1 || ih < 1 || image.data.length < iw * ih * 4) return { pixels: out, readable: false };
  const d = image.data;
  const lin = new Float32Array(iw * ih * 3);
  // Fond uni opaque (aux quatre coins) : on garde l'écart au fond, pas le fond.
  const corner = (x: number, y: number) => {
    const o = (y * iw + x) * 4;
    return { c: [d[o]! / 255, d[o + 1]! / 255, d[o + 2]! / 255] as Rgb, a: d[o + 3]! / 255 };
  };
  const cs = [corner(0, 0), corner(iw - 1, 0), corner(0, ih - 1), corner(iw - 1, ih - 1)];
  const spread = Math.max(...[0, 1, 2].map((ch) => Math.max(...cs.map((c) => c.c[ch]!)) - Math.min(...cs.map((c) => c.c[ch]!))));
  const bg: Rgb | undefined = cs.every((c) => c.a > 0.9) && spread < 0.1 ? ([0, 1, 2].map((ch) => cs.reduce((s, c) => s + c.c[ch]!, 0) / 4) as Rgb) : undefined;
  const bgLum = bg ? 0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2] : 0;
  let x0 = iw;
  let x1 = -1;
  let y0 = ih;
  let y1 = -1;
  for (let y = 0; y < ih; y++) {
    for (let x = 0; x < iw; x++) {
      const o = (y * iw + x) * 4;
      const a = d[o + 3]! / 255;
      let c: Rgb = image.premultiplied ? [d[o]! / 255, d[o + 1]! / 255, d[o + 2]! / 255] : [(d[o]! / 255) * a, (d[o + 1]! / 255) * a, (d[o + 2]! / 255) * a];
      // Fond clair uni (une photo, un logo sur blanc) : l'écart au fond fait l'opacité, la couleur reste celle du dessin.
      if (bg && bgLum > 0.04) {
        const dist = Math.max(Math.abs(c[0] - bg[0]), Math.abs(c[1] - bg[1]), Math.abs(c[2] - bg[2]));
        const keep = Math.min(1, dist / 0.3);
        c = [c[0] * keep, c[1] * keep, c[2] * keep];
      }
      const k = (y * iw + x) * 3;
      lin[k] = toLinear(c[0]);
      lin[k + 1] = toLinear(c[1]);
      lin[k + 2] = toLinear(c[2]);
      if (Math.max(c[0], c[1], c[2]) > 0.12) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < x0 || y1 < y0) return { pixels: out, readable: false };
  const cw = x1 - x0 + 1;
  const ch = y1 - y0 + 1;
  // Un point perdu dans une grande image n'est pas un logo : agrandi, il remplirait la matrice.
  if (Math.min(cw, ch) < 3 || (cw * ch) / (iw * ih) < 0.001) return { pixels: out, readable: false };
  // Un pixel de la matrice n'est pas carré pour l'œil de la même façon qu'à l'écran : on garde la forme, centrée.
  const scale = Math.min(width / cw, height / ch);
  const tw = Math.max(1, Math.min(width, Math.round(cw * scale)));
  const th = Math.max(1, Math.min(height, Math.round(ch * scale)));
  const ox = Math.floor((width - tw) / 2);
  const oy = Math.floor((height - th) / 2);
  const sx = cw / tw;
  const sy = ch / th;
  const level = new Float32Array(tw * th * 3);
  for (let ty = 0; ty < th; ty++) {
    for (let tx = 0; tx < tw; tx++) {
      // Boîte source de ce pixel ; plus petite qu'un pixel (agrandissement), elle s'élargit à un pixel, centrée.
      let bx0 = x0 + tx * sx;
      let bx1 = bx0 + sx;
      let by0 = y0 + ty * sy;
      let by1 = by0 + sy;
      if (bx1 - bx0 < 1) {
        const m = (bx0 + bx1) / 2;
        bx0 = m - 0.5;
        bx1 = m + 0.5;
      }
      if (by1 - by0 < 1) {
        const m = (by0 + by1) / 2;
        by0 = m - 0.5;
        by1 = m + 0.5;
      }
      let r = 0;
      let g = 0;
      let b = 0;
      let wsum = 0;
      for (let y = Math.max(0, Math.floor(by0)); y < Math.min(ih, Math.ceil(by1)); y++) {
        const wy = Math.min(by1, y + 1) - Math.max(by0, y);
        for (let x = Math.max(0, Math.floor(bx0)); x < Math.min(iw, Math.ceil(bx1)); x++) {
          const w = wy * (Math.min(bx1, x + 1) - Math.max(bx0, x));
          const k = (y * iw + x) * 3;
          r += lin[k]! * w;
          g += lin[k + 1]! * w;
          b += lin[k + 2]! * w;
          wsum += w;
        }
      }
      const k = (ty * tw + tx) * 3;
      if (wsum > 0) {
        level[k] = fromLinear(r / wsum);
        level[k + 1] = fromLinear(g / wsum);
        level[k + 2] = fromLinear(b / wsum);
      }
    }
  }
  // Contraste : le plus clair (99e centile) monte à 1 (gain borné), le fond sous le point noir reste éteint.
  const lums: number[] = [];
  for (let i = 0; i < tw * th; i++) lums.push(Math.max(level[i * 3]!, level[i * 3 + 1]!, level[i * 3 + 2]!));
  const sorted = [...lums].sort((a, b) => a - b);
  const top = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))]! || 1;
  const gain = Math.min(MAX_GAIN, 1 / Math.max(0.15, top - BLACK_POINT));
  // Le contraste se juge sur la luminance (un rouge franc sur un blanc se distingue) ; le gain, sur le canal le plus fort.
  const lumas: number[] = [];
  for (let i = 0; i < tw * th; i++) lumas.push(0.2126 * level[i * 3]! + 0.7152 * level[i * 3 + 1]! + 0.0722 * level[i * 3 + 2]!);
  let lit = 0;
  for (let ty = 0; ty < th; ty++) {
    for (let tx = 0; tx < tw; tx++) {
      const i = ty * tw + tx;
      const m = lums[i]!;
      if (m < BLACK_POINT) continue;
      const mapped = Math.min(1, (m - BLACK_POINT) * gain);
      const f = mapped / m;
      const o = ((oy + ty) * width + ox + tx) * 3;
      out.data[o] = Math.round(255 * Math.min(1, level[i * 3]! * f));
      out.data[o + 1] = Math.round(255 * Math.min(1, level[i * 3 + 1]! * f));
      out.data[o + 2] = Math.round(255 * Math.min(1, level[i * 3 + 2]! * f));
      if (mapped > 0.35) lit++;
    }
  }
  // Se lit : assez de pixels allumés, pas un aplat, et un vrai écart entre le clair et le sombre du dessin.
  const area = tw * th;
  const byLuma = [...lumas].sort((a, b) => a - b);
  const p10 = byLuma[Math.floor(byLuma.length * 0.1)]!;
  const p90 = byLuma[Math.min(byLuma.length - 1, Math.floor(byLuma.length * 0.9))]!;
  const readable = lit >= 6 && lit / area >= 0.06 && p90 - p10 >= 0.18 && Math.min(tw, th) >= 3;
  return { pixels: out, readable };
}

// ---------------------------------------------------------------------------
// Texte en pixels (police 5 x 7 intégrée)
// ---------------------------------------------------------------------------

const GLYPHS: Record<string, string> = {
  A: '.###. #...# #...# ##### #...# #...# #...#',
  B: '####. #...# #...# ####. #...# #...# ####.',
  C: '.###. #...# #.... #.... #.... #...# .###.',
  D: '####. #...# #...# #...# #...# #...# ####.',
  E: '##### #.... #.... ####. #.... #.... #####',
  F: '##### #.... #.... ####. #.... #.... #....',
  G: '.###. #...# #.... #.### #...# #...# .###.',
  H: '#...# #...# #...# ##### #...# #...# #...#',
  I: '.###. ..#.. ..#.. ..#.. ..#.. ..#.. .###.',
  J: '..### ...#. ...#. ...#. ...#. #..#. .##..',
  K: '#...# #..#. #.#.. ##... #.#.. #..#. #...#',
  L: '#.... #.... #.... #.... #.... #.... #####',
  M: '#...# ##.## #.#.# #.#.# #...# #...# #...#',
  N: '#...# ##..# #.#.# #..## #...# #...# #...#',
  O: '.###. #...# #...# #...# #...# #...# .###.',
  P: '####. #...# #...# ####. #.... #.... #....',
  Q: '.###. #...# #...# #...# #.#.# #..#. .##.#',
  R: '####. #...# #...# ####. #.#.. #..#. #...#',
  S: '.#### #.... #.... .###. ....# ....# ####.',
  T: '##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..',
  U: '#...# #...# #...# #...# #...# #...# .###.',
  V: '#...# #...# #...# #...# #...# .#.#. ..#..',
  W: '#...# #...# #...# #.#.# #.#.# ##.## #...#',
  X: '#...# #...# .#.#. ..#.. .#.#. #...# #...#',
  Y: '#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..',
  Z: '##### ....# ...#. ..#.. .#... #.... #####',
  '0': '.###. #...# #..## #.#.# ##..# #...# .###.',
  '1': '..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.',
  '2': '.###. #...# ....# ...#. ..#.. .#... #####',
  '3': '####. ....# ....# .###. ....# ....# ####.',
  '4': '...#. ..##. .#.#. #..#. ##### ...#. ...#.',
  '5': '##### #.... ####. ....# ....# #...# .###.',
  '6': '..##. .#... #.... ####. #...# #...# .###.',
  '7': '##### ....# ...#. ..#.. .#... .#... .#...',
  '8': '.###. #...# #...# .###. #...# #...# .###.',
  '9': '.###. #...# #...# .#### ....# ...#. .##..',
  '.': '..... ..... ..... ..... ..... .##.. .##..',
  ',': '..... ..... ..... ..... .##.. ..#.. .#...',
  '!': '..#.. ..#.. ..#.. ..#.. ..#.. ..... ..#..',
  '?': '.###. #...# ....# ...#. ..#.. ..... ..#..',
  '-': '..... ..... ..... .###. ..... ..... .....',
  "'": '..#.. ..#.. .#... ..... ..... ..... .....',
  ':': '..... ..#.. ..... ..... ..... ..#.. .....',
  '&': '.##.. #..#. #.#.. .#... #.#.# #..#. .##.#',
  '(': '...#. ..#.. .#... .#... .#... ..#.. ...#.',
  ')': '.#... ..#.. ...#. ...#. ...#. ..#.. .#...',
  '/': '....# ....# ...#. ..#.. .#... #.... #....',
  '+': '..... ..#.. ..#.. ##### ..#.. ..#.. .....',
  _: '..... ..... ..... ..... ..... ..... #####',
};

const GLYPH_ROWS = 7;
const GLYPH_COLS = 5;
const SPACE_COLS = 3;
const FALLBACK = GLYPHS['?']!;

/** Le texte tel que la police le sait écrire : majuscules, sans accents, caractères inconnus en « ? ». */
export function backboardText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[œŒ]/g, 'OE')
    .replace(/[æÆ]/g, 'AE')
    .replace(/[“”«»]/g, '"')
    .replace(/[’‘]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

/** Masque d'un texte (1 : LED allumée), `scale` fois agrandi, une colonne vide entre deux lettres. */
export function textMask(text: string, scale = 1): { width: number; height: number; on: Uint8Array } {
  const chars = [...backboardText(text)];
  const cols: number[][] = [];
  for (const ch of chars) {
    if (ch === ' ') {
      for (let i = 0; i < SPACE_COLS; i++) cols.push(new Array<number>(GLYPH_ROWS).fill(0));
      continue;
    }
    const rows = (GLYPHS[ch] ?? FALLBACK).split(' ');
    for (let c = 0; c < GLYPH_COLS; c++) cols.push(rows.map((row) => (row[c] === '#' ? 1 : 0)));
    cols.push(new Array<number>(GLYPH_ROWS).fill(0));
  }
  if (cols.length) cols.pop();
  const width = cols.length * scale;
  const height = GLYPH_ROWS * scale;
  const on = new Uint8Array(width * height);
  cols.forEach((col, x) => col.forEach((v, y) => v && fillBlock(on, width, x * scale, y * scale, scale)));
  return { width, height, on };
}

function fillBlock(on: Uint8Array, width: number, x: number, y: number, size: number): void {
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) on[(y + j) * width + x + i] = 1;
}

/** Agrandissement de la police pour une matrice de cette hauteur : 7 lignes pour 8, 14 pour 16. */
export const textScale = (height: number): number => Math.max(1, Math.floor(height / 8));

/** Vitesse du défilement (LED par seconde) et pause avant qu'il parte. */
export const BACKBOARD_SCROLL_SPEED = 14;
export const BACKBOARD_SCROLL_HOLD_MS = 1500;

/**
 * Titre en pixels à l'instant `ms` depuis son apparition : immobile et centré s'il tient dans la largeur,
 * sinon posé à gauche un moment puis défilant vers la gauche en boucle (un blanc d'un demi-écran entre deux passages).
 */
export function renderScrollingText(text: string, width: number, height: number, ms: number, color: Rgb): MatrixPixels {
  const out: MatrixPixels = { width, height, data: new Uint8Array(width * height * 3) };
  const mask = textMask(text, textScale(height));
  if (!mask.width) return out;
  const top = Math.max(0, Math.floor((height - mask.height) / 2));
  const draw = (x0: number) => {
    for (let y = 0; y < mask.height && top + y < height; y++) {
      for (let x = 0; x < mask.width; x++) {
        const px = x0 + x;
        if (px < 0 || px >= width || !mask.on[y * mask.width + x]) continue;
        const o = ((top + y) * width + px) * 3;
        out.data[o] = color[0];
        out.data[o + 1] = color[1];
        out.data[o + 2] = color[2];
      }
    }
  };
  if (mask.width <= width - 2) {
    draw(Math.floor((width - mask.width) / 2));
    return out;
  }
  const loop = mask.width + Math.ceil(width / 2);
  const moved = Math.max(0, ms - BACKBOARD_SCROLL_HOLD_MS) / 1000 * BACKBOARD_SCROLL_SPEED;
  const shift = Math.floor(moved) % loop;
  draw(1 - shift);
  draw(1 - shift + loop);
  return out;
}

// ---------------------------------------------------------------------------
// Pixels de la matrice -> LED de la bande
// ---------------------------------------------------------------------------

/** Octets d'une bande (3 par LED, dans l'ordre de câblage) d'après l'image de la matrice (ledXY : serpentin, sens des colonnes). */
export function matrixToStrip(grid: LedGrid, pixels: MatrixPixels, out?: Uint8Array): Uint8Array {
  const n = Math.max(0, grid.width) * Math.max(0, grid.height);
  const bytes = out && out.length === n * 3 ? out : new Uint8Array(n * 3);
  for (let k = 0; k < n; k++) {
    const { x, y } = ledXY(grid, k);
    const o = (y * pixels.width + x) * 3;
    if (x >= pixels.width || y >= pixels.height) continue;
    bytes[k * 3] = pixels.data[o]!;
    bytes[k * 3 + 1] = pixels.data[o + 1]!;
    bytes[k * 3 + 2] = pixels.data[o + 2]!;
  }
  return bytes;
}

/** Une bande est une matrice : plus d'une colonne et plus d'une ligne. */
export const isLedMatrix = (grid: Pick<LedGrid, 'width' | 'height'>): boolean => grid.width > 1 && grid.height > 1;

// ---------------------------------------------------------------------------
// L'écran : ce qu'il montre, fondu au changement
// ---------------------------------------------------------------------------

/** Ce que la matrice montre d'une table. */
export interface BackboardContent {
  /** Clé de la table : un même contenu redemandé ne relance pas le fondu. */
  key: string;
  title: string;
  /** Logo ou image de roue décodé ; absent : le titre défile. */
  image?: BackboardImage;
  /** Couleur du texte (#rrggbb) ; défaut : blanc chaud. */
  color?: string;
}

export const BACKBOARD_FADE_MS = 450;
const DEFAULT_TEXT: Rgb = [255, 214, 150];

function hexColor(hex: string | undefined): Rgb {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex ?? '');
  return m ? [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)] : DEFAULT_TEXT;
}

interface Shown {
  content: BackboardContent;
  since: number;
  fits: Map<string, FittedImage>;
}

export class BackboardScreen {
  private current?: Shown;
  private previous?: Shown;
  private changedAt = -Infinity;

  /** Ce que montre l'écran (undefined : rien, la matrice est rendue à l'ambiance). */
  show(content: BackboardContent | undefined, now: number): void {
    if (!content) {
      this.current = this.previous = undefined;
      return;
    }
    if (this.current?.content.key === content.key) {
      // Même table, image arrivée entre-temps : on la prend sans refaire le fondu.
      if (content.image && !this.current.content.image) this.current = { content, since: this.current.since, fits: new Map() };
      return;
    }
    this.previous = this.current;
    this.current = { content, since: now, fits: new Map() };
    this.changedAt = now;
  }

  get active(): boolean {
    return this.current !== undefined;
  }

  /** Une image change encore (fondu ou défilement) : à redessiner. L'image fixe seule n'a pas besoin de l'être, mais la luminosité peut changer : on dessine toujours. */
  get content(): BackboardContent | undefined {
    return this.current?.content;
  }

  /** Image de la matrice d'une grille à l'instant `now` : fondu depuis le contenu précédent. */
  pixels(width: number, height: number, now: number): MatrixPixels {
    const cur = this.current;
    if (!cur) return { width, height, data: new Uint8Array(width * height * 3) };
    const a = this.frame(cur, width, height, now);
    const e = (now - this.changedAt) / BACKBOARD_FADE_MS;
    if (!this.previous || e >= 1) {
      this.previous = e >= 1 ? undefined : this.previous;
      return a;
    }
    const b = this.frame(this.previous, width, height, now);
    const f = e <= 0 ? 0 : e * e * (3 - 2 * e);
    const data = new Uint8Array(a.data.length);
    for (let i = 0; i < data.length; i++) data[i] = Math.round(b.data[i]! + (a.data[i]! - b.data[i]!) * f);
    return { width, height, data };
  }

  private frame(shown: Shown, width: number, height: number, now: number): MatrixPixels {
    const { content } = shown;
    if (content.image) {
      const key = `${width}x${height}`;
      let fit = shown.fits.get(key);
      if (!fit) {
        fit = fitImageToMatrix(content.image, width, height);
        shown.fits.set(key, fit);
      }
      if (fit.readable) return fit.pixels;
    }
    return renderScrollingText(content.title, width, height, now - shown.since, hexColor(content.color));
  }

  /**
   * Octets de la bande (3 par LED) : l'image de la matrice, gamma 2 et luminosité réglée en plafond, comme
   * l'ambiance. Une bande qui n'est pas une matrice reçoit du noir.
   */
  render(grid: LedGrid, now: number, brightness: number, media?: MatrixPixels): Uint8Array {
    const n = Math.max(0, grid.width) * Math.max(0, grid.height);
    const out = new Uint8Array(n * 3);
    if (!n || !isLedMatrix(grid)) return out;
    const cap = ledLevelGain(brightness);
    const raw = matrixToStrip(grid, media ?? this.pixels(grid.width, grid.height, now));
    for (let i = 0; i < raw.length; i++) out[i] = ledDitherByte(255 * cap * (raw[i]! / 255) ** 2, Math.floor(i / 3));
    return out;
  }
}
