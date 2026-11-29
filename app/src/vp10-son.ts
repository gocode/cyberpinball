// Avant une partie avec la copie de VPX 10.7 ou 10.6 gérée par Cyber Pinball : les numéros SoundDeviceBG (fronton) et
// SoundDevice (plateau) du registre VP10 sont recalés sur les sorties de l'étape « Son » (vp10-son.ts du cœur). Jamais
// pour un VPX que le joueur a installé lui-même : ses réglages restent les siens.

import { vp10SoundPlan, type CabinetAudio, type ObservedAudioOutput } from '@cyberpinball/core';
import { VP10_PLAYER_KEY, windowsRegistry, type RegistryPort } from './vpx-gere';

export interface Vp10SoundFacts {
  label: string;
  audio: CabinetAudio | undefined;
  outputs: readonly ObservedAudioOutput[];
  /** Liste DirectSound (directSoundDevices) ; undefined : rien n'est touché. */
  devices: readonly string[] | undefined;
  log: (line: string) => void;
  registry?: RegistryPort;
}

/** Recale les deux numéros quand ils ne désignent plus les sorties de l'étape « Son ». Ne lève jamais. */
export function alignVp10Sound(facts: Vp10SoundFacts): void {
  if (!facts.devices?.length || !facts.audio) return;
  const registry = facts.registry ?? windowsRegistry;
  try {
    const changes = vp10SoundPlan(registry.read(VP10_PLAYER_KEY), facts.audio, facts.outputs, facts.devices);
    for (const c of changes) {
      registry.write(VP10_PLAYER_KEY, c.name, c.to);
      const was = c.from === undefined ? 'absent' : `${c.from} (« ${facts.devices[c.from] ?? '?'} »)`;
      facts.log(`Son de ${facts.label} : ${c.name} ${was} → ${c.to} (« ${c.device} », étape « Son »).`); // i18n-ignore : journal
    }
  } catch (e) {
    facts.log(`Son de ${facts.label} : sorties du registre VP10 non recalées (${(e as Error).message}).`); // i18n-ignore : journal
  }
}
