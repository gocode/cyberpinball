// Scores des parties de Future Pinball (19/12/2026).
//
// Future Pinball n'a pas de tableau de scores : c'est le script de chaque table. Les tables de la famille
// PinEvent V2 / FizX (Masters of the Universe CE, Attack From Mars, Retroflair, Sonic 2 sur la borne d'essai)
// sauvent leur mémoire dans `<jeu>\fpRAM\<nom du .fpt>.fpRAM`, que le jeu écrit à sa fermeture : un fichier
// composé OLE (le « Compound File » de Microsoft) dont le flux `nvRam` est une suite d'enregistrements
// `[u32 longueur][clé de 4 octets complémentés à FF][valeur]`, la valeur étant un entier de 32 bits ou
// `[u32 n][n caractères]`. Clés lues :
//   - KSC1..KSC4 : le score de la DERNIÈRE PARTIE des joueurs 1 à 4 (0 : joueur absent). Ce n'est pas un record :
//     Attack From Mars gardait 142 204 010 avec un tableau d'honneur vide ;
//   - GS1S/GS1N … GSaS/GSaN : le tableau d'honneur (score, initiales), dix places.
//
// Ne se lit qu'après la partie, sur le fichier que FP a écrit en se fermant : rien n'est lisible en direct. Un
// instantané au Start permet de reconnaître une partie neuve (KSC garde la précédente).
//
// Rien ici n'écrit : la fpRAM n'est que lue.

import * as path from 'node:path';
import { newRecords, type HighScore } from './highscores';
import { isScore } from './score';
import { romPlayedScores, type PlayedScore } from './scoreboard';

/** Valeurs du flux nvRam, par clé (« KSC1 », « GS1N »). */
export type FpRamValues = ReadonlyMap<string, number | string>;

const END = 0xfffffffe;
const FREE = 0xffffffff;
const MAGIC = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);

/** Le fichier de la mémoire d'une table : `<dossier du jeu>\fpRAM\<nom du .fpt>.fpRAM`. */
export function fpRamFile(gameDir: string, tableFile: string): string {
  return path.join(gameDir, 'fpRAM', `${path.basename(tableFile).replace(/\.fpt$/i, '')}.fpRAM`);
}

