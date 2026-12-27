// Score d'une partie jouée sur une table UnSpike (flipper Stern SPIKE 2), lu sur l'IMAGE de l'écran du jeu :
// la machine n'écrit aucun score de partie dans ses fichiers. Partie pure : préparation de l'image pour la
// reconnaissance de texte, choix du nombre qui est le score, et suivi des parties qui n'en garde que le score
// final sûr. La capture et la reconnaissance sont dans app/src/unspike-dmd-score.ts.
//
// Établi sur des images fabriquées (polices de Windows, points d'un DMD) ; la vraie police Stern reste à valider
// sur une borne, d'après les captures de diagnostic que la lecture enregistre.
//
// Règle d'or : au moindre doute, aucun score. Un nombre n'est retenu qu'après plusieurs lectures identiques de
// suite, ne baisse jamais dans une partie (une baisse confirmée = lecture ou joueur pas sûr : partie abandonnée),
// et deux nombres de score à l'écran à la fois (plusieurs joueurs) ne donnent aucune lecture.

import { deflateSync, crc32 } from 'node:zlib';

import type { TrackedGame } from './gametracker';

// ───────────────────────── Texte → score ─────────────────────────

/** Un mot reconnu, en pixels de l'image envoyée à la reconnaissance. */
export interface OcrWord {
  text: string;
  left: number;
  top: number;
  width: number;
  height: number;
}
export interface OcrLine {
  words: OcrWord[];
}

