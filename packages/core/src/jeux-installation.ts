// Jeux (04/12/2026) : installer et désinstaller un jeu du catalogue. Tout reste dans le dossier « Jeux »
// de la racine de Cyber Pinball, par utilisateur, sans installateur ni droits d'administrateur.
//
// L'archive est prise chez l'auteur, puis n'est ouverte que si sa taille et son empreinte SHA-256 sont
// celles figées au catalogue. Elle est dépliée à côté, contrôlée, et seulement alors mise en place.
//
//   Jeux/<id>/                    le jeu, avec .cyberpinball.json (ce qui y a été posé)
//   Jeux/sauvegardes/<id>/profil  dossier donné aux jeux qui savent y écrire ({saves})
//   Jeux/sauvegardes/<id>/jeu     fichiers créés ou changés dans le dossier du jeu, gardés à la
//                                 désinstallation et remis à la réinstallation
//
// Aucun fichier d'un jeu ajouté par le joueur n'est jamais touché : ce module ne connaît que « Jeux ».

import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { renameWithRetry, writeFileAtomic } from './atomicwrite';
import { copyTree } from './copytree';
import { t } from './i18n';
import { GAME_CATALOG, RETIRED_GAMES, type CatalogGame } from './jeux-catalogue';
import { itchSignedUrl, forgetFeraswheelGame, type RegistryDeps } from './jeux-feraswheel';
import { fetchResumable, ResumableError } from './resumable';
import { readZipEntries } from './romzip';
import { windowsTar } from './update';

export const GAMES_FOLDER = 'Jeux'; // i18n-ignore : nom de dossier
export const GAME_MANIFEST = '.cyberpinball.json';
const SAVES = 'sauvegardes';
const DOWNLOADS = '.telechargements';
const STAGING = '.preparation';
/** Une archive qui annonce plus que cela n'est pas dépliée. */
const UNPACKED_MAX = 2 * 1024 * 1024 * 1024;
const ENTRIES_MAX = 50_000;
const UNPACK_TIMEOUT_MS = 10 * 60_000;

export function gamesFolder(root: string | undefined, dataDir: string): string {
  return path.join(root ?? dataDir, GAMES_FOLDER);
}

function checkId(id: string): string {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id) || id === SAVES) throw new Error(`bad game id: ${id}`); // i18n-ignore : erreur interne
  return id;
}

export function gameInstallDir(gamesDir: string, id: string): string {
  return path.join(gamesDir, checkId(id));
}

export function gameSavesDir(gamesDir: string, id: string): string {
  return path.join(gamesDir, SAVES, checkId(id), 'profil');
}

function keptDir(gamesDir: string, id: string): string {
  return path.join(gamesDir, SAVES, checkId(id), 'jeu');
}

/** Ce qui est reçu d'un jeu en cours de téléchargement. */
export function gameDownloadPart(gamesDir: string, id: string): string {
  return path.join(gamesDir, DOWNLOADS, `${checkId(id)}.zip.part`);
}

export interface GameManifest {
  id: string;
  version: string;
  sha256: string;
  installedAt: string;
  /** Fichiers posés par l'installation : chemin relatif → [taille, date]. */
  files: Record<string, [number, number]>;
  /** Empreintes des archives des bibliothèques posées avec le jeu. */
  libraries?: string[];
}

export function readGameManifest(gamesDir: string, id: string): GameManifest | undefined {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(gameInstallDir(gamesDir, id), GAME_MANIFEST), 'utf8')) as GameManifest;
    return raw && typeof raw.version === 'string' && raw.files && typeof raw.files === 'object' ? raw : undefined;
  } catch {
    return undefined;
  }
}

/** Le programme du jeu, relatif à son dossier d'installation (sous son dossier d'origine pour un jeu imbriqué). */
export function gameProgram(game: Pick<CatalogGame, 'folder' | 'exe' | 'nest'>): string {
  return game.nest ? `${game.folder}/${game.exe}` : game.exe;
}

/** Posé sur la borne, mais d’une version ou de bibliothèques qui ne sont plus celles du catalogue. */
export function isGameOutdated(gamesDir: string, game: CatalogGame): boolean {
  return !isGameInstalled(gamesDir, game) && Boolean(readGameManifest(gamesDir, game.id)) && fs.existsSync(path.join(gameInstallDir(gamesDir, game.id), gameProgram(game)));
}

/** Le jeu est-il en place, dans la version du catalogue, avec son programme et ses bibliothèques ? */
export function isGameInstalled(gamesDir: string, game: CatalogGame): boolean {
  const manifest = readGameManifest(gamesDir, game.id);
  if (manifest?.version !== game.version || !fs.existsSync(path.join(gameInstallDir(gamesDir, game.id), gameProgram(game)))) return false;
  return (game.libraries ?? []).every((lib) => Array.isArray(manifest.libraries) && manifest.libraries.includes(lib.sha256));
}

