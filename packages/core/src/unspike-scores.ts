// Records d'une machine Stern SPIKE 2 jouée avec UnSpike : le script de la table d'origine ne joue plus
// sur la copie « (UnSpike) », son VPReg.stg non plus ; les records sont dans la mémoire de la machine
// (voir unspike-memory.ts), sous <upper>\data\nv\<jeu>\LKRAM\0000000N et son .crc32. Lu seulement.
//
// Le tableau des records est la table « NMEM » à éléments de 0x60 octets : l'élément 0 est inutilisé,
// chaque élément suivant porte les initiales à 0x20, le score (entier 64 bits petit-boutiste) à 0x48 et
// à 0x58 son contrôle, 0xFFFF moins la somme des octets qui précèdent. Elle est reconnue à cette
// structure, jamais à sa place dans le fichier. Seuls ses 5 premiers éléments sont des scores de partie
// (Grand Champion puis les 4 meilleurs) ; les champions de mode qui suivent comptent des points d'un
// mode, ou des combos, et ne sont pas lus. Au moindre doute, aucun score.
//
// Format établi le 13/12/2026 sur Guardians of the Galaxy Pro 1.15.0.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { crc32 } from 'node:zlib';
import { newRecords, type HighScore, type TableRecords } from './highscores';

/** « Stockage » des records lus dans la mémoire Stern (TableRecords.storage). */
export const SPIKE_RECORDS_STORAGE = 'stern-spike2';

/** Grand Champion et les 4 meilleurs scores. */
const RANKS = 5;
const ELEMENT = 0x60;
const INITIALS_AT = 0x20;
const SCORE_AT = 0x48;
const CHECK_AT = 0x58;
/** En dessous, une valeur n'est pas un score de partie (un compte de combos, par exemple). */
const MIN_SCORE = 100_000n;

export type SpikeRecordsRead =
  /** La machine n'a pas encore écrit sa mémoire. */
  | { kind: 'absent' }
  /** Mémoire là, mais tableau pas compris : aucun score. */
  | { kind: 'unknown'; reason: string }
  | { kind: 'read'; file: string; records: HighScore[] };

/** Les octets d'un élément concordent avec son contrôle. */
function checked(element: Buffer): boolean {
  let sum = 0;
  for (let i = 0; i < CHECK_AT; i++) sum += element[i]!;
  return element.readUInt16LE(CHECK_AT) === ((0xffff - sum) & 0xffff) && element.readUInt16LE(CHECK_AT + 2) === 0;
}

