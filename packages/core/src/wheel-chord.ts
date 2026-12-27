// Le geste des réglages rapides de la roue (demande du 19/12/2026) : les deux MagnaSave appuyés
// ensemble, brièvement, ouvrent sur l'écran des tables un panneau qui règle l'affichage de la roue
// sans passer par le Menu système (app/src/wheel-quick.ts). C'est la combinaison des réglages en
// partie (inGameMenuChords) : sans MagnaSave, ou quand elles sont douteuses, Crédit + Start.
//
// Les deux flippers n'ont pas été retenus : chacun fait tourner la roue dès son appui (l'attente
// la rendrait molle), les deux tenus lancent la table surprise, et la combinaison de Root Access
// est une suite de flips qui se chevauchent quand on la fait vite.
//
// Un bouton de la combinaison agit aussi seul (collection voisine, ou Valider et Retour sur une
// borne dont les MagnaSave sont les boutons de l'interface). Son appui attend donc un court
// instant, comme Ctrl et Maj d'un clavier (modifier-chords.ts) :
// - relâché avant WHEEL_CHORD_WAIT_MS (un appui normal), il agit tout de suite, à son relâchement ;
// - tenu au-delà, il agit à WHEEL_CHORD_WAIT_MS, comme avant (ses répétitions suivent) ;
// - l'autre bouton de la paire appuyé pendant cette attente : aucun des deux n'agit seul ; relâchés
//   tous deux en moins de WHEEL_CHORD_MAX_MS depuis le premier appui, ils ouvrent ou ferment le
//   panneau ; tenus plus longtemps, rien ;
// - une autre touche pendant l'attente : le bouton en attente agit d'abord, puis elle ; pendant la
//   combinaison, elle l'annule (rien ne s'ouvre, les deux boutons n'agissent pas).

import { buttonKeys, inGameMenuChords } from './buttons';
import { guestUnlockSlots } from './guestmode';
import type { ButtonId, CabinetButtons } from './model';
import { CHORD_HOLD_MS } from './modifier-chords';

/** Attente d'un bouton de la combinaison avant d'agir seul s'il reste tenu. */
export const WHEEL_CHORD_WAIT_MS = CHORD_HOLD_MS;
/** Durée au-delà de laquelle les deux boutons tenus ensemble n'ouvrent plus rien. */
export const WHEEL_CHORD_MAX_MS = 1000;

/** Une combinaison : deux boutons, chacun avec les touches qui le tiennent. */
export type WheelChordPair = readonly [readonly string[], readonly string[]];

/**
 * Les combinaisons de cette borne, dans les touches qu'elle envoie : celles des réglages en partie
 * (inGameMenuChords). Une MagnaSave sans touche relevée est tenue par celle d'un clavier (Ctrl
 * gauche, Ctrl droit) tant qu'aucun autre bouton ne l'a prise, comme pour le mode invité.
 */
export function wheelChordPairs(buttons: CabinetButtons | undefined): WheelChordPair[] {
  const keys = buttonKeys(buttons);
  const slots = guestUnlockSlots(buttons);
  const codes = (id: ButtonId): string[] => {
    const own = keys[id];
    return slots.find((s) => s.button === id)?.codes ?? (own ? [own] : []);
  };
  return inGameMenuChords(keys)
    .map(([a, b]) => [codes(a!), codes(b!)] as const)
    .filter(([a, b]) => a.length > 0 && b.length > 0);
}

/** Ce que le filtre lit d'un appui. */
export interface WheelChordKey {
  code: string;
  isAutoRepeat?: boolean;
}

export interface WheelChordOptions<E extends WheelChordKey> {
  /** Les combinaisons de la borne (wheelChordPairs), relues à chaque appui. */
  pairs(): readonly WheelChordPair[];
  /** Vrai quand le geste est écouté (roue affichée, panneau ouvert ou non) ; sinon tout passe tel quel. */
  listening(): boolean;
  /** L'appui, remis à la roue ; vrai s'il a été traité. */
  down(input: E): boolean;
  /** Le relâchement, remis à la roue. */
  up(input: E): void;
  /** Les deux boutons, appuyés ensemble et relâchés à temps. */
  chord(): void;
  /**
   * La leçon de ce geste, à l'écran (didacticiel.ts) : elle lit les boutons la première, sans attente ; vrai si elle a pris
   * l'appui ou le relâchement.
   */
  lesson?: { down(input: E): boolean; up(input: E): boolean };
  now?: () => number;
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (timer: unknown) => void;
}