export type GameInstallStep = 'telechargement' | 'verification' | 'installation';

export interface GameInstallProgress {
  step: GameInstallStep;
  received: number;
  total: number;
}

export type GameInstallFailure = 'reseau' | 'empreinte' | 'archive' | 'admin' | 'annule';

export class GameInstallError extends Error {
  constructor(
    message: string,
    readonly reason: GameInstallFailure,
  ) {
    super(message);
  }
}

export interface GameInstallOptions {
  fetch?: typeof fetch;
  signal?: AbortSignal;
  onProgress?(progress: GameInstallProgress): void;
  /** Dépliage d'un zip dans un dossier vide (tar.exe de Windows par défaut). */
  extract?(zip: string, target: string, signal?: AbortSignal): Promise<void>;
  now?(): Date;
}

function unpack(zip: string, target: string, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(windowsTar(), ['-x', '-f', zip, '-C', target], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'], timeout: UNPACK_TIMEOUT_MS, ...(signal ? { signal } : {}) });
    let said = '';
    child.stderr?.on('data', (d) => (said = (said + String(d)).slice(-2000)));
    let failed: Error | undefined;
    child.once('error', (e) => (failed = e));
    // « close » vient toujours, après « error » aussi : le dossier n'est effacé qu'une fois tar parti.
    child.once('close', (code) => (code === 0 && !failed ? resolve() : reject(failed ?? new Error(said.trim() || `tar ${code}`))));
  });
}

/** Refuse une archive qui écrirait hors du dossier de préparation, ou démesurée. */
export function checkGameArchive(zip: string, game: Pick<CatalogGame, 'folder' | 'exe'>): void {
  checkArchive(zip, `${game.folder}/${game.exe}`);
}

/** Idem, pour une archive qui doit contenir le fichier `member`. */
function checkArchive(zip: string, member: string): void {
  const entries = readZipEntries(zip);
  const bad = () => new GameInstallError(t('L’archive reçue ne peut pas être ouverte.'), 'archive');
  if (!entries?.length || entries.length > ENTRIES_MAX) throw bad();
  let size = 0;
  let found = false;
  const wanted = member.toLowerCase();
  for (const entry of entries) {
    const parts = entry.name.split('/');
    if (entry.name.startsWith('/') || entry.name.includes(':') || parts.includes('..')) throw bad();
    size += entry.size;
    if (entry.name.toLowerCase() === wanted) found = true;
  }
  if (!found || size > UNPACKED_MAX) throw bad();
}

/** Fichiers d'un dossier, chemins relatifs avec « / ». Un lien n'est pas suivi : il est signalé. */
function walk(dir: string, onLink: (rel: string) => void = () => undefined, rel = ''): string[] {
  const out: string[] = [];
  for (const item of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const at = rel ? `${rel}/${item.name}` : item.name;
    if (item.isSymbolicLink()) onLink(at);
    else if (item.isDirectory()) out.push(...walk(dir, onLink, at));
    else out.push(at);
  }
  return out;
}

function manifestFiles(dir: string): GameManifest['files'] {
  const files: GameManifest['files'] = {};
  for (const rel of walk(dir, () => {
    throw new GameInstallError(t('L’archive reçue ne peut pas être ouverte.'), 'archive');
  })) {
    const stat = fs.statSync(path.join(dir, rel));
    files[rel] = [stat.size, Math.round(stat.mtimeMs)];
  }
  return files;
}

