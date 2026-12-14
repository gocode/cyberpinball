// Tables qui font tourner le programme d'une carte SD Stern SPIKE 2 : préparées pour UnSpike
// (objet COM UnSpike.Controller) ou pour spike2-vpx (Spike2Vpx.Controller). Elles gardent souvent
// controller.vbs et leur cGameName, mais n'ont pas de ROM PinMAME. Ce module les reconnaît au code
// de leur script et dit, pour UnSpike, ce qui manque avant de jouer. Il n'installe, ne lance et
// n'écrit rien ; le MD5 d'une carte de 8 à 32 Go n'est jamais calculé ici.
//
// Catalogue des cartes et règles de recherche d'après UnSpike de mGGk (licence MIT,
// github.com/mGGk-fr/unspike-emulator, version 1.1.0 : compat/roms.ini, compat/vpx,
// src/gui/launcher.cpp) ; sa licence est dans LICENSE-UnSpike.txt.

import * as fs from 'node:fs';
import * as path from 'node:path';

import { t } from './i18n';
import { vpxArchitecture } from './vpx-gere';

export type SpikeEngine = 'unspike' | 'spike2vpx';

export interface SpikeFacts {
  engine: SpikeEngine;
  /** La table charge le script du moteur (UnSpike.vbs, PADSPIKE2.vbs), qu'il faut donc avoir. */
  vbs?: true;
  /** Jeu de la carte demandé (UnSpike seulement) ; absent si le script ne le dit pas clairement. */
  game?: string;
}

const ENGINES: { engine: SpikeEngine; com: string; vbs: string }[] = [
  { engine: 'unspike', com: 'UnSpike.Controller', vbs: 'UnSpike.vbs' },
  { engine: 'spike2vpx', com: 'Spike2Vpx.Controller', vbs: 'PADSPIKE2.vbs' },
];

const escaped = (s: string) => s.replace(/\./g, '\\.');

/**
 * Cartes connues d'UnSpike : jeu, taille (Go), nom officiel de l'image, son MD5, et les liens qui la
 * donnent sur la page des cartes de Stern (libellés sans la version) : le joueur y voit ces noms, jamais
 * celui du fichier.
 */
