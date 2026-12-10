// Test des coups de l'étape « Nudge et tilt » : le joueur tape sur sa caisse (à gauche, à droite, puis de
// face) et l'assistant en déduit, d'après ce que la carte mesure :
// - quel axe de la carte est le côté et lequel est l'avant (une carte montée de travers, ou un accéléromètre
//   dont X et Y sont échangés) ;
// - le sens de chaque axe (échelle négative dans [Input] Mapping.Nudge0.X / .Y pour l'inverser) ;
// - la force du nudge, réglée sur un coup réel.
//
// Pourquoi (décembre 2026) : beaucoup de joueurs n'arrivaient pas à régler le nudge. La carte, son
// orientation et la force de leurs coups varient, et l'assistant partait d'une force et d'un sens
// supposés (ceux d'un Pinscape à plat). VPX 10.8.1, lui, ne garde qu'un sens pour un coup de face : un Y
// négatif (NudgeIntentHandler : `nudge.y = min(accel.y, 0)`), et n'a plus de rotation de l'accéléromètre.
//
// Convention des axes (celle de VPX et du balancier de tilt.ts) : l'accéléromètre mesure l'accélération de
// la caisse. Un coup frappé sur le côté gauche la pousse vers la droite (X positif), un coup de face la
// pousse vers le fond (Y négatif) : c'est l'axe Y que VPX garde.

import { clampNudgeGain, nudgeFloor, NUDGE_GAIN } from './plunger';

const G = 9.80665;

/** Écart à la valeur au repos à partir duquel un coup commence (axe de -1 à 1). */
export const TAP_START = 0.04;
/** Un coup de moins que ça n'est pas pris : il ne sert pas à régler une force. */
export const TAP_MIN = 0.06;
/** Après un coup, on n'en lit pas d'autre pendant ce temps (ms) : le retour de la caisse n'est pas un coup. */
export const TAP_DEAD_MS = 500;
/**
 * Un coup se mesure sur son premier aller : il doit retomber sous la moitié de son sommet (ou changer de sens)
 * dans ce temps (ms). Un écart qui reste (la main appuyée sur la caisse, la caisse penchée) n'est pas un coup :
 * il devient le nouveau repos.
 */
const TAP_MAX_MS = 250;
/** Part de la valeur maximale sous laquelle le coup est fini. */
const TAP_FALL = 0.5;
/** Part de la longueur du coup que porte son axe dominant, à partir de laquelle il est « droit » (0,8 : au plus 37° de travers) ; sinon : en diagonale. */
export const TAP_AXIS_RATIO = 0.8;
/** La force règle un coup moyen à ce multiple du plancher de VPX (1 m/s², `nudgeFloor`) : VPX le prend sans hésiter. */
export const NUDGE_TARGET = 3;

export interface Tap {
  /** Valeurs lues de l'axe X et de l'axe Y de la carte au sommet du coup, repos retiré (de -1 à 1). */
  x: number;
  y: number;
  /** Longueur du vecteur. */
  magnitude: number;
}

/** Ce qu'une lecture dit d'un coup, par pas de 10 ms : suit la valeur au repos et repère le premier aller. */
export interface TapWatch {
  /** Valeur au repos de l'accéléromètre (moyenne lente). */
  baseline?: [number, number];
  /** Coup en cours : le plus grand écart vu. */
  tap?: { startedAt: number; peak: [number, number]; magnitude: number };
  /** Pas de nouveau coup avant cet instant. */
  quietUntil: number;
  /** Nombre de coups finis (change à chaque coup). */
  count: number;
  last?: Tap;
}

export function startTapWatch(): TapWatch {
  return { quietUntil: 0, count: 0 };
}

const BASELINE_ALPHA = 0.05;

/** Une lecture des deux axes (undefined : carte absente). Rend l'état suivant. */
export function feedTapWatch(watch: TapWatch, raw: { x: number; y: number } | undefined, now: number): TapWatch {
  if (!raw) return watch;
  const baseline = watch.baseline ?? [raw.x, raw.y];
  const dx = raw.x - baseline[0];
  const dy = raw.y - baseline[1];
  const magnitude = Math.hypot(dx, dy);
  const round = (v: number) => Math.round(v * 10000) / 10000;
  const tap = watch.tap;
  if (tap) {
    const elapsed = now - tap.startedAt;
    const reversed = dx * tap.peak[0] + dy * tap.peak[1] < 0;
    if (!reversed && magnitude > tap.magnitude) return { ...watch, baseline, tap: { ...tap, peak: [dx, dy], magnitude } };
    if (reversed || magnitude < tap.magnitude * TAP_FALL) {
      const done: Tap = { x: round(tap.peak[0]), y: round(tap.peak[1]), magnitude: round(tap.magnitude) };
      return { baseline, quietUntil: now + TAP_DEAD_MS, count: watch.count + 1, last: done };
    }
    // Toujours là : un nouveau repos, pas un coup.
    if (elapsed >= TAP_MAX_MS) return { baseline: [raw.x, raw.y], quietUntil: now, count: watch.count, ...(watch.last && { last: watch.last }) };
    return { ...watch, baseline };
  }
  if (now >= watch.quietUntil && magnitude >= TAP_START) return { ...watch, baseline, tap: { startedAt: now, peak: [dx, dy], magnitude } };
  // Calme (ou temps mort) : la valeur au repos suit, doucement.
  const calm = magnitude < TAP_START;
  const next: [number, number] = calm ? [baseline[0] + dx * BASELINE_ALPHA, baseline[1] + dy * BASELINE_ALPHA] : baseline;
  return { ...watch, baseline: next };
}

