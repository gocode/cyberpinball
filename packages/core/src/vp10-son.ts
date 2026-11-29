// Sorties du son de VPX 10.7 et 10.6 (copie gérée par Cyber Pinball). Ces versions gardent leurs deux sorties dans
// le registre (HKCU\Software\Visual Pinball\VP10\Player, SoundDeviceBG pour le fronton, SoundDevice pour le plateau)
// par leur NUMÉRO dans la liste DirectSound de Windows (0 : périphérique audio principal, puis chaque sortie).
// Ce numéro change quand Windows réordonne ses sorties (écran branché, débranché ou renommé) : 29/11/2026, PinCab,
// Halloween 1978-1981 : SoundDeviceBG = 1 désignait l'écran du DMD (« TYPEC »), la musique en sortait ; le plateau
// (4) tombait sur la sortie S/PDIF. Avant chaque partie avec la copie, les numéros sont donc recalculés d'après les
// sorties de l'étape « Son », par leur nom. Une sortie de l'étape « Son » absente de la liste ne change rien.
// Ici, seulement la décision ; app/src/vp10-son.ts lit la liste et écrit le registre.

import type { AudioRole, CabinetAudio, ObservedAudioOutput } from './model';
import type { RegistryValues } from './vpx-gere';

const KEYS: Record<AudioRole, 'SoundDeviceBG' | 'SoundDevice'> = { backglass: 'SoundDeviceBG', playfield: 'SoundDevice' };

export interface Vp10SoundChange {
  name: 'SoundDeviceBG' | 'SoundDevice';
  from: number | undefined;
  to: number;
  device: string;
}

const same = (a: string | undefined, b: string | undefined) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Les numéros à écrire : pour chaque rôle de l'étape « Son », la place de sa sortie (nom Windows) dans `devices`
 * (descriptions DirectSound dans l'ordre de l'énumération, le périphérique principal en tête), quand elle diffère.
 */
export function vp10SoundPlan(existing: RegistryValues, audio: CabinetAudio | undefined, outputs: readonly ObservedAudioOutput[], devices: readonly string[]): Vp10SoundChange[] {
  const changes: Vp10SoundChange[] = [];
  const valueOf = (name: string) => existing[Object.keys(existing).find((k) => k.toLowerCase() === name.toLowerCase()) ?? ''];
  for (const role of ['backglass', 'playfield'] as const) {
    const id = audio?.roles[role];
    if (!id) continue;
    const name = outputs.find((o) => same(o.endpointId, id))?.friendlyName ?? audio?.outputs.find((o) => same(o.endpointId, id))?.lastSeen?.friendlyName;
    if (!name) continue;
    // Le numéro 0 est le périphérique principal (la sortie par défaut), jamais une sortie nommée.
    const index = devices.findIndex((d, i) => i > 0 && same(d, name));
    if (index < 1) continue;
    const current = valueOf(KEYS[role]);
    const from = typeof current === 'number' ? current : undefined;
    if (from !== index) changes.push({ name: KEYS[role], from, to: index, device: name });
  }
  return changes;
}
