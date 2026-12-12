// Émulateurs (10/12/2026) : le moteur, sans écran. Un émulateur est décrit une fois (EmulatorDef : sa source
// officielle figée par une empreinte, ses jeux, ses sites) ; ici on l'installe dans le dossier des données
// (jamais dans l'installateur), on reprend celui qu'un autre programme a déjà posé, on reconnaît les jeux
// d'un dossier de ROM et on en fait des entrées de la liste Jeux. Aucune ROM n'est livrée, ni téléchargée
// par Cyber Pinball de lui-même : les fichiers viennent du joueur (un dossier à lui, ou le navigateur
// intégré qui range ce qu'il reçoit dans le dossier de ROM).
//
// Les écrans sont dans emulateurs-menu.ts ; ce qui est propre à MAME, dans mame.ts.

import { execFile, spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  fetchResumable,
  GameInstallError,
  gameId,
  gameLayoutOf,
  HIDE_JOYSTICK_ENV,
  needsAdmin,
  readKeptJson,
  renameWithRetry,
  ResumableError,
  t,
  writeFileAtomic,
  type ButtonsSource,
  type EmulatedInfo,
  type GameEntry,
  type GameInstallProgress,
  type GameLaunch,
  type GameScreen,
  type GamesStore,
} from '@cyberpinball/core';
import { MAME, mameArgs, mameControls, mameFolders, mameSnapshotArgs, mameSnapshotFile, mameSnapshotScript } from './mame';

export const EMULATORS_FILE = 'emulateurs.json';
const STAGING = '.preparation';
const DOWNLOADS = '.telechargements';
const MANIFEST = '.cyberpinball.json';
const REMOVE = { recursive: true, force: true, maxRetries: 5, retryDelay: 200 } as const;
const EXTRACT_TIMEOUT_MS = 10 * 60_000;
const RUN_TIMEOUT_MS = 2 * 60_000;

/** Un site proposé pour trouver des jeux d'un émulateur : le joueur peut ouvrir n'importe quelle autre adresse. */
export interface EmulatorSite {
  name: string;
  url: string;
  /** Ce que le site donne (dit au joueur). */
  readonly what: string;
}

/** Un jeu que l'émulateur reconnaît dans un fichier. */
export interface RecognizedGame {
  /** Nom court chez l'émulateur (« gridlee »). */
  rom: string;
  name: string;
  info: EmulatedInfo;
}

/** Lance l'émulateur avec ces arguments et rend ce qu'il écrit (sortie standard, même s'il termine en erreur). */
export type EmulatorRun = (exe: string, args: string[], signal?: AbortSignal) => Promise<string>;

export interface EmulatorDef {
  id: string;
  name: string;
  maker: string;
  /** Ce que cet émulateur joue, en une phrase. */
  readonly what: string;
  /** La source officielle : l'archive est prise là, et seulement là, puis vérifiée. */
  source: { page: string; url: string; version: string; size: number; sha256: string };
  /** Le programme, dans le dossier de l'installation. */
  exe: string;
  /** Extensions des fichiers de jeu. */
  extensions: readonly string[];
  /** Dossier des jeux de cet émulateur, sous son dossier (emulators/<id>/<romFolder>). */
  romFolder: string;
  sites: readonly EmulatorSite[];
  recognize(names: readonly string[], run: (args: string[]) => Promise<string>): Promise<RecognizedGame[]>;
}

/** Les émulateurs connus de cette version : MAME d'abord, d'autres ensuite. */
export const EMULATORS: readonly EmulatorDef[] = [MAME];

export function emulatorDef(id: string | undefined): EmulatorDef | undefined {
  return EMULATORS.find((e) => e.id === id);
}

// ---------- Où tout est rangé ----------

/** Les émulateurs sont sous <racine>/emulators (le dossier des données si la racine n'est pas connue). */
export function emulatorsFolder(root: string | undefined, dataDir: string): string {
  return path.join(root ?? dataDir, 'emulators');
}

/** emulators/<id> : les versions installées, les jeux et l'état propre à Cyber Pinball. */
export function emulatorHome(emulators: string, id: string): string {
  return path.join(emulators, safeId(id));
}

export function emulatorInstallDir(emulators: string, def: Pick<EmulatorDef, 'id' | 'source'>): string {
  return path.join(emulatorHome(emulators, def.id), def.source.version);
}

/** Le dossier où Cyber Pinball range les jeux qu'il reçoit (la porte d'entrée du navigateur intégré). */
export function defaultRomDir(emulators: string, def: Pick<EmulatorDef, 'id' | 'romFolder'>): string {
  return path.join(emulatorHome(emulators, def.id), def.romFolder);
}

