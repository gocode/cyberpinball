// Records des tables : ce que la table elle-même a enregistré, jamais une valeur inventée.
//
// VPX 10.8.1 range ce qu'un script enregistre (SaveValue) dans <dossier de la table>\user\
// VPReg.stg : un fichier composé OLE, un stockage par nom choisi par le script (cGameName,
// « The_Goonies »…), un flux par clé, la valeur en texte UTF-16LE. Les tables de VPW et la
// plupart des tables originales y gardent leur tableau d'honneur sous la même convention :
// HighScore1..N (le score) et HighScore1Name..N (les initiales), et souvent Credits.
// Relevé sur la borne le 26/10/2026 : Guardians of the Galaxy, Game of Thrones, The Goonies.
//
// VPX 10.9 écrit ces valeurs dans <dossier de la table>\user\VPReg.ini ([nom choisi par le script],
// puis clé=valeur, noms sans égard à la casse) et ne lit plus VPReg.stg qu'en repli, clé par clé,
// sans jamais le réécrire (ScriptGlobalTable.cpp de VPX). VPX 10.8.1 ignore VPReg.ini. Les records
// se lisent donc comme les lit le VPX actif (useVpRegIni, posé au démarrage d'après sa version) :
// lus toujours dans VPReg.stg, aucune partie de tables sans ROM en 10.9 n'était comptée (18/12/2026).
//
// Pas couvert : les tables PinMAME qui laissent la ROM tenir ses records (nvram\<rom>.nv) ;
// leur lecture demande la carte mémoire de chaque ROM (projet pinmame-nvram-maps). Ces tables
// n'ont simplement pas de records ici.
//
// Partagé : le DMD du menu les affiche (livedmd.ts), les sons d'interface comparent avant et
// après une partie pour sonner le knocker (newRecords).

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { TableEntry } from './tables';
import { CompoundFile, type DirEntry } from './vpxinfo';

export interface HighScore {
  /** Place au tableau, à partir de 1 (HighScore1 : le meilleur, « Grand Champion » sur bien des jeux). */
  rank: number;
  /** Initiales enregistrées, en capitales ; absentes si la table n'en garde pas. */
  initials?: string;
  score: number;
}

export interface TableRecords {
  /** Fichier lu : VPReg.ini s'il a donné une valeur de ce stockage, sinon VPReg.stg. */
  file: string;
  /** Stockage de la table dans ce fichier (nom choisi par son script). */
  storage: string;
  /** Du meilleur au moins bon ; vide si la table n'a enregistré que ses crédits. */
  scores: HighScore[];
  /** Crédits enregistrés par la table (Credits), s'il y en a. */
  credits?: number;
}

/** Au-delà, un flux n'est pas lu : une valeur enregistrée est un nombre ou quelques lettres. */
const MAX_VALUE_BYTES = 256;
/** Places lues au plus (Game of Thrones en garde 16). */
const MAX_RANKS = 32;

/** <dossier de la table>\user\VPReg.stg */
export function vpRegFile(entry: Pick<TableEntry, 'folder'>): string {
  return path.join(entry.folder, 'user', 'VPReg.stg');
}

/** <dossier de la table>\user\VPReg.ini (VPX 10.9 et suivants). */
export function vpRegIniFile(entry: Pick<TableEntry, 'folder'>): string {
  return path.join(entry.folder, 'user', 'VPReg.ini');
}

/** Une table, telle que la règle de useVpRegIni la reçoit : sa fiche et son fichier quand l'appelant les a. */
export type VpRegTable = Pick<TableEntry, 'folder'> & Partial<Pick<TableEntry, 'file' | 'info'>>;

let iniRule: (entry: VpRegTable) => boolean = () => false;

/**
 * Le VPX qui joue la table lit VPReg.ini avant VPReg.stg (10.9 et suivants) : posé au démarrage par
 * le front-end, d'après le VPX de la borne (le VPX d'essai compris) et l'autre VPX choisi pour la table.
 */
export function useVpRegIni(rule: boolean | ((entry: VpRegTable) => boolean)): void {
  iniRule = typeof rule === 'function' ? rule : () => rule;
}

/** VPX 10.9 et suivants : VPReg.ini d'abord. */
export function vpxReadsVpRegIni(version: string | undefined): boolean {
  const m = /^(\d+)[.-](\d+)/.exec(version ?? '');
  return Boolean(m && (Number(m[1]) > 10 || (Number(m[1]) === 10 && Number(m[2]) >= 9)));
}

/** Les fichiers que le VPX actif lit, du premier au repli. */
export function vpRegFiles(entry: VpRegTable): string[] {
  return iniRule(entry) ? [vpRegIniFile(entry), vpRegFile(entry)] : [vpRegFile(entry)];
}

