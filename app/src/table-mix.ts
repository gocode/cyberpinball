// Le son réglé par table (packages/core/src/table-mix.ts) : le branchement des volumes relatifs des bruits et
// de la musique (0 à 200 %), du volume du PuP-Pack et de l'amplification de la ROM, pour le menu des deux MagnaSave (in-game-menu.ts) et pour
// les réglages de la table (settings.ts). Le volume de la table, lui, se pose avec les sorties (output-volumes.ts).
//
// Sans electron à l'exécution : les tests le chargent tel quel.

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  activePacks,
  changeRelativeVolume,
  directFactor,
  directReady,
  directText,
  findTableIni,
  GAIN_INI_MAX,
  gainSourcesOf,
  GAIN_VOLUME_MAX,
  mixText,
  outputVolumeSlots,
  parseRelativeVolumes,
  PLAYFIELD_VOLUME_DEFAULT,
  readGainVolume,
  readIniVolumes,
  readRealVolumes,
  readSourceGain,
  readTextIfExists,
  RELATIVE_VOLUME_MAX,
  RELATIVE_VOLUMES_FILE,
  realVolumes,
  serializeRelativeVolumes,
  SOUND_DIRECT_ENV,
  SOUND_DIRECT_FILE,
  SOUND_DIRECT_READY_SUFFIX,
  stepMix,
  t,
  TABLE_VOLUME_KEY,
  TABLE_VOLUME_MAX,
  volumeOf,
  volumeGain,
  wantedVolumes,
  withGainVolume,
  withoutStuckGains,
  withRelativeVolumes,
  withWantedGain,
  writeFileAtomic,
  type CabinetConfiguration,
  type GainKind,
  type GainSource,
  type RelativeVolumes,
  type RelativeVolumesFile,
  type TableEntry,
  type VolumeChannel,
} from '@cyberpinball/core';
import { readTableOutputVolumes, saveTableOutputVolume } from './output-volumes';
import type { PlayfieldVolumeSession } from './playfield-volume';
import { cachedScript } from './vbs';

/** La phrase des deux lignes relatives. */
const relativeHint = (): string => t('Au-dessus de 100 %, monter l’un baisse l’autre : le plus fort reste au maximum.');

export const hasPupPack = (table: TableEntry): boolean => activePacks(table.folder).length > 0;
/** La table joue le son d'une ROM (PinMAME), d'après son script. */
export const hasRomSound = (table: TableEntry, dataDir: string): boolean => cachedScript(table.file, dataDir)?.usesPinmame === true;
/** La table fait tourner sa machine Stern SPIKE 2 par VPMU, dont le son est la source VPMU (et non PinMAME). */
const isVpmuTable = (table: TableEntry, dataDir: string): boolean => cachedScript(table.file, dataDir)?.spike?.engine === 'vpmu';

const applies = (kind: GainKind, table: TableEntry, dataDir: string): boolean => (kind === 'pup' ? hasPupPack(table) : hasRomSound(table, dataDir) || isVpmuTable(table, dataDir));
/** Les sources de ce son pour cette table (gainSourcesOf). */
const sourcesOf = (kind: GainKind, table: TableEntry, dataDir: string): readonly GainSource[] => gainSourcesOf(kind, kind === 'rom' && isVpmuTable(table, dataDir));

/** Ce qui se dit d'un volume de source (PuP-Pack, ROM). */
const GAIN_TEXT: Record<GainKind, { log: string; live(): string; later(): string; saturation(): string; failed(reason: string): string }> = {
  pup: {
    log: 'Volume du PuP-Pack', // i18n-ignore : journal
    live: () => t('Volume du PuP-Pack réglé en direct, et enregistré pour cette table.'),
    later: () => t('Volume du PuP-Pack enregistré pour cette table : il s’applique à la prochaine partie.'),
    saturation: () => t('Au-dessus de 100 %, le son du PuP-Pack peut saturer.'),
    failed: (reason) => t('Volume du PuP-Pack : le .ini de la table n’a pas pu être écrit ({raison}).', { raison: reason }),
  },
  rom: {
    log: 'Amplification de la ROM', // i18n-ignore : journal
    live: () => t('Amplification de la ROM réglée en direct, et enregistrée pour cette table.'),
    later: () => t('Amplification de la ROM enregistrée pour cette table : elle s’applique à la prochaine partie.'),
    saturation: () => t('Au-dessus de 100 %, le son de la ROM peut saturer.'),
    failed: (reason) => t('Amplification de la ROM : le .ini de la table n’a pas pu être écrit ({raison}).', { raison: reason }),
  },
};

