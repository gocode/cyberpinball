// Catalogue des créateurs : reconnaître les fichiers par leur empreinte, sans que le joueur ait à choisir.
//
// 1. Fichiers reçus : une partie à source « Page » se télécharge dans le navigateur du joueur. Tant qu'une
//    installation l'attend, le dossier Téléchargements de Windows est surveillé (downloads-watch.ts) ; un fichier
//    fini n'est lu que si sa taille est celle d'une partie attendue, puis comparé à son SHA-256. Jamais en partie,
//    jamais au-delà de 30 minutes.
// 2. Fichiers déjà installés (1 bis) : à la même empreinte, à l'endroit où l'installation les aurait mis, une
//    partie est « déjà installée » ; au même nom mais à une autre empreinte, c'est une « version différente ».
//    Les empreintes sont mémorisées (chemin, taille, date de modification) : un gros fichier n'est relu que s'il a changé.
//
// Seuls les fichiers rangés tels quels sont reconnus (table, fronton, point de vue, médias) : le contenu d'une
// archive dépaquetée (PuP-Pack, sons, couleurs) n'a pas l'empreinte de l'archive.

import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { isTableKind, mediaTargetName, mediaTypeOfKind, readJsonFile, tableBaseName, writeFileAtomic, type WorkPart, type WorkSheet } from '@cyberpinball/core';
import { watchDownloads } from './downloads-watch';

export const FINGERPRINTS_FILE = 'catalogue-empreintes.json';
/** Une attente de fichier s'arrête d'elle-même après ce délai. */
export const WATCH_MAX_MS = 30 * 60_000;
const CACHE_MAX = 3000;

interface CacheEntry {
  size: number;
  mtime: number;
  sha256: string;
}

/** SHA-256 d'un fichier, lu par morceaux sans bloquer l'application. */
export function hashFileAsync(file: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    fs.createReadStream(file)
      .on('data', (chunk) => hash.update(chunk))
      .on('error', reject)
      .on('end', () => resolve(hash.digest('hex')));
  });
}

export interface Fingerprints {
  /** L'empreinte du fichier, relue seulement s'il a changé de taille ou de date ; undefined si illisible. */
  of(file: string): Promise<string | undefined>;
  /** Combien de fichiers ont vraiment été lus (essais). */
  readonly reads: number;
  /** Écrit le cache sur le disque, s'il a changé. */
  flush(): void;
}

/** Le cache est dans `file` (JSON) ; sans fichier, il ne vit qu'en mémoire. */
export function createFingerprints(file?: string): Fingerprints {
  const cache = new Map<string, CacheEntry>();
  let dirty = false;
  let reads = 0;
  if (file) {
    let raw: unknown;
    try {
      raw = readJsonFile(file);
    } catch {
      raw = undefined; // pas encore de cache, ou abîmé : il se refera
    }
    if (raw && typeof raw === 'object') {
      for (const [key, e] of Object.entries(raw as Record<string, CacheEntry>)) {
        if (e && Number.isFinite(e.size) && Number.isFinite(e.mtime) && typeof e.sha256 === 'string') cache.set(key, e);
      }
    }
  }
  return {
    get reads() {
      return reads;
    },
    async of(target) {
      let stat: fs.Stats;
      try {
        stat = await fs.promises.stat(target);
        if (!stat.isFile()) return undefined;
      } catch {
        return undefined;
      }
      const key = path.resolve(target).toLowerCase();
      const known = cache.get(key);
      const mtime = Math.floor(stat.mtimeMs);
      if (known && known.size === stat.size && known.mtime === mtime) return known.sha256;
      let sha256: string;
      try {
        sha256 = await hashFileAsync(target);
        reads++;
      } catch {
        return undefined;
      }
      cache.delete(key);
      cache.set(key, { size: stat.size, mtime, sha256 });
      dirty = true;
      return sha256;
    },
    flush() {
      if (!file || !dirty) return;
      dirty = false;
      // Les plus anciens partent d'abord (l'ordre d'insertion est celui de la dernière lecture).
      const kept = [...cache.entries()].slice(-CACHE_MAX);
      try {
        writeFileAtomic(file, JSON.stringify(Object.fromEntries(kept)));
      } catch {
        dirty = true; // disque plein ou verrouillé : le cache est un confort, il se réécrira
      }
    },
  };
}

