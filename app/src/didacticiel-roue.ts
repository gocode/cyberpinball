// La leçon de la roue (packages/core/src/didacticiel.ts) : à l'arrivée sur l'écran des tables, une
// carte apprend le geste des réglages rapides (wheel-chord.ts, wheel-quick.ts). Une fois par
// démarrage au plus ; jamais redonnée une fois le geste fait ou la leçon retirée. La carte n'est
// posée que sur la roue seule et tranquille : un autre écran la ferme, elle revient avec la roue.
// Dessin : app/renderer/didacticiel.js.

import { createLessonCard, finishLesson, lessonByMagnas, lessonLearned, readLessons, type LessonInput, type LessonKeys, type LessonOutcome, type LessonView, type CabinetButtons } from '@cyberpinball/core';

/** La roue est restée seule à l'écran aussi longtemps avant que la carte s'y pose. */
export const WHEEL_LESSON_DELAY_MS = 1400;
/** Durée du bandeau « C'est ça ! » au-dessus du panneau ouvert. */
export const WHEEL_LESSON_LEARNED_MS = 4500;

export interface WheelLessonHost {
  dataDir: string;
  /** Faux pendant un essai automatique : la carte prendrait les boutons rejoués. */
  enabled: boolean;
  /** Durée du bandeau, plus longue quand un essai le capture. */
  learnedMs: number;
  /** La roue est seule à l'écran, une table installée, les réglages de la roue permis à ce joueur. */
  ready(): boolean;
  /** Le panneau des réglages rapides est ouvert. */
  panelOpen(): boolean;
  /** Ouvre le panneau : le geste vient d'être fait. */
  openPanel(): void;
  /** Les touches de la carte ; undefined si la borne n'a pas les deux boutons du geste. */
  keys(): LessonKeys | undefined;
  buttons(): CabinetButtons;
  /** Vrai si cette touche garde son effet carte ouverte (raccourci du clavier, bouton « Bureau Windows ») ; un bouton de la carte est toujours à elle. */
  passes(input: LessonInput): boolean;
  changed(): void;
  log(line: string): void;
}

export interface WheelLesson {
  /** Ce que la roue dessine : la carte, le bandeau, ou rien. Appelé à chaque état : c'est là que la carte se décide. */
  view(): { card: LessonView } | { learned: { title: string; text: string } } | undefined;
  isOpen(): boolean;
  down(input: LessonInput): boolean;
  up(input: LessonInput): boolean;
  /** Une réponse au clic ou au téléphone. */
  answer(outcome: Exclude<LessonOutcome, 'learned'>): void;
  /** Le joueur a fait le geste de lui-même : rien à lui apprendre. */
  known(): void;
  /** « Revoir les didacticiels » : la carte peut revenir dès maintenant. */
  again(): void;
}

export function createWheelLesson(host: WheelLessonHost): WheelLesson {
  /** Répondue depuis ce démarrage : elle attend le prochain. */
  let answered = false;
  let waiting: NodeJS.Timeout | undefined;
  let learnedUntil = 0;
  // Lu une fois : la vue est demandée à chaque état de la roue.
  let due = host.enabled && !readLessons(host.dataDir).roue;

  const stopWaiting = () => {
    if (waiting) clearTimeout(waiting);
    waiting = undefined;
  };

  const card = createLessonCard({
    lesson: 'roue',
    changed: () => host.changed(),
    done: (outcome) => {
      answered = true;
      host.log(`Didacticiel de la roue : ${outcome === 'learned' ? 'geste fait' : outcome === 'never' ? 'retiré' : 'remis à plus tard'}.`); // i18n-ignore : journal
      if (outcome !== 'later') {
        due = false;
        finishLesson(host.dataDir, 'roue', outcome === 'learned' ? 'acquise' : 'retiree');
      }
      if (outcome === 'learned') {
        learnedUntil = Date.now() + host.learnedMs;
        setTimeout(() => host.changed(), host.learnedMs + 20).unref();
        host.openPanel();
      }
      host.changed();
    },
  });

  const wanted = () => due && !answered && !host.panelOpen() && host.ready();

  function open(): void {
    waiting = undefined;
    const keys = wanted() ? host.keys() : undefined;
    if (!keys) return;
    card.open(keys, lessonByMagnas(host.buttons()));
    host.changed();
  }

  return {
    view() {
      if (card.isOpen()) {
        if (wanted()) return { card: card.view()! };
        card.close();
      }
      if (!wanted()) stopWaiting();
      else waiting ??= setTimeout(open, WHEEL_LESSON_DELAY_MS);
      if (!host.panelOpen()) learnedUntil = 0;
      return Date.now() < learnedUntil ? { learned: lessonLearned() } : undefined;
    },
    isOpen: () => card.isOpen(),
    down: (input) => (card.keysOf(input.code) || !host.passes(input)) && card.down(input),
    up: (input) => card.up(input),
    answer: (outcome) => card.answer(outcome),
    known() {
      if (!due) return;
      due = false;
      finishLesson(host.dataDir, 'roue', 'acquise');
    },
    again() {
      due = host.enabled;
      answered = false;
    },
  };
}
