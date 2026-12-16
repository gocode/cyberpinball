// Aperçu du fichier sous le curseur (sélecteur de fichiers, fiche d'un fichier de « Récents ») : une image, un GIF animé, une
// vidéo muette en boucle. Le plan (quoi montrer, comment) est dans packages/core/src/filepreview.ts ; ici, le travail :
//  - rien n'est lu en construisant l'écran : `view()` ne regarde que la mémoire, `want()` ne fait que noter le fichier voulu ;
//  - la lecture (taille, date), la conversion par ffmpeg des vidéos que Chromium ne lit pas (f4v, flv, avi, mkv…) se font plus
//    tard, de façon asynchrone, après un court délai (le curseur qui défile ne lance rien) ;
//  - quand le curseur bouge, le travail en cours est annulé (ffmpeg arrêté, résultat jeté) ;
//  - les extraits convertis sont gardés dans <données>\cache\apercus, jamais à côté du fichier du joueur.
// ffmpeg n'est jamais téléchargé ici : sans lui, une vidéo qu'il faut convertir montre une icône et une phrase.

import { spawn, type ChildProcess } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  mediaUrl,
  PREVIEW_CONVERT_TIMEOUT_MS,
  previewCacheKey,
  previewClipArgs,
  previewIdleView,
  previewNoneView,
  previewPlan,
  previewStillArgs,
  previewWaitView,
  renameWithRetry,
  type PreviewReason,
  type PreviewView,
} from '@cyberpinball/core';

export interface FilePreviewsDeps {
  /** Dossier des données de Cyber Pinball. */
  dataDir: string;
  /** ffmpeg.exe installé, ou undefined (jamais téléchargé ici). */
  ffmpegExe(): string | undefined;
  /** Un aperçu est prêt pour le fichier encore sous le curseur : l'écran se redessine. */
  changed(): void;
  /** Rend lisible, par le protocole cyber-media:, ce fichier d'aperçu (allowFilePreview de media-protocol.ts, qui a besoin d'Electron : passé d'en haut). */
  allow(file: string): void;
  /** Attente avant de travailler pour un fichier, en ms (150 ; 0 dans les essais). */
  delayMs?: number;
  /** Lancement de ffmpeg (essais). */
  run?(exe: string, args: string[], signal: AbortSignal, timeoutMs: number): Promise<boolean>;
}

export interface FilePreviews {
  /** Ce qu'il y a à montrer pour ce fichier, d'après la mémoire seule ; undefined : rien sous le curseur. */
  view(file: string | undefined): PreviewView;
  /** Le fichier sous le curseur (undefined : aucun). Idempotent : appelé à chaque construction de l'écran. */
  want(file: string | undefined): void;
  /** L'écran est fermé : le travail en cours est annulé. */
  stop(): void;
}

/** Aperçus gardés en mémoire (un par fichier vu) : au-delà, les plus anciens sont oubliés. */
const KEEP_RESULTS = 120;

/** ffmpeg pour un court extrait : arrêté au bout du délai ou à l'annulation ; vrai si la sortie est faite. */
function runFfmpeg(exe: string, args: string[], signal: AbortSignal, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve(false);
    let child: ChildProcess;
    try {
      child = spawn(exe, args, { windowsHide: true, cwd: path.dirname(exe), stdio: ['ignore', 'ignore', 'ignore'] });
    } catch {
      return resolve(false);
    }
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      resolve(ok);
    };
    const kill = () => {
      try {
        child.kill();
      } catch {
        // déjà terminé
      }
    };
    const onAbort = () => {
      kill();
      finish(false);
    };
    const timer = setTimeout(() => {
      kill();
      finish(false);
    }, timeoutMs);
    signal.addEventListener('abort', onAbort, { once: true });
    child.on('error', () => finish(false));
    child.on('close', (code) => finish(code === 0));
  });
}

