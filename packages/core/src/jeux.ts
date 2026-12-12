// Rubrique Jeux (04/12/2026, d'après les maquettes validées) : des jeux autres que des flippers lancés
// depuis la borne. Trois sources : le catalogue (jeux-catalogue.ts, téléchargés chez leur auteur puis
// vérifiés, jeux-installation.ts), les jeux déjà installés que le joueur ajoute, et les jeux intégrés au
// logiciel (BUILTIN_GAMES), toujours à la liste, ouverts par le front-end. Une quatrième, les jeux d'un
// émulateur (MAME d'abord, app/src/emulateurs.ts) : l'entrée garde la ROM et ce que l'émulateur en sait (info).
//
// La liste est écrite dans jeux.json (dossier des données), dans l'ordre montré. Les programmes ajoutés
// par le joueur restent à leur place : jamais copiés, jamais effacés.

import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { catalogGame, type CatalogGame } from './jeux-catalogue';
import { ARCADE_CONTROLS, GAME_BUTTONS, GAME_PROFILES, gameLayout, PROFILE_CONTROLS, type GameKeys, type GameLayout, type GameMove, type GameProfile } from './jeux-commandes';
import { buttonKeys, COIN_BUTTONS, windowsVk, type ButtonsSource } from './buttons';
import { gameInstallDir, gameSavesDir } from './jeux-installation';
import { parsePadSettings, type PadSettings } from './jeux-manettes';
import { parseRhythmButtons, type RhythmButtons } from './rythme-boutons';
import { readKeptJson } from './store';
import type { ScreenRect } from './youtube-account';

export const GAMES_FILE = 'jeux.json';
/** Images choisies ou icônes des jeux ajoutés, dans le dossier des données. */
export const GAMES_IMAGE_DIR = 'jeux-images';

export type GameScreen = 'backglass' | 'playfield';
export const GAME_SCREENS: readonly GameScreen[] = ['backglass', 'playfield'];

export type GameKind = 'catalogue' | 'ajoute' | 'integre' | 'emulateur';

export interface GameEntry {
  /** Identité stable : celle du catalogue, ou tirée du nom. */
  id: string;
  kind: GameKind;
  name: string;
  screen: GameScreen;
  profile: GameProfile;
  /** Boutons réglés un à un, par-dessus ceux du modèle. */
  keys?: Partial<GameKeys>;
  /** 'integre' : les boutons choisis pour ses couloirs (rythme-boutons.ts). */
  lanes?: RhythmButtons;
  /** La manette de la borne (et son capteur de secousses) n'est pas lue par le jeu. */
  hideJoystick: boolean;
  /** 'emulateur' : l'émulateur lit la manette lui-même (un volant, un stick fin), Cyber Pinball ne la traduit pas. */
  padNative?: boolean;
  /** 'ajoute' : le programme, chemin complet. */
  exe?: string;
  /** Fichier d'image dans GAMES_IMAGE_DIR. */
  image?: string;
  /** 'catalogue' : la version installée. */
  version?: string;
  /** 'integre' : lequel (BUILTIN_GAMES) ; un nom inconnu, d'une version plus récente, est gardé. */
  module?: string;
  /** 'emulateur' : l'émulateur (EMULATORS) et le nom court du jeu chez lui (« gridlee »). */
  emulator?: string;
  rom?: string;
  /** 'emulateur' : ce que l'émulateur a dit du jeu, relevé à l'ajout. */
  info?: EmulatedInfo;
  added: string;
  lastPlayed?: string;
}

/** Ce qu'un émulateur dit d'un jeu (MAME : listxml). */
export interface EmulatedInfo {
  /** Titre complet chez l'émulateur. */
  title?: string;
  year?: string;
  maker?: string;
  /** Écran vertical : le jeu va au playfield en portrait. */
  vertical: boolean;
  /** Le jeu veut plus que gauche, droite et des boutons : un joystick, une manette, une souris… */
  joystick: boolean;
  players?: number;
}

function parseInfo(raw: unknown): EmulatedInfo | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const info: EmulatedInfo = { vertical: r.vertical === true, joystick: r.joystick === true };
  for (const field of ['title', 'year', 'maker'] as const) {
    const value = text(r[field]);
    if (value) info[field] = value.slice(0, 120);
  }
  if (typeof r.players === 'number' && r.players >= 1 && r.players <= 8) info.players = Math.floor(r.players);
  return info;
}

export interface GamesStore {
  version: 1;
  games: GameEntry[];
  /** Les boutons des manettes réglés par le joueur, pour tous les jeux d'arcade (jeux-manettes.ts). */
  manettes?: PadSettings;
}

