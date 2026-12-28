// Dossiers de travail (téléchargement en cours, enregistrement d'une musique) : leur nettoyage ne doit
// jamais faire échouer le travail. Windows refuse un moment de vider un dossier dont un fichier est
// encore tenu (antivirus, lecteur qui se ferme) : ENOTEMPTY, EBUSY, EPERM.

import * as fs from 'node:fs';

/** Efface un dossier de travail, avec de nouveaux essais sans bloquer ; false (et une ligne au journal) s'il en reste. */
export async function removeWorkFolder(dir: string, remove: (dir: string) => Promise<void> = removeRetrying): Promise<boolean> {
  try {
    await remove(dir);
    return true;
  } catch (error) {
    console.log(`Dossier de travail pas effacé, il le sera la prochaine fois : ${(error as Error).message}`); // i18n-ignore : journal
    return false;
  }
}

const removeRetrying = (dir: string): Promise<void> => fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