/** Cfg, mémoires, photos de l'émulateur : les siennes ne sont pas touchées. */
export function emulatorStateDir(emulators: string, id: string): string {
  return path.join(emulatorHome(emulators, id), 'etat');
}

function safeId(id: string): string {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) throw new Error(`bad emulator id: ${id}`); // i18n-ignore : erreur interne
  return id;
}

// ---------- L'état ----------

/** Un émulateur sur la borne : posé par Cyber Pinball (`installe`) ou repris d'ailleurs (`repris`, laissé où il est). */
export interface EmulatorState {
  exe: string;
  version: string;
  origin: 'installe' | 'repris';
  /** Dossiers de jeux, le premier recevant les jeux reçus par le navigateur. */
  romDirs: string[];
}

export interface EmulatorsStore {
  version: 1;
  emulators: Record<string, EmulatorState>;
}

export function emulatorsFile(dataDir: string): string {
  return path.join(dataDir, EMULATORS_FILE);
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

export function loadEmulators(dataDir: string): EmulatorsStore {
  const { value } = readKeptJson(emulatorsFile(dataDir));
  const store: EmulatorsStore = { version: 1, emulators: {} };
  const list = (value as { emulators?: unknown } | undefined)?.emulators;
  if (!list || typeof list !== 'object') return store;
  for (const [id, raw] of Object.entries(list as Record<string, unknown>)) {
    if (!emulatorDef(id) || !raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const exe = text(r.exe);
    if (!exe) continue;
    const romDirs = Array.isArray(r.romDirs) ? r.romDirs.filter((d): d is string => typeof d === 'string' && d.trim() !== '') : [];
    store.emulators[id] = { exe, version: text(r.version) ?? '', origin: r.origin === 'repris' ? 'repris' : 'installe', romDirs };
  }
  return store;
}

export function saveEmulators(dataDir: string, store: EmulatorsStore): void {
  writeFileAtomic(emulatorsFile(dataDir), `${JSON.stringify(store, null, 2)}\n`);
}

/** L'émulateur de l'état dont le programme est bien là ; undefined : pas posé, ou déplacé. */
export function usableEmulator(store: EmulatorsStore, id: string): EmulatorState | undefined {
  const state = store.emulators[id];
  return state && fs.existsSync(state.exe) ? state : undefined;
}

/** Ajoute un dossier de jeux (sans doublon, sans casse) et le garde à sa place. */
export function withRomDir(state: EmulatorState, dir: string, first = false): EmulatorState {
  const same = (a: string, b: string) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
  const rest = state.romDirs.filter((d) => !same(d, dir));
  return { ...state, romDirs: first ? [dir, ...rest] : state.romDirs.some((d) => same(d, dir)) ? state.romDirs : [...rest, dir] };
}

// ---------- Lancer l'émulateur pour lui poser une question ----------

/** Lance `exe` avec `args` (sans fenêtre) et rend sa sortie standard ; une fin en erreur n'empêche pas de la lire. */
export const runEmulator: EmulatorRun = (exe, args, signal) =>
  new Promise((resolve, reject) => {
    execFile(exe, args, { cwd: path.dirname(exe), windowsHide: true, maxBuffer: 256 * 1024 * 1024, timeout: RUN_TIMEOUT_MS, encoding: 'utf8', ...(signal ? { signal } : {}) }, (error, stdout) => {
      if (error && !stdout) reject(error);
      else resolve(stdout);
    });
  });

/** La version qu'annonce un programme MAME (« 0.289 »), ou undefined : ce n'est pas MAME. */
export async function mameVersionOf(exe: string, run: EmulatorRun = runEmulator): Promise<string | undefined> {
  try {
    const out = await run(exe, ['-version']);
    return /^\s*(\d+\.\d+)\s/m.exec(out)?.[1];
  } catch {
    return undefined;
  }
}

// ---------- Reprendre un émulateur déjà là ----------

/** Les endroits où un MAME se trouve d'ordinaire, sans rien chercher d'autre sur le disque. */
export function commonEmulatorFolders(def: Pick<EmulatorDef, 'id'>, env: NodeJS.ProcessEnv = process.env): string[] {
  const id = def.id;
  const bases = [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA, env.USERPROFILE].filter((b): b is string => Boolean(b));
  const drives = ['C:', 'D:', 'E:'];
  return [
    ...drives.flatMap((d) => [`${d}\\${id}`, `${d}\\Emulators\\${id}`, `${d}\\emulateurs\\${id}`, `${d}\\LaunchBox\\Emulators\\${id}`, `${d}\\vPinball\\PinUPSystem\\Emulators\\${id}`]),
    ...bases.flatMap((b) => [path.join(b, id), path.join(b, id.toUpperCase())]),
  ];
}

/** Les programmes de l'émulateur déjà sur le poste : dossiers d'usage, raccourcis du Bureau qui le nomment. */
export function findExistingEmulator(def: Pick<EmulatorDef, 'id' | 'exe'>, shortcuts: readonly { name: string; exe: string }[], env: NodeJS.ProcessEnv = process.env, exists: (file: string) => boolean = fs.existsSync): string[] {
  const found: string[] = [];
  const add = (exe: string) => {
    if (exists(exe) && !found.some((f) => f.toLowerCase() === exe.toLowerCase())) found.push(exe);
  };
  for (const dir of commonEmulatorFolders(def, env)) add(path.join(dir, def.exe));
  for (const s of shortcuts) if (path.basename(s.exe).toLowerCase() === def.exe.toLowerCase()) add(s.exe);
  return found;
}

// ---------- Installer ----------

export interface EmulatorInstallOptions {
  fetch?: typeof fetch;
  signal?: AbortSignal;
  onProgress?(progress: GameInstallProgress): void;
  /** Ouvre l'archive reçue dans un dossier vide ; par défaut, l'archive auto-extractible se lance sur elle-même. */
  extract?(archive: string, target: string, signal?: AbortSignal): Promise<void>;
  now?(): Date;
}

/** L'archive auto-extractible (7-Zip) : `-o` donne le dossier, `-y` répond oui aux questions ; aucune fenêtre. */
function selfExtract(archive: string, target: string, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(archive, [`-o${target}`, '-y'], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'], timeout: EXTRACT_TIMEOUT_MS, ...(signal ? { signal } : {}) });
    let error = '';
    child.stderr?.on('data', (chunk: Buffer) => (error += chunk.toString().slice(0, 2000)));
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(error.trim() || `code ${code}`)))); // i18n-ignore : détail d'une erreur
  });
}

