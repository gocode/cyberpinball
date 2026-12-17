// Catalogue des créateurs : préparer une image de galerie sur le PC du créateur avant son envoi. L'image est
// lue, remise à l'endroit (orientation EXIF), réduite à 1600 px, réencodée (le réencodage retire l'EXIF, le GPS
// et tout commentaire : seuls les pixels repartent) et plafonnée en poids ; une miniature de 360 px part avec.
// Le service refuse tout ce qui n'a pas cette forme (packages/service-telephone/catalogue-images.mjs).
//
// Sans electron à l'exécution : nativeImage est pris au premier besoin, ou donné (essais).

import * as fs from 'node:fs';
import { createHash } from 'node:crypto';
import { GALLERY_IMAGE_MAX, GALLERY_MINI_MAX, GALLERY_MINI_SIDE, GALLERY_SIDE } from '@cyberpinball/core';

/** Les extensions que nativeImage sait lire. */
export const GALLERY_PICK_EXTENSIONS = ['jpg', 'jpeg', 'png'];
/** Une image source plus lourde que cela n'est pas lue (une photo brute de 40 Mo reste raisonnable). */
export const GALLERY_SOURCE_MAX = 60 * 1024 * 1024;
const SIDE_MIN = 16;

/** Ce que la préparation demande à nativeImage (Electron) ; les essais donnent une version à eux. */
export interface PixelImage {
  isEmpty(): boolean;
  getSize(): { width: number; height: number };
  resize(options: { width: number; height: number; quality?: 'good' | 'better' | 'best' }): PixelImage;
  /** BGRA, quatre octets par pixel. */
  toBitmap(): Buffer;
  toJPEG(quality: number): Buffer;
  toPNG(): Buffer;
}

export interface GalleryDeps {
  fromBuffer(data: Buffer): PixelImage;
  fromBitmap(data: Buffer, size: { width: number; height: number }): PixelImage;
}

const electronDeps = (): GalleryDeps => {
  const { nativeImage } = require('electron') as typeof import('electron');
  return {
    fromBuffer: (data) => nativeImage.createFromBuffer(data) as unknown as PixelImage,
    fromBitmap: (data, size) => nativeImage.createFromBitmap(data, size) as unknown as PixelImage,
  };
};

/** Une image prête à partir : ses octets, leur empreinte, ses dimensions. */
export interface PreparedImage {
  data: Buffer;
  sha256: string;
  width: number;
  height: number;
  type: 'jpeg' | 'png';
}

export type GalleryPrepared = { ok: true; image: PreparedImage; mini: PreparedImage } | { ok: false; why: 'illisible' | 'petite' | 'lourde' };

/** L'orientation EXIF d'un JPEG (1 à 8) ; 1 quand il n'y en a pas. */
export function exifOrientation(data: Buffer): number {
  if (data[0] !== 0xff || data[1] !== 0xd8) return 1;
  let at = 2;
  while (at + 4 <= data.length && data[at] === 0xff) {
    const marker = data[at + 1]!;
    if (marker === 0xda || marker === 0xd9) break;
    const size = data.readUInt16BE(at + 2);
    if (marker === 0xe1 && data.subarray(at + 4, at + 10).toString('latin1') === 'Exif\0\0') {
      const tiff = at + 10;
      const little = data.subarray(tiff, tiff + 2).toString('latin1') === 'II';
      const u16 = (o: number) => (little ? data.readUInt16LE(o) : data.readUInt16BE(o));
      const u32 = (o: number) => (little ? data.readUInt32LE(o) : data.readUInt32BE(o));
      try {
        const ifd = tiff + u32(tiff + 4);
        const count = u16(ifd);
        for (let i = 0; i < count; i++) {
          const entry = ifd + 2 + i * 12;
          if (u16(entry) === 0x0112) {
            const value = u16(entry + 8);
            return value >= 1 && value <= 8 ? value : 1;
          }
        }
      } catch {
        return 1;
      }
      return 1;
    }
    at += 2 + size;
  }
  return 1;
}

/** Remet l'image à l'endroit : l'orientation EXIF appliquée aux pixels (les 8 cas). */
function upright(image: PixelImage, orientation: number, deps: GalleryDeps): PixelImage {
  if (orientation === 1) return image;
  const { width: w, height: h } = image.getSize();
  const swap = orientation >= 5;
  const ow = swap ? h : w;
  const oh = swap ? w : h;
  const from = image.toBitmap();
  const to = Buffer.alloc(ow * oh * 4);
  for (let y = 0; y < oh; y++) {
    for (let x = 0; x < ow; x++) {
      let sx = x;
      let sy = y;
      if (orientation === 2) sx = w - 1 - x;
      else if (orientation === 3) (sx = w - 1 - x), (sy = h - 1 - y);
      else if (orientation === 4) sy = h - 1 - y;
      else if (orientation === 5) (sx = y), (sy = x);
      else if (orientation === 6) (sx = y), (sy = h - 1 - x);
      else if (orientation === 7) (sx = w - 1 - y), (sy = h - 1 - x);
      else (sx = w - 1 - y), (sy = x);
      from.copy(to, (y * ow + x) * 4, (sy * w + sx) * 4, (sy * w + sx) * 4 + 4);
    }
  }
  return deps.fromBitmap(to, { width: ow, height: oh });
}

