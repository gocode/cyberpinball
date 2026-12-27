// Didacticiels : les gestes qu'aucun écran ne montre, appris en les faisant (demande du 26/12/2026).
// Une carte montre la borne et les deux boutons à presser ensemble ; le geste réussi ouvre le vrai
// menu et la leçon est acquise. Rien n'est forcé : un bouton la remet à plus tard, un autre,
// maintenu, la retire pour de bon.
//
// Deux leçons, le même geste (inGameMenuChords : les deux MagnaSave, sinon Crédit + Start) :
// - « roue »   : les réglages rapides de la roue (wheel-chord.ts), une fois par démarrage au plus ;
// - « partie » : les réglages en partie (dmdplace.ts), à chaque partie tant qu'elle n'est pas acquise.
//
// Ce module garde ce qui est acquis (un petit fichier de la borne) et suit les boutons pendant la
// carte. Un bouton de la borne peut porter deux rôles (MagnaSave qui servent aussi de Valider et de
// Retour) : « plus tard » n'agit donc qu'au relâchement, sans autre bouton pressé entre-temps, et
// « ne plus afficher » qu'après LESSON_HOLD_MS tenu seul. Les boutons encore tenus quand la carte se
// ferme sont absorbés jusqu'à leur relâchement : ils n'agissent pas sur ce qu'elle découvre.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { inGameMenuButtons } from './buttons';
import { t } from './i18n';
import type { CabinetButtons } from './model';

export const LESSON_FILE = 'didacticiels.json';
/** L'ancien indice des réglages en partie (une ligne de texte) : le joueur qui avait déjà ouvert ce menu connaît le geste. */
const OLD_HINT_FILE = 'astuce-reglages-partie.json';

/** Durée de maintien de « Ne plus afficher » (la jauge de renderer/didacticiel.css dure autant). */
export const LESSON_HOLD_MS = 1000;

export const LESSON_IDS = ['roue', 'partie'] as const;
export type LessonId = (typeof LESSON_IDS)[number];
/** acquise : le geste a été fait ; retiree : « Ne plus afficher ». */
export type LessonDone = 'acquise' | 'retiree';
export type LessonState = Partial<Record<LessonId, LessonDone>>;
export type LessonOutcome = 'learned' | 'later' | 'never';

