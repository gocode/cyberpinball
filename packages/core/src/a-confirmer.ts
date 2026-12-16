// « Importer maintenant, régler plus tard » : les questions du plan d'ajout (jeu VPS incertain, option
// d'un PuP-Pack, version d'une table déjà installée) ne bloquent plus un import en masse. L'import
// prend le choix que le plan prend de lui-même sans réponse (celui que « Installer » installerait
// aujourd'hui), et chaque question restée ouverte est gardée ici, dans une liste qui survit au
// redémarrage : « Tables à confirmer ». Régler une table corrige ce qui est installé, sur place :
// aucun fichier n'est réimporté, rien n'est dupliqué.
//
// Les questions sont celles du plan (pendingQuestions : la même liste que l'écran d'ajout pose une à
// une), pas une copie : une question nouvelle du plan est reportable dès qu'elle y est ajoutée.
// Fichier : a-confirmer.json (registre des données, portée machine : la liste suit les tables).

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { pupMemory, pupOptionOps, tablePupPacks, type TablePupPack } from './doctor';
import { t } from './i18n';
import type { FileOp } from './fileops';
import type { PupCabinet } from './puppack';
import { pupVideosDir } from './pupdisabled';
import { readJsonFile } from './store';
import { packNeedsChoice, type ImportPlan, type TablePlan, type VersionChoice } from './tableimport';
import { namedLike } from './tableversions';
import { ipdbIdOf, vpsLabel, type VpsGame } from './vps';
import { readInfo, type TableEntry } from './tables';

/** Jusqu'à ce nombre de questions, le plan les pose une à une avant de s'ouvrir ; au-delà, elles vont dans « Tables à confirmer ». */
export const ASK_UP_TO = 3;

/**
 * Un import « en masse » : plus de tables que ce que le plan pose une à une, ou plus de questions que ASK_UP_TO.
 * Le plan n'offre alors aucune action par table (changer le jeu, le VPX, l'option du PuP-Pack) : « Installer » prend le
 * choix proposé, et chaque question reste dans « Tables à confirmer ». Une seule règle, quel que soit le chemin
 * d'ouverture du plan (dossier, archive, autre installation, glisser-déposer).
 */
export function isBulkPlan(plan: ImportPlan | undefined): boolean {
  return Boolean(plan) && (plan!.tables.length > ASK_UP_TO || pendingQuestions(plan).length > ASK_UP_TO);
}

export type ConfirmKind = 'vps' | 'pup' | 'version';

/** Une question du plan que l'utilisateur n'a pas encore tranchée. */
export interface PendingQuestion {
  kind: ConfirmKind;
  /** Clé de la question dans le plan (VersionQuestion.key, TableVps.key, PackPlan.key). */
  key: string;
  table: TablePlan;
}

/**
 * Ce que le plan laisse à trancher : jeu VPS incertain, option de PuP-Pack incertaine (ou dont un
 * .bat n'a pas été lu), version d'une table déjà installée. Le plan d'ajout pose ces questions dans
 * cet ordre (library.ts) ; l'import en masse les garde pour plus tard.
 */
export function pendingQuestions(plan: ImportPlan | undefined): PendingQuestion[] {
  const pending: PendingQuestion[] = [];
  for (const table of plan?.tables ?? []) {
    if (table.vps && !table.vps.confident && !table.vps.decided && table.vps.candidates.length) pending.push({ kind: 'vps', key: table.vps.key, table });
    if (table.version && !table.version.choice) pending.push({ kind: 'version', key: table.version.key, table });
    for (const step of table.steps) {
      if (step.pack && packNeedsChoice(step.pack)) pending.push({ kind: 'pup', key: step.pack.key, table });
    }
  }
  return pending;
}

/** Les choix que le plan fait de lui-même sans réponse, donnés comme des réponses (preuve : ils ne changent rien au plan). */
export interface DefaultAnswers {
  vpsChoices: Map<string, string | null>;
  pupChoices: Map<string, string>;
  versionChoices: Map<string, VersionChoice>;
}

