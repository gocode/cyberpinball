// Packs AltSound (sons remasterisés) qui font planter VPX à leur chargement.
//
// Le plugin AltSound de VPX 10.8 (libaltsound, commit f4b790a) lit le pack de la ROM au démarrage
// de la partie, dans le fil principal. Trois défauts de sa lecture tuent VPX sans message
// (0xC0000005, ou une exception C++ non attrapée) :
//  - g-sound.csv : une ligne dont le TYPE n'est ni music, callout, solo, sfx ni overlay. Le message
//    d'erreur est écrit avec un « %s » sans argument (gsound_csv_parser.cpp:93) : lecture de 0xF dans
//    ucrtbase. Rapports de Qdp5 sur Taxi et The Addams Family, 11/2026.
//  - format legacy (dossiers jingle, music, sfx, single, voice) : la première entrée retenue d'une
//    catégorie n'est pas un dossier (un .wav posé dans music) : readdir(NULL), lecture de 0x148.
//  - format legacy : dossier de son dont le nom ne commence pas par un numéro (« theme » au lieu de
//    « 000001-theme ») : std::stoul lève une exception que rien n'attrape.
// Ce module rejoue la lecture de libaltsound à l'identique (mêmes règles de découpage, même ordre
// des dossiers) pour dire, avant la partie, si le pack va planter. Le diagnostic met alors le pack
// de côté : la table se joue avec les sons de la ROM, comme le ferait une libaltsound corrigée.
// Vérifié sur le banc de la DLL officielle (altsound64.dll de VPX 10.8.1-5436) : tests altsoundpack.test.ts.

import * as fs from 'node:fs';
import * as path from 'node:path';

/** Ce qui fera planter VPX au chargement du pack. */
export type AltsoundCrash =
  | { kind: 'gsoundType'; pack: string; line: number; type: string }
  | { kind: 'legacyFile'; pack: string; file: string }
  | { kind: 'legacyId'; pack: string; folder: string };

/** Formats que libaltsound reconnaît (altsound.ini, section [format]). */
export type AltsoundFormat = 'g-sound' | 'altsound' | 'legacy';

const GSOUND_TYPES = new Set(['music', 'callout', 'solo', 'sfx', 'overlay']);
/** Catégories du format legacy, dans l'ordre de lecture d'AltsoundFileParser::parse. */
const LEGACY_CATEGORIES = ['jingle', 'music', 'sfx', 'single', 'voice'];
/** Dossiers qui font choisir le format legacy faute d'altsound.ini et de .csv (get_altsound_format : pas « single »). */
const LEGACY_MARKERS = ['jingle', 'music', 'sfx', 'voice'];
/** Suffixe du pack mis de côté : le plugin cherche le dossier au nom exact de la ROM et ne le trouve plus. */
export const ALTSOUND_OFF_SUFFIX = ' (off)';

function list(dir: string): string[] {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
}

function kindOf(p: string): 'dir' | 'file' | undefined {
  try {
    const s = fs.statSync(p);
    return s.isDirectory() ? 'dir' : s.isFile() ? 'file' : undefined;
  } catch {
    return undefined;
  }
}

/** Entrée de `dir` dont le nom vaut `name` sans tenir compte de la casse (Windows). */
function entry(dir: string, name: string, kind?: 'dir' | 'file'): string | undefined {
  const found = list(dir).find((e) => e.toLowerCase() === name.toLowerCase());
  if (!found) return undefined;
  const p = path.join(dir, found);
  return !kind || kindOf(p) === kind ? p : undefined;
}

/**
 * Pack que le plugin AltSound chargera pour cette ROM (OnControllersChanged) : `<table>\altsound\<rom>`,
 * sinon `<table>\pinmame\altsound\<rom>`. Le premier trouvé sert seul.
 */
export function altsoundPackOf(tableFolder: string, rom: string): string | undefined {
  for (const base of [tableFolder, path.join(tableFolder, 'pinmame')]) {
    const root = entry(base, 'altsound', 'dir');
    const pack = root ? entry(root, rom, 'dir') : undefined;
    if (pack) return pack;
  }
  return undefined;
}

/** trim de libaltsound : espaces seulement, et la chaîne inchangée si elle n'a que des espaces. */
function altTrim(s: string): string {
  const t = s.replace(/^ +| +$/g, '');
  return t === '' ? s : t;
}

/** tolower du C (locale « C ») : seules les lettres A à Z changent. */
function cLower(s: string): string {
  return s.replace(/[A-Z]/g, (c) => c.toLowerCase());
}

/**
 * Format retenu par libaltsound : celui d'altsound.ini s'il existe (section [format], clé format,
 * comme inipp), sinon g-sound.csv, altsound.csv, puis un dossier du format legacy. undefined :
 * l'initialisation échoue proprement, sans planter.
 */
export function altsoundFormat(pack: string): AltsoundFormat | undefined {
  const ini = entry(pack, 'altsound.ini', 'file');
  if (ini) {
    let text: string;
    try {
      text = fs.readFileSync(ini, 'latin1');
    } catch {
      return undefined;
    }
    let section = '';
    let value: string | undefined;
    for (const raw of text.split('\n')) {
      const line = raw.replace(/^[ \t\r\n\f\v]+|[ \t\r\n\f\v]+$/g, '');
      if (!line || line.startsWith(';')) continue;
      if (line.startsWith('[') && line.endsWith(']')) section = line.slice(1, -1);
      else if (section === 'format' && value === undefined) {
        const eq = line.indexOf('=');
        if (eq > 0 && line.slice(0, eq).trim() === 'format') value = line.slice(eq + 1).trim();
      }
    }
    const format = cLower(altTrim(value ?? ''));
    return format === 'g-sound' || format === 'altsound' || format === 'legacy' ? format : undefined;
  }
  if (entry(pack, 'g-sound.csv', 'file')) return 'g-sound';
  if (entry(pack, 'altsound.csv', 'file')) return 'altsound';
  return LEGACY_MARKERS.some((d) => entry(pack, d, 'dir')) ? 'legacy' : undefined;
}

