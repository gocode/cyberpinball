// Le travail d'une installation, hors du processus principal. D'abord le calcul de son plan
// (parties retrouvées dans l'installation d'origine, rangement,
// liens, place sur les disques, version des VPX) : ce sont des
// dizaines de milliers de lectures, et toutes les touches passent par ce processus. Relevé du
// 04/12/2026 : sur un gros import, le front-end figé près de cinq minutes. Le fil
// (install-plan-worker.ts) reçoit des données et rend des données ; sans fil, le calcul se fait sur
// place, et le journal le dit. L'écran « Plan d'installation » se construit ensuite sans rien lire.
// Le même fil copie ensuite les fichiers (install-apply.ts).
// Aucun import d'electron : le fil ne l'a pas. Fixé par plan-hors-principal.test.ts.

import * as path from 'node:path';
import { Worker } from 'node:worker_threads';
import {
  checkOtherVpx,
  importLinks,
  importSpace,
  installationCompanions,
  planImport,
  readVpxFileVersion,
  withProposals,
  type ArchiveDest,
  type ArchiveLine,
  type CompanionReport,
  type ImportLinks,
  type ImportPlan,
  type ImportSource,
  type ImportSpace,
  type InstallProgress,
  type InstallationHints,
  type Language,
  type PlanOptions,
  type SourceFiles,
} from '@cyberpinball/core';
import { applyInstallFiles, type ApplyJob } from './install-apply';

/** Ce que l'écran « Plan d'installation » aurait à lire des VPX : lu avec le plan. */
export interface PlanVpxFacts {
  /** Format de chaque .vpx à installer (readVpxFileVersion), par chemin en minuscules. */
  formats: Map<string, number | undefined>;
  /** Version de chaque exécutable de VPX d'une autre installation, par chemin en minuscules. */
  versions: Map<string, string | undefined>;
}

/** Parcours et tailles gardés d'un plan à l'autre (le plan se refait à chaque choix). */
export interface PlanCaches {
  sizes: Map<string, number>;
  linkScan: Map<string, SourceFiles>;
}

export interface InstallPlanRequest extends PlanCaches {
  language: Language;
  sources: ImportSource[];
  /** Les parties à chercher d'abord dans l'installation d'origine (premier calcul). */
  find?: { exclude: string[]; hints: InstallationHints };
  options: PlanOptions;
  /** Les exécutables de VPX de l'autre installation, et ce qui en est déjà connu. */
  exes: string[];
  known: PlanVpxFacts;
}

export interface InstallPlanResult extends PlanCaches {
  /** Sources du plan : avec les parties retrouvées quand elles ont été cherchées. */
  sources: ImportSource[];
  companions?: CompanionReport[];
  plan: ImportPlan;
  links?: ImportLinks;
  space: ImportSpace;
  vpx: PlanVpxFacts;
  /** Contenu de l'archive (archive-contenu.ts) : une ligne par élément, si une archive en a plusieurs. */
  archive?: ArchiveLine[];
  /** Destinations des éléments, choisies et proposées d'office. */
  assignments?: Map<string, ArchiveDest>;
}

/** La place demandée par un plan déjà fait, revue avant de copier. */
export interface SpaceRequest extends PlanCaches {
  language: Language;
  spaceOf: ImportPlan;
}

export type PlanJob = InstallPlanRequest | SpaceRequest | ApplyJob;
export type PlanJobResult = InstallPlanResult | ImportSpace | null;

/** Le calcul entier, tel que le fil l'exécute. */
export function computeInstallPlan(request: InstallPlanRequest): InstallPlanResult {
  const { sizes, linkScan, options } = request;
  let sources = request.sources;
  let companions = options.companions;
  if (request.find) {
    const found = installationCompanions(sources, (vpx) => options.scripts?.get(vpx.toLowerCase()), request.find.exclude, request.find.hints);
    sources = found.sources;
    companions = found.reports;
  }
  // Archive d'un créateur (table, PuP-Pack, frontons, musique…) : l'écran « Contenu de l'archive »
  // (archive-contenu.ts) montre chaque élément ; ce qu'il propose de lui-même (table identique à
  // celle installée : ignorée ; image en vrac : d'après son nom ou sa forme) est déjà dans le plan.
  const proposals = withProposals(planImport(sources, { ...options, companions }), options.assignments, (assignments) => planImport(sources, { ...options, companions, assignments }));
  const plan = proposals.plan;
  const links = importLinks(plan, linkScan);
  const space = importSpace(plan, { sizes, scan: linkScan });
  const formats = new Map(request.known.formats);
  for (const table of plan.tables) {
    const from = table.steps.find((s) => s.kind === 'table')?.from;
    if (from && /\.vpx$/i.test(from) && !formats.has(from.toLowerCase())) formats.set(from.toLowerCase(), readVpxFileVersion(from));
  }
  const versions = new Map(request.known.versions);
  for (const exe of request.exes) {
    if (versions.has(exe.toLowerCase())) continue;
    const checked = checkOtherVpx(exe, undefined);
    versions.set(exe.toLowerCase(), checked.ok ? checked.version : undefined);
  }
  return { sources, companions, plan, links, space, sizes, linkScan, vpx: { formats, versions }, ...(proposals.lines ? { archive: proposals.lines } : {}), ...(proposals.assignments ? { assignments: proposals.assignments } : {}) };
}

export function runPlanJob(job: PlanJob, report?: (progress: InstallProgress) => void): PlanJobResult {
  if ('apply' in job) {
    applyInstallFiles(job.apply, report);
    return null;
  }
  return 'spaceOf' in job ? importSpace(job.spaceOf, { sizes: job.sizes, scan: job.linkScan }) : computeInstallPlan(job);
}

/** Le fil n'a pas pu démarrer : rien n'a été calculé. */
class WorkerUnavailable extends Error {}

function inWorker<T extends PlanJobResult>(job: PlanJob, script: string, report?: (progress: InstallProgress) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    let started = false;
    const fail = (error: Error) => reject(started ? error : new WorkerUnavailable(error.message));
    let worker: Worker;
    try {
      worker = new Worker(script, { workerData: job });
    } catch (error) {
      fail(error as Error);
      return;
    }
    worker.on('message', (message: { started?: true; progress?: InstallProgress; result?: T }) => {
      if (message.started) started = true;
      else if (message.progress) report?.(message.progress);
      else resolve(message.result!);
    });
    worker.once('error', fail);
    worker.once('exit', (code) => fail(new Error(`fil arrêté sans réponse (code ${code})`))); // i18n-ignore : journal
  });
}

/** Fait le calcul dans le fil ; sur place seulement s'il ne démarre pas. Une erreur du calcul est rendue telle quelle. */
export async function planJob<T extends PlanJobResult>(job: PlanJob, script = path.join(__dirname, 'install-plan-worker.js'), report?: (progress: InstallProgress) => void): Promise<T> {
  try {
    return await inWorker<T>(job, script, report);
  } catch (error) {
    if (!(error instanceof WorkerUnavailable)) throw error;
    console.warn(`Travail d'installation fait sur le processus principal, le fil n'a pas démarré : ${error.message}`); // i18n-ignore : journal
    return runPlanJob(job, report) as T;
  }
}