export function defaultAnswers(plan: ImportPlan | undefined): DefaultAnswers {
  const answers: DefaultAnswers = { vpsChoices: new Map(), pupChoices: new Map(), versionChoices: new Map() };
  for (const q of pendingQuestions(plan)) {
    if (q.kind === 'vps') answers.vpsChoices.set(q.key, q.table.vps!.chosen?.game.id ?? null);
    else if (q.kind === 'version') answers.versionChoices.set(q.key, { mode: 'separate' });
    else {
      const pack = q.table.steps.find((s) => s.pack?.key === q.key)!.pack!;
      const label = pack.choice.chosen?.label ?? pack.variants[0]?.label;
      if (label) answers.pupChoices.set(pack.key, label);
    }
  }
  return answers;
}

/** Un choix possible pour une table à confirmer. */
export interface ConfirmChoice {
  id: string;
  label: string;
  detail?: string;
  /** Jeu VPS d'un choix « vps » : de quoi réécrire le .info sans rouvrir la base. */
  game?: { id: string; title: string; manufacturer?: string; year?: number; ipdb?: string; authors?: string[] };
}

export interface ConfirmEntry {
  /** kind|dossier|clé : la même question d'une table n'entre qu'une fois. */
  id: string;
  kind: ConfirmKind;
  /** Dossier de la table installée. */
  folder: string;
  /** Son .vpx installé (absent : un complément sans table). */
  file?: string;
  title: string;
  /** Clé de la question dans le plan ; pour un PuP-Pack, son nom dans pupvideos. */
  key: string;
  /** Pour une version : le .vpx déjà installé, que « remplacer » met à la corbeille. */
  installed?: string[];
  /** Le choix installé. */
  proposed: ConfirmChoice;
  /** Les autres choix. */
  alternatives: ConfirmChoice[];
  at: string;
}

export interface ConfirmStore {
  version: 1;
  entries: ConfirmEntry[];
}

const PUP_NAME = (p: string) => p.toLowerCase();
export const confirmId = (kind: ConfirmKind, folder: string, key: string): string => `${kind}|${path.resolve(folder).toLowerCase()}|${key.toLowerCase()}`;

function gameChoice(game: VpsGame, detail?: string, authors?: string[]): ConfirmChoice {
  const ipdb = ipdbIdOf(game);
  return { id: game.id, label: vpsLabel(game), ...(detail ? { detail } : {}), game: { id: game.id, title: game.name, manufacturer: game.manufacturer, year: game.year, ...(ipdb ? { ipdb } : {}), ...(authors?.length ? { authors: [...authors] } : {}) } };
}

/** Les questions restées ouvertes d'un plan installé, prêtes pour la liste. */
export function entriesFromPlan(plan: ImportPlan | undefined, now: Date = new Date()): ConfirmEntry[] {
  const at = now.toISOString();
  const entries: ConfirmEntry[] = [];
  for (const q of pendingQuestions(plan)) {
    const table = q.table;
    const file = table.steps.find((s) => s.kind === 'table' && /\.vpx$/i.test(s.to))?.to;
    const base = { kind: q.kind, folder: table.folder, ...(file ? { file } : {}), title: table.title, at };
    if (q.kind === 'vps') {
      const v = table.vps!;
      entries.push({
        ...base,
        id: confirmId('vps', table.folder, q.key),
        key: q.key,
        proposed: { id: 'files', label: t('Nom déduit des fichiers : {name}', { name: v.fromFiles.folderName }) },
        alternatives: v.candidates.map((c) => gameChoice(c.game, c.score ? t('ressemblance {percent} %', { percent: Math.round(c.score * 100) }) : undefined, c.table?.authors)),
      });
    } else if (q.kind === 'version') {
      const v = table.version!;
      entries.push({
        ...base,
        id: confirmId('version', table.folder, q.key),
        key: q.key,
        installed: v.installed,
        proposed: { id: 'separate', label: t('Garder les deux versions') },
        alternatives: v.installed.map((f) => ({ id: `replace:${path.basename(f)}`, label: t('Mettre « {file} » à la corbeille', { file: path.basename(f) }), detail: t('La nouvelle version la remplace') })),
      });
    } else {
      const pack = table.steps.find((s) => s.pack?.key === q.key)!.pack!;
      const chosen = pack.choice.chosen ?? pack.variants[0];
      entries.push({
        ...base,
        id: confirmId('pup', table.folder, pack.name),
        key: pack.name,
        proposed: { id: chosen?.label ?? '', label: chosen?.label ?? pack.name },
        alternatives: pack.variants.filter((v) => v.label !== chosen?.label).map((v) => ({ id: v.label, label: v.label })),
      });
    }
  }
  return entries;
}

