// Numéros des contacts d'une table VPMU. vpmu-patcher (stenou) écrit d'abord chaque contact de sa carte
// (`*.shadow.json`) sous la forme 1000 + id, l'id étant une ligne de la table des contacts du programme du jeu, puis
// remplace ces numéros par ceux de la machine (convert.py, renumber), que VPMU attend. Son motif d'InitSw ne
// connaît pas les espaces : `PadGrootStack.InitSw 0, 1071, 1072, 1073, 1074` (bout de VBS de la carte de Guardians)
// restait tel quel, VPMU ignore sans rien dire un numéro qu'il ne connaît pas, le jeu ne voyait jamais la bille
// dans GROOT TROUGH et ne l'éjectait jamais (borne, 21/12/2026 ; 42-45 posés à la main : bille rendue, bobine 20
// pulsée). La règle n'est pas arithmétique (lignes 63-69 → 15-21, 70-71 → 41-42, 79-80 → 39-40) : elle se lit dans
// le programme du jeu, comme le fait le patcheur (rom.py) et VPMU (spike2_devices.cpp).
//
// Ici : la table des contacts lue dans la ROM (lecture seule, le programme n'est jamais lancé), les « 1000 + id »
// oubliés dans le script remplacés par le numéro de la machine, et ce qui reste au-dessus de 1000 sans être un
// numéro de la machine signalé.

import { readZipEntries } from './romzip';
import { readZipEntryData } from './pinballfx-media-pack';

/** Un contact de la machine : son numéro (celui que VPMU attend du script) et son nom dans le jeu. */
export interface SpikeSwitch {
  number: number;
  name: string;
}

/** Ligne de la table des contacts du jeu (l'id des cartes du patcheur) → contact. */
export type SpikeSwitches = Map<number, SpikeSwitch>;

/** Plus gros programme de jeu lu (Guardians 1.15 : 6 Mo). */
const GAME_PROGRAM_MAX = 64 * 1024 * 1024;

interface Segment {
  va: number;
  data: Buffer;
  writable: boolean;
}

interface Table {
  pointer: number;
  count: number;
  size: number;
}

/**
 * La table des contacts du programme `game` d'une ROM SPIKE 2 (ELF 32 bits) ; undefined : programme illisible ou
 * agencement inconnu. Même lecture que vpmu-patcher (rom.py), elle-même calquée sur VPMU : la table des appareils
 * (48 octets par ligne : nom, carte et position, type 1 pour un contact), puis la table des contacts, celle dont les
 * lignes désignent le plus d'appareils de type contact (numéro dans le mot bas, appareil dans le mot haut).
 */
export function parseSpikeSwitches(program: Buffer): SpikeSwitches | undefined {
  if (program.length < 52 || program.readUInt32BE(0) !== 0x7f454c46 || program[4] !== 1) return undefined;
  const phoff = program.readUInt32LE(28);
  const phsize = program.readUInt16LE(42);
  const phcount = program.readUInt16LE(44);
  const segments: Segment[] = [];
  for (let i = 0; i < phcount; i++) {
    const at = phoff + i * phsize;
    if (at + 28 > program.length) return undefined;
    if (program.readUInt32LE(at) !== 1) continue;
    const offset = program.readUInt32LE(at + 4);
    const va = program.readUInt32LE(at + 8);
    const filesz = program.readUInt32LE(at + 16);
    const flags = program.readUInt32LE(at + 24);
    segments.push({ va, data: program.subarray(offset, offset + filesz), writable: (flags & 2) !== 0 });
  }
  const u32 = (address: number): number | undefined => {
    for (const s of segments) if (s.va <= address && address - s.va + 4 <= s.data.length) return s.data.readUInt32LE(address - s.va);
    return undefined;
  };
  const name = (pointerList: number): string => {
    const pointer = pointerList ? u32(pointerList) : undefined;
    if (pointer === undefined) return '';
    for (const s of segments) {
      if (s.va <= pointer && pointer < s.va + s.data.length) {
        const raw = s.data.subarray(pointer - s.va, pointer - s.va + 64);
        const end = raw.indexOf(0);
        const text = end < 0 ? raw : raw.subarray(0, end);
        for (const c of text) if (c < 0x20 || c > 0x7e) return '';
        return text.toString('latin1').trimEnd();
      }
    }
    return '';
  };

  // Chaque triplet (pointeur, nombre, taille d'une ligne) qui pourrait décrire une table.
  const tables: Table[] = [];
  for (const s of segments) {
    if (!s.writable) continue;
    const end = s.va + s.data.length;
    const words = Math.floor(s.data.length / 4);
    for (let i = 0; i + 2 < words; i++) {
      const pointer = s.data.readUInt32LE(i * 4);
      const count = s.data.readUInt32LE(i * 4 + 4);
      const size = s.data.readUInt32LE(i * 4 + 8);
      if (s.va <= pointer && pointer < end && count >= 1 && count <= 4096 && size >= 8 && size <= 256 && size % 4 === 0 && pointer + count * size <= end) tables.push({ pointer, count, size });
    }
  }
  const at = (table: Table, row: number, offset: number): number => u32(table.pointer + row * table.size + offset) ?? 0;

  let deviceTable: Table | undefined;
  for (const table of tables) {
    if (table.size !== 48 || table.count < 16 || (deviceTable && table.count <= deviceTable.count)) continue;
    let fit = 0;
    for (let i = 1; i < table.count; i++) {
      const kind = at(table, i, 32) & 0xffff;
      if (kind >= 1 && kind < 16 && (at(table, i, 28) & 0xffff) < 64 && name(at(table, i, 16))) fit++;
    }
    if (fit * 10 >= (table.count - 1) * 9) deviceTable = table;
  }
  if (!deviceTable) return undefined;
  const devices = Array.from({ length: deviceTable.count }, (_, i) => ({ name: name(at(deviceTable!, i, 16)), kind: at(deviceTable!, i, 32) & 0xffff }));

  const deviceOf = (table: Table, row: number): number => at(table, row, table.size - 20) >>> 16;
  let switchTable: Table | undefined;
  let named = 0;
  for (const table of tables) {
    if (table.size < 36 || table.size > 256 || table.count < 2 || table.pointer === deviceTable.pointer) continue;
    const seen = new Set<number>();
    let fit = 0;
    for (let i = 1; i < table.count; i++) {
      const x = deviceOf(table, i);
      if (x < devices.length && devices[x]!.kind === 1) {
        fit++;
        seen.add(x);
      }
    }
    if (seen.size > named && fit * 10 >= (table.count - 1) * 8) {
      switchTable = table;
      named = seen.size;
    }
  }
  if (!switchTable) return undefined;
  const switches: SpikeSwitches = new Map();
  for (let i = 1; i < switchTable.count; i++) {
    const x = deviceOf(switchTable, i);
    if (x < devices.length && devices[x]!.kind === 1) switches.set(i, { number: at(switchTable, i, switchTable.size - 20) & 0xffff, name: devices[x]!.name });
  }
  return switches.size ? switches : undefined;
}

