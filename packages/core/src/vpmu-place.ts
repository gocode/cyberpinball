// Où Visual Pinball 10.9 trouve VPMU, lu comme VPX le lit (27/12/2026). Cyber Pinball ne cherchait que
// <VPX>\plugins\vpmu\plugin-vpmu64.dll : il refusait les tables VPMU d'un joueur qui avait suivi l'installateur ou le mode
// d'emploi de VPMU, qui posent le plugin et ses scripts dans le dossier utilisateur de VPX (%APPDATA%\VPinballX\10.9),
// que VPX charge aussi (« plugin manquant » répété, le plugin pourtant mis « dans le dossier dédié de la 10.9 »).
//
// VPX (source 10.9) :
// - plugins : FileLocator::GetPluginFolders donne <VPX>\plugins, puis <dossier utilisateur>\plugins s'il existe ;
//   MsgPluginManager::ScanPluginFolder prend chaque sous-dossier direct dont le plugin.cfg a [configuration] id et
//   [libraries] windows.x64, et ignore celui dont la bibliothèque manque. Le nom du sous-dossier ne compte pas ;
// - scripts : FileLocator::SearchScript cherche à côté de la table (\, \user, \scripts), puis dans <VPX> (\, \user,
//   \scripts, \tables), puis dans le dossier utilisateur (\, \user, \scripts).
// Le dossier utilisateur : %APPDATA%\VPinballX\<majeure.mineure> (FileLocator, m_prefPath) ; seul -PrefPath le change, et
// Cyber Pinball ne le passe jamais. Le dossier utilisateur des plugins existe depuis le commit 81f615359 (29/10/2026),
// avant le passage en 10.9.0 (ab2a6c2a1, 19/11/2026) : toute 10.9.0 le lit.
//
// Ce qui est trouvé ailleurs (dossier rangé un niveau trop bas en décompressant, DLL copiée seule, script hors des
// dossiers lus) est dit avec son chemin, pour que le joueur sache quoi déplacer.

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { isPupFolderName } from './pupdisabled';

/** L'identifiant du plugin dans son plugin.cfg, celui de la section [Plugin.VPMU] de VPinballX.ini. */
export const VPMU_PLUGIN_ID = 'VPMU';

/** La bibliothèque Windows du plugin, nommée dans son plugin.cfg ([libraries] windows.x64). */
export const VPMU_PLUGIN_DLL = 'plugin-vpmu64.dll';

/** Les scripts du paquet VPMU que VPX doit trouver (spike2.vbs : SPIKE 2 ; cgc.vbs : Chicago Gaming). */
export const VPMU_SCRIPTS: readonly string[] = ['spike2.vbs', 'cgc.vbs'];

const LIBRARY_KEY = 'windows.x64';

/** Les dossiers d'un VPX où chercher VPMU : le sien, son dossier utilisateur, et celui de la table s'il y en a une. */
export interface VpxPlaces {
  vpxDir: string;
  /** %APPDATA%\VPinballX\<majeure.mineure> ; undefined : inconnu (version illisible). */
  userDir?: string | undefined;
  /** Le dossier de la table : VPX y cherche ses scripts d'abord. */
  tableDir?: string | undefined;
}

/** Le dossier utilisateur d'une version de VPX 10.9 ou plus : %APPDATA%\VPinballX\<majeure.mineure>. */
export function vpxUserDir(version: string, appData: string = process.env.APPDATA ?? os.homedir()): string | undefined {
  const m = /^(\d+)\.(\d+)/.exec(version.trim());
  return m ? path.join(appData, 'VPinballX', `${m[1]}.${m[2]}`) : undefined;
}

/** Les dossiers où VPX lit ses plugins, dans son ordre. */
export function vpxPluginFolders(p: VpxPlaces): string[] {
  return [path.join(p.vpxDir, 'plugins'), ...(p.userDir ? [path.join(p.userDir, 'plugins')] : [])];
}