// ---------- La liste : lecture, écriture, ajout sans doublon ----------

export function confirmFile(dataDir: string): string {
  return path.join(dataDir, 'a-confirmer.json');
}

function valid(e: unknown): e is ConfirmEntry {
  const x = e as Partial<ConfirmEntry> | null;
  return Boolean(x && typeof x.id === 'string' && (x.kind === 'vps' || x.kind === 'pup' || x.kind === 'version') && typeof x.folder === 'string' && typeof x.key === 'string' && x.proposed && Array.isArray(x.alternatives));
}

export function loadConfirm(dataDir: string): ConfirmStore {
  try {
    const raw = readJsonFile(confirmFile(dataDir)) as Partial<ConfirmStore> | undefined;
    return { version: 1, entries: Array.isArray(raw?.entries) ? raw!.entries.filter(valid) : [] };
  } catch {
    return { version: 1, entries: [] };
  }
}

export function saveConfirm(dataDir: string, store: ConfirmStore): void {
  writeFileAtomic(confirmFile(dataDir), JSON.stringify(store, null, 2) + '\n');
}

/** Ajoute des questions : une question déjà notée pour la même table est remplacée, jamais doublée. */
export function addConfirm(store: ConfirmStore, entries: ConfirmEntry[]): ConfirmStore {
  const ids = new Set(entries.map((e) => e.id));
  return { version: 1, entries: [...store.entries.filter((e) => !ids.has(e.id)), ...entries] };
}

export function removeConfirm(store: ConfirmStore, ids: string[]): ConfirmStore {
  const gone = new Set(ids);
  return { version: 1, entries: store.entries.filter((e) => !gone.has(e.id)) };
}

// ---------- Cohérence : la liste se vide d'elle-même ----------

export type ConfirmState = 'open' | 'gone' | 'settled';

/**
 * Où en est une question : toujours ouverte, sans objet (« gone » : la table ou son fichier a disparu,
 * « settled » : réglée ailleurs, une autre ligne du jeu VPS dans le .info, le PuP-Pack ou l'ancienne
 * version partis).
 */
export function confirmState(entry: ConfirmEntry): ConfirmState {
  if (!fs.existsSync(entry.folder)) return 'gone';
  if (entry.file && !fs.existsSync(entry.file)) return 'gone';
  if (entry.kind === 'vps') {
    const id = readInfo(infoOf(entry)).Info?.VPSId;
    return id && entry.alternatives.some((a) => a.id === id) ? 'settled' : 'open';
  }
  if (entry.kind === 'pup') {
    const dir = pupVideosDir(entry.folder);
    return dir && fs.existsSync(path.join(dir, entry.key)) ? 'open' : 'settled';
  }
  const left = (entry.installed ?? []).filter((f) => fs.existsSync(f));
  return left.length ? 'open' : 'settled';
}

export interface ConfirmCheck {
  store: ConfirmStore;
  /** Retirées parce que la table ou ses fichiers ont disparu. */
  gone: ConfirmEntry[];
  /** Retirées parce que la question n'a plus d'objet. */
  settled: ConfirmEntry[];
}