/**
 * Prend l'émulateur à sa source officielle, vérifie sa taille et son empreinte avant de l'ouvrir, le
 * pose dans emulators/<id>/<version> et rend son programme. Reprend un téléchargement coupé ; annulé :
 * rien ne reste ; fichier différent de celui prévu : effacé, rien n'est installé.
 */
export async function installEmulator(def: EmulatorDef, emulators: string, opts: EmulatorInstallOptions = {}): Promise<string> {
  const source = def.source;
  const home = emulatorHome(emulators, def.id);
  const part = path.join(emulators, DOWNLOADS, `${def.id}-${source.version}.exe.part`);
  const staging = path.join(emulators, STAGING, def.id);
  const report = (step: GameInstallProgress['step'], received: number) => opts.onProgress?.({ step, received, total: source.size });
  const cancelled = () => new GameInstallError(t('Téléchargement annulé.'), 'annule');
  // Essais sans opérateur : rien n'est pris sur le réseau ; l'avancement reste à 40 % jusqu'à l'arrêt.
  if (!opts.fetch && process.env.CYBERPINBALL_AUTOPILOT && process.env.CYBERPINBALL_TELECHARGER_JEUX !== '1') {
    report('telechargement', Math.round(source.size * 0.4));
    return new Promise<string>((_resolve, reject) => {
      if (opts.signal?.aborted) reject(cancelled());
      else opts.signal?.addEventListener('abort', () => reject(cancelled()), { once: true });
    });
  }
  const other = () => new GameInstallError(t('Le fichier reçu n’est pas celui prévu : il est effacé, rien n’est installé.'), 'empreinte');
  try {
    report('telechargement', 0);
    fs.mkdirSync(path.dirname(part), { recursive: true });
    let got: Awaited<ReturnType<typeof fetchResumable>>;
    try {
      got = await fetchResumable({
        url: source.url,
        part,
        size: source.size,
        hashes: ['sha256'],
        ...(opts.fetch ? { fetch: opts.fetch } : {}),
        ...(opts.signal ? { signal: opts.signal } : {}),
        onData: (received) => report('telechargement', received),
      });
    } catch (error) {
      const e = error instanceof ResumableError ? error : undefined;
      if (opts.signal?.aborted || e?.reason === 'aborted') throw cancelled();
      if (e?.reason === 'size') throw other();
      if (e?.reason === 'http') fs.rmSync(part, { force: true });
      throw new GameInstallError(t('Téléchargement impossible : {message}', { message: (error as Error).message }), 'reseau');
    }
    if (got.received !== source.size || got.sha256 !== source.sha256) {
      fs.rmSync(part, { force: true });
      throw other();
    }
    report('verification', source.size);
    if (opts.signal?.aborted) throw cancelled();

    report('installation', source.size);
    fs.rmSync(staging, REMOVE);
    const archive = path.join(staging, `${def.id}.exe`);
    const unpacked = path.join(staging, 'dossier');
    fs.mkdirSync(unpacked, { recursive: true });
    renameWithRetry(part, archive);
    try {
      await (opts.extract ?? selfExtract)(archive, unpacked, opts.signal);
    } catch (error) {
      if (opts.signal?.aborted) throw cancelled();
      throw new GameInstallError(t('Installation impossible : {message}', { message: (error as Error).message }), 'archive');
    }
    const exe = path.join(unpacked, def.exe);
    if (!fs.existsSync(exe)) throw new GameInstallError(t('L’archive reçue ne peut pas être ouverte.'), 'archive');
    if (needsAdmin(exe)) throw new GameInstallError(t('Ce programme demande les droits d’administrateur.'), 'admin');
    writeFileAtomic(path.join(unpacked, MANIFEST), `${JSON.stringify({ id: def.id, version: source.version, sha256: source.sha256, installedAt: (opts.now?.() ?? new Date()).toISOString() })}\n`);

    const target = emulatorInstallDir(emulators, def);
    fs.mkdirSync(home, { recursive: true });
    fs.rmSync(target, REMOVE);
    renameWithRetry(unpacked, target);
    return path.join(target, def.exe);
  } catch (error) {
    if (error instanceof GameInstallError) throw error;
    throw new GameInstallError(t('Installation impossible : {message}', { message: (error as Error).message }), 'archive');
  } finally {
    fs.rmSync(staging, REMOVE);
  }
}

