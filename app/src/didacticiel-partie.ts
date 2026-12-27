// La leçon de la partie (packages/core/src/didacticiel.ts) : la table à l'écran, une carte apprend le
// geste qui ouvre les réglages en partie (in-game-menu.ts). Elle revient à chaque partie tant que le
// geste n'a pas été fait ni la leçon retirée ; au plus une fois par partie.
//
// Comme les réglages en partie, sa fenêtre prend le premier plan : VPX le perd, se met en pause, et ne
// reçoit aucun bouton (Start ne lance rien, Exit ne quitte pas). Le premier plan ne lui revient qu'une
// fois les boutons relâchés : Exit, tenu une seconde pour retirer la leçon, fermerait la table.
// Dessin : app/renderer/didacticiel-partie.html, avec la carte de la roue (didacticiel.js).

import * as path from 'node:path';
import { createLessonCard, finishLesson, isVpxPlayerWindow, readLessons, type LessonInput, type LessonKeys, type LessonOutcome, type Rect, type Rotation } from '@cyberpinball/core';
import { bringToFront, listWindows } from '@cyberpinball/win-displays';
import { app, BrowserWindow } from 'electron';
import { keepOverlayOnScreen } from './cover-display';
import { keepDrawnUnder } from './draw-under';
import { keyboardFollows } from './foreground';
import { onJoystickInput } from './joystick-input';
import { onKeyInput } from './key-input';
import { createWindow, OFFSCREEN, windowRect } from './offscreen';

/** La table est montrée depuis ce temps quand la carte arrive. */
export const GAME_LESSON_DELAY_MS = 2000;
/** L'écran n'est pas libre (couverture, message, autre fenêtre) : nouvel essai, puis abandon pour cette partie. */
const RETRY_MS = 500;
const GIVE_UP_MS = 60_000;
/** Un bouton dont le relâchement s'est perdu ne retient pas la partie plus longtemps. */
const RELEASE_MAX_MS = 3000;
/** Les réglages en partie s'ouvrent : cette fenêtre garde le premier plan jusqu'à ce que la leur le prenne. */
const HAND_OVER_MS = 900;

export interface GameLessonPlace {
  /** Zone du plateau, en pixels du bureau, et la rotation qui la tourne vers le joueur. */
  zone: Rect;
  rotation: Rotation;
}

export interface GameLessonStart {
  /** Processus de VPX ; undefined : partie simulée. */
  pid: number | undefined;
  tableId: string;
  place: GameLessonPlace;
  keys: LessonKeys;
  magna: boolean;
  /** La table est seule à l'écran, rien d'autre n'y est posé. */
  ready(): boolean;
}

export interface GameLesson {
  start(game: GameLessonStart): void;
  /** La partie est finie. */
  stop(): void;
  isOpen(): boolean;
  /** Une réponse au clic ou au téléphone. */
  answer(outcome: Exclude<LessonOutcome, 'learned'>): void;
  /** La fenêtre ouverte et ses boutons, rejoués et capturés par un essai automatique. */
  window(): BrowserWindow | undefined;
  press(input: LessonInput & { type: string }): boolean;
  /** Les réglages en partie s'ouvrent, par le geste ou par le téléphone : le joueur les connaît. */
  known(): void;
}

