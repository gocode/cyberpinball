// Volume de chaque sortie audio de la borne, réglé par table : le fronton, le plateau et, quand la carte
// du plateau en a plusieurs, chaque paire de haut-parleurs (avant, arrière, côté : SSF2, exciters hauts et bas),
// comme PinVol dans PinUP Popper. Les sorties sont celles que l'étape « Son » de l'assistant a enregistrées
// (CabinetAudio : rôles, paires observées, emplacement entendu de chaque paire), rien à reconfigurer.
//
// Mémorisation : un fichier à nous (`volumes-sorties.json`, dans le dossier de données), par configuration
// et par table : le .ini de VPX n'a aucune clé par sortie. Les deux volumes de VPX (SoundVolume, MusicVolume :
// playfield-volume.ts) restent à eux, dans le .ini de la table.
//
// En direct : le niveau de chaque CANAL de la session audio de VPX (IChannelAudioVolume, win-displays), distinct
// du curseur général de la session (ISimpleAudioVolume : PinVol, playfield-volume.ts) et du volume de la
// sortie de Windows (mode nuit, boutons de volume) : Windows multiplie les trois, aucun n'écrase l'autre.

import { speakerPairsOf, SPEAKER_PLACE_LABELS, type SpeakerPair } from './audio';
import { t } from './i18n';
import type { CabinetAudio } from './model';
import { gainVolume } from './playfield-volume';

/** Volume neutre : rien n'est touché. Le pas du menu est celui du volume du plateau (stepPlayfieldVolume, 5 %). */
export const OUTPUT_VOLUME_DEFAULT = 100;

/** Une sortie réglable : la sortie entière du fronton ou du plateau, ou une paire de canaux de la carte du plateau. */
export interface OutputVolumeSlot {
  /** Clé de mémorisation : `fronton`, `plateau`, ou `paire:avant|arriere|cote`. */
  key: string;
  label: string;
  /** Point de terminaison Windows de la sortie. */
  endpointId: string;
  /** Rangs des canaux réglés dans le flux de la sortie ; undefined : tous. */
  channels?: number[];
  /** Paire sans emplacement connu (configuration d'avant l'enregistrement du test des canaux) : le menu dit comment la nommer. */
  unnamed?: true;
}

const PAIR_KEY: Record<SpeakerPair, string> = { front: 'paire:avant', rear: 'paire:arriere', side: 'paire:cote' };

export const clampOutputVolume = (value: number): number => (Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : OUTPUT_VOLUME_DEFAULT);

/** « Arrière · plateau, côté joueur » : la paire, et où le joueur l'a entendue au test des canaux. */
function pairLabel(pair: { pair: SpeakerPair; label: string }, places: CabinetAudio['places']): string {
  const place = places?.[pair.pair];
  return place && place !== 'none' ? t('{pair} · {place}', { pair: pair.label, place: SPEAKER_PLACE_LABELS[place] }) : pair.label;
}

/**
 * Les sorties réglables de la configuration, dans l'ordre : le fronton d'abord, puis le plateau (en paires quand
 * la carte en a plusieurs et que le test n'en a pas dit « rien entendu »). Plateau et fronton sur la même
 * carte (SSF sur une carte) : les paires seules, l'avant étant le fronton. Vide sans étape « Son ».
 */
export function outputVolumeSlots(audio: CabinetAudio | undefined): OutputVolumeSlot[] {
  if (!audio) return [];
  const { backglass, playfield } = audio.roles;
  const slots: OutputVolumeSlot[] = [];
  const observed = playfield ? audio.outputs.find((o) => o.endpointId === playfield)?.lastSeen : undefined;
  const pairs = observed && observed.channels >= 6 ? speakerPairsOf(observed) : [];
  const usable = pairs.filter((p) => audio.places?.[p.pair] !== 'none');
  const split = Boolean(playfield) && usable.length >= 2;
  if (backglass && !(split && backglass === playfield)) slots.push({ key: 'fronton', label: t('Fronton'), endpointId: backglass });
  if (playfield) {
    if (split) {
      for (const p of usable) {
        const place = audio.places?.[p.pair];
        slots.push({ key: PAIR_KEY[p.pair], label: pairLabel(p, audio.places), endpointId: playfield, channels: [p.left, p.right], ...(!place && { unnamed: true as const }) });
      }
    }
    else if (playfield !== backglass) slots.push({ key: 'plateau', label: t('Plateau'), endpointId: playfield });
  }
  return slots;
}

