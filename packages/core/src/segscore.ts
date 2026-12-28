// Score des tables à ROM dont la mémoire ne le donne pas (rapport du 15/12/2026 : Old Coney Island, Flash Gordon,
// Paragon, Buck Rogers, Sinbad… des ROM Bally, Williams, Gottlieb et Game Plan à afficheurs à segments) : le score se
// lit sur les afficheurs à segments de PinMAME, comme le joueur le voit. VPX corrigé (série 31) les donne par la page
// /api/segs de son inspector : pour chaque afficheur, le type de chacun de ses éléments (7, 9, 14 ou 16 segments) et
// l'état de ses segments, un bit par segment dans l'ordre de PinMAME (a = bit 0 … g = bit 6, virgule ou point au bit 7).
//
// Ici, rien que du calcul : décoder les chiffres, trouver les afficheurs de score, et en tirer des échantillons pour le
// suivi des parties (gametracker.ts). Ce relevé ne sert qu'en dernier recours : une table dont la carte mémoire ou le
// script donne le score ne passe jamais par lui.
//
// Une ROM ne dit pas « la partie commence ». Un afficheur de score ne fait que ceci : il montre les points de la
// dernière partie (ou rien) à l'attente, se remet à zéro au Start, puis monte. Une partie commence donc quand un
// afficheur a été remis à zéro (ou n'a jamais rien montré) et qu'un score apparaît, différent de celui d'avant ; elle
// est finie quand plus rien ne bouge pendant SEG_GAME_IDLE_MS, ou recommencée quand les afficheurs retombent à zéro.

import type { GameSample } from './gametracker';

/** Types d'élément du plugin (ControllerPlugin.h, SegElementType). */
export const SEG_LAYOUT = { SEG7: 0, SEG7C: 1, SEG7D: 2, SEG9: 3, SEG9C: 4, SEG14: 5, SEG14D: 6, SEG14DC: 7, SEG16: 8 } as const;

/** Un afficheur à segments : ses éléments, du premier au dernier, et leurs segments allumés (un bit par segment). */
export interface SegDisplayFrame {
  id: string;
  types: readonly number[];
  masks: readonly number[];
}

/**
 * La page /api/segs de l'inspector (VPX corrigé, série 31) : { segs: [{ id, hardware, frameId, types: [...], masks: [...] }] }.
 * Une réponse d'une autre forme, ou un afficheur dont les listes ne s'accordent pas, ne donne aucun afficheur : jamais d'erreur.
 */
export function inspectorSegs(json: unknown): SegDisplayFrame[] {
  const list = (json as { segs?: unknown } | null)?.segs;
  if (!Array.isArray(list)) return [];
  const out: SegDisplayFrame[] = [];
  for (const item of list as unknown[]) {
    const d = item as { id?: unknown; types?: unknown; masks?: unknown } | null;
    if (!d || typeof d.id !== 'string' || !Array.isArray(d.types) || !Array.isArray(d.masks) || d.types.length !== d.masks.length) continue;
    if (![...d.types, ...d.masks].every((v) => typeof v === 'number' && Number.isInteger(v) && v >= 0)) continue;
    out.push({ id: d.id, types: d.types as number[], masks: d.masks as number[] });
  }
  return out;
}

/** Un afficheur de score a au moins autant de chiffres : les petits (crédits, bille) ne sont pas des scores. */
export const SEG_MIN_SCORE_DIGITS = 5;
/** Sans changement de score pendant ce temps, la partie est finie (la table est repassée à l'attente). */
export const SEG_GAME_IDLE_MS = 120_000;
/** Les premières secondes : la ROM démarre et montre un instant n'importe quoi, rien n'y compte. */
export const SEG_WARMUP_MS = 6000;

const isNumericType = (t: number) => t >= SEG_LAYOUT.SEG7 && t <= SEG_LAYOUT.SEG9C;
const isNineType = (t: number) => t === SEG_LAYOUT.SEG9 || t === SEG_LAYOUT.SEG9C;
const isFourteenType = (t: number) => t >= SEG_LAYOUT.SEG14 && t <= SEG_LAYOUT.SEG14DC;

