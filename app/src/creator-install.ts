// Installer une création du Catalogue : chaque partie arrive dans <données>\catalogue-recu\<création>, puis
// n'est acceptée que si sa taille et son empreinte sont celles de la fiche signée par l'équipe. Une partie
// est téléchargée à son adresse, ou choisie par le joueur quand son site ne s'automatise pas. L'installation
// elle-même passe par le plan d'ajout habituel (library.ts).

import * as fs from 'node:fs';
import * as path from 'node:path';
import { fetchResumable, inspectWorkFile, renameWithRetry, ResumableError, type DownloadManager, type WorkFileRefusal, type Unpack, type WorkPart } from '@cyberpinball/core';

export type PartResult = { ok: true; file: string } | { ok: false; why: 'network' | 'hash' | 'cancelled' | WorkFileRefusal };

export interface CreatorInstallOptions {
  dataDir: string;
  unpack: Unpack;
  /** La file « Téléchargements » : chaque partie prise à son adresse y est suivie. */
  downloads?(): Pick<DownloadManager, 'track'> | undefined;
  /** Essais : les adresses inventées des fiches mènent à un serveur du poste. */
  address?(url: string): string;
  fetch?: typeof fetch;
  log(line: string): void;
}

export function createCreatorInstall(opts: CreatorInstallOptions) {
  const root = path.join(opts.dataDir, 'catalogue-recu');
  const folder = (work: string) => path.join(root, work.replace(/[^A-Za-z0-9_-]/g, '_'));
  const place = (work: string, part: WorkPart) => path.join(folder(work), path.basename(part.nom));

  /** Le fichier est-il celui de la fiche, et rien d'interdit ? Refusé, il est effacé. */
  async function check(file: string, part: WorkPart): Promise<PartResult> {
    const found = await inspectWorkFile(file, opts.unpack, path.join(root, 'controle'));
    const why = found.sha256 !== part.sha256 || found.taille !== part.taille ? 'hash' : found.refus?.why;
    if (!why) return { ok: true, file };
    fs.rmSync(file, { force: true });
    opts.log(`Catalogue : « ${part.nom} » refusé (${why}).`); // i18n-ignore : journal
    return { ok: false, why };
  }

  /** La partie déjà reçue et encore bonne ; sinon undefined. */
  async function received(work: string, part: WorkPart): Promise<string | undefined> {
    const file = place(work, part);
    if (!fs.existsSync(file)) return undefined;
    const r = await check(file, part);
    return r.ok ? r.file : undefined;
  }

  async function download(work: string, part: WorkPart, onData?: (received: number) => void, signal?: AbortSignal): Promise<PartResult> {
    const file = place(work, part);
    const done = await received(work, part);
    if (done) return { ok: true, file: done };
    const partial = `${file}.part`;
    const job = opts.downloads?.()?.track({
      id: `creation-${path.basename(folder(work))}-${part.sha256.slice(0, 12)}`,
      kind: 'creation',
      title: part.nom,
      source: { kind: 'http', label: new URL(part.url).hostname },
      files: [{ ref: part.url, name: part.nom, bytes: part.taille, part: partial, dest: file }],
      back: { screen: 'downloads' },
      resumable: true,
    });
    // Arrêté depuis l'écran d'installation ou depuis le gestionnaire.
    const stop = [signal, job?.signal].filter((s): s is AbortSignal => !!s);
    const stopped = stop.length ? AbortSignal.any(stop) : undefined;
    try {
      await fetchResumable({ url: opts.address?.(part.url) ?? part.url, part: partial, size: part.taille, fetch: opts.fetch, signal: stopped, onData: (got) => {
        // Un site qui envoie plus que prévu n'envoie pas le fichier annoncé.
        if (got > part.taille) throw new ResumableError('taille', 'size', false); // i18n-ignore : interne
        job?.progress(got, part.taille);
        onData?.(got);
      } });
    } catch (error) {
      if (stopped?.aborted) {
        if (signal?.aborted) job?.cancel();
        return { ok: false, why: 'cancelled' };
      }
      opts.log(`Catalogue : « ${part.nom} » pas téléchargé (${(error as Error).message}).`); // i18n-ignore : journal
      if ((error as ResumableError).reason === 'size') {
        fs.rmSync(partial, { force: true });
        job?.fail('size');
        return { ok: false, why: 'hash' };
      }
      job?.fail('network');
      return { ok: false, why: 'network' };
    }
    renameWithRetry(partial, file);
    const result = await check(file, part);
    if (result.ok) job?.done([{ index: 0, file }]);
    else job?.fail('size');
    return result;
  }

  /** Le fichier que le joueur a téléchargé lui-même : copié (le sien reste à sa place), puis vérifié. */
  async function take(work: string, part: WorkPart, source: string): Promise<PartResult> {
    const file = place(work, part);
    await fs.promises.mkdir(path.dirname(file), { recursive: true });
    await fs.promises.copyFile(source, file);
    return check(file, part);
  }

  return { received, download, take };
}

export type CreatorInstall = ReturnType<typeof createCreatorInstall>;
