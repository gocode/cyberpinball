// « Mise à jour de Cyber Pinball » > « Journal des versions » : les notes livrées avec l'application
// (CHANGELOG, core/changelog.ts), lisibles sans réseau. Une ligne par version ; ouverte, elle montre
// ses préversions d'essai une par une, la plus récente d'abord, pour suivre l'évolution.

import { changelogCount, formatDate, language, readChangelog, sectionOf, t, tn, installedVersionLabel, type ChangelogVersion } from '@cyberpinball/core';
import type { Action, Built, Row, Section } from './library';
import { opening } from './system-index';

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
  /** La section du journal qui porte la version installée : celle de son titre, ou celle où son essai est rangé (0.2.7-essai.158 sous « ## 0.3.0 »). */
  const installedBase = () => sectionOf(read(), host.version)?.version ?? host.version.replace(/-.*$/, '');
  // Le journal est livré avec l'application : lu une fois par langue, la recherche construit l'écran sans relire le fichier.
  const cache = new Map<string, ChangelogVersion[]>();
  const read = () => {
    const lang = language();
    let versions = cache.get(lang);
    if (!versions) cache.set(lang, (versions = readChangelog(host.appDir, lang)));
    return versions;
  };
  const subheading = () => t('Version installée : {version}', { version: installedVersionLabel(host.version, host.appDir) });

  const summary = (version: ChangelogVersion): string => {
    const essais = version.essais.filter((e) => e.notes.length).length;
    const count = changelogCount(version);
    const news = tn(count, '{n} changement', '{n} changements');
    const text = essais ? t('{essais} · {news}', { essais: tn(essais, '{n} version d’essai', '{n} versions d’essai'), news }) : news;
    return version.version === installedBase() ? t('Installée · {detail}', { detail: text }) : text;
  };

  /** Les versions, la plus récente d'abord ; `at` : la ligne où revenir, sinon celle de la version installée. */
  function buildList(): Built {
    const versions = read();
    {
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
          // Une ligne par version : on indexe les réglages, pas les données.
          ...versions.map((version, i): Action => ({ label: t('Version {version}', { version: version.version }), opens: false, run: () => openVersion(version, i) })),
          { label: t('Retour'), icon: 'back', run: back },
        ],
        back,
      };
    }
  }

  /** La ligne où s'ouvre le journal : celle de la version installée. */
  const installedAt = () => Math.max(0, read().findIndex((v) => v.version === installedBase()));

  function open(at?: number): void {
    host.library.openCustom(buildList, at ?? installedAt());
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
    ...opening((build, at) => host.library.openCustom(build, at), buildList, installedAt),
  });

  return { action, open };
}
