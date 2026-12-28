// Persistance du modèle de borne (cabinet.json : toutes ses configurations) et de
// la mémoire des clés écrites. Le prototype utilise des fichiers JSON ; la spec
// prévoit SQLite, à brancher derrière ces mêmes fonctions.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { readTextWithRetry, renameWithRetry, writeFileAtomic } from './atomicwrite';
import {
  activeConfiguration,
  addConfiguration,
  chooseConfiguration,
  chosenId,
  configIniPath,
  explainChoice,
  rememberChoice,
  toCabinetSet,
  type CabinetConfiguration,
  type CabinetSet,
  type ConfigurationChoice,
} from './configurations';
import { setButtonNames } from './button-names';
import { repairScreenGeometry } from './displaygeometry';
import { carryCoins, COIN_LAYOUT } from './credit-reprise';
import { t } from './i18n';
import type { Cabinet, ObservedDisplay } from './model';
import type { OwnedMemory, SyncFinding } from './sync';

export const CABINET_FILE = 'cabinet.json';
export const OWNED_MEMORY_FILE = 'vpx-owned.json';
/** Copie de l'ancien cabinet.json (un seul modèle), faite à sa conversion. */
export const CABINET_V1_BACKUP = 'cabinet-v1.json';
/** Copie de cabinet.json d'avant la reprise des monnayeurs (credit-reprise.ts). */
export const CABINET_COINS_BACKUP = 'cabinet-avant-monnayeurs.json';
/** Copie de cabinet.json au rangement 2 (« 1 crédit » sur Credit2), faite à son retour sur Credit1. */
export const CABINET_COINS_LAYOUT2_BACKUP = 'cabinet-monnayeurs-credit2.json';
const BACKUPS_KEPT = 10;

/**
 * Toutes les configurations de la borne. Un cabinet.json d'une version d'avant est
 * repris à la première lecture, l'ancien fichier gardé à côté : un seul modèle
 * devient la première configuration (cabinet-v1.json), et les monnayeurs d'une
 * borne réglée avant leur changement sont rangés sous le bouton qui envoie la même
 * pièce (cabinet-avant-monnayeurs.json).
 */
export function loadCabinetSet(home: string): CabinetSet | undefined {
  const file = path.join(home, CABINET_FILE);
  if (!fs.existsSync(file)) return undefined;
  const { set: read, migrated } = toCabinetSet(readJsonFile(file));
  const set = carryCoins(read, createdAt(home));
  if (migrated) keepCopy(file, path.join(home, CABINET_V1_BACKUP));
  if (read.coinLayout !== set.coinLayout && JSON.stringify([set.configurations, set.trash]) !== JSON.stringify([read.configurations, read.trash])) {
    keepCopy(file, path.join(home, read.coinLayout === 2 ? CABINET_COINS_LAYOUT2_BACKUP : CABINET_COINS_BACKUP));
    console.log('Monnayeurs : le monnayeur principal envoie la pièce 1 de VPX (AddCreditKey) ; une touche qui envoyait déjà cette pièce la garde.'); // i18n-ignore : journal
  }
  if (migrated || set !== read) saveCabinetSet(home, set);
  return set;
}

export function saveCabinetSet(home: string, set: CabinetSet): string {
  const file = path.join(home, CABINET_FILE);
  writeFileAtomic(file, JSON.stringify({ ...set, coinLayout: COIN_LAYOUT, updatedAt: new Date().toISOString() }, null, 2) + '\n');
  return file;
}

/** Création du dossier des données : depuis quand cette borne existe ; undefined si le disque ne la garde pas. */
function createdAt(dir: string): number | undefined {
  const at = fs.statSync(dir).birthtimeMs;
  return at > 0 ? at : undefined;
}

function keepCopy(file: string, copy: string): void {
  if (!fs.existsSync(copy)) fs.copyFileSync(file, copy);
}

/** Lit, modifie et réenregistre l'ensemble des configurations. */
export function updateCabinetSet(home: string, change: (set: CabinetSet) => CabinetSet): CabinetSet | undefined {
  const set = loadCabinetSet(home);
  if (!set) return undefined;
  const next = change(set);
  saveCabinetSet(home, next);
  return next;
}

/** Configuration active : celle que lisent le menu, les réglages de VPX et l'assistant. */
export function loadCabinet(home: string): CabinetConfiguration | undefined {
  const set = loadCabinetSet(home);
  const active = set && activeConfiguration(set);
  // Les noms que le joueur a donnés à ses boutons suivent la configuration lue : tout ce qui cite un
  // bouton (keyLabel) les affiche, sans que chaque appelant les passe (button-names.ts).
  setButtonNames(active?.buttonNames);
  return active;
}

/**
 * Enregistre une configuration : celle qui porte le même identifiant, sinon la
 * configuration active (l'assistant, l'étape « Boutons » et la remise des touches
 * refont celle qui sert). Sans aucune configuration, crée la première, « Borne ».
 */
