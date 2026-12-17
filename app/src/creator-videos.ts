// Aperçus vidéo du Catalogue des créateurs. Une vidéo reste chez son créateur : la fiche en donne le lien direct https,
// la taille et le SHA-256. La borne la prend une fois (jamais plus de sa taille annoncée), la compare à son empreinte,
// vérifie que c'est bien un mp4 ou un webm court, et ne la garde qu'à cette condition, sous le nom de son empreinte :
// un fichier présent est donc un fichier vérifié. Tant qu'elle n'est pas là, ou si elle est refusée, l'affiche (une image
// fixe de la galerie) reste à l'écran et rien ne casse.
//
// Le créateur passe par `probe` : la même lecture, qui rend la taille, l'empreinte et la durée à mettre dans la fiche.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { createHash } from 'node:crypto';
import { catalogUrl, inspectVideo, needsBrowser, VIDEO_BYTES_MAX, VIDEO_SECONDS_MAX, writeFileAtomic, type WorkVideo } from '@cyberpinball/core';
import type { MediaThumb } from './library-medias';

const STALL_MS = 20_000;

export type VideoProblem = 'adresse' | 'reseau' | 'lourde' | 'format' | 'longue' | 'empreinte';

export type VideoRead = { ok: true; data: Buffer; sha256: string; seconds: number; container: 'mp4' | 'webm' } | { ok: false; why: VideoProblem };

export interface CreatorVideosHost {
  dataDir: string;
  /** Essai hors écran : où mènent vraiment les adresses inventées. */
  address?: (url: string) => string;
  fetch?: (url: string, init?: RequestInit) => Promise<Response>;
  /** Rend un fichier lisible par la fenêtre du menu, et son adresse (media-protocol.ts). */
  allow(file: string): void;
  url(file: string): string;
  redraw(): void;
  log(line: string): void;
  /** Faux pendant une partie : aucune vidéo n'est alors demandée. */
  idle?(): boolean;
}