// ---------------------------------------------------------------------------
// Orientation, d'après trois coups

export type TapStep = 'left' | 'right' | 'front';
export const TAP_STEPS: readonly TapStep[] = ['left', 'right', 'front'];

export type TapProblem =
  /** Coup trop faible pour servir. */
  | 'weak'
  /** Coup en diagonale : ni côté ni face. */
  | 'diagonal'
  /** « À droite » tapé du même côté que « à gauche ». */
  | 'wrong-side'
  /** « De face » tapé sur le côté (même axe que les coups de côté). */
  | 'wrong-axis';

/** Axe dominant d'un coup (0 : X de la carte, 1 : Y) et part de sa longueur qu'il porte. */
function dominant(v: { x: number; y: number }): { axis: 0 | 1; ratio: number } {
  const ax = Math.abs(v.x);
  const ay = Math.abs(v.y);
  const length = Math.hypot(v.x, v.y);
  return { axis: ax >= ay ? 0 : 1, ratio: length > 0 ? Math.max(ax, ay) / length : 0 };
}

const component = (v: { x: number; y: number }, axis: 0 | 1) => (axis === 0 ? v.x : v.y);

/** Ce que le coup du pas donne, à la suite des précédents : un défaut à signaler au joueur, ou rien. */
export function checkTap(step: TapStep, tap: Tap, before: Partial<Record<TapStep, Tap>>): TapProblem | undefined {
  if (tap.magnitude < TAP_MIN) return 'weak';
  if (dominant(tap).ratio < TAP_AXIS_RATIO) return 'diagonal';
  const left = before.left;
  if (step === 'right' && left && left.x * tap.x + left.y * tap.y >= 0) return 'wrong-side';
  if (step === 'front' && left && dominant(left).axis === dominant(tap).axis) return 'wrong-axis';
  return undefined;
}

/** Axes et sens à écrire pour que le côté soit X (gauche = positif) et l'avant Y (face = négatif). */
export interface NudgeOrientation {
  /** Vrai : l'axe X de la carte est l'avant et son Y le côté ; X et Y sont échangés. */
  swap: boolean;
  invertX: boolean;
  invertY: boolean;
}

/** Orientation déduite des trois coups ; undefined s'ils ne dessinent pas un côté et un avant. */
export function orientationFromTaps(taps: Record<TapStep, Tap>): NudgeOrientation | undefined {
  // Gauche moins droite : le repos s'annule, le côté reste.
  const side = { x: taps.left.x - taps.right.x, y: taps.left.y - taps.right.y };
  const s = dominant(side);
  const f = dominant(taps.front);
  if (s.ratio < TAP_AXIS_RATIO || f.ratio < TAP_AXIS_RATIO || s.axis === f.axis) return undefined;
  return {
    swap: s.axis === 1,
    invertX: component(side, s.axis) < 0,
    invertY: component(taps.front, f.axis) > 0,
  };
}

/** Force d'un coup brut dans VPX, en m/s² (GamepadNudge : valeur × force × Strength × g/2). */
export function tapAcceleration(raw: number, gain: number, strength = 1): number {
  return raw * gain * strength * (G / 2);
}

/** Un coup rapporté au plancher de VPX : 1 = juste à la limite (sous 1, VPX l'ignore). */
export function tapOverFloor(raw: number, gain: number, strength = 1): number {
  return raw / nudgeFloor(gain, strength);
}

export interface GainChoice {
  gain: number;
  /** Même à la force maximale, le coup moyen reste sous la cible : carte à gros calibre ou coups trop doux. */
  weak: boolean;
  /** Coup moyen, de 0 à 1. */
  mean: number;
}

/** Force qui met le coup moyen à NUDGE_TARGET fois le plancher de VPX (arrondie vers le haut au pas de l'écran). */
export function calibrateGain(magnitudes: number[], strength = 1): GainChoice {
  const usable = magnitudes.filter((m) => Number.isFinite(m) && m > 0);
  const mean = usable.length ? usable.reduce((a, b) => a + b, 0) / usable.length : 0;
  if (mean <= 0) return { gain: NUDGE_GAIN.start, weak: true, mean: 0 };
  const ideal = (NUDGE_TARGET * nudgeFloor(1, strength)) / mean;
  const grain = ideal < 4 ? NUDGE_GAIN.step : ideal < 8 ? 0.5 : 1;
  const gain = clampNudgeGain(Math.ceil(Math.round((ideal / grain) * 1e6) / 1e6) * grain);
  return { gain, weak: ideal > NUDGE_GAIN.max, mean: Math.round(mean * 10000) / 10000 };
}