// ---------------------------------------------------------------------------
// Fichier : { version: 2, configurations: { <id> : { <tableId> : { <clé> : 0 à 100 } } } }
//
// Version 2 : des pourcentages à l'oreille (volumeGain, playfield-volume.ts). Avant, le nombre était l'amplitude
// elle-même : il est converti à la lecture pour que la table garde son volume (50 devient 71).

export type OutputVolumeLevels = Record<string, number>;

export interface OutputVolumesFile {
  version: 2;
  configurations: Record<string, Record<string, OutputVolumeLevels>>;
}

export const OUTPUT_VOLUMES_FILE = 'volumes-sorties.json';

export function parseOutputVolumes(text: string | undefined): OutputVolumesFile {
  const empty: OutputVolumesFile = { version: 2, configurations: {} };
  if (!text) return empty;
  try {
    const raw = JSON.parse(text.replace(/^﻿/, '')) as { version?: unknown; configurations?: unknown };
    if (!raw || typeof raw.configurations !== 'object' || raw.configurations === null) return empty;
    const shown = (value: number): number => (raw.version === 2 ? clampOutputVolume(value) : clampOutputVolume(gainVolume(value / 100)));
    const out: OutputVolumesFile = { version: 2, configurations: {} };
    for (const [cabinet, tables] of Object.entries(raw.configurations as Record<string, unknown>)) {
      if (!tables || typeof tables !== 'object') continue;
      for (const [table, levels] of Object.entries(tables as Record<string, unknown>)) {
        if (!levels || typeof levels !== 'object') continue;
        const clean: OutputVolumeLevels = {};
        for (const [key, value] of Object.entries(levels as Record<string, unknown>)) if (typeof value === 'number' && Number.isFinite(value)) clean[key] = shown(value);
        if (Object.keys(clean).length) (out.configurations[cabinet] ??= {})[table] = clean;
      }
    }
    return out;
  } catch {
    return empty;
  }
}

export const serializeOutputVolumes = (file: OutputVolumesFile): string => `${JSON.stringify(file, null, 2)}\n`;

/** Volumes mémorisés d'une table (vide : tout à 100 %). */
export function levelsOf(file: OutputVolumesFile, cabinetId: string, tableId: string): OutputVolumeLevels {
  return { ...(file.configurations[cabinetId]?.[tableId] ?? {}) };
}

/** Le fichier avec le volume d'une sortie mémorisé ; 100 % efface la ligne (valeur neutre), une table sans ligne disparaît. */
export function withOutputVolume(file: OutputVolumesFile, cabinetId: string, tableId: string, key: string, volume: number): OutputVolumesFile {
  const configurations = { ...file.configurations };
  const tables = { ...(configurations[cabinetId] ?? {}) };
  const levels = { ...(tables[tableId] ?? {}) };
  const v = clampOutputVolume(volume);
  if (v === OUTPUT_VOLUME_DEFAULT) delete levels[key];
  else levels[key] = v;
  if (Object.keys(levels).length) tables[tableId] = levels;
  else delete tables[tableId];
  if (Object.keys(tables).length) configurations[cabinetId] = tables;
  else delete configurations[cabinetId];
  return { version: 2, configurations };
}

/** Volume d'une sortie pour une table : celui mémorisé, sinon 100. */
export const volumeOf = (levels: OutputVolumeLevels, key: string): number => clampOutputVolume(levels[key] ?? OUTPUT_VOLUME_DEFAULT);