export function saveCabinet(home: string, cabinet: Cabinet | CabinetConfiguration): string {
  const set = loadCabinetSet(home);
  const target = set && (set.configurations.find((c) => c.id === (cabinet as Partial<CabinetConfiguration>).id) ?? activeConfiguration(set));
  if (!set || !target) {
    setButtonNames(cabinet.buttonNames);
    return saveCabinetSet(home, addConfiguration(set, cabinet).set);
  }
  // Réglages que l'assistant ne demande pas (écran du navigateur intégré) : gardés quand il refait le modèle.
  const kept = !('browserScreen' in cabinet) && target.browserScreen ? { browserScreen: target.browserScreen } : {};
  // Noms des boutons : ceux du modèle déjà enregistré quand l'assistant refait le modèle sans les connaître.
  const names = !('buttonNames' in cabinet) && target.buttonNames ? { buttonNames: target.buttonNames } : {};
  const saved: CabinetConfiguration = { ...kept, ...names, ...cabinet, id: target.id, name: target.name, ...(target.iniFile && { iniFile: target.iniFile }), updatedAt: new Date().toISOString() };
  setButtonNames(saved.buttonNames);
  return saveCabinetSet(home, { ...set, configurations: set.configurations.map((c) => (c.id === target.id ? saved : c)) });
}

/**
 * Nouvelle configuration (assistant lancé par « Nouvelle configuration ») : elle
 * devient active et retenue pour ces écrans. Son VPinballX.ini part d'une copie de
 * celui de la configuration active, pour garder les réglages faits à la main qui ne
 * dépendent pas des écrans (qualité graphique, physique…) ; la synchronisation y
 * écrit ensuite les clés des écrans, du son et des boutons.
 */
export function createConfiguration(home: string, baseIni: string, cabinet: Cabinet, observed: ObservedDisplay[], name?: string): CabinetConfiguration {
  const set = loadCabinetSet(home);
  const from = set && activeConfiguration(set);
  const added = addConfiguration(set, cabinet, name);
  const ini = configIniPath(baseIni, added.configuration);
  const source = configIniPath(baseIni, from);
  if (from && !fs.existsSync(ini) && fs.existsSync(source)) {
    fs.mkdirSync(path.dirname(ini), { recursive: true });
    fs.copyFileSync(source, ini);
  }
  const configuration = { ...added.configuration, vpx: { iniPath: ini } };
  const next = rememberChoice(
    { ...added.set, configurations: added.set.configurations.map((c) => (c.id === configuration.id ? configuration : c)) },
    observed,
    configuration.id,
  );
  saveCabinetSet(home, next);
  return configuration;
}

export interface ConfigurationSelection {
  choice: ConfigurationChoice;
  /** Configuration à utiliser ; undefined quand l'utilisateur doit choisir. */
  configuration?: CabinetConfiguration;
  /** Configuration utilisée jusque-là, quand la reconnaissance en change. */
  previous?: CabinetConfiguration;
  /** Constats de la reconnaissance, à joindre à ceux de la synchronisation. */
  findings: SyncFinding[];
  /** Explication en une phrase. */
  summary: string;
  /** Écrans enregistrés dont la taille a été remise à l'endroit (repairScreenGeometry), pour le journal. */
  repaired?: string[];
}

/**
 * Reconnaît la configuration branchée (démarrage, avant chaque partie, commande
 * sync) et en fait la configuration active. Ambiguïté ou aucune correspondance :
 * rien ne change, l'utilisateur choisit (constat bloquant pour la synchronisation).
 */
export function selectConfiguration(home: string, observed: ObservedDisplay[]): ConfigurationSelection | undefined {
  const loaded = loadCabinetSet(home);
  if (!loaded) return undefined;
  const fixed = repairScreenGeometry(loaded, observed);
  const set = fixed ? fixed.set : loaded;
  if (fixed) saveCabinetSet(home, set);
  const repaired = fixed && { repaired: fixed.repaired };
  const choice = chooseConfiguration(set, observed);
  const summary = explainChoice(set, choice);
  const configuration = set.configurations.find((c) => c.id === chosenId(choice));
  if (!configuration) {
    return { choice, summary, ...repaired, findings: [{ severity: 'blocking', message: t('Configuration de la borne à choisir. {summary}', { summary }) }] };
  }
  const before = activeConfiguration(set);
  const previous = before && before.id !== configuration.id ? before : undefined;
  if (set.active !== configuration.id) saveCabinetSet(home, { ...set, active: configuration.id });
  const score = choice.scores.find((s) => s.id === configuration.id)!;
  const findings: SyncFinding[] = [];
  if (previous) {
    findings.push({ severity: 'warning', message: t('Configuration changée : « {name} » à la place de « {previous} ». {summary}', { name: configuration.name, previous: previous.name, summary }) });
  } else findings.push({ severity: score.missing.length ? 'warning' : 'info', message: t('Configuration {summary}', { summary }) });
  return { choice, configuration, previous, findings, summary, ...repaired };
}

/**
 * Mémoire des clés écrites, un jeu de valeurs par VPinballX.ini : chaque
 * configuration a le sien. L'ancien format (un seul fichier) est lu comme une entrée.
 */