export function createCreatorVideos(host: CreatorVideosHost) {
  const dir = path.join(host.dataDir, 'catalogue-videos');
  const failed = new Set<string>();
  const ready = new Map<string, string>();
  const wanted = new Set<string>();
  const queue: WorkVideo[] = [];
  let running = false;

  const fileOf = (sha: string, container: string) => path.join(dir, `${sha}.${container}`);

  /** Lit une adresse : taille bornée, empreinte, vraie vidéo courte. `expected` : ce que la fiche annonce (rien à la première lecture du créateur). */
  async function read(url: string, expected?: { taille: number; sha256: string }): Promise<VideoRead> {
    if (!catalogUrl(url) || needsBrowser({ url, permission: 'telechargement' })) return { ok: false, why: 'adresse' };
    const limit = Math.min(expected?.taille ?? VIDEO_BYTES_MAX, VIDEO_BYTES_MAX);
    // Délai sans progrès, pas délai total : une connexion lente finit sa vidéo.
    const stalled = new AbortController();
    const timer = setTimeout(() => stalled.abort(), STALL_MS);
    try {
      const r = await (host.fetch ?? fetch)(host.address?.(url) ?? url, { signal: stalled.signal });
      if (!r.ok || !r.body) return { ok: false, why: 'reseau' };
      if (r.url && !host.address && !r.url.startsWith('https://')) return { ok: false, why: 'adresse' };
      const announced = Number(r.headers.get('content-length'));
      if (Number.isFinite(announced) && announced > limit) return { ok: false, why: 'lourde' };
      const chunks: Uint8Array[] = [];
      let size = 0;
      for await (const chunk of r.body as unknown as AsyncIterable<Uint8Array>) {
        timer.refresh();
        size += chunk.length;
        if (size > limit) return { ok: false, why: 'lourde' };
        chunks.push(chunk);
      }
      const data = Buffer.concat(chunks);
      const sha256 = createHash('sha256').update(data).digest('hex');
      if (expected && (data.length !== expected.taille || sha256 !== expected.sha256)) return { ok: false, why: 'empreinte' };
      const info = inspectVideo(data);
      if (!info) return { ok: false, why: 'format' };
      if (info.seconds > VIDEO_SECONDS_MAX + 0.5) return { ok: false, why: 'longue' };
      return { ok: true, data, sha256, seconds: info.seconds, container: info.container };
    } catch {
      return { ok: false, why: 'reseau' };
    } finally {
      clearTimeout(timer);
    }
  }

  /** Garde une vidéo vérifiée sous son empreinte et la rend lisible par la fenêtre du menu. */
  function keep(read: Extract<VideoRead, { ok: true }>): void {
    fs.mkdirSync(dir, { recursive: true });
    const file = fileOf(read.sha256, read.container);
    if (!fs.existsSync(file)) writeFileAtomic(file, read.data);
    host.allow(file);
    ready.set(read.sha256, host.url(file));
  }

  /** Une vidéo déjà sur le disque : relue et comparée à son empreinte, sans quoi elle est effacée. */
  async function known(video: WorkVideo): Promise<boolean> {
    for (const container of ['mp4', 'webm']) {
      const file = fileOf(video.sha256, container);
      if (!fs.existsSync(file)) continue;
      let data: Buffer;
      try {
        // lecture entière : copie de cache écrite par la borne, plafonnée à VIDEO_BYTES_MAX
        data = await fs.promises.readFile(file);
      } catch {
        continue;
      }
      if (data.length === video.taille && createHash('sha256').update(data).digest('hex') === video.sha256) {
        host.allow(file);
        ready.set(video.sha256, host.url(file));
        return true;
      }
      fs.rmSync(file, { force: true });
    }
    return false;
  }

  async function take(video: WorkVideo): Promise<void> {
    // Hors de la construction de l'écran.
    await new Promise((resolve) => setImmediate(resolve));
    if (await known(video)) return;
    const result = await read(video.url, { taille: video.taille, sha256: video.sha256 });
    if (!result.ok) throw new Error(result.why);
    keep(result);
  }

  function next(): void {
    if (running || !queue.length || host.idle?.() === false) return;
    const video = queue.shift()!;
    running = true;
    void take(video)
      .catch((error) => {
        failed.add(video.sha256);
        host.log(`Catalogue : vidéo d'aperçu refusée (${video.url}) : ${error instanceof Error ? error.message : String(error)}`); // i18n-ignore : journal
      })
      .finally(() => {
        running = false;
        wanted.delete(video.sha256);
        host.redraw();
        next();
      });
  }

  /**
   * L'aperçu d'une vidéo : la vidéo si elle est prête et vérifiée, sinon son affiche (`poster`, une image fixe), et la vidéo
   * est demandée ; l'écran se redessine à son arrivée. Refusée, elle n'est plus demandée : l'affiche reste.
   */
  function thumb(video: WorkVideo, poster: MediaThumb): MediaThumb {
    const url = ready.get(video.sha256);
    if (url) return { kind: 'video', url, rotation: 0, whenVisible: true, ...(poster.kind === 'image' && poster.url ? { poster: poster.url } : {}) };
    if (!failed.has(video.sha256) && !wanted.has(video.sha256)) {
      wanted.add(video.sha256);
      queue.push(video);
    }
    next();
    return poster;
  }

  /** Le créateur donne un lien : la fiche aura sa taille, son empreinte et sa durée ; la vidéo vérifiée est gardée pour l'aperçu. */
  async function probe(url: string): Promise<{ ok: true; url: string; taille: number; sha256: string; duree: number } | { ok: false; why: VideoProblem }> {
    const checked = catalogUrl(url);
    if (!checked) return { ok: false, why: 'adresse' };
    const result = await read(checked);
    if (!result.ok) return result;
    keep(result);
    return { ok: true, url: checked, taille: result.data.length, sha256: result.sha256, duree: Math.round(result.seconds * 10) / 10 };
  }

  return { thumb, probe };
}

export type CreatorVideos = ReturnType<typeof createCreatorVideos>;