export const SPIKE_CARDS: readonly { game: string; gb: 8 | 16 | 32; file: string; md5: string; stern: readonly string[] }[] = [
  { game: 'godzilla_le', gb: 8, file: 'godzilla_le-1_16_0_spike2.Release.8G.sdcard.raw', md5: 'e5a13f9507237eeb774a59ab64199931', stern: ["Godzilla Premium", "Godzilla LE"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'venom_pro', gb: 8, file: 'venom_pro-1_07_0.Release.8G.sdcard.raw', md5: 'd8fc6a20b1a176ab4a3f435db6b65678', stern: ["Venom Pro"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'batman', gb: 8, file: 'batman-1_14_0.Release.8G.sdcard.raw', md5: '4b448cd37e796c187db6285dcfd062c8', stern: ["Batman '66 Premium", "Batman '66 LE", "Batman '66 SLE"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'jaws_le', gb: 16, file: 'jaws_le-1_02_0.Release.16G.sdcard.raw', md5: 'a1b1af33768975dc7a53d6e23e8af39b', stern: ["JAWS Premium", "JAWS Limited Edition"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'mando_le', gb: 8, file: 'mando_le-1_45_0.Release.8G.sdcard.raw', md5: 'c84b5b6c191c7531c4a612a031e4aac9', stern: ["The Mandalorian Premium", "The Mandalorian LE"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'foo_fighters_le', gb: 16, file: 'foo_fighters_le-1_05_0_spike2.Release.16G.sdcard.raw', md5: 'c54e35b04917c533970cb354ed36f80d', stern: ["Foo Fighters Premium", "Foo Fighters LE"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'aerosmith', gb: 8, file: 'aerosmith-1_16_0.Release.8G.sdcard.raw', md5: '3ddd330d45894b848f2c606a715e7e80', stern: ["Aerosmith Pro"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'deadpool_pro', gb: 8, file: 'deadpool_pro-1_16_0.Release.8G.sdcard.raw', md5: 'da6bad2e4d08330250667eb1cf94fae8', stern: ["Deadpool Pro"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'guardians', gb: 8, file: 'guardians-1_15_0.Release.8G.sdcard.raw', md5: 'f0e93edbd011bd500e646cdbfea5e29b', stern: ["Guardians of the Galaxy Pro"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'guardians_le', gb: 8, file: 'guardians_le-1_15_0.Release.8G.sdcard.raw', md5: 'e2c5a1439dfe370c660869ccd54931b6', stern: ["Guardians of the Galaxy Premium", "Guardians of the Galaxy LE"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'iron_maiden_le', gb: 8, file: 'iron_maiden_le-1_18_0.Release.8G.sdcard.raw', md5: '257fa083df8f7888fa0a11e1c12c43aa', stern: ["Iron Maiden Premium", "Iron Maiden LE"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'james_bond_pro', gb: 16, file: 'james_bond_pro-1_06_0.Release.16G.sdcard.raw', md5: '29479077e980afd8d9835f815ff60fd8', stern: ["James Bond Pro"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'rush_le', gb: 16, file: 'rush_le-1_19_0.Release.16G.sdcard.raw', md5: '82bdd6df8cc2fc2fd2eb6da0e4c3ac45', stern: ["Rush Premium", "Rush LE"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'star_wars_pro', gb: 8, file: 'star_wars_pro-1_31_0.Release.8G.sdcard.raw', md5: '1a69b9a395307a44e35af4c9ec7a279c', stern: ["Star Wars Pro"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'stranger_things_le', gb: 8, file: 'stranger_things_le-1_13_0.Release.8G.sdcard.raw', md5: '3329984fbdb04e58fa120024f7ca1873', stern: ["Stranger Things Premium", "Stranger Things LE"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'sword_of_rage_le', gb: 8, file: 'sword_of_rage_le-1_19_0.Release.8G.sdcard.raw', md5: '4ef63fee7791d9fb9dc5fb5a9917f98e', stern: ["Black Knight: Sword of Rage Premium", "Black Knight: Sword of Rage LE"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'beatles', gb: 8, file: 'beatles-1_29_0.Release.8G.sdcard.raw', md5: 'e162134cf2073a3987d4ea4e7ab23e65', stern: ["The Beatles Gold", "The Beatles Platinum", "The Beatles Diamond"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'foo_fighters_pro', gb: 16, file: 'foo_fighters_pro-1_05_0_spike2.Release.16G.sdcard.raw', md5: '6198223396cebc8ea19fefdd54fcd8b3', stern: ["Foo Fighters Pro"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'james_bond_le', gb: 16, file: 'james_bond_le-1_06_0.Release.16G.sdcard.raw', md5: '9c1f42176808e0ee50e07560adca6950', stern: ["James Bond Premium", "James Bond LE"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'jaws_pro', gb: 16, file: 'jaws_pro-1_02_0.Release.16G.sdcard.raw', md5: '4cd8a2f46d64421cabe201c351011622', stern: ["JAWS Pro"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'john_wick_le', gb: 16, file: 'john_wick_le-1_02_0.Release.16G.sdcard.raw', md5: '72a2aaab0b57df916a6b7175b5a1652b', stern: ["John Wick Premium", "John Wick LE"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'john_wick_pro', gb: 16, file: 'john_wick_pro-1_02_0.Release.16G.sdcard.raw', md5: 'e2b0288be15c912d2e97faa71fa29277', stern: ["John Wick Pro"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'jurassic_park_le', gb: 8, file: 'jurassic_park_le-1_16_0.Release.8G.sdcard.raw', md5: 'fa48aa2eb9cf7da40199857e7ecbf557', stern: ["Jurassic Park Premium", "Jurassic Park LE", "Jurassic Park 30th LE"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'jurassic_park_pro', gb: 8, file: 'jurassic_park_pro-1_16_0.Release.8G.sdcard.raw', md5: 'd84789f005804204e3065f29e9bf9992', stern: ["Jurassic Park Pro"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'metallica_spike', gb: 32, file: 'metallica_spike-1_05_0_spike2.Release.32G.sdcard.raw', md5: '2cc18a62f5bfa87a539846f461eb57c8', stern: ["Metallica Remastered Premium", "Metallica Remastered LE"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'munsters_pro', gb: 8, file: 'munsters_pro-1_28_0.Release.8G.sdcard.raw', md5: 'ade55d0c7fae714e845c34704c4ad396', stern: ["The Munsters Pro"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'turtles_le', gb: 8, file: 'turtles_le-1_59_0.Release.8G.sdcard.raw', md5: '846e8eefd3cdd5ca1cc1b6e68fa6cf8a', stern: ["Teenage Mutant Ninja Turtles Premium", "Teenage Mutant Ninja Turtles LE"] }, // i18n-ignore : noms des liens de la page de Stern
  { game: 'turtles_pro', gb: 8, file: 'turtles_pro-1_59_0.Release.8G.sdcard.raw', md5: '2afb796c83325b373148010484e51d8c', stern: ["Teenage Mutant Ninja Turtles Pro"] }, // i18n-ignore : noms des liens de la page de Stern
];

export const CARD_BYTES = { 8: 7861174272n, 16: 15494807552n, 32: 30359420928n } as const;

/** Noms qu'un script donne à Controller.GameName quand ce n'est pas le nom du jeu de la carte. */
const VARIANT_GAMES: Record<string, string> = {
  deadpool_pro_mod: 'deadpool_pro',
  deadpool_pro_v7: 'deadpool_pro',
  deadpool_pro_v701: 'deadpool_pro',
  godzilla_le_70th: 'godzilla_le',
  jurassic_park_30th_le: 'jurassic_park_le',
  jurassic_park_30th_pro: 'jurassic_park_pro',
  munsters_pro_mod: 'munsters_pro',
};

/** Le jeu de carte d'un nom donné à UnSpike ; undefined pour un nom qu'il ne connaît pas. */
function cardGame(name: string): string | undefined {
  const key = name.trim().toLowerCase();
  const game = VARIANT_GAMES[key] ?? key;
  return SPIKE_CARDS.some((c) => c.game === game) ? game : undefined;
}

/** Le jeu que le script demande : un seul nom connu parmi ses `.GameName =`, sinon rien. */
function askedGame(code: string): string | undefined {
  const games = new Set<string>();
  for (const m of code.matchAll(/\.GameName\s*=\s*("([^"\r\n]*)"|[A-Za-z_]\w*)/gi)) {
    const values = m[2] !== undefined ? [m[2]] : [...code.matchAll(new RegExp(`\\b${m[1]!}\\s*=\\s*"([^"\\r\\n]*)"`, 'gi'))].map((v) => v[1]!);
    for (const value of values) {
      const game = cardGame(value);
      if (game) games.add(game);
    }
  }
  return games.size === 1 ? [...games][0] : undefined;
}

/** `code` : le script sans ses commentaires (scriptCode). undefined pour toute autre table. */
export function spikeTable(code: string): SpikeFacts | undefined {
  for (const { engine, com, vbs } of ENGINES) {
    const creates = new RegExp(`CreateObject\\s*\\(\\s*"${escaped(com)}"`, 'i').test(code);
    const loads = new RegExp(`(GetTextFile\\s*\\(|\\bLoadVPM(ALT)?\\b[^\\r\\n:]*)\\s*"${escaped(vbs)}"`, 'i').test(code);
    if (!creates && !loads) continue;
    const facts: SpikeFacts = { engine };
    if (loads) facts.vbs = true;
    const game = engine === 'unspike' ? askedGame(code) : undefined;
    if (game) facts.game = game;
    return facts;
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Ce qu'il faut à UnSpike sur ce poste

/** Clé HKCU dont la valeur par défaut est la DLL inscrite d'UnSpike.Controller. */
export const UNSPIKE_REGISTRY_KEY = 'Software\\Classes\\CLSID\\{6F3B2A1E-8C4D-4E7A-9B15-2D7E0C9A4F61}\\InprocServer32';

/** Fichiers qu'UnSpike doit avoir à côté de sa DLL pour démarrer une partie. */
export const ENGINE_FILES = ['unspike-launcher.exe', 'unspike.exe', 'runtime\\guest\\lib\\hwshim.so'];

export type SpikeProblem =
  | { code: 'spikeVpx32'; vpx: string }
  | { code: 'spikeVbsMissing' }
  | { code: 'spikeNotRegistered' }
  | { code: 'spikeEngineMissing'; dll: string; missing?: string[] }
  | { code: 'spikeCardMissing'; folder: string; file: string; gb: number; game: string; wrong?: true };

export interface SpikeSetup {
  /** Valeur par défaut de UNSPIKE_REGISTRY_KEY ; absente si UnSpike n'est pas inscrit. */
  dll?: string;
  /** Dossier de la table. */
  tableDir: string;
  /** Exécutable du VPX qui jouera la table. */
  vpxExe?: string;
  /** Fichiers d'un dossier de cartes ; remplacé par les tests (une carte pèse 8 à 32 Go). */
  cardFiles?(folder: string): CardFile[];
}

export interface CardFile {
  name: string;
  size: bigint;
  mtimeNs: bigint;
}

function filesIn(folder: string): CardFile[] {
  let names: string[];
  try {
    names = fs.readdirSync(folder);
  } catch {
    return []; // dossier absent : aucune carte
  }
  return names.flatMap((name) => {
    try {
      const stat = fs.statSync(path.join(folder, name), { bigint: true });
      return stat.isFile() ? [{ name, size: stat.size, mtimeNs: stat.mtimeNs }] : [];
    } catch {
      return [];
    }
  });
}

/**
 * La carte du jeu est-elle dans roms\ ? Par la taille, comme UnSpike ; son cache de MD5
 * (config\romcache.ini), lu seulement, écarte une image déjà calculée et différente.
 */
function findCard(root: string, game: string, files: (folder: string) => CardFile[]): SpikeProblem | undefined {
  const card = SPIKE_CARDS.find((c) => c.game === game)!;
  const folder = path.join(root, 'roms');
  const cache = readRomCache(path.join(root, 'config', 'romcache.ini'));
  let wrong = false;
  for (const file of files(folder)) {
    if (file.size !== CARD_BYTES[card.gb]) continue;
    // L'image d'un autre jeu, sous son nom officiel, a la même taille que la bonne.
    const lower = file.name.toLowerCase();
    if (SPIKE_CARDS.some((c) => c.game !== game && c.file.toLowerCase() === lower)) continue;
    const known = cache.get(lower);
    if (known && known.stamp === cacheStamp(file) && known.md5 !== card.md5) {
      wrong = true;
      continue;
    }
    return undefined;
  }
  return { code: 'spikeCardMissing', folder, file: card.file, gb: card.gb, game, ...(wrong ? { wrong: true as const } : {}) };
}

/** « taille|date » tel qu'UnSpike l'écrit : FILETIME de dernière écriture en deux fois huit chiffres. */
export function cacheStamp(stat: { size: bigint; mtimeNs: bigint }): string {
  const filetime = stat.mtimeNs / 100n + 116444736000000000n;
  return `${stat.size}|${filetime.toString(16).padStart(16, '0')}`;
}

/** La section [md5] : nom de fichier → taille, date et MD5. Cache absent ou illisible : vide. */
function readRomCache(file: string): Map<string, { stamp: string; md5: string }> {
  const out = new Map<string, { stamp: string; md5: string }>();
  let text: string;
  try {
    const raw = fs.readFileSync(file); // lecture entière : cache d'UnSpike, une ligne par image de carte
    text = raw[0] === 0xff && raw[1] === 0xfe ? raw.toString('utf16le', 2) : raw.toString('utf8');
  } catch {
    return out;
  }
  let inside = false;
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('[')) {
      inside = /^\[md5\]/i.test(line);
      continue;
    }
    const m = inside ? /^(.+?)=(\d+\|[0-9a-f]{16})\|([0-9a-f]{32})\s*$/i.exec(line) : null;
    if (m) out.set(m[1]!.trim().toLowerCase(), { stamp: m[2]!.toLowerCase(), md5: m[3]!.toLowerCase() });
  }
  return out;
}

/** UnSpike.vbs là où VPX le cherche : à côté de la table, ou dans le dossier « scripts » de VPX. */
function hasVbs(setup: SpikeSetup): boolean {
  const folders = [setup.tableDir, ...(setup.vpxExe ? [path.join(path.dirname(setup.vpxExe), 'scripts')] : [])];
  return folders.some((folder) => fs.existsSync(path.join(folder, 'UnSpike.vbs')));
}

/** Ce qui manque à une table UnSpike pour se jouer ; vide : rien à signaler. spike2-vpx : jamais rien. */
export function spikeProblems(facts: SpikeFacts, setup: SpikeSetup): SpikeProblem[] {
  if (facts.engine !== 'unspike') return [];
  const problems: SpikeProblem[] = [];
  if (setup.vpxExe && fs.existsSync(setup.vpxExe) && vpxArchitecture(setup.vpxExe) === 'x86') {
    problems.push({ code: 'spikeVpx32', vpx: path.basename(setup.vpxExe) });
  }
  if (facts.vbs && !hasVbs(setup)) problems.push({ code: 'spikeVbsMissing' });
  const dll = setup.dll;
  if (!dll) return [...problems, { code: 'spikeNotRegistered' }];
  if (!fs.existsSync(dll)) return [...problems, { code: 'spikeEngineMissing', dll }];
  const root = path.dirname(dll);
  const missing = ENGINE_FILES.filter((f) => !fs.existsSync(path.join(root, ...f.split('\\'))));
  if (missing.length) problems.push({ code: 'spikeEngineMissing', dll, missing });
  const card = facts.game ? findCard(root, facts.game, setup.cardFiles ?? filesIn) : undefined;
  if (card) problems.push(card);
  return problems;
}

/** Titre et explication d'un manque : les mêmes mots pour le médecin et pour le refus d'une partie. */
export function spikeProblemText(p: SpikeProblem): { title: string; detail: string } {
  switch (p.code) {
    case 'spikeVpx32':
      return {
        title: t('UnSpike demande un VPX 64 bits'),
        detail: t('{vpx} est en 32 bits et ne peut pas charger UnSpike. Joue cette table avec un VPX 64 bits.', { vpx: p.vpx }),
      };
    case 'spikeVbsMissing':
      return {
        title: t('UnSpike.vbs manque à côté de la table'),
        detail: t('Le script de la table le charge et s’arrête sans lui. Cyber Pinball peut le remettre.'),
      };
    case 'spikeNotRegistered':
      return {
        title: t('UnSpike n’est pas inscrit pour Visual Pinball'),
        detail: t('Cette table est préparée pour UnSpike, qui fait tourner le programme de la machine Stern. Cyber Pinball peut l’installer.'),
      };
    case 'spikeEngineMissing':
      return {
        title: t('UnSpike est incomplet ou a été déplacé'),
        detail: p.missing
          ? t('Il manque {files} dans {folder}. Remets le dossier d’UnSpike complet.', { files: p.missing.join(', '), folder: path.dirname(p.dll) })
          : t('Windows désigne {file}, qui n’existe plus. Installe UnSpike à nouveau.', { file: p.dll }),
      };
    case 'spikeCardMissing':
      return {
        title: t('Image de la carte SD absente : {game}', { game: p.game }),
        detail: p.wrong
          ? t('Aucune image de {folder} n’est celle qu’attend UnSpike. Il lui faut {file} (carte de {gb} Go).', { folder: p.folder, file: p.file, gb: String(p.gb) })
          : t('Place dans {folder} l’image de la carte SD de ce jeu : {file} (carte de {gb} Go).', { folder: p.folder, file: p.file, gb: String(p.gb) }),
      };
  }
}
