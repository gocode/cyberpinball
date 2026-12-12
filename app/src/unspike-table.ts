// La copie préparée d'une table : son propre dossier à côté de l'originale, avec UnSpike.vbs, son
// fronton et ses réglages. L'originale et son dossier ne sont que lus. PuP-Pack et cGameName d'origine
// sont gardés par la préparation : la copie trouve le pack de l'originale sans rien y changer.

import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

import { copyTree, PUP_FOLDER, readVpxScript, renameWithRetry, spikeMap, t } from '@cyberpinball/core';

import { cancelledError, requireSpace, SpikeError } from './unspike-files';

const TOOL = 'unspike-vpxtool.exe';
const REMOVE = { recursive: true, force: true, maxRetries: 5, retryDelay: 200 } as const;
/** Sous-dossiers qu'une table rangée seule dans son dossier emporte avec elle. */
const TABLE_DIRS = [PUP_FOLDER, 'music', 'altcolor', 'altsound', 'pinmame'];
/** Fichiers de même nom que la table, renommés avec la copie (jamais le .vbs : il remplacerait le script préparé). */
const SIDE_FILES = ['.directb2s', '.ini', '.pov', '.res'];

/** <application>\natif\unspike une fois fabriquée ; sinon l'outil construit et le script des sources du dépôt. */
export function toolFiles(appDir: string, exists: (f: string) => boolean = fs.existsSync): { exe: string; vbs: string } | undefined {
  const packed = path.join(appDir, 'natif', 'unspike');
  const built = path.join(appDir, '..', 'build', 'unspike-vpxtool', 'Release');
  const sources = path.join(appDir, '..', 'packages', 'unspike-vpxtool', 'vendor', 'compat', 'vpx');
  return [
    { exe: path.join(packed, TOOL), vbs: path.join(packed, 'UnSpike.vbs') },
    { exe: path.join(built, TOOL), vbs: path.join(sources, 'UnSpike.vbs') },
  ].find((f) => exists(f.exe) && exists(f.vbs));
}

export type RunTool = (exe: string, args: string[], signal?: AbortSignal) => Promise<{ code: number; output: string }>;

export const runTool: RunTool = (exe, args, signal) =>
  new Promise((resolve) => {
    execFile(exe, args, { cwd: path.dirname(exe), windowsHide: true, timeout: 10 * 60_000, maxBuffer: 16 * 1024 * 1024, ...(signal ? { signal } : {}) }, (error, stdout, stderr) =>
      resolve({ code: error ? (typeof error.code === 'number' ? error.code : 1) : 0, output: `${stdout}\n${stderr}`.trim() }),
    );
  });

export interface PrepareOptions {
  table: string;
  /** Cartes de table gardées avec ses faits (ScriptFacts.spikeMaps). */
  maps: readonly string[];
  /** Jeu de la carte SD rangée. */
  game: string;
  /** unspike-vpxtool.exe et UnSpike.vbs. */
  tool: { exe: string; vbs: string };
  /** Dossier des tables : la copie y a son propre dossier, seul endroit que la roue lit. */
  tablesDir?: string;
  run?: RunTool;
  signal?: AbortSignal;
  free?(dir: string): number | undefined;
}

export interface PreparedTable {
  /** La copie (.vpx). */
  copy: string;
  /** Un .vbs à côté de l'originale porte des corrections que la copie n'a pas. */
  droppedVbs?: string;
}

function sizeOfTree(dir: string): number {
  return fs.readdirSync(dir, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? sizeOfTree(path.join(dir, e.name)) : fs.statSync(path.join(dir, e.name)).size), 0);
}

function changedVbs(table: string): string | undefined {
  const file = table.replace(/\.vpx$/i, '.vbs');
  if (!fs.existsSync(file)) return undefined;
  const flat = (s: string) => s.replace(/\s+/g, ' ').trim();
  const inside = readVpxScript(table);
  return inside !== undefined && flat(fs.readFileSync(file, 'latin1')) === flat(inside) ? undefined : path.basename(file);
}

/**
 * Le dossier de la copie et ce qu'elle emporte. La roue ne lit qu'un niveau sous le dossier des tables :
 * une table d'un dossier à plusieurs tables, ou posée à sa racine, garde sa copie à ce niveau.
 */