export type Presence = 'same' | 'other';

/** Où l'installation range un fichier tel quel pour la table `table` ; vide pour ce qui n'est pas reconnaissable. */
export function placesOf(part: Pick<WorkPart, 'sorte' | 'nom'>, table: string): { files: string[]; byName: boolean } {
  const dir = path.dirname(table);
  const base = tableBaseName(table);
  const ext = path.extname(part.nom);
  if (part.sorte === 'b2s' || part.sorte === 'pov') {
    const own = `.${part.sorte === 'b2s' ? 'directb2s' : 'pov'}`;
    return { files: [...new Set([path.join(dir, `${base}${own}`), path.join(dir, part.nom)])], byName: true };
  }
  const media = mediaTypeOfKind(part.sorte);
  if (media && ext) {
    // Le nom du dossier de la table d'abord, comme mediaFileName, puis celui du fichier.
    const names = [...new Set([path.basename(dir), base])];
    return { files: names.map((name) => path.join(dir, 'medias', mediaTargetName(name, media, ext))), byName: false };
  }
  return { files: [], byName: false };
}

const cleanName = (file: string): string => path.basename(file).toLowerCase().replace(/^\d{6,}_/, '');

/** Le fichier reçu porte le nom de la partie, au « (1) » près que le navigateur ajoute à un second téléchargement. */
const sameName = (file: string, name: string): boolean => cleanName(file).replace(/ \(\d+\)(?=\.[^.]*$|$)/, '') === name.toLowerCase();

export interface Found {
  presence: Presence;
  /** Où le fichier se trouve (sa table, pour une partie qui la porte). */
  file: string;
}

/**
 * Parmi les tables du joueur, celle qui est ce fichier (même empreinte) ou qui porte son nom. La taille se
 * compare avant toute lecture : un fichier d'une autre taille n'est jamais relu.
 */
async function findTable(part: WorkPart, tables: string[], prints: Fingerprints): Promise<Found | undefined> {
  let other: string | undefined;
  for (const file of tables) {
    let size: number;
    try {
      size = (await fs.promises.stat(file)).size;
    } catch {
      continue;
    }
    if (size === part.taille && (await prints.of(file)) === part.sha256) return { presence: 'same', file };
    if (!other && cleanName(file) === cleanName(part.nom)) other = file;
  }
  return other ? { presence: 'other', file: other } : undefined;
}

/**
 * Ce qui est déjà chez le joueur, partie par partie (indice dans la fiche). `tables` : toutes les tables du
 * joueur ; `targets` : celles que la création complète (inutile quand elle apporte sa table).
 */
export async function recognizeInstalled(sheet: WorkSheet, tables: string[], targets: string[], prints: Fingerprints): Promise<Map<number, Found>> {
  const found = new Map<number, Found>();
  let to = targets;
  for (const [i, part] of sheet.parties.entries()) {
    if (!isTableKind(part.sorte)) continue;
    const table = await findTable(part, tables, prints);
    if (table) found.set(i, table);
    // La création apporte sa table : ses autres parties vont avec elle, si elle est déjà là.
    if (table?.presence === 'same') to = [table.file];
  }
  const own = sheet.parties.some((p) => isTableKind(p.sorte));
  for (const [i, part] of sheet.parties.entries()) {
    if (isTableKind(part.sorte)) continue;
    if (own && to === targets) continue; // sa table n'est pas là : rien de rangé pour elle
    let different: string | undefined;
    for (const table of to) {
      const places = placesOf(part, table);
      for (const place of places.files) {
        let size: number;
        try {
          size = (await fs.promises.stat(place)).size;
        } catch {
          continue;
        }
        if (size === part.taille && (await prints.of(place)) === part.sha256) {
          found.set(i, { presence: 'same', file: place });
          break;
        }
        // Un média choisi par le joueur n'est pas une autre version de celui-ci : seuls les fichiers nommés d'après la table le sont.
        if (places.byName) different ??= place;
      }
      if (found.get(i)?.presence === 'same') break;
    }
    if (!found.has(i) && different) found.set(i, { presence: 'other', file: different });
  }
  prints.flush();
  return found;
}