/** Empreinte (taille et date) de ces fichiers : les records ne se relisent que si elle change ; 'absent' sans aucun. */
export function vpRegStamp(entry: VpRegTable): string {
  const parts = vpRegFiles(entry).map((f) => {
    try {
      const st = fs.statSync(f);
      return `${st.size}:${st.mtimeMs}`;
    } catch {
      return '';
    }
  });
  return parts.some(Boolean) ? parts.join('|') : 'absent';
}

/** Valeurs de chaque section d'un VPReg.ini ; undefined s'il est absent ou illisible. */
export function readVpRegIni(file: string): Map<string, Map<string, string>> | undefined {
  let text: string;
  try {
    // lecture entière : quelques valeurs par table, quelques ko
    text = fs.readFileSync(file, 'utf8').replace(new RegExp('^' + String.fromCharCode(0xfeff)), '');
  } catch {
    return undefined;
  }
  const out = new Map<string, Map<string, string>>();
  let section: Map<string, string> | undefined;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith(';') || line.startsWith('#')) continue;
    const head = /^\[(.*)\]$/.exec(line);
    if (head) {
      const name = head[1]!.trim();
      section = out.get(name) ?? new Map<string, string>();
      out.set(name, section);
      continue;
    }
    const eq = line.indexOf('=');
    if (!section || eq <= 0) continue;
    const value = line.slice(eq + 1).trim();
    if (value.length <= MAX_VALUE_BYTES) section.set(line.slice(0, eq).trim(), value);
  }
  return out;
}

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Les valeurs telles que VPX 10.9 les lit : celles de VPReg.ini, puis celles de VPReg.stg qui y manquent (noms sans égard à la casse). */
function layered(ini: Map<string, Map<string, string>>, stg: Map<string, Map<string, string>> | undefined): Map<string, { vals: Map<string, string>; fromIni: boolean }> {
  const out = new Map<string, { vals: Map<string, string>; fromIni: boolean }>();
  for (const [storage, vals] of stg ?? []) out.set(storage, { vals: new Map(vals), fromIni: false });
  for (const [section, vals] of ini) {
    const known = [...out.keys()].find((s) => sameName(s, section));
    const entry = known ? out.get(known)! : { vals: new Map<string, string>(), fromIni: false };
    if (!known) out.set(section, entry);
    for (const [key, value] of vals) {
      const old = [...entry.vals.keys()].find((k) => sameName(k, key));
      if (old !== undefined) entry.vals.delete(old);
      entry.vals.set(key, value);
      entry.fromIni = true;
    }
  }
  return out;
}