const SEPARATORS = /[   ,.']/;
/** 15 chiffres au plus : au-delà, ce n'est pas un score (et l'entier reste exact). */
const MAX_DIGITS = 15;

/**
 * « 1 234 567 », « 1,234,567 », « 1.234.567 » ou « 1234567 » ; jamais de lettre (un « O » pour un zéro n'est pas
 * corrigé : doute), de zéro devant, de groupes irréguliers ni de séparateurs mêlés. Zéro et les nombres d'un chiffre ne sont pas un score.
 */
export function parseDmdScore(text: string): number | undefined {
  const t = text.trim();
  if (!t) return undefined;
  let digits: string;
  if (/^\d+$/.test(t)) {
    digits = t;
  } else {
    const m = /^(\d{1,3})((?:[   ,.'])\d{3}(?:[   ,.']\d{3})*)$/.exec(t);
    if (!m) return undefined;
    const rest = m[2]!;
    const seps = new Set([...rest].filter((c) => SEPARATORS.test(c)).map((c) => (/[   ]/.test(c) ? ' ' : c)));
    if (seps.size !== 1) return undefined;
    digits = m[1] + rest.replace(/\D/g, '');
  }
  if (digits.length > MAX_DIGITS || digits[0] === '0' || digits.length < 2) return undefined;
  return Number(digits);
}

export interface ScoreCandidate {
  value: number;
  /** Hauteur des chiffres : le score est le plus grand texte de l'écran. */
  height: number;
  /** Les mots du nombre ; absents quand aucun nombre n'a pu être formé. */
  words: readonly OcrWord[];
}

/**
 * Un groupe de chiffres mal lu : trois signes au plus (puis des groupes de trois), tous sosies d'un chiffre, dont un
 * vrai chiffre, ou seulement des sosies du zéro, ou le même signe répété (« ooo », « eee », « 2ee », « ooo.ooo »).
 * Aucune lettre n'est remplacée par un chiffre : le nombre voisin est seulement déclaré incomplet. « PTS », « BIG » ou
 * « P1 » n'en sont pas.
 */
export function isMisreadGroup(text: string): boolean {
  const parts = text.split(/[,.']/);
  if (parts[0]!.length > 3 || parts.slice(1).some((p) => p.length !== 3)) return false;
  const glyphs = parts.join('');
  if (/^\d+$/.test(glyphs) || !/^[0-9oOeEQDlIi|ZzsSBGbgq]+$/.test(glyphs)) return false;
  return /\d/.test(glyphs) || /^[oOeEQD]+$/.test(glyphs) || new Set(glyphs).size === 1;
}

/** Suites de mots faits de chiffres et de séparateurs d'une même ligne, lues comme des scores ; NaN : nombre mal lu en partie. */
export function scoreCandidates(lines: readonly OcrLine[]): ScoreCandidate[] {
  const out: ScoreCandidate[] = [];
  for (const line of lines) {
    let run: OcrWord[] = [];
    // Des groupes mal lus de suite, dont un vrai chiffre (« 2ee eee ») : un nombre est là, aucun de ses groupes n'est sûr.
    let misread: OcrWord[] = [];
    const flushMisread = () => {
      if (misread.length > 1 && misread.some((w) => /\d/.test(w.text))) out.push({ value: Number.NaN, height: Math.max(...misread.map((w) => w.height)), words: misread });
      misread = [];
    };
    const flush = () => {
      if (!run.length) return;
      const value = parseDmdScore(run.map((w) => w.text).join(' '));
      if (value !== undefined || cut) out.push({ value: tainted || cut ? Number.NaN : value!, height: Math.max(...run.map((w) => w.height)), words: run });
      run = [];
      tainted = false;
      cut = false;
    };
    // Un mot qui suit le nombre et commence par un chiffre, ou un fragment de une ou deux lettres (zéro barré lu « e »), est la fin mal lue du nombre : doute.
    const fragment = (w: OcrWord) => /^\d/.test(w.text) || /^\S{1,2}$/.test(w.text);
    let tainted = false;
    // Un groupe entier mal lu après le nombre (« 3 350 eee »), ou devant lui quand il commence par trois chiffres
    // (« l 200 000 ») : ce qui reste n'est qu'un morceau du score.
    let cut = false;
    for (const word of line.words) {
      if (/^[\d ,.'  ]+$/.test(word.text)) {
        if (!run.length && misread.length && /^\d{3}(?!\d)/.test(word.text)) cut = true;
        flushMisread();
        run.push(word);
      } else {
        const group = isMisreadGroup(word.text);
        if (run.length && fragment(word)) tainted = true;
        if (run.length && group && word.text.length >= 3) cut = true;
        flush();
        if (group) misread.push(word);
        else flushMisread();
      }
    }
    flush();
    flushMisread();
  }
  return out;
}

/**
 * Des formes de la hauteur des chiffres, juste à côté du nombre, que la reconnaissance n'a pas rendues : elle omet
 * parfois un groupe entier (« 80 660 500 » rendu « 80 660 »), ce que le texte seul ne montre pas.
 */
export function hasUnreadDigits(img: GrayImage, number: readonly OcrWord[], words: readonly OcrWord[]): boolean {
  const left = Math.min(...number.map((w) => w.left));
  const right = Math.max(...number.map((w) => w.left + w.width));
  const top = Math.min(...number.map((w) => w.top));
  const bottom = Math.max(...number.map((w) => w.top + w.height));
  const h = bottom - top;
  const y0 = Math.max(0, Math.round(top - h * 0.3));
  const y1 = Math.min(img.height, Math.round(bottom + h * 0.3));
  const read = (x: number) => words.some((w) => x >= w.left && x <= w.left + w.width && w.top < bottom && w.top + w.height > top);
  const side = (from: number, to: number): boolean => {
    let count = 0;
    let inked = 0;
    let start = -1;
    let hi = 0;
    let lo = 0;
    const x1 = Math.min(img.width, Math.round(to));
    for (let x = Math.max(0, Math.round(from)); x <= x1; x++) {
      let first = -1;
      let last = -1;
      if (x < x1) {
        for (let y = y0; y < y1; y++) {
          if (img.data[y * img.width + x]! >= 128) continue;
          if (first < 0) first = y;
          last = y;
        }
      }
      if (first >= 0) {
        if (start < 0) [start, hi, lo] = [x, first, last];
        hi = Math.min(hi, first);
        lo = Math.max(lo, last);
      } else if (start >= 0) {
        const tall = lo - hi + 1;
        // Ni un filet de cadre (plus haut, ou très fin), ni une virgule.
        if (tall >= h * 0.75 && tall <= h * 1.2 && x - start >= h * 0.12 && !read((start + x) / 2)) {
          count++;
          inked += x - start;
        }
        start = -1;
      }
    }
    return count >= 2 || inked >= h * 1.2; // un groupe : plusieurs chiffres, ou collés entre eux
  };
  return side(right + h * 0.1, right + h * 3.5) || side(left - h * 3.5, left - h * 0.1);
}

/** `ambiguous` sans aucune valeur : un nombre est à l'écran, mal lu en partie ; avec : plusieurs nombres de score. */
export type DmdReading = { kind: 'score'; value: number } | { kind: 'none' } | { kind: 'ambiguous'; values: number[] };

/**
 * Le score de l'écran : un seul nombre de score visible, sinon rien (plusieurs joueurs, animation, texte mal lu).
 * `image` : celle que la reconnaissance a reçue, pour voir les chiffres qu'elle a omis.
 */
export function readDmdScore(lines: readonly OcrLine[], image?: GrayImage): DmdReading {
  const words = lines.flatMap((l) => l.words);
  const values = [...new Set(scoreCandidates(lines).map((c) => (image && !Number.isNaN(c.value) && hasUnreadDigits(image, c.words, words) ? Number.NaN : c.value)))];
  if (!values.length) return { kind: 'none' };
  if (values.some((v) => Number.isNaN(v))) return { kind: 'ambiguous', values: values.filter((v) => !Number.isNaN(v)) };
  if (values.length > 1) return { kind: 'ambiguous', values };
  return { kind: 'score', value: values[0]! };
}

// ───────────────────────── Suivi des parties ─────────────────────────

/** Lectures identiques de suite pour qu'un score compte. */
export const DMD_CONFIRM_READS = 3;
/** Sans score à l'écran depuis ce temps, la partie est finie (l'écran est passé aux animations de fin ou à l'attente). */
export const DMD_SETTLE_MS = 12_000;
/** Un score qui revient, au moins égal, dans ce délai, est la même partie (animation sans score au milieu). */
export const DMD_RESUME_MS = 90_000;

interface Open {
  startedAt: number;
  score: number;
  lastSeen: number;
  doubt: boolean;
  /** Le nombre à l'écran a été mal lu depuis la dernière lecture sûre : `score` est peut-être dépassé. */
  misread?: boolean;
}

export class DmdScoreTracker {
  private readonly done: TrackedGame[] = [];
  private current: Open | undefined;
  private streakValue: number | undefined;
  private streak = 0;
  /** Score final de la partie d'avant : encore affiché à l'attente, il ne commence pas une partie. */
  private carried: number | undefined;
  private lastClosed: { score: number; at: number } | undefined;
  private readonly notes: string[] = [];

  /** Phrases du journal produites depuis le dernier appel. */
  drainNotes(): string[] {
    return this.notes.splice(0);
  }

  /** Une lecture de l'image (une toutes les 1,5 s environ) ; `undefined` : aucun score lisible. */
  feed(at: number, reading: DmdReading): void {
    if (reading.kind === 'ambiguous') {
      if (!reading.values.length) {
        // Nombre mal lu en partie : le score gardé n'est plus sûr, jusqu'à ce qu'une lecture confirmée le remplace.
        if (this.current && !this.current.misread) {
          this.current.misread = true;
          this.notes.push(`nombre mal lu en partie, score ${this.current.score} gardé seulement si une lecture sûre suit`); // i18n-ignore : journal
        }
        this.streak = 0;
        this.streakValue = undefined;
        this.settle(at);
        return;
      }
      // Plusieurs scores à l'écran : lecture non sûre ; une partie qui en a vu est douteuse.
      if (this.current && !this.current.doubt) {
        this.current.doubt = true;
        this.notes.push(`plusieurs nombres de score à l'écran (${reading.values.join(' / ')}), partie en cours non gardée`); // i18n-ignore : journal
      }
      this.streak = 0;
      this.streakValue = undefined;
      this.settle(at);
      return;
    }
    if (reading.kind === 'none') {
      this.streak = 0;
      this.streakValue = undefined;
      this.settle(at);
      return;
    }
    if (reading.value === this.streakValue) this.streak += 1;
    else {
      this.streakValue = reading.value;
      this.streak = 1;
    }
    if (this.streak < DMD_CONFIRM_READS) return;
    const v = reading.value;
    const c = this.current;
    if (c) {
      c.lastSeen = at;
      if (v >= c.score) c.misread = false;
      if (v > c.score) c.score = v;
      else if (v < c.score && !c.doubt) {
        c.doubt = true;
        this.notes.push(`score lu ${v} plus bas que ${c.score} dans la même partie, partie en cours non gardée`); // i18n-ignore : journal
      }
      return;
    }
    if (this.carried === v) return; // la fin de la partie d'avant, encore affichée
    const last = this.lastClosed;
    if (last && v >= last.score && at - last.at <= DMD_RESUME_MS) {
      // Même partie : l'écran est resté un moment sans score (animation).
      this.done.pop();
      this.current = { startedAt: this.resumeStart ?? at, score: v, lastSeen: at, doubt: false };
      this.lastClosed = undefined;
      return;
    }
    this.carried = undefined;
    this.current = { startedAt: at, score: v, lastSeen: at, doubt: false };
  }

  private resumeStart: number | undefined;

  private settle(at: number): void {
    const c = this.current;
    if (c && at - c.lastSeen >= DMD_SETTLE_MS) this.close(c, c.lastSeen, true);
  }

  private close(c: Open, endedAt: number, finished: boolean): void {
    this.current = undefined;
    if (c.doubt || c.misread) {
      this.carried = undefined;
      this.lastClosed = undefined;
      return;
    }
    this.carried = c.score;
    this.resumeStart = c.startedAt;
    const game: TrackedGame = { startedAt: c.startedAt, endedAt, scores: [c.score], ball: 0, finished };
    this.done.push(game);
    this.lastClosed = { score: c.score, at: endedAt };
  }

  /** Parties relevées, la partie en cours comprise (non finie) ; une partie douteuse ou mal lue n'y est pas. */
  games(): TrackedGame[] {
    const c = this.current;
    if (!c || c.doubt || c.misread) return [...this.done];
    return [...this.done, { startedAt: c.startedAt, scores: [c.score], ball: 0, finished: false }];
  }

  /** VPX quitté : la partie en cours est gardée, non finie. */
  stop(at: number): TrackedGame[] {
    const c = this.current;
    if (c) this.close(c, at, false);
    return [...this.done];
  }
}

// ───────────────────────── Image → image pour la reconnaissance ─────────────────────────

export interface BgraImage {
  width: number;
  height: number;
  /** BGRA, ligne du haut d'abord. */
  data: Uint8Array;
}
export interface GrayImage {
  width: number;
  height: number;
  data: Uint8Array;
}

/** Côté de l'image envoyée : la reconnaissance de Windows lit mal le texte trop petit, et refuse l'énorme. */
const TARGET_WIDTH = 1600;
const MAX_SCALE = 4;
const MARGIN = 24;

function luminance(src: BgraImage): Uint8Array {
  const out = new Uint8Array(src.width * src.height);
  for (let i = 0, p = 0; i < out.length; i++, p += 4) {
    // Le plus clair des canaux : un chiffre rouge ou vert de DMD reste vif.
    out[i] = Math.max(src.data[p]!, src.data[p + 1]!, src.data[p + 2]!);
  }
  return out;
}

function boxBlur(gray: Uint8Array, width: number, height: number): Uint8Array {
  const out = new Uint8Array(gray.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= width) continue;
          sum += gray[yy * width + xx]!;
          n++;
        }
      }
      out[y * width + x] = Math.round(sum / n);
    }
  }
  return out;
}

