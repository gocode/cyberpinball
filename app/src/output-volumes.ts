// Volume de chaque sortie audio en partie (packages/core/src/output-volumes.ts) : le branchement des lignes
// « Sortie » du menu des deux MagnaSave (in-game-menu.ts) et le réglage appliqué au lancement.
//
// Chaque pas est écrit tout de suite dans `volumes-sorties.json` (dossier de données, par configuration et par
// table). En direct, le niveau des canaux de la session audio de VPX suit (IChannelAudioVolume : setChannels),
// sans toucher au curseur général de la session (PinVol, playfield-volume.ts) ni au volume de la sortie de Windows
// (mode nuit, boutons de volume) : Windows multiplie les trois.
//
// Les niveaux des canaux sont lus avant la première écriture et REMIS à la fin de la partie (pas à 1 : ce que
// le joueur ou un autre programme avait réglé est rendu tel quel). La session de VPX n'existe qu'une fois qu'il
// joue : au lancement, les niveaux mémorisés sont posés dès qu'elle paraît (quelques secondes), avec des
// essais espacés puis l'abandon, le menu disant alors « à la partie suivante ».
//
// « Volume de la table » (table-mix.ts) : il multiplie le niveau de chaque canal de toutes les sorties de la
// configuration, avec ou sans réglage de sortie. VPX parti, Windows peut ne plus avoir de session à qui rendre
// les canaux : leurs niveaux d'avant sont notés (`volumes-sorties-a-rendre.json`) et rendus à la partie suivante.
//
// Sans electron à l'exécution : les tests le chargent tel quel.

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  levelsOf,
  mixedChannelLevels,
  OUTPUT_VOLUME_DEFAULT,
  OUTPUT_VOLUMES_FILE,
  outputVolumeSlots,
  parseOutputVolumes,
  readTextIfExists,
  serializeOutputVolumes,
  t,
  TABLE_VOLUME_KEY,
  volumeGain,
  volumeOf,
  withOutputVolume,
  writeFileAtomic,
  clampOutputVolume,
  type CabinetConfiguration,
  type OutputVolumeSlot,
  type TableEntry,
} from '@cyberpinball/core';

/** Une ligne du menu : une sortie, son niveau, comment il prend effet. */
export interface OutputVolumeLine {
  key: string;
  label: string;
  volume: number;
  note: string;
}

export interface OutputVolumeSession {
  /** Les sorties réglables, niveau courant : le menu les relit à chaque ouverture. */
  readonly lines: readonly OutputVolumeLine[];
  /** « Volume de la table » (0 à 100) ; undefined : la configuration n'a aucune sortie audio à régler. */
  readonly table: { volume: number; note: string } | undefined;
  /** Un nouveau volume de la table : mémorisé, appliqué en direct sur toutes les sorties si possible ; rend la note. */
  setTable(volume: number): string;
  /** Un nouveau niveau pour la sortie `key` : mémorisé pour la table, appliqué en direct si possible ; rend la note de la ligne. */
  set(key: string, volume: number): string;
  /** Fin de la partie : canaux remis comme avant. */
  end(): void;
}

export interface OutputVolumeGame {
  /** Processus de VPX ; undefined : partie simulée (essais hors écran), aucune session audio. */
  pid: number | undefined;
  table: TableEntry;
  cabinet: CabinetConfiguration;
  dataDir: string;
}

export interface OutputVolumeHost {
  log(line: string): void;
  /** Niveau de chaque canal de la session de VPX sur une sortie ; undefined : VPX n'y joue pas encore. */
  readChannels(pid: number, endpointId: string): number[] | undefined;
  /** Règle des canaux (rang -> niveau 0 à 1) ; rend le nombre de sessions réglées. */
  setChannels(pid: number, endpointId: string, levels: ReadonlyMap<number, number>): number;
  /** Essais de pose au lancement : délai entre deux essais et nombre (les tests les raccourcissent). */
  retry?: { everyMs: number; times: number };
}

