// Mémoire d'une machine Stern SPIKE 2 jouée avec UnSpike : lire et poser la langue, le Free Play et le
// volume avant que le joueur voie le jeu (la mise en route de Stern demande sinon un clavier ou le coin door).
//
// Sous <upper> (UnSpike : <racine>\nvram\<machine>), data\nv\<jeu> contient :
// - NVM\0000000N : les définitions (« MAP0 ») : pour chaque réglage son empreinte, son origine, ses bornes
//   et son numéro. Lu seulement.
// - LKRAM\0000000N et son .crc32 : les valeurs lues au démarrage (« NFI2 », table « NMEM » indexée par le
//   numéro du réglage). Seul endroit écrit ; toutes les copies.
//
// Un réglage n'est reconnu que par son empreinte, et rien n'est écrit si une seule copie ne se vérifie pas
// (somme de contrôle, compléments, taille de la table) : au moindre doute, le jeu garde ses valeurs.
// La copie d'avant toute écriture est faite une fois, dans <upper>\cyberpinball-origine.
//
// Format établi le 12/12/2026 sur Guardians of the Galaxy Pro 1.15.0.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { crc32 } from 'node:zlib';
import { renameWithRetry, writeFileAtomic } from './atomicwrite';
import { copyTree } from './copytree';

/** Réglages reconnus, par leur empreinte dans les définitions du jeu. */
const HASHES = {
  language: '2a3ffd9ebb6961e4e446366efa8d0013586561fb',
  freePlay: '5b499d69c4d81de344430e3223d34748e21ce44a',
  volume: '73fa9f7f0223dfa965f070fa2d0d49ed0efaec62',
  /** Passe à 1 quand la mise en route a été enregistrée (« Save & Exit »). */
  saved: '1c21cea354be304451798d228903107c13a5d69f',
} as const;

export type SpikeSettingName = 'language' | 'freePlay' | 'volume';
export const SPIKE_SETTING_NAMES: readonly SpikeSettingName[] = ['language', 'freePlay', 'volume'];

/** Langues dans l'ordre du réglage Stern (la valeur est le rang). */
export const SPIKE_LANGUAGES = ['en', 'de', 'fr', 'es', 'it'] as const;

export const SPIKE_ORIGINAL_DIR = 'cyberpinball-origine';

export interface SpikeSetting {
  value: number;
  /** Valeur de Stern (d'origine). */
  stern: number;
  min: number;
  max: number;
}

export type SpikeMemory =
  /** Le jeu n'a pas encore créé sa mémoire. */
  | { kind: 'absent' }
  /** Mémoire là, mais pas comprise : rien ne s'écrit. */
  | { kind: 'unknown'; reason: string }
  | {
      kind: 'read';
      /** Dossier du jeu sous data\nv. */
      game: string;
      /** Mise en route déjà enregistrée ; undefined : ce jeu n'a pas ce repère. */
      saved: boolean | undefined;
      settings: Partial<Record<SpikeSettingName, SpikeSetting>>;
    };

interface Definition {
  id: number;
  stern: number;
  min: number;
  max: number;
}

interface Store {
  file: string;
  data: Buffer;
  /** Position de l'élément 0 de la table des valeurs. */
  base: number;
  mtime: number;
}

const complement = (value: number): number => 255 - (((value & 255) + ((value >>> 8) & 255) + ((value >>> 16) & 255) + (value >>> 24)) & 255);

const slots = (dir: string): string[] => {
  try {
    return fs.readdirSync(dir).filter((n) => /^\d{8}$/.test(n)).sort();
  } catch {
    return [];
  }
};

/** Définitions d'un fichier NVM : empreinte → réglage. undefined : format non compris. */
function parseDefinitions(data: Buffer): Map<string, Definition> | undefined {
  if (data.length < 0x88 || data.toString('latin1', 0, 4) !== 'MAP0') return undefined;
  const start = data.readUInt32LE(0x80);
  const end = data.readUInt32LE(0x84);
  if (start < 0x88 || end > data.length || end <= start || (end - start) % 44 > 4) return undefined;
  const out = new Map<string, Definition>();
  for (let p = start; p + 44 <= end; p += 44) {
    const hash = data.toString('hex', p, p + 20);
    out.set(hash, { stern: data.readUInt32LE(p + 20), min: data.readUInt32LE(p + 24), max: data.readUInt32LE(p + 28), id: data.readUInt32LE(p + 32) });
  }
  return out.size ? out : undefined;
}