function readJson(file: string): Record<string, unknown> | undefined {
  try {
    const raw: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

/** Les leçons finies ; un fichier absent ou abîmé vaut « rien d'appris » (la carte reviendra, sans gravité). */
export function readLessons(dataDir: string): LessonState {
  const raw = readJson(path.join(dataDir, LESSON_FILE));
  if (!raw) return readJson(path.join(dataDir, OLD_HINT_FILE))?.used === true ? { partie: 'acquise' } : {};
  const state: LessonState = {};
  for (const id of LESSON_IDS) {
    const done = raw[id];
    if (done === 'acquise' || done === 'retiree') state[id] = done;
  }
  return state;
}

/** Faux si le dossier des données refuse l'écriture. */
function writeLessons(dataDir: string, state: LessonState): boolean {
  try {
    writeFileAtomic(path.join(dataDir, LESSON_FILE), JSON.stringify(state, null, 2) + '\n');
    return true;
  } catch {
    return false;
  }
}

/** La leçon est finie. Une leçon retirée puis faite devient acquise ; l'inverse n'arrive pas. */
export function finishLesson(dataDir: string, id: LessonId, done: LessonDone): void {
  const state = readLessons(dataDir);
  if (state[id] === done || state[id] === 'acquise') return;
  writeLessons(dataDir, { ...state, [id]: done });
}

/** « Revoir les didacticiels » : toutes les leçons sont de nouveau à voir ; faux si rien n'a pu s'écrire. */
export function resetLessons(dataDir: string): boolean {
  return writeLessons(dataDir, {});
}

/** Les touches d'une leçon, telles que la borne les envoie. */
export interface LessonKeys {
  /** Le geste : deux boutons, chacun avec les touches qui le tiennent. */
  pair: readonly [readonly string[], readonly string[]];
  /** « Plus tard », au relâchement. */
  later: readonly string[];
  /** « Ne plus afficher », maintenu. */
  never: readonly string[];
}

/** Ce que la page dessine (renderer/didacticiel.js). */
export interface LessonView {
  lesson: LessonId;
  title: string;
  text: string;
  /** Les boutons du geste sont les MagnaSave ; sinon Crédit et Start. */
  magna: boolean;
  /** Le premier et le second bouton du geste sont tenus. */
  pressed: [boolean, boolean];
  /** « Ne plus afficher » est maintenu : sa jauge se remplit. */
  holding: boolean;
  later: { key: string; text: string };
  never: { key: string; text: string };
  /** Légendes du schéma, et ce qu'il montre (lecteur d'écran). */
  labels: { left1: string; left2: string; right1: string; right2: string; flipper: string; credit: string; start: string; picture: string };
}

/** La carte dit les vrais boutons de la borne : inGameMenuButtons annonce les MagnaSave, ou Crédit et Start. */
export function lessonByMagnas(keys: CabinetButtons): boolean {
  return inGameMenuButtons(keys)[0] === 'leftMagna';
}

export function lessonView(lesson: LessonId, magna: boolean, pressed: [boolean, boolean], holding: boolean): LessonView {
  const almost = pressed[0] !== pressed[1];
  const missing = magna
    ? pressed[0] ? t('Tu tiens le MagnaSave gauche : ajoute le droit.') : t('Tu tiens le MagnaSave droit : ajoute le gauche.')
    : pressed[0] ? t('Tu tiens Crédit : ajoute Start.') : t('Tu tiens Start : ajoute Crédit.');
  // Le nom entier se traduit (« Left MagnaSave » : l'ordre des mots change), puis tient sur deux lignes.
  const [left1 = '', left2 = ''] = t('MagnaSave gauche').split(' ');
  const [right1 = '', right2 = ''] = t('MagnaSave droit').split(' ');
  const what = lesson === 'roue'
    ? t('Tu ouvres les réglages de la roue : présentation, ordre des tables, scores, volumes.')
    : t('Tu ouvres les réglages de la table : position du DMD, volumes, règles du jeu.');
  return {
    lesson,
    title: almost ? t('Presque ! Les deux en même temps') : magna ? t('Appuie sur les deux MagnaSave en même temps') : t('Appuie sur Crédit et Start en même temps'),
    text: almost ? missing : what,
    magna,
    pressed,
    holding,
    later: lesson === 'roue' ? { key: t('Valider'), text: t('Plus tard') } : { key: t('Start'), text: t('Plus tard, reprendre la partie') },
    never: { key: lesson === 'roue' ? t('Maintenir Retour 1 s') : t('Maintenir Exit 1 s'), text: t('Ne plus afficher') },
    labels: {
      left1,
      left2,
      right1,
      right2,
      flipper: t('Flipper'),
      credit: t('Crédit'),
      start: t('Start'),
      picture: magna ? t('Boutons MagnaSave de chaque côté de la borne') : t('Boutons Crédit et Start de la borne'),
    },
  };
}

/** Le bandeau posé au-dessus du menu que le geste vient d'ouvrir. */
export function lessonLearned(): { title: string; text: string } {
  return { title: t('C’est ça !'), text: t('Refais ce geste sur la roue quand tu veux.') };
}

export interface LessonInput {
  code: string;
  isAutoRepeat?: boolean;
}

export interface LessonCardOptions {
  lesson: LessonId;
  /** Un bouton a changé : la carte est à redessiner. */
  changed(): void;
  /** La carte vient de se fermer par un bouton. */
  done(outcome: LessonOutcome): void;
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (timer: unknown) => void;
}

export interface LessonCard {
  open(keys: LessonKeys, magna: boolean): void;
  /** Fermée sans réponse (la partie se finit, un autre écran s'ouvre) : rien n'est noté. */
  close(): void;
  isOpen(): boolean;
  /** Un appui ; vrai si la carte l'a pris (rien d'autre ne doit agir). */
  down(input: LessonInput): boolean;
  /** Un relâchement ; vrai si son appui avait été pris par la carte. */
  up(input: LessonInput): boolean;
  /** Une réponse venue d'ailleurs que des boutons de la borne (téléphone, clic). */
  answer(outcome: Exclude<LessonOutcome, 'learned'>): void;
  /** Vrai si la carte ouverte se sert de cette touche. */
  keysOf(code: string): boolean;
  /** Un bouton pris par la carte est encore tenu (elle peut être déjà fermée). */
  busy(): boolean;
  view(): LessonView | undefined;
}

export function createLessonCard(options: LessonCardOptions): LessonCard {
  const setTimer = options.setTimer ?? ((run, ms) => setTimeout(run, ms));
  const clearTimer = options.clearTimer ?? ((timer) => clearTimeout(timer as NodeJS.Timeout));
  let current: { keys: LessonKeys; magna: boolean } | undefined;
  /** Boutons pris par la carte et encore tenus ; `alone` : aucun autre n'a été pressé depuis leur appui. */
  const held = new Map<string, { alone: boolean }>();
  let holdTimer: unknown;

  const stopHold = () => {
    if (holdTimer !== undefined) clearTimer(holdTimer);
    holdTimer = undefined;
  };
  const pressed = (): [boolean, boolean] => {
    const side = (codes: readonly string[]) => codes.some((c) => held.has(c));
    return current ? [side(current.keys.pair[0]), side(current.keys.pair[1])] : [false, false];
  };
  const close = () => {
    stopHold();
    current = undefined;
  };
  const finish = (outcome: LessonOutcome) => {
    if (!current) return;
    close();
    options.done(outcome);
  };

  return {
    open(keys, magna) {
      stopHold();
      held.clear();
      current = { keys, magna };
    },
    close,
    isOpen: () => current !== undefined,
    down(input) {
      if (input.isAutoRepeat) return current !== undefined || held.has(input.code);
      if (!current) {
        // Appui neuf d'un bouton noté : son relâchement s'est perdu, il agit normalement.
        held.delete(input.code);
        return false;
      }
      held.delete(input.code);
      const alone = held.size === 0;
      for (const h of held.values()) h.alone = false;
      held.set(input.code, { alone });
      stopHold();
      const [a, b] = pressed();
      if (a && b) {
        finish('learned');
        return true;
      }
      if (alone && current.keys.never.includes(input.code)) {
        holdTimer = setTimer(() => {
          holdTimer = undefined;
          finish('never');
        }, LESSON_HOLD_MS);
      }
      options.changed();
      return true;
    },
    up(input) {
      const h = held.get(input.code);
      if (!h) return false;
      held.delete(input.code);
      stopHold();
      if (!current) return true;
      if (h.alone && current.keys.later.includes(input.code)) finish('later');
      else options.changed();
      return true;
    },
    answer: (outcome) => finish(outcome),
    keysOf: (code) => current !== undefined && [...current.keys.pair[0], ...current.keys.pair[1], ...current.keys.later, ...current.keys.never].includes(code),
    busy: () => held.size > 0,
    view: () => current && lessonView(options.lesson, current.magna, pressed(), holdTimer !== undefined),
  };
}
