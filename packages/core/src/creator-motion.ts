// Catalogue des créateurs : les aperçus qui bougent, en boucle et sans son.
//
// - Une image animée (GIF ou WebP animé) est une image de présentation comme les autres : hébergée par Cyber Pinball
//   (seau des images), avec une miniature fixe, plafonnée en poids, sans métadonnée. Elle ne se réencode pas : le
//   créateur la donne déjà prête, et le service refuse ce qui porte un commentaire, de l'EXIF ou du XMP.
// - Une vidéo (mp4 ou webm) n'est jamais hébergée : elle reste chez son créateur, par un lien direct https, avec sa taille
//   et son SHA-256 lus par la borne au dépôt, comme un fichier. Sa première image de repos est une image fixe de la galerie
//   (`affiche`), montrée tant que la vidéo n'est pas là, vérifiée et prête.
//
// Les fiches portent ces deux listes à part (`animes`, `videos`), jamais dans `galerie` : une borne d'avant ce changement
// ne les connaît pas et les ignore, la création reste lisible avec ses images fixes.

import type { WorkImage } from './creator-gallery';

export const ANIM_MAX = 3;
/** Une image animée : 1 Mo (l'envoi tient dans le corps de 2 Mo du service), 1280 px de côté au plus, 150 images et 15 s de boucle au plus. */
export const ANIM_BYTES_MAX = 1024 * 1024;
export const ANIM_SIDE_MAX = 1280;
export const ANIM_FRAMES_MAX = 150;
export const ANIM_SECONDS_MAX = 15;

export const VIDEO_MAX = 3;
/** Une vidéo d'aperçu : 12 Mo et 20 s au plus (elle boucle, elle n'est pas un film). */
export const VIDEO_BYTES_MAX = 12 * 1024 * 1024;
export const VIDEO_SECONDS_MAX = 20;

/** Une vidéo d'aperçu d'une création. */
export interface WorkVideo {
  url: string;
  taille: number;
  sha256: string;
  /** Durée en secondes (une décimale), lue dans le fichier au dépôt. */
  duree: number;
  /** Identifiant d'une image fixe de la galerie : l'affiche, montrée tant que la vidéo n'est pas prête. */
  affiche: string;
}

const HEX64 = /^[0-9a-f]{64}$/;

/** Les images animées d'une fiche, lues comme `readGallery` : `undefined` absentes ou (lenient) illisibles, `null` invalides. */
export function readAnimations(raw: unknown, lenient = false): WorkImage[] | undefined | null {
  if (raw === undefined) return undefined;
  const bad = lenient ? undefined : null;
  if (!Array.isArray(raw) || raw.length > ANIM_MAX) return bad;
  const list: WorkImage[] = [];
  for (const item of raw) {
    const i = item as Partial<WorkImage> | null;
    if (!i || typeof i.id !== 'string' || !/^g_[A-Za-z0-9_-]{10,22}$/.test(i.id) || typeof i.sha256 !== 'string' || !HEX64.test(i.sha256) || typeof i.mini !== 'string' || !HEX64.test(i.mini)) return bad;
    if (list.some((o) => o.id === i.id)) return bad;
    list.push({ id: i.id, sha256: i.sha256, mini: i.mini });
  }
  return list.length ? list : undefined;
}

/**
 * Les vidéos d'une fiche. `stills` : les identifiants des images fixes de la galerie (l'affiche de chaque vidéo en est une) ;
 * `toUrl` : la vérification d'adresse (https) de la fiche.
 */
export function readVideos(raw: unknown, stills: readonly string[], toUrl: (value: unknown) => string | undefined, lenient = false): WorkVideo[] | undefined | null {
  if (raw === undefined) return undefined;
  const bad = lenient ? undefined : null;
  if (!Array.isArray(raw) || raw.length > VIDEO_MAX) return bad;
  const list: WorkVideo[] = [];
  for (const item of raw) {
    const v = item as Partial<WorkVideo> | null;
    const url = toUrl(v?.url);
    if (!v || !url || !Number.isSafeInteger(v.taille) || v.taille! < 1 || v.taille! > VIDEO_BYTES_MAX) return bad;
    if (typeof v.sha256 !== 'string' || !HEX64.test(v.sha256)) return bad;
    if (typeof v.duree !== 'number' || !Number.isFinite(v.duree) || v.duree <= 0 || v.duree > VIDEO_SECONDS_MAX + 0.5) return bad;
    if (typeof v.affiche !== 'string' || !stills.includes(v.affiche)) return bad;
    if (list.some((o) => o.url === url || o.sha256 === v.sha256)) return bad;
    list.push({ url, taille: v.taille!, sha256: v.sha256, duree: Math.round(v.duree * 10) / 10, affiche: v.affiche });
  }
  return list.length ? list : undefined;
}

// ---------- Lire une image animée ----------

