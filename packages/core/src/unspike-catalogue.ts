// Les cartes SD que connaît l'UnSpike installé, lues dans SON catalogue (roms.ini) : plusieurs versions par
// jeu, et chaque mise à jour de carte chez Stern n'oblige plus Cyber Pinball à suivre une liste codée.
//
// UnSpike livré n'a pas de roms.ini à côté de lui : le lanceur (unspike-launcher.exe) l'embarque. On lit le
// fichier compat\roms.ini s'il existe (UnSpike compilé à la main), sinon le texte embarqué. Avant l'installation
// d'UnSpike, ou si son lanceur est illisible, c'est le catalogue de la version que Cyber Pinball installe
// (unspike-roms.ts, généré par scripts/unspike-catalogue.mjs) : la carte à prendre se voit avant l'installation.
// Il n'installe, ne lance et n'écrit rien ; le MD5 d'une carte de 8 à 32 Go n'est jamais calculé ici.

import * as fs from 'node:fs';
import * as path from 'node:path';

import { PINNED_ROMS_INI } from './unspike-roms';

export interface SpikeCard {
  /** Nom de la machine : celui de la section de roms.ini, de nvram\<id>\ et du lanceur (« godzilla_le-1.17.0 »). */
  id: string;
  game: string;
  /** « 1.17.0 » : la version de la carte, telle qu'UnSpike la nomme. */
  version: string;
  gb: 8 | 16 | 32;
  /** Taille exacte de l'image, en octets. */
  size: bigint;
  /** Nom officiel de l'image. */
  file: string;
  md5: string;
  /** Les liens qui la donnent sur la page des cartes de Stern (libellés sans la version) : le joueur y voit ces noms, jamais celui du fichier. */
  stern: readonly string[];
  title: string;
}

export const CARD_BYTES = { 8: 7861174272n, 16: 15494807552n, 32: 30359420928n } as const;

/**
 * Les liens de la page des cartes de Stern, par jeu. Une donnée de la page de Stern (elle n'est pas dans
 * roms.ini) : un jeu qui n'y est pas se nomme par son titre dans UnSpike.
 */
const STERN_LINKS: Record<string, readonly string[]> = {
  godzilla_le: ["Godzilla Premium", "Godzilla LE"], // i18n-ignore : noms des liens de la page de Stern
  venom_pro: ["Venom Pro"], // i18n-ignore : noms des liens de la page de Stern
  batman: ["Batman '66 Premium", "Batman '66 LE", "Batman '66 SLE"], // i18n-ignore : noms des liens de la page de Stern
  jaws_le: ["JAWS Premium", "JAWS Limited Edition"], // i18n-ignore : noms des liens de la page de Stern
  mando_le: ["The Mandalorian Premium", "The Mandalorian LE"], // i18n-ignore : noms des liens de la page de Stern
  foo_fighters_le: ["Foo Fighters Premium", "Foo Fighters LE"], // i18n-ignore : noms des liens de la page de Stern
  aerosmith: ["Aerosmith Pro"], // i18n-ignore : noms des liens de la page de Stern
  deadpool_pro: ["Deadpool Pro"], // i18n-ignore : noms des liens de la page de Stern
  guardians: ["Guardians of the Galaxy Pro"], // i18n-ignore : noms des liens de la page de Stern
  guardians_le: ["Guardians of the Galaxy Premium", "Guardians of the Galaxy LE"], // i18n-ignore : noms des liens de la page de Stern
  iron_maiden_le: ["Iron Maiden Premium", "Iron Maiden LE"], // i18n-ignore : noms des liens de la page de Stern
  james_bond_pro: ["James Bond Pro"], // i18n-ignore : noms des liens de la page de Stern
  rush_le: ["Rush Premium", "Rush LE"], // i18n-ignore : noms des liens de la page de Stern
  star_wars_pro: ["Star Wars Pro"], // i18n-ignore : noms des liens de la page de Stern
  stranger_things_le: ["Stranger Things Premium", "Stranger Things LE"], // i18n-ignore : noms des liens de la page de Stern
  sword_of_rage_le: ["Black Knight: Sword of Rage Premium", "Black Knight: Sword of Rage LE"], // i18n-ignore : noms des liens de la page de Stern
  beatles: ["The Beatles Gold", "The Beatles Platinum", "The Beatles Diamond"], // i18n-ignore : noms des liens de la page de Stern
  foo_fighters_pro: ["Foo Fighters Pro"], // i18n-ignore : noms des liens de la page de Stern
  james_bond_le: ["James Bond Premium", "James Bond LE"], // i18n-ignore : noms des liens de la page de Stern
  jaws_pro: ["JAWS Pro"], // i18n-ignore : noms des liens de la page de Stern
  john_wick_le: ["John Wick Premium", "John Wick LE"], // i18n-ignore : noms des liens de la page de Stern
  john_wick_pro: ["John Wick Pro"], // i18n-ignore : noms des liens de la page de Stern
  jurassic_park_le: ["Jurassic Park Premium", "Jurassic Park LE", "Jurassic Park 30th LE"], // i18n-ignore : noms des liens de la page de Stern
  jurassic_park_pro: ["Jurassic Park Pro"], // i18n-ignore : noms des liens de la page de Stern
  metallica_spike: ["Metallica Remastered Premium", "Metallica Remastered LE"], // i18n-ignore : noms des liens de la page de Stern
  munsters_pro: ["The Munsters Pro"], // i18n-ignore : noms des liens de la page de Stern
  turtles_le: ["Teenage Mutant Ninja Turtles Premium", "Teenage Mutant Ninja Turtles LE"], // i18n-ignore : noms des liens de la page de Stern
  turtles_pro: ["Teenage Mutant Ninja Turtles Pro"], // i18n-ignore : noms des liens de la page de Stern
};