const RETRY = { everyMs: 2000, times: 30 };

/** Niveaux d'avant nous des canaux pas encore rendus : { <sortie> : [niveau par canal] }. */
export const CHANNELS_TO_RESTORE_FILE = 'volumes-sorties-a-rendre.json';

function readToRestore(dataDir: string): Record<string, number[]> {
  try {
    const raw = JSON.parse(readTextIfExists(path.join(dataDir, CHANNELS_TO_RESTORE_FILE)) || '{}') as Record<string, unknown>;
    return Object.fromEntries(Object.entries(raw).filter((e): e is [string, number[]] => Array.isArray(e[1]) && e[1].every((n) => typeof n === 'number')));
  } catch {
    return {};
  }
}

function noteToRestore(dataDir: string, endpointId: string, levels: number[] | undefined): void {
  const file = path.join(dataDir, CHANNELS_TO_RESTORE_FILE);
  const all = readToRestore(dataDir);
  if (levels) all[endpointId] = levels;
  else delete all[endpointId];
  try {
    if (!Object.keys(all).length) return fs.rmSync(file, { force: true });
    fs.mkdirSync(dataDir, { recursive: true });
    writeFileAtomic(file, `${JSON.stringify(all)}\n`);
  } catch {
    // Au pire les canaux gardent leur dernier niveau jusqu'au prochain réglage.
  }
}

/** Mémorisé dans le fichier de données de l'application : par configuration et par table. */
export function readTableOutputVolumes(dataDir: string, cabinetId: string, tableId: string) {
  return levelsOf(parseOutputVolumes(readTextIfExists(path.join(dataDir, OUTPUT_VOLUMES_FILE)) || undefined), cabinetId, tableId);
}

/** Écrit le volume d'une sortie pour une table, sans attendre une partie (réglages de la table). */
export function saveTableOutputVolume(dataDir: string, cabinetId: string, tableId: string, key: string, volume: number): void {
  const file = path.join(dataDir, OUTPUT_VOLUMES_FILE);
  const next = withOutputVolume(parseOutputVolumes(readTextIfExists(file) || undefined), cabinetId, tableId, key, volume);
  fs.mkdirSync(dataDir, { recursive: true });
  writeFileAtomic(file, serializeOutputVolumes(next));
}

