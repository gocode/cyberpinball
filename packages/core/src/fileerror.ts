// Une opération sur les fichiers refusée par Windows, dite à l'écran en une phrase : quel fichier, pourquoi, et quoi
// faire. Le 19/11/2026, mettre une table à la corbeille pendant qu'un de ses fichiers était ouvert ailleurs (EPERM sur
// le renommage du dossier) laissait une vingtaine d'« exception non rattrapée » au journal, une par appui, et rien à
// l'écran. Toute action du front-end qui touche aux fichiers passe désormais par là (library.ts, runAction).

import * as path from 'node:path';
import { formatList, t } from './i18n';

/** Une erreur de Node sur un fichier (code, chemin). */
interface FsError {
  code?: string;
  path?: string;
  dest?: string;
  message?: string;
}

/** L'erreur vient-elle d'un fichier tenu par un autre programme (renommage, suppression refusés) ? */
export function isFileLocked(error: unknown): boolean {
  const code = (error as FsError | undefined)?.code;
  return code === 'EPERM' || code === 'EBUSY' || code === 'EACCES';
}

/**
 * Ce que l'écran dit d'une opération refusée. `holders` : les programmes qui tiennent le fichier, quand Windows sait le
 * dire (fileHolders de win-displays).
 */
export function fileErrorText(error: unknown, holders: readonly string[] = []): string {
  // Un code connu a sa phrase ; sinon la raison d'origine reste (systemErrorReason).
  const e = (error ?? {}) as FsError;
  const name = e.path ? path.basename(e.path) : undefined;
  if (isFileLocked(error)) {
    if (holders.length) return t('« {name} » est ouvert dans {programs} : ferme-le, puis réessaie.', { name: name ?? '?', programs: formatList(holders) });
    return t('« {name} » est ouvert par un autre programme (VPX, un lecteur vidéo, l’Explorateur de fichiers…) : ferme-le, puis réessaie.', { name: name ?? '?' });
  }
  if (e.code === 'ENOSPC') return t('Le disque est plein : libère de la place, puis réessaie.');
  if (e.code === 'ENOENT') return t('« {name} » n’existe plus : la liste va se mettre à jour.', { name: name ?? '?' });
  return t('L’opération n’a pas pu se faire : {message}', { message: systemErrorReason(error) });
}

/** Un code d'erreur de Node en tête de message : « ENOSPC: no space left on device, write '…' ». */
const CODE_IN_MESSAGE = /^\s*(E[A-Z0-9]+):\s*([^\n]*)/;

/**
 * La raison d'une erreur de fichier, dite en français : le texte d'une erreur de Node (« ENOSPC: no space left on
 * device, write '…' », en anglais, avec son code brut) ne se montre jamais tel quel. `error` : l'erreur ou son message
 * gardé dans un journal (le journal garde le brut, seul l'affichage traduit). ENOSPC, EACCES, EPERM, EBUSY, ENOENT, EIO
 * et EXDEV ont leur phrase ; un autre code garde son texte d'origine en détail, après « Erreur du système (CODE) ».
 * Le 14/12/2026, « Reprendre l'import » affichait « Raison : ENOSPC: no space left on device, write ».
 */
export function systemErrorReason(error: unknown): string {
  const e = (typeof error === 'string' ? { message: error } : (error ?? {})) as FsError;
  const message = e.message ?? (typeof error === 'string' ? error : String(error));
  const found = CODE_IN_MESSAGE.exec(message);
  const code = e.code ?? found?.[1];
  const detail = (found?.[2] ?? message).trim();
  // Le disque cité dans le chemin (« D:\… »), quand il y en a un.
  const drive = /(?:^|['"\s])([A-Za-z]:)[\\/]/.exec(`${e.path ?? ''} ${e.dest ?? ''} ${message}`)?.[1]?.toUpperCase();
  switch (code) {
    case 'ENOSPC':
      return drive ? t('Le disque {drive} est plein : libère de la place, puis réessaie.', { drive }) : t('Le disque est plein : libère de la place, puis réessaie.');
    case 'EACCES':
    case 'EPERM':
      return t('Windows refuse l’accès à un fichier ou à un dossier : ferme les programmes qui l’utilisent ou vérifie tes droits, puis réessaie.');
    case 'EBUSY':
      return t('Un fichier est utilisé par un autre programme : ferme-le, puis réessaie.');
    case 'ENOENT':
      return t('Un fichier ou un dossier a disparu en cours de route : vérifie que le disque de départ est toujours branché, puis réessaie.');
    case 'EIO':
      return t('Le disque a mal répondu en lisant ou en écrivant : vérifie son câble et son état, puis réessaie.');
    case 'EXDEV':
      return t('Cette opération ne peut pas passer d’un disque à un autre.');
    default:
      return code && found ? t('Erreur du système ({code}) : {detail}', { code, detail }) : message;
  }
}