/** Un jeu livré avec le logiciel : rien à installer, et il ne se retire pas de la liste. */
export interface BuiltinGameDef {
  /** Identité à la liste (réservée : gameId ne la donne à aucun jeu ajouté). */
  id: string;
  /** Ce que le front-end ouvre. */
  module: string;
  name: string;
  /** Son image, livrée avec le front-end (chemin sous app/renderer). */
  image: string;
}

export const BUILTIN_GAMES: readonly BuiltinGameDef[] = [{ id: 'diapason', module: 'rythme', name: 'Diapason', image: 'jeux-images/diapason.webp' }]; // i18n-ignore : nom du jeu

/** Un jeu d'émulateur : son entrée ne se lance pas par gameLaunch, mais par app/src/emulateurs.ts. */
export function isEmulated(entry: Pick<GameEntry, 'kind'>): boolean {
  return entry.kind === 'emulateur';
}

/** Entrée d'un jeu intégré que cette version connaît. */
export function isBuiltinGame(entry: Pick<GameEntry, 'kind' | 'module'>): boolean {
  return entry.kind === 'integre' && BUILTIN_GAMES.some((b) => b.module === entry.module);
}

export function gamesFile(dataDir: string): string {
  return path.join(dataDir, GAMES_FILE);
}

export function gamesImageDir(dataDir: string): string {
  return path.join(dataDir, GAMES_IMAGE_DIR);
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

/** Une entrée lue du fichier, ou undefined si elle est inutilisable. */
export function parseGameEntry(raw: unknown): GameEntry | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const id = text(r.id);
  const name = text(r.name);
  const kind = r.kind as GameKind;
  if (!id || !name || !['catalogue', 'ajoute', 'integre', 'emulateur'].includes(kind)) return undefined;
  if (kind === 'catalogue' && !catalogGame(id)) return undefined;
  if (kind === 'ajoute' && !text(r.exe)) return undefined;
  const entry: GameEntry = {
    id,
    kind,
    name,
    screen: r.screen === 'playfield' ? 'playfield' : 'backglass',
    profile: GAME_PROFILES.includes(r.profile as GameProfile) ? (r.profile as GameProfile) : 'aucun',
    hideJoystick: r.hideJoystick !== false,
    added: text(r.added) ?? new Date(0).toISOString(),
  };
  for (const field of ['exe', 'image', 'version', 'module', 'emulator', 'rom', 'lastPlayed'] as const) {
    const value = text(r[field]);
    if (value) entry[field] = value;
  }
  const info = parseInfo(r.info);
  if (info && kind === 'emulateur') entry.info = info;
  if (kind === 'emulateur' && r.padNative === true) entry.padNative = true;
  const lanes = kind === 'integre' ? parseRhythmButtons(r.lanes) : undefined;
  if (lanes) entry.lanes = lanes;
  if (r.keys && typeof r.keys === 'object') {
    const keys = Object.fromEntries(Object.entries(r.keys as Record<string, unknown>).filter(([b, k]) => (GAME_BUTTONS as readonly string[]).includes(b) && typeof k === 'string'));
    // Jusqu'au 12/12/2026, la pause d'un jeu d'arcade partait sur P, que MAME ne lit pas comme une pause.
    if (kind === 'emulateur') for (const b of Object.keys(keys)) if (keys[b] === 'KeyP') keys[b] = ARCADE_CONTROLS.pause;
    if (Object.keys(keys).length) entry.keys = keys as Partial<GameKeys>;
  }
  return entry;
}

/**
 * La liste du joueur, dans son ordre ; un jeu intégré qui n'y est pas encore arrive en tête. Un fichier
 * sans `integresEnTete` vient de la 0.2.6-essai.35, qui l'ajoutait à la fin : il y est remonté, et la
 * place que le joueur lui donne ensuite est gardée.
 */
export function loadGames(dataDir: string): GamesStore {
  const { value } = readKeptJson(gamesFile(dataDir));
  const file = value as { games?: unknown; integresEnTete?: unknown; manettes?: unknown } | undefined;
  const manettes = parsePadSettings(file?.manettes);
  let games: GameEntry[] = [];
  for (const raw of Array.isArray(file?.games) ? file.games : []) {
    const entry = parseGameEntry(raw);
    if (entry && !games.some((g) => g.id === entry.id)) games.push(entry);
  }
  const head: GameEntry[] = [];
  for (const builtin of BUILTIN_GAMES) {
    const had = games.find((g) => g.kind === 'integre' && g.module === builtin.module);
    if (had) {
      if (file?.integresEnTete === true) continue;
      games = games.filter((g) => g !== had);
      head.push(had);
      continue;
    }
    // Son identité est déjà celle d'un jeu ajouté avant qu'il existe : il en prend une autre.
    const id = freeId(builtin.id, (candidate) => games.some((g) => g.id === candidate));
    head.push({ id, kind: 'integre', name: builtin.name, module: builtin.module, screen: 'playfield', profile: 'aucun', hideJoystick: false, added: new Date(0).toISOString() });
  }
  return { version: 1, games: [...head, ...games], ...(manettes ? { manettes } : {}) };
}

