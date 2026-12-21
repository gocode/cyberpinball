// Menu système > Ma borne > Émulateurs > VPMU (21/12/2026) : la page du second moteur des machines Stern. VPMU est un plugin
// de Visual Pinball 10.9 (VPMUnleashed) : il fait tourner la machine dans le processus de VPX, là où UnSpike la lance à
// côté. Cyber Pinball ne l'installe pas à part ; cette page dit seulement ce qu'il faut et mène au VPX d'essai (10.9),
// qui l'héberge. Une page simple, sans bouton d'installation, tant que le lancement d'une table VPMU n'est pas livré.

import { t } from '@cyberpinball/core';

import type { Action, Built, ProvidedSystemItem } from './library-types';

export interface VpmuMenuHost {
  library: {
    openCustom(build: () => Built, at?: number): void;
    openSystem(): void;
  };
  /** Ouvre « VPX d'essai (bêta) » : la préversion 10.9 qui porte le plugin. `back` y ramène. */
  openTrial(back: () => void): void;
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
            { label: t('Sur la borne'), text: t('Rien à installer ici : le plugin est celui du VPX d’essai') },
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
        return t('Essai · plugin du VPX d’essai {version} · machines Stern SPIKE 2', { version: '10.9' });
      },
      run: open,
    },
    open,
  };
}
