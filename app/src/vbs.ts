// Lecture du script d'une table, pour connaître le nom de sa ROM. Il est lu dans le
// .vpx lui-même (readVpxScript : quelques millisecondes, même texte que -ExtractVBS) ;
// VPX n'est lancé que pour un script protégé, que lui seul sait déchiffrer. Avant le
// 13/12/2026, VPX était lancé pour chaque table jamais lue (environ 1 s, et le .vpx
// entier copié quand il venait d'un autre disque) : l'analyse d'un import de centaines
// de tables prenait des dizaines de minutes. Fixé par import-analyse-rapide.test.ts.
// Avec VPinballX -ExtractVBS : la commande écrit un .vbs à côté de la table, et un
// .vbs nommé comme une table REMPLACE son script quand VPX la charge. On ne la
// lance donc jamais sur la table elle-même : on travaille sur un lien physique
// (ou une copie) dans un dossier temporaire, supprimé aussitôt après.
// Comportement observé sur VPX 10.8.1-5436 : environ 1 s, code 0, la table
// n'est pas modifiée ; VPX écrit aussi un fichier de réglages complet là où -Ini
// le désigne, d'où un -Ini temporaire pour ne pas toucher au vrai.
// Le script dit aussi quel PuP-Pack la table charge (B2SInit, Init).
// Une table d'un autre émulateur (fiche .pinballfx) n'a pas de script : ses faits
// sont vides (ni ROM ni PuP-Pack), sans lancer VPX ni la compter comme illisible.

import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { checkOtherVpx, COMPAT_FIXES, readVpxFileVersion, readVpxScript, saveOrWarn, scriptFacts, t, vpxFormatName, vpxReadsFormat, writeFileAtomic, type ScriptFacts } from '@cyberpinball/core';

export type ScriptResult = ScriptFacts | { error: string };

interface CacheEntry {
  size: number;
  mtimeMs: number;
  facts: ScriptFacts;
  /** Version de la lecture : une entrée plus ancienne est relue (2 : dossier DMD, 3 : appels PuP, 4 : interrupteur du PuP, 5 : DMD dessiné par la table, 6 : interrupteur relayé par une autre variable et PuP-DMD, 7 : nom du jeu pour B2S et déclencheurs D envoyés par le script, 8 : ce que le core.vbs actuel refuse, 9 : musique jouée par PlayMusic, 10 : options de table du DMD, 11 : pièce VR, 13 : dossier du DMD nommé par une variable, « DirName = curDir & … », 14 : musique nommée par une variable ou jouée par une procédure du script, 16 : nom pour B2S donné par une variable, « B2SName = B2ScGameName », 17 : ROM choisie par le script en tête, 19 : PinMAME seulement si le script peut l’exécuter, vbsreach.ts, 20 : tables UnSpike et spike2-vpx, 21 : tables qu’UnSpike sait préparer). */
  v?: number;
  /** Correctifs de script que la lecture savait repérer (COMPAT_FIXES) : une lecture d'avant un correctif est refaite. */
  fixes?: string;
}

const FACTS_VERSION = 24; // 24 : tables Gottlieb System 3 (gts3) ; 23 : nom B2S gardé quand le nom de ROM est illisible (DOF des tables originales) ; 22 : tables VPMU, nom B2S des tables LoadVPMALT (B2ScGameName)
/** Un correctif de script ajouté rend les lectures plus anciennes périmées, sans numéro à penser à changer. */
const FACTS_FIXES = COMPAT_FIXES.join(',');

function fresh(entry: CacheEntry | undefined, stat: fs.Stats): entry is CacheEntry {
  return Boolean(entry && entry.v === FACTS_VERSION && entry.fixes === FACTS_FIXES && entry.size === stat.size && entry.mtimeMs === stat.mtimeMs);
}

/** Une entrée pour ce fichier tel qu'il est, faite par cette version de la lecture. */
function cacheEntry(stat: fs.Stats, facts: ScriptFacts): CacheEntry {
  return { size: stat.size, mtimeMs: stat.mtimeMs, facts, v: FACTS_VERSION, fixes: FACTS_FIXES };
}

/** Lecture d'une version précédente pour la même table, sans changement du fichier. */
function sameFile(entry: CacheEntry | undefined, stat: fs.Stats): CacheEntry | undefined {
  return entry && entry.size === stat.size && entry.mtimeMs === stat.mtimeMs ? entry : undefined;
}

const TIMEOUT_MS = 60_000;

/** Faits d'une table sans script VPX : rien à charger. */
const NO_SCRIPT: ScriptFacts = scriptFacts('');

function isVpxFile(table: string): boolean {
  return /\.vpx$/i.test(table);
}

