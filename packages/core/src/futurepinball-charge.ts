// i18n-ignore-file : lignes du journal de la borne (relevé de la charge d'une partie de Future Pinball).
// Charge pendant une partie de Future Pinball : ce que prennent le jeu (processeur et moteur 3D de la carte
// graphique) et Cyber Pinball (processeur, carte graphique), relevé toutes les quelques secondes. Future Pinball
// n'a pas de plugin qui compte ses images (VPX en a un : vpxcadence.ts), et le comptage des présentations
// (ETW, PresentMon) demande les droits d'administrateur que l'appli n'a pas : on ne mesure donc pas la cadence,
// on mesure ce qui la fait tomber, et on dit au journal quand le menu ou le jeu en est la cause probable.
//
// Les seuils sont des repères de lecture, pas des réglages : ils nomment ce qui est anormal pour un menu censé
// dormir pendant la partie, et ce qui désigne le jeu lui-même comme limite (un cœur plein, une carte pleine).
// Pas de changement de comportement à partir de ce relevé : il sert à la preuve et à la comparaison avant / après.

import { LOAD_PARTS, PART_LABELS, type LoadPart } from './game-load';

/** Un relevé : en pourcentage d'un cœur (processeur) ou d'une carte (moteur 3D). */
export interface FpLoadSample {
  /** Cyber Pinball, par part (processus principal, GPU de Chromium, pages, autres). */
  ours: Record<LoadPart, number>;
  /** Future Pinball (jeu et lanceur) : processeur, en pourcentage d'un cœur. */
  fp?: number;
  /** Le fil le plus chargé du jeu, en pourcentage d'un cœur : le rendu tient sur un fil, le total du processus additionne tous les autres (son, physique, scripts). */
  fpThread?: number;
  /** Moteur 3D de la carte graphique : le jeu, Cyber Pinball, tous les processus. */
  gpuFp?: number;
  gpuOurs?: number;
  gpuAll?: number;
}

/** Cyber Pinball doit dormir pendant la partie : au-delà, en pourcentage d'un cœur (médiane), il travaille encore. */
export const FP_MENU_BUSY_CPU = 10;
/** Le menu prend du moteur 3D de la carte pendant la partie : au-delà, en pourcentage (médiane), il partage la carte avec le jeu. */
export const FP_MENU_BUSY_GPU = 5;
/** Un fil de Future Pinball est plein : au-delà, en pourcentage d'un cœur (médiane de son fil le plus chargé), le processeur limite la cadence. */
export const FP_CORE_BOUND_CPU = 90;
/** La carte est pleine : au-delà, en pourcentage de la carte (médiane, tous processus), elle limite le jeu. */
export const FP_GPU_BOUND = 92;
/** Moins de relevés que cela : trop court pour conclure (partie de quelques secondes). */
export const FP_MIN_SAMPLES = 3;

export type FpLoadFindingKind = 'menu-cpu' | 'menu-gpu' | 'fp-cpu-bound' | 'gpu-bound';

export interface FpLoadFinding {
  kind: FpLoadFindingKind;
  /** Phrase du journal. */
  message: string;
}

