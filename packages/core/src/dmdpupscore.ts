// Pack et score dans la fenêtre du DMD : que montre la fenêtre « Score View » de VPX quand un PuP-Pack y dessine ?
//
// VPX 10.8.1 n'a qu'une fenêtre pour le DMD : le rendu annexe de plus haute priorité ([ScoreView] Priority.*) y dessine
// seul, et le plugin PUP ne dessine jamais le DMD de la table. Un pack qui occupe l'écran 5 d'un FullDMD (vidéo 16:9
// pleine, rectangle noir vide prévu pour le score) cache donc le score de FlexDMD ou de la ROM. Le plugin
// « CyberPinballDmd » (pup-dmd.cpp) sait désormais dessiner le pack sur toute la fenêtre, puis le score par-dessus,
// dans un rectangle : c'est le réglage « PuP-Pack et score ».
//
// Quatre valeurs, une par table (.info, CyberPinball.dmdScore ; absente : Automatique) :
//   auto  : « PuP-Pack et score » quand la borne est un FullDMD, que le pack dessine l'écran 5, que la table dessine un
//           DMD, que le pack n'écrit pas le score lui-même et que le DMD n'est pas masqué ; sinon rien ne change.
//           Avant cela : « score » quand le .directb2s montre déjà le score sur son propre FullDMD (b2sDmdScore, b2sdmd.ts) ;
//   both  : le pack sur toute la fenêtre, le score par-dessus dans son rectangle ;
//   pack  : le pack seul (le score de la table n'est pas dessiné) ;
//   score : le score seul (le DMD de la table, ou le FullDMD de son .directb2s, passe devant le pack : [ScoreView] Priority.PUP = 0, posé par la
//           réparation pupHidesDmd, doctor.ts ; les priorités d'une autre partie sont retirées avant elle,
//           dmdplace.ts withoutScorePriorities, sinon elle les prendrait pour celles du joueur).
//
// Les quatre valeurs et la place du score se changent PENDANT la partie (retour d'essai du 12/12/2026 : il
// fallait relancer la table pour voir chaque changement). VPX ne lit ses priorités qu'au lancement : avec un
// plugin capable, elles sont donc posées quel que soit le réglage, et c'est le plugin qui montre l'un, l'autre ou les
// deux, d'après un fichier que le menu en partie réécrit (scoreDirectText ; app/src/score-direct.ts).
//
// La place du score réglée par le joueur est gardée à part de celle de la fenêtre du DMD (dmdplace.ts, `scores`) : une
// place de fenêtre, souvent d'avant le pack, tomberait n'importe où sur son image.
//
// Ici, rien que du calcul : les fichiers sont écrits par app/src/dmd-score.ts, le dessin est dans le plugin natif.

import { centeredDmdBand } from './dmdscreen';
import { t } from './i18n';
import type { FrameRect } from './fulldmdframe';
import type { ScreenZone } from './model';
import type { TableInfoFile } from './tables';

export type DmdScoreMode = 'auto' | 'both' | 'pack' | 'score';

/** Dans l'ordre où la ligne du menu les propose. */
export const DMD_SCORE_MODES: readonly DmdScoreMode[] = ['auto', 'both', 'pack', 'score'];

const isMode = (v: unknown): v is DmdScoreMode => typeof v === 'string' && (DMD_SCORE_MODES as readonly string[]).includes(v);

/** Le réglage de la table ; Automatique quand il n'y en a pas (ou qu'il est illisible). */
export function dmdScoreModeOf(info: TableInfoFile | undefined): DmdScoreMode {
  const v = (info?.CyberPinball as Record<string, unknown> | undefined)?.dmdScore;
  return isMode(v) ? v : 'auto';
}

/** Le .info avec le réglage ; Automatique retire la clé (et la section de Cyber Pinball si elle reste vide). */
export function withDmdScoreMode<T extends TableInfoFile>(info: T, mode: DmdScoreMode): T {
  const own = { ...((info.CyberPinball as Record<string, unknown> | undefined) ?? {}) };
  if (mode === 'auto') delete own.dmdScore;
  else own.dmdScore = mode;
  const next = { ...info } as T;
  if (Object.keys(own).length) (next as TableInfoFile).CyberPinball = own;
  else delete (next as TableInfoFile).CyberPinball;
  return next;
}

/** Valeur suivante (ou précédente) de la ligne du menu, en boucle. */
export function nextDmdScoreMode(mode: DmdScoreMode, step: 1 | -1 = 1): DmdScoreMode {
  const n = DMD_SCORE_MODES.length;
  return DMD_SCORE_MODES[(DMD_SCORE_MODES.indexOf(mode) + step + n) % n]!;
}

export function dmdScoreModeWord(mode: DmdScoreMode): string {
  return { auto: t('Automatique'), both: t('PuP-Pack et score'), pack: t('PuP-Pack seul'), score: t('Score seul') }[mode];
}

