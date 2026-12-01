// Volume des bruits en partie : [Player] SoundVolume (0 à 100, les bruits mécaniques : flippers, bille,
// bumpers), réglé par pas de 5 depuis le menu des deux MagnaSave (dmdplace.ts, app/src/playfield-volume.ts)
// et mémorisé dans le .ini de la table, la même clé que l'écran des réglages de la table (« Volume du
// plateau », vpx-essentials.ts) : une seule source de vérité.
//
// VPX 10.8.1 ne lit SoundVolume qu'au démarrage de la partie (Player::Init, player.cpp) ; seule sa propre
// page « Audio » règle le niveau en direct. Cyber Pinball règle donc en direct le volume de la session
// audio de VPX sur la sortie du plateau (comme PinVol), sans toucher au volume de Windows : le niveau de
// la session est le rapport entre le volume voulu et celui du lancement. Quand ce n'est pas possible, le
// réglage compte à la partie suivante, et le menu le dit.

import { IniDocument } from './ini';
import { t } from './i18n';

export const PLAYFIELD_VOLUME_STEP = 5;
/** Valeur de VPX quand [Player] SoundVolume n'est écrit nulle part. */
export const PLAYFIELD_VOLUME_DEFAULT = 100;

const SECTION = 'Player';
/** Les deux volumes de la partie : le plateau (SoundVolume : flippers, bille, bumpers) et le backglass (MusicVolume : musique et voix). */
export type VolumeChannel = 'playfield' | 'backglass';
const KEYS: Record<VolumeChannel, string> = { playfield: 'SoundVolume', backglass: 'MusicVolume' };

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

/** Volume des bruits d'une partie : le .ini de la table prime sur celui de VPX, sinon 100. */
export function readPlayfieldVolume(tableIni: string | undefined, globalIni?: string, channel: VolumeChannel = 'playfield'): number {
  for (const text of [tableIni, globalIni]) {
    if (!text) continue;
    const raw = IniDocument.parse(text).get(SECTION, KEYS[channel])?.trim();
    if (raw !== undefined && raw !== '' && Number.isFinite(Number(raw))) return clampPlayfieldVolume(Number(raw));
  }
  return PLAYFIELD_VOLUME_DEFAULT;
}

/** Texte du .ini de la table avec le volume du plateau écrit ; le reste du fichier est gardé tel quel. */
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

/**
 * Le volume voulu `wanted` en direct, par la session audio de VPX sur la sortie du plateau, quand le
 * volume du lancement `launch` le permet (une session ne se règle qu'entre 0 et 1 de ce que VPX joue :
 * on ne peut pas dépasser le volume du lancement) et que le plateau a sa sortie à lui (sinon la session
 * emporterait aussi le fronton). `endpoints` : sorties du plateau et du fronton de la configuration.
 */
export function planPlayfieldVolume(wanted: number, launch: number, endpoints: { playfield?: string; backglass?: string }): PlayfieldVolumePlan {
  const w = clampPlayfieldVolume(wanted);
  const l = clampPlayfieldVolume(launch);
  if (!endpoints.playfield) return { live: false, reason: t('Volume des bruits enregistré pour cette table : il s’applique à la prochaine partie (aucune sortie du plateau dans la configuration).') };
  if (endpoints.playfield === endpoints.backglass) return { live: false, reason: t('Volume des bruits enregistré pour cette table : il s’applique à la prochaine partie (plateau et fronton jouent sur la même sortie).') };
  if (w > l) return { live: false, reason: t('Volume des bruits enregistré pour cette table : au-dessus du volume du lancement ({launch} %), il s’applique à la prochaine partie.', { launch: l }), level: 1 };
  return { live: true, level: l === 0 ? 1 : w / l };
}

/**
 * Pareil pour le volume du backglass (MusicVolume : musique et voix) : en direct par la session audio de VPX sur
 * la sortie du backglass, quand elle est à elle seule et que le volume du lancement le permet.
 */
export function planBackglassVolume(wanted: number, launch: number, endpoints: { playfield?: string; backglass?: string }): PlayfieldVolumePlan {
  const w = clampPlayfieldVolume(wanted);
  const l = clampPlayfieldVolume(launch);
  if (!endpoints.backglass) return { live: false, reason: t('Volume de la musique et des voix enregistré pour cette table : il s’applique à la prochaine partie (aucune sortie du backglass dans la configuration).') };
  if (endpoints.playfield === endpoints.backglass) return { live: false, reason: t('Volume de la musique et des voix enregistré pour cette table : il s’applique à la prochaine partie (plateau et fronton jouent sur la même sortie).') };
  if (w > l) return { live: false, reason: t('Volume de la musique et des voix enregistré pour cette table : au-dessus du volume du lancement ({launch} %), il s’applique à la prochaine partie.', { launch: l }), level: 1 };
  return { live: true, level: l === 0 ? 1 : w / l };
}
