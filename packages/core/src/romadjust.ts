// Réglages de la ROM d'une table (décision du 05/12/2026) : billes par partie, jeu gratuit,
// sauve-balle, extra balls, replay, langue, difficulté propre au jeu… changés depuis « Réglages de
// cette table » au lieu du menu de service de la machine.
//
// La ROM elle-même n'est jamais touchée : ses réglages vivent dans sa mémoire (<rom>.nv), lue et
// écrite d'après sa carte (Pinball Memory Maps, ballcount.ts), sommes de contrôle refaites
// (writeRomBytes, romscores.ts). Avant la première modification, la mémoire entière est copiée à
// côté (<rom>.nv.cyberpinball-origine) et cette copie n'est plus jamais réécrite : chaque réglage
// peut revenir à sa valeur d'origine, ou à sa valeur d'usine. Revenir à l'origine repose les seuls
// réglages : les records et les compteurs gagnés depuis restent.
//
// Machines : WPC et Stern SAM dont la carte détaille les réglages (plage comprise). Les réglages
// de monnayeur, de puissance des bobines, de billetterie, d'identification, d'horloge, de volume et
// les tableaux de champions ne sont pas proposés. WPC dont la carte situe seulement le bloc des
// réglages : les quelques réglages courants à leur place déduite (DEDUCED), sans valeur d'usine.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { wpcBareAdjustments, type RomMemory } from './ballcount';
import { formatNumber, t } from './i18n';
import { romPlace, romProtected, writeRomBytes } from './romscores';

/** La mémoire d'avant la première modification, à côté du .nv. */
export const ROM_ORIGIN_SUFFIX = '.cyberpinball-origine';

const PLATFORMS = /^(williams-wpc|stern-sam)/i;

/** Ce qu'une carte dit d'un réglage. */
interface Entry {
  label?: unknown;
  start?: unknown;
  length?: unknown;
  encoding?: unknown;
  endian?: unknown;
  nibble?: unknown;
  mask?: unknown;
  min?: unknown;
  max?: unknown;
  multiple_of?: unknown;
  default?: unknown;
  values?: unknown;
  invert?: unknown;
  special_values?: unknown;
  scale?: unknown;
  offset?: unknown;
  prefix?: unknown;
  suffix?: unknown;
  units?: unknown;
}

/** Un réglage proposé au joueur. Les valeurs sont celles gardées en mémoire (avant scale et offset). */
export interface RomSetting {
  /** Sa place dans la mémoire : l'identifiant du réglage. */
  id: string;
  /** Libellé écrit par la ROM dans son menu. */
  label: string;
  /** Nom affiché : en français pour les réglages courants, sinon celui de la ROM. */
  name: string;
  /** `standard` : réglage commun aux machines ; `game` : propre à ce jeu. */
  scope: 'standard' | 'game';
  encoding: 'enum' | 'int' | 'bcd';
  /** Place dans le .nv. */
  at: number;
  length: number;
  little: boolean;
  min: number;
  max: number;
  step: number;
  /** Valeurs hors de la suite, et libellés des valeurs particulières (« 0 : OFF »). */
  special: Readonly<Record<number, string>>;
  /** Choix d'un réglage à liste, dans l'ordre de leurs valeurs. */
  values?: readonly string[];
  factory?: number;
  scale: number;
  offset: number;
  prefix: string;
  suffix: string;
  units?: 'seconds' | 'minutes';
  /** À sa place déduite : la carte de cette ROM ne détaille pas ses réglages. */
  deduced?: true;
}

/**
 * Les réglages d'une WPC à carte non détaillée, par leur distance au début du bloc : même libellé et
 * mêmes bornes dans les 71 cartes WPC détaillées (mesuré le 05/12/2026).
 */
const DEDUCED: readonly (readonly [number, Entry])[] = [
  [2, { label: 'Balls Per Game', length: 2, encoding: 'int', min: 1, max: 10 }],
  [4, { label: 'Tilt Warnings', length: 2, encoding: 'int', min: 1, max: 10 }],
  [6, { label: 'Max. E.B. Count', length: 2, encoding: 'int', min: 0, max: 10, special_values: { 0: 'NO EX. BALL' } }],
];

/**
 * Replay et langue sont aussi à leur place (+11, +43), mais leur liste change d'un jeu à l'autre
 * (ROM en anglais seul, français en deuxième) : seulement pour les ROM essayées au banc libpinmame.
 */