export function createGameLesson(host: {
  dataDir: string;
  /** Faux pendant un essai automatique. */
  enabled: boolean;
  /** Ouvre les réglages en partie : le geste vient d'être fait. */
  openMenu(): void;
  log(line: string): void;
}): GameLesson {
  let game: GameLessonStart | undefined;
  let timer: NodeJS.Timeout | undefined;
  let win: BrowserWindow | undefined;

  const later = (run: () => void, ms: number) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      run();
    }, ms);
  };

  const card = createLessonCard({ lesson: 'partie', changed: render, done });

  const press = (input: LessonInput & { type: string }) => (input.type === 'keyUp' ? card.up(input) : card.down(input));

  function render(): void {
    if (win && !win.isDestroyed()) win.webContents.send('state', { rotation: game?.place.rotation ?? 0, view: card.isOpen() ? { card: card.view() } : undefined });
  }

  function done(outcome: LessonOutcome): void {
    host.log(`Didacticiel en partie (${game?.tableId}) : ${outcome === 'learned' ? 'geste fait' : outcome === 'never' ? 'retiré' : 'remis à plus tard'}.`); // i18n-ignore : journal
    if (outcome === 'never') finishLesson(host.dataDir, 'partie', 'retiree');
    render();
    // Le menu prend le relais, VPX toujours en pause ; il dit lui-même qu'il s'ouvre (known).
    if (outcome === 'learned') {
      host.openMenu();
      later(closeWindow, HAND_OVER_MS);
    } else giveBack(Date.now());
  }

  /** Les boutons relâchés, la partie reprend. */
  function giveBack(since: number): void {
    if (card.busy() && Date.now() - since < RELEASE_MAX_MS) return later(() => giveBack(since), 30);
    closeWindow();
    if (game?.pid === undefined || OFFSCREEN) return;
    try {
      const player = listWindows((w) => w.pid === game!.pid && isVpxPlayerWindow(w))[0];
      if (player) bringToFront(player);
    } catch {
      // VPX quitte peut-être déjà.
    }
  }

  function closeWindow(): void {
    const closing = win;
    win = undefined;
    if (closing && !closing.isDestroyed()) closing.close();
  }

  function tryOpen(since: number): void {
    if (!game) return;
    if (game.ready()) return open(game);
    if (Date.now() - since < GIVE_UP_MS) later(() => tryOpen(since), RETRY_MS);
  }

  /**
   * Une autre fenêtre de l'application prend le focus (le fond de partie cliqué) : la carte le reprend et
   * repasse devant, sinon ses boutons iraient ailleurs, VPX toujours en pause. Plus rien une fois la carte
   * refermée : les réglages en partie prennent la suite.
   */
  function keepInFront(w: BrowserWindow): void {
    const otherFocused = (_e: Electron.Event, other: BrowserWindow) => {
      if (other === w) return;
      setImmediate(() => {
        if (OFFSCREEN || w.isDestroyed() || !card.isOpen()) return;
        w.moveTop();
        if (!w.isFocused()) w.focus();
      });
    };
    app.on('browser-window-focus', otherFocused);
    w.once('closed', () => app.off('browser-window-focus', otherFocused));
  }

  function open(g: GameLessonStart): void {
    const rect = windowRect(g.place.zone);
    const w = createWindow({
      show: false,
      frame: false,
      transparent: true,
      resizable: false,
      movable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      hasShadow: false,
      ...rect,
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false },
    });
    win = w;
    w.setAlwaysOnTop(true, 'screen-saver');
    // Absente des captures, comme les réglages en partie (elle ne naît pas pendant un enregistrement).
    w.setContentProtection(true);
    keepInFront(w);
    keepDrawnUnder(w, rect, BrowserWindow.getAllWindows());
    onKeyInput(w, (input) => (card.down(input), true), (input) => void card.up(input));
    onJoystickInput(w, (input) => void press(input));
    w.webContents.once('did-finish-load', () => {
      if (win !== w || !card.isOpen()) return;
      if (OFFSCREEN) w.showInactive();
      else {
        w.show();
        w.focus();
        // VPX perd le premier plan et se met en pause ; le clavier de la borne vient ici.
        keyboardFollows(w, 'le didacticiel de la partie s’ouvrait'); // i18n-ignore : console
      }
      const gap = keepOverlayOnScreen(w, rect);
      if (gap) host.log(`Didacticiel en partie : fenêtre ${gap}.`); // i18n-ignore : journal
      render();
    });
    // Fermée autrement que par la carte (Alt+F4, page perdue) : la partie reprend.
    w.once('closed', () => {
      if (win !== w) return;
      win = undefined;
      card.close();
      giveBack(0);
    });
    card.open(g.keys, g.magna);
    host.log(`Didacticiel en partie (${g.tableId}) : carte montrée.`); // i18n-ignore : journal
    void w.loadFile(path.join(__dirname, '..', 'renderer', 'didacticiel-partie.html'));
  }

  return {
    start(next) {
      if (!host.enabled || readLessons(host.dataDir).partie) return;
      game = next;
      const since = Date.now();
      later(() => tryOpen(since), GAME_LESSON_DELAY_MS);
    },
    stop() {
      if (timer) clearTimeout(timer);
      timer = undefined;
      game = undefined;
      card.close();
      closeWindow();
    },
    isOpen: () => card.isOpen(),
    answer: (outcome) => card.answer(outcome),
    window: () => win,
    press,
    known() {
      if (host.enabled) finishLesson(host.dataDir, 'partie', 'acquise');
      if (win) {
        // Le guet de la combinaison (in-game-menu.ts) a vu le geste avant cette fenêtre.
        card.close();
        render();
        later(closeWindow, HAND_OVER_MS);
      } else if (timer) {
        clearTimeout(timer);
        timer = undefined;
      }
    },
  };
}