interface OwnedMemoryFile {
  version: 2;
  files: { iniPath: string; values: OwnedMemory }[];
}

function readOwnedMemoryFile(home: string): OwnedMemoryFile {
  const file = path.join(home, OWNED_MEMORY_FILE);
  if (!fs.existsSync(file)) return { version: 2, files: [] };
  const saved = readJsonFile(file) as Partial<OwnedMemoryFile> & { iniPath?: string; values?: OwnedMemory };
  if (Array.isArray(saved.files)) return { version: 2, files: saved.files };
  return { version: 2, files: saved.iniPath && saved.values ? [{ iniPath: saved.iniPath, values: saved.values }] : [] };
}

const samePath = (a: string, b: string) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

/** Valeurs des clés gérées écrites la dernière fois dans ce VPinballX.ini ; undefined s'il n'a jamais été écrit. */
export function loadOwnedMemory(home: string, iniPath: string): OwnedMemory | undefined {
  return readOwnedMemoryFile(home).files.find((f) => samePath(f.iniPath, iniPath))?.values;
}

export function saveOwnedMemory(home: string, iniPath: string, values: OwnedMemory): void {
  const memory = readOwnedMemoryFile(home);
  const files = [...memory.files.filter((f) => !samePath(f.iniPath, iniPath)), { iniPath, values }];
  writeFileAtomic(path.join(home, OWNED_MEMORY_FILE), JSON.stringify({ version: 2, files }, null, 2) + '\n');
}

/**
 * Oublie ce qui a été écrit dans ce VPinballX.ini : une clé retirée du fichier hors de la synchronisation (copie
 * d'un .ini d'une autre version de VPX, vpx-ini-transfert.ts) ne passerait sinon pour une modification du joueur,
 * que la synchronisation respecte sans la réécrire.
 */
export function forgetOwnedMemory(home: string, iniPath: string): void {
  const memory = readOwnedMemoryFile(home);
  if (!memory.files.some((f) => samePath(f.iniPath, iniPath))) return;
  writeFileAtomic(path.join(home, OWNED_MEMORY_FILE), JSON.stringify({ version: 2, files: memory.files.filter((f) => !samePath(f.iniPath, iniPath)) }, null, 2) + '\n');
}

/**
 * Fichier JSON, BOM UTF-8 compris : le Bloc-notes et Set-Content -Encoding UTF8 de
 * Windows PowerShell en mettent un, que JSON.parse refuse (« Unexpected token »).
 * Tout fichier JSON qu'un humain ou un autre outil peut écrire passe par ici.
 */
export function readJsonFile(file: string): unknown {
  return JSON.parse(readTextWithRetry(file).replace(/^﻿/, ''));
}

/**
 * Lit un fichier JSON gardé par la borne. Absent : undefined. Illisible (abîmé, tronqué) : il est
 * mis de côté à son nom suivi de « .illisible-<date> », pour qu'un enregistrement ne l'écrase pas
 * (`setAside` : où il est) ; la lecture repart de rien.
 */
export function readKeptJson(file: string, now = new Date()): { value?: unknown; setAside?: string } {
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return {};
  }
  try {
    return { value: JSON.parse(text.replace(/^﻿/, '')) as unknown };
  } catch {
    const ext = path.extname(file);
    const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\..*$/, '');
    const setAside = path.join(path.dirname(file), `${path.basename(file, ext)}.illisible-${stamp}${ext}`);
    try {
      renameWithRetry(file, setAside);
      return { setAside };
    } catch {
      // Pas déplaçable (verrouillé) : signalé quand même ; l'enregistrement suivant échouera ou le remplacera.
      return { setAside: file };
    }
  }
}

export function readTextIfExists(file: string): string {
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
}

export interface WriteReport {
  path: string;
  backup: string | undefined;
}

/**
 * Sauvegarde horodatée de l'ancien fichier (10 conservées), écriture atomique,
 * puis relecture pour vérifier que le disque contient bien ce qu'on a écrit.
 */
export function writeWithBackup(file: string, content: string, backupDir: string): WriteReport {
  let backup: string | undefined;
  if (fs.existsSync(file)) {
    fs.mkdirSync(backupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    backup = path.join(backupDir, `${path.basename(file)}.${stamp}`);
    fs.copyFileSync(file, backup);
    pruneBackups(backupDir, path.basename(file));
  }
  writeFileAtomic(file, content);
  if (fs.readFileSync(file, 'utf8') !== content) {
    throw new Error(t('Relecture de {file} : le contenu ne correspond pas à ce qui a été écrit.', { file }));
  }
  return { path: file, backup };
}

function pruneBackups(dir: string, base: string): void {
  const olds = fs
    .readdirSync(dir)
    .filter((f) => f.startsWith(`${base}.`))
    .sort();
  for (const f of olds.slice(0, Math.max(0, olds.length - BACKUPS_KEPT))) {
    fs.rmSync(path.join(dir, f));
  }
}
