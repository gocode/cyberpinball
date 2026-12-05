// Another .vpx of a game already installed: the player says whether it replaces one of its .vpx or
// stays beside them. Left unanswered, both are kept, each version in its own folder.
import path from 'node:path';
import { t, type TablePlan, type VersionChoice } from '@cyberpinball/core';
import type { Action, Built, Row } from './library-types';

const name = (file: string) => path.basename(file);

/** The plan's row on this choice, with « Changer » when an action index is given. */
export function versionPlanRow(table: TablePlan): Row {
  const v = table.version!;
  const choice = v.choice;
  if (choice?.mode === 'update') {
    return {
      text: t('Mise à jour de « {file} »', { file: name(choice.file) }),
      detail: t('Il va à la corbeille ; la table garde son dossier, ses médias, son favori et ses statistiques.'),
      badges: [t('Mettre à jour')],
      tone: 'warning',
    };
  }
  return {
    text: t('Autre version d’un jeu installé : elle a son propre dossier'),
    detail: t('« {folder} » reste tel quel. La nouvelle table prend une copie de ce que son script demande et que tu n’apportes pas.', { folder: name(v.installedFolder) }),
    badges: [t('Garder les deux')],
    tone: 'info',
  };
}

export function versionChoiceScreen(table: TablePlan, decide: (choice: VersionChoice) => void, back: () => void): Built {
  const v = table.version!;
  const incoming = table.steps.filter((s) => s.kind === 'table').map((s) => ({ text: s.source }));
  const chosen = (c: VersionChoice) => v.choice?.mode === c.mode && (c.mode === 'separate' || (v.choice.mode === 'update' && v.choice.file === c.file));
  const action = (label: string, detail: string, c: VersionChoice): Action => ({
    label,
    detail: chosen(c) ? `${detail} · ${t('choix actuel')}` : detail,
    tone: chosen(c) ? 'ok' : undefined,
    run: () => decide(c),
  });
  return {
    heading: t('Ce jeu est déjà installé'),
    subheading: name(v.installedFolder),
    lead: t('« Garder les deux » : la nouvelle version devient une table à part sur la roue, avec ses médias, son fronton et ses réglages. « Mettre à jour » : elle prend la place d’une version installée. Rien n’est installé avant « Installer ».'),
    sections: [
      { title: t('Nouveau fichier'), rows: incoming },
      { title: t('Déjà installé'), rows: v.installed.map((f) => ({ text: name(f) })) },
    ],
    actions: [
      action(t('Garder les deux'), t('Nouvelle table, rien n’est remplacé'), { mode: 'separate' }),
      ...v.installed.map((file) => action(t('Mettre à jour « {file} »', { file: name(file) }), t('L’ancien .vpx va à la corbeille'), { mode: 'update', file })),
    ],
    back,
  };
}