function median(values: number[]): number | undefined {
  if (!values.length) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function defined(samples: FpLoadSample[], pick: (s: FpLoadSample) => number | undefined): number[] {
  return samples.map(pick).filter((v): v is number => v !== undefined);
}

function oursTotal(s: FpLoadSample): number {
  return LOAD_PARTS.reduce((sum, part) => sum + s.ours[part], 0);
}

function percent(n: number): string {
  return `${(Math.round(n * 10) / 10).toLocaleString('fr-FR')} %`;
}

/** Médiane et pointe d'une série (jamais vide ici). */
function spread(values: number[]): string {
  return `${percent(median(values)!)} (pointe ${percent(Math.max(...values))})`;
}

/** Fréquence de l'écran du playfield et réglage du jeu : de quoi lire la charge (VerticalSync colle le jeu à l'écran). */
export interface FpRefresh {
  playfieldHz?: number;
  verticalSync?: boolean;
}

/** Ligne du journal à la fin d'une partie ; rien si moins de FP_MIN_SAMPLES relevés. */
export function fpLoadReport(samples: FpLoadSample[], sampleMs: number, refresh: FpRefresh = {}): string | undefined {
  if (samples.length < FP_MIN_SAMPLES) return undefined;
  const parts: string[] = [];
  const fp = defined(samples, (s) => s.fp);
  if (fp.length) parts.push(`jeu : processeur ${spread(fp)} d'un cœur en tout`);
  const thread = defined(samples, (s) => s.fpThread);
  if (thread.length) parts.push(`fil le plus chargé ${spread(thread)}`);
  const gpuFp = defined(samples, (s) => s.gpuFp);
  if (gpuFp.length) parts.push(`carte ${spread(gpuFp)}`);
  const ours = samples.map(oursTotal);
  const detail = LOAD_PARTS.map((part) => `${PART_LABELS[part]} ${percent(median(samples.map((s) => s.ours[part]))!)}`).join(', ');
  parts.push(`Cyber Pinball : processeur ${spread(ours)} d'un cœur (${detail})`);
  const gpuOurs = defined(samples, (s) => s.gpuOurs);
  if (gpuOurs.length) parts.push(`carte ${spread(gpuOurs)}`);
  const gpuAll = defined(samples, (s) => s.gpuAll);
  if (gpuAll.length) parts.push(`carte, tous processus : ${spread(gpuAll)}`);
  const screen = refresh.playfieldHz ? ` ; écran du playfield ${(Math.round(refresh.playfieldHz * 100) / 100).toLocaleString('fr-FR')} Hz${refresh.verticalSync === undefined ? '' : `, VerticalSync ${refresh.verticalSync ? 'actif' : 'coupé'}`}` : '';
  return `Charge pendant la partie de Future Pinball (médianes) : ${parts.join(' ; ')}${screen} ; ${samples.length} relevés sur ${Math.round((samples.length * sampleMs) / 1000)} s.`;
}

/** Ce que le relevé désigne : le menu qui travaille pendant la partie, le jeu limité par le processeur ou par la carte. */
export function fpLoadFindings(samples: FpLoadSample[]): FpLoadFinding[] {
  if (samples.length < FP_MIN_SAMPLES) return [];
  const findings: FpLoadFinding[] = [];
  const menuCpu = median(samples.map(oursTotal))!;
  if (menuCpu >= FP_MENU_BUSY_CPU) {
    findings.push({ kind: 'menu-cpu', message: `Cyber Pinball prend ${percent(menuCpu)} d'un cœur pendant la partie (médiane) : le menu ne dort pas, des fenêtres dessinent encore derrière le jeu.` });
  }
  const gpuOurs = defined(samples, (s) => s.gpuOurs);
  const menuGpu = median(gpuOurs);
  if (menuGpu !== undefined && menuGpu >= FP_MENU_BUSY_GPU) {
    findings.push({ kind: 'menu-gpu', message: `Cyber Pinball prend ${percent(menuGpu)} de la carte graphique pendant la partie (médiane) : il la partage avec le jeu.` });
  }
  // Le total du processus dépasse un cœur dès que le jeu a plusieurs fils actifs (125,9 % mesurés le 19/12/2026 sans
  // qu'aucun soit plein) : seul le fil le plus chargé dit si le processeur limite la cadence.
  const thread = median(defined(samples, (s) => s.fpThread));
  if (thread !== undefined && thread >= FP_CORE_BOUND_CPU) {
    findings.push({ kind: 'fp-cpu-bound', message: `Un fil de Future Pinball occupe ${percent(thread)} d'un cœur (médiane) : il est plein, le processeur limite la cadence.` });
  }
  const gpuAll = median(defined(samples, (s) => s.gpuAll));
  if (gpuAll !== undefined && gpuAll >= FP_GPU_BOUND) {
    findings.push({ kind: 'gpu-bound', message: `La carte graphique est à ${percent(gpuAll)} (médiane) : elle limite la cadence du jeu.` });
  }
  return findings;
}