const DEDUCED_LISTS: readonly (readonly [number, Entry])[] = [
  [11, { label: 'Replay System', encoding: 'enum', values: ['Auto %', 'Fixed'] }],
  [43, { label: 'Language', encoding: 'enum', values: ['English', 'Deutsch', 'Francais'] }],
];
const LISTS_PROVEN = /^(mm_109b|mb_106b|taf_l7|tz_94h)$/;

/** Ce que la carte détaille ; à défaut, les réglages d'une WPC à leur place déduite. */
function adjustmentGroups(memory: RomMemory, rom: string): { groups: [string, (Entry | undefined)[]][]; deduced: boolean } {
  const block = wpcBareAdjustments(memory);
  if (block === undefined) return { groups: Object.entries(memory.map.adjustments ?? {}).map(([group, entries]) => [group, Object.values(entries ?? {}) as Entry[]]), deduced: false };
  const entries = [...DEDUCED, ...(LISTS_PROVEN.test(rom) ? DEDUCED_LISTS : [])].map(([delta, entry]) => ({ ...entry, start: block + delta }));
  return { groups: [['standard', entries]], deduced: true };
}

/** Réglages courants, dans l'ordre d'affichage : le libellé de la ROM, puis le nom donné au joueur. */
const COMMON: readonly (readonly [RegExp, (n: string) => string])[] = [
  [/^balls? per game$/i, () => t('Billes par partie')],
  [/^free play$/i, () => t('Jeu gratuit')],
  [/^ball save time$/i, () => t('Durée du sauve-balle')],
  [/^ball saves$/i, () => t('Sauve-balles')],
  [/^tilt warnings$/i, () => t('Avertissements avant tilt')],
  [/^(max\.? ?e\.? ?b\.?,? ?count|extra ball limit)$/i, () => t('Extra balls au plus par partie')],
  [/^max\.? ?e\.? ?b\.? ?per b\.? ?i\.? ?p\.?$/i, () => t('Extra balls au plus par bille')],
  [/^(extra ?ball percentage|extraball percnt|ex\.? ?ball percent)$/i, () => t('Extra balls : fréquence visée')],
  [/^extra ?ball memory$/i, () => t('Extra ball allumée gardée')],
  [/^consolation ball$/i, () => t('Bille de consolation')],
  [/^replay (system|type)$/i, () => t('Replay : attribution')],
  [/^replay percent(age)?$/i, () => t('Replay : fréquence visée')],
  [/^(auto )?replay start$/i, () => t('Replay : score de départ')],
  [/^dynamic replay start$/i, () => t('Replay dynamique : score de départ')],
  [/^replay levels$/i, () => t('Replay : nombre de paliers')],
  [/^replay (?:level |l)#?(\d)$/i, (n) => t('Replay : palier {n}', { n })],
  [/^replay boost$/i, () => t('Replay : hausse après un replay')],
  [/^replay award$/i, () => t('Replay : récompense')],
  [/^special award$/i, () => t('Spécial : récompense')],
  [/^(special percent(age)?)$/i, () => t('Spécial : fréquence visée')],
  [/^special limit$/i, () => t('Spéciaux au plus par partie')],
  [/^match (feature|percentage)$/i, () => t('Loterie de fin de partie')],
  [/^match award$/i, () => t('Loterie : récompense')],
  [/^timed plunger$/i, () => t('Lancement automatique après')],
  [/^(tournament play|competition mode)$/i, () => t('Mode compétition')],
  [/^family mode$/i, () => t('Mode familial')],
  [/^game re-?start$/i, () => t('Relancer pendant une partie')],
  [/^language$/i, () => t('Langue de la machine')],
  [/^attract sounds$/i, () => t('Sons entre les parties')],
];

/** Ce qui ne regarde que l'exploitant de la machine, ou se règle ailleurs (le volume). */
const HIDDEN = /pric|coin ?(input|door)|coindoor|credit limit|free game limit|ticket|tick\.|bill valid|(coil pulse|flash lamp|slingshot) power|power sav|knocker|volume|\bvol\b|\bvol\.|clock style|date style|time format|show time|custom m|location id|game id|euro\.? scr|fast boot|q24|champion|high score|hstd|^disable|motor sw|dim illum|player language/i;

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && /^-?(0x[0-9a-f]+|\d+)$/i.test(v) ? Number(v) : undefined);

