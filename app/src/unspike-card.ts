// La carte SD Stern du joueur : reconnue dans Téléchargements (zippée ou non), contrôlée par son MD5
// pendant qu'elle est rangée dans roms\ d'UnSpike. Cyber Pinball n'en télécharge jamais, et le fichier
// du joueur n'est ni déplacé ni effacé.

import * as fs from 'node:fs';
import * as path from 'node:path';

import { CARD_BYTES, cacheStamp, readZipEntries, SPIKE_CARDS, t, writeFileAtomic, type ZipEntry } from '@cyberpinball/core';

import { checkInPlace, copyHashed, requireSpace, SpikeError, unzipHashed, type CopyOptions } from './unspike-files';

/** La page de Stern, où le joueur accepte le contrat et télécharge lui-même. */
export const STERN_CARDS_PAGE = 'https://www.sternpinball.com/support/sd-cards/';

export type SpikeCard = (typeof SPIKE_CARDS)[number];
export const cardsFor = (games: readonly string[]): SpikeCard[] => SPIKE_CARDS.filter((c) => games.includes(c.game));
export const cardBytes = (card: SpikeCard): number => Number(CARD_BYTES[card.gb]);

export interface CardSource {
  card: SpikeCard;
  /** Le fichier du joueur (image, ou zip qui la contient). */
  file: string;
  entry?: ZipEntry;
}

export interface CardSearch {
  found?: CardSource;
  /** Une carte d'un autre jeu est là : la dire avec celle qu'il faut. */
  other?: SpikeCard;
}

const lower = (s: string) => path.basename(s).toLowerCase();

/**
 * Cherche dans ces dossiers (sans sous-dossiers) une carte des jeux voulus. Seuls les noms, les tailles
 * et le sommaire des zips sont lus ; le MD5 est vérifié au rangement.
 */
export function searchCard(dirs: readonly string[], games: readonly string[], sizeOf: (file: string, entry?: ZipEntry) => number = (f, e) => e?.size ?? fs.statSync(f).size): CardSearch {
  const wanted = cardsFor(games);
  const candidates: { file: string; name: string; bytes: number; entry?: ZipEntry }[] = [];
  for (const dir of dirs) {
    let names: string[] = [];
    try {
      names = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const name of names) {
      const file = path.join(dir, name);
      try {
        if (/\.(raw|img)$/i.test(name)) candidates.push({ file, name: lower(name), bytes: sizeOf(file) });
        else if (/\.zip$/i.test(name)) {
          for (const entry of readZipEntries(file) ?? []) if (/\.(raw|img)$/i.test(entry.name)) candidates.push({ file, name: lower(entry.name), bytes: sizeOf(file, entry), entry });
        }
      } catch {
        // fichier en cours d'écriture ou illisible : ignoré, revu au passage suivant
      }
    }
  }
  const owner = (name: string) => SPIKE_CARDS.find((c) => c.file.toLowerCase() === name);
  const sized = candidates.filter((c) => wanted.some((w) => cardBytes(w) === c.bytes));
  // Le nom officiel d'abord ; une image renommée (nom d'aucune carte) ensuite, jugée par son MD5.
  for (const byName of [true, false]) {
    for (const c of sized) {
      const card = byName ? wanted.find((w) => w.file.toLowerCase() === c.name && cardBytes(w) === c.bytes) : owner(c.name) ? undefined : wanted.find((w) => cardBytes(w) === c.bytes);
      if (card) return { found: { card, file: c.file, ...(c.entry && { entry: c.entry }) } };
    }
  }
  const other = candidates.map((c) => owner(c.name)).find((c) => c && !games.includes(c.game));
  return other ? { other } : {};
}

/** Ce qu'on dit quand la carte trouvée n'est pas la bonne. */
export function wrongCardText(other: SpikeCard, games: readonly string[]): string {
  const [card] = cardsFor(games);
  return t('La carte trouvée est {found}. Il faut : {file}.', { found: other.file, file: card ? card.file : games.join(', ') });
}

/** La carte déjà rangée dans roms\ (taille et MD5 connu du cache), sinon undefined. */
export function storedCard(home: string, games: readonly string[]): SpikeCard | undefined {
  const cache = readCache(home);
  for (const card of cardsFor(games)) {
    try {
      const file = path.join(home, 'roms', card.file);
      const stat = fs.statSync(file, { bigint: true });
      if (Number(stat.size) === cardBytes(card) && cache.get(card.file.toLowerCase()) === `${cacheStamp(stat)}|${card.md5}`) return card;
    } catch {
      // absente
    }
  }
  return undefined;
}

const cacheFile = (home: string) => path.join(home, 'config', 'romcache.ini');

function readCache(home: string): Map<string, string> {
  const out = new Map<string, string>();
  try {
    for (const line of fs.readFileSync(cacheFile(home), 'latin1').split(/\r?\n/)) {
      const at = line.indexOf('=');
      if (at > 0) out.set(line.slice(0, at).trim().toLowerCase(), line.slice(at + 1).trim());
    }
  } catch {
    // pas encore de cache
  }
  return out;
}

/** Le cache d'UnSpike (config\romcache.ini), pour qu'il ne recalcule pas le MD5 à la première partie. */
function remember(home: string, card: SpikeCard, file: string): void {
  let text = '';
  try {
    text = fs.readFileSync(cacheFile(home), 'latin1');
  } catch {
    // premier
  }
  const line = `${card.file}=${cacheStamp(fs.statSync(file, { bigint: true }))}|${card.md5}`;
  const lines = text.split(/\r?\n/).filter((l) => l && !l.toLowerCase().startsWith(`${card.file.toLowerCase()}=`));
  const section = lines.findIndex((l) => l.trim().toLowerCase() === '[md5]');
  if (section < 0) lines.push('[md5]', line);
  else lines.splice(section + 1, 0, line);
  fs.mkdirSync(path.dirname(cacheFile(home)), { recursive: true });
  writeFileAtomic(cacheFile(home), Buffer.from(`${lines.join('\r\n')}\r\n`, 'latin1'));
}

/** Marge au-delà de la carte : la copie de la table et ses fichiers. */
const SPARE = 1024 ** 3;

/**
 * Range la carte dans roms\ sous son nom officiel. Une coupure ou une annulation ne laisse qu'un .part,
 * écrasé à l'essai suivant ; une empreinte différente efface la copie.
 */
export async function storeCard(source: CardSource, home: string, opts: CopyOptions & { free?(dir: string): number | undefined } = {}): Promise<string> {
  const target = path.join(home, 'roms', source.card.file);
  if (storedCard(home, [source.card.game])) return target;
  const inPlace = !source.entry && path.resolve(source.file).toLowerCase() === path.resolve(target).toLowerCase();
  if (!inPlace) requireSpace(home, cardBytes(source.card) + SPARE, opts.free);
  const keep = (md5: string) => (md5 === source.card.md5 ? undefined : new SpikeError(t('Cette image n’est pas la carte attendue (son empreinte diffère). Il faut : {file}, telle que Stern la publie.', { file: source.card.file }), 'carte'));
  if (source.entry) await unzipHashed(source.file, source.entry, target, keep, opts);
  // Déjà dans roms\ (posée par le joueur) : contrôlée sur place, puis notée comme les autres.
  else if (inPlace) await checkInPlace(target, keep, opts);
  else await copyHashed(source.file, target, keep, opts);
  remember(home, source.card, target);
  return target;
}
