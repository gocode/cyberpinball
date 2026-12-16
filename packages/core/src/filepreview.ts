// Vignettes des listes de fichiers (sélecteur de fichiers, liste des « Récents ») : à côté du nom, comme la vue Détails de
// l'Explorateur Windows, une petite image, la première image d'une vidéo, ou l'icône du type de fichier. Ce module ne lit ni
// ne touche rien : il choisit la vignette selon le nom et la taille du fichier, donne les arguments de ffmpeg pour les
// vidéos que Chromium ne lit pas (f4v, flv, avi, mkv…), la clé du cache (jamais un fichier écrit à côté de celui du joueur :
// app/src/file-thumbs.ts le range dans <données>\cache\apercus) et l'icône de chaque type.

import * as crypto from 'node:crypto';
import * as path from 'node:path';
import type { DownloadKind } from './downloads';

/** Images que Chromium affiche telles quelles. */
export const PREVIEW_IMAGE_EXTENSIONS: readonly string[] = ['png', 'apng', 'jpg', 'jpeg', 'webp', 'bmp'];
/** GIF (affiché tel quel : le plafond de taille est celui des images). */
export const PREVIEW_GIF_EXTENSIONS: readonly string[] = ['gif'];
/** Vidéos que Chromium lit telles quelles (lues en flux : jamais le fichier entier en mémoire). */
export const PREVIEW_VIDEO_EXTENSIONS: readonly string[] = ['mp4', 'webm', 'm4v'];
/** Vidéos relues par ffmpeg (une image fixe) : formats des tables et des DMD. */
export const PREVIEW_CONVERT_EXTENSIONS: readonly string[] = ['f4v', 'flv', 'avi', 'mov', 'mkv', 'wmv', 'mpg', 'mpeg', 'asf', '3gp', 'ts', 'm2ts'];

/** Une image ou un GIF plus lourd n'est pas chargé en vignette (16 Mo) : décoder des dizaines de très grosses images ralentirait la liste. */
export const PREVIEW_MAX_IMAGE_BYTES = 16 * 1024 * 1024;
/** Une vidéo à convertir plus lourde n'est pas relue (4 Go : seul le début est lu, mais un énorme fichier est suspect). */
export const PREVIEW_MAX_CONVERT_BYTES = 4 * 1024 * 1024 * 1024;
/** Durée d'où ffmpeg tire l'image fixe, en secondes. */
export const PREVIEW_CLIP_SECONDS = 4;
/** Au-delà, ffmpeg est arrêté et la vignette est l'icône. */
export const PREVIEW_CONVERT_TIMEOUT_MS = 20_000;
/** Vignettes à faire relire par ffmpeg au plus pour un même dossier (les suivantes gardent l'icône). */
export const PREVIEW_MAX_CONVERTS = 40;
/** Version du traitement : change quand les arguments de ffmpeg changent (les vignettes gardées sont refaites). */
export const PREVIEW_LOOK = 2;

export type PreviewMedia = 'image' | 'gif' | 'video' | 'none';
export type PreviewHow = 'direct' | 'convert' | 'none';
/** Pourquoi il n'y a pas de vignette. */
export type PreviewReason = 'unknown-format' | 'too-big' | 'empty';

export interface PreviewPlan {
  media: PreviewMedia;
  how: PreviewHow;
  reason?: PreviewReason;
}

/** Extension du nom, sans le point, en minuscules. */
export function previewExtension(name: string): string {
  return path.extname(name).slice(1).toLowerCase();
}

/**
 * Comment montrer ce fichier : tel quel (image, GIF, vidéo lue par Chromium), converti (vidéo relue par ffmpeg) ou pas du
 * tout. `size` : taille connue du fichier ; undefined tant qu'elle n'est pas lue.
 */
export function previewPlan(name: string, size?: number): PreviewPlan {
  const ext = previewExtension(name);
  const image = PREVIEW_IMAGE_EXTENSIONS.includes(ext);
  const gif = PREVIEW_GIF_EXTENSIONS.includes(ext);
  const video = PREVIEW_VIDEO_EXTENSIONS.includes(ext);
  const convert = PREVIEW_CONVERT_EXTENSIONS.includes(ext);
  if (!image && !gif && !video && !convert) return { media: 'none', how: 'none', reason: 'unknown-format' };
  const media: PreviewMedia = gif ? 'gif' : image ? 'image' : 'video';
  if (size !== undefined && size <= 0) return { media, how: 'none', reason: 'empty' };
  if ((image || gif) && size !== undefined && size > PREVIEW_MAX_IMAGE_BYTES) return { media, how: 'none', reason: 'too-big' };
  if (convert && size !== undefined && size > PREVIEW_MAX_CONVERT_BYTES) return { media, how: 'none', reason: 'too-big' };
  return { media, how: convert ? 'convert' : 'direct' };
}

/** Extensions que le protocole cyber-media: sert pour une vignette : les formats montrés tels quels et les images du cache (jpg). */
export const PREVIEW_SERVED_EXTENSIONS: ReadonlySet<string> = new Set([
  ...PREVIEW_IMAGE_EXTENSIONS,
  ...PREVIEW_GIF_EXTENSIONS,
  ...PREVIEW_VIDEO_EXTENSIONS,
]);

/** Clé de cache d'une vignette convertie : le fichier, sa taille, sa date et la version du traitement. */
export function previewCacheKey(file: string, size: number, mtimeMs: number): string {
  return crypto.createHash('sha1').update(`${PREVIEW_LOOK}|${path.resolve(file).toLowerCase()}|${size}|${Math.round(mtimeMs)}`).digest('hex').slice(0, 20);
}

/** ffmpeg : une image fixe (la plus parlante des premières secondes), 240 pixels de large au plus, dimensions paires. */
export function previewStillArgs(input: string, output: string): string[] {
  return [
    '-hide_banner', '-nostdin', '-y', '-loglevel', 'error', '-nostats',
    '-t', String(PREVIEW_CLIP_SECONDS), '-i', input,
    '-map', '0:v:0', '-an', '-sn', '-dn',
    '-vf', "thumbnail=48,scale=w='trunc(min(240,iw)/2)*2':h=-2:flags=area",
    '-frames:v', '1', '-f', 'image2', '-c:v', 'mjpeg', '-q:v', '4', output,
  ];
}

/** Icône de chaque type de fichier (registre app/renderer/icons.js), quand il n'y a pas d'image à montrer. */
export const FILE_KIND_ICONS: Record<DownloadKind, string> = {
  table: 'tables',
  b2s: 'image',
  rom: 'chip',
  image: 'image',
  video: 'film',
  audio: 'music',
  archive: 'layers',
  installer: 'download',
  other: 'report',
};
