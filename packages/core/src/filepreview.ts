// Aperçu du fichier sous le curseur (sélecteur de fichiers, fiche d'un fichier de « Récents ») : une image, un GIF animé,
// une vidéo muette en boucle. Ce module ne lit ni ne touche rien : il choisit le type d'aperçu selon le nom et la taille du
// fichier, donne les arguments de ffmpeg pour les vidéos que Chromium ne lit pas (f4v, flv, avi, mkv…), la clé du cache
// (jamais un fichier écrit à côté de celui du joueur : app/src/file-preview.ts le range dans <données>\cache\apercus) et
// ce qui se montre quand il n'y a rien à voir (une icône et une phrase, jamais un cadre vide ni une erreur).

import * as crypto from 'node:crypto';
import * as path from 'node:path';
import { t } from './i18n';

/** Images que Chromium affiche telles quelles. */
export const PREVIEW_IMAGE_EXTENSIONS: readonly string[] = ['png', 'apng', 'jpg', 'jpeg', 'webp', 'bmp'];
/** GIF animé (affiché tel quel : le plafond de taille est celui des images). */
export const PREVIEW_GIF_EXTENSIONS: readonly string[] = ['gif'];
/** Vidéos que Chromium lit telles quelles (lues en flux : jamais le fichier entier en mémoire). */
export const PREVIEW_VIDEO_EXTENSIONS: readonly string[] = ['mp4', 'webm', 'm4v'];
/** Vidéos relues par ffmpeg (court extrait en VP8) : formats des tables et des DMD. */
export const PREVIEW_CONVERT_EXTENSIONS: readonly string[] = ['f4v', 'flv', 'avi', 'mov', 'mkv', 'wmv', 'mpg', 'mpeg', 'asf', '3gp', 'ts', 'm2ts'];

/** Une image ou un GIF plus lourd n'est pas chargé en aperçu (40 Mo). */
export const PREVIEW_MAX_IMAGE_BYTES = 40 * 1024 * 1024;
/** Une vidéo à convertir plus lourde n'est pas relue (4 Go : seul le début est lu, mais un énorme fichier est suspect). */
export const PREVIEW_MAX_CONVERT_BYTES = 4 * 1024 * 1024 * 1024;
/** Durée de l'extrait converti, en secondes. */
export const PREVIEW_CLIP_SECONDS = 4;
/** Au-delà, ffmpeg est arrêté et l'aperçu n'est pas montré. */
export const PREVIEW_CONVERT_TIMEOUT_MS = 20_000;
/** Version du traitement : change quand les arguments de ffmpeg changent (les aperçus gardés sont refaits). */
export const PREVIEW_LOOK = 1;

export type PreviewMedia = 'image' | 'gif' | 'video' | 'none';
export type PreviewHow = 'direct' | 'convert' | 'none';
/** Pourquoi il n'y a pas d'aperçu. */
export type PreviewReason = 'unknown-format' | 'too-big' | 'empty' | 'unreadable' | 'no-ffmpeg' | 'failed';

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

/** Extensions que le protocole cyber-media: sert pour un aperçu : les formats montrés tels quels et les sorties du cache. */
export const PREVIEW_SERVED_EXTENSIONS: ReadonlySet<string> = new Set([
  ...PREVIEW_IMAGE_EXTENSIONS,
  ...PREVIEW_GIF_EXTENSIONS,
  ...PREVIEW_VIDEO_EXTENSIONS,
]);

/** Clé de cache d'un aperçu converti : le fichier, sa taille, sa date et la version du traitement. */
export function previewCacheKey(file: string, size: number, mtimeMs: number): string {
  return crypto.createHash('sha1').update(`${PREVIEW_LOOK}|${path.resolve(file).toLowerCase()}|${size}|${Math.round(mtimeMs)}`).digest('hex').slice(0, 20);
}

/** Filtre vidéo des extraits : 480 pixels de large au plus, dimensions paires, 24 images par seconde. */
const CLIP_FILTER = "scale=w='trunc(min(480,iw)/2)*2':h=-2:flags=area,fps=24,format=yuv420p";

/** ffmpeg : un court extrait muet en WebM (VP8, qualité d'aperçu) du début de la vidéo. */
export function previewClipArgs(input: string, output: string): string[] {
  return [
    '-hide_banner', '-nostdin', '-y', '-loglevel', 'error', '-nostats',
    '-t', String(PREVIEW_CLIP_SECONDS), '-i', input,
    '-map', '0:v:0', '-an', '-sn', '-dn',
    '-vf', CLIP_FILTER,
    '-c:v', 'libvpx', '-crf', '30', '-b:v', '800k', '-deadline', 'realtime', '-cpu-used', '8',
    '-f', 'webm', output,
  ];
}

/** ffmpeg : une image fixe (la plus parlante des premières secondes), repli quand l'extrait n'a pas pu être fait. */
export function previewStillArgs(input: string, output: string): string[] {
  return [
    '-hide_banner', '-nostdin', '-y', '-loglevel', 'error', '-nostats',
    '-t', String(PREVIEW_CLIP_SECONDS), '-i', input,
    '-map', '0:v:0', '-an', '-sn', '-dn',
    '-vf', `thumbnail=48,${CLIP_FILTER.replace(',fps=24,format=yuv420p', '')}`,
    '-frames:v', '1', '-f', 'image2', '-c:v', 'mjpeg', '-q:v', '4', output,
  ];
}

/** Ce que l'écran montre à côté de la liste. */
export interface PreviewView {
  /** image : une image ou un GIF ; video : une vidéo muette en boucle ; wait : en préparation ; icon : rien à voir ; idle : pas de fichier sous le curseur. */
  kind: 'image' | 'video' | 'wait' | 'icon' | 'idle';
  /** Adresse cyber-media: de l'image ou de la vidéo. */
  url?: string;
  /** Icône de l'état « icon ». */
  icon?: 'image' | 'video' | 'info' | 'alert';
  /** Le nom du fichier montré. */
  name?: string;
  /** Phrase de l'état « icon », « wait » ou « idle ». */
  text?: string;
}

/** Phrase et icône d'un fichier sans aperçu, selon la raison. */
export function previewNoneView(name: string, reason: PreviewReason, media: PreviewMedia = 'none'): PreviewView {
  const icon: PreviewView['icon'] = media === 'video' ? 'video' : media === 'none' ? 'info' : 'image';
  const texts: Record<PreviewReason, string> = {
    'unknown-format': t('Pas d’aperçu pour ce type de fichier.'),
    'too-big': t('Fichier trop lourd pour un aperçu.'),
    empty: t('Fichier vide.'),
    unreadable: t('Ce fichier n’a pas pu être lu.'),
    'no-ffmpeg': t('Pas d’aperçu : cette vidéo demande ffmpeg, qui n’est pas installé.'),
    failed: t('Aperçu impossible pour ce fichier.'),
  };
  return { kind: 'icon', icon, name, text: texts[reason] };
}

/** Rien sous le curseur (un dossier, un lieu, une action) : une phrase discrète. */
export function previewIdleView(): PreviewView {
  return { kind: 'idle', text: t('Place le curseur sur une image ou une vidéo pour la voir.') };
}

/** Aperçu en préparation (lecture ou conversion en cours). */
export function previewWaitView(name: string): PreviewView {
  return { kind: 'wait', name, text: t('Préparation de l’aperçu…') };
}
