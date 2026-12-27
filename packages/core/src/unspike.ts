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
import { vpxHasPluginApi } from './vpmu';
import { cardsOfGame, PINNED_CARDS, spikeCatalogue, unknownVersion, type SpikeCard } from './unspike-catalogue';
import { vpxArchitecture } from './vpx-gere';

/** vpmu : VPMU, plugin de VPX 10.9 (vpmu.ts), table convertie par vpmu-patcher (spike2.vbs, Spike2UseVPMU = True). */
export type SpikeEngine = 'unspike' | 'spike2vpx' | 'vpmu';

export interface SpikeFacts {
  engine: SpikeEngine;
  /** La table charge le script du moteur (UnSpike.vbs, PADSPIKE2.vbs, spike2.vbs), qu'il faut donc avoir. */
  vbs?: true;
  /** Jeu de la carte demandé (UnSpike seulement) ; absent si le script ne le dit pas clairement. */
  game?: string;
  /** Jeu de ROM que VPMU charge (Controller.GameName : « gotg_115 ») ; VPMU seulement. */
  rom?: string;
}

const ENGINES: { engine: SpikeEngine; com: string; vbs: string }[] = [
  { engine: 'unspike', com: 'UnSpike.Controller', vbs: 'UnSpike.vbs' },
  { engine: 'spike2vpx', com: 'Spike2Vpx.Controller', vbs: 'PADSPIKE2.vbs' },
];

const escaped = (s: string) => s.replace(/\./g, '\\.');

/**
 * Les cartes de la version d'UnSpike que Cyber Pinball installe (catalogue de son roms.ini) : jeu, version,
 * taille, nom officiel de l'image, MD5 et liens de la page des cartes de Stern. Le repli d'avant l'installation :
 * le catalogue qui fait foi est celui de l'UnSpike installé (spikeCatalogue, unspike-catalogue.ts).
 */
export const SPIKE_CARDS: readonly SpikeCard[] = PINNED_CARDS;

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
  return vpmuTable(code);
}

/**
 * Table convertie pour VPMU (vpmu-patcher, 20/12/2026 : Guardians) : elle charge spike2.vbs (LoadVPMALT "", "spike2.vbs")
 * et choisit VPMU (`Const Spike2UseVPMU = True`, ou sa propre fonction VPMUController, la forme plus ancienne), ou crée
 * VPMU.Controller elle-même. spike2.vbs sans ce choix laisse le jeu au PinMAME de VPX quand il a le jeu : pas reconnue.
 */
function vpmuTable(code: string): SpikeFacts | undefined {
  const creates = /CreateObject\s*\(\s*"VPMU\.Controller"/i.test(code);
  const loads = /(GetTextFile\s*\(|\bLoadVPM(ALT)?\b[^\r\n:]*)\s*"spike2\.vbs"/i.test(code);
  const chosen = /\bSpike2UseVPMU\s*=\s*True\b/i.test(code) || /\bFunction\s+VPMUController\b/i.test(code);
  if (!creates && !(loads && chosen)) return undefined;
  const facts: SpikeFacts = { engine: 'vpmu' };
  if (loads) facts.vbs = true;
  const rom = controllerGame(code);
  if (rom) facts.rom = rom;
  return facts;
}

/** Le premier `.GameName =` du script, une variable lue à sa valeur ; sinon cGameName. */
function controllerGame(code: string): string | undefined {
  const m = /\.GameName\s*=\s*(?:"([^"\r\n]*)"|([A-Za-z_]\w*))/i.exec(code);
  const value = m?.[1] ?? (m?.[2] ? new RegExp(`\\b${m[2]}\\s*=\\s*"([^"\\r\\n]*)"`, 'i').exec(code)?.[1] : undefined);
  return value?.trim() || /\bcGameName\s*=\s*"([^"\r\n]+)"/i.exec(code)?.[1]?.trim() || undefined;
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
  | { code: 'spikeCardMissing'; folder: string; file: string; gb: number; game: string; wrong?: true; newer?: { file: string; version: string; older?: true }; oldEngine?: true };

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
 * La carte du jeu est-elle dans roms\ ? Par la taille, comme UnSpike, parmi les versions de la carte que son
 * catalogue connaît ; son cache de MD5 (config\romcache.ini), lu seulement, écarte une image déjà calculée et
 * différente. Une image au nom de Stern pour ce jeu, d'une version que le catalogue n'a pas, est dite « plus
 * récente » : le fichier est bon, c'est UnSpike qui est en retard.
 */