/** La suite des valeurs d'une liste : écrite sur place, ou nommée dans « _metadata.values » de la carte. */
function listOf(memory: RomMemory, values: unknown): string[] | undefined {
  const named = typeof values === 'string' ? (memory.map._metadata as { values?: Record<string, unknown> } | undefined)?.values?.[values] : values;
  return Array.isArray(named) && named.length > 1 && named.length <= 256 && named.every((v) => ['string', 'number', 'boolean'].includes(typeof v)) ? named.map(String) : undefined;
}

function settingOf(memory: RomMemory, nv: Buffer, e: Entry, standard: boolean): RomSetting | undefined {
  const label = typeof e.label === 'string' ? e.label.trim() : '';
  if (!label || HIDDEN.test(label) || e.mask !== undefined) return undefined;
  // « bool » (cartes plus anciennes) : une liste Non / Oui, 0 ou 1 en mémoire.
  const flag = e.encoding === 'bool';
  const encoding = flag ? 'enum' : e.encoding;
  if (encoding !== 'enum' && encoding !== 'int' && encoding !== 'bcd') return undefined;
  const length = num(e.length) ?? 1;
  if (length < 1 || length > 4) return undefined;
  const where = romPlace(memory, nv, { start: e.start, length, nibble: e.nibble });
  if (!where || !romProtected(memory, nv, where.at, where.length)) return undefined;
  const values = flag ? (e.invert === true ? ['YES', 'NO'] : ['NO', 'YES']) : encoding === 'enum' ? listOf(memory, e.values) : undefined;
  const min = encoding === 'enum' ? 0 : num(e.min);
  const max = encoding === 'enum' ? (values ? values.length - 1 : undefined) : num(e.max);
  if (min === undefined || max === undefined || max <= min || (encoding === 'bcd' && min < 0)) return undefined;
  const special: Record<number, string> = {};
  if (e.special_values && typeof e.special_values === 'object') {
    for (const [k, v] of Object.entries(e.special_values)) if (num(k) !== undefined) special[num(k)!] = String(v);
  }
  const common = COMMON.map(([re, name], rank) => ({ m: re.exec(label), name, rank })).find((c) => c.m);
  const factory = num(e.default);
  const setting: RomSetting = {
    id: where.at.toString(16),
    label,
    name: common ? common.name(common.m![1] ?? '') : label,
    scope: common || standard ? 'standard' : 'game',
    encoding,
    at: where.at,
    length: where.length,
    little: (e.endian ?? memory.platform.endian) === 'little',
    min,
    max,
    step: Math.max(1, num(e.multiple_of) ?? 1),
    special,
    ...(values ? { values } : {}),
    scale: num(e.scale) ?? 1,
    offset: num(e.offset) ?? 0,
    prefix: typeof e.prefix === 'string' ? e.prefix : '',
    suffix: typeof e.suffix === 'string' ? e.suffix : '',
    ...(e.units === 'seconds' || e.units === 'minutes' ? { units: e.units } : {}),
  };
  return factory !== undefined && isRomValue(setting, factory) ? { ...setting, factory } : setting;
}

/** Une taille de mémoire d'après la plateforme, pour situer les réglages sans .nv. */
function blankNv(memory: RomMemory): Buffer {
  const sizes = (memory.platform.memory_layout ?? []).filter((r) => r.type === 'nvram').map((r) => num(r.size) ?? 0);
  return Buffer.alloc(Math.min(sizes[0] ?? 0, 4 * 1024 * 1024));
}

/**
 * Les réglages proposés pour cette ROM : les courants d'abord (dans l'ordre de COMMON), puis les
 * autres réglages standard, puis ceux propres au jeu dans l'ordre du menu de la ROM. Vide hors
 * WPC et Stern SAM, ou quand la carte ne détaille pas les réglages (WPC : ni ne situe leur bloc).
 */