const saturation = (kind: GainKind, volume: number): string => (volume > PLAYFIELD_VOLUME_DEFAULT ? ` ${GAIN_TEXT[kind].saturation()}` : '');

const readStored = (dataDir: string): RelativeVolumesFile => parseRelativeVolumes(readTextIfExists(path.join(dataDir, RELATIVE_VOLUMES_FILE)) || undefined);

/** Rien n'est écrit tant qu'il n'y a rien à garder ni à effacer. */
function changeStored(dataDir: string, change: (before: RelativeVolumesFile) => RelativeVolumesFile): void {
  const before = readStored(dataDir);
  const next = serializeRelativeVolumes(change(before));
  if (next === serializeRelativeVolumes(before)) return;
  fs.mkdirSync(dataDir, { recursive: true });
  writeFileAtomic(path.join(dataDir, RELATIVE_VOLUMES_FILE), next);
}

export const readStoredRelative = (dataDir: string, tableId: string): RelativeVolumes | undefined => readStored(dataDir).tables[tableId];

/** Mémorise les valeurs voulues d'une table que le .ini de VPX ne rend pas telles quelles. */
export const saveStoredRelative = (dataDir: string, tableId: string, wanted: RelativeVolumes): void => changeStored(dataDir, (file) => withRelativeVolumes(file, tableId, wanted));

/** Le volume voulu du PuP-Pack ou de la ROM au-dessus du gain maximal de VPX. */
const readStoredGain = (dataDir: string, tableId: string, kind: GainKind): number | undefined => readStored(dataDir).gains?.[tableId]?.[kind];
const saveStoredGain = (dataDir: string, tableId: string, kind: GainKind, volume: number | undefined): void => changeStored(dataDir, (file) => withWantedGain(file, tableId, kind, volume));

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
  let wanted = wantedVolumes(readStoredRelative(game.dataDir, game.table.id), readIniVolumes(readTextIfExists(ini) || undefined, globalIni()));
  const atLaunch = realVolumes(wanted);
  for (const c of ['playfield', 'backglass'] as const) real[c].complete(atLaunch[c]);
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