/** Seuil d'Otsu (histogramme de 256 niveaux). */
export function otsu(gray: Uint8Array): number {
  const hist = new Array<number>(256).fill(0);
  for (const v of gray) hist[v]!++;
  const total = gray.length;
  let sumAll = 0;
  for (let i = 0; i < 256; i++) sumAll += i * hist[i]!;
  let wB = 0;
  let sumB = 0;
  let best = 0;
  let threshold = 127;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]!;
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t]!;
    const between = wB * wF * (sumB / wB - (sumAll - sumB) / wF) ** 2;
    if (between > best) {
      best = between;
      threshold = t;
    }
  }
  return threshold;
}

function enlarge(gray: Uint8Array, width: number, height: number, scale: number): GrayImage {
  const w = width * scale + 2 * MARGIN;
  const h = height * scale + 2 * MARGIN;
  const out = new Uint8Array(w * h).fill(255);
  for (let y = 0; y < height * scale; y++) {
    const sy = Math.floor(y / scale);
    for (let x = 0; x < width * scale; x++) out[(y + MARGIN) * w + x + MARGIN] = gray[sy * width + Math.floor(x / scale)]!;
  }
  return { width: w, height: h, data: out };
}

export type OcrVariant = 'binaire' | 'gris';

/**
 * Image à donner à la reconnaissance : chiffres sombres sur fond clair, agrandie, avec une marge.
 *  - « binaire » : flou léger (les points d'un DMD se rejoignent), seuil d'Otsu, le texte étant la couleur la moins présente ;
 *  - « gris » : niveaux de gris étirés, inversés si l'écran est sombre (fond animé où un seuil unique échoue).
 */