// Chiffres de 0 à 9, par type d'élément (core.c de PinMAME : core_bcd2seg7, core_bcd2seg7a, core_bcd2seg9,
// core_ascii2seg16 et core_ascii2seg16s). Le 6 et le 9 existent sans leur trait du haut et du bas (Atari, Gottlieb).
const DIGITS_7: readonly (readonly number[])[] = [[0x3f], [0x06], [0x5b], [0x4f], [0x66], [0x6d], [0x7d, 0x7c], [0x07], [0x7f], [0x6f, 0x67]];
const DIGITS_9: readonly (readonly number[])[] = [[0x3f], [0x300, 0x06], [0x5b], [0x4f], [0x66], [0x6d], [0x7d, 0x7c], [0x07], [0x7f], [0x6f, 0x67]];
const DIGITS_14: readonly (readonly number[])[] = [[0x443f], [0x2200], [0x085b], [0x084f], [0x0866], [0x086d], [0x087d], [0x0007], [0x087f], [0x086f]];
const DIGITS_16: readonly (readonly number[])[] = [[0x44ff], [0x2200], [0x8877], [0x883f], [0x888c], [0x88bb], [0x88fb], [0x000f], [0x88ff], [0x88bf]];

/**
 * Ce qu'un élément montre : un chiffre (0 à 9), `null` s'il est éteint, `undefined` s'il montre autre chose qu'un chiffre
 * (une lettre, un trait, un segment seul : une image de passage, un message). La virgule et le point sont ignorés.
 */
export function segDigit(type: number, mask: number): number | null | undefined {
  let m = mask & 0xffff;
  let table: readonly (readonly number[])[];
  if (isNumericType(type)) {
    m &= isNineType(type) ? 0x37f : 0x7f;
    table = isNineType(type) ? DIGITS_9 : DIGITS_7;
  } else if (isFourteenType(type)) {
    m &= ~0x8080;
    table = DIGITS_14;
  } else if (type === SEG_LAYOUT.SEG16) {
    table = DIGITS_16;
  } else {
    return undefined;
  }
  if (m === 0) return null;
  const digit = table.findIndex((masks) => masks.includes(m));
  return digit < 0 ? undefined : digit;
}

/**
 * Le nombre qu'un afficheur montre : `null` s'il est éteint, `undefined` s'il montre autre chose qu'un nombre. Les
 * chiffres se suivent, sans trou : seuls les premiers éléments peuvent être éteints (« __1250 »).
 */
export function segNumber(types: readonly number[], masks: readonly number[]): number | null | undefined {
  let value = 0;
  let started = false;
  for (let i = 0; i < masks.length; i++) {
    const d = segDigit(types[i] ?? -1, masks[i] ?? 0);
    if (d === undefined) return undefined;
    if (d === null) {
      if (started) return undefined;
      continue;
    }
    started = true;
    value = value * 10 + d;
  }
  return started ? value : null;
}

/** Les afficheurs de score : des chiffres seulement (pas de lettres), au moins SEG_MIN_SCORE_DIGITS, dans l'ordre de la ROM. */
export function segScoreBlocks(displays: readonly SegDisplayFrame[]): SegDisplayFrame[] {
  return displays.filter((d) => d.masks.length >= SEG_MIN_SCORE_DIGITS && d.types.length >= d.masks.length && d.types.slice(0, d.masks.length).every(isNumericType));
}

/** La forme des afficheurs de score, pour savoir si la table en a changé (autre jeu chargé, plugin rechargé). */
export const segLayoutKey = (blocks: readonly SegDisplayFrame[]): string => blocks.map((b) => `${b.id}:${b.masks.length}`).join(',');

export interface SegReaderOptions {
  idleMs?: number;
  warmupMs?: number;
}

/** Ce que le relevé a vu d'une lecture : l'échantillon pour le suivi, et ce qui sert au journal. */
export interface SegRead {
  sample: GameSample;
  /** Ce que montre chaque afficheur de score (null : éteint ; undefined : pas un nombre). */
  shown: readonly (number | null | undefined)[];
  /**
   * Lecture écartée (rapport p8Fz65tjW6, Canasta 86 : 2000000 sur les quatre afficheurs, un état d'affichage de la ROM) :
   * jamais un score. Les masques bruts de chaque afficheur de score, pour le journal.
   */
  rejected?: { reason: string; value: number; masks: readonly { id: string; masks: readonly number[] }[] };
}

