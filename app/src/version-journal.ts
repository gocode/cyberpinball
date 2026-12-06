// « Mise à jour de Cyber Pinball » > « Journal des versions » : les notes livrées avec l'application
// (CHANGELOG, core/changelog.ts), lisibles sans réseau. Une ligne par version ; ouverte, elle montre
// ses préversions d'essai une par une, la plus récente d'abord, pour suivre l'évolution.

import { changelogCount, formatDate, language, readChangelog, t, tn, type ChangelogVersion } from '@cyberpinball/core';
import type { Action, Built, Row, Section } from './library';

export interface VersionJournalHost {
  /** Version qui tourne (app.getVersion()). */
  version: string;
  /** Dossier de l'application (app.getAppPath()). */
  appDir: string;
  library: { openCustom(build: () => Built, at?: number): void };
  /** Retour à l'écran de mise à jour. */
  back(): void;
}

export function createVersionJournal(host: VersionJournalHost) {
  /** La version installée, sans son numéro d'essai : la section du journal qui la porte. */
  const installedBase = () => host.version.replace(/-.*$/, '');
  const read = () => readChangelog(host.appDir, language());
  const subheading = () => t('Version installée : {version}', { version: host.version });

  const summary = (version: ChangelogVersion): string => {
    const essais = version.essais.filter((e) => e.notes.length).length;
    const count = changelogCount(version);
    const news = tn(count, '{n} changement', '{n} changements');
    const text = essais ? t('{essais} · {news}', { essais: tn(essais, '{n} version d’essai', '{n} versions d’essai'), news }) : news;
    return version.version === installedBase() ? t('Installée · {detail}', { detail: text }) : text;
  };

  /** Les versions, la plus récente d'abord ; `at` : la ligne où revenir, sinon celle de la version installée. */
  function open(at?: number): void {
    const versions = read();
    const build = (): Built => {
      const back = () => host.back();
      const rows: Row[] = versions.map((version, i) => ({
        text: t('Version {version}', { version: version.version }),
        detail: summary(version),
        icon: version.version === installedBase() ? 'check' : 'history',
        action: i,
        pick: true,
      }));
      return {
        icon: 'history',
        heading: t('Journal des versions'),
        subheading: subheading(),
        sections: [{ rows: rows.length ? rows : [{ text: t('Journal des versions introuvable'), tone: 'warning' }] }],
        actions: [
          ...versions.map((version, i): Action => ({ label: t('Version {version}', { version: version.version }), run: () => openVersion(version, i) })),
          { label: t('Retour'), icon: 'back', run: back },
        ],
        back,
      };
    };
    host.library.openCustom(build, at ?? Math.max(0, versions.findIndex((v) => v.version === installedBase())));
  }

  /** Une version : ses points, puis chacun de ses essais sous son numéro. */
  function openVersion(version: ChangelogVersion, from: number): void {
    const rows = (notes: string[]): Row[] => notes.map((text) => ({ text }));
    const build = (): Built => {
      const back = () => open(from);
      const essais = version.essais.filter((e) => e.notes.length);
      const sections: Section[] = essais.map((essai) => {
        const date = essai.date ? formatDate(`${essai.date}T12:00:00`) : undefined;
        const title = date ? t('{version} · {date}', { version: essai.version, date }) : essai.version;
        return { title: essai.version === host.version ? t('{title} · installée', { title }) : title, rows: rows(essai.notes) };
      });
      if (version.notes.length) sections.unshift({ title: essais.length ? t('Version {version}', { version: version.version }) : t('Nouveautés'), rows: rows(version.notes) });
      return {
        icon: 'history',
        heading: t('Cyber Pinball {version}', { version: version.version }),
        subheading: subheading(),
        sections,
        actions: [{ label: t('Retour'), icon: 'back', run: back }],
        back,
      };
    };
    host.library.openCustom(build, 0);
  }

  /** L'entrée de l'écran de mise à jour. */
  const action = (): Action => ({
    label: t('Journal des versions'),
    detail: t('Les nouveautés de chaque version, essai par essai'),
    icon: 'history',
    run: () => open(),
  });

  return { action, open };
}
