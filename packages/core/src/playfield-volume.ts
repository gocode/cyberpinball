// Volume des bruits en partie : [Player] SoundVolume (0 à 100, les bruits mécaniques : flippers, bille,
// bumpers), réglé par pas de 5 depuis le menu des deux MagnaSave (dmdplace.ts, app/src/playfield-volume.ts)
// et mémorisé dans le .ini de la table, la même clé que l'écran des réglages de la table (« Volume du
// plateau », vpx-essentials.ts) : une seule source de vérité.
//
// VPX 10.8.1 ne lit SoundVolume qu'au démarrage de la partie (Player::Init, player.cpp) ; seule sa propre
// page « Audio » règle le niveau en direct. Cyber Pinball règle donc en direct le volume de la session
// audio de VPX sur la sortie du plateau (comme PinVol), sans toucher au volume de Windows : le niveau de
// la session est le rapport entre l'amplitude voulue et celle du lancement. Quand ce n'est pas possible, le
// réglage compte à la partie suivante, et le menu le dit.
//
// Une seule courbe pour tous les volumes du son (ici, table-mix.ts, output-volumes.ts) : l'amplitude est le carré
// du pourcentage affiché (volumeGain). L'oreille n'entend presque pas un curseur linéaire bouger : à 50 %
// d'amplitude le son ne perd que 6 dB, et 200 % n'en ajoute que 6. Au carré, 50 % perd 12 dB et 200 % en gagne 12 :
// à peu près moitié moins fort, et deux fois plus fort.
//
// Les nombres du .ini, eux, sont ceux de VPX, qui n'a pas la même loi pour ses deux volumes : il joue les bruits à
// la racine carrée de SoundVolume/100 (audio/SoundPlayer.cpp), et multiplie la musique des plugins (ROM, PuP-Pack)
// par MusicVolume/100 tel quel. vpxVolume et shownVolume font l'aller et le retour. La musique que la table joue
// elle-même suit aussi la racine carrée : elle baisse moins vite que celle des plugins, VPX n'a qu'un réglage pour les deux.

import { IniDocument } from './ini';
import { t } from './i18n';

export const PLAYFIELD_VOLUME_STEP = 5;
/** Valeur de VPX quand [Player] SoundVolume n'est écrit nulle part. */
export const PLAYFIELD_VOLUME_DEFAULT = 100;

const SECTION = 'Player';
/** Les deux volumes de la partie : le plateau (SoundVolume : flippers, bille, bumpers) et le backglass (MusicVolume : musique et voix). */
export type VolumeChannel = 'playfield' | 'backglass';
const KEYS: Record<VolumeChannel, string> = { playfield: 'SoundVolume', backglass: 'MusicVolume' };

/** L'amplitude (1 : le son tel quel) d'un volume affiché en pour cent : 0 % est un vrai silence, 200 % quatre fois l'amplitude. */
export const volumeGain = (percent: number): number => (Number.isFinite(percent) ? (Math.max(0, percent) / 100) ** 2 : 1);

/** Le pourcentage affiché d'une amplitude : l'inverse de volumeGain, non arrondi. */
export const gainVolume = (gain: number): number => 100 * Math.sqrt(Math.max(0, gain));

/** L'amplitude à laquelle VPX joue ce volume quand son .ini porte `raw` (0 à 100). */
export const vpxAmplitude = (channel: VolumeChannel, raw: number): number => (channel === 'playfield' ? Math.sqrt(clampPlayfieldVolume(raw) / 100) : clampPlayfieldVolume(raw) / 100);

/** Le nombre à écrire dans le .ini de VPX pour ce volume affiché (0 à 100 %) : jamais 0 tant que le joueur veut du son. */
export function vpxVolume(channel: VolumeChannel, percent: number): number {
  const wanted = clampPlayfieldVolume(percent);
  if (wanted === 0) return 0;
  const gain = volumeGain(wanted);
  return Math.max(1, Math.round(100 * (channel === 'playfield' ? gain ** 2 : gain)));
}

/** Le volume affiché (0 à 100 %) d'un nombre du .ini de VPX : ce que la table joue vraiment, qui que ce soit qui l'ait écrit. */
export const shownVolume = (channel: VolumeChannel, raw: number): number => Math.round(gainVolume(vpxAmplitude(channel, raw)));

/**
 * Les nombres de VPX proposés dans ses réglages généraux : un cran du menu en partie (PLAYFIELD_VOLUME_STEP) à chaque
 * fois, une seule fois chacun (les plus bas s'arrondissent au même), avec la valeur en cours.
 */
export function volumeChoices(channel: VolumeChannel, current?: number): number[] {
  const values = new Set<number>(current === undefined ? [] : [clampPlayfieldVolume(current)]);
  for (let percent = 0; percent <= 100; percent += PLAYFIELD_VOLUME_STEP) values.add(vpxVolume(channel, percent));
  return [...values].sort((a, b) => a - b);
}

/** Ramène un volume à 0-100, entier (valeur illisible : celle de VPX par défaut). */
export function clampPlayfieldVolume(value: number): number {
  return Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : PLAYFIELD_VOLUME_DEFAULT;
}