export function startOutputVolumes(game: OutputVolumeGame, host: OutputVolumeHost): OutputVolumeSession {
  const slots = outputVolumeSlots(game.cabinet.audio);
  const levels = readTableOutputVolumes(game.dataDir, game.cabinet.id, game.table.id);
  const current = new Map<string, number>(slots.map((s) => [s.key, volumeOf(levels, s.key)]));
  /** Niveaux des canaux de chaque sortie touchée, tels qu'ils étaient avant nous. */
  const before = new Map<string, number[]>();
  const applied = new Set<string>();
  const failed = new Map<string, string>();
  const retry = host.retry ?? RETRY;
  let timer: ReturnType<typeof setInterval> | undefined;
  /** Sorties de la configuration : celles que le volume de la table règle. */
  const endpoints = [...new Set([game.cabinet.audio?.roles.backglass, game.cabinet.audio?.roles.playfield, ...slots.map((s) => s.endpointId)].filter((e): e is string => Boolean(e)))];
  let general = volumeOf(levels, TABLE_VOLUME_KEY);
  /** Sorties réglées en partie : leur ligne tient ses canaux même revenue à 100 %. */
  const touched = new Set<string>();
  /** Sorties où le volume de la table (ou un niveau à rendre) est posé tel quel. */
  const posed = new Set<string>();
  const owed = readToRestore(game.dataDir);
  let tableError: string | undefined;

  function readBefore(endpointId: string): number[] | undefined {
    const known = before.get(endpointId);
    if (known) return known;
    const read = host.readChannels(game.pid!, endpointId);
    if (!read) return undefined;
    const levelsBefore = owed[endpointId]?.length === read.length ? owed[endpointId]! : read;
    before.set(endpointId, levelsBefore);
    noteToRestore(game.dataDir, endpointId, levelsBefore);
    return levelsBefore;
  }

  /** Pose tous les canaux d'une sortie : volume de la table × réglage de la sortie. */
  function applyTable(endpointId: string): boolean {
    if (!game.pid) return false;
    try {
      const levelsBefore = readBefore(endpointId);
      if (!levelsBefore) return false;
      const settings = slots.filter((s) => s.endpointId === endpointId).map((s) => ({ ...(s.channels && { channels: s.channels }), ...((touched.has(s.key) || current.get(s.key) !== OUTPUT_VOLUME_DEFAULT) && { level: current.get(s.key)! }) }));
      const n = host.setChannels(game.pid, endpointId, mixedChannelLevels(levelsBefore.length, settings, general, levelsBefore));
      if (n) {
        tableError = undefined;
        for (const s of slots) if (s.endpointId === endpointId && (touched.has(s.key) || current.get(s.key) !== OUTPUT_VOLUME_DEFAULT)) applied.add(s.key);
      }
      return n > 0;
    } catch (error) {
      tableError = (error as Error).message;
      host.log(`Volume de la table (${game.table.id}) : canaux de la session non réglés (${tableError}).`); // i18n-ignore : journal
      return false;
    }
  }

  function tableNote(): string {
    if (!game.pid) return t('Volume de la table enregistré (partie simulée : rien à régler en direct).');
    if (tableError) return t('Volume de la table enregistré, mais Windows n’a pas réglé les canaux ({raison}) : il s’applique à la prochaine partie.', { raison: tableError });
    if (general === OUTPUT_VOLUME_DEFAULT || endpoints.some((e) => posed.has(e))) return t('Volume de la table : réglé en direct. Il multiplie les autres volumes sans les modifier.');
    return t('Volume de la table enregistré : VPX ne joue pas encore, il s’applique dès qu’il joue ou à la prochaine partie.');
  }

  /** Pose le niveau d'une sortie sur la session de VPX ; vrai si VPX y jouait. */
  function apply(slot: OutputVolumeSlot): boolean {
    if (!game.pid) return false;
    try {
      const levelsBefore = readBefore(slot.endpointId);
      if (!levelsBefore) return false;
      const count = levelsBefore.length;
      const level = volumeGain((current.get(slot.key)! * general) / 100);
      const indexes = slot.channels ?? Array.from({ length: count }, (_, i) => i);
      const n = host.setChannels(game.pid, slot.endpointId, new Map(indexes.map((i) => [i, level])));
      if (n) failed.delete(slot.key);
      return n > 0;
    } catch (error) {
      failed.set(slot.key, (error as Error).message);
      host.log(`Volume de sortie « ${slot.label} » (${game.table.id}) : canaux de la session non réglés (${(error as Error).message}).`); // i18n-ignore : journal
      return false;
    }
  }

  function note(slot: OutputVolumeSlot): string {
    const how = effect(slot);
    return slot.unnamed ? `${how} ${t('Pour savoir où sonne cette paire, refais le test des canaux dans l’assistant (étape « Son ») : la ligne prendra son nom.')}` : how;
  }

  function effect(slot: OutputVolumeSlot): string {
    const name = slot.label;
    if (!game.pid) return t('Sortie « {name} » enregistrée pour cette table (partie simulée : rien à régler en direct).', { name });
    const error = failed.get(slot.key);
    if (error) return t('Sortie « {name} » enregistrée pour cette table, mais Windows n’a pas réglé les canaux ({raison}) : elle s’applique à la prochaine partie.', { name, raison: error });
    if (applied.has(slot.key)) return t('Sortie « {name} » : réglée en direct, enregistrée pour cette table.', { name });
    return t('Sortie « {name} » enregistrée pour cette table : VPX ne joue pas encore sur cette sortie, elle s’applique dès qu’il y joue ou à la prochaine partie.', { name });
  }

  /** Lancement : les niveaux mémorisés autres que 100 % sont posés dès que la session de VPX existe. */
  function pending(): OutputVolumeSlot[] {
    return slots.filter((s) => !applied.has(s.key) && !failed.has(s.key) && current.get(s.key) !== OUTPUT_VOLUME_DEFAULT);
  }
  /** Sorties où poser le volume de la table, ou rendre des canaux qu'une partie précédente n'a pas pu rendre. */
  function pendingEndpoints(): string[] {
    return tableError ? [] : endpoints.filter((e) => !posed.has(e) && (general !== OUTPUT_VOLUME_DEFAULT || Boolean(owed[e])));
  }
  const waiting = () => pending().length + pendingEndpoints().length > 0;
  function poseStored(): void {
    for (const endpointId of pendingEndpoints()) if (applyTable(endpointId)) posed.add(endpointId);
    for (const slot of pending()) if (apply(slot)) applied.add(slot.key);
    if (!waiting() && timer) {
      clearInterval(timer);
      timer = undefined;
    }
  }
  function startPosing(): void {
    if (!game.pid || !waiting()) return;
    poseStored();
    if (timer || !waiting()) return;
    let left = retry.times;
    timer = setInterval(() => {
      poseStored();
      if (--left <= 0 && timer) {
        clearInterval(timer);
        timer = undefined;
      }
    }, retry.everyMs);
    timer.unref?.();
  }
  startPosing();

  return {
    get lines() {
      return slots.map((s) => ({ key: s.key, label: s.label, volume: current.get(s.key)!, note: note(s) }));
    },
    set(key, volume) {
      const slot = slots.find((s) => s.key === key);
      if (!slot) return '';
      const v = clampOutputVolume(volume);
      current.set(key, v);
      touched.add(key);
      try {
        saveTableOutputVolume(game.dataDir, game.cabinet.id, game.table.id, key, v);
      } catch (error) {
        host.log(`Volume de sortie « ${slot.label} » (${game.table.id}) : fichier non écrit (${(error as Error).message}).`); // i18n-ignore : journal
        return t('Sortie « {name} » : le réglage n’a pas pu être enregistré ({raison}).', { name: slot.label, raison: (error as Error).message });
      }
      if (apply(slot)) applied.add(key);
      else applied.delete(key);
      host.log(`Volume de sortie « ${slot.label} » (${game.table.id}) : ${v} %, ${applied.has(key) ? 'en direct' : 'à la partie suivante'}.`); // i18n-ignore : journal
      return note(slot);
    },
    get table() {
      return endpoints.length ? { volume: general, note: tableNote() } : undefined;
    },
    setTable(volume) {
      const v = clampOutputVolume(volume);
      general = v;
      tableError = undefined;
      try {
        saveTableOutputVolume(game.dataDir, game.cabinet.id, game.table.id, TABLE_VOLUME_KEY, v);
      } catch (error) {
        host.log(`Volume de la table (${game.table.id}) : fichier non écrit (${(error as Error).message}).`); // i18n-ignore : journal
        return t('Volume de la table : le réglage n’a pas pu être enregistré ({raison}).', { raison: (error as Error).message });
      }
      posed.clear();
      for (const endpointId of endpoints) if (applyTable(endpointId)) posed.add(endpointId);
      // Revenu à 100 %, rien à guetter ; sinon les sorties où VPX ne jouait pas encore sont reprises.
      startPosing();
      host.log(`Volume de la table (${game.table.id}) : ${v} %, ${posed.size ? 'en direct' : 'à la partie suivante'}.`); // i18n-ignore : journal
      return tableNote();
    },
    end() {
      if (timer) clearInterval(timer);
      timer = undefined;
      if (!game.pid) return;
      for (const [endpointId, levelsBefore] of before) {
        try {
          if (host.setChannels(game.pid, endpointId, new Map(levelsBefore.map((l, i) => [i, l])))) noteToRestore(game.dataDir, endpointId, undefined);
        } catch {
          // VPX est déjà parti : sa session aussi.
        }
      }
    },
  };
}
