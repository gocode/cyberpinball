// La copie d'une installation (tables, ROM, archives déplacées), exécutée dans le fil du plan
// (install-plan.ts) : des gigaoctets copiés d'un bloc, et toutes les touches passent par le
// processus principal. Sans fil, la copie se fait sur place et le journal le dit. L'écran
// « Installation… » ignore les touches jusqu'au bout. Aucun import d'electron : le fil ne l'a pas.
// Fixé par plan-hors-principal.test.ts.

import * as fs from 'node:fs';
import { applyImport, applyRomImport, moveToTrash, type ImportContext, type Language, type RomImport, type TablePlan } from '@cyberpinball/core';

export interface InstallFiles extends ImportContext {
  tables: TablePlan[];
  roms: RomImport[];
  /** Archives importées en déplacement : à la corbeille une fois leur contenu en place. */
  archives: string[];
}

export interface ApplyJob {
  language: Language;
  apply: InstallFiles;
}

/** Les tables, puis les ROM (leurs dossiers de table créés), puis les archives. */
export function applyInstallFiles(files: InstallFiles): void {
  const ctx: ImportContext = { trashDir: files.trashDir, cleanupRoots: files.cleanupRoots };
  for (const table of files.tables) applyImport(table, ctx);
  for (const rom of files.roms) applyRomImport(rom, ctx);
  for (const archive of files.archives) if (fs.existsSync(archive)) moveToTrash(archive, ctx);
}