/** Table des valeurs d'une copie LKRAM de `count` éléments ; undefined : elle ne se vérifie pas. */
function findValues(data: Buffer, count: number): number | undefined {
  if (data.length < 0x40 || data.toString('latin1', 0, 4) !== 'NFI2') return undefined;
  if (crc32(data.subarray(0x40)) >>> 0 !== data.readUInt32LE(0x38)) return undefined;
  const found: number[] = [];
  for (let p = data.indexOf('NMEM'); p >= 0; p = data.indexOf('NMEM', p + 1)) {
    if (p + 20 + count * 8 > data.length || data.readUInt32LE(p + 12) !== 8 || data.readUInt32LE(p + 16) !== count) continue;
    const base = p + 20;
    let valid = true;
    for (let i = 1; i < count && valid; i++) valid = data.readUInt32LE(base + 8 * i + 4) === complement(data.readUInt32LE(base + 8 * i));
    if (valid) found.push(base);
  }
  return found.length === 1 ? found[0] : undefined;
}

const fileCrc = (data: Buffer): Buffer => {
  const out = Buffer.alloc(4);
  out.writeUInt32LE(crc32(data) >>> 0);
  return out;
};

type Loaded = { kind: 'absent' } | { kind: 'unknown'; reason: string } | { kind: 'ok'; game: string; dir: string; definitions: Map<string, Definition>; stores: Store[] };

function load(upper: string): Loaded {
  const nv = path.join(upper, 'data', 'nv');
  let games: string[];
  try {
    games = fs.readdirSync(nv).filter((g) => slots(path.join(nv, g, 'LKRAM')).length);
  } catch {
    return { kind: 'absent' };
  }
  if (!games.length) return { kind: 'absent' };
  if (games.length > 1) return { kind: 'unknown', reason: 'plusieurs jeux dans la même mémoire' }; // i18n-ignore : journal
  const dir = path.join(nv, games[0]!);
  let definitions: Map<string, Definition> | undefined;
  for (const name of slots(path.join(dir, 'NVM'))) {
    definitions = parseDefinitions(fs.readFileSync(path.join(dir, 'NVM', name))); // lecture entière : mémoire d'une machine, taille fixée par la puce émulée
    if (definitions) break;
  }
  if (!definitions) return { kind: 'unknown', reason: 'définitions des réglages non comprises' }; // i18n-ignore : journal
  // La table des valeurs a un élément par réglage, plus l'élément 0.
  const count = definitions.size + 1;
  const stores: Store[] = [];
  for (const name of slots(path.join(dir, 'LKRAM'))) {
    const file = path.join(dir, 'LKRAM', name);
    const data = fs.readFileSync(file); // lecture entière : mémoire d'une machine, taille fixée par la puce émulée
    const base = findValues(data, count);
    let crcOk = false;
    try {
      crcOk = fs.readFileSync(`${file}.crc32`).equals(fileCrc(data)); // lecture entière : quelques octets
    } catch {
      // pas de .crc32 : copie non vérifiable
    }
    if (base === undefined || !crcOk) return { kind: 'unknown', reason: `copie ${name} non vérifiée` }; // i18n-ignore : journal
    stores.push({ file, data, base, mtime: fs.statSync(file).mtimeMs });
  }
  stores.sort((a, b) => b.mtime - a.mtime);
  return { kind: 'ok', game: games[0]!, dir, definitions, stores };
}

const valueAt = (store: Store, id: number): number => store.data.readUInt32LE(store.base + 8 * id);

/** Le réglage d'une empreinte, avec un numéro dans la table. */
function definitionOf(loaded: Extract<Loaded, { kind: 'ok' }>, hash: string): Definition | undefined {
  const d = loaded.definitions.get(hash);
  return d && d.id > 0 && d.id <= loaded.definitions.size && d.min <= d.stern && d.stern <= d.max ? d : undefined;
}