export function prepareForOcr(src: BgraImage, variant: OcrVariant): GrayImage {
  let gray = luminance(src);
  const scale = Math.max(1, Math.min(MAX_SCALE, Math.floor(TARGET_WIDTH / src.width)));
  let lo = 255;
  let hi = 0;
  for (const v of gray) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (variant === 'binaire') {
    gray = boxBlur(gray, src.width, src.height);
    const t = otsu(gray);
    let above = 0;
    for (const v of gray) if (v > t) above++;
    const lightInk = above < gray.length / 2; // le texte est la couleur la plus rare
    const bin = new Uint8Array(gray.length);
    for (let i = 0; i < gray.length; i++) bin[i] = (gray[i]! > t) === lightInk ? 0 : 255;
    return enlarge(bin, src.width, src.height, scale);
  }
  const span = Math.max(1, hi - lo);
  let mean = 0;
  for (const v of gray) mean += v;
  mean /= gray.length || 1;
  const dark = (mean - lo) / span < 0.5;
  const out = new Uint8Array(gray.length);
  for (let i = 0; i < gray.length; i++) {
    const n = Math.round(((gray[i]! - lo) * 255) / span);
    out[i] = dark ? 255 - n : n;
  }
  return enlarge(out, src.width, src.height, scale);
}