/**
 * Plusieurs afficheurs de score qui montrent tous le même nombre, au-dessus de zéro : un état d'affichage de la ROM
 * (test, message, remplissage), pas des joueurs à égalité exacte. Rend ce nombre, sinon undefined. Un seul afficheur ne
 * s'y prête jamais, ni deux nombres qui diffèrent, ni un zéro (la remise à zéro du Start).
 */
export function uniformScore(vals: readonly (number | null | undefined)[]): number | undefined {
  const shown = vals.filter((v): v is number => typeof v === 'number');
  if (shown.length < 2 || shown.length !== vals.length) return undefined;
  const first = shown[0]!;
  return first > 0 && shown.every((v) => v === first) ? first : undefined;
}

/** Chiffres significatifs (sans les zéros de fin) qu'un premier coup ne donne pas : 10 000 ou 2 500 se marquent d'un coup, 1 017 610 non. */
const LEAP_MIN_DIGITS = 4;
const leapNumber = (v: number): boolean => String(v).replace(/0+$/, '').length >= LEAP_MIN_DIGITS;

/**
 * Le nombre d'attente de la ROM recopié sur une partie des afficheurs (rapport p8Fz65tjW6, Canasta 86, 8 s après le
 * chargement : 1017610/0/0/0 puis 1017610/0/1017610) : un afficheur passe d'un coup de zéro au nombre exact d'un autre,
 * sans être monté. Un joueur ne fait pas ça. Rend ce nombre, sinon undefined.
 */
function copiedNumber(vals: readonly (number | null)[], held: readonly (number | undefined)[]): number | undefined {
  return vals.find((v, i): v is number => v !== null && leapNumber(v) && !held[i] && vals.some((w, j) => j !== i && w === v)) ?? undefined;
}

/**
 * Lecture des afficheurs, de seconde en seconde : un échantillon par lecture pour le suivi des parties
 * (gametracker.ts). Un nombre n'est retenu qu'après deux lectures identiques de suite : un afficheur multiplexé que
 * la lecture surprend à moitié allumé ne fait pas un score.
 */
export class SegScoreReader {
  private readonly idleMs: number;
  private readonly warmupMs: number;
  private key = '';
  private firstAt: number | undefined;
  /** Ce que chaque afficheur montre (retenu après deux lectures) ; undefined : pas encore lu. */
  private committed: (number | null | undefined)[] = [];
  private pending: ({ v: number | null } | undefined)[] = [];
  /** Dernier nombre vu sur chaque afficheur ; un afficheur qui clignote garde le sien. */
  private held: (number | undefined)[] = [];
  /** Scores d'avant la remise à zéro (ou d'avant la partie) : revoir les mêmes n'est pas une partie. */
  private before: number[] = [];
  /** Afficheurs passés d'un coup de zéro à leur nombre, sans être montés depuis. */
  private leapt: boolean[] = [];
  private armed = false;
  private inGame = false;
  private lastActivity = 0;

  constructor(opts: SegReaderOptions = {}) {
    this.idleMs = opts.idleMs ?? SEG_GAME_IDLE_MS;
    this.warmupMs = opts.warmupMs ?? SEG_WARMUP_MS;
  }