/** Lit (ou reprend du cache) ce que le script d'une table dit de sa ROM. */
export async function readScript(exe: string | undefined, table: string, dataDir: string): Promise<ScriptResult> {
  if (!isVpxFile(table)) return NO_SCRIPT;
  const cacheFile = path.join(dataDir, 'cache', 'scripts.json');
  const cache = loadCache(cacheFile);
  const stat = fs.statSync(table);
  const key = table.toLowerCase();
  const cached = cache[key];
  if (fresh(cached, stat)) return withPlayedScript(table, cached.facts, dataDir);
  // Le script écrit dans le .vpx, lu sans lancer VPX : jamais lue, lue par une version précédente, ou table changée.
  const text = readVpxScript(table);
  if (text !== undefined) return remember(scriptFacts(text));
  // Script protégé, table inchangée : la lecture précédente (faite par VPX) sert encore, la ROM y est.
  const previous = sameFile(cache[key], stat);
  if (previous) return withPlayedScript(table, previous.facts, dataDir);
  // Pas de VPX pour déchiffrer le script (pas encore installé).
  if (!exe) return fromTable(t('VPX n’est pas installé : le script n’a pas pu être lu.'));
  // Table enregistrée par un VPX plus récent que celui-ci (vpx-format.ts) : il ouvrirait une fenêtre d'erreur et
  // attendrait qu'on la ferme. Le script est lu dans le .vpx, sans lui.
  const format = readVpxFileVersion(table);
  if (format !== undefined && !vpxReadsFormat(exeVersion(exe), format)) {
    return fromTable(t('Table enregistrée par VPX {table}, que ce VPX ne sait pas ouvrir : le script n’a pas pu être lu.', { table: vpxFormatName(format) }));
  }

  fs.mkdirSync(path.join(dataDir, 'cache'), { recursive: true });
  const work = fs.mkdtempSync(path.join(dataDir, 'cache', 'script-'));
  try {
    const copy = path.join(work, 'table.vpx');
    try {
      fs.linkSync(table, copy);
    } catch {
      // Autre disque (clé USB) : un lien physique est impossible, on copie.
      fs.copyFileSync(table, copy);
    }
    await run(exe, ['-Ini', path.join(work, 'VPinballX.ini'), '-ExtractVBS', copy]);
    const vbs = path.join(work, 'table.vbs');
    if (!fs.existsSync(vbs)) return fromTable(t('VPX n’a pas extrait le script de la table.'));
    return remember(scriptFacts(fs.readFileSync(vbs, 'latin1')));
  } catch (error) {
    return fromTable((error as Error).message);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }

  /** Le cache garde ce que dit le .vpx ; le .vbs posé à côté s'y ajoute à chaque lecture (withPlayedScript). */
  function remember(facts: ScriptFacts): ScriptFacts {
    cache[key] = cacheEntry(stat, facts);
    saveCache(cacheFile, cache);
    return withPlayedScript(table, facts, dataDir);
  }

  // VPX n'a pas rendu le script (lancement impossible, plantage, rien d'extrait) : celui écrit
  // dans le .vpx, relu sans VPX (même texte que -ExtractVBS). Un script protégé reste illisible.
  function fromTable(error: string): ScriptResult {
    const text = readVpxScript(table);
    if (text !== undefined) return remember(scriptFacts(text));
    // Script du .vpx protégé, mais un .vbs à côté que VPX joue à sa place : c'est lui qui dit la ROM.
    const played = withPlayedScript(table, NO_SCRIPT, dataDir);
    return played === NO_SCRIPT ? { error } : played;
  }
}

/** .vbs déjà lus à côté des tables : relus seulement s'ils ont changé (cachedScript est appelé en boucle). */
const playedScripts = new Map<string, { size: number; mtimeMs: number; facts: ScriptFacts }>();

/**
 * VPX joue le .vbs nommé comme la table, posé à côté d'elle, À LA PLACE du script écrit dans le .vpx :
 * correctif de l'auteur, script d'une installation reprise (PinUP Popper en pose souvent), .vbs de
 * Cyber Pinball. C'est donc lui qui dit si la table charge une ROM, et laquelle : lire le .vpx seul
 * cherchait une ROM que la table ne charge pas (17/11/2026, tables reprises « sans ROM »).
 * Le reste (PuP, DMD, musique) vient toujours du .vpx, d'où le .vbs de Cyber Pinball est tiré ; ce que le .vbs dit
 * d'autre du PuP est donné à part (pupPlayed) : c'est lui qui lance le pack, ou non.
 * Avec `dataDir`, ce que dit le .vbs est gardé dans scripts.json comme ce que dit le .vpx : l'analyser
 * prend jusqu'à une demi-seconde sur une borne, pour chaque table, à chaque lancement (12/12/2026).
 */
