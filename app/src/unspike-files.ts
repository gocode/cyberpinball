// Ce que les trois étapes d'UnSpike (installer, ranger la carte, préparer) ont en commun : sortir une
// entrée d'un zip de plusieurs Go (avancement, empreinte, annulation) et vérifier la place avant.

import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Transform, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import * as zlib from 'node:zlib';

import { formatSize, freeBytesAt, renameWithRetry, t, type ZipEntry } from '@cyberpinball/core';

export type SpikeFailure = 'annule' | 'disque' | 'empreinte' | 'reseau' | 'archive' | 'carte' | 'outil' | 'accord' | 'table';

export class SpikeError extends Error {
  constructor(
    message: string,
    readonly reason: SpikeFailure,
  ) {
    super(message);
    this.name = 'SpikeError';
  }
}

export const cancelledError = () => new SpikeError(t('Annulé.'), 'annule');

/** Refuse avant d'écrire ; un disque que Windows ne sait pas mesurer ne bloque pas. */
export function requireSpace(dir: string, bytes: number, free: (dir: string) => number | undefined = freeBytesAt): void {
  const available = free(dir);
  if (available !== undefined && available < bytes) {
    throw new SpikeError(t('Il faut {needed} libres sur le disque {disk}, il en reste {free}.', { needed: formatSize(bytes), disk: path.parse(path.resolve(dir)).root, free: formatSize(available) }), 'disque');
  }
}

export interface CopyOptions {
  signal?: AbortSignal;
  onBytes?(received: number): void;
}

async function writeThrough(sources: [Readable, ...Transform[]], target: string, opts: CopyOptions): Promise<{ md5: string; bytes: number }> {
  const part = `${target}.part`;
  const hash = createHash('md5');
  let bytes = 0;
  const meter = new Transform({
    transform(chunk: Buffer, _enc, done) {
      bytes += chunk.length;
      hash.update(chunk);
      opts.onBytes?.(bytes);
      done(null, chunk);
    },
  });
  fs.mkdirSync(path.dirname(target), { recursive: true });
  try {
    await pipeline([...sources, meter, fs.createWriteStream(part)], opts.signal ? { signal: opts.signal } : {});
    return { md5: hash.digest('hex'), bytes };
  } catch (error) {
    fs.rmSync(part, { force: true });
    if (opts.signal?.aborted) throw cancelledError();
    if ((error as NodeJS.ErrnoException).code === 'ENOSPC') throw new SpikeError(t('Le disque est plein.'), 'disque');
    throw new SpikeError(t('Fichier illisible ou abîmé : {message}', { message: (error as Error).message }), 'archive');
  }
}

/** Écrit dans `target`.part ; `keep` juge ce qui est arrivé avant de le mettre à sa place. */
async function landed(got: { md5: string; bytes: number }, target: string, keep: (md5: string, bytes: number) => Error | undefined): Promise<void> {
  const refused = keep(got.md5, got.bytes);
  if (refused) {
    fs.rmSync(`${target}.part`, { force: true });
    throw refused;
  }
  renameWithRetry(`${target}.part`, target);
}

/** Copie d'un fichier du joueur (qui n'est ni déplacé ni effacé). */
export async function copyHashed(from: string, target: string, keep: (md5: string, bytes: number) => Error | undefined, opts: CopyOptions = {}): Promise<void> {
  await landed(await writeThrough([fs.createReadStream(from, { highWaterMark: 1 << 20 })], target, opts), target, keep);
}

/** Contrôle d'un fichier déjà à sa place : lu en entier, ni copié ni effacé, même refusé. */
export async function checkInPlace(file: string, keep: (md5: string, bytes: number) => Error | undefined, opts: CopyOptions = {}): Promise<void> {
  const hash = createHash('md5');
  let bytes = 0;
  try {
    for await (const chunk of fs.createReadStream(file, { highWaterMark: 1 << 20, ...(opts.signal ? { signal: opts.signal } : {}) })) {
      hash.update(chunk as Buffer);
      bytes += (chunk as Buffer).length;
      opts.onBytes?.(bytes);
    }
  } catch (error) {
    if (opts.signal?.aborted) throw cancelledError();
    throw new SpikeError(t('Fichier illisible ou abîmé : {message}', { message: (error as Error).message }), 'archive');
  }
  const refused = keep(hash.digest('hex'), bytes);
  if (refused) throw refused;
}

/** Entrée d'un zip (Zip64 compris) écrite au fil de la lecture. */
export async function unzipHashed(zip: string, entry: ZipEntry, target: string, keep: (md5: string, bytes: number) => Error | undefined, opts: CopyOptions = {}): Promise<void> {
  const header = Buffer.alloc(30);
  const fd = fs.openSync(zip, 'r');
  try {
    fs.readSync(fd, header, 0, 30, entry.offset);
  } finally {
    fs.closeSync(fd);
  }
  if (header.readUInt32LE(0) !== 0x04034b50 || (entry.method !== 0 && entry.method !== 8) || entry.flags & 1) throw new SpikeError(t('Ce zip ne peut pas être ouvert.'), 'archive');
  const start = entry.offset + 30 + header.readUInt16LE(26) + header.readUInt16LE(28);
  const source = entry.compressedSize ? fs.createReadStream(zip, { start, end: start + entry.compressedSize - 1, highWaterMark: 1 << 20 }) : fs.createReadStream(zip, { start: 0, end: 0 });
  const sources: [Readable, ...Transform[]] = entry.method === 8 ? [source, zlib.createInflateRaw() as unknown as Transform] : [source];
  await landed(await writeThrough(sources, target, opts), target, (md5, bytes) => (bytes !== entry.size ? new SpikeError(t('Ce zip est abîmé ou incomplet.'), 'archive') : keep(md5, bytes)));
}