/** Met de côté ce que le jeu (ou le joueur) a créé ou changé dans son dossier. Rend le nombre de fichiers. */
function keepOwnFiles(gamesDir: string, id: string): number {
  const dir = gameInstallDir(gamesDir, id);
  if (!fs.existsSync(dir)) return 0;
  const posed = readGameManifest(gamesDir, id)?.files ?? {};
  let kept = 0;
  for (const rel of walk(dir)) {
    if (rel === GAME_MANIFEST) continue;
    const from = path.join(dir, rel);
    const was = Object.hasOwn(posed, rel) ? posed[rel] : undefined;
    const stat = fs.statSync(from);
    if (was && was[0] === stat.size && Math.abs(was[1] - stat.mtimeMs) < 1000) continue;
    const to = path.join(keptDir(gamesDir, id), rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
    kept++;
  }
  return kept;
}

function restoreOwnFiles(gamesDir: string, id: string): void {
  const from = keptDir(gamesDir, id);
  if (fs.existsSync(from)) copyTree(from, gameInstallDir(gamesDir, id));
}

/** Motifs d'arrêt (AbortController.abort) qui gardent ce qui est reçu : pause du gestionnaire, fermeture de Cyber Pinball. */
const KEEP_REASONS: readonly unknown[] = ['pause', 'stop'];

const REMOVE = { recursive: true, force: true, maxRetries: 5, retryDelay: 200 } as const;

/** Abandonne un téléchargement gardé pour être repris. */
export function dropGameDownload(gamesDir: string, id: string): void {
  fs.rmSync(gameDownloadPart(gamesDir, id), { force: true });
}

/**
 * Télécharge, vérifie et met en place un jeu du catalogue. Coupure du réseau : ce qui est reçu reste,
 * l'essai suivant reprend là, comme après un arrêt 'pause' ou 'stop'. Fichier différent de celui prévu :
 * effacé, rien n'est installé. Annulé : rien ne reste.
 */
export async function installCatalogGame(game: CatalogGame, gamesDir: string, opts: GameInstallOptions = {}): Promise<string> {
  const part = gameDownloadPart(gamesDir, game.id);
  const zip = part.slice(0, -'.part'.length);
  const staging = path.join(gamesDir, STAGING, checkId(game.id));
  const libraries = game.libraries ?? [];
  const total = libraries.reduce((sum, lib) => sum + lib.size, game.size);
  const report = (step: GameInstallStep, received: number) => opts.onProgress?.({ step, received, total });
  const cancelled = () => new GameInstallError(t('Téléchargement annulé.'), 'annule');
  // Essais sans opérateur : rien n'est pris sur le réseau ; l'avancement reste à 40 % jusqu'à l'arrêt.
  if (!opts.fetch && process.env.CYBERPINBALL_AUTOPILOT && process.env.CYBERPINBALL_TELECHARGER_JEUX !== '1') {
    report('telechargement', Math.round(total * 0.4));
    return new Promise<string>((_resolve, reject) => {
      if (opts.signal?.aborted) reject(cancelled());
      else opts.signal?.addEventListener('abort', () => reject(cancelled()), { once: true });
    });
  }
  /** Prend `url` dans `into`, et le rend seulement si sa taille et son empreinte sont celles prévues. */
  const receive = async (file: { url: string; size: number; sha256: string }, into: string, before: number) => {
    const other = () => new GameInstallError(t('Le fichier reçu n’est pas celui prévu : il est effacé, rien n’est installé.'), 'empreinte');
    let got: Awaited<ReturnType<typeof fetchResumable>>;
    try {
      got = await fetchResumable({
        url: file.url,
        part: into,
        size: file.size,
        hashes: ['sha256'],
        ...(opts.fetch ? { fetch: opts.fetch } : {}),
        ...(opts.signal ? { signal: opts.signal } : {}),
        onData: (received) => report('telechargement', before + received),
      });
    } catch (error) {
      const e = error instanceof ResumableError ? error : undefined;
      if (opts.signal?.aborted || e?.reason === 'aborted') throw cancelled();
      if (e?.reason === 'size') throw other();
      if (e?.reason === 'http') fs.rmSync(into, { force: true });
      throw new GameInstallError(t('Téléchargement impossible : {message}', { message: (error as Error).message }), 'reseau');
    }
    if (got.received !== file.size || got.sha256 !== file.sha256) {
      fs.rmSync(into, { force: true });
      throw other();
    }
  };
  const dig = async (archive: string, into: string) => {
    fs.mkdirSync(into, { recursive: true });
    try {
      await (opts.extract ?? unpack)(archive, into, opts.signal);
    } catch (error) {
      if (opts.signal?.aborted) throw cancelled();
      throw new GameInstallError(t('Installation impossible : {message}', { message: (error as Error).message }), 'archive');
    }
  };
  try {
    report('telechargement', 0);
    // itch.io : l'adresse signée ne vaut qu'une minute, elle est demandée juste avant le fichier.
    let url = game.url;
    if (game.itch) {
      try {
        url = await itchSignedUrl({ page: game.page, upload: game.itch.upload }, { ...(opts.fetch ? { fetch: opts.fetch } : {}), ...(opts.signal ? { signal: opts.signal } : {}) });
      } catch (error) {
        if (opts.signal?.aborted) throw cancelled();
        throw new GameInstallError((error as Error).message, 'reseau');
      }
    }
    await receive({ ...game, url }, part, 0);
    // Les bibliothèques, petites, sont reprises entières à chaque essai.
    const parts = path.join(staging, 'bibliotheques');
    fs.rmSync(staging, REMOVE);
    fs.mkdirSync(parts, { recursive: true });
    let before = game.size;
    for (const [i, lib] of libraries.entries()) {
      await receive(lib, path.join(parts, `${i}.zip`), before);
      before += lib.size;
    }
    report('verification', total);
    renameWithRetry(part, zip);
    checkGameArchive(zip, game);
    if (opts.signal?.aborted) throw cancelled();

    report('installation', total);
    const main = path.join(staging, 'jeu');
    await dig(zip, main);
    const unpacked = path.join(main, game.folder);
    for (const [i, lib] of libraries.entries()) {
      const archive = path.join(parts, `${i}.zip`);
      checkArchive(archive, lib.member);
      const into = path.join(parts, String(i));
      await dig(archive, into);
      fs.mkdirSync(path.dirname(path.join(unpacked, lib.to)), { recursive: true });
      fs.copyFileSync(path.join(into, lib.member), path.join(unpacked, lib.to));
    }
    const exe = path.join(unpacked, game.exe);
    if (!fs.existsSync(exe)) throw new GameInstallError(t('L’archive reçue ne peut pas être ouverte.'), 'archive');
    if (needsAdmin(exe)) throw new GameInstallError(t('Ce jeu demande les droits d’administrateur.'), 'admin');
    // Jeu imbriqué : le dossier du jeu garde son nom sous un dossier à lui, qui reçoit ce que le jeu écrit à côté.
    let root = unpacked;
    if (game.nest) {
      root = path.join(staging, 'enveloppe');
      fs.mkdirSync(root, { recursive: true });
      renameWithRetry(unpacked, path.join(root, game.folder));
    }
    const manifest: GameManifest = { id: game.id, version: game.version, sha256: game.sha256, installedAt: (opts.now?.() ?? new Date()).toISOString(), files: manifestFiles(root), ...(libraries.length ? { libraries: libraries.map((lib) => lib.sha256) } : {}) };
    writeFileAtomic(path.join(root, GAME_MANIFEST), `${JSON.stringify(manifest)}\n`);

    const target = gameInstallDir(gamesDir, game.id);
    keepOwnFiles(gamesDir, game.id);
    fs.rmSync(target, REMOVE);
    renameWithRetry(root, target);
    restoreOwnFiles(gamesDir, game.id);
    return target;
  } catch (error) {
    if (error instanceof GameInstallError) {
      if (error.reason === 'annule' && !KEEP_REASONS.includes(opts.signal?.reason)) fs.rmSync(part, { force: true });
      throw error;
    }
    throw new GameInstallError(t('Installation impossible : {message}', { message: (error as Error).message }), 'archive');
  } finally {
    fs.rmSync(staging, REMOVE);
    fs.rmSync(zip, { force: true });
  }
}

/** Les jeux sortis du catalogue que Cyber Pinball avait installés sont désinstallés (plus aucun écran ne le permettrait) ; rend leurs identités. */
export function removeRetiredGames(gamesDir: string): string[] {
  return RETIRED_GAMES.filter((id) => {
    dropGameDownload(gamesDir, id);
    // Sans le relevé de l'installation, ce dossier n'est pas le nôtre : il reste.
    if (readGameManifest(gamesDir, id)?.id !== id) return false;
    uninstallCatalogGame(gamesDir, id);
    return true;
  });
}

/** Retire un jeu installé ; ce qu'il a écrit dans son dossier reste dans Jeux/sauvegardes. */
export function uninstallCatalogGame(gamesDir: string, id: string, registry?: RegistryDeps): { kept: number } {
  const kept = keepOwnFiles(gamesDir, id);
  fs.rmSync(gameInstallDir(gamesDir, id), REMOVE);
  dropGameDownload(gamesDir, id);
  const known = GAME_CATALOG.find((g) => g.id === id);
  if (known?.unity) forgetFeraswheelGame({ id, unity: known.unity }, registry);
  return { kept };
}

const ELEVATION = /requestedExecutionLevel\b[^>]{0,200}?\blevel\s*=\s*["'](?:requireAdministrator|highestAvailable)["']/;
const SCAN_CHUNK = 1024 * 1024;
const SCAN_OVERLAP = 1024;

/** Ce programme demande-t-il une élévation (son manifeste, dans le fichier ou à côté) ? Il n'est alors jamais lancé. */
export function needsAdmin(exe: string): boolean {
  try {
    if (ELEVATION.test(fs.readFileSync(`${exe}.manifest`, 'latin1'))) return true;
  } catch {
    // Pas de manifeste à côté : celui du programme fait foi.
  }
  let fd: number | undefined;
  try {
    fd = fs.openSync(exe, 'r');
    const buf = Buffer.alloc(SCAN_CHUNK + SCAN_OVERLAP);
    let carried = 0;
    for (let at = 0; ; ) {
      const n = fs.readSync(fd, buf, carried, SCAN_CHUNK, at);
      if (n <= 0) return false;
      const end = carried + n;
      if (ELEVATION.test(buf.toString('latin1', 0, end))) return true;
      at += n;
      carried = Math.min(SCAN_OVERLAP, end);
      buf.copy(buf, 0, end - carried, end);
    }
  } catch {
    return false;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}
