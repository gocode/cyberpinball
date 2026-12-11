// ffmpeg sur la borne (packages/core/src/ffmpeg.ts) : téléchargé une seule fois, à la demande du joueur (jamais au
// lancement d'une partie), depuis les compilations LGPL de BtbN sur GitHub ; l'archive est vérifiée (empreinte de
// l'API et ligne de checksums.sha256), extraite avec le tar de Windows (ffmpeg.exe et les DLL de libav seulement) et
// rangée dans <racine>\tools\ffmpeg avec version.json. Pas de mise à jour automatique : l'outil installé sert tel quel.
// Sert à ramener à la taille du DMD les vidéos que Chromium ne lit pas (dmd-video-shrink.ts).

import { execFile, spawn } from 'node:child_process';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  fetchResumable,
  ffmpegFrames,
  ffmpegRefusal,
  ffmpegShrinkArgs,
  FFMPEG_KEEP,
  FFMPEG_LATEST_URL,
  parseFfmpegRelease,
  ResumableError,
  renameWithRetry,
  t,
  tLater,
  writeFileAtomic,
  type FfmpegRelease,
  type DownloadManager,
  type FfmpegState,
} from '@cyberpinball/core';

export interface FfmpegOptions {
  /** Racine de Cyber Pinball ; undefined avant l'installation. */
  root(): string | undefined;
  /** Requêtes réseau (fetch de Node par défaut ; un faux GitHub dans les essais). */
  fetch?: typeof fetch;
  /** Pour les essais : l'exécutable à utiliser tel quel, sans installation (CYBERPINBALL_FFMPEG). */
  override?: () => string | undefined;
  /** La file des téléchargements : l'archive y est suivie (reprise après une coupure, écran des téléchargements). */
  downloads?: () => DownloadManager | undefined;
}

/** Avancement du téléchargement. */
export interface FfmpegProgress {
  phase: 'download' | 'extract';
  received: number;
  total?: number;
}

/** Délai d'une extraction (162 Mo sur un disque lent). */
const EXTRACT_TIMEOUT_MS = 10 * 60_000;
/** Délai d'une vidéo de DMD (quelques secondes de 128 × 32 : large). */
const SHRINK_TIMEOUT_MS = 5 * 60_000;

function sha256(file: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    fs.createReadStream(file)
      .on('data', (chunk) => hash.update(chunk))
      .on('error', reject)
      .on('end', () => resolve(hash.digest('hex')));
  });
}

/** Extrait de l'archive ce qu'il faut garder (tar de Windows : bsdtar, présent depuis Windows 10 1803). */
function extractKept(archive: string, destination: string): Promise<void> {
  const tar = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'); // i18n-ignore : chemin
  fs.mkdirSync(destination, { recursive: true });
  return new Promise((resolve, reject) => {
    execFile(tar, ['-xf', archive, '-C', destination, ...FFMPEG_KEEP.flatMap((p) => ['--include', p])], { windowsHide: true, timeout: EXTRACT_TIMEOUT_MS }, (error) => {
      if (error) reject(new Error(t('extraction de ffmpeg impossible : {error}', { error: error.message.split('\n')[0]! })));
      else resolve();
    });
  });
}

