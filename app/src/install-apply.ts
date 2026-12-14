// La copie d'une installation (tables, ROM, archives déplacées), exécutée dans le fil du plan
// (install-plan.ts) : des gigaoctets copiés d'un bloc, et toutes les touches passent par le
// processus principal. Sans fil, la copie se fait sur place et le journal le dit. L'écran
// « Installation… » ignore les touches jusqu'au bout. Aucun import d'electron : le fil ne l'a pas.
// Fixé par plan-hors-principal.test.ts.

import { resumeInstall, runInstall, type ImportContext, type InstallProgress, type Language, type RomImport, type TablePlan } from '@cyberpinball/core';

export interface InstallFiles extends ImportContext {
  tables: TablePlan[];
  roms: RomImport[];
  /** Archives importées en déplacement : à la corbeille une fois leur contenu en place. */
  archives: string[];
  /** Le journal de la copie (importjournal.ts) : écrit avant, mis à jour après chaque table, effacé à la fin. */
  journalDir: string;
}

/** Reprise d'un import resté inachevé : tout est dans son journal. */
export interface ResumeFiles {
  journalDir: string;
  resume: true;
}

export interface ApplyJob {
  language: Language;
  apply: InstallFiles | ResumeFiles;
}

/**
 * Les tables, puis les ROM (leurs dossiers de table créés), puis les archives : table par table, avec un
 * journal qui permet de reprendre après une coupure (importjournal.ts). `report` : où la copie en est.
 */
export function applyInstallFiles(files: InstallFiles | ResumeFiles, report?: (progress: InstallProgress) => void): void {
  if ('resume' in files) {
    if (!resumeInstall(files.journalDir, { onProgress: report })) throw new Error('Aucun import à reprendre.'); // i18n-ignore : erreur de programmation
    return;
  }
  runInstall(files.journalDir, files, { onProgress: report });
}
