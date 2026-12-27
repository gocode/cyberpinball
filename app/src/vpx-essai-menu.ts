// Menu système > Ma borne > Émulateurs > VPX > « VPX d’essai (bêta) » (vpx-essai.ts) : basculer entre le VPX de Cyber Pinball et une préversion de
// VPX décrite dans le manifeste, sur la même installation. Ouvert à tout joueur, en bêta, avec son avertissement.
//
// La préversion est une release publique de VPX : téléchargée dans downloads\ (suivie dans les téléchargements,
// empreinte du manifeste vérifiée), installée à côté sans toucher à « current ». Changer de mode redémarre Cyber Pinball.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { componentPaths, layoutOf, t, tLater, type DownloadManager } from '@cyberpinball/core';
import { archiveName, componentBuildDiffers, findComponent, installComponent, type Component } from '@cyberpinball/installer';
import { checkVpxRuntimeNeeds } from './install-vpx';
import type { Action, Built, ProvidedSystemItem } from './library';
import { importOwnSettings, readTrialChoice, trialIniDir, trialVpxChoices, writeTrialChoice } from './vpx-essai';

export interface VpxTrialMenuHost {
  library: {
    openCustom(build: () => Built, at?: number): void;
    openSystem(): void;
    openNotice(heading: string, lines: string[], then?: () => void): void;
    task(message: string, work: () => Promise<void> | void): Promise<void>;
  };
  root(): string | undefined;
  dataDir(): string;
  /** Version du VPX de Cyber Pinball (« 10.8.1-5436 ») ; par défaut, celle du manifeste. */
  ownVersion?(): string | undefined;
  /** Redémarre Cyber Pinball : la version de VPX est relue au démarrage. */
  relaunch(): void;
  /** Le gestionnaire de téléchargements, où l'archive de la préversion apparaît. */
  downloads?(): DownloadManager | undefined;
  /** Le VPinballX.ini du VPX de Cyber Pinball, dont la préversion peut reprendre les réglages. */
  baseIni?(): string;
  /** Rend la main quand le remplacement automatique d'une construction d'essai périmée a fini (vpx-essai-migration.ts). */
  migrationSettled?(): Promise<unknown>;
}

/** « VPX 10.9.0 (bêta 7267) » */
export function trialVpxLabel(version: string): string {
  const [number = version, build] = version.split('-');
  return build ? t('VPX {number} (bêta {build})', { number, build }) : t('VPX {number} (bêta)', { number });
}

/** « VPX 10.8.1 de Cyber Pinball » */
function ownLabel(version: string | undefined): string {
  return version ? t('VPX {number} de Cyber Pinball', { number: version.split('-')[0] ?? version }) : t('VPX de Cyber Pinball');
}

/**
 * Télécharge (suivi dans les téléchargements, empreinte du manifeste vérifiée) et installe une préversion à côté, sans toucher à
 * « current ». Une autre construction du même numéro est remplacée ; en cas d'échec, l'ancienne reste en place (installComponent).
 * Rend ce qui est installé : l'entrée elle-même, ou la version voisine de sa série quand la sienne n'est plus en ligne.
 */
export async function installTrialVpx(root: string, entry: Component, downloads?: DownloadManager): Promise<Component> {
  // Essai sans opérateur : jamais de vrai téléchargement (même règle que installVpx).
  if (process.env.CYBERPINBALL_AUTOPILOT && process.env.CYBERPINBALL_TELECHARGER_VPX !== '1') throw new Error(t('Essai sans opérateur : pas de téléchargement de VPX'));
  let archive = path.join(layoutOf(root).downloads, archiveName(entry));
  const job = downloads?.track({
    id: `vpx-${entry.version}`,
    kind: 'component',
    title: tLater('Visual Pinball X {version}', { version: entry.version }),
    source: { kind: 'http', label: 'github.com' },
    files: [{ ref: entry.url, name: path.basename(archive), bytes: entry.size, dest: archive, part: `${archive}.part` }],
    back: { screen: 'downloads' },
    resumable: true,
  });
  let installed;
  try {
    installed = await installComponent(root, entry, (received, total) => job?.progress(received, total), { activate: false });
  } catch (error) {
    job?.fail(fs.existsSync(`${archive}.part`) ? 'network' : 'http', (error as Error).message);
    throw error;
  }
  archive = path.join(layoutOf(root).downloads, archiveName(installed.component));
  job?.done([{ index: 0, file: archive }]);
  if (!installed.alreadyInstalled) checkVpxRuntimeNeeds(installed.dir, installed.component.vcRuntime);
  console.log(`VPX d'essai : VPX ${installed.component.version} installé${installed.component.version === entry.version ? '' : ` (à la place de ${entry.version}, plus en ligne)`}.`); // i18n-ignore : journal
  return installed.component;
}