// ---------------------------------------------------------------------------
// Le test, pas à pas

/** Le suivi d'une paire d'axes : où en sont ses coups. */
interface PairTest {
  step: TapStep | 'done';
  watch: TapWatch;
  taps: Partial<Record<TapStep, Tap>>;
  problem?: TapProblem;
}

/** Une autre paire d'axes de la carte que celle réglée (RX/RY quand l'accéléromètre est réglé sur X/Y), suivie en même temps. */
export interface AltPair extends PairTest {
  /** Indices des axes de la carte : le côté d'abord, puis l'avant. */
  pair: [number, number];
}

/** Paires d'axes essayées en plus de celle réglée : X/Y (0, 1) et RX/RY (3, 4). Jamais le lanceur (axe 2) ni sa vitesse (axe 5). */
export const NUDGE_PAIRS: readonly (readonly [number, number])[] = [
  [0, 1],
  [3, 4],
];

export interface NudgeTest extends PairTest {
  /** La paire réglée est suivie par les champs ci-dessus ; ceux-ci sont les autres, lues en même temps. */
  alts: AltPair[];
}

const rank = (s: TapStep | 'done') => (s === 'done' ? TAP_STEPS.length : TAP_STEPS.indexOf(s));

/** Test neuf ; `alts` : les indices des autres paires d'axes à surveiller (voir NUDGE_PAIRS). */
export function startNudgeTest(alts: readonly (readonly [number, number])[] = []): NudgeTest {
  return { step: 'left', watch: startTapWatch(), taps: {}, alts: alts.map((pair) => ({ pair: [pair[0], pair[1]], step: 'left', watch: startTapWatch(), taps: {} })) };
}

function feedPair<T extends PairTest>(test: T, raw: { x: number; y: number } | undefined, now: number): T {
  if (test.step === 'done') return test;
  const watch = feedTapWatch(test.watch, raw, now);
  if (watch.count === test.watch.count || !watch.last) return { ...test, watch };
  const step = test.step;
  const problem = checkTap(step, watch.last, test.taps);
  if (problem) return { ...test, watch, problem };
  const taps = { ...test.taps, [step]: watch.last };
  const next = TAP_STEPS[TAP_STEPS.indexOf(step) + 1];
  const { problem: _gone, ...rest } = test;
  return { ...rest, step: next ?? 'done', watch, taps } as T;
}

/**
 * Une lecture des axes de la carte (valeurs brutes de -1 à 1, sans inversion ni échange) : `raw` pour la
 * paire réglée, `all` (tous les axes de la carte) pour les autres paires.
 */
export function feedNudgeTest(test: NudgeTest, raw: { x: number; y: number } | undefined, now: number, all?: readonly number[]): NudgeTest {
  const main = feedPair(test, raw, now);
  const alts = test.alts.map((alt) => {
    const x = all?.[alt.pair[0]];
    const y = all?.[alt.pair[1]];
    return feedPair(alt, x === undefined || y === undefined ? undefined : { x, y }, now);
  });
  return { ...main, alts };
}

/** Paire qui a fini la première (la réglée en cas d'égalité) : undefined tant qu'aucune n'a fini. */
function finished(test: NudgeTest): { pair?: [number, number]; taps: Partial<Record<TapStep, Tap>> } | undefined {
  if (test.step === 'done') return { taps: test.taps };
  const alt = test.alts.find((a) => a.step === 'done');
  return alt && { pair: alt.pair, taps: alt.taps };
}

/** Avancement à montrer au joueur : le pas et le défaut de la paire la plus avancée (la réglée en cas d'égalité). */
export function nudgeTestProgress(test: NudgeTest): { step: TapStep | 'done'; problem?: TapProblem } {
  let lead: PairTest = test;
  for (const alt of test.alts) if (rank(alt.step) > rank(lead.step)) lead = alt;
  return { step: lead.step, ...(lead.problem && { problem: lead.problem }) };
}

export interface NudgeTestResult {
  /** Axes de la carte (côté, avant) trouvés en bougeant à la place de ceux réglés : l'accéléromètre est ailleurs (RX/RY). Absent : la paire réglée a bougé. */
  pair?: [number, number];
  orientation: NudgeOrientation;
  gain: GainChoice;
}

/** Résultat du test fini ; undefined si les trois coups ne donnent pas un côté et un avant (le test se refait). */
export function nudgeTestResult(test: NudgeTest, strength = 1): NudgeTestResult | undefined {
  const done = finished(test);
  if (!done) return undefined;
  const { left, right, front } = done.taps;
  if (!left || !right || !front) return undefined;
  const orientation = orientationFromTaps({ left, right, front });
  if (!orientation) return undefined;
  return { ...(done.pair && { pair: done.pair }), orientation, gain: calibrateGain([left, right, front].map((t) => t.magnitude), strength) };
}
