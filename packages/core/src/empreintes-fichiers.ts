// Empreintes SHA-256 des fichiers de tables, gardées par chemin, taille et date de modification : un fichier inchangé ne se
// relit jamais. Un seul cache par fichier de cache dans le processus (filePrints), partagé par ceux qui en ont besoin : la
// version stricte des tables des parties en ligne (app/src/live-game.ts) et la liste des tables installées des
// statistiques (statistiques-tables.ts). Les clés restent celles d'avant ce module, pour garder ce qui est déjà calculé.

import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';

export interface FilePrints {
  /**
   * L'empreinte du fichier : celle gardée s'il n'a changé ni de taille ni de date, sinon calculée par `compute` (par défaut
   * sha256OfFileStream) puis gardée. undefined : fichier absent ou illisible, ou calcul abandonné (rien n'est gardé).
   */
  of(file: string, compute?: (file: string) => Promise<string | undefined>): Promise<string | undefined>;
}

/** Clé d'un fichier dans le cache : chemin en minuscules, taille, date de modification arrondie à la milliseconde. */
export function filePrintKey(file: string, size: number, mtimeMs: number): string {
  return `${file.toLowerCase()}|${size}|${Math.round(mtimeMs)}`;
}

/** SHA-256 d'un fichier lu en flux, par blocs de 1 Mio. */
export async function sha256OfFileStream(file: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(file, { highWaterMark: 1 << 20 }) as AsyncIterable<Buffer>) hash.update(chunk);
  return hash.digest('hex');
}

export interface GentleHashOptions {
  /** Vrai : le calcul s'arrête aussitôt (une partie commence) ; rien n'est gardé, il reprendra plus tard. */
  busy?: () => boolean;
  /** Pause entre deux blocs de 1 Mio : le disque et le processeur restent au front-end. */
  pauseMs?: number;
}

/** SHA-256 d'un fichier, lu doucement et abandonné dès que `busy` le demande ; undefined : abandonné ou illisible. */
export async function sha256Gently(file: string, opts: GentleHashOptions = {}): Promise<string | undefined> {
  const hash = createHash('sha256');
  try {
    for await (const chunk of fs.createReadStream(file, { highWaterMark: 1 << 20 }) as AsyncIterable<Buffer>) {
      if (opts.busy?.()) return undefined;
      hash.update(chunk);
      if (opts.pauseMs) await new Promise((resolve) => setTimeout(resolve, opts.pauseMs));
    }
  } catch {
    return undefined;
  }
  return opts.busy?.() ? undefined : hash.digest('hex');
}

const caches = new Map<string, FilePrints>();

/** Le cache d'empreintes gardé dans `cacheFile` : un seul par fichier dans le processus, sans quoi deux copies s'écraseraient. */
export function filePrints(cacheFile: string): FilePrints {
  const id = path.resolve(cacheFile).toLowerCase();
  let prints = caches.get(id);
  if (!prints) {
    prints = createFilePrints(cacheFile);
    caches.set(id, prints);
  }
  return prints;
}

const SHA256_HEX = /^[0-9a-f]{64}$/;

function createFilePrints(cacheFile: string): FilePrints {
  let cache: Record<string, string> | undefined;
  const running = new Map<string, Promise<string | undefined>>();
  const load = () => {
    if (cache) return cache;
    try {
      const raw = JSON.parse(fs.readFileSync(cacheFile, 'utf8')) as unknown;
      cache = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, string>) : {};
    } catch {
      cache = {};
    }
    return cache;
  };
  return {
    async of(file, compute = sha256OfFileStream) {
      let stat: fs.Stats;
      try {
        stat = await fs.promises.stat(file);
      } catch {
        return undefined;
      }
      const key = filePrintKey(file, stat.size, stat.mtimeMs);
      const known = load()[key];
      if (typeof known === 'string' && SHA256_HEX.test(known)) return known;
      const already = running.get(key);
      if (already) return already;
      const work = (async () => {
        try {
          const value = await compute(file);
          if (value === undefined || !SHA256_HEX.test(value)) return undefined;
          const all = load();
          // Une seule empreinte par fichier : l'ancienne (autre taille ou date) s'en va.
          const prefix = `${file.toLowerCase()}|`;
          for (const k of Object.keys(all)) if (k.startsWith(prefix)) delete all[k];
          all[key] = value;
          fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
          writeFileAtomic(cacheFile, JSON.stringify(all, null, 1) + '\n');
          return value;
        } catch {
          return undefined;
        } finally {
          running.delete(key);
        }
      })();
      running.set(key, work);
      return work;
    },
  };
}
