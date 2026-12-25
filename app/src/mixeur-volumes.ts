// Volumes du Mixeur des sorties : un niveau par sortie audio de la borne, posé sur le volume de Windows de cette
// sortie (packages/win-displays/src/system-volume.ts). Cyber Pinball pose ces volumes à son ouverture et rend
// ceux de Windows à sa fermeture normale.
//
// La note des volumes d'avant (volumes-windows-notes.json) n'est écrite que si elle n'existe pas : après un arrêt
// brutal, elle garde les volumes d'origine et la prochaine sortie normale les rend. Hors écran (essais sans
// opérateur), le vrai son n'est jamais touché : des volumes simulés.

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  MIXER_FILE,
  WINDOWS_NOTE_FILE,
  barPercent,
  mixerBars,
  mixerEndpoints,
  mixerLevelsOf,
  parseMixerFile,
  parseWindowsNote,
  serializeMixerFile,
  serializeWindowsNote,
  withMixerLevel,
  writeFileAtomic,
  type CabinetConfiguration,
  type MixerBar,
  type WindowsNote,
} from '@cyberpinball/core';
import {
  probeEndpointChannelVolume,
  readEndpointChannelVolumes,
  readEndpointVolumes,
  writeEndpointChannelVolume,
  writeEndpointVolumes,
  type ChannelVolumeProbe,
  type EndpointVolume,
} from '@cyberpinball/win-displays';
import { OFFSCREEN } from './offscreen';

/** Ce que le mixeur demande à Windows (simulé hors écran et dans les tests). */
export interface MixerSystem {
  read(ids: string[]): EndpointVolume[];
  write(volumes: EndpointVolume[]): void;
  readChannels(id: string): number[] | undefined;
  writeChannel(id: string, channel: number, level: number): boolean;
  probe(id: string): ChannelVolumeProbe;
}

export const windowsSystem: MixerSystem = {
  read: (ids) => readEndpointVolumes(ids, 'configured'),
  write: (volumes) => void writeEndpointVolumes(volumes),
  readChannels: readEndpointChannelVolumes,
  writeChannel: writeEndpointChannelVolume,
  probe: probeEndpointChannelVolume,
};

/** Un Windows imaginaire : chaque sortie nommée existe à 50 %, deux canaux ; le pilote respecte le volume par canal. */
export function simulatedSystem(pairsWork = true): MixerSystem {
  const outputs = new Map<string, { level: number; muted: boolean; channels: number[] }>();
  const of = (id: string) => {
    const key = id.toLowerCase();
    let o = outputs.get(key);
    if (!o) outputs.set(key, (o = { level: 0.5, muted: false, channels: [1, 1, 1, 1, 1, 1, 1, 1] }));
    return o;
  };
  return {
    read: (ids) => ids.map((id) => ({ id, level: of(id).level, muted: of(id).muted })),
    write: (volumes) => {
      for (const v of volumes) Object.assign(of(v.id), { level: v.level, muted: v.muted });
    },
    readChannels: (id) => [...of(id).channels],
    writeChannel: (id, channel, level) => {
      of(id).channels[channel] = level;
      return true;
    },
    probe: () => ({ works: pairsWork, channels: 8, ...(pairsWork ? {} : { reason: 'simulé' }) }), // i18n-ignore : journal
  };
}

export interface MixerVolumesDeps {
  dataDir(): string;
  cabinet(): CabinetConfiguration | undefined;
  system?: MixerSystem;
  log(line: string): void;
}

const readText = (file: string): string | undefined => {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return undefined;
  }
};