/** Abandonne un téléchargement gardé pour être repris. */
export function dropEmulatorDownload(emulators: string, def: Pick<EmulatorDef, 'id' | 'source'>): void {
  fs.rmSync(path.join(emulators, DOWNLOADS, `${def.id}-${def.source.version}.exe.part`), { force: true });
}

// ---------- Les jeux d'un dossier ----------

/** Les fichiers de jeu d'un dossier (sans les sous-dossiers : MAME les range à plat), par nom court. */
export function romFilesIn(dir: string, extensions: readonly string[]): string[] {
  let names: string[];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return [];
  }
  const wanted = extensions.map((e) => `.${e.toLowerCase()}`);
  return names
    .filter((n) => wanted.includes(path.extname(n).toLowerCase()) && /^[A-Za-z0-9_.-]+$/.test(n))
    .map((n) => path.basename(n, path.extname(n)).toLowerCase())
    .filter((n, i, all) => n && all.indexOf(n) === i)
    .sort();
}

/** Les jeux que `def` reconnaît dans ces dossiers, sans ceux que la liste a déjà. */
export async function recognizeRoms(def: EmulatorDef, state: EmulatorState, store: GamesStore, run: EmulatorRun = runEmulator): Promise<RecognizedGame[]> {
  const known = new Set(store.games.filter((g) => g.kind === 'emulateur' && g.emulator === def.id).map((g) => g.rom));
  const names = [...new Set(state.romDirs.flatMap((d) => romFilesIn(d, def.extensions)))].filter((n) => !known.has(n));
  if (!names.length) return [];
  return def.recognize(names, (args) => run(state.exe, args));
}

/** L'écran d'un jeu d'après ce que l'émulateur dit : vertical, le playfield tourné ; horizontal, le fronton. */
export function screenOfInfo(info: Pick<EmulatedInfo, 'vertical'>): GameScreen {
  return info.vertical ? 'playfield' : 'backglass';
}

/** Les jeux reconnus ajoutés à la liste, après les autres, sans en refaire un déjà là. */
export function addRecognized(store: GamesStore, def: Pick<EmulatorDef, 'id'>, games: readonly RecognizedGame[], now = new Date()): { store: GamesStore; added: GameEntry[] } {
  let next = store;
  const added: GameEntry[] = [];
  for (const g of games) {
    if (next.games.some((e) => e.kind === 'emulateur' && e.emulator === def.id && e.rom === g.rom)) continue;
    const entry: GameEntry = {
      id: gameId(next, g.name),
      kind: 'emulateur',
      name: g.name,
      screen: screenOfInfo(g.info),
      profile: 'aucun',
      // Un jeu qui veut un joystick garde la manette du poste ; les autres jouent aux boutons de la borne.
      hideJoystick: !g.info.joystick,
      emulator: def.id,
      rom: g.rom,
      info: g.info,
      added: now.toISOString(),
    };
    next = { ...next, games: [...next.games, entry] };
    added.push(entry);
  }
  return { store: next, added };
}