export function romSettings(memory: RomMemory, rom = ''): RomSetting[] {
  if (!PLATFORMS.test(String(memory.map._metadata?.platform ?? ''))) return [];
  const nv = blankNv(memory);
  const found: { setting: RomSetting; rank: number }[] = [];
  const taken = new Set<string>();
  let order = 0;
  const { groups, deduced } = adjustmentGroups(memory, rom);
  for (const [group, entries] of groups) {
    const standard = !/feature/i.test(group);
    for (const entry of entries) {
      let setting = entry ? settingOf(memory, nv, entry, standard) : undefined;
      if (!setting || taken.has(setting.id)) continue;
      if (deduced) setting = { ...setting, deduced: true };
      taken.add(setting.id);
      const rank = COMMON.findIndex(([re]) => re.test(setting.label));
      // Les paliers de replay se suivent dans l'ordre de leur numéro.
      const level = Number(/(\d)$/.exec(setting.label)?.[1] ?? 0);
      found.push({ setting, rank: rank >= 0 ? rank + level / 100 : setting.scope === 'standard' ? COMMON.length + ++order / 10_000 : COMMON.length + 1 + ++order / 10_000 });
    }
  }
  return found.sort((a, b) => a.rank - b.rank).map((f) => f.setting);
}

/** Cette valeur est-elle de celles que le menu de la ROM propose ? */
export function isRomValue(s: RomSetting, raw: number): boolean {
  if (!Number.isInteger(raw)) return false;
  if (s.special[raw] !== undefined) return true;
  return raw >= s.min && raw <= s.max && raw % s.step === 0;
}

/** La valeur gardée en mémoire ; undefined si la ROM y a autre chose que ce que son menu propose. */
export function readRomSetting(s: RomSetting, nv: Buffer): number | undefined {
  if (nv.length < s.at + s.length) return undefined;
  const bytes = [...nv.subarray(s.at, s.at + s.length)];
  if (s.little) bytes.reverse();
  if (s.encoding === 'bcd' && bytes.some((b) => (b & 15) > 9 || b >> 4 > 9)) return undefined;
  let raw = s.encoding === 'bcd' ? bytes.reduce((n, b) => n * 100 + (b >> 4) * 10 + (b & 15), 0) : bytes.reduce((n, b) => n * 256 + b, 0);
  // Réglage à valeurs négatives : complément à deux sur la longueur gardée.
  if (s.min < 0 && raw >= 256 ** s.length / 2) raw -= 256 ** s.length;
  return isRomValue(s, raw) ? raw : undefined;
}

function encode(s: RomSetting, raw: number): Buffer | undefined {
  const bytes: number[] = [];
  let n = raw < 0 ? raw + 256 ** s.length : raw;
  for (let i = 0; i < s.length; i++) {
    if (s.encoding === 'bcd') {
      bytes.push(((Math.floor(n / 10) % 10) << 4) | n % 10);
      n = Math.floor(n / 100);
    } else {
      bytes.push(n % 256);
      n = Math.floor(n / 256);
    }
  }
  if (n !== 0) return undefined;
  return Buffer.from(s.little ? bytes : bytes.reverse());
}

/** La valeur suivante (1) ou précédente (-1) du réglage ; la même en bout de course. */
export function stepRomSetting(s: RomSetting, raw: number | undefined, direction: 1 | -1): number {
  if (raw === undefined) return s.factory ?? s.min;
  const next =
    direction > 0
      ? raw < s.min
        ? s.min
        : (Math.floor(raw / s.step) + 1) * s.step
      : raw > s.max
        ? s.max
        : (Math.ceil(raw / s.step) - 1) * s.step;
  const outside = Object.keys(s.special)
    .map(Number)
    .filter((k) => (k < s.min || k > s.max) && (direction > 0 ? k > raw : k < raw));
  const candidates = [...(next >= s.min && next <= s.max ? [next] : []), ...outside];
  if (!candidates.length) return raw;
  return direction > 0 ? Math.min(...candidates) : Math.max(...candidates);
}

/** Valeurs d'une même liste à choisir aux flippers : au-delà, une plage numérique avance par paliers. */
const MAX_CHOICES = 250;

/**
 * Les valeurs à proposer en liste, dans l'ordre : toutes quand la plage s'y prête ; sinon des
 * paliers ronds (1, 2 ou 5 × 10ⁿ : les scores de replay d'un Stern SAM vont de 5 à 150 millions
 * au point près), complétés des bornes. `keep` (valeur actuelle, d'origine, d'usine) y reste
 * toujours.
 */