export function readSpikeMemory(upper: string): SpikeMemory {
  const loaded = load(upper);
  if (loaded.kind !== 'ok') return loaded;
  const newest = loaded.stores[0]!;
  const settings: Partial<Record<SpikeSettingName, SpikeSetting>> = {};
  for (const name of SPIKE_SETTING_NAMES) {
    const d = definitionOf(loaded, HASHES[name]);
    if (d) settings[name] = { value: valueAt(newest, d.id), stern: d.stern, min: d.min, max: d.max };
  }
  if (!Object.keys(settings).length) return { kind: 'unknown', reason: 'aucun réglage reconnu' }; // i18n-ignore : journal
  const mark = definitionOf(loaded, HASHES.saved);
  return { kind: 'read', game: loaded.game, saved: mark ? loaded.stores.some((s) => valueAt(s, mark.id) === 1) : undefined, settings };
}

/** La copie d'avant toute écriture de Cyber Pinball, faite une seule fois ; vrai si elle est là. */
export function keepSpikeOriginal(upper: string): boolean {
  const from = path.join(upper, 'data', 'nv');
  const to = path.join(upper, SPIKE_ORIGINAL_DIR);
  if (fs.existsSync(to)) return true;
  if (!fs.existsSync(from)) return false;
  // Copie complète ou rien : un dossier à moitié rempli passerait pour l'original.
  const temp = `${to}.tmp`;
  fs.rmSync(temp, { recursive: true, force: true });
  copyTree(from, temp);
  renameWithRetry(temp, to);
  return true;
}

export type SpikeWrite = { ok: true; changed: SpikeSettingName[] } | { ok: false; reason: string };

/**
 * Pose des réglages reconnus, bornés à ce que le jeu accepte, dans toutes les copies. L'appelant
 * garantit que le jeu ne tourne pas : il réécrirait sa mémoire par-dessus.
 */
export function writeSpikeMemory(upper: string, values: Partial<Record<SpikeSettingName, number>>): SpikeWrite {
  const loaded = load(upper);
  if (loaded.kind !== 'ok') return { ok: false, reason: loaded.kind === 'absent' ? 'mémoire absente' : loaded.reason }; // i18n-ignore : journal
  const changes: { id: number; value: number; name: SpikeSettingName }[] = [];
  for (const name of SPIKE_SETTING_NAMES) {
    const wanted = values[name];
    const d = definitionOf(loaded, HASHES[name]);
    if (wanted === undefined || !d || !Number.isFinite(wanted)) continue;
    const value = Math.min(d.max, Math.max(d.min, Math.round(wanted)));
    if (loaded.stores.some((s) => valueAt(s, d.id) !== value)) changes.push({ id: d.id, value, name });
  }
  if (!changes.length) return { ok: true, changed: [] };
  if (!keepSpikeOriginal(upper)) return { ok: false, reason: 'copie de la mémoire d’origine impossible' }; // i18n-ignore : journal
  for (const store of loaded.stores) {
    const data = Buffer.from(store.data);
    for (const c of changes) {
      data.writeUInt32LE(c.value, store.base + 8 * c.id);
      data.writeUInt32LE(complement(c.value), store.base + 8 * c.id + 4);
    }
    data.writeUInt32LE(crc32(data.subarray(0x40)) >>> 0, 0x38);
    writeFileAtomic(store.file, data);
    writeFileAtomic(`${store.file}.crc32`, fileCrc(data));
  }
  return { ok: true, changed: changes.map((c) => c.name) };
}

/** Rang de la langue de Cyber Pinball dans le réglage Stern ; anglais quand le jeu ne l'a pas. */
export function spikeLanguageValue(language: string, max: number): number {
  const rank = SPIKE_LANGUAGES.indexOf(language.slice(0, 2).toLowerCase() as (typeof SPIKE_LANGUAGES)[number]);
  return rank > 0 && rank <= max ? rank : 0;
}
