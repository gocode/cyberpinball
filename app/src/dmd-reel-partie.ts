// DMD réel : le serveur du DMD a-t-il vu VPX pendant la partie, et VPinballX.ini lui laisse-t-il la voie ?
//
// Rapport d'un joueur de décembre 2026 : DMD noir sur toutes les tables à DMD d'une borne PIN2DMD, sans que
// la Santé, le journal ou l'écran des modifications à la main ne disent pourquoi. Ce module relie :
// - le serveur du DMD (dmd-server.ts) : combien de clients se sont connectés pendant la partie ;
// - vpinball.log de la partie : une table à DMD (« DMD Source Changed ») sans aucun client = DMD noir ;
// - [Plugin.DMDUtil] de VPinballX.ini : les valeurs qui empêchent VPX de joindre le serveur (constats du cœur,
//   dmd-reel-ini.ts), avec de quoi les remettre.
// Rien ici ne change ce qui se lance en partie : la détection lit, la remise n'écrit que sur demande.

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  applyVpxSettings,
  dmdNoClientJournal,
  dmdNoClientProblem,
  dmdServerClientLine,
  dmdUtilFaults,
  vpxDrivesPin2dmd,
  dmdUtilOwnedId,
  dmdUtilRestore,
  IniDocument,
  loadCabinet,
  saveCabinet,
  writeFileAtomic,
  type DmdUtilFault,
  type Locations,
} from '@cyberpinball/core';
import { dmdServerReady, vpxUsesDmdServer } from './dmd-server';
import { activeVpxIni } from './vpx-ini';
import { locations, vpxInstall } from './paths';

let clients = 0;

/** Chaque ligne du serveur du DMD (dmd-server.ts) : compte les clients qui se connectent. */
export function noteDmdServerLine(line: string): void {
  if (dmdServerClientLine(line)) clients++;
}

/** Juste après handDmdToVpx : le compteur de clients à cet instant. */
export function dmdClientMark(): number {
  return clients;
}

const VERDICT_FILE = 'dmd-reel-partie.json';

interface Verdict {
  at: string;
  tableId: string;
  problem: string;
}

function verdictPath(dataDir: string): string {
  return path.join(dataDir, VERDICT_FILE);
}

function readVerdict(dataDir: string): Verdict | undefined {
  try {
    const v = JSON.parse(fs.readFileSync(verdictPath(dataDir), 'utf8')) as Verdict;
    return typeof v.problem === 'string' && v.problem ? v : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Après une partie : la ligne du journal (undefined : rien à dire) et le verdict gardé pour la Santé.
 * Seulement quand VPX passait par le serveur (DMDServer = 1) : sinon l'absence de client est normale.
 * Une table à DMD avec un client efface le verdict d'avant ; une table sans DMD le laisse.
 */
export function dmdReelAfterGame(dataDir: string, tableId: string, gameLines: readonly string[], mark: number, throughServer = vpxUsesDmdServer()): string | undefined {
  if (!throughServer) return undefined;
  const seen = clients - mark;
  const problem = dmdNoClientProblem(gameLines, seen);
  const hasDmd = gameLines.some((l) => l.includes('DMD Source Changed'));
  try {
    if (problem) fs.writeFileSync(verdictPath(dataDir), JSON.stringify({ at: new Date().toISOString(), tableId, problem } satisfies Verdict));
    else if (hasDmd) fs.rmSync(verdictPath(dataDir), { force: true });
  } catch {
    // Le verdict est une aide : sans lui, le journal le dit encore.
  }
  return dmdNoClientJournal(tableId, gameLines, seen);
}

/** [Plugin.DMDUtil] de la configuration active, face au serveur du DMD. Vide si le serveur ne tient pas le DMD. */
export function dmdReelFaults(loc: Locations = locations()): DmdUtilFault[] {
  if (!dmdServerReady()) return [];
  try {
    return dmdUtilFaults(fs.readFileSync(activeVpxIni(loc), 'utf8'), true, vpxDrivesPin2dmd(vpxInstall(loc)?.version));
  } catch {
    return [];
  }
}

/** Points de la Santé (ligne « DMD réel ») : constats de VPinballX.ini, puis la dernière partie sans client. */
export function dmdReelHealthProblems(loc: Locations = locations()): string[] {
  const problems = dmdReelFaults(loc).map((f) => f.message);
  const verdict = readVerdict(loc.dataDir);
  if (verdict && dmdServerReady()) problems.push(verdict.problem);
  return problems;
}

/**
 * « Remettre les réglages de VPX pour le DMD » : les valeurs de Cyber Pinball pour les clés en défaut, et ces clés
 * ne sont plus « gardées » (cabinet.vpxManual) : la synchronisation les écrit de nouveau. Retourne les clés remises.
 */
export function restoreDmdUtilSettings(loc: Locations = locations()): string[] {
  const faults = dmdReelFaults(loc);
  if (!faults.length) return [];
  const iniPath = activeVpxIni(loc);
  const doc = IniDocument.parse(fs.readFileSync(iniPath, 'utf8'));
  const changes = applyVpxSettings(doc, dmdUtilRestore(faults));
  if (changes.length) writeFileAtomic(iniPath, doc.toString());
  const cabinet = loadCabinet(loc.dataDir);
  const ids = new Set(faults.map((f) => dmdUtilOwnedId(f.key)));
  if (cabinet?.vpxManual?.some((id) => ids.has(id))) saveCabinet(loc.dataDir, { ...cabinet, vpxManual: cabinet.vpxManual.filter((id) => !ids.has(id)) });
  try {
    fs.rmSync(verdictPath(loc.dataDir), { force: true });
  } catch {
    // Sans effet : le verdict s'efface à la prochaine partie qui joint le serveur.
  }
  console.log(`DMD réel : réglages de [Plugin.DMDUtil] remis (${faults.map((f) => `${f.key} = ${f.current} → ${f.expected}`).join(', ')}).`); // i18n-ignore : journal
  return faults.map((f) => f.key);
}