export function spikeCopyPlace(table: string, tablesDir?: string): { target: string; name: string; parent: string; extras: string[] } {
  const source = path.resolve(table);
  const folder = path.dirname(source);
  const stem = path.basename(source, path.extname(source));
  const alone = fs.readdirSync(folder).filter((f) => /\.vpx$/i.test(f)).length === 1;
  const atRoot = tablesDir !== undefined && path.resolve(tablesDir).toLowerCase() === folder.toLowerCase();
  // Sans dossier des tables connu : dossier voisin d'une table seule, sinon sous-dossier du dossier commun.
  const parent = tablesDir !== undefined ? path.resolve(tablesDir) : alone ? path.dirname(folder) : folder;
  const name = `${alone && !atRoot ? path.basename(folder) : stem} (UnSpike)`;
  // Les dossiers à côté d'une table à la racine sont ceux de toutes les tables : rien n'en est emporté.
  const carries = !atRoot && (alone || tablesDir !== undefined);
  const extras = carries ? fs.readdirSync(folder, { withFileTypes: true }).filter((e) => e.isDirectory() && TABLE_DIRS.includes(e.name.toLowerCase())).map((e) => e.name) : [];
  return { target: path.join(parent, name), name, parent, extras };
}

/**
 * Crée « <table> (UnSpike) » à côté de la table (spikeCopyPlace). Tout est écrit dans
 * un dossier de travail, renommé à la fin : une coupure ou un refus ne laisse aucune demi-table.
 */
export async function prepareSpikeTable(opts: PrepareOptions): Promise<PreparedTable> {
  const source = path.resolve(opts.table);
  const folder = path.dirname(source);
  const stem = path.basename(source, path.extname(source));
  const stems = opts.maps.filter((m) => spikeMap(m)?.game === opts.game);
  if (!stems.length) throw new SpikeError(t('UnSpike ne sait pas préparer cette table avec cette carte.'), 'table');
  if (!fs.existsSync(opts.tool.exe)) throw new SpikeError(t('L’outil de préparation manque dans Cyber Pinball. Réinstalle la dernière version.'), 'outil');
  const { target, name, parent, extras } = spikeCopyPlace(source, opts.tablesDir);
  if (fs.existsSync(target)) throw new SpikeError(t('Le dossier {folder} existe déjà : la copie a déjà été préparée.', { folder: target }), 'table');
  requireSpace(parent, fs.statSync(source).size * 1.2 + extras.reduce((n, d) => n + sizeOfTree(path.join(folder, d)), 0), opts.free);

  const staging = path.join(parent, `.${name}.preparation`);
  try {
    fs.rmSync(staging, REMOVE);
    fs.mkdirSync(staging, { recursive: true });
    const done = await (opts.run ?? runTool)(opts.tool.exe, ['patch', source, staging, ...stems], opts.signal);
    if (opts.signal?.aborted) throw cancelledError();
    const written = fs.readdirSync(staging).find((f) => /\.vpx$/i.test(f));
    if (done.code !== 0 || !written) {
      const why = /refused: ([\s\S]*)/.exec(done.output)?.[1]?.trim().split('\n')[0];
      throw new SpikeError(t('UnSpike n’a pas pu préparer cette table : {reason}', { reason: why ?? done.output.slice(-200) }), 'outil');
    }
    const copyStem = written.slice(0, -4);
    // Le script à relire et le carnet de l'outil ne servent pas ici.
    for (const f of fs.readdirSync(staging)) if (f !== written) fs.rmSync(path.join(staging, f), REMOVE);
    fs.copyFileSync(opts.tool.vbs, path.join(staging, 'UnSpike.vbs'));
    for (const ext of SIDE_FILES) {
      const side = path.join(folder, stem + ext);
      if (fs.existsSync(side)) fs.copyFileSync(side, path.join(staging, copyStem + ext));
    }
    for (const dir of extras) copyTree(path.join(folder, dir), path.join(staging, dir));
    if (opts.signal?.aborted) throw cancelledError();
    renameWithRetry(staging, target);
    const droppedVbs = changedVbs(source);
    return { copy: path.join(target, written), ...(droppedVbs && { droppedVbs }) };
  } finally {
    fs.rmSync(staging, REMOVE);
  }
}