export function createFilePreviews(deps: FilePreviewsDeps): FilePreviews {
  const allow = deps.allow;
  const run = deps.run ?? runFfmpeg;
  const results = new Map<string, PreviewView>();
  const cacheDir = path.join(deps.dataDir, 'cache', 'apercus');
  let wanted: string | undefined;
  let timer: NodeJS.Timeout | undefined;
  let controller: AbortController | undefined;

  const keyOf = (file: string) => path.resolve(file).toLowerCase();

  function remember(file: string, view: PreviewView): void {
    const key = keyOf(file);
    results.delete(key);
    results.set(key, view);
    while (results.size > KEEP_RESULTS) results.delete(results.keys().next().value as string);
  }

  /** Une vidéo relue par ffmpeg : l'extrait en cache s'il y est, sinon fait (extrait, puis image fixe en repli). */
  async function converted(file: string, name: string, size: number, mtimeMs: number, signal: AbortSignal): Promise<PreviewView | PreviewReason> {
    const exe = deps.ffmpegExe();
    if (!exe) return 'no-ffmpeg';
    const key = previewCacheKey(file, size, mtimeMs);
    for (const ext of ['webm', 'jpg']) {
      const cached = path.join(cacheDir, `${key}.${ext}`);
      if (await fs.promises.stat(cached).then((s) => s.size > 0, () => false)) return shown(cached, ext === 'webm' ? 'video' : 'image', name);
    }
    try {
      await fs.promises.mkdir(cacheDir, { recursive: true });
    } catch {
      return 'failed';
    }
    for (const [ext, args, kind] of [
      ['webm', previewClipArgs, 'video'],
      ['jpg', previewStillArgs, 'image'],
    ] as const) {
      const out = path.join(cacheDir, `${key}.${ext}`);
      const temp = path.join(cacheDir, `${key}.${process.pid}.tmp.${ext}`);
      const ok = await run(exe, args(file, temp), signal, PREVIEW_CONVERT_TIMEOUT_MS);
      if (signal.aborted) {
        await fs.promises.rm(temp, { force: true }).catch(() => undefined);
        return 'failed';
      }
      if (ok && (await fs.promises.stat(temp).then((s) => s.size > 0, () => false))) {
        try {
          renameWithRetry(temp, out);
          return shown(out, kind, name);
        } catch {
          // renommage impossible : essai suivant
        }
      }
      await fs.promises.rm(temp, { force: true }).catch(() => undefined);
    }
    return 'failed';
  }

  function shown(file: string, kind: 'image' | 'video', name: string): PreviewView {
    allow(file);
    return { kind, url: mediaUrl(file), name };
  }

  /** Lit le fichier (taille, date), choisit et prépare l'aperçu ; jamais d'exception, toujours une vue. */
  async function prepare(file: string, signal: AbortSignal): Promise<PreviewView> {
    const name = path.basename(file);
    let stat: fs.Stats;
    try {
      stat = await fs.promises.stat(file);
    } catch {
      return previewNoneView(name, 'unreadable');
    }
    if (!stat.isFile()) return previewNoneView(name, 'unreadable');
    const plan = previewPlan(name, stat.size);
    if (plan.how === 'none') return previewNoneView(name, plan.reason ?? 'unknown-format', plan.media);
    try {
      if (plan.how === 'direct') return shown(file, plan.media === 'video' ? 'video' : 'image', name);
      const result = await converted(file, name, stat.size, stat.mtimeMs, signal);
      return typeof result === 'string' ? previewNoneView(name, result, plan.media) : result;
    } catch {
      return previewNoneView(name, 'failed', plan.media);
    }
  }

  function start(file: string): void {
    const own = new AbortController();
    controller = own;
    void prepare(file, own.signal).then(
      (view) => {
        if (own.signal.aborted) return;
        remember(file, view);
        if (wanted === file) deps.changed();
      },
      () => undefined,
    );
  }

  return {
    view(file) {
      if (!file) return previewIdleView();
      return results.get(keyOf(file)) ?? previewWaitView(path.basename(file));
    },
    want(file) {
      if (file === wanted) return;
      wanted = file;
      if (timer) clearTimeout(timer);
      timer = undefined;
      controller?.abort();
      controller = undefined;
      if (!file || results.has(keyOf(file))) return;
      const delay = deps.delayMs ?? 150;
      timer = setTimeout(() => {
        timer = undefined;
        if (wanted === file) start(file);
      }, delay);
      timer.unref?.();
    },
    stop() {
      wanted = undefined;
      results.clear();
      if (timer) clearTimeout(timer);
      timer = undefined;
      controller?.abort();
      controller = undefined;
    },
  };
}