export function createFfmpeg(opts: FfmpegOptions) {
  const get = opts.fetch ?? fetch;
  const dir = () => (opts.root() ? path.join(opts.root()!, 'tools', 'ffmpeg') : undefined);
  const exePath = () => (dir() ? path.join(dir()!, 'ffmpeg.exe') : undefined); // i18n-ignore : nom de fichier
  const stateFile = () => (dir() ? path.join(dir()!, 'version.json') : undefined);

  function state(): FfmpegState | undefined {
    try {
      const s = JSON.parse(fs.readFileSync(stateFile()!, 'utf8')) as FfmpegState;
      return fs.existsSync(exePath()!) ? s : undefined;
    } catch {
      return undefined;
    }
  }

  /** L'exécutable prêt à servir, ou undefined tant que le joueur ne l'a pas fait télécharger. */
  const ready = (): string | undefined => opts.override?.() || (state() ? exePath() : undefined);

  async function latest(signal?: AbortSignal): Promise<FfmpegRelease> {
    const response = await get(FFMPEG_LATEST_URL, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'CyberPinball' }, signal });
    if (!response.ok) throw new Error(t('GitHub a répondu {status}', { status: response.status }));
    const release = parseFfmpegRelease(await response.json());
    if (!release) throw new Error(t('version de ffmpeg illisible sur GitHub'));
    return release;
  }

  /**
   * Télécharge, vérifie et installe ffmpeg (rien si déjà là) ; renvoie l'exécutable. Le téléchargement reprend là où
   * il s'était arrêté après une coupure ; une archive qui ne correspond pas à ses empreintes est supprimée.
   */
  async function install(progress?: (p: FfmpegProgress) => void, signal?: AbortSignal): Promise<string> {
    const present = ready();
    if (present) return present;
    if (!dir()) throw new Error(t('Cyber Pinball n’est pas installé'));
    const folder = dir()!;
    fs.mkdirSync(folder, { recursive: true });
    let release: FfmpegRelease;
    try {
      release = await latest(signal);
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new Error(t('ffmpeg introuvable sur GitHub : {error}', { error: (error as Error).message }));
    }
    const sumsResponse = await get(release.sumsUrl, { redirect: 'follow', signal });
    const sumsText = sumsResponse.ok ? await sumsResponse.text() : undefined;
    const part = path.join(folder, 'ffmpeg.zip.part'); // i18n-ignore : nom de fichier
    const archive = path.join(folder, release.asset);
    const job = opts.downloads?.()?.track({
      id: `ffmpeg-${release.version}`,
      kind: 'component',
      title: tLater('ffmpeg {version}', { version: release.version }),
      source: { kind: 'http', label: 'github.com' },
      files: [{ ref: release.url, name: release.asset, bytes: release.size, dest: archive, part }],
      back: { screen: 'downloads' },
      resumable: true,
    });
    try {
      await fetchResumable({ url: release.url, part, fetch: get, ...(signal ? { signal } : {}), ...(release.size ? { size: release.size } : {}), onData: (received, total) => { job?.progress(received, total ?? release.size); progress?.({ phase: 'download', received, total: total ?? release.size }); } });
    } catch (error) {
      job?.fail(fs.existsSync(part) ? 'network' : 'http', (error as Error).message);
      if (error instanceof ResumableError && error.reason === 'http') {
        fs.rmSync(part, { force: true });
        throw new Error(t('téléchargement de ffmpeg impossible (HTTP {status})', { status: error.status ?? 0 }));
      }
      throw error;
    }
    job?.done([{ index: 0, file: archive }]);
    progress?.({ phase: 'extract', received: release.size, total: release.size });
    const actual = await sha256(part);
    const refusal = ffmpegRefusal(actual, release, sumsText);
    if (refusal) {
      fs.rmSync(part, { force: true });
      throw new Error(t('ffmpeg refusé : {reason} ; fichier supprimé', { reason: refusal }));
    }
    const staging = path.join(folder, 'extraction'); // i18n-ignore : nom de dossier
    fs.rmSync(staging, { recursive: true, force: true });
    try {
      await extractKept(part, staging);
      const inner = fs.readdirSync(staging).find((n) => n.startsWith('ffmpeg-'));
      const bin = inner ? path.join(staging, inner, 'bin') : undefined;
      if (!inner || !bin || !fs.existsSync(path.join(bin, 'ffmpeg.exe'))) throw new Error(t('ffmpeg.exe absent de l’archive'));
      // Les DLL d'abord, ffmpeg.exe en dernier : un arrêt à mi-course ne laisse pas un exécutable sans ses bibliothèques.
      const files = fs.readdirSync(bin).sort((a) => (a === 'ffmpeg.exe' ? 1 : -1));
      for (const name of files) renameWithRetry(path.join(bin, name), path.join(folder, name));
      const licence = path.join(staging, inner, 'LICENSE.txt'); // i18n-ignore : nom de fichier
      if (fs.existsSync(licence)) renameWithRetry(licence, path.join(folder, 'LICENSE.txt')); // i18n-ignore : nom de fichier
    } finally {
      fs.rmSync(staging, { recursive: true, force: true });
    }
    fs.rmSync(part, { force: true });
    writeFileAtomic(stateFile()!, `${JSON.stringify({ version: release.version, asset: release.asset, sha256: actual, installed: new Date().toISOString() } satisfies FfmpegState, null, 2)}\n`);
    return exePath()!;
  }

  /**
   * Ramène une vidéo à `width` × `height` en WebM VP8 dans `out` (même forme que shrinkVideo de media-convert.ts) ;
   * une erreur dit pourquoi ffmpeg a refusé. Sans ffmpeg installé : erreur, jamais de téléchargement ici.
   */
  function shrinkVideo(file: string, out: string, width = 128, height = 32, fps = 30): Promise<{ frames: number; bytes: number }> {
    const exe = ready();
    if (!exe) return Promise.reject(new Error(t('ffmpeg n’est pas installé')));
    return new Promise((resolve, reject) => {
      const child = spawn(exe, ffmpegShrinkArgs(file, out, width, height, 'vp8', fps), { windowsHide: true, cwd: path.dirname(exe) });
      let progressText = '';
      let errorText = '';
      child.stdout.on('data', (c: Buffer) => (progressText += c.toString('utf8')));
      child.stderr.on('data', (c: Buffer) => (errorText += c.toString('utf8')));
      const timer = setTimeout(() => child.kill(), SHRINK_TIMEOUT_MS);
      child.on('error', (e) => {
        clearTimeout(timer);
        reject(new Error(t('ffmpeg ne démarre pas : {error}', { error: e.message })));
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        const bytes = fs.existsSync(out) ? fs.statSync(out).size : 0;
        if (code !== 0 || bytes === 0) return reject(new Error(errorText.trim().split(/\r?\n/).filter(Boolean).pop()?.slice(0, 200) || t('ffmpeg a échoué (code {code})', { code: code ?? -1 })));
        resolve({ frames: ffmpegFrames(progressText), bytes });
      });
    });
  }

  return { ready, installed: () => Boolean(ready()), install, shrinkVideo, version: () => state()?.version };
}

export type Ffmpeg = ReturnType<typeof createFfmpeg>;