/** std::stoul / strtoul : convertit au moins un chiffre, sinon invalid_argument ; au-delà de 32 bits, out_of_range. */
function stoulThrows(s: string, base: 10 | 16): boolean {
  const m = (base === 16 ? /^[ \t\n\v\f\r]*[+-]?(?:0[xX](?=[0-9a-fA-F]))?([0-9a-fA-F]+)/ : /^[ \t\n\v\f\r]*[+-]?([0-9]+)/).exec(s);
  if (!m) return true;
  const digits = m[1]!.replace(/^0+/, '');
  return base === 16 ? digits.length > 8 : digits.length > 10 || (digits.length === 10 && digits > '4294967295');
}

/** std::stof : au moins un nombre lisible en tête (strtof), sinon invalid_argument ; hors des float, out_of_range. */
function stofThrows(s: string): boolean {
  const m = /^[ \t\n\v\f\r]*([+-]?(?:\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?|inf(?:inity)?|nan))/i.exec(s);
  if (!m) return true;
  const v = Math.abs(Number(m[1]!.replace(/^([+-]?)inf(inity)?$/i, '$1Infinity').replace(/^[+-]?nan$/i, '0')));
  return Number.isFinite(v) && (v > 3.4028234663852886e38 || (v !== 0 && v < 1.1754943508222875e-38));
}

/**
 * Rejoue GSoundCsvParser::parse : en-tête sauté, « \r » final retiré, lignes vides sautées, guillemets
 * retirés, champs coupés aux virgules (ID, TYPE, GAIN, DUCKING_PROFILE, FNAME). Un champ absent ou
 * illisible arrête la lecture sans planter ; un TYPE inconnu plante.
 */
function gsoundCrash(pack: string): AltsoundCrash | undefined {
  const csv = entry(pack, 'g-sound.csv', 'file');
  if (!csv) return undefined;
  let text: string;
  try {
    text = fs.readFileSync(csv, 'latin1');
  } catch {
    return undefined;
  }
  const lines = text.split('\n');
  for (let i = 1; i < lines.length; i++) {
    let line = lines[i]!;
    if (line.endsWith('\r')) line = line.slice(0, -1);
    if (!line) continue;
    line = line.replace(/"/g, '');
    // std::getline(ss, field, ',') : un dernier champ vide après une virgule finale n'est pas lu.
    const fields = line.split(',');
    if (fields.length > 1 && fields.at(-1) === '') fields.pop();
    const [id, type, gain, ducking, fname] = fields;
    if (id === undefined || stoulThrows(altTrim(id), 16)) return undefined;
    if (type === undefined) return undefined;
    const kind = cLower(altTrim(type));
    if (!GSOUND_TYPES.has(kind)) return { kind: 'gsoundType', pack, line: i + 1, type: altTrim(type) };
    if (gain === undefined || stofThrows(altTrim(gain))) return undefined;
    if (ducking === undefined || stoulThrows(altTrim(ducking === '' ? '0' : ducking), 10)) return undefined;
    // trim laisse « "   " » tel quel : seul un champ vide arrête la lecture.
    if (fname === undefined || fname === '') return undefined;
  }
  return undefined;
}

/** Nom que libaltsound ne prend pas pour un son : « . » en tête, ou « .txt », « .ini » dedans (casse comprise). */
function skipped(name: string): boolean {
  return name.startsWith('.') || name.includes('.txt') || name.includes('.ini');
}

/**
 * Rejoue AltsoundFileParser::parse : son opendir garde un seul DIR (statique), si bien que seule la
 * première entrée retenue de chaque catégorie est lue, dans l'ordre du disque (celui de readdirSync).
 * Si ce n'est pas un dossier : readdir(NULL). Si ce dossier contient un son et que ses six premiers
 * caractères ne commencent pas par un nombre : std::stoul lève une exception non attrapée.
 */
function legacyCrash(pack: string): AltsoundCrash | undefined {
  for (const category of LEGACY_CATEGORIES) {
    const dir = entry(pack, category, 'dir');
    if (!dir) continue;
    const first = list(dir).find((n) => !skipped(n));
    if (first === undefined) continue;
    const p = path.join(dir, first);
    if (kindOf(p) !== 'dir') return { kind: 'legacyFile', pack, file: p };
    if (list(p).some((n) => !skipped(n)) && stoulThrows(altTrim(first.slice(0, 6)), 10)) return { kind: 'legacyId', pack, folder: p };
  }
  return undefined;
}

/** Le pack fera-t-il planter VPX à son chargement ? undefined : il se charge, ou échoue sans planter. */
export function altsoundCrash(pack: string): AltsoundCrash | undefined {
  const format = altsoundFormat(pack);
  if (format === 'g-sound') return gsoundCrash(pack);
  if (format === 'legacy') return legacyCrash(pack);
  return undefined;
}

/** Nom libre pour mettre le pack de côté, à côté de lui : « taf_l7 (off) », « taf_l7 (off 2) »… */
export function altsoundOffPath(pack: string): string {
  const dir = path.dirname(pack);
  const base = path.basename(pack);
  for (let n = 1; ; n++) {
    const p = path.join(dir, `${base}${n === 1 ? ALTSOUND_OFF_SUFFIX : ` (off ${n})`}`);
    if (!fs.existsSync(p)) return p;
  }
}