// ───────────────────────── Bande des cadres de score ─────────────────────────

/**
 * Les cadres de score des jeux Stern SPIKE 2 (relevés sur Guardians of the Galaxy, écran de 1920x1080) : quatre cadres
 * côte à côte en bas de l'écran, le joueur 1 à gauche. La partie lue est le corps du cadre, sous l'étiquette « Joueur n »
 * et à l'intérieur des bordures. Fractions de la largeur et de la hauteur de la fenêtre.
 */
export const SPIKE2_SCORE_FRAMES: readonly { x0: number; x1: number; y0: number; y1: number }[] = [
  { x0: 0.0104, x1: 0.3125, y0: 0.9037, y1: 0.987 },
  { x0: 0.3333, x1: 0.5365, y0: 0.9037, y1: 0.987 },
  { x0: 0.5589, x1: 0.762, y0: 0.9037, y1: 0.987 },
  { x0: 0.7844, x1: 0.9875, y0: 0.9037, y1: 0.987 },
];

/**
 * Les lignes de la fenêtre que les cadres occupent (fractions de sa hauteur, un peu de marge) : seule cette bande est
 * copiée de l'écran. Toute la fenêtre de 1920x1080 coûtait 39 ms par copie (jusqu'à 84 ms), contre 16 ms pour la bande
 * (banc du 20/12/2026), copie qui passe par l'écran composé par Windows pendant que le jeu tourne.
 */
export const SPIKE2_SCORE_ROWS: { y0: number; y1: number } = {
  y0: Math.max(0, Math.min(...SPIKE2_SCORE_FRAMES.map((f) => f.y0)) - 0.005),
  y1: Math.min(1, Math.max(...SPIKE2_SCORE_FRAMES.map((f) => f.y1)) + 0.005),
};

/** Une bande horizontale de la fenêtre : ses lignes commencent à `top`, la fenêtre entière fait `height` de haut. */
export interface WindowSlice {
  top: number;
  height: number;
}

/** En dessous, la fenêtre n'a pas la forme d'un écran de jeu Stern : rien n'est lu. */
const BAND_MIN_WIDTH = 640;

