import * as fs from 'node:fs';
import * as path from 'node:path';
import { fetchResumable, renameWithRetry, ResumableError, t } from '@cyberpinball/core';
import { sha256OfFile } from './fsutil';
import type { Component } from './manifest';
import { archiveName, downloadUrls } from './mirrors';
import { resolveSeries, seriesCacheFile, SeriesError } from './series';

export type Progress = (received: number, total: number) => void;

export interface AcquiredComponent {
  /** L'archive vérifiée, dans downloads/. */
  file: string;
  /** Le composant dont elle est l'archive : celui demandé, ou la version voisine que la porte a prise (`resolvedFrom`). */
  component: Component;
}

/**
 * downloadComponent, puis, si aucune adresse connue (officielle, copie de secours) ne donne la bonne archive et que le
 * manifeste décrit une série (series.ts), la porte qui s'adapte : la release la plus récente de la série qui a le
 * bon fichier, avec l'empreinte que GitHub publie. L'archive d'une version voisine n'est jamais installée sans
 * cette empreinte. Chaque raison d'échec est dite, celles des adresses connues d'abord.
 */
export async function acquireComponent(
  component: Component,
  downloadsDir: string,
  onProgress?: Progress,
  opts: { fetchImpl?: typeof fetch } = {},
): Promise<AcquiredComponent> {
  try {
    return { file: await downloadComponent(component, downloadsDir, onProgress, opts.fetchImpl), component };
  } catch (known) {
    if (!component.series) throw known;
    const failures: string[] = [(known as Error).message];
    let candidates: Component[];
    try {
      candidates = await resolveSeries(component, { ...(opts.fetchImpl ? { fetchImpl: opts.fetchImpl } : {}), cacheFile: seriesCacheFile(downloadsDir) });
    } catch (error) {
      failures.push(error instanceof SeriesError ? error.message : (error as Error).message);
      throw new Error([...new Set(failures)].join('\n'));
    }
    for (const candidate of candidates) {
      // L'adresse déjà essayée ne se redemande pas : c'est la même archive.
      if (candidate.url === component.url) continue;
      try {
        // La raison de l'échec de l'adresse connue est dite : sans elle, un antivirus qui retient l'archive (25/12/2026 : Defender retient la 7328 Legacy_BGFX) passe pour une version « introuvable ».
        console.log(`Composants : ${component.name} ${component.version} introuvable (${failures[0]?.split('\n')[0] ?? 'raison inconnue'}), version voisine ${candidate.version}.`); // i18n-ignore : journal
        return { file: await downloadComponent(candidate, downloadsDir, onProgress, opts.fetchImpl), component: candidate };
      } catch (error) {
        failures.push((error as Error).message);
      }
    }
    throw new Error([...new Set(failures)].join('\n'));
  }
}

/**
 * Télécharge l'archive d'un composant dans downloads/, ou réutilise celle qui y
 * est déjà si son empreinte est bonne. Une archive dont l'empreinte ne
 * correspond pas au manifeste est supprimée, jamais installée. Une adresse qui ne
 * donne pas la bonne archive (retirée, injoignable, fichier différent) passe la main
 * à la suivante (mirrors.ts).
 */
export async function downloadComponent(component: Component, downloadsDir: string, onProgress?: Progress, fetchImpl?: typeof fetch): Promise<string> {
  fs.mkdirSync(downloadsDir, { recursive: true });
  const file = path.join(downloadsDir, archiveName(component));

  if (fs.existsSync(file) && (await sha256OfFile(file)) === component.sha256) return file;

  // Reçu sous « .part », repris là où il s'était arrêté après une coupure (resumable.ts de @cyberpinball/core).
  // Les adresses donnent le même fichier : le début reçu de l'une se complète par l'autre, l'empreinte tranche.
  const part = `${file}.part`;
  const failures: Error[] = [];
  for (const url of downloadUrls(component)) {
    try {
      await fetchResumable({ url, part, ...(component.size ? { size: component.size } : {}), ...(fetchImpl ? { fetch: fetchImpl } : {}), onData: (received, total) => onProgress?.(received, total ?? component.size) });
    } catch (error) {
      const http = error instanceof ResumableError && error.reason === 'http';
      failures.push(http ? new Error(t('Téléchargement impossible (HTTP {status}) : {url}', { status: error.status ?? 0, url })) : (error as Error));
      continue;
    }
    const actual = await sha256OfFile(part);
    if (actual === component.sha256) {
      renameWithRetry(part, file);
      return file;
    }
    fs.rmSync(part);
    failures.push(new Error(t('Empreinte SHA-256 incorrecte pour {name} : attendu {expected}, obtenu {actual}. Fichier supprimé.', { name: component.name, expected: component.sha256, actual })));
  }
  // Chaque adresse a sa raison : toutes dites, une fois chacune (hors ligne, elles donnent la même).
  throw new Error([...new Set(failures.map((e) => e.message))].join('\n'));
}
