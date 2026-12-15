// Aperçus des créations du Catalogue des créateurs, montrés dans l'appli : la fenêtre du menu ne lit
// que les fichiers par cyber-media: (CSP), l'image est donc prise une fois à son adresse, contrôlée
// (https, taille, vraie image), gardée dans les données et servie de là.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { createHash } from 'node:crypto';
import { catalogUrl, needsBrowser, t, writeFileAtomic } from '@cyberpinball/core';
import type { MediaThumb } from './library-medias';

export const PREVIEW_MAX = 8 * 1024 * 1024;
const PARALLEL = 3;
const STALL_MS = 20_000;

/** L'extension d'après les premiers octets ; rien d'autre qu'une image (jamais de SVG, qui porte du script). */
function imageExt(data: Buffer): string | undefined {
  if (data.subarray(0, 4).toString('latin1') === '\x89PNG') return 'png';
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'jpg';
  if (data.subarray(0, 4).toString('latin1') === 'GIF8') return 'gif';
  if (data.subarray(0, 4).toString('latin1') === 'RIFF' && data.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  return undefined;
}

export interface CreatorPreviewsHost {
  dataDir: string;
  /** Essai hors écran : où mènent vraiment les adresses inventées. */
  address?: (url: string) => string;
  fetch?: (url: string, init?: RequestInit) => Promise<Response>;
  /** Rend un fichier lisible par la fenêtre du menu, et son adresse (media-protocol.ts). */
  allow(file: string): void;
  url(file: string): string;
  redraw(): void;
  log(line: string): void;
}

export function createCreatorPreviews(host: CreatorPreviewsHost) {
  const dir = path.join(host.dataDir, 'catalogue-apercus');
  const failed = new Set<string>();
  /** Images prêtes : un écran se construit sans lire le disque (diagnostic des écrans). */
  const ready = new Map<string, MediaThumb>();
  const wanted = new Set<string>();
  const queue: string[] = [];
  let running = 0;

  const nameOf = (url: string) => createHash('sha256').update(url).digest('hex');
  const cached = (url: string) => ['png', 'jpg', 'webp', 'gif'].map((ext) => path.join(dir, `${nameOf(url)}.${ext}`)).find((file) => fs.existsSync(file));

  function keep(url: string, file: string): void {
    host.allow(file);
    ready.set(url, { kind: 'image', url: host.url(file), rotation: 0 });
  }

  async function take(url: string): Promise<void> {
    // Hors de la construction de l'écran.
    await new Promise((resolve) => setImmediate(resolve));
    const known = cached(url);
    if (known) return keep(url, known);
    // Délai sans progrès, pas délai total : une connexion lente finit son image.
    const stalled = new AbortController();
    const timer = setTimeout(() => stalled.abort(), STALL_MS);
    try {
      await read(url, stalled.signal, () => timer.refresh());
    } finally {
      clearTimeout(timer);
    }
  }

  async function read(url: string, signal: AbortSignal, progress: () => void): Promise<void> {
    const r = await (host.fetch ?? fetch)(host.address?.(url) ?? url, { signal });
    if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`); // i18n-ignore : journal
    if (r.url && !host.address && !r.url.startsWith('https://')) throw new Error('redirection hors https'); // i18n-ignore : journal
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of r.body as unknown as AsyncIterable<Uint8Array>) {
      progress();
      size += chunk.length;
      if (size > PREVIEW_MAX) throw new Error('image trop lourde'); // i18n-ignore : journal
      chunks.push(chunk);
    }
    const data = Buffer.concat(chunks);
    const ext = imageExt(data);
    if (!ext) throw new Error('pas une image'); // i18n-ignore : journal
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${nameOf(url)}.${ext}`);
    writeFileAtomic(file, data);
    keep(url, file);
  }

  function next(): void {
    while (running < PARALLEL && queue.length) {
      const url = queue.shift()!;
      running++;
      void take(url)
        .catch((error) => {
          failed.add(url);
          host.log(`Catalogue : aperçu illisible (${url}) : ${error instanceof Error ? error.message : String(error)}`); // i18n-ignore : journal
        })
        .finally(() => {
          running--;
          wanted.delete(url);
          host.redraw();
          next();
        });
    }
  }

  const words = (text: string, pending?: boolean): MediaThumb => ({ kind: 'fallback', rotation: 0, text, ...(pending ? { pending } : {}) });

  /** L'aperçu d'une adresse : l'image si elle est là, sinon elle est demandée et l'écran se redessine à son arrivée. */
  function thumb(url: string): MediaThumb {
    // Un site qui interdit l'automatisation n'est pas interrogé, même pour une image.
    if (!catalogUrl(url) || needsBrowser({ url, permission: 'telechargement' }) || failed.has(url)) return words(t('Aperçu indisponible'));
    const image = ready.get(url);
    if (image) return image;
    if (!wanted.has(url)) {
      wanted.add(url);
      queue.push(url);
      next();
    }
    return words(t('Chargement de l’aperçu…'), true);
  }

  return { thumb };
}

export type CreatorPreviews = ReturnType<typeof createCreatorPreviews>;
