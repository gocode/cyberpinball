// Le son réglé par table, au-delà des volumes de VPX et des sorties (playfield-volume.ts, output-volumes.ts) :
// la partie pure. Le branchement est dans app/src/table-mix.ts et app/src/output-volumes.ts.
//
// 1. « Volume de la table » (0 à 100) : multiplie tout ce que joue VPX (bruits, musique, ROM, PuP) sans réécrire
//    les autres réglages. Posé sur les canaux de la session audio de VPX, mémorisé avec les volumes de sortie
//    (`volumes-sorties.json`, clé `general`, 100 = rien d'écrit).
// 2. Gain du PuP-Pack et de la ROM : [Player] AudioSource.<source>.Gain du .ini de la table (VPX 10.8.1, 0 à 2, 1 par
//    défaut), lu quand la source paraît (Player::OnAudioSrcChanged). 200 % demande un gain de 4 : au-delà de 2, la
//    valeur voulue est gardée à côté (`volumes-relatifs.json`) et notre plugin ajoute le reste pendant la partie.
// 3. Volumes relatifs des bruits et de la musique (0 à 200) : VPX plafonne SoundVolume et MusicVolume à 100, donc
//    le plus fort des deux reste à 100 % réel et l'autre baisse dans la même proportion. Les valeurs voulues par le
//    joueur sont à nous (`volumes-relatifs.json`) ; le .ini reçoit les valeurs réelles.
//
// Tous les pourcentages suivent la même courbe, à l'oreille (volumeGain, playfield-volume.ts). Un .ini ou un fichier
// d'avant cette courbe garde son volume : seul le pourcentage affiché change (un gain de 0,5 s'affiche 71 %).

import { IniDocument } from './ini';
import { gainVolume, PLAYFIELD_VOLUME_DEFAULT, PLAYFIELD_VOLUME_STEP, readPlayfieldVolume, shownVolume, volumeGain, vpxVolume, withPlayfieldVolume, type VolumeChannel } from './playfield-volume';

export const RELATIVE_VOLUME_MAX = 200;
export const GAIN_VOLUME_MAX = 200;
export const TABLE_VOLUME_MAX = 100;
/** Clé du volume de la table dans `volumes-sorties.json`, à côté des clés des sorties (`fronton`, `paire:…`). */
export const TABLE_VOLUME_KEY = 'general';

const clamp = (value: number, max: number): number => (Number.isFinite(value) ? Math.min(max, Math.max(0, Math.round(value))) : PLAYFIELD_VOLUME_DEFAULT);

/** Un pas de 5 % vers le haut (`direction` > 0) ou le bas, borné à 0-`max`, calé sur un multiple de 5. */
export function stepMix(current: number, direction: number, max: number): number {
  const now = clamp(current, max);
  const aligned = direction > 0 ? Math.floor(now / PLAYFIELD_VOLUME_STEP) * PLAYFIELD_VOLUME_STEP + PLAYFIELD_VOLUME_STEP : Math.ceil(now / PLAYFIELD_VOLUME_STEP) * PLAYFIELD_VOLUME_STEP - PLAYFIELD_VOLUME_STEP;
  return clamp(aligned, max);
}

/** « 150 % » : la valeur d'une ligne de volume. */
export const mixText = (volume: number): string => `${Math.round(volume)} %`;

// ---------------------------------------------------------------------------
// Volume de la table : niveau des canaux d'une sortie

/** Un réglage de sortie qui tient des canaux : `level` (0 à 100) seulement s'il est réglé (autre que neutre, ou touché en partie). */
export interface ChannelSetting {
  /** Rangs des canaux ; undefined : tous. */
  channels?: number[];
  level?: number;
}

/**
 * Niveau (0 à 1) à poser sur chacun des `count` canaux d'une sortie : « réglage de la sortie × volume de la table ».
 * Un canal que ni l'un ni l'autre ne règle reprend son niveau d'avant nous (`before`).
 */