  /** Une lecture de tous les afficheurs ; undefined quand la table n'a aucun afficheur de score. */
  read(displays: readonly SegDisplayFrame[], at: number): SegRead | undefined {
    const blocks = segScoreBlocks(displays);
    if (!blocks.length) return undefined;
    const key = segLayoutKey(blocks);
    if (key !== this.key) this.restart(key, blocks.length);
    this.firstAt ??= at;
    const warm = at - this.firstAt < this.warmupMs;

    const raw = blocks.map((b) => segNumber(b.types, b.masks));
    raw.forEach((v, i) => {
      const was = this.committed[i];
      if (was === undefined) {
        this.committed[i] = v === undefined ? null : v;
        this.pending[i] = undefined;
      } else if (v === undefined || v === was) {
        this.pending[i] = undefined;
      } else if (this.pending[i] && this.pending[i]!.v === v) {
        this.committed[i] = v;
        this.pending[i] = undefined;
      } else {
        this.pending[i] = { v };
      }
    });
    const vals = this.committed.map((v) => v ?? null);
    // Une lecture où tous les afficheurs montrent le même nombre n'est pas une lecture de score : ni base, ni départ de
    // partie, ni score tenu. Le temps passe quand même (fin de partie au silence).
    const same = uniformScore(vals);
    const copied = same === undefined && !warm && (this.inGame || this.armed) ? copiedNumber(vals, this.held) : undefined;
    const rejected = (reason: string, value: number) => ({ reason, value, masks: blocks.map((b) => ({ id: b.id, masks: b.masks })) });
    // Aucun point n'est monté depuis la remise à zéro : ce n'était pas une partie, c'est l'attente. Un vrai score, lui,
    // reste tenu, et seule la copie est écartée (plus bas).
    if (copied !== undefined && this.held.every((h, i) => !h || this.leapt[i])) {
      vals.forEach((v, i) => {
        if (v !== null) this.held[i] = v;
      });
      this.before = this.held.map((v) => v ?? 0);
      this.leapt = [];
      this.inGame = false;
      this.armed = false;
      return {
        sample: { at, inGame: false, ball: 0, scores: this.before, void: true },
        shown: raw,
        rejected: rejected('nombre d’attente recopié sur plusieurs afficheurs, partie annulée', copied), // i18n-ignore : journal
      };
    }
    if (same !== undefined || copied !== undefined) {
      if (this.inGame && at - this.lastActivity > this.idleMs) {
        this.inGame = false;
        this.armed = false;
        this.before = this.held.map((v) => v ?? 0);
      }
      return {
        sample: { at, inGame: this.inGame && !warm, ball: 0, scores: this.held.map((v) => v ?? 0) },
        shown: raw,
        rejected: same !== undefined ? rejected(`même nombre sur les ${vals.length} afficheurs`, same) : rejected('nombre d’un joueur recopié sur un autre afficheur', copied!), // i18n-ignore : journal
      };
    }

    const total = (list: readonly (number | undefined)[]) => list.reduce<number>((a, b) => a + (b ?? 0), 0);
    const clear = vals.every((v) => v === null || v === 0);
    // Les afficheurs viennent d'être remis à zéro : ils montraient des points avant, et n'en montrent plus. En partie, des
    // afficheurs tous éteints sont un clignotement (les points reviennent) : seul un zéro affiché est une remise à zéro.
    const reset = clear && total(this.held) > 0 && !warm && (!this.inGame || vals.some((v) => v === 0));
    const changed = vals.some((v, i) => v !== null && v !== this.held[i]);

    if (warm) {
      // Ce que montre la ROM au démarrage est la partie d'avant : la base, sans plus.
      vals.forEach((v, i) => {
        if (v !== null) this.held[i] = v;
      });
      this.before = this.held.map((v) => v ?? 0);
      this.armed = total(this.held) === 0;
      this.leapt = [];
    } else if (reset) {
      this.leapt = [];
      this.before = this.held.map((v) => v ?? 0);
      this.held = vals.map(() => 0);
      this.armed = true;
      if (this.inGame) this.lastActivity = at;
    } else {
      const beforeHeld = [...this.held];
      vals.forEach((v, i) => {
        if (v === null || v === this.held[i]) return;
        this.leapt[i] = !this.held[i];
        this.held[i] = v;
      });
      if (this.inGame) {
        if (changed) this.lastActivity = at;
      } else if (this.armed && vals.some((v, i) => v !== null && v > 0 && v !== this.before[i])) {
        this.inGame = true;
        this.lastActivity = at;
      } else if (!this.armed && total(beforeHeld) === 0 && total(this.held) === 0) {
        this.armed = true;
      }
    }
    if (this.inGame && at - this.lastActivity > this.idleMs) {
      this.inGame = false;
      this.armed = false;
      this.before = this.held.map((v) => v ?? 0);
    }
    return {
      sample: { at, inGame: this.inGame && !warm, ball: 0, scores: this.held.map((v) => v ?? 0) },
      shown: raw,
    };
  }

  private restart(key: string, count: number): void {
    this.key = key;
    this.committed = new Array<number | null | undefined>(count).fill(undefined);
    this.pending = new Array<{ v: number | null } | undefined>(count).fill(undefined);
    this.held = new Array<number | undefined>(count).fill(undefined);
    this.before = new Array<number>(count).fill(0);
    this.leapt = [];
    this.armed = false;
    this.inGame = false;
    this.firstAt = undefined;
  }
}