/** Les records d'un bloc NMEM à partir de sa position ; undefined : ce n'est pas le tableau des records. */
function recordsAt(data: Buffer, block: number): HighScore[] | undefined {
  const count = data.readUInt32LE(block + 16);
  const base = block + 20;
  if (data.readUInt32LE(block + 12) !== ELEMENT || count <= RANKS || base + count * ELEMENT > data.length) return undefined;
  const out: HighScore[] = [];
  let previous: bigint | undefined;
  for (let rank = 1; rank <= RANKS; rank++) {
    const element = data.subarray(base + rank * ELEMENT, base + (rank + 1) * ELEMENT);
    const name = /^([A-Z0-9 .!?&'-]{1,12})\0/.exec(element.toString('latin1', INITIALS_AT, SCORE_AT))?.[1];
    const score = element.readBigUInt64LE(SCORE_AT);
    if (!checked(element) || !name || score < MIN_SCORE || score > BigInt(Number.MAX_SAFE_INTEGER) || (previous !== undefined && score > previous)) return undefined;
    previous = score;
    const initials = name.trim();
    out.push({ rank, score: Number(score), ...(initials ? { initials } : {}) });
  }
  return out;
}

/** Les records d'une copie de la mémoire ; undefined : copie abîmée, ou tableau absent ou pas compris. */
export function parseSpikeRecords(data: Buffer): HighScore[] | undefined {
  if (data.length < 0x40 || data.toString('latin1', 0, 4) !== 'NFI2') return undefined;
  if (crc32(data.subarray(0x40)) >>> 0 !== data.readUInt32LE(0x38)) return undefined;
  const found: HighScore[][] = [];
  for (let p = data.indexOf('NMEM'); p >= 0; p = data.indexOf('NMEM', p + 1)) {
    if (p + 20 > data.length) break;
    const records = recordsAt(data, p);
    if (records) found.push(records);
  }
  return found.length === 1 ? found[0] : undefined;
}

/** Tableau des records encore vierge (tous ses éléments à zéro) : cette copie ne dit rien. */
function blankRecords(data: Buffer): boolean {
  for (let p = data.indexOf('NMEM'); p >= 0 && p + 20 <= data.length; p = data.indexOf('NMEM', p + 1)) {
    const count = data.readUInt32LE(p + 16);
    if (data.readUInt32LE(p + 12) !== ELEMENT || count <= RANKS || p + 20 + count * ELEMENT > data.length) continue;
    if (data.subarray(p + 20, p + 20 + count * ELEMENT).every((byte) => byte === 0)) return true;
  }
  return false;
}

/** Les copies LKRAM de la machine, la plus récente d'abord ; [] : pas encore de mémoire. */
function copies(upper: string): { file: string; game: string; mtime: number; size: number }[] {
  const nv = path.join(upper, 'data', 'nv');
  const list = (dir: string): string[] => {
    try {
      return fs.readdirSync(dir);
    } catch {
      return [];
    }
  };
  const out: { file: string; game: string; mtime: number; size: number }[] = [];
  for (const game of list(nv)) {
    for (const name of list(path.join(nv, game, 'LKRAM'))) {
      if (!/^\d{8}$/.test(name)) continue;
      const file = path.join(nv, game, 'LKRAM', name);
      try {
        const stat = fs.statSync(file);
        out.push({ file, game, mtime: stat.mtimeMs, size: stat.size });
      } catch {
        // partie entre la liste et la lecture
      }
    }
  }
  return out.sort((a, b) => b.mtime - a.mtime || b.file.localeCompare(a.file));
}

/** Change quand la mémoire change. */
export const spikeRecordsStamp = (upper: string): string => copies(upper).map((c) => `${c.file}:${c.size}:${c.mtime}`).join('|');

/** Les records de la copie valide la plus récente dont le tableau est écrit. */
export function readSpikeRecords(upper: string): SpikeRecordsRead {
  return readSpikeCopies(copies(upper), (file) => fs.readFileSync(file)); // lecture entière : taille fixée par la puce émulée
}

/** Même contrôle pour les fichiers UnSpike et les blocs en mémoire de VPMU. La première copie valide fait foi. */
export function readSpikeCopies(all: readonly { game: string; file: string }[], load: (file: string) => Buffer | undefined): SpikeRecordsRead {
  if (!all.length) return { kind: 'absent' };
  if (new Set(all.map((c) => c.game)).size > 1) return { kind: 'unknown', reason: 'plusieurs jeux dans la même mémoire' }; // i18n-ignore : journal
  for (const { file } of all) {
    let data: Buffer;
    try {
      const copy = load(file);
      if (!copy) continue;
      data = copy;
      const sum = load(`${file}.crc32`);
      if (sum?.length !== 4 || sum.readUInt32LE(0) !== crc32(data) >>> 0) continue;
    } catch {
      continue;
    }
    if (data.length < 0x40 || crc32(data.subarray(0x40)) >>> 0 !== data.readUInt32LE(0x38)) continue;
    // La machine tient plusieurs copies, écrites à quelques millisecondes : l'une peut garder un tableau
    // vierge alors qu'elle est la dernière écrite. Elle est passée ; hors ce cas, la plus récente fait foi.
    if (blankRecords(data)) continue;
    const records = parseSpikeRecords(data);
    return records ? { kind: 'read', file, records } : { kind: 'unknown', reason: 'tableau des records pas encore écrit ou pas compris' }; // i18n-ignore : journal
  }
  return { kind: 'unknown', reason: 'aucune copie de la mémoire ne se vérifie, ou leur tableau des records est vierge' }; // i18n-ignore : journal
}

/**
 * Les records entrés au tableau entre deux lectures (highscores.ts, newRecords). Dans la mémoire Stern, une
 * entrée n'est celle d'un joueur que si elle a battu le dernier rang d'avant et a poussé les autres vers le
 * bas : une remise à zéro des records remet des scores d'usine, qui ne comptent pas.
 */
export function newGameRecords(before: TableRecords | undefined, after: TableRecords | undefined, log?: (line: string) => void): HighScore[] {
  const entered = newRecords(before, after);
  if (!entered.length || after!.storage !== SPIKE_RECORDS_STORAGE) return entered;
  const old = before!.scores;
  const fresh = new Set(entered);
  const kept = after!.scores.filter((s) => !fresh.has(s));
  const pushed =
    old.length === RANKS &&
    entered.length < RANKS &&
    entered.every((s) => s.score >= old[RANKS - 1]!.score) &&
    kept.every((s, i) => s.score === old[i]!.score && s.initials === old[i]!.initials);
  if (!pushed) log?.('Records Stern : tableau remis à zéro ou changé autrement que par une partie, aucun score relevé.'); // i18n-ignore : journal
  return pushed ? entered : [];
}