export interface WheelChord<E extends WheelChordKey> {
  down(input: E): boolean;
  up(input: E): void;
  /** Oublie les boutons tenus (fenêtre quittée, partie lancée) : rien de retenu n'agira plus. */
  reset(): void;
}

interface Held<E> {
  input: E;
  /** waiting : pas encore remis ; passed : remis, la suite aussi ; chord : dans la combinaison ; dropped : rien ne suit. */
  state: 'waiting' | 'passed' | 'chord' | 'dropped';
  since: number;
}

export function createWheelChord<E extends WheelChordKey>(options: WheelChordOptions<E>): WheelChord<E> {
  const now = options.now ?? (() => Date.now());
  const setTimer = options.setTimer ?? ((run, ms) => setTimeout(run, ms));
  const clearTimer = options.clearTimer ?? ((timer) => clearTimeout(timer as NodeJS.Timeout));
  const held = new Map<string, Held<E>>();
  const timers = new Map<string, unknown>();
  /** Début de la combinaison en cours (premier appui), undefined sans combinaison. */
  let chordSince: number | undefined;

  const member = (code: string) => options.pairs().some(([a, b]) => a.includes(code) || b.includes(code));
  const partner = (code: string, other: string) =>
    code !== other && options.pairs().some(([a, b]) => (a.includes(code) && b.includes(other)) || (b.includes(code) && a.includes(other)));

  const stop = (code: string) => {
    const timer = timers.get(code);
    if (timer !== undefined) clearTimer(timer);
    timers.delete(code);
  };

  /** Le bouton en attente agit seul, maintenant. */
  const pass = (code: string) => {
    const h = held.get(code);
    if (!h || h.state !== 'waiting') return;
    stop(code);
    h.state = 'passed';
    options.down(h.input);
  };

  const flush = () => {
    for (const [code, h] of [...held].sort((x, y) => x[1].since - y[1].since)) if (h.state === 'waiting') pass(code);
  };

  /** Une autre touche pendant la combinaison : elle est annulée, ses boutons n'agissent pas. */
  const dropChord = () => {
    for (const h of held.values()) if (h.state === 'chord') h.state = 'dropped';
    chordSince = undefined;
  };

  return {
    down(input) {
      if (options.lesson?.down(input)) return true;
      const h = held.get(input.code);
      if (input.isAutoRepeat && h) return h.state === 'passed' ? options.down(input) : true;
      if (!member(input.code) || (!options.listening() && !h)) {
        if (chordSince !== undefined) dropChord();
        flush();
        return options.down(input);
      }
      // Appui neuf d'un bouton déjà noté : son relâchement s'est perdu, l'ancien appui est oublié.
      if (h) {
        stop(input.code);
        held.delete(input.code);
      }
      // L'autre bouton de la paire attend encore : c'est la combinaison.
      const other = [...held].find(([code, o]) => o.state === 'waiting' && partner(input.code, code));
      if (other && options.listening()) {
        stop(other[0]);
        other[1].state = 'chord';
        chordSince = other[1].since;
        held.set(input.code, { input, state: 'chord', since: now() });
        return true;
      }
      // Pendant une combinaison, un troisième bouton l'annule.
      if (chordSince !== undefined) {
        dropChord();
        held.set(input.code, { input, state: 'dropped', since: now() });
        return true;
      }
      // Un autre bouton en attente agit d'abord (dans l'ordre des appuis), puis celui-ci attend.
      flush();
      held.set(input.code, { input, state: 'waiting', since: now() });
      timers.set(input.code, setTimer(() => {
        timers.delete(input.code);
        pass(input.code);
      }, WHEEL_CHORD_WAIT_MS));
      return true;
    },
    up(input) {
      if (options.lesson?.up(input)) return;
      const h = held.get(input.code);
      if (!h) {
        if (chordSince !== undefined) dropChord();
        return options.up(input);
      }
      if (h.state === 'waiting') pass(input.code);
      held.delete(input.code);
      if (h.state === 'passed') return options.up(input);
      if (h.state === 'chord') {
        h.state = 'dropped';
        const still = [...held.values()].some((o) => o.state === 'chord');
        if (!still && chordSince !== undefined) {
          const quick = now() - chordSince < WHEEL_CHORD_MAX_MS;
          chordSince = undefined;
          if (quick) options.chord();
        }
      }
    },
    reset() {
      for (const code of [...timers.keys()]) stop(code);
      held.clear();
      chordSince = undefined;
    },
  };
}
