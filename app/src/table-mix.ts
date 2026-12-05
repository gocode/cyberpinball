// Le son réglé par table (packages/core/src/table-mix.ts) : le branchement des volumes relatifs des bruits et
// de la musique (0 à 200 %) et du volume du PuP-Pack, pour le menu des deux MagnaSave (in-game-menu.ts) et pour
// les réglages de la table (settings.ts). Le volume de la table, lui, se pose avec les sorties (output-volumes.ts).
//
// Sans electron à l'exécution : les tests le chargent tel quel.

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  activePacks,
  changeRelativeVolume,
  findTableIni,
  mixText,
  outputVolumeSlots,
  parseRelativeVolumes,
  PLAYFIELD_VOLUME_DEFAULT,
  PUP_DIRECT_ENV,
  PUP_DIRECT_FILE,
  PUP_DIRECT_READY_SUFFIX,
  PUP_GAIN_MAX,
  pupDirectFactor,
  pupDirectReadyPid,
  pupDirectText,
  pupGainStuckAtZero,
  readPupGain,
  readPupVolume,
  readRealVolumes,
  readTextIfExists,
  RELATIVE_VOLUME_MAX,
  RELATIVE_VOLUMES_FILE,
  serializeRelativeVolumes,
  stepMix,
  t,
  TABLE_VOLUME_KEY,
  TABLE_VOLUME_MAX,
  volumeOf,
  wantedVolumes,
  withPupVolume,
  withRelativeVolumes,
  writeFileAtomic,
  type CabinetConfiguration,
  type RelativeVolumes,
  type TableEntry,
  type VolumeChannel,
} from '@cyberpinball/core';
import { readTableOutputVolumes, saveTableOutputVolume } from './output-volumes';
import type { PlayfieldVolumeSession } from './playfield-volume';

/** La phrase des deux lignes relatives. */
const relativeHint = (): string => t('Au-dessus de 100 %, monter l’un baisse l’autre : le plus fort reste au maximum.');
const pupSaturation = (volume: number): string => (volume > PLAYFIELD_VOLUME_DEFAULT ? ` ${t('Au-dessus de 100 %, le son du PuP-Pack peut saturer.')}` : '');

export const hasPupPack = (table: TableEntry): boolean => activePacks(table.folder).length > 0;

export function readStoredRelative(dataDir: string, tableId: string): RelativeVolumes | undefined {
  return parseRelativeVolumes(readTextIfExists(path.join(dataDir, RELATIVE_VOLUMES_FILE)) || undefined).tables[tableId];
}

/** Mémorise les valeurs voulues d'une table ; rien n'est écrit tant qu'il n'y a rien à garder ni à effacer. */
export function saveStoredRelative(dataDir: string, tableId: string, wanted: RelativeVolumes): void {
  const file = path.join(dataDir, RELATIVE_VOLUMES_FILE);
  const before = parseRelativeVolumes(readTextIfExists(file) || undefined);
  const next = serializeRelativeVolumes(withRelativeVolumes(before, tableId, wanted));
  if (next === serializeRelativeVolumes(before)) return;
  fs.mkdirSync(dataDir, { recursive: true });
  writeFileAtomic(file, next);
}

// ---------------------------------------------------------------------------
// En partie

export interface MixGame {
  table: TableEntry;
  /** VPinballX.ini de la partie : les valeurs quand la table n'a pas les siennes. */
  configurationIni: string;
  dataDir: string;
}

export interface RelativeSession {
  /** Valeur voulue (0 à 200). */
  volume(channel: VolumeChannel): number;
  note(channel: VolumeChannel): string;
  /** Une nouvelle valeur voulue : mémorisée, les valeurs réelles écrites et appliquées par les deux sessions de VPX ; rend la note. */
  set(channel: VolumeChannel, volume: number): string;
}

