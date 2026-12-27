// Menu système > Ma borne > Émulateurs > VPMU (21/12/2026) : la page du second moteur des machines Stern. VPMU est un plugin
// de Visual Pinball 10.9 (VPMUnleashed) : il fait tourner la machine dans le processus de VPX, là où UnSpike la lance à
// côté. Cyber Pinball ne l'installe pas à part ; cette page dit seulement ce qu'il faut et mène au VPX d'essai (10.9),
// qui l'héberge. Une page simple, sans bouton d'installation, tant que le lancement d'une table VPMU n'est pas livré.

import * as path from 'node:path';

import { t, vpmuHostState, vpmuPluginMissingText, vpmuScriptMissingText, type VpmuHostState } from '@cyberpinball/core';

import type { Action, Built, ProvidedSystemItem } from './library-types';

export interface VpmuMenuHost {
  library: {
    openCustom(build: () => Built, at?: number): void;
    openSystem(): void;
  };
  /** Ouvre « VPX d'essai (bêta) » : la préversion 10.9 qui porte le plugin. `back` y ramène. */
  openTrial(back: () => void): void;
  /** Le VPX d'essai installé (dossier et version), lu sur le disque ; undefined : aucun. */
  trial(): { dir: string; version: string } | undefined;
}

/**
 * L'état réel de VPMU sur la borne : lu comme le VPX d'essai installé le lit (son dossier plugins et son dossier
 * utilisateur), jamais supposé. `explain` false : sans chercher les copies égarées (pastille et détail du menu).
 */
export function vpmuState(host: Pick<VpmuMenuHost, 'trial'>, explain = true): VpmuHostState {
  const trial = host.trial();
  return vpmuHostState({ vpxDir: trial?.dir, version: trial?.version }, explain);
}

/** La phrase de la ligne « Sur la borne » : ce qui est présent ou ce qui manque. */
export function vpmuStateText(state: VpmuHostState): string {
  switch (state.kind) {
    case 'no-vpx':
      return t('VPMU n’est pas installé : le VPX d’essai (10.9) n’est pas installé, et aucun VPX ne livre VPMU');
    case 'too-old':
      return t('VPX d’essai {version} : trop ancien pour VPMU (il faut la 10.9)', { version: state.version });
    case 'ready':
      return t('Prêt : le VPX d’essai {version} charge le plugin depuis {dir} et trouve ses scripts (spike2.vbs, cgc.vbs)', { version: state.version, dir: state.pluginDir });
    case 'missing': {
      const { absent, places } = state;
      const parts = [
        ...(absent.plugin.kind === 'missing' ? [vpmuPluginMissingText(absent.plugin)] : []),
        ...(absent.scripts.length ? [vpmuScriptMissingText({ folder: path.join(places.vpxDir, 'scripts'), also: places.userDir && path.join(places.userDir, 'scripts'), files: absent.scripts, seen: absent.seen })] : []),
      ];
      return `${t('VPX d’essai {version} :', { version: state.version })} ${parts.join(' ')} ${t('Cyber Pinball ne les installe pas.')}`;
    }
  }
}

/** Le plugin et sa source : une constante, pour que la page, ses tests et le manuel disent la même chose. */
export const VPMU_INFO = {
  author: 'VPMUnleashed',
  page: 'https://github.com/VPMUnleashed/vpmu',
  /** La première version de VPX qui le charge. */
  minVpx: '10.9.0-7267',
} as const;

export function createVpmuMenu(host: VpmuMenuHost): { item: ProvidedSystemItem; open(): void } {
  const back = () => host.library.openSystem();

  function build(): Built {
    const url = new URL(VPMU_INFO.page);
    const actions: Action[] = [
      { label: t('VPX d’essai (bêta)'), detail: t('La préversion 10.9 de VPX, qui charge le plugin'), icon: 'flask', key: 'vpmu:trial', opens: false as const /* l'écran du VPX d'essai (donnée) */, run: () => host.openTrial(() => open()) },
      { label: t('Retour'), icon: 'back', key: 'back', run: back },
    ];
    return {
      heading: 'VPMU', // i18n-ignore : nom du logiciel
      subheading: t('Émulateur · essai'),
      icon: 'link',
      lead: t('Fait tourner le programme d’une machine Stern SPIKE 2 dans Visual Pinball lui-même, comme un plugin. Il demande VPX {version} ou plus récent : le VPX d’essai le fournit.', { version: VPMU_INFO.minVpx }),
      sections: [
        {
          kind: 'spec',
          rows: [
            { label: t('Auteur'), text: VPMU_INFO.author },
            { label: t('Version'), text: t('Celle du plugin livré avec VPX {version}', { version: VPMU_INFO.minVpx }) },
            { label: t('Source'), text: url.hostname + url.pathname },
            { label: t('Sur la borne'), text: vpmuStateText(vpmuState(host)) },
          ],
        },
      ],
      variant: 'facts',
      actions,
      back,
    };
  }

  function open(): void {
    host.library.openCustom(build);
  }

  return {
    item: {
      screen: build,
      get detail() {
        const state = vpmuState(host, false);
        return state.kind === 'ready' ? t('Essai · prêt · machines Stern SPIKE 2') : state.kind === 'missing' ? t('Essai · à compléter : plugin ou scripts absents du VPX d’essai') : t('Essai · demande le VPX d’essai 10.9 et le plugin VPMU');
      },
      // Un VPX d'essai installé sans le plugin ou ses scripts : quelque chose attend le joueur ici (pastille jusqu'à « Émulateurs »).
      get attention() {
        return vpmuState(host, false).kind === 'missing';
      },
      run: open,
    },
    open,
  };
}
