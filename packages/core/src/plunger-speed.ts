// Vitesse du tir mesurée par la carte du lanceur : ce que VPX en fera, et si l'axe de vitesse est
// fiable. Étape « Lanceur » de l'assistant.
//
// VPX 10.8.1 (PlungerHandler.cpp, PlungerSensor::GetHitVelocity) :
// - si « Mapping.Plunger0.Velocity » est réglé, la vitesse du tir est la valeur de cet axe, telle
//   quelle (après sa zone morte, sa limite et son échelle) ;
// - sinon, elle est calculée depuis la position : le recul le plus grand des 100 dernières
//   millisecondes, fois 100/13 (le facteur du lanceur au clavier), négative vers l'avant.
// La disposition par défaut de VPX pour un Pinscape ne règle que la position (SDLInputHandler.h, « leaving
// the users to decide if they want to use velocities as well (with a recent enough firmware) »). Un firmware
// ancien, ou une carte qui ne mesure pas la vitesse, y envoie une valeur trop faible : le tir devient mou
// (rapport d'un joueur, décembre 2026, réglé en passant la vitesse sur « non »).
//
// L'assistant ne propose donc plus l'axe de vitesse d'office. Il mesure un tir en direct : la
// vitesse de l'axe, relevée autour du lâcher, doit donner une force proche de celle que VPX calculerait
// depuis la position ; alors seulement la ligne « Vitesse mesurée par la carte » est offerte. La jauge du
// dernier tir montre la force que VPX utilisera vraiment : celle de l'axe de vitesse s'il est réglé, celle
// de la position sinon.

import { PINSCAPE_AXES, PINSCAPE_PLUNGER_SPEED_SCALE } from './plunger';

/** Vitesse de VPX d'un tir à fond (PlungerHandler.cpp : recul × 100/13). */
export const FULL_SHOT_SPEED = 100 / 13;

/** Valeur brute de l'axe de vitesse en dessous de laquelle la carte n'a rien mesuré (bruit). */
export const SPEED_FLAT = 0.03;
/** Recul à partir duquel un tir sert à juger l'axe de vitesse : un petit tir ne dit rien. */
export const SPEED_MIN_APEX = 0.4;
/** La force de la carte, en part de la force calculée depuis la position, qu'on tient pour cohérente. */
export const SPEED_COHERENT = { min: 0.6, max: 1.6 } as const;
/** Pendant ce temps (ms) après le lâcher, l'axe de vitesse compte : la carte la garde une soixantaine de millisecondes. */
export const SPEED_WINDOW_MS = 300;
/** Et avant le lâcher détecté (ms) : la position revient au repos après que la vitesse a été vue. */
const SPEED_LOOKBACK_MS = 300;

/** Axe de vitesse que la carte pourrait offrir : RZ d'une carte à six axes, si le lanceur n'y est pas. */
export function speedCandidateAxis(axes: number, plungerAxis: number): number | undefined {
  return axes > PINSCAPE_AXES.plungerSpeed && plungerAxis !== PINSCAPE_AXES.plungerSpeed ? PINSCAPE_AXES.plungerSpeed : undefined;
}

/**
 * Force du tir (0 à 1) que VPX tirerait d'une valeur brute de l'axe de vitesse : l'échelle de VPX
 * (12,5, négative si l'axe est inversé), puis vers l'avant = négatif. Un axe dans le mauvais sens
 * donne 0 : VPX y lirait un tir vers l'arrière.
 */
export function speedForce(raw: number, reversed: boolean): number {
  const scaled = raw * (reversed ? -PINSCAPE_PLUNGER_SPEED_SCALE : PINSCAPE_PLUNGER_SPEED_SCALE);
  return Math.max(0, Math.min(1, -scaled / FULL_SHOT_SPEED));
}

export type SpeedVerdict =
  /** La carte mesure une vitesse proche de celle que VPX calculerait : elle peut servir. */
  | 'coherent'
  /** Vitesse mesurée, mais loin de la position (trop faible : tir mou ; trop forte) : à ne pas utiliser. */
  | 'off'
  /** Rien mesuré : l'axe ne bouge pas au tir (firmware sans vitesse). */
  | 'flat'
  /** Recul trop petit pour juger. */
  | 'short';

/** Un tir vu par l'axe de vitesse. */
export interface SpeedShot {
  /** Valeur brute (signée) la plus grande de l'axe autour du lâcher. */
  raw: number;
  /** Recul du lanceur au lâcher, de 0 à 1 : la force que VPX calculerait depuis la position. */
  apex: number;
  verdict: SpeedVerdict;
  /** Force de la carte rapportée à celle de la position (1 : la même). */
  ratio: number;
  /** Sens à donner à l'échelle pour que VPX lise un tir vers l'avant (négatif) : vrai si la valeur brute est positive. */
  reversed: boolean;
}

/** Ce que l'axe de vitesse a donné pour un tir de ce recul. */
export function judgeSpeed(raw: number, apex: number): SpeedShot {
  const reversed = raw > 0;
  const force = speedForce(raw, reversed);
  const ratio = apex > 0 ? force / apex : 0;
  const verdict: SpeedVerdict = Math.abs(raw) < SPEED_FLAT ? 'flat' : apex < SPEED_MIN_APEX ? 'short' : ratio >= SPEED_COHERENT.min && ratio <= SPEED_COHERENT.max ? 'coherent' : 'off';
  return { raw, apex, verdict, ratio: Math.round(ratio * 100) / 100, reversed };
}

export interface SpeedWatch {
  /** Valeurs récentes de l'axe de vitesse : [instant en ms, valeur brute]. */
  recent: [number, number][];
  /** Tir en cours de relevé : la plus grande valeur vue (signée) jusqu'à `until`. */
  window?: { until: number; peak: number; apex: number };
  /** Dernier tir relevé en entier. */
  last?: SpeedShot;
}

export function startSpeedWatch(): SpeedWatch {
  return { recent: [] };
}

const biggest = (a: number, b: number) => (Math.abs(b) > Math.abs(a) ? b : a);

/**
 * Une lecture de l'axe de vitesse (undefined : pas d'axe à lire) ; `shot` : le lanceur vient d'être
 * lâché (watchShot), avec son recul. Le relevé du tir dure SPEED_WINDOW_MS, puis devient `last`.
 */
export function watchSpeed(watch: SpeedWatch, raw: number | undefined, now: number, shot?: { apex: number }): SpeedWatch {
  const recent = [...watch.recent.filter(([at]) => now - at <= SPEED_LOOKBACK_MS), ...(raw === undefined ? [] : [[now, raw] as [number, number]])];
  let { window, last } = watch;
  if (window && now > window.until) {
    last = judgeSpeed(window.peak, window.apex);
    window = undefined;
  }
  if (shot) {
    if (window) last = judgeSpeed(window.peak, window.apex);
    window = { until: now + SPEED_WINDOW_MS, peak: recent.reduce((peak, [, v]) => biggest(peak, v), 0), apex: shot.apex };
  } else if (window && raw !== undefined) {
    window = { ...window, peak: biggest(window.peak, raw) };
  }
  return { recent, ...(window && { window }), ...(last && { last }) };
}

/** Le tir que la jauge doit montrer : celui en cours de relevé (il monte jusqu'à la fin de la fenêtre), sinon le dernier. */
export function currentSpeedShot(watch: SpeedWatch): SpeedShot | undefined {
  return watch.window ? judgeSpeed(watch.window.peak, watch.window.apex) : watch.last;
}
