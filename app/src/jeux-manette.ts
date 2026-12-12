// Les manettes dans les jeux d'arcade (12/12/2026), côté application : qui lit la manette (Cyber Pinball,
// ou l'émulateur quand le joueur le demande), ce que le menu des jeux en montre, et ce que la partie en
// envoie au jeu. Les règles sont dans packages/core/src/jeux-manettes.ts.

import {
  assignPadKey,
  padBindings,
  padButtonsDoing,
  padOf,
  type ButtonsSource,
  type GameBindings,
  type GameEntry,
  type GameLayout,
  type GamesStore,
  type PadBindings,
  type PadDevice,
} from '@cyberpinball/core';
import type { GameSystem } from './jeux-lancement';

/** Ce qu'il faut savoir de la borne pour lire ses manettes. */
export interface PadsHost {
  system: Pick<GameSystem, 'pads'>;
  source: ButtonsSource;
  /** Appareils dont un axe est le lanceur ou le capteur de secousses. */
  sensors: readonly string[];
}

/** L'émulateur lit lui-même la manette : le joueur l'a demandé, ou Cyber Pinball ne peut pas la lire (pas de SDL). */
export function padIsNative(entry: GameEntry, system: Pick<GameSystem, 'pads'>): boolean {
  return entry.padNative === true || (system.pads !== undefined && system.pads() === undefined);
}

/** Les manettes que Cyber Pinball traduit dans ce jeu ; vide : aucune, ou ce n'est pas un jeu d'arcade. */
export function padsFor(entry: GameEntry, system: Pick<GameSystem, 'pads'>): readonly PadDevice[] {
  if (entry.kind !== 'emulateur' || entry.padNative) return [];
  return system.pads?.() ?? [];
}

/** Les boutons de manette qui font l'action `key`, sans doublon d'une manette à l'autre. */
export function padLabelsDoing(pads: readonly PadDevice[], store: GamesStore, source: ButtonsSource, key: string): string[] {
  return [...new Set(pads.flatMap((pad) => padButtonsDoing(pad, store.manettes, source, key)))];
}

/** Le bouton de manette `code` fait l'action `key` dans tous les jeux d'arcade ; undefined : ce n'est pas un bouton de manette. */
export function takePadButton(store: GamesStore, pads: readonly PadDevice[], source: ButtonsSource, code: string, key: string): GamesStore | undefined {
  const pad = padOf(pads, source, code);
  return pad && { ...store, manettes: assignPadKey(store.manettes, pad, code, key) };
}

const wired = (wire: Readonly<Record<string, string>>, key: string) => wire[key] ?? key;

/** Les boutons de la borne, chaque action sur la touche que l'émulateur attend vraiment (mameControls). */
export function wireLayout(layout: GameLayout, wire: Readonly<Record<string, string>>): GameLayout {
  return {
    keys: Object.fromEntries(Object.entries(layout.keys).map(([button, key]) => [button, wired(wire, key)])) as GameLayout['keys'],
    others: layout.others.map(([code, key]) => [code, wired(wire, key)]),
  };
}

/** Ce que les manettes envoient à ce jeu, relu pendant la partie : une manette peut s'allumer en cours de route. */
export function padReader(entry: GameEntry, store: () => GamesStore, host: PadsHost, wire: Readonly<Record<string, string>>): (() => PadBindings) | undefined {
  if (entry.kind !== 'emulateur' || entry.padNative || !host.system.pads) return undefined;
  return () => {
    const { joystick, sticks } = padBindings(padsFor(entry, host.system), store().manettes, host.source, host.sensors);
    return { joystick: new Map([...joystick].map(([code, keys]) => [code, keys.map((key) => wired(wire, key))])), sticks };
  };
}

/** Les liaisons d'une partie : celles de la borne, les boutons de manette par-dessus ceux qui ne font que naviguer. */
export function joinBindings(bindings: GameBindings, pads: PadBindings | undefined): Map<string, readonly string[]> {
  return new Map<string, readonly string[]>([...bindings.joystick, ...bindings.keyboard, ...(pads?.joystick ?? [])]);
}