export interface ScoreBand {
  image: GrayImage;
  /** Pour chaque cadre, les lignes de l'image qu'il occupe. */
  rows: { top: number; bottom: number }[];
}

/**
 * Image binaire (texte sombre sur fond clair) : ne garde que les formes de la hauteur des chiffres. Les bordures du
 * cadre, les filets, les virgules, les points et le décor fin gênent la reconnaissance du score : le chiffre le plus
 * haut donne la mesure, les formes de moins de la moitié (virgules, points) ou de plus de 1,3 fois (filets de cadre)
 * cette hauteur sont effacées. Le séparateur de milliers disparaît : `9 803 710` se lit par ses espaces.
 */
export function keepDigitSizedShapes(img: GrayImage): GrayImage {
  const { width: w, height: h, data } = img;
  const label = new Int32Array(w * h).fill(-1);
  const shapes: { minX: number; maxX: number; minY: number; maxY: number; n: number }[] = [];
  const stack: number[] = [];
  for (let start = 0; start < w * h; start++) {
    if (data[start]! > 127 || label[start]! >= 0) continue;
    const id = shapes.length;
    const sh = { minX: w, maxX: 0, minY: h, maxY: 0, n: 0 };
    label[start] = id;
    stack.push(start);
    while (stack.length) {
      const p = stack.pop()!;
      const x = p % w;
      const y = (p - x) / w;
      sh.n++;
      if (x < sh.minX) sh.minX = x;
      if (x > sh.maxX) sh.maxX = x;
      if (y < sh.minY) sh.minY = y;
      if (y > sh.maxY) sh.maxY = y;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const q = yy * w + xx;
          if (data[q]! <= 127 && label[q]! < 0) {
            label[q] = id;
            stack.push(q);
          }
        }
      }
    }
    shapes.push(sh);
  }
  const hOf = (s: (typeof shapes)[number]) => s.maxY - s.minY + 1;
  const wOf = (s: (typeof shapes)[number]) => s.maxX - s.minX + 1;
  // Un filet est fin et long : il ne donne pas la mesure.
  const digitH = Math.max(0, ...shapes.filter((s) => s.n >= 30 && wOf(s) * 5 >= hOf(s) && hOf(s) <= h * 0.8).map(hOf));
  if (digitH === 0) return { width: w, height: h, data: new Uint8Array(w * h).fill(255) };
  const keep = shapes.map((s) => hOf(s) >= digitH * 0.5 && hOf(s) <= digitH * 1.3);
  const out = new Uint8Array(w * h).fill(255);
  for (let i = 0; i < w * h; i++) if (label[i]! >= 0 && keep[label[i]!]) out[i] = 0;
  return { width: w, height: h, data: out };
}

function cropBgra(src: BgraImage, x0: number, y0: number, x1: number, y1: number): BgraImage {
  const w = x1 - x0;
  const h = y1 - y0;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const from = ((y0 + y) * src.width + x0) * 4;
    data.set(src.data.subarray(from, from + w * 4), y * w * 4);
  }
  return { width: w, height: h, data };
}

/**
 * Les cadres de score, découpés, préparés chacun pour sa propre polarité (chiffres blancs sur fond noir ou l'inverse)
 * et empilés dans une seule image : une seule reconnaissance par image du jeu. `slice` : `src` n'est qu'une bande de la
 * fenêtre (SPIKE2_SCORE_ROWS) ; sans lui, c'est la fenêtre entière.
 */
