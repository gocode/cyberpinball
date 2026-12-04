// Rubrique Jeux (04/12/2026, d'après les maquettes validées) : des jeux autres que des flippers lancés
// depuis la borne. Deux sources aujourd'hui : le catalogue (jeux-catalogue.ts, téléchargés chez leur
// auteur puis vérifiés, jeux-installation.ts) et les jeux déjà installés que le joueur ajoute. Prévus,
// pas encore faits : un jeu intégré au logiciel (le jeu de rythme) et un émulateur avec sa ROM ; leurs
// entrées sont lues et gardées, sans être lancées par ce module.
//
// La liste est écrite dans jeux.json (dossier des données), dans l'ordre montré. Les programmes ajoutés
// par le joueur restent à leur place : jamais copiés, jamais effacés.

import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { catalogGame, type CatalogGame } from './jeux-catalogue';
import { GAME_PROFILES, PROFILE_KEYS, type GameKeys, type GameProfile } from './jeux-commandes';
import { gameInstallDir, gameSavesDir } from './jeux-installation';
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
  /** La manette de la borne (et son capteur de secousses) n'est pas lue par le jeu. */
  hideJoystick: boolean;
  /** 'ajoute' : le programme, chemin complet. */
  exe?: string;
  /** Fichier d'image dans GAMES_IMAGE_DIR. */
  image?: string;
  /** 'catalogue' : la version installée. */
  version?: string;
  /** 'integre' : nom du jeu intégré (prévu). */
  module?: string;
  /** 'emulateur' : émulateur et ROM (prévus). */
  emulator?: string;
  rom?: string;
  added: string;
  lastPlayed?: string;
}

export interface GamesStore {
  version: 1;
  games: GameEntry[];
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
  if (r.keys && typeof r.keys === 'object') {
    const keys = Object.fromEntries(Object.entries(r.keys as Record<string, unknown>).filter(([b, k]) => b in PROFILE_KEYS.aucun && typeof k === 'string'));
    if (Object.keys(keys).length) entry.keys = keys as Partial<GameKeys>;
  }
  return entry;
}

export function loadGames(dataDir: string): GamesStore {
  const { value } = readKeptJson(gamesFile(dataDir));
  const list = (value as { games?: unknown } | undefined)?.games;
  const games: GameEntry[] = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const entry = parseGameEntry(raw);
    if (entry && !games.some((g) => g.id === entry.id)) games.push(entry);
  }
  return { version: 1, games };
}

export function saveGames(dataDir: string, store: GamesStore): void {
  writeFileAtomic(gamesFile(dataDir), `${JSON.stringify(store, null, 2)}\n`);
}

/** Le jeu du catalogue à la liste (installé) ; déjà là : sa version suit, ses réglages restent. */
export function addCatalogEntry(store: GamesStore, game: CatalogGame, now = new Date()): GamesStore {
  const had = store.games.find((g) => g.id === game.id);
  if (had) return updateGameEntry(store, game.id, { version: game.version });
  const entry: GameEntry = { id: game.id, kind: 'catalogue', name: game.name, screen: 'backglass', profile: game.profile, hideJoystick: true, version: game.version, added: now.toISOString() };
  return { ...store, games: [...store.games, entry] };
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
  const taken = (id: string) => store.games.some((g) => g.id === id) || Boolean(catalogGame(id));
  let id = base;
  for (let i = 2; taken(id); i++) id = `${base}-${i}`;
  return id;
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

export function removeGameEntry(store: GamesStore, id: string): GamesStore {
  return { ...store, games: store.games.filter((g) => g.id !== id) };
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

/** Les touches du jeu : modèle, puis celles propres au jeu du catalogue (sur son modèle d'origine), puis les réglages. */
export function gameKeysOf(entry: Pick<GameEntry, 'id' | 'kind' | 'profile' | 'keys'>): GameKeys {
  const known = entry.kind === 'catalogue' ? catalogGame(entry.id) : undefined;
  return { ...PROFILE_KEYS[entry.profile], ...(known && known.profile === entry.profile ? known.keys : undefined), ...entry.keys };
}

/** Variables qui cachent aux jeux bâtis sur SDL les manettes autres que XInput (celle de la borne, son capteur de secousses). */
export const HIDE_JOYSTICK_ENV: Readonly<Record<string, string>> = {
  SDL_DIRECTINPUT_ENABLED: '0',
  SDL_JOYSTICK_RAWINPUT: '0',
  SDL_JOYSTICK_HIDAPI: '0',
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
 * (intégré, émulateur : prévus). `gamesDir` : dossier des jeux installés (jeux-installation.ts).
 */
export function gameLaunch(entry: GameEntry, gamesDir: string, screen: Pick<ScreenRect, 'width' | 'height'>): GameLaunch | undefined {
  const hide = entry.hideJoystick ? HIDE_JOYSTICK_ENV : {};
  if (entry.kind === 'ajoute') return entry.exe ? { exe: entry.exe, args: [], cwd: path.dirname(entry.exe), env: { ...hide } } : undefined;
  if (entry.kind !== 'catalogue') return undefined;
  const known = catalogGame(entry.id);
  if (!known) return undefined;
  const cwd = gameInstallDir(gamesDir, known.id);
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