/** Les dossiers où VPX cherche un script, dans son ordre (FileLocator::SearchScript). */
export function vpxScriptFolders(p: VpxPlaces): string[] {
  return [
    ...(p.tableDir ? ['', 'user', 'scripts'].map((d) => path.join(p.tableDir!, d)) : []),
    ...['', 'user', 'scripts', 'tables'].map((d) => path.join(p.vpxDir, d)),
    ...(p.userDir ? ['', 'user', 'scripts'].map((d) => path.join(p.userDir!, d)) : []),
  ];
}

/** plugin.cfg lu comme VPX le lit (mINI) : sections et clés sans casse, valeurs sans leurs guillemets. */
export function readPluginCfg(text: string): { id?: string; library?: string } {
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const out: { id?: string; library?: string } = {};
  let section = '';
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith(';') || line.startsWith('#')) continue;
    const head = /^\[(.*)\]$/.exec(line);
    if (head) {
      section = head[1]!.trim().toLowerCase();
      continue;
    }
    const eq = line.indexOf('=');
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim().toLowerCase();
    const value = line.slice(eq + 1).trim().replace(/^"(.*)"$/, '$1');
    if (section === 'configuration' && key === 'id') out.id = value;
    else if (section === 'libraries' && key === LIBRARY_KEY) out.library = value;
  }
  return out;
}

/** Ce qui ressemble à VPMU sans que VPX le charge. */
export type VpmuPluginNear =
  /** Un plugin.cfg de VPMU bien placé, mais sa bibliothèque n'est pas à côté : VPX l'ignore. */
  | { why: 'library'; dir: string; library: string }
  /** Un dossier VPMU complet là où VPX ne regarde pas (rangé trop bas en décompressant, hors de plugins) ; `into` : où le mettre. */
  | { why: 'nested'; dir: string; into: string }
  /** La DLL du plugin sans son plugin.cfg (copiée seule). */
  | { why: 'noCfg'; file: string };

export type VpmuPluginPlace = { kind: 'loaded'; dir: string } | { kind: 'missing'; folders: string[]; near?: VpmuPluginNear };

const isFile = (file: string): boolean => {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
};

/** Les sous-dossiers d'un dossier (liens et jonctions suivis, comme directory_iterator de VPX) ; [] s'il n'existe pas. */
function subdirs(dir: string): string[] {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((e) => {
        if (e.isDirectory()) return true;
        if (!e.isSymbolicLink()) return false;
        try {
          return fs.statSync(path.join(dir, e.name)).isDirectory();
        } catch {
          return false;
        }
      })
      .map((e) => path.join(dir, e.name));
  } catch {
    return [];
  }
}

/** Le plugin.cfg de ce dossier s'il est celui de VPMU ; undefined sinon. */
function vpmuCfg(dir: string): { library?: string } | undefined {
  const file = path.join(dir, 'plugin.cfg');
  try {
    // Un plugin.cfg fait moins d'un Ko : lu borné, jamais un gros fichier par erreur.
    if (fs.statSync(file).size > 64 * 1024) return undefined;
    const cfg = readPluginCfg(fs.readFileSync(file, 'utf8'));
    return cfg.id?.toLowerCase() === VPMU_PLUGIN_ID.toLowerCase() ? cfg : undefined;
  } catch {
    return undefined;
  }
}

/** Dossiers jamais parcourus en cherchant une copie égarée : grands, et sans rapport avec un plugin. */
const SKIPPED = new Set(['tables', 'music', 'user', 'cache', 'autosave', 'roms', 'nvram', 'altsound', 'altcolor', 'node_modules']);

interface Stray {
  cfgDir?: string;
  dll?: string;
  scripts: Map<string, string>;
}

/**
 * Ce qui est rangé ailleurs que là où VPX lit : un dossier VPMU, sa DLL, ses scripts. Parcours en largeur des dossiers de
 * VPX et de l'utilisateur, cinq niveaux (plugins\VPMU-v1.4.3-windows-x64\plugins\vpmu en a quatre) et 600 dossiers au plus : le premier trouvé est le moins profond.
 */