export function scoreBand(src: BgraImage, variant: OcrVariant, slice?: WindowSlice): ScoreBand | undefined {
  const fullHeight = slice?.height ?? src.height;
  const offset = slice?.top ?? 0;
  if (src.width < BAND_MIN_WIDTH || fullHeight < src.width / 4 || src.data.length < src.width * src.height * 4) return undefined;
  const lines = SPIKE2_SCORE_FRAMES.map((fr) => ({ y0: Math.round(fr.y0 * fullHeight) - offset, y1: Math.round(fr.y1 * fullHeight) - offset }));
  if (lines.some((r) => r.y0 < 0 || r.y1 > src.height || r.y1 <= r.y0)) return undefined;
  const parts = SPIKE2_SCORE_FRAMES.map((fr, i) => {
    const p = prepareForOcr(cropBgra(src, Math.round(fr.x0 * src.width), lines[i]!.y0, Math.round(fr.x1 * src.width), lines[i]!.y1), variant);
    return variant === 'binaire' ? keepDigitSizedShapes(p) : p;
  });
  const width = Math.max(...parts.map((p) => p.width));
  const height = parts.reduce((n, p) => n + p.height, 0);
  const data = new Uint8Array(width * height).fill(255);
  const rows: { top: number; bottom: number }[] = [];
  let top = 0;
  for (const p of parts) {
    for (let y = 0; y < p.height; y++) data.set(p.data.subarray(y * p.width, (y + 1) * p.width), (top + y) * width);
    rows.push({ top, bottom: top + p.height });
    top += p.height;
  }
  return { image: { width, height, data }, rows };
}

/** Les lignes lues dans l'image empilée, rangées par cadre (un mot appartient au cadre où se trouve son centre). */
export function linesByFrame(lines: readonly OcrLine[], rows: readonly { top: number; bottom: number }[]): OcrLine[][] {
  const out: OcrLine[][] = rows.map(() => []);
  for (const line of lines) {
    const parts: OcrWord[][] = rows.map(() => []);
    for (const w of line.words) {
      const mid = w.top + w.height / 2;
      const i = rows.findIndex((r) => mid >= r.top && mid < r.bottom);
      if (i >= 0) parts[i]!.push({ ...w, top: w.top - rows[i]!.top });
    }
    parts.forEach((words, i) => {
      if (words.length) out[i]!.push({ words });
    });
  }
  return out;
}

/**
 * Le score du joueur 1 : celui du premier cadre, et seulement si aucun autre cadre n'affiche un nombre de score ni un
 * doute (plusieurs joueurs : un score par joueur n'est pas lu, jamais celui d'un autre pris pour le premier).
 */
export function readBandScore(lines: readonly OcrLine[], rows: readonly { top: number; bottom: number }[], image?: GrayImage): DmdReading {
  const groups = linesByFrame(lines, rows);
  const frames = groups.map((l, i) => {
    const r = rows[i]!;
    return readDmdScore(l, image && { width: image.width, height: r.bottom - r.top, data: image.data.subarray(r.top * image.width, r.bottom * image.width) });
  });
  const first = frames[0] ?? { kind: 'none' as const };
  // Un compteur ou une date au milieu du texte d'une animation n'est pas un score. Pas un doute non plus : la partie continue.
  if (first.kind === 'score' && first.value < 100 && groups[0]!.some((l) => l.words.some((w) => /\p{L}/u.test(w.text)))) return { kind: 'none' };
  // Le score d'un autre joueur, lu en partie comme des lettres (« ss.710 »), compte comme un nombre.
  const partial = (l: OcrLine) => l.words.some((w) => /\S[.,]\d{3}$/.test(w.text));
  if (frames.slice(1).some((r, i) => r.kind !== 'none' || groups[i + 1]!.some(partial))) {
    if (first.kind === 'none') return first;
    const others = frames.slice(1).flatMap((r) => (r.kind === 'score' ? [r.value] : r.kind === 'ambiguous' ? r.values : []));
    return { kind: 'ambiguous', values: first.kind === 'score' ? [first.value] : first.values.length ? first.values : others };
  }
  return first;
}

/** PNG en niveaux de gris, 8 bits. */
export function encodeGrayPng(img: GrayImage): Buffer {
  const raw = Buffer.alloc((img.width + 1) * img.height);
  for (let y = 0; y < img.height; y++) {
    raw[y * (img.width + 1)] = 0;
    Buffer.from(img.data.buffer, img.data.byteOffset + y * img.width, img.width).copy(raw, y * (img.width + 1) + 1);
  }
  const chunk = (type: string, body: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(body.length);
    const typed = Buffer.concat([Buffer.from(type, 'latin1'), body]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(typed) >>> 0);
    return Buffer.concat([len, typed, crc]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(img.width, 0);
  head.writeUInt32BE(img.height, 4);
  head[8] = 8; // profondeur
  head[9] = 0; // niveaux de gris
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