export type AnimationInfo = { type: 'image/gif' | 'image/webp'; width: number; height: number; frames: number; seconds: number } | { refus: 'format' | 'metadonnees' | 'fixe' | 'lourde' | 'longue' };

/** GIF : blocs du début au terminateur ; aucun commentaire ni extension d'application autre que la boucle. */
function readGif(b: Buffer): AnimationInfo {
  if (b.length < 14) return { refus: 'format' };
  const width = b.readUInt16LE(6);
  const height = b.readUInt16LE(8);
  let p = 13 + ((b[10]! & 0x80) !== 0 ? 3 * 2 ** ((b[10]! & 7) + 1) : 0);
  let frames = 0;
  let centis = 0;
  let delay = 0;
  const skipBlocks = (): boolean => {
    for (;;) {
      if (p >= b.length) return false;
      const n = b[p++]!;
      if (n === 0) return true;
      p += n;
    }
  };
  while (p < b.length) {
    const tag = b[p++]!;
    if (tag === 0x3b) return p === b.length && frames ? finish(width, height, frames, centis, 'image/gif') : { refus: 'format' };
    if (tag === 0x21) {
      const label = b[p++];
      if (label === 0xf9) {
        if (b[p] !== 4 || p + 6 > b.length) return { refus: 'format' };
        delay = b.readUInt16LE(p + 2);
      } else if (label === 0xff) {
        const size = b[p];
        const name = b.subarray(p + 1, p + 1 + (size ?? 0)).toString('latin1');
        // Seules la boucle (NETSCAPE) et son pendant tolérés ; XMP et autres portent des métadonnées.
        if (size !== 11 || (name !== 'NETSCAPE2.0' && name !== 'ANIMEXTS1.0')) return { refus: 'metadonnees' };
      } else return { refus: label === 0xfe ? 'metadonnees' : 'format' };
      if (!skipBlocks()) return { refus: 'format' };
    } else if (tag === 0x2c) {
      if (p + 9 > b.length) return { refus: 'format' };
      const flags = b[p + 8]!;
      p += 9 + ((flags & 0x80) !== 0 ? 3 * 2 ** ((flags & 7) + 1) : 0) + 1;
      if (!skipBlocks()) return { refus: 'format' };
      frames++;
      // Un délai nul est lu comme 10 ms par les lecteurs.
      centis += delay < 2 ? 10 : delay;
      delay = 0;
    } else return { refus: 'format' };
  }
  return { refus: 'format' };
}

/** WebP : conteneur RIFF ; animé (VP8X avec le bit d'animation), sans EXIF ni XMP. */
function readWebp(b: Buffer): AnimationInfo {
  if (b.length < 30 || b.subarray(0, 4).toString('latin1') !== 'RIFF' || b.subarray(8, 12).toString('latin1') !== 'WEBP') return { refus: 'format' };
  const riff = b.readUInt32LE(4) + 8;
  if (riff > b.length || b.length - riff > 1) return { refus: 'format' };
  let p = 12;
  let width = 0;
  let height = 0;
  let animated = false;
  let frames = 0;
  let ms = 0;
  while (p + 8 <= riff) {
    const name = b.subarray(p, p + 4).toString('latin1');
    const size = b.readUInt32LE(p + 4);
    if (p + 8 + size > riff) return { refus: 'format' };
    const body = p + 8;
    if (name === 'EXIF' || name === 'XMP ') return { refus: 'metadonnees' };
    if (name === 'VP8X') {
      if (size < 10) return { refus: 'format' };
      const flags = b[body]!;
      if ((flags & 0x0c) !== 0) return { refus: 'metadonnees' };
      animated = (flags & 0x02) !== 0;
      width = 1 + (b[body + 4]! | (b[body + 5]! << 8) | (b[body + 6]! << 16));
      height = 1 + (b[body + 7]! | (b[body + 8]! << 8) | (b[body + 9]! << 16));
    } else if (name === 'ANMF') {
      if (size < 16) return { refus: 'format' };
      frames++;
      const d = b[body + 12]! | (b[body + 13]! << 8) | (b[body + 14]! << 16);
      ms += d < 20 ? 100 : d;
    }
    p = body + size + (size & 1);
  }
  if (!animated || frames < 2) return { refus: 'fixe' };
  return finish(width, height, frames, ms / 10, 'image/webp');
}

function finish(width: number, height: number, frames: number, centis: number, type: 'image/gif' | 'image/webp'): AnimationInfo {
  if (frames < 2) return { refus: 'fixe' };
  if (!(width >= 16 && height >= 16) || width > ANIM_SIDE_MAX || height > ANIM_SIDE_MAX) return { refus: 'format' };
  if (frames > ANIM_FRAMES_MAX) return { refus: 'lourde' };
  const seconds = centis / 100;
  if (seconds > ANIM_SECONDS_MAX) return { refus: 'longue' };
  return { type, width, height, frames, seconds };
}

