import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { createLessonCard, finishLesson, LESSON_FILE, LESSON_HOLD_MS, lessonView, readLessons, resetLessons, type LessonKeys, type LessonOutcome } from '../didacticiel';
import { setLanguage } from '../i18n';

// Invariants : « Plus tard » n'agit qu'au relâchement d'un bouton pressé seul, « Ne plus afficher »
// qu'après un maintien complet, et le geste réussit même quand ses boutons portent aussi ces rôles.

const SEPARES: LessonKeys = { pair: [['KeyZ'], ['KeyX']], later: ['Digit2'], never: ['KeyQ'] };
/** Borne dont les MagnaSave sont aussi Retour et Valider. */
const MELES: LessonKeys = { pair: [['KeyZ'], ['KeyX']], later: ['KeyX'], never: ['KeyZ'] };

function banc(keys: LessonKeys) {
  let clock = 0;
  const timers: { run: () => void; at: number; live: boolean }[] = [];
  const outcomes: LessonOutcome[] = [];
  const card = createLessonCard({
    lesson: 'roue',
    changed: () => undefined,
    done: (o) => outcomes.push(o),
    setTimer: (run, ms) => {
      const timer = { run, at: clock + ms, live: true };
      timers.push(timer);
      return timer;
    },
    clearTimer: (timer) => void ((timer as { live: boolean }).live = false),
  });
  card.open(keys, true);
  return {
    card,
    outcomes,
    down: (code: string, isAutoRepeat = false) => card.down({ code, isAutoRepeat }),
    up: (code: string) => card.up({ code }),
    advance(ms: number) {
      clock += ms;
      for (const timer of timers) if (timer.live && timer.at <= clock) { timer.live = false; timer.run(); }
    },
  };
}

test('didacticiel : les deux boutons tenus ensemble réussissent, dans les deux ordres, même s’ils sont Valider et Retour', () => {
  for (const keys of [SEPARES, MELES]) {
    for (const [first, second] of [['KeyZ', 'KeyX'], ['KeyX', 'KeyZ']] as const) {
      const b = banc(keys);
      assert.equal(b.down(first), true);
      b.advance(400);
      b.down(second);
      assert.deepEqual(b.outcomes, ['learned']);
      // Encore tenus, ils n'agissent pas sur le menu qui vient de s'ouvrir.
      assert.equal(b.down(first, true), true);
      assert.equal(b.up(first), true);
      assert.equal(b.up(second), true);
      b.advance(5000);
      assert.deepEqual(b.outcomes, ['learned']);
      assert.equal(b.down(first), false, 'l’appui suivant passe normalement');
    }
  }
});

test('didacticiel : plus tard au relâchement, seulement sans autre bouton', () => {
  const b = banc(SEPARES);
  b.down('Digit2');
  assert.deepEqual(b.outcomes, []);
  b.up('Digit2');
  assert.deepEqual(b.outcomes, ['later']);

  const deux = banc(SEPARES);
  deux.down('Digit2');
  deux.down('KeyA');
  deux.up('Digit2');
  deux.up('KeyA');
  assert.deepEqual(deux.outcomes, []);
  assert.equal(deux.card.isOpen(), true);
});

test('didacticiel : ne plus afficher demande un maintien complet, seul', () => {
  const bref = banc(SEPARES);
  bref.down('KeyQ');
  assert.equal(bref.card.view()!.holding, true);
  bref.advance(LESSON_HOLD_MS - 1);
  bref.up('KeyQ');
  bref.advance(5000);
  assert.deepEqual(bref.outcomes, []);
  assert.equal(bref.card.view()!.holding, false);

  const gene = banc(SEPARES);
  gene.down('KeyQ');
  gene.down('KeyA');
  gene.advance(5000);
  assert.deepEqual(gene.outcomes, []);

  const tenu = banc(SEPARES);
  tenu.down('KeyQ');
  tenu.advance(LESSON_HOLD_MS);
  assert.deepEqual(tenu.outcomes, ['never']);
  assert.equal(tenu.card.busy(), true, 'Retour est encore tenu');
  assert.equal(tenu.up('KeyQ'), true);
  assert.equal(tenu.card.busy(), false);
});

test('didacticiel : un bouton tenu avant la carte ne répond pas pour elle', () => {
  const b = banc(SEPARES);
  assert.equal(b.down('Digit2', true), true);
  assert.equal(b.up('Digit2'), false);
  assert.deepEqual(b.outcomes, []);
});

test('didacticiel : un seul bouton du geste, la carte dit lequel ajouter', () => {
  const b = banc(SEPARES);
  b.down('KeyX');
  const view = b.card.view()!;
  assert.deepEqual(view.pressed, [false, true]);
  assert.match(view.title, /^Presque/);
  assert.match(view.text, /ajoute le gauche/);
  assert.match(lessonView('partie', false, [true, false], false).text, /ajoute Start/);
  assert.match(lessonView('partie', false, [false, false], false).title, /Crédit et Start/);
});

test('didacticiel : ce qui est acquis se garde, l’ancien indice compte, et tout se revoit', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'didacticiel-'));
  try {
    assert.deepEqual(readLessons(dir), {});
    fs.writeFileSync(path.join(dir, 'astuce-reglages-partie.json'), JSON.stringify({ shown: 1, used: true }));
    assert.deepEqual(readLessons(dir), { partie: 'acquise' });
    finishLesson(dir, 'roue', 'retiree');
    assert.deepEqual(readLessons(dir), { partie: 'acquise', roue: 'retiree' });
    finishLesson(dir, 'roue', 'acquise');
    finishLesson(dir, 'roue', 'retiree');
    assert.equal(readLessons(dir).roue, 'acquise');
    assert.equal(resetLessons(dir), true);
    assert.deepEqual(readLessons(dir), {});
    fs.writeFileSync(path.join(dir, LESSON_FILE), 'abîmé');
    assert.deepEqual(readLessons(dir), { partie: 'acquise' });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('leçon de la partie : jamais en VR, entre amis, en mode invité ni pour un joueur sans les réglages en partie', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', '..', '..', 'app', 'src', 'frontend.ts'), 'utf8');
  const at = src.indexOf('gameLesson.start({');
  assert.ok(at > 0);
  const around = src.slice(src.lastIndexOf('if (menuCabinet &&', at), src.indexOf('});', at));
  for (const guard of ['!playedVr', '!hooks.gate', '!hooks.record', "rights.allows('game.settings')", '!guest.active', 'coverActive', '!inGameMenu.isOpen()']) assert.ok(around.includes(guard), guard);
});

test('didacticiel : les noms des MagnaSave tiennent sur deux lignes, dans l’ordre des mots de la langue', () => {
  const labels = () => {
    const { left1, left2, right1, right2 } = lessonView('roue', true, [false, false], false).labels;
    return [left1, left2, right1, right2];
  };
  assert.deepEqual(labels(), ['MagnaSave', 'gauche', 'MagnaSave', 'droit']);
  setLanguage('en');
  try {
    assert.deepEqual(labels(), ['Left', 'MagnaSave', 'Right', 'MagnaSave']);
  } finally {
    setLanguage('fr');
  }
});
