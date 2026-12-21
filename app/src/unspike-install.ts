// Installer UnSpike pour le joueur (ou reprendre le sien), l'inscrire pour Visual Pinball et le retirer.
// Sans écran. Le dossier installé ne porte pas la version : cartes (roms\), records et réglages
// (nvram\, config\) restent d'une version à l'autre et après un retrait.

import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

import { ENGINE_FILES, fetchResumable, readKeptJson, readZipEntries, renameWithRetry, ResumableError, t, writeFileAtomic } from '@cyberpinball/core';

import { cancelledError, requireSpace, SpikeError, unzipHashed } from './unspike-files';

/** La publication officielle, figée par sa taille et son empreinte. */
export const UNSPIKE_SOURCE = {
  page: 'https://github.com/mGGk-fr/unspike-emulator',
  url: 'https://github.com/mGGk-fr/unspike-emulator/releases/download/v1.3.0-beta.2/UnSpike-1.3.0-beta.2.zip',
  version: '1.3.0-beta.2',
  size: 30099785,
  sha256: 'fdede06a5f74c9d62a9267c58eb9fd0e13ad472f49a7e3095ac0202908d24722',
} as const;

const DLL = 'unspike-vpx.dll';
const REMOVE = { recursive: true, force: true, maxRetries: 5, retryDelay: 200 } as const;
/** Ce qui est au joueur dans le dossier d'UnSpike : jamais remplacé ni effacé. */
const PLAYER_DIRS = ['roms', 'nvram', 'config', 'logs', 'vpx'];

export interface SpikeState {
  dll: string;
  version: string;
  /** « repris » : l'installation du joueur, laissée où elle est. */
  origin: 'installe' | 'repris';
  /** Installation reprise : le joueur accepte que la fenêtre du jeu Stern soit placée (screen.ini, unspike-screen.ts). */
  screen?: boolean;
}

/** Ce que le poste fait pour nous ; les essais le remplacent (aucun registre réel). */
export interface SpikeRegistry {
  registered(): string | undefined;
  /** regsvr32 : la DLL écrit elle-même sous HKCU, sans administrateur. */
  register(dll: string): Promise<void>;
  unregister(dll: string): Promise<void>;
}

function regsvr32(args: string[]): Promise<void> {
  const exe = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'regsvr32.exe');
  return new Promise((resolve, reject) => {
    execFile(exe, args, { windowsHide: true, timeout: 60_000 }, (error) => (error ? reject(new SpikeError(t('UnSpike n’a pas pu être inscrit pour Visual Pinball.'), 'outil')) : resolve()));
  });
}

/** Pas `windowsRegistry` : ce nom est celui du registre de VPX 10 (vpx-gere.ts), que la garde registre-emprunt suit à la trace. */
export function spikeSystemRegistry(registered: () => string | undefined): SpikeRegistry {
  return { registered, register: (dll) => regsvr32(['/s', dll]), unregister: (dll) => regsvr32(['/s', '/u', dll]) };
}

export const spikeHome = (emulators: string) => path.join(emulators, 'unspike', 'app');
const stateFile = (dataDir: string) => path.join(dataDir, 'unspike.json');
const same = (a: string, b: string) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
export const spikeComplete = (dll: string) => [dll, ...ENGINE_FILES.map((f) => path.join(path.dirname(dll), ...f.split('\\')))].every((f) => fs.existsSync(f));

export function loadSpikeState(dataDir: string): SpikeState | undefined {
  const v = readKeptJson(stateFile(dataDir)).value as Partial<SpikeState> | undefined;
  return v && typeof v.dll === 'string' && v.dll ? { dll: v.dll, version: String(v.version ?? ''), origin: v.origin === 'repris' ? 'repris' : 'installe', ...(v.screen === true ? { screen: true } : {}) } : undefined;
}

export function saveSpikeState(dataDir: string, state: SpikeState | undefined): void {
  if (state) writeFileAtomic(stateFile(dataDir), `${JSON.stringify(state, null, 2)}\n`);
  else fs.rmSync(stateFile(dataDir), { force: true });
}

/** L'installation du joueur, hors de notre dossier, inscrite et complète : à reprendre telle quelle. */
export function existingSpike(emulators: string, registry: Pick<SpikeRegistry, 'registered'>): string | undefined {
  const dll = registry.registered();
  return dll && !same(dll, path.join(spikeHome(emulators), DLL)) && spikeComplete(dll) ? dll : undefined;
}

export interface SpikeInstallOptions {
  registry: SpikeRegistry;
  fetch?: typeof fetch;
  signal?: AbortSignal;
  onProgress?(step: 'telechargement' | 'installation', received: number, total: number): void;
  free?(dir: string): number | undefined;
  /** Source remplacée par les essais (petite archive fictive). */
  source?: { url: string; version: string; size: number; sha256: string };
}