export function romSettingChoices(s: RomSetting, keep: readonly (number | undefined)[] = []): number[] {
  const count = Math.floor((s.max - s.min) / s.step) + 1;
  let every = s.step;
  if (!s.values && count > MAX_CHOICES) {
    for (let scale = 1; every === s.step; scale *= 10) {
      const round = [1, 2, 5].map((n) => n * scale).find((n) => n % s.step === 0 && (s.max - s.min) / n <= MAX_CHOICES);
      if (round) every = round;
      else if (scale > s.max - s.min) break;
    }
  }
  const found = new Set<number>([s.min, s.max]);
  for (let value = Math.ceil(s.min / every) * every; value <= s.max; value += every) found.add(value);
  for (const value of [...keep, ...Object.keys(s.special).map(Number)]) if (value !== undefined) found.add(value);
  return [...found].filter((value) => isRomValue(s, value)).sort((a, b) => a - b);
}

/** « Billes par partie » : le seul réglage qui compte pour le classement. */
export function isBallsSetting(s: RomSetting): boolean {
  return /^balls? per game$/i.test(s.label);
}

/** Les mots d'un menu anglais que tout joueur lit mieux dans sa langue. */
function word(text: string): string {
  if (/^yes$/i.test(text)) return t('Oui');
  if (/^no$/i.test(text)) return t('Non');
  if (/^on$/i.test(text)) return t('Activé');
  if (/^off$/i.test(text)) return t('Désactivé');
  return text;
}

/** La valeur telle qu'on l'affiche. */
export function romSettingText(s: RomSetting, raw: number | undefined): string {
  if (raw === undefined) return t('valeur inconnue');
  if (s.values) return word(s.values[raw] ?? String(raw));
  if (s.special[raw] !== undefined) return word(s.special[raw]!);
  const shown = raw * s.scale + s.offset;
  if (s.units === 'seconds') return t('{n} s', { n: formatNumber(shown) });
  if (s.units === 'minutes') return t('{n} min', { n: formatNumber(shown) });
  return `${s.prefix}${formatNumber(shown)}${s.suffix ? (s.suffix === '%' ? ' %' : s.suffix) : ''}`;
}

// ---------------------------------------------------------------------------
// Une table

export interface RomSettingState {
  setting: RomSetting;
  /** La valeur que la ROM jouera ; sans mémoire, sa valeur d'usine. */
  value?: number;
  /** La valeur d'avant la première modification, quand Cyber Pinball en a modifié la mémoire. */
  origin?: number;
}

export type RomSettingsStatus =
  | { kind: 'none'; rom?: string; reason: string }
  | {
      /** absent : pas encore de mémoire (la ROM la crée à sa première partie) ; ready : réglable. */
      kind: 'absent' | 'ready';
      rom: string;
      file: string;
      memory: RomMemory;
      settings: RomSettingState[];
      /** La mémoire d'origine est gardée : Cyber Pinball a modifié des réglages. */
      kept: boolean;
    };

const readFile = (file: string): Buffer | undefined => {
  try {
    // lecture entière : mémoire d'une ROM (.nv), quelques ko à quelques centaines
    return fs.readFileSync(file);
  } catch {
    return undefined;
  }
};

/** La mémoire d'origine de ce .nv, si Cyber Pinball l'a modifié. */
export function readRomOrigin(file: string): Buffer | undefined {
  return readFile(file + ROM_ORIGIN_SUFFIX);
}

/**
 * Les réglages des ROM de la table (celles que PinMAME charge, alias compris) : ceux de la première
 * dont la carte en détaille. `memory` rend la carte en cache (cachedRomMemory), sans réseau.
 */