/** Au-dessus des deux sessions de playfield-volume.ts, qui écrivent le .ini et règlent le direct avec les valeurs réelles. */
export function startRelativeVolumes(game: MixGame, real: Record<VolumeChannel, PlayfieldVolumeSession>, log: (line: string) => void): RelativeSession {
  const ini = findTableIni(game.table.file).path;
  const globalIni = () => readTextIfExists(game.configurationIni) || undefined;
  let wanted = wantedVolumes(readStoredRelative(game.dataDir, game.table.id), readRealVolumes(readTextIfExists(ini) || undefined, globalIni()));
  const note = (channel: VolumeChannel) => `${real[channel].note} ${relativeHint()}`;
  return {
    volume: (channel) => wanted[channel],
    note,
    set(channel, volume) {
      const change = changeRelativeVolume(readTextIfExists(ini), globalIni(), wanted, channel, volume);
      wanted = change.wanted;
      try {
        saveStoredRelative(game.dataDir, game.table.id, wanted);
      } catch (error) {
        log(`Volumes relatifs (${game.table.id}) : fichier non écrit (${(error as Error).message}).`); // i18n-ignore : journal
      }
      const changed: VolumeChannel[] = (['playfield', 'backglass'] as const).filter((c) => change.real[c] !== real[c].volume);
      const answers = changed.map((c) => ({ c, text: real[c].set(change.real[c]), live: real[c].live }));
      log(`Volumes relatifs (${game.table.id}) : voulus ${wanted.playfield} / ${wanted.backglass} %, réels ${change.real.playfield} / ${change.real.backglass} % (bruits / musique).`); // i18n-ignore : journal
      // Ce qui attend la partie suivante prime : la ligne ne dit « en direct » que si tout le changement l'est.
      const told = answers.find((a) => !a.live) ?? answers.find((a) => a.c === channel) ?? answers[0];
      return `${told ? told.text : real[channel].note} ${relativeHint()}`;
    },
  };
}

export interface PupVolumeSession {
  readonly volume: number;
  readonly note: string;
  set(volume: number): string;
  /** Fin de la partie : le .ini réaffirmé (VPX réécrit ses réglages en quittant). */
  end(): void;
}

/**
 * Avant le lancement de VPX : le fichier de réglage en direct lui est nommé (son environnement est le nôtre), la
 * marque de la partie d'avant retirée, et un gain nul de la table réécrit pour qu'il puisse remonter en partie.
 */
export function preparePupDirect(game: Pick<MixGame, 'table' | 'dataDir'>, log: (line: string) => void): void {
  const file = path.join(game.dataDir, PUP_DIRECT_FILE);
  process.env[PUP_DIRECT_ENV] = file;
  try {
    fs.mkdirSync(game.dataDir, { recursive: true });
    fs.rmSync(file, { force: true });
    fs.rmSync(file + PUP_DIRECT_READY_SUFFIX, { force: true });
    if (!hasPupPack(game.table)) return;
    const ini = findTableIni(game.table.file).path;
    const text = readTextIfExists(ini);
    if (pupGainStuckAtZero(text || undefined)) writeFileAtomic(ini, withPupVolume(text, 0));
  } catch (error) {
    log(`Volume du PuP-Pack en direct (${game.table.id}) : préparation incomplète (${(error as Error).message}).`); // i18n-ignore : journal
  }
}

