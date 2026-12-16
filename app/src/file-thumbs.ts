// Vignettes des lignes de fichiers (sélecteur de fichiers, liste des « Récents ») : à côté du nom, comme la vue Détails de
// l'Explorateur Windows, une petite image, la première image d'une vidéo, ou l'icône du type. Le plan (quoi montrer, comment)
// est dans packages/core/src/filepreview.ts ; ici, le travail :
//  - rien n'est lu en construisant l'écran : `row()` ne regarde que le nom, la taille et la date déjà connus de la ligne ;
//    une image ou une vidéo que Chromium lit passe par le protocole cyber-media: (le rendu la charge quand elle devient visible) ;
//  - une vidéo que Chromium ne lit pas (f4v, flv, avi, mkv…) montre d'abord l'icône ; son image fixe est tirée par ffmpeg, une
//    à la fois, en tâche de fond, puis la liste se redessine (jamais plus de PREVIEW_MAX_CONVERTS par dossier) ;
//  - quand le dossier change ou l'écran se ferme, le travail en attente est annulé (ffmpeg arrêté, rien n'est jeté de ce qui est fait) ;
//  - les images tirées sont gardées dans <données>\cache\apercus, jamais à côté du fichier du joueur.
// ffmpeg n'est jamais téléchargé ici : sans lui, ces vidéos gardent leur icône.

import { spawn, type ChildProcess } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  FILE_KIND_ICONS,
  mediaUrl,
  mediaUrlKnown,
  PREVIEW_CONVERT_TIMEOUT_MS,
  PREVIEW_MAX_CONVERTS,
  previewCacheKey,
  previewPlan,
  previewStillArgs,
  renameWithRetry,
  type DownloadKind,
} from '@cyberpinball/core';

export interface FileThumbsDeps {
  /** Dossier des données de Cyber Pinball. */
  dataDir: string;
  /** ffmpeg.exe installé, ou undefined (jamais téléchargé ici). */
  ffmpegExe(): string | undefined;
  /** Une vignette est prête : la liste se redessine. */
  changed(): void;
  /** Rend lisible, par le protocole cyber-media:, ce fichier (allowFilePreview de media-protocol.ts, qui a besoin d'Electron : passé d'en haut). */
  allow(file: string): void;
  /** Regroupe les redessins : attente après une vignette prête, en ms (150 ; 0 dans les essais). */
  delayMs?: number;
  /** Lancement de ffmpeg (essais). */
  run?(exe: string, args: string[], signal: AbortSignal, timeoutMs: number): Promise<boolean>;
}

/** Ce qu'une ligne reçoit : `thumb` (une adresse cyber-media: ou le nom d'une icône) et `thumbIcon`, l'icône du type si l'image est illisible. */
export interface FileThumb {
  thumb: string;
  thumbIcon: string;
}

export interface FileThumbs {
  /** La vignette d'une ligne, d'après la mémoire seule : aucune lecture du disque. */
  row(file: string, kind: DownloadKind, size: number, mtimeMs: number): FileThumb;
  /** Le dossier change ou l'écran se ferme : le travail en attente est annulé. */
  cancel(): void;
}

/** Images tirées gardées en mémoire : au-delà, les plus anciennes sont oubliées (elles restent dans le cache du disque). */
const KEEP_RESULTS = 400;

/** ffmpeg pour une image fixe : arrêté au bout du délai ou à l'annulation ; vrai si la sortie est faite. */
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

interface Job {
  file: string;
  key: string;
}