/** Un pixel n'est pas opaque : le PNG garde la transparence, le JPEG l'écraserait. */
function hasAlpha(image: PixelImage): boolean {
  const bitmap = image.toBitmap();
  for (let i = 3; i < bitmap.length; i += 4) if (bitmap[i]! < 255) return true;
  return false;
}

const QUALITIES = [88, 80, 72, 64, 56, 48, 40, 32];

/** Réduit au côté voulu (jamais agrandi) puis réencode sous le plafond : les côtés baissent si la qualité ne suffit pas. */
function encode(image: PixelImage, sides: number[], max: number, alpha: boolean): PreparedImage | undefined {
  const { width, height } = image.getSize();
  const big = Math.max(width, height);
  const seen = new Set<number>();
  for (const side of sides) {
    const scale = Math.min(1, side / big);
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    if (seen.has(w * 100_000 + h)) continue;
    seen.add(w * 100_000 + h);
    const scaled = scale < 1 ? image.resize({ width: w, height: h, quality: 'best' }) : image;
    const wrap = (data: Buffer, type: PreparedImage['type']): PreparedImage => ({ data, sha256: createHash('sha256').update(data).digest('hex'), width: w, height: h, type });
    if (alpha) {
      const png = scaled.toPNG();
      if (png.length <= max) return wrap(png, 'png');
    }
    for (const quality of QUALITIES) {
      const jpeg = scaled.toJPEG(quality);
      if (jpeg.length <= max) return wrap(jpeg, 'jpeg');
    }
  }
  return undefined;
}

/** La miniature (360 px, 60 Ko au plus) d'une image déjà en pixels : celle d'une image animée, prise sur sa première image. */
export function encodeMini(image: PixelImage, alpha = false): PreparedImage | undefined {
  return encode(image, stepsOf(GALLERY_MINI_SIDE), GALLERY_MINI_MAX, alpha);
}

/** Les côtés essayés l'un après l'autre : celui voulu, puis des plus petits si le poids dépasse. */
const stepsOf = (side: number): number[] => [side, side * 0.8, side * 0.64, side * 0.5, side * 0.4].map(Math.round);

/**
 * Prépare une image de galerie : `file` est un JPEG ou un PNG du PC. Rend l'image (1600 px, 450 Ko au plus) et sa
 * miniature (360 px, 60 Ko au plus), sans aucune métadonnée.
 */
export function prepareGalleryImage(file: string | Buffer, deps: GalleryDeps = electronDeps()): GalleryPrepared {
  let data: Buffer;
  try {
    if (typeof file === 'string') {
      if (fs.statSync(file).size > GALLERY_SOURCE_MAX) return { ok: false, why: 'lourde' };
      // lecture entière : image choisie par le créateur, plafonnée par GALLERY_SOURCE_MAX juste au-dessus
      data = fs.readFileSync(file);
    } else data = file;
  } catch {
    return { ok: false, why: 'illisible' };
  }
  let source: PixelImage;
  try {
    source = deps.fromBuffer(data);
  } catch {
    return { ok: false, why: 'illisible' };
  }
  if (source.isEmpty()) return { ok: false, why: 'illisible' };
  const { width, height } = source.getSize();
  if (Math.min(width, height) < SIDE_MIN) return { ok: false, why: 'petite' };
  const orientation = exifOrientation(data);
  const alpha = data.subarray(0, 4).toString('latin1') === '\x89PNG' && hasAlpha(source);
  // Réduit d'abord (rapide), remet à l'endroit ensuite : l'orientation ne change que les côtés échangés.
  const oriented = orientation >= 5 ? { width: height, height: width } : { width, height };
  const reduce = (side: number): PixelImage => {
    const scale = Math.min(1, side / Math.max(oriented.width, oriented.height));
    if (scale >= 1) return upright(source, orientation, deps);
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    return upright(source.resize({ width: w, height: h, quality: 'best' }), orientation, deps);
  };
  const image = encode(reduce(GALLERY_SIDE), stepsOf(GALLERY_SIDE), GALLERY_IMAGE_MAX, alpha);
  if (!image) return { ok: false, why: 'lourde' };
  const mini = encode(reduce(GALLERY_MINI_SIDE), stepsOf(GALLERY_MINI_SIDE), GALLERY_MINI_MAX, alpha);
  if (!mini) return { ok: false, why: 'lourde' };
  return { ok: true, image, mini };
}