export interface DownloadsAwaiter {
  stop(): void;
}

export interface AwaitOptions {
  /** Le dossier Téléchargements de Windows (app.getPath('downloads')). */
  dir: string;
  /** Les parties qu'on attend encore, à chaque arrivée (l'indice est celui de la fiche). */
  wanted(): { key: number; part: WorkPart }[];
  /** Un fichier fini qui est bien celui d'une partie attendue. */
  found(key: number, file: string): void;
  /** Un fichier arrivé qui a la taille d'une partie attendue mais pas son empreinte, ou son nom mais pas sa taille : refusé, jamais installé. */
  refused?(key: number, file: string): void;
  /** Faux en partie : l'attente s'arrête. */
  allowed(): boolean;
  prints: Fingerprints;
  /** Essais : l'espion de dossier. */
  watch?: typeof watchDownloads;
  settleMs?: number;
  maxMs?: number;
}

/** Surveille Téléchargements jusqu'à ce que `wanted()` soit vide, `stop()`, une partie lancée ou le délai. */
export function awaitDownloads(opts: AwaitOptions): DownloadsAwaiter {
  let stopped = false;
  let watcher: { stop(): void } | undefined;
  const timer = setTimeout(() => stop(), opts.maxMs ?? WATCH_MAX_MS);
  timer.unref?.();
  function stop(): void {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    watcher?.stop();
  }
  async function arrived(file: string): Promise<void> {
    if (stopped) return;
    if (!opts.allowed()) return stop();
    let size: number;
    try {
      const stat = await fs.promises.stat(file);
      if (!stat.isFile()) return;
      size = stat.size;
    } catch {
      return;
    }
    // La taille d'abord : un fichier qui n'a la taille d'aucune partie attendue n'est jamais lu.
    const sized = opts.wanted().filter((w) => w.part.taille === size);
    if (!sized.length) {
      // Mais un fichier qui porte le nom d'une partie attendue sans en avoir la taille est le mauvais : le dire au joueur, sans le lire.
      const named = opts.wanted().find((w) => sameName(file, w.part.nom));
      if (named) opts.refused?.(named.key, file);
      return;
    }
    const sha = await opts.prints.of(file);
    if (stopped || !sha) return;
    const hit = opts.wanted().find((w) => w.part.taille === size && w.part.sha256 === sha);
    if (!hit) {
      // La bonne taille et un autre contenu : ce n'est pas le fichier publié.
      opts.refused?.(sized[0]!.key, file);
      return;
    }
    opts.found(hit.key, file);
    opts.prints.flush();
    if (!opts.wanted().length) stop();
  }
  watcher = (opts.watch ?? watchDownloads)({ dir: opts.dir, ...(opts.settleMs !== undefined ? { settleMs: opts.settleMs } : {}), arrived: (file) => void arrived(file) });
  return { stop };
}

export interface CreatorRecognitionOptions {
  dataDir: string;
  /** Le dossier Téléchargements de Windows. */
  downloadsDir(): string;
  /** Faux en partie (ou pendant son chargement) : aucun fichier n'est alors lu. */
  canWatch(): boolean;
  watch?: typeof watchDownloads;
  settleMs?: number;
}

export function createCreatorRecognition(opts: CreatorRecognitionOptions) {
  const prints = createFingerprints(path.join(opts.dataDir, FINGERPRINTS_FILE));
  return {
    prints,
    /** Ce que le joueur a déjà : voir recognizeInstalled. */
    installed: (sheet: WorkSheet, tables: string[], targets: string[]) => recognizeInstalled(sheet, tables, targets, prints),
    /** Attend, dans Téléchargements, les parties que le joueur prend sur leur page. */
    receive: (wanted: AwaitOptions['wanted'], found: AwaitOptions['found'], refused?: AwaitOptions['refused']): DownloadsAwaiter =>
      awaitDownloads({ dir: opts.downloadsDir(), wanted, found, ...(refused ? { refused } : {}), allowed: opts.canWatch, prints, ...(opts.watch ? { watch: opts.watch } : {}), ...(opts.settleMs !== undefined ? { settleMs: opts.settleMs } : {}) }),
  };
}

export type CreatorRecognition = ReturnType<typeof createCreatorRecognition>;