// ---------- Lancer un jeu ----------

/** Le dossier où cette entrée garde ses photos et ses réglages d'émulateur. */
function stateOf(emulators: string, def: Pick<EmulatorDef, 'id'>): string {
  return emulatorStateDir(emulators, def.id);
}

/** La borne au moment de jouer. */
export interface EmulatedPlay {
  source: ButtonsSource;
  /** L'émulateur lit lui-même la manette (jeux-manette.ts, padIsNative). */
  native: boolean;
}

export interface EmulatedLaunch extends GameLaunch {
  /** Touche d'une action → touche à envoyer à sa place (mameControls). */
  wire: Record<string, string>;
}

/**
 * De quoi lancer le jeu : l'émulateur, ses dossiers à lui sous emulators/<id>/etat, et la configuration
 * des touches écrite avant la partie. undefined : l'émulateur n'est pas posé, ou ce n'est pas un jeu d'émulateur.
 */
export function emulatedLaunch(entry: GameEntry, store: EmulatorsStore, emulators: string, play: EmulatedPlay = { source: undefined, native: false }): EmulatedLaunch | undefined {
  const def = emulatorDef(entry.emulator);
  if (entry.kind !== 'emulateur' || !def || !entry.rom) return undefined;
  const state = usableEmulator(store, def.id);
  if (!state) return undefined;
  const dir = stateOf(emulators, def);
  const folders = mameFolders(dir);
  for (const f of Object.values(folders)) fs.mkdirSync(f, { recursive: true });
  const controls = mameControls(play.source, gameLayoutOf(entry, play.source), play.native);
  writeFileAtomic(path.join(folders.cfg, 'default.cfg'), controls.config);
  return {
    exe: state.exe,
    args: mameArgs({ romDirs: state.romDirs, state: dir, rom: entry.rom, joystick: play.native, mouse: Boolean(entry.info?.joystick) }),
    cwd: path.dirname(state.exe),
    env: play.native ? {} : { ...HIDE_JOYSTICK_ENV },
    wire: controls.wire,
  };
}

// ---------- La photo du jeu ----------

export interface SnapshotOptions {
  /** Un programme qui se lance et rend la main à sa fin ; essais : sans lancer MAME. */
  spawn?: (exe: string, args: string[], cwd: string, signal?: AbortSignal) => Promise<void>;
  delay?: number;
  signal?: AbortSignal;
}

const SNAPSHOT_DELAY_S = 8;

function runToEnd(exe: string, args: string[], cwd: string, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, { cwd, windowsHide: true, stdio: 'ignore', timeout: RUN_TIMEOUT_MS, ...(signal ? { signal } : {}) });
    child.on('error', reject);
    child.on('close', () => resolve());
  });
}

/**
 * Fait photographier le jeu par l'émulateur lui-même (sans vidéo ni son : rien n'apparaît) et rend la photo
 * mise de côté pour la liste ; undefined : pas de photo (le jeu garde le dessin de son modèle).
 * Jamais d'image prise ailleurs.
 */
export async function snapshotGame(entry: GameEntry, store: EmulatorsStore, emulators: string, into: string, opts: SnapshotOptions = {}): Promise<string | undefined> {
  const def = emulatorDef(entry.emulator);
  const state = def ? usableEmulator(store, def.id) : undefined;
  if (!def || !state || !entry.rom) return undefined;
  const dir = stateOf(emulators, def);
  const folders = mameFolders(dir);
  for (const f of Object.values(folders)) fs.mkdirSync(f, { recursive: true });
  const script = path.join(dir, 'photo.lua');
  writeFileAtomic(script, mameSnapshotScript());
  const photo = mameSnapshotFile(dir, entry.rom);
  fs.rmSync(photo, { force: true });
  const delay = opts.delay ?? SNAPSHOT_DELAY_S;
  try {
    await (opts.spawn ?? runToEnd)(state.exe, mameSnapshotArgs({ romDirs: state.romDirs, state: dir, rom: entry.rom, script, delay }), path.dirname(state.exe), opts.signal);
  } catch {
    return undefined;
  }
  if (!fs.existsSync(photo) || fs.statSync(photo).size < 200) return undefined;
  const file = `${entry.id}-arcade.png`;
  fs.mkdirSync(into, { recursive: true });
  fs.copyFileSync(photo, path.join(into, file));
  return file;
}