export function createFileThumbs(deps: FileThumbsDeps): FileThumbs {
  const run = deps.run ?? runFfmpeg;
  const cacheDir = path.join(deps.dataDir, 'cache', 'apercus');
  /** Images tirées : clé du cache → adresse cyber-media:. */
  const stills = new Map<string, string>();
  /** Travaux déjà vus (en attente, faits, ratés) : un fichier n'est tenté qu'une fois par dossier ouvert. */
  const known = new Set<string>();
  const queue: Job[] = [];
  let queued = 0;
  let working = false;
  /** Le travail en cours (sorti de la file) : annulé, il sera retenté à la prochaine construction de la liste. */
  let current: Job | undefined;
  let controller: AbortController | undefined;
  let announce: NodeJS.Timeout | undefined;

  function remember(key: string, url: string): void {
    stills.delete(key);
    stills.set(key, url);
    while (stills.size > KEEP_RESULTS) stills.delete(stills.keys().next().value as string);
  }

  /** La liste se redessine, une fois pour plusieurs vignettes prêtes à la suite. */
  function changed(): void {
    if (announce) return;
    announce = setTimeout(() => {
      announce = undefined;
      deps.changed();
    }, deps.delayMs ?? 150);
    announce.unref?.();
  }

  /** L'image fixe d'une vidéo : celle du cache si elle y est, sinon tirée par ffmpeg ; undefined si impossible. */
  async function still(job: Job, exe: string, signal: AbortSignal): Promise<string | undefined> {
    const out = path.join(cacheDir, `${job.key}.jpg`);
    if (await fs.promises.stat(out).then((s) => s.size > 0, () => false)) {
      deps.allow(out);
      return mediaUrl(out);
    }
    try {
      await fs.promises.mkdir(cacheDir, { recursive: true });
    } catch {
      return undefined;
    }
    const temp = path.join(cacheDir, `${job.key}.${process.pid}.tmp.jpg`);
    const ok = await run(exe, previewStillArgs(job.file, temp), signal, PREVIEW_CONVERT_TIMEOUT_MS);
    try {
      if (!signal.aborted && ok && (await fs.promises.stat(temp).then((s) => s.size > 0, () => false))) {
        renameWithRetry(temp, out);
        deps.allow(out);
        return mediaUrl(out);
      }
    } catch {
      // renommage impossible : pas de vignette
    }
    await fs.promises.rm(temp, { force: true }).catch(() => undefined);
    return undefined;
  }

  /** Une image fixe à la fois, dans l'ordre des lignes ; s'arrête à l'annulation. */
  async function pump(): Promise<void> {
    if (working) return;
    working = true;
    const own = new AbortController();
    controller = own;
    try {
      while (queue.length && !own.signal.aborted) {
        const exe = deps.ffmpegExe();
        if (!exe) break;
        const job = queue.shift()!;
        current = job;
        let url: string | undefined;
        try {
          url = await still(job, exe, own.signal);
        } catch {
          url = undefined;
        }
        if (own.signal.aborted) {
          // Interrompue : elle sera retentée quand le dossier sera rouvert.
          known.delete(job.key);
          break;
        }
        if (url) {
          remember(job.key, url);
          changed();
        }
      }
    } finally {
      working = false;
      current = undefined;
      if (controller === own) controller = undefined;
      // Des vignettes demandées pendant l'annulation attendent ici : la file ne garde que du travail plus récent.
      if (queue.length) void pump();
    }
  }

  function enqueue(file: string, key: string): void {
    if (known.has(key) || queued >= PREVIEW_MAX_CONVERTS || !deps.ffmpegExe()) return;
    known.add(key);
    queued++;
    queue.push({ file, key });
    void pump();
  }

  return {
    row(file, kind, size, mtimeMs) {
      const icon = FILE_KIND_ICONS[kind];
      const plan = previewPlan(path.basename(file), size);
      if (plan.how === 'direct') {
        deps.allow(file);
        return { thumb: mediaUrlKnown(file, size, mtimeMs), thumbIcon: icon }; // pas de lecture du disque ici : taille et date sont connues
      }
      if (plan.how === 'convert') {
        const key = previewCacheKey(file, size, mtimeMs);
        const url = stills.get(key);
        if (url) return { thumb: url, thumbIcon: icon };
        enqueue(file, key);
      }
      return { thumb: icon, thumbIcon: icon };
    },
    cancel() {
      for (const job of queue) known.delete(job.key);
      if (current) known.delete(current.key);
      queue.length = 0;
      queued = 0;
      if (announce) clearTimeout(announce);
      announce = undefined;
      controller?.abort();
      controller = undefined;
    },
  };
}
