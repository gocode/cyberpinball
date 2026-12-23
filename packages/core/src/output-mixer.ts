// Mixeur des sorties : un volume par sortie audio de la borne (fronton, plateau, exciters : une barre par sortie de la
// configuration, et par paire de canaux d'une carte multicanal quand son pilote respecte le volume par canal).
//
// Chaque barre règle en direct le volume de Windows de la sortie (système, packages/win-displays/src/system-volume.ts) : ce
// n'est pas un réglage par jeu. La valeur est mémorisée par configuration de borne (volumes-sorties.json, sous une « table »
// réservée). Au lancement, Cyber Pinball note les volumes de Windows d'avant, pose ceux du mixeur, et les rend à sa
// fermeture : la note (volumes-windows-notes.json) survit à un arrêt brutal et n'est jamais écrasée tant qu'elle existe.

import { type OutputVolumeSlot, clampOutputVolume, outputVolumeSlots } from './output-volumes';
import { t } from './i18n';
import type { CabinetAudio } from './model';

/** Les volumes du mixeur, mémorisés par configuration de borne : pourcentage 0 à 100 par clé de barre. */
export interface MixerFile {
  version: 1;
  cabinets: Record<string, Record<string, number>>;
}

export const MIXER_FILE = 'volumes-mixeur.json';

export function parseMixerFile(text: string | undefined): MixerFile {
  const empty: MixerFile = { version: 1, cabinets: {} };
  if (!text) return empty;
  try {
    const raw = JSON.parse(text.replace(/^\uFEFF/, '')) as Partial<MixerFile>;
    const cabinets: MixerFile['cabinets'] = {};
    for (const [id, levels] of Object.entries(raw?.cabinets ?? {})) {
      const kept: Record<string, number> = {};
      for (const [key, value] of Object.entries(levels ?? {})) if (typeof value === 'number' && Number.isFinite(value)) kept[key] = clampOutputVolume(value);
      if (Object.keys(kept).length) cabinets[id] = kept;
    }
    return { version: 1, cabinets };
  } catch {
    return empty;
  }
}

export const serializeMixerFile = (file: MixerFile): string => `${JSON.stringify(file, null, 2)}\n`;

/** Volumes du mixeur de la borne (vide : jamais réglé, Windows garde ses volumes). */
export const mixerLevelsOf = (file: MixerFile, cabinetId: string): Record<string, number> => ({ ...(file.cabinets[cabinetId] ?? {}) });

/** Le fichier avec le volume d'une barre mémorisé (100 % est une valeur comme une autre). */
export const withMixerLevel = (file: MixerFile, cabinetId: string, key: string, percent: number): MixerFile => ({
  version: 1,
  cabinets: { ...file.cabinets, [cabinetId]: { ...(file.cabinets[cabinetId] ?? {}), [key]: clampOutputVolume(percent) } },
});

/** Une barre du mixeur : une sortie de Windows, ou une paire de canaux de sa carte. */
export type MixerBar = OutputVolumeSlot;

/**
 * Les barres, dans l'ordre : le fronton d'abord, puis le plateau. Les paires de canaux d'une carte multicanal ne
 * restent que si `pairsWork(endpointId)` : le pilote a respecté une écriture puis une relecture du volume par canal ;
 * sinon la carte n'a qu'une barre (celle de la sortie). Vide sans étape « Son ».
 */
export function mixerBars(audio: CabinetAudio | undefined, pairsWork: (endpointId: string) => boolean): MixerBar[] {
  const slots = outputVolumeSlots(audio);
  const bars: MixerBar[] = [];
  for (const slot of slots) {
    if (!slot.channels || pairsWork(slot.endpointId)) {
      bars.push(slot);
      continue;
    }
    const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
    if (bars.some((b) => !b.channels && same(b.endpointId, slot.endpointId))) continue;
    const { backglass, playfield } = audio?.roles ?? {};
    // Fronton et plateau sur la même carte : une seule barre, celle de la carte.
    const shared = backglass !== undefined && backglass === playfield;
    const front = !shared && backglass !== undefined && same(backglass, slot.endpointId);
    bars.push({ key: shared ? 'sortie' : front ? 'fronton' : 'plateau', label: shared ? t('Sortie') : front ? t('Fronton') : t('Plateau'), endpointId: slot.endpointId });
  }
  return bars;
}

/** Les sorties distinctes du mixeur, sans doublon de carte. */
export function mixerEndpoints(bars: readonly MixerBar[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const bar of bars) {
    const k = bar.endpointId.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(bar.endpointId);
  }
  return out;
}

/** Les volumes de Windows d'avant Cyber Pinball, notés pour être rendus. */
export interface WindowsNote {
  version: 1;
  cabinetId: string;
  outputs: { id: string; level: number; muted: boolean; channels?: number[] }[];
}

export const WINDOWS_NOTE_FILE = 'volumes-windows-notes.json';

export const serializeWindowsNote = (note: WindowsNote): string => `${JSON.stringify(note, null, 2)}\n`;

export function parseWindowsNote(text: string | undefined): WindowsNote | undefined {
  if (!text) return undefined;
  try {
    const raw = JSON.parse(text.replace(/^\uFEFF/, '')) as Partial<WindowsNote>;
    if (!raw || typeof raw.cabinetId !== 'string' || !Array.isArray(raw.outputs)) return undefined;
    const outputs = raw.outputs
      .filter((o) => o && typeof o.id === 'string' && typeof o.level === 'number' && Number.isFinite(o.level))
      .map((o) => ({
        id: o.id,
        level: Math.min(1, Math.max(0, o.level)),
        muted: o.muted === true,
        ...(Array.isArray(o.channels) ? { channels: o.channels.filter((c): c is number => typeof c === 'number' && Number.isFinite(c)).map((c) => Math.min(1, Math.max(0, c))) } : {}),
      }));
    return outputs.length ? { version: 1, cabinetId: raw.cabinetId, outputs } : undefined;
  } catch {
    return undefined;
  }
}

/** Niveau d'une barre (0 à 100) d'après les niveaux de Windows : le volume de la sortie, ou la moyenne de ses deux canaux. */
export function barPercent(bar: MixerBar, master: number, channels: readonly number[] | undefined): number {
  if (bar.channels && channels) {
    const [l, r] = bar.channels;
    const a = l === undefined ? undefined : channels[l];
    const b = r === undefined ? undefined : channels[r];
    if (a !== undefined && b !== undefined) return Math.round(((a + b) / 2) * 100);
  }
  return Math.round(master * 100);
}