/** La table des contacts d'un jeu de ROM VPMU (`<rom>.zip`, son programme `game`) ; undefined : illisible. */
export function readSpikeSwitches(romZip: string): SpikeSwitches | undefined {
  const entries = readZipEntries(romZip);
  const game = entries?.filter((e) => e.name.split('/').pop() === 'game').sort((a, b) => a.name.length - b.name.length)[0];
  if (!game) return undefined;
  try {
    return parseSpikeSwitches(readZipEntryData(romZip, game, GAME_PROGRAM_MAX));
  } catch {
    return undefined;
  }
}

// Là où le script d'une table VPMU donne un numéro de contact (les formes que le patcheur renumérote, espaces admis).
const SINGLE = /(\b(?:PulseSw|PulseSwitch|PadPassSw)\s+|\bController\.Switch\s*\(\s*|\bInitSaucer\s+\w+\s*,\s*)(\d+)\b/gi;
const LIST = /(\.InitSw8?\s+0\s*,)((?:\s*\d+\s*,)*\s*\d+)/gi;
/** Les « 1000 + id » du patcheur ; 9008-9011, ses touches de service, sont traduites à part par lui. */
const MAP_SWITCH = (n: number) => n > 1000 && n < 2000;

export interface VpmuSwitchRepair {
  /** Le script corrigé (identique s'il n'y avait rien à corriger). */
  text: string;
  /** Les numéros remplacés, chacun une fois, avec le nom du contact dans le jeu. */
  changed: { from: number; to: number; name: string }[];
  /** Les numéros au-dessus de 1000 que la machine n'a pas et qu'aucune ligne du jeu n'explique : à signaler. */
  unknown: number[];
}

/**
 * Remplace dans le script d'une table VPMU chaque « 1000 + id » que le patcheur a laissé par le numéro du contact de la
 * machine. Un numéro est laissé tel quel quand la machine l'a déjà (les contacts de la carte CPU d'un jeu qui dépasse
 * 100 partent de 1001), ou quand aucune ligne ne lui correspond (alors signalé).
 */
export function vpmuSwitchRepair(script: string, switches: SpikeSwitches): VpmuSwitchRepair {
  const numbers = new Set([...switches.values()].map((s) => s.number));
  const changed = new Map<number, { from: number; to: number; name: string }>();
  const unknown = new Set<number>();
  const one = (digits: string): string => {
    const n = Number(digits);
    if (!MAP_SWITCH(n) || numbers.has(n)) return digits;
    const s = switches.get(n - 1000);
    if (!s) {
      unknown.add(n);
      return digits;
    }
    changed.set(n, { from: n, to: s.number, name: s.name });
    return String(s.number);
  };
  const text = script
    .replace(SINGLE, (_, head: string, digits: string) => head + one(digits))
    .replace(LIST, (_, head: string, list: string) => head + list.replace(/\d+/g, one));
  return { text, changed: [...changed.values()].sort((a, b) => a.from - b.from), unknown: [...unknown].sort((a, b) => a - b) };
}

/**
 * Les numéros de contact au-dessus de 1000 du script d'une table VPMU (hors touches de service) : sans la ROM, ce qu'il
 * faut vérifier ; c'est aussi le test rapide qui évite de lire la ROM quand le script n'en a aucun.
 */
export function vpmuHighSwitches(script: string): number[] {
  const found = new Set<number>();
  const note = (digits: string) => {
    const n = Number(digits);
    if (MAP_SWITCH(n)) found.add(n);
  };
  for (const m of script.matchAll(SINGLE)) note(m[2]!);
  for (const m of script.matchAll(LIST)) for (const d of m[2]!.match(/\d+/g) ?? []) note(d);
  return [...found].sort((a, b) => a - b);
}