export function createVpxTrialMenu(host: VpxTrialMenuHost): { item: ProvidedSystemItem; open(at?: number): void } {
  const ownVersion = () => (host.ownVersion ? host.ownVersion() : findComponent('vpx').version);
  const installed = (entry: Component) => {
    const root = host.root();
    if (!root) return false;
    const dir = componentPaths(root, entry.installDir, entry.version).version;
    // Une autre construction du même numéro (la 10.9.0-7328 « standalone » puis la « Legacy_BGFX ») n'est pas « installée » : elle se remplace.
    return fs.existsSync(dir) && !componentBuildDiffers(dir, entry);
  };

  function switchTo(version: string | undefined, note?: string): void {
    if (readTrialChoice(host.dataDir()) === version) return host.library.openSystem();
    writeTrialChoice(host.dataDir(), version);
    console.log(`VPX d'essai : ${version ? `parties lancées avec VPX ${version}` : 'retour au VPX de Cyber Pinball'}, redémarrage.`); // i18n-ignore : journal
    host.library.openNotice(
      version ? t('Mode d’essai : {vpx}', { vpx: trialVpxLabel(version) }) : t('Retour à {vpx}', { vpx: ownLabel(ownVersion()) }),
      [...(note ? [note] : []), t('Cyber Pinball redémarre pour lancer les parties avec cette version.')],
      () => host.relaunch(),
    );
  }

  /**
   * Télécharge et installe la préversion. Rend ce qui est installé : l'entrée elle-même, ou la version voisine de sa série
   * que la porte de téléchargement a prise quand la sienne n'est plus en ligne (installer/src/series.ts).
   */
  async function install(entry: Component): Promise<Component | undefined> {
    const root = host.root();
    if (!root) {
      host.library.openNotice(t('VPX d’essai (bêta)'), [t('Pas de racine Cyber Pinball : rien à installer.')], () => open());
      return undefined;
    }
    await host.migrationSettled?.(); // jamais deux remplacements du même dossier à la fois (vpx-essai-migration.ts)
    return installTrialVpx(root, entry, host.downloads?.());
  }

  /**
   * Choix de la préversion. La première fois, elle part d'une copie des réglages du VPX de Cyber Pinball ;
   * ensuite elle a les siens, et la question de les reprendre se pose ici, et seulement ici.
   */
  function choose(entry: Component): void {
    const base = host.baseIni?.();
    if (!base || readTrialChoice(host.dataDir()) === entry.version) return switchTo(entry.version);
    const number = ownVersion()?.split('-')[0] ?? '';
    if (!fs.existsSync(trialIniDir(base, entry.version))) return switchTo(entry.version, t('Elle part d’une copie de tes réglages de la {number}. Ce que tu régleras avec elle ne changera rien à la {number}.', { number }));
    const root = host.root();
    host.library.openCustom((): Built => ({
      heading: t('Quels réglages pour la bêta ?'),
      icon: 'flask',
      lead: t('La bêta a ses réglages de VPX et de table, séparés de ceux de la {number}. Quel que soit ton choix, la {number} n’est pas touchée et aucun score ne change.', { number }),
      sections: [],
      actions: [
        { label: t('Garder ceux de la bêta'), detail: t('Rien ne change. Ce que tu as réglé depuis avec la {number} ne sera pas dans la bêta.', { number }), icon: 'check', run: () => switchTo(entry.version) },
        {
          label: t('Reprendre ceux de la {number}', { number }),
          detail: t('Recopie tes réglages actuels de VPX et de table. Ceux que tu as faits avec la bêta sont remplacés, sans retour possible ici.'),
          icon: 'import',
          run: () =>
            void host.library.task(t('Reprise des réglages…'), () => {
              try {
                const tables = importOwnSettings(base, entry.version, root ? layoutOf(root).tables : undefined, host.dataDir());
                console.log(`VPX d'essai : réglages repris du VPX de Cyber Pinball (${tables} table(s) avaient les leurs).`); // i18n-ignore : journal
              } catch (error) {
                return host.library.openNotice(t('Réglages non repris'), [(error as Error).message], () => open());
              }
              switchTo(entry.version);
            }),
        },
        { label: t('Retour'), icon: 'back', run: () => open() },
      ],
      back: () => open(),
    }));
  }

  function build(): Built {
    const chosen = readTrialChoice(host.dataDir());
    const entries = trialVpxChoices(host.root());
    const actions: Action[] = [
      {
        label: ownLabel(ownVersion()),
        detail: chosen ? t('Toutes les fonctions de Cyber Pinball, réglages habituels') : t('Toutes les fonctions de Cyber Pinball · choix actuel'),
        icon: 'layers',
        tone: chosen ? undefined : 'ok',
        run: () => switchTo(undefined),
      },
      ...entries.map((entry): Action => {
        const ready = installed(entry);
        const current = chosen === entry.version;
        return {
          label: trialVpxLabel(entry.version),
          detail: current ? t('Réglages de VPX à part · choix actuel') : ready ? t('Installé à côté · réglages de VPX à part') : t('À télécharger ({size} Mo)', { size: Math.round(entry.size / 1e6) }),
          icon: ready ? 'flask' : 'download',
          tone: current ? 'ok' : undefined,
          opens: false, // une ligne par préversion, et un choix qui ouvre une question ou un redémarrage : on indexe les réglages, pas les données
          run: () =>
            ready
              ? choose(entry)
              : void host.library.task(t('Installation de {vpx}…', { vpx: trialVpxLabel(entry.version) }), async () => {
                  let got: Component | undefined;
                  try {
                    got = await install(entry);
                  } catch (error) {
                    return host.library.openNotice(t('{vpx} non installé', { vpx: trialVpxLabel(entry.version) }), [(error as Error).message], () => open());
                  }
                  if (!got || !installed(got)) return;
                  const done = got;
                  // Sa version n'est plus en ligne : la voisine de la même série est installée, et le joueur le sait avant de l'essayer.
                  if (got.version !== entry.version)
                    return host.library.openNotice(
                      t('{vpx} installé à la place', { vpx: trialVpxLabel(got.version) }),
                      [t('{old} n’est plus en ligne chez les auteurs de VPX : c’est la {new}, de la même série, qui est installée.', { old: trialVpxLabel(entry.version), new: trialVpxLabel(got.version) })],
                      () => choose(done),
                    );
                  choose(done);
                }),
        };
      }),
      { label: t('Retour'), icon: 'back', run: () => host.library.openSystem() },
    ];
    return {
      heading: t('VPX d’essai (bêta)'),
      icon: 'flask',
      lead: [
        t('Attention, préversion de VPX : certaines tables ou fonctions de Cyber Pinball peuvent mal marcher avec elle.'),
        t('Les scores faits avec elle comptent comme les autres : classements, ligue et défis. Tu reviens quand tu veux au VPX de Cyber Pinball, ici même.'),
        t('Elle a ses propres réglages et scores locaux ; tables, médias et ROM restent partagés. Dis-nous ce que tu constates.'),
      ].join(' '),
      sections: [],
      actions,
      back: () => host.library.openSystem(),
    };
  }

  function open(at = 0): void {
    host.library.openCustom(build, at);
  }

  return {
    item: {
      get detail() {
        const chosen = readTrialChoice(host.dataDir());
        return chosen ? t('Parties lancées avec {vpx}', { vpx: trialVpxLabel(chosen) }) : t('Parties lancées avec {vpx}', { vpx: ownLabel(ownVersion()) });
      },
      screen: build,
      run: () => open(),
    },
    open,
  };
}
