// Sortie de Cyber Pinball : jamais d'attente sans fin (« Application Hang » du 28/11/2026 sur le PinCab,
// après Ghostbusters LE : processus principal figé dans un appel synchrone, borne redémarrée à la main).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { mayReviveWindow, QUIT_HARD_KILL_MS, QUIT_WATCHDOG_MS, quitStepLine } from '../lifetime';
import { REPO_ROOT } from './i18n-scan';

const read = (file: string) => fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', file), 'utf8');

test('le garde-fou dur vient après la minuterie douce', () => {
  assert.ok(QUIT_HARD_KILL_MS > QUIT_WATCHDOG_MS);
});

test('chaque étape de la sortie a un début et une fin au journal, un début sans fin désigne le blocage', () => {
  assert.match(quitStepLine('barres des tâches rendues', 'begin', 1200), /début, \+1\.2 s/);
  assert.match(quitStepLine('barres des tâches rendues', 'end', 3400, 2200), /terminé en 2200 ms/);
  assert.match(quitStepLine('orientation', 'failed', 100, 50, 'boum'), /a échoué après 50 ms.*boum/);
});

test('les rendus arrêtés ne sont pas rechargés pendant la sortie', () => {
  assert.equal(mayReviveWindow(true), false);
  assert.equal(mayReviveWindow(false), true);
  const src = read('uncaught.ts');
  assert.match(src, /if \(!mayReviveWindow\(isQuitting\(\)\)\) return;/);
  assert.match(src, /contents\.isDestroyed\(\) \|\| isQuitting\(\)/);
});

test('la sortie arme un garde-fou hors de la boucle d’événements et note ses étapes lourdes', () => {
  const life = read('app-lifetime.ts');
  assert.match(life, /new Worker\(code, \{ eval: true \}\)\.unref\(\)/);
  assert.match(life, /armHardKill\(\);/);
  assert.match(read('display-orientation.ts'), /timedQuitStep\(/);
  assert.match(read('screen-guard.ts'), /timedQuitStep\('barres des tâches rendues'/);
  assert.match(read('frontend.ts'), /timedQuitStep\('arrêt des services du menu'/);
  assert.match(read('main.ts'), /journalFile: path\.join\(loc\.dataDir, 'logs', 'journal\.txt'\)/);
});
