// Import reprenable, côté écran (importjournal.ts) : la progression de la copie (table N sur M, taille
// traitée) et ce que le lancement suivant propose quand un import est resté inachevé (disque plein,
// fermeture, veille, plantage) : « Reprendre » là où il s'est arrêté, ou l'abandonner (ce qui est
// installé reste). Aucun import d'electron ni de library.ts : la copie se fait dans le fil (install-apply.ts).

import * as path from 'node:path';
import { formatSize, systemErrorReason, t, tn, type InstallProgress, type PendingInstall } from '@cyberpinball/core';
import type { Action, Built, Row, Section } from './library-types';

/** Le journal d'un import inachevé, dans le dossier de données de Cyber Pinball (pas dans la bibliothèque). */
export function importJournalDir(dataDir: string): string {
  return path.join(dataDir, 'import-journal');
}

/** Ce que l'écran « Installation… » dit pendant la copie : où l'on en est, et de quelle table il s'agit. */
export function importProgressText(p: InstallProgress): string {
  const where =
    p.kind === 'table'
      ? t('table {n} sur {total}', { n: p.index, total: p.tables })
      : t('ROM et fichiers : élément {n} sur {total}', { n: p.index, total: p.total });
  const done = p.bytes > 0 ? t(' · {size} traités', { size: formatSize(p.bytes) }) : '';
  return `${p.resumed ? t('Reprise de l’import…') : t('Installation…')} ${where}${done} · ${p.label}`;
}

/** Lignes qui disent l'état d'un import inachevé. */
export function pendingImportRows(pending: PendingInstall): Row[] {
  // La copie est finie : restent le cadrage d'origine, les médias et les collections.
  if (pending.finishing) {
    return [{ text: tn(pending.tables, 'Copie finie pour {n} table', 'Copie finie pour {n} tables'), detail: t('Restent à faire : cadrage d’origine, réparations des PuP-Packs, médias et collections'), tone: 'warning' }];
  }
  const rows: Row[] = [
    {
      text: tn(pending.tables, '{done} table installée sur {n}', '{done} tables installées sur {n}', { done: pending.tablesDone }),
      detail: pending.bytes > 0 ? t('{size} traités avant l’interruption', { size: formatSize(pending.bytes) }) : t('Rien n’a encore été copié'),
      tone: 'warning',
    },
  ];
  if (pending.interrupted) rows.push({ text: t('Interrompue en cours de route : {table}', { table: pending.interrupted }), detail: t('Elle sera refaite sans doublon, ses fichiers à moitié copiés sont écartés'), tone: 'quiet' });
  if (pending.error) rows.push({ text: t('Raison : {error}', { error: systemErrorReason(pending.error) }), tone: 'quiet' });
  return rows;
}

export interface ImportResumeDeps {
  pending(): PendingInstall | undefined;
  resume(): void;
  abandon(): void;
  back(): void;
}

/** Les actions « Reprendre » et « Abandonner » ; rendues à la place de leur ligne dans l'entonnoir et dans l'écran dédié. */
export function importResumeActions(deps: ImportResumeDeps): Action[] {
  return [
    { label: t('Reprendre l’import'), detail: t('Là où il s’est arrêté : ce qui est fini n’est pas refait'), tone: 'ok', icon: 'check', attention: true, run: () => deps.resume() },
    { label: t('Abandonner l’import'), detail: t('Garde ce qui est installé, efface la trace de la reprise'), tone: 'warning', icon: 'trash', run: () => deps.abandon() },
  ];
}

/** Écran proposé au lancement suivant quand un import est resté inachevé. */
export function importResumeScreen(deps: ImportResumeDeps): Built {
  const pending = deps.pending();
  const sections: Section[] = pending ? [{ title: t('Import interrompu'), rows: pendingImportRows(pending) }] : [];
  return {
    heading: t('Reprendre l’import'),
    lead: pending ? t('Un import de tables a été coupé avant la fin. Reprends-le : il repart de la dernière table finie.') : t('Aucun import inachevé.'),
    sections,
    actions: pending ? importResumeActions(deps) : [],
    back: deps.back,
  };
}
