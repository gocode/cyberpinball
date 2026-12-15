// La carte SD Stern du joueur : reconnue dans Téléchargements (zippée ou non), contrôlée par son MD5
// pendant qu'elle est rangée dans roms\ d'UnSpike. Cyber Pinball n'en télécharge jamais, et le fichier
// du joueur n'est ni déplacé ni effacé.

import * as fs from 'node:fs';
import * as path from 'node:path';

import { CARD_BYTES, cacheStamp, formatList, readZipEntries, SPIKE_CARDS, t, writeFileAtomic, type ZipEntry } from '@cyberpinball/core';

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
  /**
   * Une carte d'un autre jeu ou d'une autre édition est là (JAWS Pro pour une table JAWS Premium/LE) :
   * la dire avec celle qu'il faut. `card` manque pour une carte de Stern qu'UnSpike ne connaît pas.
   */
  other?: { file: string; card?: SpikeCard };
}

const lower = (s: string) => path.basename(s).toLowerCase();

/** Nom d'image donné par Stern à ses cartes (« jaws_pro-1_02_0.Release.16G.sdcard.raw ») : jamais une image renommée. */
const STERN_IMAGE = /^[a-z0-9_]+-[\d_]+[a-z0-9_]*\.release\.\d+g\.sdcard\.raw$/i;

const modified = (file: string) => {
  try {
    return fs.statSync(file).mtimeMs;
  } catch {
    return 0;
  }
};

const quoted = (label: string) => t('« {name} »', { name: label });

/** Les liens de la page de Stern qui donnent la carte de ces jeux : « JAWS Premium » ou « JAWS Limited Edition ». */
export function sternLinks(games: readonly string[]): string {
  return formatList([...new Set(cardsFor(games).flatMap((c) => c.stern))].map(quoted), 'or');
}

/** Les autres éditions du même jeu, sur la même page (JAWS Pro pour JAWS LE) : à ne pas prendre. */
export function wrongEditions(games: readonly string[]): string | undefined {
  const base = (game: string) => game.replace(/_(le|pro)$/, '');
  const bases = new Set(games.map(base));
  const labels = SPIKE_CARDS.filter((c) => !games.includes(c.game) && bases.has(base(c.game))).flatMap((c) => c.stern);
  return labels.length ? formatList(labels.map(quoted), 'or') : undefined;
}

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
      // Une image au nom officiel de Stern est la carte de ce nom, même inconnue d'UnSpike : jamais prise pour une autre.
      const card = byName ? wanted.find((w) => w.file.toLowerCase() === c.name && cardBytes(w) === c.bytes) : owner(c.name) || STERN_IMAGE.test(c.name) ? undefined : wanted.find((w) => cardBytes(w) === c.bytes);
      if (card) return { found: { card, file: c.file, ...(c.entry && { entry: c.entry }) } };
    }
  }
  // La plus récente : celle que le joueur vient de recevoir, pas une vieille carte d'une autre table restée là
  // (l'ordre des noms faisait redire « guardians-… » à chaque recherche, jamais le fichier qui venait d'arriver).
  const others = candidates.filter((c) => (owner(c.name) ? !games.includes(owner(c.name)!.game) : STERN_IMAGE.test(c.name)));
  const other = others.map((c) => ({ c, at: modified(c.file) })).sort((a, b) => b.at - a.at)[0]?.c;
  return other ? { other: { file: other.file, ...(owner(other.name) && { card: owner(other.name)! }) } } : {};
}

/**
 * Ce qu'on dit quand la carte trouvée n'est pas la bonne, avec les noms de la page de Stern : le joueur
 * y choisit « JAWS Pro » ou « JAWS Premium », il n'y voit jamais le nom du fichier.
 */
export function wrongCardText(other: NonNullable<CardSearch['other']>, games: readonly string[]): string {
  const found = other.card ? formatList(other.card.stern.map(quoted), 'or') : quoted(path.basename(other.file));
  const want = sternLinks(games) || games.join(', ');
  return [
    t('Le fichier {file} est la carte {found}, qui ne fait pas tourner cette table.', { file: quoted(path.basename(other.file)), found }),
    cardsFor(games).flatMap((c) => c.stern).length > 1
      ? t('Il faut {want} (le même fichier) : reprends-la sur la page de Stern.', { want })
      : t('Il faut {want} : reprends-la sur la page de Stern.', { want }),
    t('L’autre peut être effacée de Téléchargements.'),
  ].join(' ');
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