export function createMixerVolumes(deps: MixerVolumesDeps) {
  const system = deps.system ?? (OFFSCREEN ? simulatedSystem() : windowsSystem);
  const levelsFile = () => path.join(deps.dataDir(), MIXER_FILE);
  const noteFile = () => path.join(deps.dataDir(), WINDOWS_NOTE_FILE);
  /** Le pilote d'une sortie respecte-t-il le volume par canal ? Vérifié une fois par sortie et par session, dit au journal. */
  const probes = new Map<string, boolean>();

  const pairsWork = (endpointId: string): boolean => {
    const key = endpointId.toLowerCase();
    const known = probes.get(key);
    if (known !== undefined) return known;
    const result = system.probe(endpointId);
    probes.set(key, result.works);
    deps.log(
      result.works
        ? `Mixeur des sorties : ${endpointId} règle chaque canal (${result.channels} canaux), une barre par paire.` // i18n-ignore : journal
        : `Mixeur des sorties : ${endpointId} garde une seule barre (${result.reason ?? 'volume par canal non respecté'}).`, // i18n-ignore : journal
    );
    return result.works;
  };

  const stored = () => {
    const cabinet = deps.cabinet();
    return cabinet ? mixerLevelsOf(parseMixerFile(readText(levelsFile())), cabinet.id) : {};
  };

  const bars = (): MixerBar[] => mixerBars(deps.cabinet()?.audio, pairsWork);

  /** Niveau de Windows d'une barre, 0 à 100 ; undefined si la sortie n'est pas là. */
  function percent(bar: MixerBar): number | undefined {
    const master = system.read([bar.endpointId])[0];
    if (!master) return undefined;
    return barPercent(bar, master.level, bar.channels ? system.readChannels(bar.endpointId) : undefined);
  }

  /**
   * Note les volumes de Windows d'avant, de toutes les sorties du mixeur, si aucune note n'existe (jamais par-dessus
   * une note : après un arrêt brutal, elle garde les volumes d'origine). Appelée avant toute écriture dans Windows.
   */
  function ensureNote(): void {
    const cabinet = deps.cabinet();
    if (!cabinet) return;
    if (fs.existsSync(noteFile())) return;
    const list = bars();
    const outputs = system.read(mixerEndpoints(list)).map((o) => {
      const channels = list.some((b) => b.channels && b.endpointId.toLowerCase() === o.id.toLowerCase()) ? system.readChannels(o.id) : undefined;
      return { id: o.id, level: o.level, muted: o.muted, ...(channels ? { channels } : {}) };
    });
    const note: WindowsNote = { version: 1, cabinetId: cabinet.id, outputs };
    writeFileAtomic(noteFile(), serializeWindowsNote(note));
    deps.log(`Mixeur des sorties : volumes de Windows d'avant notés (${outputs.map((o) => `${o.id} ${Math.round(o.level * 100)} %`).join(', ')}).`); // i18n-ignore : journal
  }

  function apply(bar: MixerBar, value: number): void {
    ensureNote();
    if (bar.channels) {
      for (const channel of bar.channels) system.writeChannel(bar.endpointId, channel, value / 100);
      return;
    }
    const current = system.read([bar.endpointId])[0];
    system.write([{ id: bar.endpointId, level: value / 100, muted: current?.muted ?? false }]);
  }

  return {
    bars,
    percent,
    /** Les volumes mémorisés (clé de barre → 0 à 100). */
    levels: stored,
    /** Règle une barre : Windows aussitôt, et mémorisé pour les prochaines ouvertures. */
    set(bar: MixerBar, value: number): void {
      const cabinet = deps.cabinet();
      if (!cabinet) return;
      const v = Math.min(100, Math.max(0, Math.round(value)));
      apply(bar, v);
      deps.log(`Mixeur des sorties : ${bar.label} réglé à ${v} % (Windows).`); // i18n-ignore : journal
      writeFileAtomic(levelsFile(), serializeMixerFile(withMixerLevel(parseMixerFile(readText(levelsFile())), cabinet.id, bar.key, v)));
    },
    /** À l'ouverture : note les volumes de Windows d'avant (jamais par-dessus une note), puis pose ceux du mixeur. */
    applyAtStart(): void {
      const list = bars();
      const levels = stored();
      const chosen = list.filter((b) => levels[b.key] !== undefined);
      if (!chosen.length) return;
      if (fs.existsSync(noteFile())) deps.log('Mixeur des sorties : les volumes de Windows d\'avant restent notés (arrêt brutal précédent), ils ne sont pas écrasés.'); // i18n-ignore : journal
      else ensureNote();
      for (const bar of chosen) apply(bar, levels[bar.key]!);
      deps.log(`Mixeur des sorties : volumes posés (${chosen.map((b) => `${b.label} ${levels[b.key]} %`).join(', ')}).`); // i18n-ignore : journal
    },
    /**
     * À la fermeture normale : rend les niveaux de Windows notés (maître et canaux), efface la note. Le muet n'est jamais
     * rendu : Cyber Pinball ne le change pas, il reste tel que le joueur l'a laissé (relu ici, réécrit tel quel).
     */
    restoreAtExit(): void {
      const note = parseWindowsNote(readText(noteFile()));
      if (!note) return;
      for (const output of note.outputs) {
        try {
          const muted = system.read([output.id])[0]?.muted ?? false;
          system.write([{ id: output.id, level: output.level, muted }]);
          output.channels?.forEach((level, channel) => system.writeChannel(output.id, channel, level));
        } catch (error) {
          deps.log(`Mixeur des sorties : ${output.id} n'a pas pu être rétablie (${(error as Error).message}).`); // i18n-ignore : journal
        }
      }
      try {
        fs.rmSync(noteFile(), { force: true });
      } catch {
        // la note restera : elle sera rendue à la prochaine sortie normale
      }
      deps.log(`Mixeur des sorties : volumes de Windows rendus (${note.outputs.length} sorties).`); // i18n-ignore : journal
    },
  };
}

export type MixerVolumes = ReturnType<typeof createMixerVolumes>;