export function withPlayedScript(table: string, facts: ScriptFacts, dataDir?: string): ScriptFacts {
  if (!isVpxFile(table)) return facts;
  const file = table.replace(/\.vpx$/i, '.vbs');
  let stat: fs.Stats;
  try {
    stat = fs.statSync(file);
    if (!stat.isFile()) return facts;
  } catch {
    return facts;
  }
  const key = file.toLowerCase();
  let known = playedScripts.get(key);
  if (!known || known.size !== stat.size || known.mtimeMs !== stat.mtimeMs) {
    let played: ScriptFacts;
    const cacheFile = dataDir && path.join(dataDir, 'cache', 'scripts.json');
    const cache = cacheFile ? loadCache(cacheFile) : undefined;
    const kept: CacheEntry | undefined = cache?.[key];
    if (fresh(kept, stat)) played = kept.facts;
    else {
      try {
        played = scriptFacts(fs.readFileSync(file, 'latin1'));
      } catch {
        return facts;
      }
      if (cacheFile && cache) {
        cache[key] = cacheEntry(stat, played);
        saveCache(cacheFile, cache);
      }
    }
    known = { size: stat.size, mtimeMs: stat.mtimeMs, facts: played };
    playedScripts.set(key, known);
  }
  const played = known.facts;
  // Script du .vpx illisible (NO_SCRIPT) : rien à comparer, l'appelant reconnaît cet objet.
  const pupDiffers = facts !== NO_SCRIPT && JSON.stringify(played.pup) !== JSON.stringify(facts.pup);
  const withPup = (f: ScriptFacts): ScriptFacts => (pupDiffers ? { ...f, pupPlayed: played.pup ?? null } : f);
  // Nom de ROM calculé dans le .vbs, clair dans le .vpx : celui du .vpx, c'est la même table.
  const from = played.roms.length || !facts.usesPinmame ? played : facts;
  const sameSpike = JSON.stringify(played.spike) === JSON.stringify(facts.spike);
  if (sameSpike && played.usesPinmame === facts.usesPinmame && sameNames(from.roms, facts.roms) && from.romUndecided === facts.romUndecided) return withPup(facts);
  const { romUndecided: _, spike: __, ...rest } = facts;
  return withPup({ ...rest, ...(played.spike && { spike: played.spike }), usesPinmame: played.usesPinmame, roms: played.usesPinmame ? from.roms : [], ...(played.usesPinmame && from.romUndecided ? { romUndecided: true as const } : {}) });
}

function sameNames(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((n, i) => n.toLowerCase() === b[i]!.toLowerCase());
}

/** Version de chaque exécutable de VPX, lue une fois par session (fichier de plusieurs dizaines de Mo). */
const exeVersions = new Map<string, string | undefined>();

function exeVersion(exe: string): string | undefined {
  const key = exe.toLowerCase();
  if (!exeVersions.has(key)) {
    const checked = checkOtherVpx(exe, undefined);
    exeVersions.set(key, checked.ok ? checked.version : undefined);
  }
  return exeVersions.get(key);
}

function run(exe: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, { cwd: path.dirname(exe), windowsHide: true, stdio: 'ignore' });
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(t('VPX ne s’est pas terminé après {n} s.', { n: TIMEOUT_MS / 1000 })));
    }, TIMEOUT_MS);
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(t('VPX s’est terminé avec le code {code}.', { code: String(code) })));
    });
  });
}

/**
 * scripts.json déjà lu, par fichier, avec sa taille et sa date : relu seulement s'il a changé sur le
 * disque. `cachedScript` est appelé pour chaque table, en boucle (santé, musique des ROM, médecin) :
 * relire et analyser tout le fichier à chaque appel faisait croître le coût comme le carré du nombre
 * de tables (17/11/2026). Le même objet sert à tous les appels : deux lectures de scripts en cours en
 * même temps ne s'effacent plus l'une l'autre en l'enregistrant.
 */
const loaded = new Map<string, { size: number; mtimeMs: number; cache: Record<string, CacheEntry> }>();

function loadCache(file: string): Record<string, CacheEntry> {
  let stat: fs.Stats;
  try {
    stat = fs.statSync(file);
  } catch {
    // Pas encore de fichier : un objet gardé, que le premier enregistrement écrira.
    const known = loaded.get(file);
    if (known && known.size === -1) return known.cache;
    const cache: Record<string, CacheEntry> = {};
    loaded.set(file, { size: -1, mtimeMs: -1, cache });
    return cache;
  }
  const known = loaded.get(file);
  if (known && known.size === stat.size && known.mtimeMs === stat.mtimeMs) return known.cache;
  let cache: Record<string, CacheEntry>;
  try {
    cache = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, CacheEntry>;
  } catch {
    cache = {};
  }
  loaded.set(file, { size: stat.size, mtimeMs: stat.mtimeMs, cache });
  return cache;
}

/** Lots en cours (holdScriptCache) et les caches à écrire à leur fin. */
let holding = 0;
const held = new Map<string, Record<string, CacheEntry>>();

