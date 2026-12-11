// ffmpeg, l'outil qui relit les vidéos que Chromium ne lit pas (wmv, avi, mkv, flv, mpg des DMD de tables) : téléchargé
// à la demande du joueur (bouton du constat « Vidéos du DMD trop grandes », jamais au lancement d'une partie), sur le
// modèle de yt-dlp (ytdlp.ts) : versions GitHub, somme de contrôle, rangé dans <racine>\tools\ffmpeg.
//
// Compilation : celles de BtbN (github.com/BtbN/FFmpeg-Builds), variante « lgpl-shared » : LGPL v3 (ni GPL ni « nonfree »),
// avec libvpx (l'encodeur VP8) et les décodeurs natifs de FFmpeg (wmv1/2/3, vc1, msmpeg4, flv, mpeg1/2, avi, matroska).
// Mesuré le 11/12/2026 sur ffmpeg-n9.1 : archive de 82 794 745 octets (79 Mo) ; 162 Mo une fois extraite (sept DLL de
// libav et ffmpeg.exe ; ffplay, ffprobe et la documentation ne sont pas gardés). La variante statique fait 171 à 179 Mo
// de téléchargement, plus du double.
// Ce module ne fait rien sur le réseau ni sur le disque : app/src/ffmpeg-tool.ts le fait.

import { t } from './i18n';
import { sumsFor } from './ytdlp';

/** Dernière publication, lue par l'API de GitHub (la publication « latest » est rééditée à chaque compilation). */
export const FFMPEG_LATEST_URL = 'https://api.github.com/repos/BtbN/FFmpeg-Builds/releases/latest';
/** Seules adresses de téléchargement acceptées. */
export const FFMPEG_DOWNLOAD_PREFIX = 'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/';
export const FFMPEG_SUMS = 'checksums.sha256';
/** Taille annoncée avant le téléchargement (ffmpeg-n9.1 : 82 794 745 octets). */
export const FFMPEG_SIZE_HINT = 83_000_000;
/** Place prise une fois extrait (162 Mo pour n9.1). */
export const FFMPEG_DISK_HINT = 170_000_000;

/** Ce qu'il faut pour installer ffmpeg. */
export interface FfmpegRelease {
  /** « 9.1 » */
  version: string;
  /** Nom de l'archive (« ffmpeg-n9.1-latest-win64-lgpl-shared-9.1.zip »). */
  asset: string;
  url: string;
  size: number;
  /** Empreinte de l'archive donnée par l'API de GitHub (« digest »), si elle y est. */
  sha256?: string;
  /** Adresse de checksums.sha256 de la même publication. */
  sumsUrl: string;
}

const ASSET = /^ffmpeg-n(\d+)\.(\d+)-latest-win64-lgpl-shared-\d+\.\d+\.zip$/;
const HEX64 = /^[0-9a-f]{64}$/;

/** La version stable la plus récente de la variante LGPL partagée dans une réponse de l'API ; undefined si elle ne tient pas debout. */
export function parseFfmpegRelease(json: unknown): FfmpegRelease | undefined {
  if (!json || typeof json !== 'object') return undefined;
  const r = json as { assets?: unknown };
  if (!Array.isArray(r.assets)) return undefined;
  type Asset = { name?: unknown; browser_download_url?: unknown; size?: unknown; digest?: unknown };
  const assets = r.assets as Asset[];
  const official = (u: unknown): u is string => typeof u === 'string' && u.startsWith(FFMPEG_DOWNLOAD_PREFIX);
  const sums = assets.find((a) => a?.name === FFMPEG_SUMS);
  let best: { asset: Asset; major: number; minor: number } | undefined;
  for (const asset of assets) {
    const m = typeof asset?.name === 'string' ? ASSET.exec(asset.name) : null;
    if (!m || !official(asset.browser_download_url)) continue;
    const major = Number(m[1]);
    const minor = Number(m[2]);
    if (!best || major > best.major || (major === best.major && minor > best.minor)) best = { asset, major, minor };
  }
  if (!best || !sums || !official(sums.browser_download_url)) return undefined;
  const digest = typeof best.asset.digest === 'string' ? /^sha256:([0-9a-f]{64})$/i.exec(best.asset.digest)?.[1]?.toLowerCase() : undefined;
  return {
    version: `${best.major}.${best.minor}`,
    asset: best.asset.name as string,
    url: best.asset.browser_download_url as string,
    size: typeof best.asset.size === 'number' ? best.asset.size : FFMPEG_SIZE_HINT,
    ...(digest ? { sha256: digest } : {}),
    sumsUrl: sums.browser_download_url as string,
  };
}

