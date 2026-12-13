import * as fs from 'node:fs';
import * as path from 'node:path';
import { fetchResumable, renameWithRetry, ResumableError, t } from '@cyberpinball/core';
import { sha256OfFile } from './fsutil';
import type { Component } from './manifest';
import { archiveName, downloadUrls } from './mirrors';

export type Progress = (received: number, total: number) => void;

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
