// Volumes d'une table UnSpike : le jeu Stern est un programme à part, les volumes posés sur la session de
// VPX ne l'atteignent pas. « Volume de la table » × « Volume de la musique et des voix » est posé sur sa
// session audio (le curseur d'unspike.exe dans le mélangeur de Windows), au lancement puis en direct : les
// réglages sont relus chaque seconde. À la fin, le curseur est remis à 100 % tant que la session existe.
// La sortie, elle, n'a rien de propre : le jeu prend la sortie par défaut, que game-audio-route.ts pose
// déjà sur le fronton pour la partie.
//
// Sans electron à l'exécution : les tests le chargent tel quel.

import { findTableIni, readPlayfieldVolume, readTextIfExists, TABLE_VOLUME_KEY, volumeGain, volumeOf, vpxAmplitude, type CabinetConfiguration, type TableEntry } from '@cyberpinball/core';
import { audioSnapshot, processIdsByName, setProcessSessionVolume } from '@cyberpinball/win-displays';

import { readTableOutputVolumes } from './output-volumes';

export interface SpikeVolumeGame {
  table: TableEntry;
  cabinet: CabinetConfiguration;
  configurationIni: string;
  dataDir: string;
}

export interface SpikeVolumeHost {
  log(line: string): void;
  /** Les sessions audio d'UnSpike : processus et sortie. */
  sessions(): { pid: number; endpoint: string }[];
  set(pid: number, endpoint: string, level: number): void;
}

/** Niveau voulu, de 0 à 1 : l'amplitude du volume de la table, par celle que VPX tirerait de MusicVolume. */
export function spikeVolumeLevel(game: SpikeVolumeGame): number {
  const table = volumeOf(readTableOutputVolumes(game.dataDir, game.cabinet.id, game.table.id), TABLE_VOLUME_KEY);
  const music = readPlayfieldVolume(readTextIfExists(findTableIni(game.table.file).path) || undefined, readTextIfExists(game.configurationIni) || undefined, 'backglass');
  return volumeGain(table) * vpxAmplitude('backglass', music);
}

export function spikeVolumeHost(log: (line: string) => void): SpikeVolumeHost {
  return {
    log,
    sessions() {
      const pids = new Set(processIdsByName('unspike.exe'));
      if (!pids.size) return [];
      return audioSnapshot().flatMap((e) => e.sessions.filter((s) => pids.has(s.pid)).map((s) => ({ pid: s.pid, endpoint: e.id })));
    },
    set: (pid, endpoint, level) => void setProcessSessionVolume(pid, endpoint, level),
  };
}

export function startSpikeVolume(game: SpikeVolumeGame, host: SpikeVolumeHost, everyMs = 1000): { apply(): void; end(): void } {
  /** Sessions réglées : « pid|sortie » → niveau posé. */
  const set = new Map<string, { pid: number; endpoint: string; level: number }>();
  let warned = false;
  const guard = (work: () => void): void => {
    try {
      work();
    } catch (error) {
      if (!warned) host.log(`Volume du jeu Stern (${game.table.id}) : non réglé (${(error as Error).message}).`); // i18n-ignore : journal
      warned = true;
    }
  };
  const apply = (): void =>
    guard(() => {
      const sessions = host.sessions();
      if (!sessions.length) return;
      const level = spikeVolumeLevel(game);
      for (const s of sessions) {
        const key = `${s.pid}|${s.endpoint}`;
        if (set.get(key)?.level === level) continue;
        host.set(s.pid, s.endpoint, level);
        set.set(key, { ...s, level });
        host.log(`Volume du jeu Stern (${game.table.id}) : ${Math.round(level * 100)} %.`); // i18n-ignore : journal
      }
    });
  const timer = setInterval(apply, everyMs);
  return {
    apply,
    end() {
      clearInterval(timer);
      for (const s of set.values()) guard(() => host.set(s.pid, s.endpoint, 1));
      set.clear();
    },
  };
}