const GB_OF_SIZE = new Map<bigint, 8 | 16 | 32>([
  [CARD_BYTES[8], 8],
  [CARD_BYTES[16], 16],
  [CARD_BYTES[32], 32],
]);

/** « Godzilla (Limited Edition) 1.17.0 » → « Godzilla (Limited Edition) » : le nom d'un jeu absent de la page de Stern. */
const withoutVersion = (title: string, version: string) => title.replace(new RegExp(`\\s*${version.replace(/\./g, '\\.')}\\s*$`), '').trim();

/** Compare « 1.17.0 » et « 1.9.0 » nombre à nombre. */
export function compareCardVersions(a: string, b: string): number {
  const x = a.split(/[._-]/).map((n) => Number.parseInt(n, 10) || 0);
  const y = b.split(/[._-]/).map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(x.length, y.length); i += 1) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/** Les cartes d'un roms.ini : une section par carte, la `_common` et les sections incomplètes écartées. */
export function parseRomsIni(text: string): SpikeCard[] {
  const cards: SpikeCard[] = [];
  let id: string | undefined;
  let keys: Record<string, string> = {};
  const close = () => {
    if (!id) return;
    const { game, file, md5, size, title } = keys;
    const version = /-(\d[\d.]*)$/.exec(id)?.[1];
    if (!game || !file || !md5 || !size || !version || !/^\d+$/.test(size) || !/^[0-9a-f]{32}$/i.test(md5)) return;
    const bytes = BigInt(size);
    const gb = GB_OF_SIZE.get(bytes);
    if (!gb) return; // une taille que le reste de Cyber Pinball ne sait pas encore chercher : jamais une carte à moitié reconnue
    const name = title ? withoutVersion(title, version) : game;
    cards.push({ id, game, version, gb, size: bytes, file, md5: md5.toLowerCase(), stern: STERN_LINKS[game] ?? [name], title: title ?? game });
  };
  for (const line of text.split(/\r?\n/)) {
    const section = /^\s*\[([^\]]+)\]/.exec(line)?.[1]?.trim();
    if (section !== undefined) {
      close();
      id = /^[\w.-]+$/.test(section) && !section.startsWith('_') ? section : undefined;
      keys = {};
      continue;
    }
    const m = /^\s*([a-z0-9_]+)\s*=\s*(.*?)\s*$/i.exec(line);
    if (id && m && !line.trimStart().startsWith(';')) keys[m[1]!.toLowerCase()] = m[2]!;
  }
  close();
  return cards;
}

const MARKER = '; roms.ini - the SD card images';
const CHUNK = 1 << 20;
const BLOCK = 256 * 1024;

/**
 * Le roms.ini embarqué dans un exécutable d'UnSpike : lu par blocs d'un Mo, jamais le fichier entier. Le texte
 * se termine à l'octet nul qui suit son marqueur.
 */
