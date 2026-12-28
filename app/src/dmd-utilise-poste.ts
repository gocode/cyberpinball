// Branche la fiche « quel DMD utilise cette table » (core : dmd-utilise.ts) et ses réparations (core : dmd-reparation.ts)
// sur le poste réel : fichiers, registre de PinMAME (HKCU, jamais HKLM) et écrans observés. Le cœur ne touche à rien
// de tout cela lui-même : il reçoit ces fonctions, ce qui lui permet de se tester sans fichier ni registre.

import * as fs from 'node:fs';
import { PINMAME_REGISTRY, validRomName, writeFileAtomic, type DmdRepairHost, type DmdUsedReads, type ObservedDisplay, type PinmameDmdWindow } from '@cyberpinball/core';
import { hkcuSetValue, hkcuValue } from '@cyberpinball/win-displays';

const PINMAME_WINDOW_VALUES = ['showwindmd', 'dmd_pos_x', 'dmd_pos_y', 'dmd_width', 'dmd_height', 'dmd_doublesize'] as const;

const pinmameKey = (rom: string): string => `${PINMAME_REGISTRY}\\${rom}`;
const dword = (value: unknown): number | undefined => (typeof value === 'number' ? value : undefined);

function readUtf8(file: string): string | undefined {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return undefined;
  }
}

/** Ce que la fiche lit du poste : les fichiers de la table, la fenêtre DMD de la ROM dans le registre, les écrans. */
export function systemDmdReads(displays: readonly ObservedDisplay[]): DmdUsedReads {
  return {
    readText: readUtf8,
    listFiles: (dir) => {
      try {
        return fs.readdirSync(dir);
      } catch {
        return [];
      }
    },
    pinmameWindow: (rom) => {
      if (!validRomName(rom)) return undefined;
      const window: PinmameDmdWindow = {};
      let any = false;
      for (const name of PINMAME_WINDOW_VALUES) {
        const value = dword(hkcuValue(pinmameKey(rom), name));
        if (value === undefined) continue;
        window[name] = value;
        any = true;
      }
      return any ? window : undefined;
    },
    displays: () => displays.map((d) => d.bounds),
  };
}

/**
 * Ce que les réparations écrivent sur le poste. Un fichier qui n'est pas de l'UTF-8 valide (un .ini enregistré en ANSI
 * avec des accents) ne se relit pas à l'identique : il est traité comme illisible, donc laissé tel quel plutôt qu'abîmé.
 */
export function systemDmdRepairHost(): DmdRepairHost {
  return {
    readText: (file) => {
      const text = readUtf8(file);
      return text !== undefined && !text.includes('\uFFFD') ? text : undefined;
    },
    writeText: (file, text) => writeFileAtomic(file, text),
    removeFile: (file) => fs.rmSync(file, { force: true }),
    registryGet: (rom, name) => (validRomName(rom) ? dword(hkcuValue(pinmameKey(rom), name)) : undefined),
    // La clé de la ROM existe déjà (la fiche ne propose une réparation que sur ce qu'elle y a lu) : elle n'est pas créée.
    registrySet: (rom, name, value) => {
      if (!validRomName(rom)) throw new Error(`nom de ROM refusé : ${rom}`); // i18n-ignore : erreur technique
      hkcuSetValue(pinmameKey(rom), name, value >>> 0, false);
    },
  };
}
