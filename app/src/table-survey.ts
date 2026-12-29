// Relevé de toutes les tables pour la santé de la borne, hors du processus principal.
//
// Mesure sur une borne (02/12/2026, 36 tables, i9 et SSD) : le médecin rapide de chaque table
// coûte 3,6 s de calcul à chaud et jusqu'à 25 s au premier lancement après l'allumage (cache
// disque froid, antivirus). Fait dans le processus principal, qui reçoit toutes les touches, il
// le figeait par à-coups de 0,5 à 3 s entre la 15e et la 45e seconde : les boutons répondaient en
// retard. Rendre la main entre deux tables n'y suffit pas, une seule table dépasse la seconde.
// Le relevé tourne donc dans un fil à part (table-survey-worker.ts) ; le processus principal ne
// prépare que ce que lui seul sait (écrans, modèle de borne, orientation).
//
// Le médecin d'une table (diagnoseQuickly) est le même ici et dans le processus principal, qui le
// garde en repli si le fil ne démarre pas. Aucun import d'electron : le fil ne l'a pas
// (releve-hors-principal.test.ts).

import * as fs from 'node:fs';
import * as path from 'node:path';
import { Worker } from 'node:worker_threads';
import {
  diagnose,
  expectedPackNames,
  loadMediaDb,
  loadVpsDb,
  matchMediaDb,
  proposeMediaDb,
  pupVideosDir,
  readDofSetup,
  repairMojibake,
  samePath,
  splitIgnoredFindings,
  type DoctorContext,
  type Finding,
  type Language,
  type MediaDbQuality,
  type MediaFacts,
  type TableEntry,
} from '@cyberpinball/core';
import { createRomVolumes } from './rom-volume';
import { cachedScript } from './vbs';
import { createManagedPort } from './vpx-gere';

/** Ce qu'un relevé partage entre les tables, lu une seule fois. */
export interface QuickDoctorInput {
  dataDir: string;
  tablesDir: string;
  /** Toutes les tables : les autres versions d'un dossier disent les packs qu'elles attendent. */
  tables: TableEntry[];
  cabinet?: DoctorContext['cabinet'];
  vpxLog?: string;
  romLibrary?: string;
  /** VPinballX.ini de la borne et lunettes 3D choisies (stereotrap.ts). */
  /** Texte du VPinballX.ini de la configuration active (pour le médecin). */
  settingsIni?: DoctorContext['vpxIni'];
  glasses3dOn?: DoctorContext['glasses3dOn'];
  orientation?: DoctorContext['orientation'];
  vpxDir?: string;
  dof?: DoctorContext['dof'];
  romVolume?(table: TableEntry): DoctorContext['romVolume'];
  vpx?: DoctorContext['vpx'];
  unspike?: DoctorContext['unspike'];
}

/** Packs attendus par les autres versions du dossier ; undefined si le script de l'une d'elles n'est pas lu. */
export function otherPackNamesOf(tables: TableEntry[], table: TableEntry, dataDir: string): string[] | undefined {
  const others = tables.filter((t) => samePath(t.folder, table.folder) && !samePath(t.file, table.file));
  const names: string[] = [];
  for (const other of others) {
    const facts = cachedScript(other.file, dataDir);
    if (!facts) return undefined;
    names.push(...expectedPackNames(facts));
  }
  return names;
}

/** Les constats d'une table sans lancer VPX ni convertir de vidéo ; undefined si son script n'a pas pu être lu. */
export function diagnoseQuickly(input: QuickDoctorInput, table: TableEntry): Finding[] | undefined {
  const script = cachedScript(table.file, input.dataDir);
  if (!script) return undefined;
  const findings = diagnose(table, {
    tablesDir: input.tablesDir,
    script,
    logsDir: path.join(input.dataDir, 'logs'),
    cabinet: input.cabinet,
    vpxLog: input.vpxLog,
    otherPackNames: otherPackNamesOf(input.tables, table, input.dataDir),
    scriptOf: (vpx) => cachedScript(vpx, input.dataDir),
    romLibrary: input.romLibrary,
    vpxIni: input.settingsIni,
    glasses3dOn: input.glasses3dOn,
    orientation: input.orientation,
    vpxDir: input.vpxDir,
    dof: input.dof,
    romVolume: input.romVolume?.(table),
    vpx: input.vpx,
    unspike: input.unspike,
  });
  return splitIgnoredFindings(findings, table.info).shown;
}

/** Une table vue par le relevé. */
export interface SurveyedTable {
  file: string;
  title: string;
  /** Un dossier pupvideos à côté de la table : son PuP-Pack est relevé à part. */
  hasPack: boolean;
  findings?: Finding[];
}

/** Un dossier pupvideos à côté de la table (dossier illisible : non). */
function hasPupFolder(folder: string): boolean {
  try {
    return pupVideosDir(folder) !== undefined;
  } catch {
    return false;
  }
}

