// La pastille « mise à jour d'UnSpike » (19/12/2026). Elle suit la convention des mises à jour de tables :
// une pastille rouge sur la roue dentée, sur Tables, sur « Ajouter une table », puis sur la ligne qui mène
// à la page d'UnSpike et sur son bouton « Mettre à jour UnSpike ». Ce fichier ne décide que du « faut-il ? ».
//
// - Tant que la version que Cyber Pinball installe est une bêta (1.3.0-beta.2), la pastille n'est que pour
//   le joueur qui en a besoin : une carte SD plus récente que son UnSpike, dans Téléchargements ou déjà
//   rangée, que la version prévue sait lire. Les autres n'ont aucune raison d'essayer une bêta.
// - Dès que la source est une version finale, tout UnSpike installé par Cyber Pinball et plus ancien l'a.
// - Le bouton de la page d'UnSpike reste visible dans les deux cas (c'est ainsi que l'essai se fait).

import * as fs from 'node:fs';
import * as path from 'node:path';

const yieldLoop = () => new Promise<void>((resolve) => setImmediate(resolve));

import { compareCardVersions, readZipEntries, unknownVersion, type SpikeCard } from '@cyberpinball/core';

/** « 1.3.0-beta.2 », « 1.4.0-rc.1 » : une version d'essai, pas une version finale. */
export const isPrerelease = (version: string): boolean => /-[a-z]/i.test(version);

/**
 * Compare deux versions d'UnSpike : « 1.3.0-beta.2 » vient avant « 1.3.0 » (compareCardVersions, fait pour des
 * numéros de cartes, les prendrait pour égales ou la bêta pour plus récente, et une bêta installée ne passerait
 * jamais à la finale).
 */
export function compareEngineVersions(a: string, b: string): number {
  const [coreA = '', preA] = a.split(/-(.+)/);
  const [coreB = '', preB] = b.split(/-(.+)/);
  const core = compareCardVersions(coreA, coreB);
  if (core) return core;
  if (!preA && !preB) return 0;
  if (!preA) return 1;
  if (!preB) return -1;
  const x = preA.split('.');
  const y = preB.split('.');
  for (let i = 0; i < Math.max(x.length, y.length); i += 1) {
    const p = x[i];
    const q = y[i];
    if (p === undefined) return -1;
    if (q === undefined) return 1;
    const n = Number(p);
    const m = Number(q);
    const d = Number.isInteger(n) && Number.isInteger(m) ? n - m : p < q ? -1 : p > q ? 1 : 0;
    if (d) return d;
  }
  return 0;
}

/**
 * Une carte SD de Stern plus récente que ce que connaît l'UnSpike installé, et que la version prévue
 * connaît : c'est la raison d'une mise à jour pour qui n'a pas besoin d'une bêta autrement. Seuls les noms
 * des fichiers (et le sommaire des zips) sont lus, jamais leur contenu.
 */
export function cardWaitingForUpdate(dirs: readonly string[], installed: readonly SpikeCard[], planned: readonly SpikeCard[]): SpikeCard | undefined {
  const names = new Set<string>();
  for (const dir of dirs) {
    let list: string[] = [];
    try {
      list = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const name of list) {
      try {
        if (/\.(raw|img)$/i.test(name)) names.add(name);
        else if (/\.zip$/i.test(name)) for (const entry of readZipEntries(path.join(dir, name)) ?? []) if (/\.(raw|img)$/i.test(entry.name)) names.add(entry.name);
      } catch {
        // fichier en cours d'écriture ou illisible : ignoré, revu au passage suivant
      }
    }
  }
  for (const name of names) {
    const unknown = unknownVersion(installed, name);
    if (!unknown?.newer) continue;
    const card = planned.find((c) => c.file.toLowerCase() === path.basename(name).toLowerCase());
    if (card) return card;
  }
  return undefined;
}

export interface UpdateBadgeInput {
  /** L'UnSpike est prêt, posé par Cyber Pinball (jamais celui du joueur) et plus ancien que la source. */
  installed: { origin: 'installe' | 'repris'; version: string } | undefined;
  /** La version que Cyber Pinball installe (UNSPIKE_SOURCE.version). */
  source: string;
  /** Ce que contiennent ses dossiers : appelé seulement pour une source en essai. */
  cardWaiting(): boolean;
}

/** La pastille : une mise à jour utile existe. Fausse pour l'UnSpike du joueur, que Cyber Pinball ne touche pas. */
export function updateBadge(input: UpdateBadgeInput): boolean {
  const { installed, source } = input;
  if (!installed || installed.origin !== 'installe') return false;
  if (compareEngineVersions(installed.version || '0', source) >= 0) return false;
  return isPrerelease(source) ? input.cardWaiting() : true;
}

/**
 * La même recherche que cardWaitingForUpdate, sans bloquer la boucle : les dossiers se lisent par fs.promises et la
 * boucle est rendue après chaque zip (le sommaire d'un zip de 8 Go, lu d'un trait, a pris 671 ms au démarrage de la
 * borne, le 21/12/2026). C'est celle de la pastille ; la version synchrone ne sert plus qu'aux essais.
 */
export async function cardWaitingForUpdateAsync(dirs: readonly string[], installed: readonly SpikeCard[], planned: readonly SpikeCard[]): Promise<SpikeCard | undefined> {
  const names = new Set<string>();
  for (const dir of dirs) {
    let list: string[] = [];
    try {
      list = await fs.promises.readdir(dir);
    } catch {
      continue;
    }
    for (const name of list) {
      try {
        if (/\.(raw|img)$/i.test(name)) names.add(name);
        else if (/\.zip$/i.test(name)) {
          await yieldLoop();
          for (const entry of readZipEntries(path.join(dir, name)) ?? []) if (/\.(raw|img)$/i.test(entry.name)) names.add(entry.name);
        }
      } catch {
        // fichier en cours d'écriture ou illisible : ignoré, revu au passage suivant
      }
    }
  }
  for (const name of names) {
    const unknown = unknownVersion(installed, name);
    if (!unknown?.newer) continue;
    const card = planned.find((c) => c.file.toLowerCase() === path.basename(name).toLowerCase());
    if (card) return card;
  }
  return undefined;
}

/** La pastille, avec une lecture des dossiers qui peut attendre (unspike-menu.ts). */
export async function updateBadgeAsync(input: Omit<UpdateBadgeInput, 'cardWaiting'> & { cardWaiting(): Promise<boolean> }): Promise<boolean> {
  const { installed, source } = input;
  if (!installed || installed.origin !== 'installe') return false;
  if (compareEngineVersions(installed.version || '0', source) >= 0) return false;
  return isPrerelease(source) ? input.cardWaiting() : true;
}