/** Valeurs de chaque stockage d'un VPReg.stg ; undefined s'il est absent ou illisible. */
export function readVpReg(file: string): Map<string, Map<string, string>> | undefined {
  let fd: number | undefined;
  try {
    fd = fs.openSync(file, 'r');
    const cfb = new CompoundFile(fd);
    const out = new Map<string, Map<string, string>>();
    for (const storage of cfb.children(cfb.entries[0]!)) {
      if (storage.type !== 1) continue;
      out.set(storage.name, values(cfb, storage));
    }
    return out;
  } catch {
    return undefined;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

function values(cfb: CompoundFile, storage: DirEntry): Map<string, string> {
  const map = new Map<string, string>();
  for (const e of cfb.children(storage)) {
    if (e.type !== 2 || e.size > MAX_VALUE_BYTES) continue;
    map.set(e.name, cfb.stream(e).toString('utf16le').replace(/\0+$/, '').trim());
  }
  return map;
}

/** Nombre enregistré (« 75000000 », « 1.5E+07 ») ; undefined si ce n'en est pas un, ou s'il est négatif. */
function count(text: string | undefined): number | undefined {
  if (!text || !/^[+]?\d+(\.\d+)?([eE][+]?\d+)?$/.test(text)) return undefined;
  const n = Math.round(Number(text));
  return Number.isSafeInteger(n) ? n : undefined;
}

/** Tableau d'honneur d'un stockage : HighScore1..N, les initiales de HighScoreNName. */
export function recordsOf(values: Map<string, string>): Pick<TableRecords, 'scores' | 'credits'> {
  // Les noms se comparent sans égard à la casse, comme VBScript et VPX (« highscore1 » est HighScore1).
  const lower = new Map([...values].map(([k, v]) => [k.toLowerCase(), v]));
  const get = (name: string) => values.get(name) ?? lower.get(name.toLowerCase());
  const scores: HighScore[] = [];
  for (let rank = 1; rank <= MAX_RANKS; rank++) {
    const score = count(get(`HighScore${rank}`));
    if (score === undefined) break;
    const initials = get(`HighScore${rank}Name`)?.toUpperCase();
    scores.push({ rank, score, ...(initials ? { initials } : {}) });
  }
  const credits = count(get('Credits'));
  return { scores, ...(credits !== undefined ? { credits } : {}) };
}

const simple = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Records d'une table, d'après son VPReg.stg. Le fichier peut ranger plusieurs tables (même
 * dossier) : un seul stockage tenant des records est pris tel quel ; à plusieurs, celui dont
 * le nom se retrouve dans le nom du fichier ou le titre de la table, sinon aucun (on ne
 * devine pas). undefined : rien d'enregistré, ou rien qui soit sûrement à cette table.
 */
function tableValues(entry: VpRegTable): Map<string, { vals: Map<string, string>; fromIni: boolean }> | undefined {
  const stg = readVpReg(vpRegFile(entry));
  const ini = iniRule(entry) ? readVpRegIni(vpRegIniFile(entry)) : undefined;
  if (!stg && !ini) return undefined;
  return ini ? layered(ini, stg) : new Map([...stg!].map(([s, vals]) => [s, { vals, fromIni: false }]));
}

/** Valeurs enregistrées par les scripts du dossier de la table, telles que le VPX qui la joue les lit ; undefined sans fichier. */
export function readTableValues(entry: VpRegTable): Map<string, Map<string, string>> | undefined {
  const reg = tableValues(entry);
  return reg && new Map([...reg].map(([s, { vals }]) => [s, vals]));
}

export function readTableRecords(entry: Pick<TableEntry, 'folder' | 'file' | 'title'> & Partial<Pick<TableEntry, 'info'>>): TableRecords | undefined {
  const reg = tableValues(entry);
  if (!reg) return undefined;
  const candidates = [...reg]
    .map(([storage, { vals, fromIni }]) => ({ file: fromIni ? vpRegIniFile(entry) : vpRegFile(entry), storage, ...recordsOf(vals) }))
    .filter((c) => c.scores.length || c.credits !== undefined);
  let chosen = candidates.length === 1 ? candidates[0] : undefined;
  if (candidates.length > 1) {
    const names = [simple(path.basename(entry.file, path.extname(entry.file))), simple(entry.title)];
    const matching = candidates.filter((c) => simple(c.storage).length >= 3 && names.some((n) => n.includes(simple(c.storage))));
    if (matching.length === 1) chosen = matching[0];
  }
  return chosen;
}

/**
 * Scores entrés au tableau entre deux lectures (avant et après une partie) : ceux qui n'y
 * étaient pas, à leur place. Vide si rien n'a changé ou si l'une des lectures manque.
 */
export function newRecords(before: TableRecords | undefined, after: TableRecords | undefined): HighScore[] {
  if (!before || !after || before.storage !== after.storage) return [];
  const key = (s: HighScore) => `${s.score}:${s.initials ?? ''}`;
  const old = new Map<string, number>();
  for (const s of before.scores) old.set(key(s), (old.get(key(s)) ?? 0) + 1);
  return after.scores.filter((s) => {
    const left = old.get(key(s)) ?? 0;
    old.set(key(s), left - 1);
    return left <= 0;
  });
}

/**
 * Pourquoi le tableau d'honneur ne donne aucun score de la partie, pour le journal (newRecords vide) : illisible
 * avant ou après, ou inchangé, c'est-à-dire que la partie n'a pas battu le dernier rang. Undefined : il a donné un score.
 */
export function recordsSilence(before: TableRecords | undefined, after: TableRecords | undefined): string | undefined {
  if (!before && !after) return 'tableau des records illisible avant et après la partie'; // i18n-ignore : journal
  if (!before) return 'tableau des records illisible avant la partie, rien à comparer'; // i18n-ignore : journal
  if (!after) return 'tableau des records illisible après la partie'; // i18n-ignore : journal
  if (before.storage !== after.storage) return `tableau des records lu à deux endroits différents (${before.storage}, ${after.storage})`; // i18n-ignore : journal
  if (newRecords(before, after).length) return undefined;
  const last = after.scores[after.scores.length - 1];
  return last
    ? `tableau des records inchangé (${after.scores.length} rangs, le dernier à ${last.score}) : la partie n'y est pas entrée` // i18n-ignore : journal
    : 'tableau des records vide avant et après la partie'; // i18n-ignore : journal
}

/** « 75,000,000 » : les chiffres groupés par trois, à la manière des DMD. */
export function dmdScore(score: number): string {
  return String(score).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