/**
 * L'archive reçue est-elle bien celle publiée ? Elle doit correspondre à sa ligne de checksums.sha256 et, si l'API
 * la donne, à l'empreinte de GitHub : deux sources qui doivent s'accorder. Renvoie la raison du refus, ou undefined.
 */
export function ffmpegRefusal(actual: string, release: FfmpegRelease, sumsText: string | undefined): string | undefined {
  const got = actual.toLowerCase();
  const sums = sumsText ? sumsFor(sumsText, release.asset) : undefined;
  if (!sums || !HEX64.test(sums)) return t('empreinte de {name} absente de {sums}', { name: release.asset, sums: FFMPEG_SUMS });
  if (got !== sums) return t('empreinte SHA-256 différente de {sums}', { sums: FFMPEG_SUMS });
  if (release.sha256 && got !== release.sha256) return t('empreinte SHA-256 différente de celle annoncée par GitHub');
  return undefined;
}

/** Ce que Cyber Pinball note de l'outil installé (<racine>\tools\ffmpeg\version.json). */
export interface FfmpegState {
  version: string;
  asset: string;
  /** Empreinte de l'archive installée. */
  sha256: string;
  installed: string;
}

/** Ce qui est gardé de l'archive : ffmpeg.exe, les DLL de libav et la licence (motifs de tar). */
export const FFMPEG_KEEP = ['ffmpeg-*/bin/ffmpeg.exe', 'ffmpeg-*/bin/*.dll', 'ffmpeg-*/LICENSE.txt'] as const;

/** Codecs de sortie : VP8 dans un WebM (libvpx, lu par libav au contenu), ou à défaut WMV2 dans un ASF. */
export type FfmpegShrinkCodec = 'vp8' | 'wmv2';

/**
 * Arguments de ffmpeg pour ramener une vidéo de DMD à `width` × `height` : vidéo seule (le DMD est muet),
 * mise à l'échelle par moyenne de zones (net sur un écran de points), 30 images par seconde, la progression en
 * lignes « frame=N » sur la sortie standard. Le conteneur est imposé (`-f`) : le fichier de travail garde son nom d'origine.
 */
export function ffmpegShrinkArgs(input: string, output: string, width: number, height: number, codec: FfmpegShrinkCodec = 'vp8', fps = 30): string[] {
  const filter = `scale=${width}:${height}:flags=area,fps=${fps},format=yuv420p`;
  const video = codec === 'vp8' ? ['-c:v', 'libvpx', '-crf', '10', '-b:v', '1M', '-g', String(fps), '-auto-alt-ref', '0'] : ['-c:v', 'wmv2', '-b:v', '1M'];
  return ['-hide_banner', '-nostdin', '-y', '-loglevel', 'error', '-nostats', '-progress', 'pipe:1', '-i', input, '-map', '0:v:0', '-an', '-sn', '-dn', '-vf', filter, ...video, '-f', codec === 'vp8' ? 'webm' : 'asf', output];
}

/** Le nombre d'images écrit par ffmpeg (dernière ligne « frame=N » de sa progression) ; 0 s'il n'en dit rien. */
export function ffmpegFrames(progress: string): number {
  let frames = 0;
  for (const m of progress.matchAll(/^frame=(\d+)\s*$/gm)) frames = Number(m[1]);
  return frames;
}