/** Les octets d'un flux d'un fichier composé OLE ; undefined si le fichier n'en est pas un ou si le flux manque. */
export function readOleStream(file: Buffer, name: string): Buffer | undefined {
  if (file.length < 512 || !file.subarray(0, 8).equals(MAGIC)) return undefined;
  const shift = file.readUInt16LE(0x1e);
  const miniShift = file.readUInt16LE(0x20);
  if (shift < 7 || shift > 16 || miniShift < 4 || miniShift > shift) return undefined;
  const size = 1 << shift;
  const miniSize = 1 << miniShift;
  const cutoff = file.readUInt32LE(0x38);
  const sectorAt = (n: number) => {
    const start = (n + 1) * size;
    return start >= 0 && start + size <= file.length ? file.subarray(start, start + size) : undefined;
  };

  // FAT : les secteurs listés dans l'en-tête (109 au plus ; la mémoire d'une table n'en demande qu'un).
  const fatCount = Math.min(file.readUInt32LE(0x2c), 109);
  const fat: number[] = [];
  for (let i = 0; i < fatCount; i++) {
    const s = sectorAt(file.readUInt32LE(0x4c + i * 4));
    if (!s) return undefined;
    for (let o = 0; o < size; o += 4) fat.push(s.readUInt32LE(o));
  }
  const chain = (first: number, table: readonly number[]): number[] | undefined => {
    const out: number[] = [];
    for (let n = first; n !== END; n = table[n] ?? END) {
      if (n === FREE || out.length > table.length || n >= table.length) return undefined;
      out.push(n);
    }
    return out;
  };
  const read = (first: number, length: number): Buffer | undefined => {
    const sectors = chain(first, fat);
    if (!sectors) return undefined;
    const parts: Buffer[] = [];
    for (const n of sectors) {
      const s = sectorAt(n);
      if (!s) return undefined;
      parts.push(s);
    }
    const all = Buffer.concat(parts);
    return all.length >= length ? all.subarray(0, length) : undefined;
  };

  // Répertoire : entrées de 128 octets ; la racine porte le mini-flux.
  const dirSectors = chain(file.readUInt32LE(0x30), fat);
  if (!dirSectors) return undefined;
  const dir = Buffer.concat(dirSectors.map((n) => sectorAt(n) ?? Buffer.alloc(0)));
  let root: { start: number; length: number } | undefined;
  let found: { start: number; length: number } | undefined;
  for (let o = 0; o + 128 <= dir.length; o += 128) {
    const type = dir[o + 0x42]!;
    const nameLength = dir.readUInt16LE(o + 0x40);
    if (!type || nameLength < 2 || nameLength > 64) continue;
    const entryName = dir.toString('utf16le', o, o + nameLength - 2);
    const entry = { start: dir.readUInt32LE(o + 0x74), length: dir.readUInt32LE(o + 0x78) };
    if (type === 5) root = entry;
    else if (type === 2 && entryName.toLowerCase() === name.toLowerCase()) found = entry;
  }
  if (!found || found.length > 1 << 24) return undefined;
  if (found.length >= cutoff) return read(found.start, found.length);

  // Petit flux : dans le mini-flux de la racine, par secteurs de 64 octets (miniFAT).
  if (!root) return undefined;
  const miniStream = read(root.start, root.length);
  const miniFatSectors = chain(file.readUInt32LE(0x3c), fat);
  if (!miniStream || !miniFatSectors) return undefined;
  const miniFat: number[] = [];
  for (const n of miniFatSectors) {
    const s = sectorAt(n);
    if (!s) return undefined;
    for (let o = 0; o < size; o += 4) miniFat.push(s.readUInt32LE(o));
  }
  const miniSectors = chain(found.start, miniFat);
  if (!miniSectors) return undefined;
  const parts: Buffer[] = [];
  for (const n of miniSectors) {
    const part = miniStream.subarray(n * miniSize, (n + 1) * miniSize);
    if (part.length < miniSize) return undefined;
    parts.push(part);
  }
  const all = Buffer.concat(parts);
  return all.length >= found.length ? all.subarray(0, found.length) : undefined;
}

/** Les enregistrements du flux nvRam ; ce qui suit un enregistrement tronqué est laissé. */
export function parseNvRam(stream: Buffer): Map<string, number | string> {
  const values = new Map<string, number | string>();
  let pos = 0;
  while (pos + 8 <= stream.length) {
    const length = stream.readUInt32LE(pos);
    pos += 4;
    if (length < 4 || pos + length > stream.length) break;
    const key = [...stream.subarray(pos, pos + 4)].map((b) => String.fromCharCode(0xff - b)).join('');
    const rest = stream.subarray(pos + 4, pos + length);
    pos += length;
    if (rest.length === 4) values.set(key, rest.readUInt32LE(0));
    else if (rest.length > 4) {
      const n = rest.readUInt32LE(0);
      if (n <= rest.length - 4) values.set(key, rest.toString('latin1', 4, 4 + n));
    }
  }
  return values;
}

/** Les valeurs d'une fpRAM ; undefined : pas un fichier de mémoire de Future Pinball. */
export function readFpRam(bytes: Buffer): FpRamValues | undefined {
  const stream = readOleStream(bytes, 'nvRam');
  return stream ? parseNvRam(stream) : undefined;
}

const LAST_GAME_KEYS = ['KSC1', 'KSC2', 'KSC3', 'KSC4'] as const;
const HONOUR_SLOTS = '123456789a';