/**
 * Lit les scripts d'un lot de tables (import, inventaire des ROM) en écrivant scripts.json une seule
 * fois, à la fin : écrit après chaque table, le fichier entier (plusieurs Mo pour un millier de tables)
 * l'était autant de fois que de tables, un coût qui croissait comme le carré de leur nombre.
 */
export async function holdScriptCache<T>(work: () => Promise<T> | T): Promise<T> {
  holding++;
  try {
    return await work();
  } finally {
    if (--holding === 0) {
      const pending = [...held];
      held.clear();
      for (const [file, cache] of pending) saveCache(file, cache);
    }
  }
}

/** Un cache refusé (fichier tenu un instant, disque plein) ne fait jamais échouer la lecture du script. */
function saveCache(file: string, cache: Record<string, CacheEntry>): void {
  if (holding) {
    held.set(file, cache);
    return;
  }
  saveOrWarn(file, () => writeFileAtomic(file, JSON.stringify(cache, null, 2) + '\n'));
  try {
    const stat = fs.statSync(file);
    loaded.set(file, { size: stat.size, mtimeMs: stat.mtimeMs, cache });
  } catch {
    loaded.delete(file);
  }
}

/** Oublie les scripts.json et les .vbs déjà lus (essais). */
export function forgetScriptCache(): void {
  loaded.clear();
  held.clear();
  playedScripts.clear();
  unreadable.clear();
}

/**
 * Reporte la lecture d'un script sur le chemin d'arrivée d'une table importée. `facts` peut venir
 * d'un .vbs voisin (withPlayedScript) : il arrive avec la table, les deux disent la même ROM.
 */
export function rememberScript(table: string, facts: ScriptFacts, dataDir: string): void {
  const cacheFile = path.join(dataDir, 'cache', 'scripts.json');
  const cache = loadCache(cacheFile);
  const stat = fs.statSync(table);
  cache[table.toLowerCase()] = cacheEntry(stat, facts);
  saveCache(cacheFile, cache);
}

/**
 * Script de la table, sans jamais lancer VPX : celui du cache, sinon lu une fois dans le .vpx et gardé
 * (undefined : script protégé ou illisible, sans .vbs à côté).
 */
export function cachedScript(table: string, dataDir: string): ScriptFacts | undefined {
  if (!isVpxFile(table)) return NO_SCRIPT;
  const cacheFile = path.join(dataDir, 'cache', 'scripts.json');
  const cache = loadCache(cacheFile);
  const entry: CacheEntry | undefined = cache[table.toLowerCase()];
  try {
    const stat = fs.statSync(table);
    const old = sameFile(entry, stat);
    if (fresh(entry, stat)) return withPlayedScript(table, entry.facts, dataDir);
    // Lecture d'une version précédente pour la même table : relue dans le .vpx, sans lancer
    // VPX (même texte que -ExtractVBS). Sans elle, la santé de la borne et la préparation des
    // parties ne verraient pas ce qu'on sait lire depuis (interrupteur relayé des Goonies).
    if (old) {
      const text = readVpxScript(table);
      // Script protégé : l'ancienne lecture sert encore (la ROM y est).
      if (text === undefined) return withPlayedScript(table, old.facts, dataDir);
      const facts = scriptFacts(text);
      cache[table.toLowerCase()] = cacheEntry(stat, facts);
      saveCache(cacheFile, cache);
      return withPlayedScript(table, facts, dataDir);
    }
    // Jamais lue (25/11/2026, borne d'essai : 13 tables sur 18, dont The Addams Family) : « pas encore lue »
    // passait pour « sans ROM », la partie prenait le port des LED pour les effets sans ROM et DOF ne pouvait
    // plus l'ouvrir. Lue ici une fois dans le .vpx, sans lancer VPX (même texte que -ExtractVBS) ; un script
    // protégé ou un fichier illisible n'est pas relu tant qu'il ne change pas.
    const version = `${stat.size}:${stat.mtimeMs}`;
    // Déjà vu illisible : le .vbs posé à côté répond à chaque lecture, pas à la première seulement.
    const text = unreadable.get(table.toLowerCase()) === version ? undefined : readVpxScript(table);
    if (text === undefined) {
      unreadable.set(table.toLowerCase(), version);
      const played = withPlayedScript(table, NO_SCRIPT, dataDir);
      return played === NO_SCRIPT ? undefined : played;
    }
    const facts = scriptFacts(text);
    cache[table.toLowerCase()] = cacheEntry(stat, facts);
    saveCache(cacheFile, cache);
    return withPlayedScript(table, facts, dataDir);
  } catch {
    return undefined;
  }
}

/** Tables dont le script n'a pas pu être lu dans le .vpx, par version du fichier (taille:date). */
const unreadable = new Map<string, string>();