function findCard(root: string, game: string, files: (folder: string) => CardFile[]): SpikeProblem | undefined {
  const { cards: catalogue } = spikeCatalogue(root);
  let cards = cardsOfGame(catalogue, game);
  // Un UnSpike plus ancien que le jeu : la carte à prendre est celle de la version que Cyber Pinball installe.
  const oldEngine = cards.length === 0;
  if (oldEngine) cards = cardsOfGame(SPIKE_CARDS, game);
  if (!cards.length) return undefined;
  const wanted = cards[0]!;
  const folder = path.join(root, 'roms');
  const cache = readRomCache(path.join(root, 'config', 'romcache.ini'));
  let wrong = false;
  let newer: { file: string; version: string; older?: true } | undefined;
  for (const file of files(folder)) {
    if (!cards.some((c) => c.size === file.size)) continue;
    // L'image d'un autre jeu, sous son nom officiel, a la même taille que la bonne.
    const lower = file.name.toLowerCase();
    if (catalogue.some((c) => c.game !== game && c.file.toLowerCase() === lower)) continue;
    const unknown = oldEngine ? undefined : unknownVersion(catalogue, file.name, [game]);
    if (unknown) {
      newer ??= { file: file.name, version: unknown.version, ...(unknown.newer ? {} : { older: true as const }) };
      continue;
    }
    const known = cache.get(lower);
    if (known && known.stamp === cacheStamp(file) && !cards.some((c) => c.md5 === known.md5)) {
      wrong = true;
      continue;
    }
    return oldEngine ? { code: 'spikeCardMissing', folder, file: wanted.file, gb: wanted.gb, game, oldEngine: true } : undefined;
  }
  return {
    code: 'spikeCardMissing',
    folder,
    file: wanted.file,
    gb: wanted.gb,
    game,
    ...(wrong ? { wrong: true as const } : {}),
    ...(newer ? { newer } : {}),
    ...(oldEngine ? { oldEngine: true as const } : {}),
  };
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

/**
 * Le VPX d'essai 10.9 que Cyber Pinball installe est le build Windows classique de l'éditeur (« Legacy_BGFX », depuis la
 * 10.9.0-7328, components.json), dont le VBScript est celui de Windows. Le build « standalone » du même numéro (VBScript
 * libwinevbs) est celui qui ne créait ni UnSpike.Controller ni l'objet Shell de Windows. HYPOTHÈSE à confirmer sur la borne (essai
 * « Essai VPX 10.9 Legacy_BGFX ») : si UnSpike ne démarre pas non plus avec lui,
 * revenir à « jamais en 10.9 » en vidant cette fonction.
 */
export function vpxIsClassicBuild(version: string): boolean {
  const m = /^10\.9\.0-(\d+)$/.exec(version.trim());
  return m !== null && Number(m[1]) >= 7328;
}

/**
 * Ce VPX peut-il créer `UnSpike.Controller`, donc démarrer la machine Stern d'une table UnSpike ? Pas un VPX à API de
 * plugins (10.9 et plus) dont le VBScript est libwinevbs : sous la 10.9.0-7328 standalone, « could not create object UnSpike.Controller », puis le script retombe
 * sur le PinMAME du plugin, qui ne connaît pas le jeu (« Game name not found: 'guardians' »), et la table ne finit
 * jamais de charger (Guardians sur la borne, 19/12 et 21/12/2026). Version inconnue (le VPX de Cyber Pinball dont la
 * version n'est pas lue) : oui, la 10.8 le fait. Une seule règle pour le choix du VPX, la fiche et le refus.
 */
export function vpxStartsUnspike(version: string | undefined): boolean {
  return version === undefined || version.trim() === '' || !vpxHasPluginApi(version) || vpxIsClassicBuild(version);
}

/** Le refus d'une partie UnSpike sur un VPX qui ne la démarre pas (dernier recours : le choix du VPX l'écarte avant). */
export function spikeVpxRefusalText(version: string): { title: string; detail: string } {
  return {
    title: t('UnSpike ne démarre pas avec VPX {version}', { version }),
    detail: t('Ce VPX ne crée pas UnSpike.Controller : la machine Stern ne démarre pas et la table ne finit jamais de charger. Joue-la avec le VPX de Cyber Pinball.'),
  };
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
        title: p.newer && !p.newer.older ? t('Carte SD plus récente que ce que connaît UnSpike : {game}', { game: p.game }) : p.oldEngine ? t('UnSpike est trop ancien pour ce jeu : {game}', { game: p.game }) : t('Image de la carte SD absente : {game}', { game: p.game }),
        detail: p.newer
          ? p.newer.older
            ? t('{name} est une version plus ancienne que celles qu’UnSpike connaît. Il lui faut {file} (carte de {gb} Go) : reprends-la sur la page de Stern.', { name: p.newer.file, file: p.file, gb: String(p.gb) })
            : t('{name} est plus récente que ce que connaît l’UnSpike installé. Ton fichier est bon : garde-le. Mets UnSpike à jour pour la jouer.', { name: p.newer.file })
          : p.oldEngine
            ? t('L’UnSpike installé ne connaît pas ce jeu. Mets-le à jour, puis place dans {folder} la carte {file} (carte de {gb} Go).', { folder: p.folder, file: p.file, gb: String(p.gb) })
            : p.wrong
          ? t('Aucune image de {folder} n’est celle qu’attend UnSpike. Il lui faut {file} (carte de {gb} Go).', { folder: p.folder, file: p.file, gb: String(p.gb) })
          : t('Place dans {folder} l’image de la carte SD de ce jeu : {file} (carte de {gb} Go).', { folder: p.folder, file: p.file, gb: String(p.gb) }),
      };
  }
}
