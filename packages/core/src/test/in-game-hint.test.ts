import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  createInGameHint,
  IN_GAME_HINT_DELAY_MS,
  IN_GAME_HINT_FILE,
  IN_GAME_HINT_MAX_GAMES,
  IN_GAME_HINT_SHOW_MS,
  inGameHintText,
  readInGameHint,
} from '../in-game-hint';
import type { CabinetButtons } from '../model';

// Invariant : l'indice des réglages en partie se montre dans une fenêtre de temps de chaque partie,
// sur les premières parties seulement, et plus jamais une fois le menu ouvert.

const AVEC_MAGNA: CabinetButtons = { leftFlipper: 'KeyA', rightFlipper: 'KeyS', start: 'Digit2', exit: 'KeyQ', plunger: 'KeyW', credit: 'Digit5', leftMagna: 'KeyZ', rightMagna: 'KeyX' };
const SANS_MAGNA: CabinetButtons = { leftFlipper: 'KeyA', rightFlipper: 'KeyS', start: 'Digit2', exit: 'KeyQ', plunger: 'KeyW', credit: 'Digit5' };

function banc() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'indice-partie-'));
  let clock = 0;
  const timers: { fn: () => void; at: number; live: boolean }[] = [];
  let refreshes = 0;
  const hint = createInGameHint({
    dataDir: dir,
    refresh: () => void refreshes++,
    now: () => clock,
    setTimer: (fn, ms) => {
      const timer = { fn, at: clock + ms, live: true };
      timers.push(timer);
      return timer;
    },
    clearTimer: (timer) => void ((timer as { live: boolean }).live = false),
  });
  return {
    dir,
    hint,
    refreshes: () => refreshes,
    /** Avance l'horloge et déclenche les minuteries échues. */
    advance(ms: number) {
      clock += ms;
      for (const timer of timers) if (timer.live && timer.at <= clock) { timer.live = false; timer.fn(); }
    },
  };
}

test('indice : texte avec les deux MagnaSave, ou Crédit et Start sans eux', () => {
  assert.match(inGameHintText(AVEC_MAGNA), /deux MagnaSave/);
  const sans = inGameHintText(SANS_MAGNA);
  assert.doesNotMatch(sans, /MagnaSave/);
  assert.match(sans, /Crédit/);
  assert.match(sans, /Start/);
});

test('indice : rien avant le délai ni après la durée, la ligne se montre entre les deux et la page se rediffuse aux deux bords', () => {
  const b = banc();
  b.hint.start(AVEC_MAGNA);
  assert.equal(b.hint.view(), undefined, 'trop tôt');
  b.advance(IN_GAME_HINT_DELAY_MS);
  assert.equal(b.refreshes(), 1, 'la ligne doit apparaître');
  assert.equal(b.hint.view()?.id, 'in-game-hint');
  b.advance(IN_GAME_HINT_SHOW_MS);
  assert.equal(b.refreshes(), 2, 'la ligne doit partir');
  assert.equal(b.hint.view(), undefined, 'trop tard');
});

test('indice : une partie compte une fois, seulement quand la ligne a été demandée', () => {
  const b = banc();
  b.hint.start(AVEC_MAGNA);
  b.advance(IN_GAME_HINT_DELAY_MS + IN_GAME_HINT_SHOW_MS + 1);
  assert.equal(readInGameHint(b.dir).shown, 0, 'jamais posée (une autre notification, ou une zone fermée) : pas comptée');
  b.hint.stop();
  b.hint.start(AVEC_MAGNA);
  b.advance(IN_GAME_HINT_DELAY_MS);
  b.hint.view();
  b.hint.view();
  assert.equal(readInGameHint(b.dir).shown, 1);
});

test('indice : trois parties au plus, puis plus rien', () => {
  const b = banc();
  for (let i = 0; i < IN_GAME_HINT_MAX_GAMES; i++) {
    b.hint.start(AVEC_MAGNA);
    b.advance(IN_GAME_HINT_DELAY_MS);
    assert.ok(b.hint.view(), `partie ${i + 1}`);
    b.hint.stop();
  }
  b.hint.start(AVEC_MAGNA);
  b.advance(IN_GAME_HINT_DELAY_MS);
  assert.equal(b.hint.view(), undefined);
});

test('indice : le menu ouvert une fois, la ligne part et ne revient plus', () => {
  const b = banc();
  b.hint.start(AVEC_MAGNA);
  b.advance(IN_GAME_HINT_DELAY_MS);
  assert.ok(b.hint.view());
  const before = b.refreshes();
  b.hint.used();
  assert.equal(b.hint.view(), undefined, 'partie en cours : la ligne part');
  assert.ok(b.refreshes() > before, 'et l’écran est rediffusé');
  assert.equal(readInGameHint(b.dir).used, true);
  b.hint.start(AVEC_MAGNA);
  b.advance(IN_GAME_HINT_DELAY_MS);
  assert.equal(b.hint.view(), undefined, 'partie suivante : rien');
});

test('indice : un fichier abîmé ou illisible vaut « rien montré », sans plantage', () => {
  const b = banc();
  fs.writeFileSync(path.join(b.dir, IN_GAME_HINT_FILE), '{ pas du json');
  assert.deepEqual(readInGameHint(b.dir), { shown: 0, used: false });
  fs.writeFileSync(path.join(b.dir, IN_GAME_HINT_FILE), JSON.stringify({ shown: 'beaucoup', used: 'oui' }));
  assert.deepEqual(readInGameHint(b.dir), { shown: 0, used: false });
});

test('indice : stop() annule les minuteries de la partie', () => {
  const b = banc();
  b.hint.start(AVEC_MAGNA);
  b.hint.stop();
  b.advance(IN_GAME_HINT_DELAY_MS + IN_GAME_HINT_SHOW_MS);
  assert.equal(b.refreshes(), 0);
  assert.equal(b.hint.view(), undefined);
});
