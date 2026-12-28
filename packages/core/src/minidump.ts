// Lecture d'un rapport de plantage de Crashpad (minidump, .dmp) : quel processus de Cyber Pinball est
// tombé, sur quel code, dans quel module et à quel décalage. Quinze rapports de joueurs (12/2026) ne
// donnaient que la date du plantage : impossible de les regrouper ni de les rattacher à une cause.
//
// Seules les tables utiles sont lues (en-tête, exception, modules, annotations de Crashpad), par petits
// morceaux : un rapport peut peser des dizaines de mégaoctets. Du module, le nom de fichier seul est rendu,
// jamais son dossier (il peut contenir le nom du profil Windows).

import * as fs from 'node:fs';

export interface CrashDump {
  /** Type du processus tombé, selon Chromium : browser (le principal), gpu-process, renderer, utility… */
  process?: string;
  /** Code de l'exception (0xC0000005…), sur 32 bits non signés. */
  code?: number;
  /** Module en faute (nom de fichier) et décalage dans ce module. */
  module?: string;
  offset?: number;
  /** Version de l'application qui est tombée (pas forcément celle qui lit le rapport). */
  version?: string;
}

const MODULE_LIST = 4;
const EXCEPTION = 6;
const CRASHPAD_INFO = 0x43500001;
const MODULE_SIZE = 108;
/** Garde-fous contre un rapport tronqué ou abîmé. */
const MAX_ITEMS = 4096;
const MAX_TEXT = 4096;

/** Lit un rapport ; undefined s'il n'est pas un minidump lisible. */
export function readCrashDump(file: string): CrashDump | undefined {
  let fd: number | undefined;
  try {
    fd = fs.openSync(file, 'r');
    return parse(fd);
  } catch {
    return undefined;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

function parse(fd: number): CrashDump | undefined {
  const read = (at: number, length: number): Buffer => {
    const buffer = Buffer.alloc(length);
    if (fs.readSync(fd, buffer, 0, length, at) !== length) throw new Error('rapport tronqué'); // i18n-ignore : interne, rattrapée
    return buffer;
  };
  const count = (n: number): number => {
    if (n > MAX_ITEMS) throw new Error('rapport abîmé'); // i18n-ignore : interne, rattrapée
    return n;
  };
  const text = (at: number, encoding: 'utf8' | 'utf16le'): string => {
    const length = read(at, 4).readUInt32LE(0);
    return read(at + 4, Math.min(length, MAX_TEXT)).toString(encoding);
  };

  const header = read(0, 16);
  if (header.toString('latin1', 0, 4) !== 'MDMP') return undefined;
  const streams = new Map<number, number>();
  const total = count(header.readUInt32LE(8));
  const directory = read(header.readUInt32LE(12), total * 12);
  for (let i = 0; i < total; i++) streams.set(directory.readUInt32LE(i * 12), directory.readUInt32LE(i * 12 + 8));

  const dump: CrashDump = {};
  // Chaque table est facultative : une seule illisible ne perd pas les autres.
  const attempt = (step: () => void) => {
    try {
      step();
    } catch {
      // table absente ou abîmée
    }
  };

  attempt(() => {
    const at = streams.get(EXCEPTION);
    if (at === undefined) return;
    const exception = read(at + 8, 24);
    dump.code = exception.readUInt32LE(0);
    const address = exception.readBigUInt64LE(16);
    const modules = streams.get(MODULE_LIST);
    if (modules === undefined) return;
    const n = count(read(modules, 4).readUInt32LE(0));
    const list = read(modules + 4, n * MODULE_SIZE);
    for (let i = 0; i < n; i++) {
      const base = list.readBigUInt64LE(i * MODULE_SIZE);
      const size = BigInt(list.readUInt32LE(i * MODULE_SIZE + 8));
      if (address < base || address >= base + size) continue;
      dump.module = text(list.readUInt32LE(i * MODULE_SIZE + 20), 'utf16le').split(/[\\/]/).pop()!;
      dump.offset = Number(address - base);
      return;
    }
  });

  const info = streams.get(CRASHPAD_INFO);
  if (info === undefined) return dump;
  attempt(() => {
    const at = read(info + 40, 4).readUInt32LE(0);
    if (!at) return;
    const n = count(read(at, 4).readUInt32LE(0));
    const entries = read(at + 4, n * 8);
    for (let i = 0; i < n; i++) if (text(entries.readUInt32LE(i * 8), 'utf8') === '_version') dump.version = text(entries.readUInt32LE(i * 8 + 4), 'utf8');
  });
  attempt(() => {
    const at = read(info + 48, 4).readUInt32LE(0);
    if (!at) return;
    const n = count(read(at, 4).readUInt32LE(0));
    const links = read(at + 4, n * 12);
    for (let i = 0; i < n && !dump.process; i++) {
      const objects = read(links.readUInt32LE(i * 12 + 8) + 20, 4).readUInt32LE(0);
      if (!objects) continue;
      const m = count(read(objects, 4).readUInt32LE(0));
      const annotations = read(objects + 4, m * 12);
      for (let j = 0; j < m; j++) if (text(annotations.readUInt32LE(j * 12), 'utf8') === 'ptype') dump.process = text(annotations.readUInt32LE(j * 12 + 8), 'utf8');
    }
  });
  return dump;
}

/** Ce qui identifie un même plantage d'une borne à l'autre : processus, code, module et décalage. '' : rien de lisible. */
export function crashDumpSignature(dump: CrashDump | undefined): string {
  if (!dump) return '';
  const place = dump.module ? `${dump.module}${dump.offset !== undefined ? `+0x${dump.offset.toString(16)}` : ''}` : undefined;
  return [dump.process, dump.code !== undefined ? `0x${dump.code.toString(16).toUpperCase().padStart(8, '0')}` : undefined, place].filter(Boolean).join(' ');
}