export function saveGames(dataDir: string, store: GamesStore): void {
  writeFileAtomic(gamesFile(dataDir), `${JSON.stringify({ ...store, integresEnTete: true }, null, 2)}\n`);
}

/** Le jeu du catalogue à la liste (installé) ; déjà là : sa version suit, ses réglages restent. */
export function addCatalogEntry(store: GamesStore, game: CatalogGame, now = new Date()): GamesStore {
  const had = store.games.find((g) => g.id === game.id);
  if (had) return updateGameEntry(store, game.id, { version: game.version });
  const entry: GameEntry = { id: game.id, kind: 'catalogue', name: game.name, screen: 'backglass', profile: game.profile, hideJoystick: true, version: game.version, added: now.toISOString() };
  return { ...store, games: [...store.games, entry] };
}

/** `base`, ou la première de `base-2`, `base-3`… qui n'est pas prise. */
function freeId(base: string, taken: (id: string) => boolean): string {
  let id = base;
  for (let i = 2; taken(id); i++) id = `${base}-${i}`;
  return id;
}

export function gameId(store: GamesStore, name: string): string {
  const base =
    name
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'jeu';
  return freeId(base, (id) => store.games.some((g) => g.id === id) || Boolean(catalogGame(id)) || BUILTIN_GAMES.some((b) => b.id === id));
}

export interface OwnGame {
  name: string;
  exe: string;
  profile: GameProfile;
  screen: GameScreen;
  image?: string;
}

/** Un jeu déjà installé par le joueur. */
export function addOwnEntry(store: GamesStore, own: OwnGame, now = new Date()): { store: GamesStore; id: string } {
  const id = gameId(store, own.name);
  const entry: GameEntry = {
    id,
    kind: 'ajoute',
    name: own.name.trim(),
    exe: own.exe,
    profile: own.profile,
    screen: own.screen,
    // « Aucun » : le jeu lit la manette lui-même, il faut la lui laisser.
    hideJoystick: own.profile !== 'aucun',
    ...(own.image ? { image: own.image } : {}),
    added: now.toISOString(),
  };
  return { store: { ...store, games: [...store.games, entry] }, id };
}

export function updateGameEntry(store: GamesStore, id: string, patch: Partial<Omit<GameEntry, 'id' | 'kind'>>): GamesStore {
  return { ...store, games: store.games.map((g) => (g.id === id ? { ...g, ...patch } : g)) };
}

/** Retire un jeu de la liste ; un jeu intégré y reste. */
export function removeGameEntry(store: GamesStore, id: string): GamesStore {
  return { ...store, games: store.games.filter((g) => g.id !== id || isBuiltinGame(g)) };
}

/** Déplace un jeu de `delta` places dans la liste. */
export function moveGameEntry(store: GamesStore, id: string, delta: number): GamesStore {
  const from = store.games.findIndex((g) => g.id === id);
  if (from < 0) return store;
  const to = Math.max(0, Math.min(store.games.length - 1, from + delta));
  if (to === from) return store;
  const games = [...store.games];
  const [entry] = games.splice(from, 1);
  games.splice(to, 0, entry!);
  return { ...store, games };
}

/**
 * Les touches d'un jeu sur la borne `source` : celles du catalogue ou du modèle, réparties d'après les
 * boutons de navigation, puis les réglages du joueur bouton par bouton.
 */
export function gameLayoutOf(entry: Pick<GameEntry, 'id' | 'kind' | 'profile' | 'keys'>, source?: ButtonsSource): GameLayout {
  const known = entry.kind === 'catalogue' ? catalogGame(entry.id) : undefined;
  const controls = entry.kind === 'emulateur' ? ARCADE_CONTROLS : known && known.profile === entry.profile ? known.controls : PROFILE_CONTROLS[entry.profile];
  const layout = gameLayout(source, controls);
  return { keys: { ...layout.keys, ...entry.keys }, others: entry.kind === 'emulateur' ? [...layout.others, ...coinButtons(source, layout)] : layout.others };
}

/**
 * Le monnayeur et le bouton Crédit de la borne mettent un crédit dans un jeu d'arcade aussi. Une touche 5
 * du clavier y arrive déjà d'elle-même ; un bouton de jeu ou de navigation garde son rôle.
 */
function coinButtons(source: ButtonsSource, layout: GameLayout): [string, string][] {
  const cabinet = buttonKeys(source?.buttons);
  const used = new Set<string | undefined>([...GAME_BUTTONS.map((b) => cabinet[b]), ...layout.others.map(([code]) => code)]);
  const codes = COIN_BUTTONS.map((b) => cabinet[b]).filter((code): code is string => Boolean(code) && !used.has(code) && windowsVk(code!) !== windowsVk('Digit5'));
  return [...new Set(codes)].map((code) => [code, 'Digit5']);
}