/** Ce que l'on sait d'une image animée reçue (sans la décoder) ; `{ refus }` : « fixe » = une seule image, « lourde », « longue », « format », « metadonnees ». */
export function inspectAnimation(bytes: Buffer): AnimationInfo {
  if (bytes.length > ANIM_BYTES_MAX) return { refus: 'lourde' };
  const head = bytes.subarray(0, 6).toString('latin1');
  if (head === 'GIF87a' || head === 'GIF89a') return readGif(bytes);
  if (bytes.subarray(0, 4).toString('latin1') === 'RIFF') return readWebp(bytes);
  return { refus: 'format' };
}

// ---------- Lire une vidéo ----------

export interface VideoInfo {
  container: 'mp4' | 'webm';
  seconds: number;
}

function mp4Seconds(b: Buffer): number | undefined {
  const walk = (from: number, to: number, path: string[]): number | undefined => {
    let p = from;
    while (p + 8 <= to) {
      let size = b.readUInt32BE(p);
      const name = b.subarray(p + 4, p + 8).toString('latin1');
      let head = 8;
      if (size === 1) {
        if (p + 16 > to) return undefined;
        size = Number(b.readBigUInt64BE(p + 8));
        head = 16;
      } else if (size === 0) size = to - p;
      if (size < head || p + size > to) return undefined;
      if (path.length === 1 && name === 'mvhd' && path[0] === 'moov') {
        const at = p + head;
        const version = b[at]!;
        if (version === 0 && at + 20 <= to) return b.readUInt32BE(at + 16) / (b.readUInt32BE(at + 12) || 1);
        if (version === 1 && at + 32 <= to) return Number(b.readBigUInt64BE(at + 24)) / (b.readUInt32BE(at + 20) || 1);
        return undefined;
      }
      if (name === 'moov' && path.length === 0) {
        const inside = walk(p + head, p + size, ['moov']);
        if (inside !== undefined) return inside;
      }
      p += size;
    }
    return undefined;
  };
  return walk(0, b.length, []);
}

/** Un nombre de longueur variable EBML : sa valeur (sans le marqueur) et sa taille en octets. */
function vint(b: Buffer, p: number, keepMarker: boolean): { value: number; length: number; unknown: boolean } | undefined {
  const first = b[p];
  if (!first) return undefined;
  let length = 1;
  while (length <= 8 && !(first & (0x100 >> length))) length++;
  if (length > 8 || p + length > b.length) return undefined;
  let value = keepMarker ? first : first & (0xff >> length);
  let allOnes = (first & (0xff >> length)) === (0xff >> length);
  for (let i = 1; i < length; i++) {
    value = value * 256 + b[p + i]!;
    if (b[p + i] !== 0xff) allOnes = false;
  }
  return { value, length, unknown: !keepMarker && allOnes };
}

function webmSeconds(b: Buffer): number | undefined {
  const SEGMENT = 0x18538067;
  const INFO = 0x1549a966;
  const SCALE = 0x2ad7b1;
  const DURATION = 0x4489;
  let scale = 1_000_000;
  let duration: number | undefined;
  const walk = (from: number, to: number, enter: number[]): void => {
    let p = from;
    while (p < to) {
      const id = vint(b, p, true);
      if (!id) return;
      const size = vint(b, p + id.length, false);
      if (!size) return;
      const start = p + id.length + size.length;
      const end = size.unknown ? to : Math.min(to, start + size.value);
      if (id.value === SCALE && end - start >= 1 && end - start <= 4) scale = b.readUIntBE(start, end - start);
      else if (id.value === DURATION) duration = end - start === 8 ? b.readDoubleBE(start) : end - start === 4 ? b.readFloatBE(start) : undefined;
      else if (enter.includes(id.value)) walk(start, end, enter);
      if (size.unknown && !enter.includes(id.value)) return;
      p = end;
    }
  };
  walk(0, b.length, [SEGMENT, INFO]);
  return duration !== undefined ? (duration * scale) / 1e9 : undefined;
}

/** Le conteneur et la durée d'une vidéo (octets entiers), ou `undefined` si ce n'est ni un mp4 ni un webm lisible avec une durée. */
export function inspectVideo(bytes: Buffer): VideoInfo | undefined {
  let container: VideoInfo['container'] | undefined;
  let seconds: number | undefined;
  if (bytes.length > 12 && bytes.subarray(4, 8).toString('latin1') === 'ftyp') {
    container = 'mp4';
    seconds = mp4Seconds(bytes);
  } else if (bytes.length > 4 && bytes.readUInt32BE(0) === 0x1a45dfa3) {
    container = 'webm';
    seconds = webmSeconds(bytes);
  }
  return container && seconds !== undefined && Number.isFinite(seconds) && seconds > 0 ? { container, seconds } : undefined;
}