export function mixedChannelLevels(count: number, settings: readonly ChannelSetting[], table: number, before: readonly number[]): Map<number, number> {
  const general = clamp(table, TABLE_VOLUME_MAX);
  const out = new Map<number, number>();
  for (let i = 0; i < count; i++) {
    const own = settings.find((s) => s.level !== undefined && (s.channels === undefined || s.channels.includes(i)))?.level;
    if (own !== undefined) out.set(i, volumeGain((own * general) / 100));
    else out.set(i, general === PLAYFIELD_VOLUME_DEFAULT ? (before[i] ?? 1) : volumeGain(general));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Volumes relatifs des bruits (playfield) et de la musique et des voix (backglass)

export type RelativeVolumes = Record<VolumeChannel, number>;

const CHANNELS: readonly VolumeChannel[] = ['playfield', 'backglass'];

/** Ce que la table doit jouer (0 à 100 %) pour les volumes voulus : au-dessus de 100, le plus fort devient 100 et l'autre suit. */
export function realVolumes(wanted: RelativeVolumes): RelativeVolumes {
  const w = { playfield: clamp(wanted.playfield, RELATIVE_VOLUME_MAX), backglass: clamp(wanted.backglass, RELATIVE_VOLUME_MAX) };
  const top = Math.max(w.playfield, w.backglass);
  if (top <= 100) return w;
  return { playfield: Math.round((w.playfield * 100) / top), backglass: Math.round((w.backglass * 100) / top) };
}

/** Les nombres de VPX (SoundVolume, MusicVolume) d'une partie : le .ini de la table, sinon celui de VPX, sinon 100. */
export function readIniVolumes(tableIni: string | undefined, globalIni?: string): RelativeVolumes {
  return { playfield: readPlayfieldVolume(tableIni, globalIni, 'playfield'), backglass: readPlayfieldVolume(tableIni, globalIni, 'backglass') };
}

/** Les volumes réels d'une partie, en pour cent affichés. */
export function readRealVolumes(tableIni: string | undefined, globalIni?: string): RelativeVolumes {
  const ini = readIniVolumes(tableIni, globalIni);
  return { playfield: shownVolume('playfield', ini.playfield), backglass: shownVolume('backglass', ini.backglass) };
}

/**
 * Les volumes voulus : ceux mémorisés, tant que le .ini (`ini` : les nombres de VPX) porte bien ce qui en découle.
 * Sinon (rien de mémorisé, ou .ini changé ailleurs : menu de VPX, réglages avancés), ce que dit le .ini.
 */
export function wantedVolumes(stored: RelativeVolumes | undefined, ini: RelativeVolumes): RelativeVolumes {
  const shown = { playfield: shownVolume('playfield', ini.playfield), backglass: shownVolume('backglass', ini.backglass) };
  if (!stored) return shown;
  const expected = realVolumes(stored);
  // Un nombre laissé tel quel par le réglage de l'autre (33 s'affiche 57 %, et 57 % s'écrirait 32) va aussi.
  return CHANNELS.every((c) => vpxVolume(c, expected[c]) === ini[c] || shown[c] === expected[c]) ? { ...stored } : shown;
}

export interface RelativeChange {
  wanted: RelativeVolumes;
  real: RelativeVolumes;
  /** Le .ini de la table à écrire ; identique au texte reçu quand rien n'y change. */
  tableIni: string;
}

/**
 * Le joueur règle `channel` à `value` (undefined : la table reprend la valeur de VPX). L'autre garde sa valeur
 * voulue ; seules les clés dont la valeur réelle change sont écrites dans le .ini de la table.
 */
export function changeRelativeVolume(tableIni: string, globalIni: string | undefined, stored: RelativeVolumes | undefined, channel: VolumeChannel, value: number | undefined): RelativeChange {
  const general = readRealVolumes(undefined, globalIni);
  const wanted = wantedVolumes(stored, readIniVolumes(tableIni, globalIni));
  const before = realVolumes(wanted);
  wanted[channel] = value === undefined ? general[channel] : clamp(value, RELATIVE_VOLUME_MAX);
  const real = realVolumes(wanted);
  let text = tableIni;
  for (const c of CHANNELS) {
    if (c === channel && value === undefined && real[c] === general[c]) {
      const doc = IniDocument.parse(text);
      if (doc.remove('Player', c === 'playfield' ? 'SoundVolume' : 'MusicVolume')) text = doc.toString();
    } else if (real[c] !== before[c] && readPlayfieldVolume(text, globalIni, c) !== vpxVolume(c, real[c])) text = withPlayfieldVolume(text, vpxVolume(c, real[c]), c);
  }
  return { wanted, real, tableIni: text };
}

/**
 * `volumes-relatifs.json` (dossier de données) : par table, seulement ce que le .ini de VPX ne sait pas porter. Les
 * deux volumes au-dessus de 100, ou trop bas pour ses nombres entiers ; les gains au-dessus de 2 (`gains`).
 */
export interface RelativeVolumesFile {
  version: 1;
  tables: Record<string, RelativeVolumes>;
  gains?: Record<string, WantedGains>;
}

/** Volumes voulus du PuP-Pack et de la ROM (en pour cent) que le gain de VPX ne porte pas. */
export type WantedGains = Partial<Record<GainKind, number>>;

export const RELATIVE_VOLUMES_FILE = 'volumes-relatifs.json';

export function parseRelativeVolumes(text: string | undefined): RelativeVolumesFile {
  const out: RelativeVolumesFile = { version: 1, tables: {} };
  if (!text) return out;
  try {
    const raw = JSON.parse(text.replace(/^﻿/, '')) as { tables?: Record<string, Partial<RelativeVolumes>>; gains?: Record<string, WantedGains> };
    for (const [id, v] of Object.entries(raw?.tables ?? {})) {
      if (Number.isFinite(v?.playfield) && Number.isFinite(v?.backglass)) out.tables[id] = { playfield: clamp(v.playfield!, RELATIVE_VOLUME_MAX), backglass: clamp(v.backglass!, RELATIVE_VOLUME_MAX) };
    }
    for (const [id, v] of Object.entries(raw?.gains ?? {})) {
      const kept: WantedGains = {};
      for (const kind of GAIN_KINDS) if (Number.isFinite(v?.[kind])) kept[kind] = clamp(v[kind]!, GAIN_VOLUME_MAX);
      if (Object.keys(kept).length) (out.gains ??= {})[id] = kept;
    }
  } catch {
    // Fichier illisible : les valeurs réelles du .ini font foi.
  }
  return out;
}

export const serializeRelativeVolumes = (file: RelativeVolumesFile): string => `${JSON.stringify(file, null, 2)}\n`;

/** Le fichier avec les valeurs voulues d'une table ; rien à garder quand le .ini de VPX les rend telles quelles. */
export function withRelativeVolumes(file: RelativeVolumesFile, tableId: string, wanted: RelativeVolumes): RelativeVolumesFile {
  const tables = { ...file.tables };
  if (CHANNELS.some((c) => wanted[c] > 100 || shownVolume(c, vpxVolume(c, wanted[c])) !== wanted[c])) tables[tableId] = { ...wanted };
  else delete tables[tableId];
  return { ...file, tables };
}

/** Le fichier avec le volume voulu du PuP-Pack ou de la ROM d'une table ; rien à garder quand le gain de VPX le porte. */
export function withWantedGain(file: RelativeVolumesFile, tableId: string, kind: GainKind, volume: number | undefined): RelativeVolumesFile {
  const { gains: before, ...rest } = file;
  const gains = { ...before };
  const own = { ...gains[tableId] };
  if (volume !== undefined && volumeGain(clamp(volume, GAIN_VOLUME_MAX)) > GAIN_INI_MAX) own[kind] = clamp(volume, GAIN_VOLUME_MAX);
  else delete own[kind];
  if (Object.keys(own).length) gains[tableId] = own;
  else delete gains[tableId];
  return Object.keys(gains).length ? { ...rest, gains } : rest;
}

// ---------------------------------------------------------------------------
// Gain d'une source de son d'un plugin de VPX : [Player] AudioSource.<source>.Gain (0 à 2)

/** Les deux sons réglés ainsi : le PuP-Pack, et la ROM de la machine. */
export type GainKind = 'pup' | 'rom';
const GAIN_KINDS: readonly GainKind[] = ['pup', 'rom'];

/**
 * Les identifiants des plugins de VPX (plugins\<nom>\plugin.cfg), qui nomment leur source audio. La ROM d'une table
 * PinMAME en a deux : PinMAME, et AltSound qui prend sa place quand la table en a un ; les deux reçoivent la même
 * valeur. Celle d'une table VPMU (machine Stern SPIKE 2 dans VPX 10.9) n'en a qu'une : VPMU (gainSourcesOf).
 */
export const GAIN_SOURCES = { pup: ['PUP'], rom: ['PinMAME', 'AltSound', 'VPMU'] } as const;
export type GainSource = (typeof GAIN_SOURCES)[GainKind][number];

/** Les sources réglées pour une table : la ROM d'une table VPMU est VPMU seule, celle des autres PinMAME et AltSound. */
export function gainSourcesOf(kind: GainKind, vpmu = false): readonly GainSource[] {
  if (kind === 'pup') return GAIN_SOURCES.pup;
  return vpmu ? ['VPMU'] : ['PinMAME', 'AltSound'];
}

/**
 * Le gain d'une source sans réglage. VPMU : 2, le maximum de VPX. Guardians VPMU sur la borne (21/12/2026), volume
 * Stern 63 : la musique et les voix bien trop faibles à 1 à côté d'UnSpike, « bien, là » à 2. VPX 10.9 applique ce
 * gain sous une racine carrée (AudioStreamPlayer::ApplyVolume : sqrt(gain × volume du fronton)), 2 vaut donc +3 dB.
 * Posé pour la partie dans VPinballX.ini (vpmuIniSettings) quand le joueur n'en a pas choisi un.
 */
export const GAIN_DEFAULT: Partial<Record<GainSource, number>> = { VPMU: 2 };
const defaultGain = (source: GainSource): number => GAIN_DEFAULT[source] ?? 1;

export const gainKey = (source: GainSource): string => `AudioSource.${source}.Gain`;

/**
 * Le 0 % s'écrit 0,001 (-60 dB) et non 0 : le réglage en direct multiplie le gain que VPX a lu au lancement,
 * et un gain nul ne se remonterait pas avant la partie suivante.
 */
export const GAIN_SILENT = 0.001;

/** Le plus grand gain que VPX accepte dans son .ini (141 % affichés) ; au-delà, le plugin multiplie le reste. */
export const GAIN_INI_MAX = 2;

function rawGainIn(ini: string | undefined, source: GainSource): number | undefined {
  if (!ini) return undefined;
  const raw = IniDocument.parse(ini).get('Player', gainKey(source))?.trim();
  return raw !== undefined && raw !== '' && Number.isFinite(Number(raw)) ? Math.min(GAIN_INI_MAX, Math.max(0, Number(raw))) : undefined;
}

function gainIn(ini: string | undefined, source: GainSource): number | undefined {
  const raw = rawGainIn(ini, source);
  if (raw === undefined) return undefined;
  return raw <= GAIN_SILENT ? 0 : clamp(gainVolume(raw), GAIN_VOLUME_MAX);
}

/** Le gain exact (0 à 2) que VPX lit au lancement de la table pour cette source. */
export const readSourceGain = (source: GainSource, tableIni: string | undefined, globalIni?: string): number => rawGainIn(tableIni, source) ?? rawGainIn(globalIni, source) ?? defaultGain(source);

/**
 * Volume du PuP-Pack ou de la ROM d'une table en pour cent : le .ini de la table, sinon celui de VPX, sinon celui de
 * sa source sans réglage (100 ; 141 pour VPMU, dont le gain vaut 2). `sources` : celles de la table (gainSourcesOf).
 * `wanted` (withWantedGain) compte seulement quand le .ini de la table porte le gain maximal de VPX : changé
 * ailleurs, c'est le .ini qui fait foi.
 */
export function readGainVolume(kind: GainKind, tableIni: string | undefined, globalIni?: string, sources: readonly GainSource[] = gainSourcesOf(kind), wanted?: number): number {
  for (const ini of [tableIni, globalIni]) {
    for (const source of sources) {
      const found = gainIn(ini, source);
      if (found === undefined) continue;
      return wanted !== undefined && ini === tableIni && volumeGain(wanted) > GAIN_INI_MAX && rawGainIn(ini, source) === GAIN_INI_MAX ? clamp(wanted, GAIN_VOLUME_MAX) : found;
    }
  }
  return plainVolume(sources[0]!);
}

/** Le volume affiché d'une source sans réglage. */
const plainVolume = (source: GainSource): number => clamp(gainVolume(defaultGain(source)), GAIN_VOLUME_MAX);

/** Le gain que VPX reçoit pour ce volume (0 à 200 %) : jamais 0 (GAIN_SILENT), jamais plus que ce qu'il accepte. */
const iniGain = (volume: number): number => Math.min(GAIN_INI_MAX, Math.max(GAIN_SILENT, Number(volumeGain(volume).toFixed(4))));

/**
 * Le .ini de la table avec ce volume (0 à 200 %) ; le volume sans réglage de la source efface la clé, sauf si VPX a
 * un autre gain général, qu'il faut alors couvrir ; undefined l'efface toujours (la table suit VPX). Le reste du
 * fichier est gardé tel quel.
 */
export function withGainVolume(kind: GainKind, tableIni: string, volume: number | undefined, globalIni?: string, sources: readonly GainSource[] = gainSourcesOf(kind)): string {
  const v = volume === undefined ? undefined : clamp(volume, GAIN_VOLUME_MAX);
  const doc = IniDocument.parse(tableIni);
  let changed = false;
  for (const source of sources) {
    const plain = defaultGain(source);
    const isPlain = v === plainVolume(source);
    if (v === undefined || (isPlain && (rawGainIn(globalIni, source) ?? plain) === plain)) changed = doc.remove('Player', gainKey(source)) || changed;
    else {
      // Le gain sans réglage tel quel : 141 % arrondi donnerait 1,9881 pour VPMU au lieu de 2.
      doc.set('Player', gainKey(source), String(isPlain ? plain : iniGain(v)));
      changed = true;
    }
  }
  return changed ? doc.toString() : tableIni;
}

/** Les gains nuls du .ini de la table (écrits à la main, ou par une version d'avant) réécrits pour pouvoir remonter en partie. */
export function withoutStuckGains(tableIni: string): string {
  const stuck = Object.values(GAIN_SOURCES).flatMap((sources) => [...sources]).filter((source) => rawGainIn(tableIni, source) === 0);
  if (!stuck.length) return tableIni;
  const doc = IniDocument.parse(tableIni);
  for (const source of stuck) doc.set('Player', gainKey(source), String(GAIN_SILENT));
  return doc.toString();
}

// ---------------------------------------------------------------------------
// Ces volumes en direct : le plugin « CyberPinballDmd » (packages/vpx-vision3d/src/son-direct.cpp) multiplie le
// niveau de chaque son d'une source par le facteur écrit ici pendant la partie.

/** La variable d'environnement de VPX qui nomme le fichier de réglage, et son nom dans le dossier des données. */
export const SOUND_DIRECT_ENV = 'CYBERPINBALL_SON_DIRECT';
export const SOUND_DIRECT_FILE = 'son-direct.txt';
/** Écrit par le plugin à son chargement : « pid <pid de VPX> » puis « sources <les sources qu'il sait régler> ». */
export const SOUND_DIRECT_READY_SUFFIX = '.pret';

/**
 * Le facteur à appliquer au gain lu au lancement ; undefined : impossible en direct (gain nul au lancement). Il porte
 * aussi ce que le .ini ne dit pas : 0 % est un vrai silence, et 200 % quatre fois l'amplitude.
 */
export function directFactor(volume: number, launchGain: number): number | undefined {
  const wanted = volumeGain(clamp(volume, GAIN_VOLUME_MAX));
  if (launchGain <= 0) return wanted === 0 ? 1 : undefined;
  return wanted / launchGain;
}

const pidIn = (text: string | undefined): number | undefined => {
  const found = /^pid (\d+)\s*$/m.exec(text ?? '');
  return found ? Number(found[1]) : undefined;
};

/**
 * Le fichier de réglage de cette partie avec les facteurs donnés ; ceux des autres sources déjà écrits pour le
 * même VPX sont gardés (le PuP-Pack et la ROM se règlent chacun de leur côté).
 */
export function directText(before: string | undefined, pid: number, factors: Partial<Record<GainSource, number>>): string {
  const lines = new Map<string, string>();
  if (pidIn(before) === pid) {
    for (const found of (before ?? '').matchAll(/^(PUP|PinMAME|AltSound|VPMU) (\S+)\s*$/gm)) lines.set(found[1]!, found[2]!);
  }
  for (const [source, factor] of Object.entries(factors)) lines.set(source, String(Number(factor.toFixed(6))));
  return `pid ${pid}\n${[...lines].map(([source, factor]) => `${source} ${factor}\n`).join('')}`;
}

/** Ce VPX entend-il en direct toutes ces sources ? D'après la marque écrite par son plugin. */
export function directReady(text: string | undefined, pid: number, sources: readonly GainSource[]): boolean {
  if (pidIn(text) !== pid) return false;
  const known = /^sources (.*?)\s*$/m.exec(text!)?.[1]?.split(/\s+/) ?? [];
  return sources.every((s) => known.includes(s));
}