export function embeddedRomsIni(exe: string): string | undefined {
  let fd: number | undefined;
  try {
    fd = fs.openSync(exe, 'r');
    const marker = Buffer.from(MARKER, 'latin1');
    const buffer = Buffer.alloc(CHUNK + marker.length);
    let offset = 0;
    for (;;) {
      const read = fs.readSync(fd, buffer, 0, buffer.length, offset);
      if (read < marker.length) return undefined;
      const at = buffer.subarray(0, read).indexOf(marker);
      if (at >= 0) {
        const block = Buffer.alloc(BLOCK);
        const got = fs.readSync(fd, block, 0, BLOCK, offset + at);
        const end = block.subarray(0, got).indexOf(0);
        return block.subarray(0, end < 0 ? got : end).toString('latin1');
      }
      if (read < buffer.length) return undefined;
      offset += CHUNK;
    }
  } catch {
    return undefined; // exécutable absent ou illisible
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

const cache = new Map<string, { stamp: string; text: string | undefined }>();

/** Le texte du catalogue de l'UnSpike installé dans ce dossier ; undefined si aucun n'est lisible. */
export function installedRomsIni(root: string): string | undefined {
  for (const file of [path.join(root, 'compat', 'roms.ini'), path.join(root, 'unspike-launcher.exe')]) {
    let stamp: string;
    try {
      const stat = fs.statSync(file);
      stamp = `${stat.size}|${stat.mtimeMs}`;
    } catch {
      continue;
    }
    const kept = cache.get(file);
    if (kept?.stamp === stamp) {
      if (kept.text !== undefined) return kept.text;
      continue;
    }
    const text = file.endsWith('.ini') ? readText(file) : embeddedRomsIni(file);
    cache.set(file, { stamp, text });
    if (text !== undefined) return text;
  }
  return undefined;
}

function readText(file: string): string | undefined {
  try {
    return fs.readFileSync(file, 'utf8').replace(/^﻿/, ''); // lecture entière : compat\roms.ini, un texte d'une trentaine de Ko
  } catch {
    return undefined;
  }
}

/** Le catalogue de la version que Cyber Pinball installe : ce qu'on sait avant que le joueur ait UnSpike. */
export const PINNED_CARDS: readonly SpikeCard[] = parseRomsIni(PINNED_ROMS_INI);

export interface SpikeCatalogue {
  cards: readonly SpikeCard[];
  /** Vrai : lu dans l'UnSpike installé ; faux : le repli de la version que Cyber Pinball installe. */
  installed: boolean;
}

/**
 * Les cartes que connaît l'UnSpike de ce dossier. Sans dossier, ou si son catalogue est illisible ou vide :
 * le repli (`installed: false`), qui ne sert alors qu'à dire quelle carte prendre.
 */
export function spikeCatalogue(root?: string): SpikeCatalogue {
  const text = root ? installedRomsIni(root) : undefined;
  const cards = text ? parseRomsIni(text) : [];
  return cards.length ? { cards, installed: true } : { cards: PINNED_CARDS, installed: false };
}

/** Les cartes d'un jeu, la version la plus récente d'abord. */
export function cardsOfGame(cards: readonly SpikeCard[], game: string): SpikeCard[] {
  return cards.filter((c) => c.game === game).sort((a, b) => compareCardVersions(b.version, a.version));
}

/**
 * « godzilla_le-1_17_0_spike2.Release.8G.sdcard.raw » : le jeu et la version qu'annonce le nom d'une image
 * de Stern, connue d'UnSpike ou non. undefined pour tout autre nom (une image renommée).
 */
export function sternImageName(name: string): { game: string; version: string } | undefined {
  const m = /^([a-z][a-z0-9_]*?)-(\d+(?:_\d+)*)(?:_[a-z0-9]+)*\.release\.\d+g\.sdcard\.raw$/i.exec(path.basename(name));
  return m ? { game: m[1]!.toLowerCase(), version: m[2]!.replace(/_/g, '.') } : undefined;
}

/**
 * Une image au nom de Stern pour l'un de ces jeux, mais d'une version que ce catalogue n'a pas : « carte plus
 * récente que ce que connaît UnSpike » (ou, plus rarement, plus ancienne). Jamais une mauvaise carte : le fichier est bon.
 */
export function unknownVersion(cards: readonly SpikeCard[], name: string, games?: readonly string[]): { game: string; version: string; newer: boolean } | undefined {
  const named = sternImageName(name);
  if (!named || (games && !games.includes(named.game))) return undefined;
  const known = cardsOfGame(cards, named.game);
  if (!known.length || known.some((c) => c.file.toLowerCase() === path.basename(name).toLowerCase())) return undefined;
  return { ...named, newer: compareCardVersions(named.version, known[0]!.version) > 0 };
}
