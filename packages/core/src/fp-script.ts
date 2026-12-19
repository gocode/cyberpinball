import * as fs from 'node:fs';
import { lzo1xDecompress } from './lzo1x';
import { CompoundFile } from './vpxinfo';

/**
 * What the script of a Future Pinball table says about its PuP-Pack. A .fpt is an OLE compound file: its
 * "Future Pinball" storage holds a "Table Data" stream, a series of records [length][payload]; the script
 * is the one whose payload starts with "zLZO" (size of the script, then LZO1X data). Everything is read
 * with bounds (a table is up to a few GB, its "Table Data" a few hundred KB).
 */

/** Largest "Table Data" and script read (the real ones: 0.1 and 1.5 MB). */
const MAX_TABLE_DATA = 64 * 1024 * 1024;
const MAX_SCRIPT = 64 * 1024 * 1024;

/** Script of a .fpt, or undefined when the file is not a readable table (or has no compressed script). */
export function readFpScript(file: string): string | undefined {
  let fd: number | undefined;
  try {
    fd = fs.openSync(file, 'r');
    const cfb = new CompoundFile(fd);
    const storage = cfb.children(cfb.entries[0]!).find((e) => e.type === 1 && e.name === 'Future Pinball');
    const entry = storage && cfb.children(storage).find((e) => e.type === 2 && e.name === 'Table Data');
    if (!entry) return undefined;
    return scriptOfTableData(cfb.stream(entry, MAX_TABLE_DATA));
  } catch {
    return undefined;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

/** Script in the records of a "Table Data" stream. */
export function scriptOfTableData(data: Buffer): string | undefined {
  for (let p = 0; p + 8 <= data.length; ) {
    const length = data.readUInt32LE(p);
    const end = p + 4 + length;
    if (end > data.length) return undefined;
    // The tag of a record is XORed with 0xFF; the script is the one record whose block is not.
    if (length >= 8 && data.toString('latin1', p + 4, p + 8) === 'zLZO') {
      const size = data.readUInt32LE(p + 8);
      if (size > MAX_SCRIPT) return undefined;
      try {
        return lzo1xDecompress(data.subarray(p + 12, end), size).toString('latin1');
      } catch {
        return undefined;
      }
    }
    p = end;
  }
  return undefined;
}

/** The PuP-Pack a table asks for. */
export interface FpPackFacts {
  /** The script drives a PuP-Pack through PinUP Player's COM object. */
  usesPup: boolean;
  /** Folder of the pack the script loads, in PinUP Player's PUPVideos ("FP_PE_MOTU_CE"). */
  folder?: string;
  /** Version the script requires (content of the pack's version.txt: "FP_PE_MOTU_CE - v1.4"). */
  required?: string;
}

/** Names the PinEvent V2 scripts give to the pack, then the plain form (B2SInit "", "<folder>"). */
export function fpPackFacts(script: string): FpPackFacts {
  const quoted = (name: string): string | undefined => new RegExp(`^[ \\t]*${name}[ \\t]*=[ \\t]*"([^"\\r\\n]*)"`, 'im').exec(script)?.[1]?.trim() || undefined;
  const usesPup = /PinUpPlayer\.PinDisplay/i.test(script);
  const folder = quoted('PuPPack_folder') ?? quoted('cPuPPack') ?? /B2SInit[ \t]+"[^"\r\n]*"[ \t]*,[ \t]*"([^"\r\n]+)"/i.exec(script)?.[1]?.trim();
  const required = quoted('PupPack_required');
  return { usesPup, ...(folder ? { folder } : {}), ...(required ? { required } : {}) };
}

const known = new Map<string, { stamp: string; facts: FpPackFacts | undefined }>();

/** Pack facts of a .fpt, read once per version of the file (size and date). undefined: script unreadable. */
export function readFpPackFacts(file: string): FpPackFacts | undefined {
  let stamp: string;
  try {
    const st = fs.statSync(file);
    stamp = `${st.size}:${Math.floor(st.mtimeMs)}`;
  } catch {
    return undefined;
  }
  const seen = known.get(file);
  if (seen?.stamp === stamp) return seen.facts;
  const script = readFpScript(file);
  const facts = script === undefined ? undefined : fpPackFacts(script);
  known.set(file, { stamp, facts });
  return facts;
}