/** Ce que la fenêtre montrera : le réglage, une fois les faits de la table et de la borne pris en compte. */
export type DmdScoreEffect = 'both' | 'pack' | 'score' | 'asIs';

export interface DmdScoreFacts {
  /** La borne a un FullDMD. */
  fullDmd: boolean;
  /** Écran du pack qui dessine dans la fenêtre du DMD (pupDmdRoot) ; undefined : le pack n'y dessine pas. */
  packRoot: 1 | 5 | undefined;
  /** Le script de la table dessine un DMD (FlexDMD, UltraDMD, ROM : ScriptFacts.drawsDmd). */
  drawsDmd: boolean;
  /** Le script du pack écrit le score lui-même (labels : ScriptFacts.pup.labels). */
  packWritesScore: boolean;
  /** Le DMD de jeu est masqué pour cette table. */
  dmdHidden: boolean;
  /** Le plugin installé sait dessiner le score devant le pack (pupScoreCapable). Sinon : comportement d'avant. */
  pluginCapable: boolean;
  /** Une ligne [ScoreView] Priority.PUP du .ini de la table n'est pas de Cyber Pinball : elle est au joueur. */
  playerPriority: boolean;
  /** Le .directb2s montre le score sur son propre FullDMD (b2sDmdScore) : c'est lui que la table veut dans la fenêtre. */
  b2sDmdScore?: boolean;
}

/**
 * Ce que la partie fera. `asIs` : rien de nouveau, le comportement d'avant (réparation pupHidesDmd, pack devant sur un
 * FullDMD à écran 5). Pas de pack dans la fenêtre du DMD : `asIs` et la ligne du menu est cachée.
 */
export function resolveDmdScore(mode: DmdScoreMode, f: DmdScoreFacts): { effect: DmdScoreEffect; automatic: boolean } {
  if (!f.packRoot) return { effect: 'asIs', automatic: mode === 'auto' };
  if (mode === 'both') return { effect: f.pluginCapable ? 'both' : 'asIs', automatic: false };
  if (mode === 'pack' || mode === 'score') return { effect: mode, automatic: false };
  const free = !f.packWritesScore && !f.dmdHidden && f.pluginCapable && !f.playerPriority;
  // Le plugin laisse alors la fenêtre au rendu suivant : celui du .directb2s (B2S 50), PUP étant retiré.
  if (f.b2sDmdScore && free) return { effect: 'score', automatic: true };
  const both = f.fullDmd && f.packRoot === 5 && f.drawsDmd && free;
  return { effect: both ? 'both' : 'asIs', automatic: true };
}

/**
 * Priorités [ScoreView] du .ini de la table qui font passer le plugin en tête (VPX les borne à 100) et retirent PUP, que le
 * plugin dessine lui-même. VPX ne les lit qu'au lancement : posées dans les trois cas, c'est le plugin qui change ce que la
 * fenêtre montre pendant la partie (scoreDirectText).
 */
export const SCORE_ON_PUP_PRIORITIES: Readonly<Record<string, string>> = { 'Priority.CyberPinballDmd.Pup': '100', 'Priority.PUP': '-1' };

/** Clés que Cyber Pinball pose dans [ScoreView] : celles du plugin, dès qu'il tient la fenêtre dans cette partie (`plugin`). */
export function scoreViewKeys(plugin: boolean): Record<string, string> {
  return plugin ? { ...SCORE_ON_PUP_PRIORITIES } : {};
}

/** D'où vient le rectangle du score. */
export type ScoreRectSource = 'place' | 'frame' | 'band' | 'window';

export interface ScoreRectInput {
  /** Place du score réglée par le joueur pour cette table (scorePlaceOf ; fractions de l'écran du DMD). */
  place?: ScreenZone;
  /** Zone générale du DMD sur son écran (fractions) : la fenêtre du pack. */
  window: ScreenZone;
  /** Cadre cherché dans l'image ou la vidéo de l'écran du pack (fractions de l'image) ; null : cherché, pas trouvé. */
  frame?: FrameRect | null;
  /** Taille en pixels de la fenêtre du DMD, pour la bande 4:1. */
  windowSize?: { width: number; height: number };
}

const MIN_PART = 0.04;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

function normalised(r: FrameRect): FrameRect | undefined {
  const x = clamp01(r.x);
  const y = clamp01(r.y);
  const right = clamp01(r.x + r.width);
  const bottom = clamp01(r.y + r.height);
  return right - x >= MIN_PART && bottom - y >= MIN_PART ? { x, y, width: right - x, height: bottom - y } : undefined;
}

/**
 * Rectangle du score dans la fenêtre du DMD, en fractions de la fenêtre : la place du score réglée par le joueur pour la
 * table, la fenêtre du pack prenant toute la zone ; sinon le cadre du pack ; sinon la bande 4:1
 * centrée ; une fenêtre déjà 4:1 : toute la fenêtre.
 */
