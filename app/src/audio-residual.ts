// Son resté coincé dans Windows après la fermeture forcée de VPX (packages/core/src/audio-residual.ts) :
// une fois VPX parti, la photo de Core Audio (win-displays, audioSnapshot) dit si un flux « actif » n'a
// plus de processus, ou si une sortie reste audible sans programme qui y joue. Deux lectures, espacées,
// pour ne signaler qu'un son qui reste. Lecture seule : rien n'est réglé, ni le volume, ni le service.

import {
  hasResidualAudio,
  noResidualAudioLine,
  persistentResidualAudio,
  residualAudio,
  residualAudioLine,
  residualAudioNotice,
  RESIDUAL_RECHECK_MS,
  RESIDUAL_SETTLE_MS,
  type ResidualEndpoint,
} from '@cyberpinball/core';
import { audioSnapshot } from '@cyberpinball/win-displays';

export interface ResidualAudioHost {
  /** Photo de Core Audio ; lève si Windows ne répond pas. */
  snapshot(): ResidualEndpoint[];
  isAlive(pid: number): boolean;
  wait(ms: number): Promise<void>;
}

/** Le processus existe-t-il ? kill(pid, 0) ne tue rien : EPERM dit qu'il existe, ESRCH qu'il a disparu. */
function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

const realHost: ResidualAudioHost = {
  snapshot: () => audioSnapshot(),
  isAlive: processAlive,
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

/**
 * Ce que le journal dit du son après une fermeture forcée de VPX : « rien ne reste » (une ligne), ou le
 * flux resté coincé avec la manière de le couper. Ne lève jamais : une lecture impossible ne dit rien.
 */
export async function checkResidualAudio(host: ResidualAudioHost = realHost): Promise<string[]> {
  try {
    await host.wait(RESIDUAL_SETTLE_MS);
    const first = residualAudio(host.snapshot(), host.isAlive);
    if (!hasResidualAudio(first)) return [noResidualAudioLine()];
    await host.wait(RESIDUAL_RECHECK_MS);
    const stuck = persistentResidualAudio(first, residualAudio(host.snapshot(), host.isAlive));
    if (!hasResidualAudio(stuck)) return [noResidualAudioLine()];
    return [residualAudioLine(stuck), residualAudioNotice()];
  } catch {
    return [];
  }
}
