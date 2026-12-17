// Les images de galerie du Catalogue des créateurs, montrées dans l'appli. Le service les garde (elles ne sont
// lisibles que par un PC invité) : chacune est lue une seule fois, par son identifiant (immuable), puis gardée
// dans les données et servie de là par cyber-media: (CSP de la fenêtre du menu). Une image que le créateur vient
// de préparer entre directement dans ce cache : son écran ne la redemande pas au service.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { GALLERY_ID, t, writeFileAtomic } from '@cyberpinball/core';
import type { CatalogResult } from './creator-catalog';
import type { MediaThumb } from './library-medias';

const PARALLEL = 3;
const RETRY_MS = 60_000;
/** L'image entière ou sa miniature. */
export type GalleryView = 'g' | 'm';

export interface CreatorGalleryImagesHost {
  dataDir: string;
  /** Lit une image au service (creator-catalog.ts). */
  read(id: string, view: GalleryView): Promise<CatalogResult<{ bytes: Buffer; type: string }>>;
  /** Rend un fichier lisible par la fenêtre du menu, et son adresse (media-protocol.ts). */
  allow(file: string): void;
  url(file: string): string;
  redraw(): void;
  log(line: string): void;
}

export function createCreatorGalleryImages(host: CreatorGalleryImagesHost) {
  const dir = path.join(host.dataDir, 'catalogue-galerie');
  const ready = new Map<string, MediaThumb>();
  /** Une image qui n'a pas pu être lue : pour toujours si le service la refuse, une minute si il était injoignable (sans quoi chaque redessin la redemanderait). */
  const failed = new Map<string, number>();
  const wanted = new Set<string>();
  const queue: Array<{ id: string; view: GalleryView }> = [];
  let running = 0;

  const key = (id: string, view: GalleryView) => `${id}.${view}`;
  const fileOf = (id: string, view: GalleryView, ext: string) => path.join(dir, `${key(id, view)}.${ext}`);
  const cached = (id: string, view: GalleryView) => ['jpg', 'png', 'gif', 'webp'].map((ext) => fileOf(id, view, ext)).find((file) => fs.existsSync(file));

  function show(id: string, view: GalleryView, file: string): void {
    host.allow(file);
    ready.set(key(id, view), { kind: 'image', url: host.url(file), rotation: 0 });
  }

  /** Garde une image déjà en main (juste préparée par le créateur, ou reçue). */
  function keep(id: string, view: GalleryView, data: Buffer, type: 'jpeg' | 'png' | 'gif' | 'webp'): void {
    if (!GALLERY_ID.test(id)) return;
    fs.mkdirSync(dir, { recursive: true });
    const file = fileOf(id, view, type === 'jpeg' ? 'jpg' : type);
    writeFileAtomic(file, data);
    show(id, view, file);
  }

  async function take(id: string, view: GalleryView): Promise<void> {
    // Hors de la construction de l'écran.
    await new Promise((resolve) => setImmediate(resolve));
    const known = cached(id, view);
    if (known) return show(id, view, known);
    const r = await host.read(id, view);
    if (!r.ok) throw new Error(r.why);
    keep(id, view, r.bytes, r.type === 'image/png' ? 'png' : r.type === 'image/gif' ? 'gif' : r.type === 'image/webp' ? 'webp' : 'jpeg');
  }

  function next(): void {
    while (running < PARALLEL && queue.length) {
      const item = queue.shift()!;
      running++;
      void take(item.id, item.view)
        .catch((error) => {
          // Hors ligne : on réessaiera au prochain écran ; une image refusée ou disparue n'est plus redemandée.
          failed.set(key(item.id, item.view), (error as Error).message === 'offline' ? Date.now() + RETRY_MS : Infinity);
          host.log(`Catalogue : image de galerie illisible (${item.id}) : ${error instanceof Error ? error.message : String(error)}`); // i18n-ignore : journal
        })
        .finally(() => {
          running--;
          wanted.delete(key(item.id, item.view));
          host.redraw();
          next();
        });
    }
  }

  const words = (text: string, pending?: boolean): MediaThumb => ({ kind: 'fallback', rotation: 0, text, ...(pending ? { pending } : {}) });

  /** L'image d'un identifiant : là si elle est lue, sinon demandée, et l'écran se redessine à son arrivée. */
  function thumb(id: string, view: GalleryView = 'g'): MediaThumb {
    if (!GALLERY_ID.test(id)) return words(t('Image indisponible'));
    const until = failed.get(key(id, view));
    if (until !== undefined) {
      if (until === Infinity) return words(t('Image indisponible'));
      if (Date.now() < until) return words(t('Image indisponible'));
      failed.delete(key(id, view));
    }
    const image = ready.get(key(id, view));
    if (image) return image;
    if (!wanted.has(key(id, view))) {
      wanted.add(key(id, view));
      queue.push({ id, view });
      next();
    }
    return words(t('Chargement de l’image…'), true);
  }

  return { thumb, keep };
}

export type CreatorGalleryImages = ReturnType<typeof createCreatorGalleryImages>;