/** Relit la liste contre les tables installées : une question sans table, ou déjà réglée, s'en va. */
export function checkConfirm(store: ConfirmStore): ConfirmCheck {
  const gone: ConfirmEntry[] = [];
  const settled: ConfirmEntry[] = [];
  const entries: ConfirmEntry[] = [];
  for (const e of store.entries) {
    const state = confirmState(e);
    if (state === 'gone') gone.push(e);
    else if (state === 'settled') settled.push(e);
    else entries.push(e);
  }
  return { store: { version: 1, entries }, gone, settled };
}

// ---------- Régler : corriger ce qui est installé ----------

/** Le .info d'une table à confirmer, là où le plan l'a écrit : celui du .vpx, sinon celui du dossier. */
function infoOf(entry: ConfirmEntry): string {
  const byFile = entry.file ? entry.file.replace(/\.vpx$/i, '.info') : undefined;
  if (byFile && fs.existsSync(byFile)) return byFile;
  return path.join(entry.folder, `${path.basename(entry.folder)}.info`);
}

/**
 * Autre jeu VPS pour une table installée : son .info prend le nom, le fabricant, l'année et les
 * identifiants du jeu, comme le plan les aurait écrits avec ce choix. Le dossier et les fichiers
 * ne bougent pas (le dossier n'est pas l'identité de la table : le titre est dans son .info).
 */
export function vpsSettleOps(entry: ConfirmEntry, choice: ConfirmChoice): FileOp[] {
  const game = choice.game;
  if (!game) return [];
  const file = infoOf(entry);
  const info = readInfo(file);
  const next: Record<string, unknown> = { ...info.Info, Title: game.title, VPSId: game.id };
  for (const [key, value] of [['Manufacturer', game.manufacturer], ['Year', game.year], ['IPDBId', game.ipdb]] as const) {
    if (value === undefined) delete next[key];
    else next[key] = value;
  }
  if (game.authors?.length) next.Authors ??= [...game.authors];
  return [{ op: 'write', path: file, content: JSON.stringify({ ...info, Info: next }, null, 2) + '\n' }];
}

/** Une autre option du PuP-Pack d'une table installée : les mêmes opérations que « PuP-Pack » de la fiche. */
export function pupSettleOps(entry: ConfirmEntry, table: TableEntry, label: string, cabinet?: PupCabinet): FileOp[] {
  const pack = tablePupPacks(table, cabinet).find((p: TablePupPack) => PUP_NAME(p.pack) === PUP_NAME(entry.key));
  const variant = pack?.variants.find((v) => v.label === label);
  if (!pack || !variant) return [];
  return pupOptionOps(table, pack.root, pack.pack, variant, pupMemory(table.info, pack.pack) ?? {});
}

/** La nouvelle version remplace l'ancienne : l'ancien .vpx et ses fichiers nommés comme lui vont à la corbeille. */
export function versionSettleOps(entry: ConfirmEntry, choice: ConfirmChoice): FileOp[] {
  const name = choice.id.startsWith('replace:') ? choice.id.slice('replace:'.length) : undefined;
  const old = name ? (entry.installed ?? []).find((f) => path.basename(f).toLowerCase() === name.toLowerCase()) : undefined;
  if (!old || !fs.existsSync(old)) return [];
  const dir = path.dirname(old);
  const names = new Set([path.basename(old), ...namedLike(dir, path.basename(old))]);
  return [...names].filter((n) => fs.existsSync(path.join(dir, n))).map((n) => ({ op: 'trash' as const, path: path.join(dir, n) }));
}

/** Résumé d'une entrée pour une ligne d'écran : ce qui est installé, et ce qu'on peut y changer. */
export function confirmKindLabel(kind: ConfirmKind): string {
  return kind === 'vps' ? t('Jeu VPS') : kind === 'pup' ? t('Option du PuP-Pack') : t('Version');
}