/** Tous les jeux d'arcade ont déjà les boutons de `id`. */
export function arcadeKeysShared(store: GamesStore, id: string): boolean {
  const text = (g: GameEntry | undefined) => JSON.stringify(Object.entries(g?.keys ?? {}).sort());
  const wanted = text(store.games.find((g) => g.id === id));
  return store.games.every((g) => g.kind !== 'emulateur' || text(g) === wanted);
}

/** Donne à tous les jeux d'arcade les boutons de la borne réglés pour `id`. */
export function shareArcadeKeys(store: GamesStore, id: string): GamesStore {
  const keys = store.games.find((g) => g.id === id)?.keys;
  return { ...store, games: store.games.map((g) => (g.kind === 'emulateur' && g.id !== id ? { ...g, keys: keys ? { ...keys } : undefined } : g)) };
}

/** Les actions nommées d'un jeu du catalogue réglé sur son modèle ; vide : ses touches se lisent telles quelles. */
export function gameMoves(entry: Pick<GameEntry, 'id' | 'kind' | 'profile'>): readonly GameMove[] {
  if (entry.kind === 'emulateur') return ARCADE_CONTROLS.moves ?? [];
  const known = entry.kind === 'catalogue' ? catalogGame(entry.id) : undefined;
  return known && known.profile === entry.profile ? (known.controls.moves ?? []) : [];
}

/** Où poser le jeu sur l'écran `screen` : tout l'écran, ou le plus grand cadre à son format, centré. */
export function gameFrame(entry: Pick<GameEntry, 'id' | 'kind'>, screen: ScreenRect): ScreenRect {
  const ratio = entry.kind === 'catalogue' ? catalogGame(entry.id)?.ratio : undefined;
  if (!ratio) return { ...screen };
  const width = Math.min(screen.width, Math.round(screen.height * ratio));
  const height = Math.min(screen.height, Math.round(screen.width / ratio));
  return { x: screen.x + Math.floor((screen.width - width) / 2), y: screen.y + Math.floor((screen.height - height) / 2), width, height };
}

export function gameKeysOf(entry: Pick<GameEntry, 'id' | 'kind' | 'profile' | 'keys'>, source?: ButtonsSource): GameKeys {
  return gameLayoutOf(entry, source).keys;
}

/** Variables qui cachent aux jeux bâtis sur SDL les manettes autres que XInput (celle de la borne, son capteur de secousses). */
export const HIDE_JOYSTICK_ENV: Readonly<Record<string, string>> = {
  SDL_DIRECTINPUT_ENABLED: '0',
  SDL_JOYSTICK_RAWINPUT: '0',
  SDL_JOYSTICK_HIDAPI: '0',
  SDL_JOYSTICK_WGI: '0',
};

export interface GameLaunch {
  exe: string;
  args: string[];
  cwd: string;
  /** Variables ajoutées à celles de Cyber Pinball. */
  env: Record<string, string>;
  /** Dossier des sauvegardes à créer avant le lancement, s'il en faut un. */
  saves?: string;
}

/**
 * De quoi lancer le jeu sur un écran de `screen`. undefined : ce jeu ne se lance pas par un programme
 * (intégré : ouvert par le front-end ; émulateur : prévu). `gamesDir` : dossier des jeux installés
 * (jeux-installation.ts).
 */
export function gameLaunch(entry: GameEntry, gamesDir: string, screen: Pick<ScreenRect, 'width' | 'height'>): GameLaunch | undefined {
  const hide = entry.hideJoystick ? HIDE_JOYSTICK_ENV : {};
  if (entry.kind === 'ajoute') return entry.exe ? { exe: entry.exe, args: [], cwd: path.dirname(entry.exe), env: { ...hide } } : undefined;
  if (entry.kind !== 'catalogue') return undefined;
  const known = catalogGame(entry.id);
  if (!known) return undefined;
  const installDir = gameInstallDir(gamesDir, known.id);
  const cwd = known.nest ? path.join(installDir, known.folder) : installDir;
  const saves = gameSavesDir(gamesDir, known.id);
  let usesSaves = false;
  const fill = (value: string) =>
    value.replace(/\{(width|height|saves)\}/g, (_, what: string) => {
      if (what === 'saves') {
        usesSaves = true;
        return saves;
      }
      return String(Math.round(what === 'width' ? screen.width : screen.height));
    });
  const args = known.args.map(fill);
  const env = { ...hide, ...Object.fromEntries(Object.entries(known.env ?? {}).map(([k, v]) => [k, fill(v)])) };
  return { exe: path.join(cwd, known.exe), args, cwd, env, ...(usesSaves ? { saves } : {}) };
}
