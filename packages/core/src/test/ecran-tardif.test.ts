// Borne lancée au démarrage de Windows : un écran qui se présente après le processus ne laisse pas
// « Écrans à revoir » à l'écran (rapport keJRylmYA5, 6/12/2026 : 4K retrouvé en partie au démarrage,
// tout allait bien lancé à la main). Invariant : le blocage se lève sans action du joueur.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { ScreensBlockWatch, waitForScreens } from '../screens-arrival';

/** Horloge simulée : sleep avance le temps, l'écran apparaît à `appearsAt` ms (Infinity : jamais). */
function clock(appearsAt: number) {
  let t = 0;
  const lines: string[] = [];
  return {
    lines,
    now: () => t,
    sleep: async (ms: number) => void (t += ms),
    blocked: () => t < appearsAt,
    log: (line: string) => void lines.push(line),
  };
}

test('démarrage sans blocage : aucune attente, rien au journal', async () => {
  const c = clock(0);
  const result = await waitForScreens({ ...c });
  assert.deepEqual(result, { waitedMs: 0, cleared: true });
  assert.deepEqual(c.lines, []);
});

test('un écran qui arrive après le démarrage lève le blocage, journalisé « apparu après N s »', async () => {
  const c = clock(7000);
  const result = await waitForScreens({ ...c, timeoutMs: 30_000, pollMs: 1000 });
  assert.equal(result.cleared, true);
  assert.equal(result.waitedMs, 7000);
  assert.match(c.lines[0]!, /^Écran attendu/);
  assert.match(c.lines.at(-1)!, /Écran apparu après 7\.0 s/);
});

test('un écran vraiment absent : l’attente est bornée, le blocage reste et le journal le dit', async () => {
  const c = clock(Infinity);
  const result = await waitForScreens({ ...c, timeoutMs: 5000, pollMs: 1000 });
  assert.equal(result.cleared, false);
  assert.equal(result.waitedMs, 5000);
  assert.match(c.lines.at(-1)!, /Écran toujours absent après 5\.0 s/);
});

test('blocage à l’écran : relu à chaque changement, il se lève une seule fois quand l’écran est là', () => {
  const lines: string[] = [];
  const watch = new ScreensBlockWatch((l) => lines.push(l));
  assert.equal(watch.update(false, 1000), false, 'rien à lever avant le début du blocage');
  watch.begin(0);
  assert.equal(watch.update(true, 2000), false, 'écran toujours absent');
  assert.equal(watch.update(false, 12_000), true, 'écran apparu : retour au menu');
  assert.match(lines.join('\n'), /Écran apparu après 12\.0 s/);
  assert.equal(watch.active, false);
  assert.equal(watch.update(false, 13_000), false, 'une seule relance');
});

test('le front-end attend les écrans avant le menu et relit pendant le blocage (garde-fou de câblage)', () => {
  const app = path.join(__dirname, '..', '..', '..', '..', 'app', 'src');
  const main = fs.readFileSync(path.join(app, 'main.ts'), 'utf8');
  assert.match(main, /await awaitScreens\(\);\s*startFrontend\(\)/);
  const front = fs.readFileSync(path.join(app, 'frontend.ts'), 'utf8');
  assert.match(front, /function followMenuScreens\(\): void \{\s*recheckBlockedScreens\(\);/);
  assert.match(front, /startBlockedScreensWatch\(Boolean\(choose\)\)/);
});