/** undefined : la table n'a pas de PuP-Pack, pas de ligne. */
export function startPupVolume(game: MixGame & { pid: number | undefined }, log: (line: string) => void): PupVolumeSession | undefined {
  if (!hasPupPack(game.table)) return undefined;
  const ini = findTableIni(game.table.file).path;
  const control = path.join(game.dataDir, PUP_DIRECT_FILE);
  const globalIni = () => readTextIfExists(game.configurationIni) || undefined;
  const atLaunch = readTextIfExists(ini) || undefined;
  /** Le gain que VPX a lu en lançant la table : le direct le multiplie. */
  const launchGain = readPupGain(atLaunch, globalIni());
  let current = readPupVolume(atLaunch, globalIni());
  let changed = false;
  /** Le plugin de cette partie s'est annoncé, et le gain de départ se multiplie. */
  const heard = () => Boolean(game.pid) && pupDirectReadyPid(readTextIfExists(control + PUP_DIRECT_READY_SUFFIX)) === game.pid && pupDirectFactor(current, launchGain) !== undefined;
  const note = (live: boolean) => `${live ? t('Volume du PuP-Pack réglé en direct, et enregistré pour cette table.') : t('Volume du PuP-Pack enregistré pour cette table : il s’applique à la prochaine partie.')}${pupSaturation(current)}`;
  function write(): void {
    const text = readTextIfExists(ini);
    const next = withPupVolume(text, current, globalIni());
    if (next !== text) writeFileAtomic(ini, next);
  }
  function applyLive(): boolean {
    if (!heard()) return false;
    try {
      writeFileAtomic(control, pupDirectText(game.pid!, pupDirectFactor(current, launchGain)!));
      return true;
    } catch (error) {
      log(`Volume du PuP-Pack (${game.table.id}) : réglage en direct non transmis (${(error as Error).message}).`); // i18n-ignore : journal
      return false;
    }
  }
  let live: boolean | undefined;
  return {
    get volume() {
      return current;
    },
    get note() {
      return note(live ?? heard());
    },
    set(volume) {
      current = Math.min(PUP_GAIN_MAX, Math.max(0, Math.round(volume)));
      changed = true;
      live = applyLive();
      try {
        write();
      } catch (error) {
        log(`Volume du PuP-Pack (${game.table.id}) : .ini de la table non écrit (${(error as Error).message}).`); // i18n-ignore : journal
        return t('Volume du PuP-Pack : le .ini de la table n’a pas pu être écrit ({raison}).', { raison: (error as Error).message });
      }
      log(`Volume du PuP-Pack (${game.table.id}) : ${current} %, ${live ? 'en direct' : 'à la partie suivante'}.`); // i18n-ignore : journal
      return note(live);
    },
    end() {
      try {
        fs.rmSync(control, { force: true });
        if (changed) write();
      } catch {
        // Le pas a déjà été écrit ; rien de plus à faire.
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Réglages de la table (settings.ts)

export type TableMixId = 'table' | 'backglass' | 'playfield' | 'pup';

export interface TableMixHost {
  table: TableEntry;
  dataDir: string;
  cabinet: CabinetConfiguration | undefined;
  /** .ini de la table tel que l'écran des réglages le lit (bac à sable compris). */
  readTableIni(): string;
  readGlobalIni(): string;
  writeTableIni(text: string): void;
}

export interface TableMixRow {
  id: TableMixId;
  label: string;
  help: string;
  volume: number;
  value: string;
  /** La table a sa propre valeur (autre que ce qu'elle aurait sans réglage). */
  own: boolean;
}

const LABELS: Record<TableMixId, () => string> = {
  table: () => t('Volume de la table'),
  backglass: () => t('Volume de la musique et des voix'),
  playfield: () => t('Volume des bruits'),
  pup: () => t('Volume du PuP-Pack'),
};

const HELP: Record<TableMixId, () => string> = {
  table: () => t('Volume général de cette table : il multiplie les autres volumes sans les modifier.'),
  backglass: () => `${t('Musique et voix, diffusées par les haut-parleurs du fronton.')} ${relativeHint()}`,
  playfield: () => `${t('Bruits mécaniques : flippers, bille, bumpers.')} ${relativeHint()}`,
  pup: () => t('Son des vidéos et des musiques du PuP-Pack, jusqu’à 200 % (au-dessus de 100 %, il peut saturer). Réglé ici, il vaut dès la prochaine partie ; en cours de partie, appuie sur les deux MagnaSave ensemble pour le changer en direct.'),
};

const MAX: Record<TableMixId, number> = { table: TABLE_VOLUME_MAX, backglass: RELATIVE_VOLUME_MAX, playfield: RELATIVE_VOLUME_MAX, pup: PUP_GAIN_MAX };

const hasOutputs = (cabinet: CabinetConfiguration | undefined): boolean => Boolean(cabinet && (outputVolumeSlots(cabinet.audio).length || cabinet.audio?.roles.backglass || cabinet.audio?.roles.playfield));

/** Les lignes présentes, dans l'ordre du groupe Son. */
export function tableMixIds(host: TableMixHost): TableMixId[] {
  return [...(hasOutputs(host.cabinet) ? (['table'] as const) : []), 'backglass', 'playfield', ...(hasPupPack(host.table) ? (['pup'] as const) : [])];
}

export function tableMixRow(host: TableMixHost, id: TableMixId): TableMixRow {
  const tableIni = host.readTableIni() || undefined;
  const globalIni = host.readGlobalIni() || undefined;
  let volume: number;
  let own: boolean;
  if (id === 'table') {
    volume = host.cabinet ? volumeOf(readTableOutputVolumes(host.dataDir, host.cabinet.id, host.table.id), TABLE_VOLUME_KEY) : TABLE_VOLUME_MAX;
    own = volume !== TABLE_VOLUME_MAX;
  } else if (id === 'pup') {
    volume = readPupVolume(tableIni, globalIni);
    own = volume !== readPupVolume(undefined, globalIni);
  } else {
    volume = wantedVolumes(readStoredRelative(host.dataDir, host.table.id), readRealVolumes(tableIni, globalIni))[id];
    own = volume !== readRealVolumes(undefined, globalIni)[id];
  }
  return { id, label: LABELS[id](), help: HELP[id](), volume, value: mixText(volume), own };
}

/** Les choix d'une ligne : revenir à la valeur sans réglage, puis de 0 au maximum par pas de 5 (et la valeur en place). */
export function tableMixChoices(host: TableMixHost, id: TableMixId): { label: string; value: number | undefined; note?: string }[] {
  const now = tableMixRow(host, id).volume;
  const values = new Set<number>([now]);
  for (let v = 0, next = 0; ; v = next) {
    values.add(v);
    next = stepMix(v, 1, MAX[id]);
    if (next === v) break;
  }
  const globalIni = host.readGlobalIni() || undefined;
  const base = id === 'table' ? TABLE_VOLUME_MAX : id === 'pup' ? readPupVolume(undefined, globalIni) : readRealVolumes(undefined, globalIni)[id];
  return [
    { label: t('Comme le réglage général : {value}', { value: mixText(base) }), value: undefined, note: t('retire la surcharge') },
    ...[...values].sort((a, b) => a - b).map((v) => ({ label: mixText(v), value: v })),
  ];
}

/** Enregistre une ligne (undefined : revenir à la valeur sans réglage) ; rend ce qu'il faut dire au joueur. */
export function chooseTableMix(host: TableMixHost, id: TableMixId, value: number | undefined): string {
  if (id === 'table') {
    if (host.cabinet) saveTableOutputVolume(host.dataDir, host.cabinet.id, host.table.id, TABLE_VOLUME_KEY, value ?? TABLE_VOLUME_MAX);
  } else if (id === 'pup') {
    const globalIni = host.readGlobalIni() || undefined;
    const text = host.readTableIni();
    const next = withPupVolume(text, value ?? readPupVolume(undefined, globalIni), globalIni);
    if (next !== text) host.writeTableIni(next);
  } else {
    const text = host.readTableIni();
    const change = changeRelativeVolume(text, host.readGlobalIni() || undefined, readStoredRelative(host.dataDir, host.table.id), id, value);
    if (change.tableIni !== text) host.writeTableIni(change.tableIni);
    saveStoredRelative(host.dataDir, host.table.id, change.wanted);
  }
  const row = tableMixRow(host, id);
  const said = t('{name} : {value}, enregistré pour cette table.', { name: row.label, value: row.value });
  if (id === 'pup') return `${said}${pupSaturation(row.volume)}`;
  return id === 'table' ? said : `${said} ${relativeHint()}`;
}
