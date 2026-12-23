// Branchement du Mixeur des sorties (mixeur-sorties-menu.ts) sur la borne : volumes lus et posés par
// mixeur-volumes.ts, essais envoyés à la page du plateau (renderer/mixer-test.js) dont le compte rendu revient par
// `status`. Le fichier est ici pour que frontend.ts ne reçoive que le branchement.

import { t, type CabinetConfiguration, type NavigationKeys } from '@cyberpinball/core';
import type { Built } from './library';
import { createMixerMenu, type MixerTestCommand } from './mixeur-sorties-menu';
import { createMixerVolumes, type MixerSystem } from './mixeur-volumes';

export interface MixerHostDeps {
  library: { openCustom(build: () => Built, at?: number): void };
  dataDir(): string;
  cabinet(): CabinetConfiguration | undefined;
  keys(): NavigationKeys;
  /** Envoie la commande à la page du plateau (canal « mixer-test »). */
  send(command: MixerTestCommand): void;
  /** Windows imaginaire des tests. */
  system?: MixerSystem;
}

export function createMixerHost(deps: MixerHostDeps) {
  let failure: string | undefined;
  const volumes = createMixerVolumes({ dataDir: deps.dataDir, cabinet: deps.cabinet, ...(deps.system ? { system: deps.system } : {}), log: (line) => console.log(line) });
  const menu = createMixerMenu({
    library: deps.library,
    audio: () => deps.cabinet()?.audio,
    keys: deps.keys,
    bars: volumes.bars,
    percent: volumes.percent,
    levels: volumes.levels,
    set: volumes.set,
    play: (command) => {
      failure = undefined;
      deps.send(command);
    },
    failure: () => failure,
  });
  return {
    menu,
    /** À l'ouverture de Cyber Pinball : note les volumes de Windows, pose ceux du mixeur. */
    applyAtStart: volumes.applyAtStart,
    /** À la fermeture normale : rend les volumes de Windows. */
    restoreAtExit: volumes.restoreAtExit,
    /** Compte rendu de la page : ce qui n'a pas pu jouer, dit en clair à l'écran. */
    status(status: { ok?: boolean; reason?: string }): void {
      failure =
        status.ok === false ? (status.reason === 'not-found' ? t('sortie introuvable dans Windows') : status.reason === 'channels' ? t('la carte n’ouvre pas assez de canaux') : t('lecture impossible')) : undefined;
    },
  };
}
