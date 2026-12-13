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
}

/** Suites de mots faits de chiffres et de séparateurs d'une même ligne, lues comme des scores. */
export function scoreCandidates(lines: readonly OcrLine[]): ScoreCandidate[] {
  const out: ScoreCandidate[] = [];
  for (const line of lines) {
    let run: OcrWord[] = [];
    const flush = () => {
      if (!run.length) return;
      const value = parseDmdScore(run.map((w) => w.text).join(' '));
      if (value !== undefined) out.push({ value: tainted ? Number.NaN : value, height: Math.max(...run.map((w) => w.height)) });
      run = [];
      tainted = false;
    };
    // Un mot qui suit le nombre et commence par un chiffre, ou un fragment de une ou deux lettres (zéro barré lu « e »), est la fin mal lue du nombre : doute.
    const fragment = (w: OcrWord) => /^\d/.test(w.text) || /^\S{1,2}$/.test(w.text);
    let tainted = false;
    for (const word of line.words) {
      if (/^[\d ,.'  ]+$/.test(word.text)) {
        run.push(word);
      } else {
        if (run.length && fragment(word)) tainted = true;
        flush();
      }
    }
    flush();
  }
  return out;
}

export type DmdReading = { kind: 'score'; value: number } | { kind: 'none' } | { kind: 'ambiguous'; values: number[] };

/** Le score de l'écran : un seul nombre de score visible, sinon rien (plusieurs joueurs, animation, texte mal lu). */
export function readDmdScore(lines: readonly OcrLine[]): DmdReading {
  const values = [...new Set(scoreCandidates(lines).map((c) => c.value))];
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
    if (c.doubt) {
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

  /** Parties relevées, la partie en cours comprise (non finie) ; une partie douteuse n'y est pas. */
  games(): TrackedGame[] {
    const c = this.current;
    if (!c || c.doubt) return [...this.done];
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