async function download(emulators: string, opts: SpikeInstallOptions, source: NonNullable<SpikeInstallOptions['source']>): Promise<string> {
  const part = path.join(emulators, '.telechargements', `unspike-${source.version}.zip.part`);
  const other = () => new SpikeError(t('Le fichier reçu n’est pas celui prévu : il est effacé, rien n’est installé.'), 'empreinte');
  fs.mkdirSync(path.dirname(part), { recursive: true });
  try {
    const got = await fetchResumable({
      url: source.url,
      part,
      size: source.size,
      hashes: ['sha256'],
      ...(opts.fetch ? { fetch: opts.fetch } : {}),
      ...(opts.signal ? { signal: opts.signal } : {}),
      onData: (received) => opts.onProgress?.('telechargement', received, source.size),
    });
    if (got.received !== source.size || got.sha256 !== source.sha256) throw other();
    return part;
  } catch (error) {
    if (opts.signal?.aborted) throw cancelledError();
    const e = error instanceof ResumableError ? error : undefined;
    if (error instanceof SpikeError || e?.reason === 'size') {
      fs.rmSync(part, { force: true });
      throw other();
    }
    // Coupure : ce qui est arrivé est gardé et repris au prochain essai.
    if (e?.reason === 'http') fs.rmSync(part, { force: true });
    const why = e?.reason === 'http'
      ? t('Téléchargement impossible : {message}', { message: (error as Error).message })
      : t('Téléchargement impossible : vérifie ta connexion à Internet, puis réessaie.');
    throw new SpikeError(why, 'reseau');
  }
}

/**
 * Reprend l'UnSpike du joueur s'il en a un, sinon télécharge la publication officielle, la contrôle,
 * la pose et l'inscrit. Une inscription qui désigne autre chose d'existant n'est jamais remplacée ici.
 */
export async function installSpike(emulators: string, dataDir: string, opts: SpikeInstallOptions): Promise<SpikeState> {
  const found = existingSpike(emulators, opts.registry);
  if (found) {
    const state: SpikeState = { dll: found, version: '', origin: 'repris', screen: true };
    saveSpikeState(dataDir, state);
    return state;
  }
  const source = opts.source ?? UNSPIKE_SOURCE;
  const home = spikeHome(emulators);
  const dll = path.join(home, DLL);
  const current = opts.registry.registered();
  if (current && !same(current, dll) && fs.existsSync(current)) {
    throw new SpikeError(t('Un autre UnSpike est inscrit sur ce PC, mais il est incomplet ({file}). Répare-le ou retire-le, puis recommence.', { file: current }), 'accord');
  }
  requireSpace(emulators, source.size * 8, opts.free);
  const zip = await download(emulators, opts, source);
  const staging = path.join(emulators, '.preparation', 'unspike');
  try {
    fs.rmSync(staging, REMOVE);
    opts.onProgress?.('installation', source.size, source.size);
    const entries = (readZipEntries(zip) ?? []).filter((e) => !e.name.endsWith('/'));
    const marker = entries.find((e) => e.name.split('/').pop()!.toLowerCase() === DLL);
    if (!marker) throw new SpikeError(t('L’archive reçue ne peut pas être ouverte.'), 'archive');
    // L'archive a tout à sa racine ou dans un dossier : la DLL dit lequel.
    const prefix = marker.name.slice(0, marker.name.length - DLL.length);
    for (const entry of entries) {
      if (!entry.name.startsWith(prefix)) continue;
      const parts = entry.name.slice(prefix.length).split('/');
      if (parts.some((p) => !p || p === '..' || p === '.' || /[:\\]/.test(p))) throw new SpikeError(t('L’archive reçue ne peut pas être ouverte.'), 'archive');
      await unzipHashed(zip, entry, path.join(staging, ...parts), () => undefined, opts.signal ? { signal: opts.signal } : {});
    }
    if (!spikeComplete(path.join(staging, DLL))) throw new SpikeError(t('L’archive reçue est incomplète.'), 'archive');
    if (opts.signal?.aborted) throw cancelledError();
    fs.mkdirSync(home, { recursive: true });
    for (const name of fs.readdirSync(staging)) {
      const target = path.join(home, name);
      if (PLAYER_DIRS.includes(name.toLowerCase()) && fs.existsSync(target)) continue;
      fs.rmSync(target, REMOVE);
      renameWithRetry(path.join(staging, name), target);
    }
    for (const name of PLAYER_DIRS) fs.mkdirSync(path.join(home, name), { recursive: true });
    fs.rmSync(zip, { force: true });
  } finally {
    fs.rmSync(staging, REMOVE);
  }
  await opts.registry.register(dll);
  const state: SpikeState = { dll, version: source.version, origin: 'installe' };
  saveSpikeState(dataDir, state);
  return state;
}

/**
 * Retire UnSpike : le programme qu'on a posé et l'inscription, si c'est toujours la nôtre. Cartes, records
 * et réglages restent. Une installation reprise est seulement oubliée.
 */
export async function removeSpike(emulators: string, dataDir: string, registry: SpikeRegistry): Promise<void> {
  const state = loadSpikeState(dataDir);
  const home = spikeHome(emulators);
  const dll = path.join(home, DLL);
  if (state?.origin !== 'repris') {
    const current = registry.registered();
    if (current && same(current, dll) && fs.existsSync(dll)) await registry.unregister(dll);
    if (fs.existsSync(home)) {
      for (const name of fs.readdirSync(home)) if (!PLAYER_DIRS.includes(name.toLowerCase())) fs.rmSync(path.join(home, name), REMOVE);
    }
  }
  saveSpikeState(dataDir, undefined);
}