/** Un pas de 5 % vers le haut (`direction` > 0) ou le bas, borné à 0-100, calé sur un multiple de 5. */
export function stepPlayfieldVolume(current: number, direction: number): number {
  const now = clampPlayfieldVolume(current);
  const aligned = direction > 0 ? Math.floor(now / PLAYFIELD_VOLUME_STEP) * PLAYFIELD_VOLUME_STEP + PLAYFIELD_VOLUME_STEP : Math.ceil(now / PLAYFIELD_VOLUME_STEP) * PLAYFIELD_VOLUME_STEP - PLAYFIELD_VOLUME_STEP;
  return clampPlayfieldVolume(aligned);
}

/** Le nombre de VPX (SoundVolume ou MusicVolume, 0 à 100) d'une partie : le .ini de la table prime sur celui de VPX, sinon 100. Affiché : shownVolume. */
export function readPlayfieldVolume(tableIni: string | undefined, globalIni?: string, channel: VolumeChannel = 'playfield'): number {
  for (const text of [tableIni, globalIni]) {
    if (!text) continue;
    const raw = IniDocument.parse(text).get(SECTION, KEYS[channel])?.trim();
    if (raw !== undefined && raw !== '' && Number.isFinite(Number(raw))) return clampPlayfieldVolume(Number(raw));
  }
  return PLAYFIELD_VOLUME_DEFAULT;
}

/** Texte du .ini de la table avec ce nombre de VPX écrit (vpxVolume) ; le reste du fichier est gardé tel quel. */
export function withPlayfieldVolume(tableIni: string, volume: number, channel: VolumeChannel = 'playfield'): string {
  const doc = IniDocument.parse(tableIni);
  doc.set(SECTION, KEYS[channel], String(clampPlayfieldVolume(volume)));
  return doc.toString();
}

/** « 80 % » : la valeur montrée dans la ligne du menu. */
export function playfieldVolumeText(volume: number): string {
  return `${clampPlayfieldVolume(volume)} %`;
}

/** Comment le réglage prend effet pendant la partie. */
export type PlayfieldVolumePlan =
  | { live: true; /** Niveau de la session audio de VPX, 0 à 1. */ level: number }
  | { live: false; reason: string; /** Niveau de session à poser quand même (le plus haut possible), si le plateau a sa sortie. */ level?: number };

/** Écart d'amplitude qui ne s'entend pas (un quart de décibel) : celui des arrondis du .ini. */
const SAME_LEVEL = 0.03;

/** Niveau de la session de VPX (0 à 1) qui mène de l'amplitude du lancement à celle voulue ; au-dessus de 1 : hors de portée. */
function sessionLevel(channel: VolumeChannel, wanted: number, launch: number): number {
  const played = vpxAmplitude(channel, launch);
  const gain = volumeGain(clampPlayfieldVolume(wanted));
  if (played === 0) return gain === 0 ? 1 : Infinity;
  const level = gain / played;
  // Au-dessus, mais le .ini porterait le même nombre à la partie suivante : c'est déjà le plus près que VPX sache jouer.
  if (Math.abs(level - 1) <= SAME_LEVEL || (level > 1 && vpxVolume(channel, wanted) === clampPlayfieldVolume(launch))) return 1;
  return level;
}

/**
 * Le volume voulu `wanted` (affiché, 0 à 100 %) en direct, par la session audio de VPX sur la sortie du plateau,
 * quand le nombre du .ini au lancement `launch` (celui de VPX) le permet (une session ne se règle qu'entre 0 et 1
 * de ce que VPX joue : on ne peut pas dépasser le volume du lancement) et que le plateau a sa sortie à lui (sinon la
 * session emporterait aussi le fronton). `endpoints` : sorties du plateau et du fronton de la configuration.
 */
export function planPlayfieldVolume(wanted: number, launch: number, endpoints: { playfield?: string; backglass?: string }): PlayfieldVolumePlan {
  const level = sessionLevel('playfield', wanted, launch);
  if (!endpoints.playfield) return { live: false, reason: t('Volume des bruits enregistré pour cette table : il s’applique à la prochaine partie (aucune sortie du plateau dans la configuration).') };
  if (endpoints.playfield === endpoints.backglass) return { live: false, reason: t('Volume des bruits enregistré pour cette table : il s’applique à la prochaine partie (plateau et fronton jouent sur la même sortie).') };
  if (level > 1) return { live: false, reason: t('Volume des bruits enregistré pour cette table : au-dessus du volume du lancement ({launch} %), il s’applique à la prochaine partie.', { launch: shownVolume('playfield', launch) }), level: 1 };
  return { live: true, level };
}

/**
 * Pareil pour le volume du backglass (MusicVolume : musique et voix) : en direct par la session audio de VPX sur
 * la sortie du backglass, quand elle est à elle seule et que le volume du lancement le permet.
 */
export function planBackglassVolume(wanted: number, launch: number, endpoints: { playfield?: string; backglass?: string }): PlayfieldVolumePlan {
  const level = sessionLevel('backglass', wanted, launch);
  if (!endpoints.backglass) return { live: false, reason: t('Volume de la musique et des voix enregistré pour cette table : il s’applique à la prochaine partie (aucune sortie du backglass dans la configuration).') };
  if (endpoints.playfield === endpoints.backglass) return { live: false, reason: t('Volume de la musique et des voix enregistré pour cette table : il s’applique à la prochaine partie (plateau et fronton jouent sur la même sortie).') };
  if (level > 1) return { live: false, reason: t('Volume de la musique et des voix enregistré pour cette table : au-dessus du volume du lancement ({launch} %), il s’applique à la prochaine partie.', { launch: shownVolume('backglass', launch) }), level: 1 };
  return { live: true, level };
}