export function romSettingsStatus(input: { roms: readonly string[]; pinmameDir: string | undefined; memory(rom: string): RomMemory | undefined }): RomSettingsStatus {
  const roms = [...new Set(input.roms.map((r) => r.trim().toLowerCase()).filter((r) => /^[a-z0-9_-]{1,32}$/.test(r)))];
  let first: RomSettingsStatus | undefined;
  for (const rom of roms) {
    const memory = input.memory(rom);
    if (!memory) {
      first ??= { kind: 'none', rom, reason: t('carte mémoire de {rom} pas encore connue', { rom }) };
      continue;
    }
    const settings = romSettings(memory, rom);
    if (!settings.length) {
      first ??= { kind: 'none', rom, reason: t('la carte de {rom} ne détaille pas encore ses réglages', { rom }) };
      continue;
    }
    if (!input.pinmameDir) return { kind: 'none', rom, reason: t('dossier de PinMAME introuvable') };
    const file = path.join(input.pinmameDir, 'nvram', `${rom}.nv`);
    const nv = readFile(file);
    if (!nv) return { kind: 'absent', rom, file, memory, kept: false, settings: settings.map((setting) => ({ setting, ...(setting.factory !== undefined ? { value: setting.factory } : {}) })) };
    // Places déduites : les trois réglages communs doivent s'y lire, sinon rien n'est proposé.
    if (settings.some((s) => s.deduced && s.encoding === 'int' && readRomSetting(s, nv) === undefined)) return { kind: 'none', rom, reason: t('la mémoire de {rom} n’a pas la forme attendue', { rom }) };
    const origin = readRomOrigin(file);
    return {
      kind: 'ready',
      rom,
      file,
      memory,
      kept: origin !== undefined,
      settings: settings.map((setting) => {
        const value = readRomSetting(setting, nv);
        const was = origin && origin.length === nv.length ? readRomSetting(setting, origin) : undefined;
        return { setting, ...(value !== undefined ? { value } : {}), ...(was !== undefined ? { origin: was } : {}) };
      }),
    };
  }
  return first ?? { kind: 'none', reason: t('la table ne joue pas de ROM') };
}

export type RomSettingsWrite = { ok: true; changed: number } | { ok: false; reason: string };

/**
 * Écrit ces réglages, hors partie : la mémoire relue juste avant (des records ont pu s'y écrire),
 * sa copie d'origine gardée avant la première modification, écriture atomique. Tout ou rien.
 */
export function setRomSettings(status: RomSettingsStatus, changes: readonly { id: string; value: number }[]): RomSettingsWrite {
  if (status.kind === 'none') return { ok: false, reason: status.reason };
  const nv = readFile(status.file);
  if (!nv) return { ok: false, reason: t('pas encore de mémoire : la ROM la crée à sa première partie') };
  const writes: { at: number; bytes: Buffer }[] = [];
  const wanted: { setting: RomSetting; value: number }[] = [];
  for (const change of changes) {
    const setting = status.settings.find((s) => s.setting.id === change.id)?.setting;
    if (!setting) return { ok: false, reason: t('réglage inconnu de cette ROM') };
    const bytes = isRomValue(setting, change.value) ? encode(setting, change.value) : undefined;
    if (!bytes) return { ok: false, reason: t('la ROM ne propose pas cette valeur pour « {name} »', { name: setting.name }) };
    if (readRomSetting(setting, nv) === change.value) continue;
    writes.push({ at: setting.at, bytes });
    wanted.push({ setting, value: change.value });
  }
  if (!writes.length) return { ok: true, changed: 0 };
  const out = writeRomBytes(status.memory, nv, writes);
  if (!out.ok) return out;
  if (wanted.some((w) => readRomSetting(w.setting, out.data) !== w.value)) return { ok: false, reason: t('relecture différente après écriture') };
  // La copie d'origine d'abord : sans elle, rien n'est modifié. Jamais réécrite ensuite.
  try {
    if (!fs.existsSync(status.file + ROM_ORIGIN_SUFFIX)) writeFileAtomic(status.file + ROM_ORIGIN_SUFFIX, nv);
  } catch (error) {
    return { ok: false, reason: t('mémoire d’origine impossible à garder ({error})', { error: (error as Error).message }) };
  }
  writeFileAtomic(status.file, out.data);
  return { ok: true, changed: writes.length };
}

/**
 * Remet des réglages à leur valeur d'origine (celle d'avant la première modification) ou d'usine
 * (celle de la carte) : tous, ou ceux nommés. Les records et les compteurs restent.
 */
export function restoreRomSettings(status: RomSettingsStatus, to: 'origin' | 'factory', ids?: readonly string[]): RomSettingsWrite {
  if (status.kind === 'none') return { ok: false, reason: status.reason };
  if (to === 'origin' && !readRomOrigin(status.file)) return { ok: false, reason: t('Cyber Pinball n’a encore rien modifié dans cette mémoire') };
  const changes = status.settings.flatMap((s) => {
    const value = to === 'origin' ? s.origin : s.setting.factory;
    return value !== undefined && (!ids || ids.includes(s.setting.id)) ? [{ id: s.setting.id, value }] : [];
  });
  return setRomSettings(status, changes);
}