/** Score de la dernière partie de chacun des quatre joueurs (0 : absent) ; undefined : la table n'écrit pas ce schéma. */
export function fpRamLastGame(values: FpRamValues): number[] | undefined {
  if (!LAST_GAME_KEYS.some((k) => typeof values.get(k) === 'number')) return undefined;
  return LAST_GAME_KEYS.map((k) => {
    const v = values.get(k);
    return typeof v === 'number' ? v : 0;
  });
}

/** Tableau d'honneur de la table (GSnS / GSnN), places vides ou sans score écartées. */
export function fpRamRecords(values: FpRamValues): HighScore[] {
  const out: HighScore[] = [];
  [...HONOUR_SLOTS].forEach((slot, i) => {
    const score = values.get(`GS${slot}S`);
    if (typeof score !== 'number' || !isScore(score)) return;
    const name = values.get(`GS${slot}N`);
    const initials = typeof name === 'string' ? name.replace(/[^A-Za-z0-9]/g, '').toUpperCase() : '';
    out.push({ rank: i + 1, score, ...(initials ? { initials } : {}) });
  });
  return out;
}

/** Pourquoi une partie n'a pas donné de score : le journal le dit, la fiche aussi. */
export type FpScoreGap =
  /** Pas de fichier de mémoire après la partie : la table ne sauve rien, ou FP n'a pas pu l'écrire (tué avant). */
  | 'no-file'
  /** Un fichier qui n'est pas une mémoire de FP. */
  | 'unreadable'
  /** La table sauve sa mémoire, sans les clés de score connues (KSC1..4). */
  | 'unknown-schema'
  /** Mémoire sans score de partie (tous à zéro). */
  | 'no-score'
  /** Mémoire identique à celle d'avant la partie : aucune partie menée à terme (ou le même score à l'unité). */
  | 'unchanged';

export interface FpPlayed {
  scores: PlayedScore[];
  gap?: FpScoreGap;
}

/**
 * Les scores de la partie qui vient de finir : la dernière partie de la mémoire d'après si elle a changé depuis
 * l'instantané d'avant (`before` : octets de la fpRAM au Start, absents si elle n'existait pas). Les initiales
 * viennent du tableau d'honneur quand le score y est entré.
 */
export function fpRamPlayed(before: Buffer | undefined, after: Buffer | undefined, at: string): FpPlayed {
  if (!after) return { scores: [], gap: 'no-file' };
  const now = readFpRam(after);
  if (!now) return { scores: [], gap: 'unreadable' };
  const last = fpRamLastGame(now);
  if (!last) return { scores: [], gap: 'unknown-schema' };
  if (!last.some(isScore)) return { scores: [], gap: 'no-score' };
  const was = before ? readFpRam(before) : undefined;
  const wasLast = was ? fpRamLastGame(was) : undefined;
  const entered = newRecords(was ? { file: '', storage: 'fpram', scores: fpRamRecords(was) } : undefined, { file: '', storage: 'fpram', scores: fpRamRecords(now) });
  const scores = romPlayedScores(wasLast, last, entered, at);
  return scores.length ? { scores } : { scores: [], gap: 'unchanged' };
}

/** La phrase du journal pour une table qui ne donne pas de score. */
export function fpScoreGapText(gap: FpScoreGap, file: string): string {
  switch (gap) {
    case 'no-file':
      return `aucune mémoire (${file}) après la partie : la table ne sauve rien, ou le jeu a été arrêté avant de l'écrire`; // i18n-ignore : journal
    case 'unreadable':
      return `${file} n'est pas une mémoire de Future Pinball lisible`; // i18n-ignore : journal
    case 'unknown-schema':
      return `la mémoire de la table (${file}) n'a pas les clés de score connues (KSC1 à KSC4) : score pas lisible pour cette table`; // i18n-ignore : journal
    case 'no-score':
      return 'la mémoire de la table ne donne aucun score de partie'; // i18n-ignore : journal
    case 'unchanged':
      return 'mémoire inchangée depuis le lancement : aucune partie menée à terme'; // i18n-ignore : journal
  }
}