function findStray(p: VpxPlaces, scripts: readonly string[]): Stray {
  const stray: Stray = { scripts: new Map() };
  const read = new Set([...vpxScriptFolders(p)].map((d) => path.resolve(d).toLowerCase()));
  const pluginFolders = new Set(vpxPluginFolders(p).map((d) => path.resolve(d).toLowerCase()));
  const wanted = new Set(scripts.map((s) => s.toLowerCase()));
  const queue: { dir: string; depth: number }[] = [p.vpxDir, ...(p.userDir ? [p.userDir] : [])].map((dir) => ({ dir, depth: 0 }));
  const seen = new Set<string>();
  let budget = 600;
  while (queue.length && budget-- > 0) {
    const { dir, depth } = queue.shift()!;
    const key = path.resolve(dir).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const direct = pluginFolders.has(path.dirname(key));
    if (!direct && !stray.cfgDir && vpmuCfg(dir)) stray.cfgDir = dir;
    let names: string[] = [];
    try {
      names = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const name of names) {
      const lower = name.toLowerCase();
      if (lower === VPMU_PLUGIN_DLL && !stray.dll && !vpmuCfg(dir)) stray.dll = path.join(dir, name);
      if (wanted.has(lower) && !read.has(key) && !stray.scripts.has(lower)) stray.scripts.set(lower, path.join(dir, name));
    }
    if (depth < 5) for (const sub of subdirs(dir)) if (!SKIPPED.has(path.basename(sub).toLowerCase()) && !isPupFolderName(path.basename(sub))) queue.push({ dir: sub, depth: depth + 1 });
  }
  return stray;
}

/** Le dossier plugins où ranger une copie trouvée en `dir` : celui de la même racine (VPX ou utilisateur). */
function pluginFolderFor(p: VpxPlaces, dir: string): string {
  const inUser = p.userDir && path.resolve(dir).toLowerCase().startsWith(path.resolve(p.userDir).toLowerCase() + path.sep);
  return path.join(inUser ? p.userDir! : p.vpxDir, 'plugins');
}

/**
 * Le plugin VPMU que VPX chargera, ou ce qui en a été vu ailleurs. Lu sur le disque à chaque appel, jamais supposé.
 * `explain` false : sans chercher de copie égarée (une pastille de menu n'a besoin que de savoir s'il est chargé).
 */
export function findVpmuPlugin(p: VpxPlaces, explain = true): VpmuPluginPlace {
  const folders = vpxPluginFolders(p);
  let near: VpmuPluginNear | undefined;
  for (const folder of folders) {
    for (const dir of subdirs(folder)) {
      const cfg = vpmuCfg(dir);
      if (!cfg) continue;
      if (cfg.library && isFile(path.join(dir, cfg.library))) return { kind: 'loaded', dir };
      near ??= { why: 'library', dir, library: cfg.library || VPMU_PLUGIN_DLL };
    }
  }
  if (!near && explain) {
    const stray = findStray(p, []);
    if (stray.cfgDir) near = { why: 'nested', dir: stray.cfgDir, into: pluginFolderFor(p, stray.cfgDir) };
    else if (stray.dll) near = { why: 'noCfg', file: stray.dll };
  }
  return { kind: 'missing', folders, ...(near && { near }) };
}

/** Les scripts que VPX ne trouverait pas, et où chacun a été vu hors des dossiers qu'il lit. */
export function findVpmuScripts(p: VpxPlaces, scripts: readonly string[] = VPMU_SCRIPTS, explain = true): { missing: string[]; seen: { file: string; at: string }[] } {
  const folders = vpxScriptFolders(p);
  const missing = scripts.filter((f) => !folders.some((d) => isFile(path.join(d, f))));
  if (!missing.length || !explain) return { missing, seen: [] };
  const stray = findStray(p, missing);
  const seen = missing.flatMap((file) => {
    const at = stray.scripts.get(file.toLowerCase());
    return at ? [{ file, at }] : [];
  });
  return { missing, seen };
}