export function scoreRect(input: ScoreRectInput): { rect: FrameRect; source: ScoreRectSource } {
  const w = input.window;
  if (input.place && w.width > 0 && w.height > 0) {
    const rel = normalised({ x: (input.place.x - w.x) / w.width, y: (input.place.y - w.y) / w.height, width: input.place.width / w.width, height: input.place.height / w.height });
    if (rel) return { rect: rel, source: 'place' };
  }
  const frame = input.frame && normalised(input.frame);
  if (frame) return { rect: frame, source: 'frame' };
  const size = input.windowSize ?? { width: 1920, height: 1080 };
  const band = centeredDmdBand(size);
  if (band.width >= 0.999 && band.height >= 0.999) return { rect: { x: 0, y: 0, width: 1, height: 1 }, source: 'window' };
  return { rect: { x: band.x, y: band.y, width: band.width, height: band.height }, source: 'band' };
}

/** Le rectangle du score (fractions de la fenêtre) en zone de l'écran du DMD, telle que le menu en partie la règle. */
export function scoreRectZone(rect: FrameRect, window: ScreenZone): ScreenZone {
  return { x: window.x + rect.x * window.width, y: window.y + rect.y * window.height, width: rect.width * window.width, height: rect.height * window.height };
}

/** La zone du score ramenée dans la fenêtre du pack : glissée, et réduite seulement si elle est plus grande. */
export function scoreZoneInWindow(zone: ScreenZone, window: ScreenZone): ScreenZone {
  const width = Math.min(zone.width, window.width);
  const height = Math.min(zone.height, window.height);
  const x = Math.min(Math.max(zone.x, window.x), window.x + window.width - width);
  const y = Math.min(Math.max(zone.y, window.y), window.y + window.height - height);
  const whole = width === zone.width && height === zone.height;
  return { x, y, width, height, ...(whole && zone.aspect && { aspect: zone.aspect }) };
}

/** Variable d'environnement de VPX qui porte le rectangle au plugin (pup-dmd.cpp). */
export const SCORE_ENV = 'CYBERPINBALL_PUP_SCORE';
/** Ce que la fenêtre montre au départ (ScoreShown). */
export const SCORE_MODE_ENV = 'CYBERPINBALL_PUP_SCORE_MODE';
/** Le fichier qui change l'un et l'autre pendant la partie. */
export const SCORE_DIRECT_ENV = 'CYBERPINBALL_PUP_SCORE_DIRECT';
export const SCORE_DIRECT_FILE = 'score-direct.txt';
/** Le plugin pose ce fichier à côté en démarrant : il lira le réglage pendant la partie. */
export const SCORE_DIRECT_READY_SUFFIX = '.pret';

/** Ce que le plugin dessine dans la fenêtre du DMD : pack et score, pack seul, ou score seul. */
export type ScoreShown = 'both' | 'pack' | 'score';

/** Le réglage pendant la partie, tel que le plugin le lit (pup-score-geom.h, lireDirect) ; le pid : jamais celui d'une partie d'avant. */
export function scoreDirectText(pid: number, shown: ScoreShown, rect: FrameRect): string {
  return `pid ${pid}\nmode ${shown}\nzone ${scoreEnvValue(rect)}\n`;
}

/** Le plugin de cette partie (pid de VPX) s'est annoncé. */
export function scoreDirectReady(text: string | undefined, pid: number): boolean {
  const lines = (text ?? '').split(/\r?\n/);
  return lines[0] === `pid ${pid}` && lines.includes('score');
}

/** « gauche,haut,droite,bas » en millièmes de la fenêtre. */
export function scoreEnvValue(rect: FrameRect): string {
  const m = (v: number) => Math.round(clamp01(v) * 1000);
  return [m(rect.x), m(rect.y), m(rect.x + rect.width), m(rect.y + rect.height)].join(',');
}

/** Le rectangle d'une valeur de scoreEnvValue ; undefined si elle ne tient pas debout. */
export function parseScoreEnv(value: string | undefined): FrameRect | undefined {
  const parts = (value ?? '').split(',').map((s) => Number.parseInt(s.trim(), 10));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return undefined;
  const [l, tp, r, b] = parts as [number, number, number, number];
  if (l < 0 || tp < 0 || r > 1000 || b > 1000 || r - l < MIN_PART * 1000 || b - tp < MIN_PART * 1000) return undefined;
  return { x: l / 1000, y: tp / 1000, width: (r - l) / 1000, height: (b - tp) / 1000 };
}

/**
 * Le plugin installé sait dessiner le score devant le pack et en changer pendant la partie : il porte le nom de la variable
 * du fichier en direct (en UTF-16 : il la lit par l'API large de Windows).
 */
export function pluginHasScoreOnPup(dllBytes: Buffer): boolean {
  return dllBytes.includes(Buffer.from(SCORE_DIRECT_ENV, 'utf16le'));
}