/** Toutes les tables, l'une après l'autre ; `pause` rend la main entre deux (repli dans le processus principal). */
export async function surveyDoctor(
  tables: TableEntry[],
  doctor: (table: TableEntry) => Finding[] | undefined,
  pause: () => Promise<void>,
): Promise<SurveyedTable[]> {
  const seen: SurveyedTable[] = [];
  for (const table of tables) {
    await pause();
    let findings: Finding[] | undefined;
    try {
      findings = doctor(table);
    } catch (error) {
      // Une table illisible n'arrête pas le relevé : elle est à revoir, chez son médecin.
      findings = [{ code: 'scriptUnreadable', severity: 'warning', title: (error as Error).message, detail: '' }];
    }
    seen.push({ file: table.file, title: table.title, hasPack: hasPupFolder(table.folder), findings });
  }
  return seen;
}

/** Une table par dossier : les versions d'un même jeu partagent ses médias, rangés au nom du dossier. */
export function oneByFolder(tables: TableEntry[], tablesDir: string): TableEntry[] {
  const seen = new Set<string>();
  return tables.filter((t) => {
    const key = (samePath(t.folder, tablesDir) ? t.file : t.folder).toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export interface MediaSurveyInput {
  tablesDir: string;
  downloads: string;
  root: string;
  quality: MediaDbQuality;
}

/**
 * Ce que VPinMediaDB ajouterait aux tables, d'après l'index et la base VPS déjà gardés : ni
 * réseau, ni VPX, ni recherche approfondie ; seules les tables reconnues avec certitude
 * comptent, comme dans le plan de « Médias manquants » (Santé de la borne, health.ts).
 */
export async function surveyMedia(tables: TableEntry[], input: MediaSurveyInput, pause: () => Promise<void>): Promise<MediaFacts> {
  const found = loadMediaDb(input.downloads);
  if (!found) return { tables: 0, medias: 0 };
  const vps = loadVpsDb(input.downloads);
  const facts: MediaFacts = { index: (found.checkedAt ?? found.downloadedAt)?.toISOString(), tables: 0, medias: 0 };
  for (const table of oneByFolder(tables, input.tablesDir)) {
    await pause();
    const match = matchMediaDb(found, table, vps);
    if (!match.confident) continue;
    const proposals = proposeMediaDb(table, match.candidates[0]!.entry, input.quality, { root: input.root, missingOnly: true });
    const missing = proposals.filter((p) => p.selected !== undefined).length;
    if (!missing) continue;
    facts.tables++;
    facts.medias += missing;
  }
  return facts;
}

/** Ce que le processus principal remet au fil : des données seulement. */
export interface SurveyRequest {
  language: Language;
  doctor: Omit<QuickDoctorInput, 'vpxLog' | 'dof' | 'romVolume' | 'vpx'> & {
    /** Journal de VPX, lu par le fil. */
    vpxLogFile?: string;
    /** Où lire la configuration DOF (dof-files.ts, dofSources) ; absent sans VPX. */
    dof?: Parameters<typeof readDofSetup>;
    /** Dossier PinMAME partagé, pour le volume des ROM. */
    sharedPinmame?: string;
    vpx?: { own?: string; others: NonNullable<DoctorContext['vpx']>['others']; managed: boolean };
  };
  media?: MediaSurveyInput;
}

export interface SurveyResult {
  tables: SurveyedTable[];
  media?: MediaFacts;
}

function readQuietly<T>(read: () => T): T | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}

/** Le relevé entier, tel que le fil l'exécute (table-survey-worker.ts). */
export async function runSurvey(request: SurveyRequest): Promise<SurveyResult> {
  const pause = () => Promise.resolve();
  const { vpxLogFile, dof, sharedPinmame, vpx, ...shared } = request.doctor;
  const romVolumes = createRomVolumes({ dataDir: shared.dataDir, romsOf: (table) => cachedScript(table.file, shared.dataDir)?.roms ?? [], sharedPinmame: () => sharedPinmame });
  const input: QuickDoctorInput = {
    ...shared,
    vpxLog: vpxLogFile ? readQuietly(() => repairMojibake(fs.readFileSync(vpxLogFile, 'utf8'))) : undefined,
    dof: dof ? readQuietly(() => readDofSetup(...dof)) : undefined,
    romVolume: (table) => romVolumes.view(table),
    vpx: vpx ? { own: vpx.own, others: vpx.others, ...(vpx.managed && { comMissing: createManagedPort(() => undefined).missingCom }) } : undefined,
  };
  const tables = await surveyDoctor(shared.tables, (table) => diagnoseQuickly(input, table), pause);
  const media = request.media ? await surveyMedia(shared.tables, request.media, pause) : undefined;
  return { tables, ...(media && { media }) };
}

/** Au-delà, le fil est arrêté : un relevé qui ne finit pas ne doit pas retenir les suivants. */
export const SURVEY_TIMEOUT_MS = 10 * 60_000;

/** Lance le relevé dans un fil ; rejette s'il ne démarre pas, s'arrête sans répondre ou dépasse le délai. */
export function surveyInWorker(request: SurveyRequest, script = path.join(__dirname, 'table-survey-worker.js'), timeoutMs = SURVEY_TIMEOUT_MS): Promise<SurveyResult> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(script, { workerData: request });
    const timer = setTimeout(() => {
      reject(new Error('délai dépassé')); // i18n-ignore : journal
      void worker.terminate();
    }, timeoutMs);
    worker.once('message', (result: SurveyResult) => resolve(result));
    worker.once('error', reject);
    worker.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`fil arrêté sans réponse (code ${code})`)); // i18n-ignore : journal
    });
  });
}