export interface GainSession {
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
export function prepareSoundDirect(game: Pick<MixGame, 'table' | 'dataDir'>, log: (line: string) => void): void {
  const file = path.join(game.dataDir, SOUND_DIRECT_FILE);
  process.env[SOUND_DIRECT_ENV] = file;
  try {
    fs.mkdirSync(game.dataDir, { recursive: true });
    fs.rmSync(file, { force: true });
    fs.rmSync(file + SOUND_DIRECT_READY_SUFFIX, { force: true });
    const ini = findTableIni(game.table.file).path;
    const text = readTextIfExists(ini);
    const next = withoutStuckGains(text);
    if (next !== text) writeFileAtomic(ini, next);
  } catch (error) {
    log(`Son en direct (${game.table.id}) : préparation incomplète (${(error as Error).message}).`); // i18n-ignore : journal
  }
}

/** undefined : la table n'a pas ce son (pas de PuP-Pack, pas de ROM), pas de ligne. */
export function startGainVolume(kind: GainKind, game: MixGame & { pid: number | undefined }, log: (line: string) => void): GainSession | undefined {
  if (!applies(kind, game.table, game.dataDir)) return undefined;
  const text = GAIN_TEXT[kind];
  const sources = sourcesOf(kind, game.table, game.dataDir);
  const ini = findTableIni(game.table.file).path;
  const control = path.join(game.dataDir, SOUND_DIRECT_FILE);
  const globalIni = () => readTextIfExists(game.configurationIni) || undefined;
  const atLaunch = readTextIfExists(ini) || undefined;
  /** Les gains que VPX a lus en lançant la table : le direct les multiplie. */
  const launchGains = sources.map((source) => [source, readSourceGain(source, atLaunch, globalIni())] as const);
  let current = readGainVolume(kind, atLaunch, globalIni(), sources, readStoredGain(game.dataDir, game.table.id, kind));
  let changed = false;
  /** Les facteurs à écrire ; undefined : un gain nul au lancement ne se multiplie pas. */
  function factors(): Partial<Record<GainSource, number>> | undefined {
    const out: Partial<Record<GainSource, number>> = {};
    for (const [source, gain] of launchGains) {
      const factor = directFactor(current, gain);
      if (factor === undefined) return undefined;
      out[source] = factor;
    }
    return out;
  }
  /** Le plugin de cette partie s'est annoncé, et les gains de départ se multiplient. */
  const heard = () => Boolean(game.pid) && directReady(readTextIfExists(control + SOUND_DIRECT_READY_SUFFIX), game.pid!, sources) && factors() !== undefined;
  const note = (live: boolean) => `${live ? text.live() : text.later()}${saturation(kind, current)}`;
  function write(): void {
    const before = readTextIfExists(ini);
    const next = withGainVolume(kind, before, current, globalIni(), sources);
    if (next !== before) writeFileAtomic(ini, next);
  }
  /** Les facteurs transmis au plugin ; vrai s'il a dit les entendre. */
  function applyLive(): boolean {
    const wanted = factors();
    if (!game.pid || !wanted) return false;
    try {
      writeFileAtomic(control, directText(readTextIfExists(control), game.pid, wanted));
      return heard();
    } catch (error) {
      log(`${text.log} (${game.table.id}) : réglage en direct non transmis (${(error as Error).message}).`); // i18n-ignore : journal
      return false;
    }
  }
  let live: boolean | undefined;
  // Ce que le .ini ne dit pas à VPX (un vrai silence, ou plus que son gain maximal) : transmis dès le lancement.
  if (current === 0 || volumeGain(current) > GAIN_INI_MAX) {
    const told = applyLive();
    log(`${text.log} (${game.table.id}) : ${current} % au lancement, gain de VPX complété par le plugin${told ? '' : ' (plugin pas annoncé)'}.`); // i18n-ignore : journal
  }
  return {
    get volume() {
      return current;
    },
    get note() {
      return note(live ?? heard());
    },
    set(volume) {
      current = Math.min(GAIN_VOLUME_MAX, Math.max(0, Math.round(volume)));
      changed = true;
      live = applyLive();
      try {
        saveStoredGain(game.dataDir, game.table.id, kind, current);
        write();
      } catch (error) {
        log(`${text.log} (${game.table.id}) : .ini de la table non écrit (${(error as Error).message}).`); // i18n-ignore : journal
        return text.failed((error as Error).message);
      }
      log(`${text.log} (${game.table.id}) : ${current} %, ${live ? 'en direct' : 'à la partie suivante'}.`); // i18n-ignore : journal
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

export type TableMixId = 'table' | 'backglass' | 'playfield' | 'rom' | 'pup';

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
  rom: () => t('Amplification de la ROM'),
  pup: () => t('Volume du PuP-Pack'),
};

const HELP: Record<TableMixId, () => string> = {
  table: () => t('Volume général de cette table : il multiplie les autres volumes sans les modifier.'),
  backglass: () => `${t('Musique et voix, diffusées par les haut-parleurs du fronton.')} ${relativeHint()}`,
  playfield: () => `${t('Bruits mécaniques : flippers, bille, bumpers.')} ${relativeHint()}`,
  rom: () => t('Son joué par la ROM de la machine (ou son AltSound), jusqu’à 200 % (au-dessus de 100 %, il peut saturer), sans toucher au volume gardé dans la mémoire de la ROM. Réglé ici, il vaut dès la prochaine partie ; en cours de partie, appuie sur les deux MagnaSave ensemble pour le changer en direct.'),
  pup: () => t('Son des vidéos et des musiques du PuP-Pack, jusqu’à 200 % (au-dessus de 100 %, il peut saturer). Réglé ici, il vaut dès la prochaine partie ; en cours de partie, appuie sur les deux MagnaSave ensemble pour le changer en direct.'),
};

const MAX: Record<TableMixId, number> = { table: TABLE_VOLUME_MAX, backglass: RELATIVE_VOLUME_MAX, playfield: RELATIVE_VOLUME_MAX, rom: GAIN_VOLUME_MAX, pup: GAIN_VOLUME_MAX };

const hasOutputs = (cabinet: CabinetConfiguration | undefined): boolean => Boolean(cabinet && (outputVolumeSlots(cabinet.audio).length || cabinet.audio?.roles.backglass || cabinet.audio?.roles.playfield));

/** Les lignes présentes, dans l'ordre du groupe Son. */
export function tableMixIds(host: TableMixHost): TableMixId[] {
  return [...(hasOutputs(host.cabinet) ? (['table'] as const) : []), 'backglass', 'playfield', ...(['rom', 'pup'] as const).filter((kind) => applies(kind, host.table, host.dataDir))];
}

export function tableMixRow(host: TableMixHost, id: TableMixId): TableMixRow {
  const tableIni = host.readTableIni() || undefined;
  const globalIni = host.readGlobalIni() || undefined;
  let volume: number;
  let own: boolean;
  if (id === 'table') {
    volume = host.cabinet ? volumeOf(readTableOutputVolumes(host.dataDir, host.cabinet.id, host.table.id), TABLE_VOLUME_KEY) : TABLE_VOLUME_MAX;
    own = volume !== TABLE_VOLUME_MAX;
  } else if (id === 'pup' || id === 'rom') {
    const sources = sourcesOf(id, host.table, host.dataDir);
    volume = readGainVolume(id, tableIni, globalIni, sources, readStoredGain(host.dataDir, host.table.id, id));
    own = volume !== readGainVolume(id, undefined, globalIni, sources);
  } else {
    volume = wantedVolumes(readStoredRelative(host.dataDir, host.table.id), readIniVolumes(tableIni, globalIni))[id];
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
  const base = id === 'table' ? TABLE_VOLUME_MAX : id === 'pup' || id === 'rom' ? readGainVolume(id, undefined, globalIni, sourcesOf(id, host.table, host.dataDir)) : readRealVolumes(undefined, globalIni)[id];
  return [
    { label: t('Comme le réglage général : {value}', { value: mixText(base) }), value: undefined, note: t('retire la surcharge') },
    ...[...values].sort((a, b) => a - b).map((v) => ({ label: mixText(v), value: v })),
  ];
}

/** Enregistre une ligne (undefined : revenir à la valeur sans réglage) ; rend ce qu'il faut dire au joueur. */
export function chooseTableMix(host: TableMixHost, id: TableMixId, value: number | undefined): string {
  if (id === 'table') {
    if (host.cabinet) saveTableOutputVolume(host.dataDir, host.cabinet.id, host.table.id, TABLE_VOLUME_KEY, value ?? TABLE_VOLUME_MAX);
  } else if (id === 'pup' || id === 'rom') {
    const globalIni = host.readGlobalIni() || undefined;
    const text = host.readTableIni();
    const next = withGainVolume(id, text, value, globalIni, sourcesOf(id, host.table, host.dataDir));
    if (next !== text) host.writeTableIni(next);
    saveStoredGain(host.dataDir, host.table.id, id, value);
  } else {
    const text = host.readTableIni();
    const change = changeRelativeVolume(text, host.readGlobalIni() || undefined, readStoredRelative(host.dataDir, host.table.id), id, value);
    if (change.tableIni !== text) host.writeTableIni(change.tableIni);
    saveStoredRelative(host.dataDir, host.table.id, change.wanted);
  }
  const row = tableMixRow(host, id);
  const said = t('{name} : {value}, enregistré pour cette table.', { name: row.label, value: row.value });
  if (id === 'pup' || id === 'rom') return `${said}${saturation(id, row.volume)}`;
  return id === 'table' ? said : `${said} ${relativeHint()}`;
}
