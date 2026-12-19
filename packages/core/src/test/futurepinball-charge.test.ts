// Charge pendant une partie de Future Pinball (futurepinball-charge.ts). Le 18/12/2026, la bille bougeait moins
// bien sous Future Pinball que sous VPX sur une borne d'essai (playfield 4K à 119,9 Hz) et rien dans le journal
// ne disait pourquoi : VPX a un plugin qui compte ses images, pas Future Pinball. Le bilan de charge désigne ce
// qui peut être mesuré sans droits d'administrateur : le menu qui travaille, le jeu ou la carte qui limite.

import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { FP_MIN_SAMPLES, fpLoadFindings, fpLoadReport, type FpLoadSample } from '../futurepinball-charge';

const repo = path.join(__dirname, '..', '..', '..', '..');

const sample = (over: Partial<FpLoadSample> & { menu?: number } = {}): FpLoadSample => ({
  ours: { main: over.menu ?? 1, gpu: 0.5, pages: 0.5, other: 0 },
  fp: over.fp ?? 40,
  fpThread: over.fpThread ?? 35,
  gpuFp: over.gpuFp ?? 55,
  gpuOurs: over.gpuOurs ?? 0.5,
  gpuAll: over.gpuAll ?? 56,
});
const run = (n: number, over: Parameters<typeof sample>[0] = {}) => Array.from({ length: n }, () => sample(over));

test('charge FP : une partie saine (menu au repos, jeu et carte loin du plafond) ne désigne rien', () => {
  assert.deepEqual(fpLoadFindings(run(10)), []);
});

test('charge FP : trop peu de relevés, pas de bilan ni de verdict', () => {
  assert.equal(fpLoadReport(run(FP_MIN_SAMPLES - 1), 5000), undefined);
  assert.deepEqual(fpLoadFindings(run(FP_MIN_SAMPLES - 1, { menu: 80 })), []);
});

test('charge FP : le menu qui travaille pendant la partie est désigné (processeur, puis carte)', () => {
  assert.deepEqual(fpLoadFindings(run(10, { menu: 35 })).map((f) => f.kind), ['menu-cpu']);
  assert.deepEqual(fpLoadFindings(run(10, { gpuOurs: 18 })).map((f) => f.kind), ['menu-gpu']);
});

test('charge FP : un cœur plein ou une carte pleine désigne le jeu comme limite', () => {
  assert.deepEqual(fpLoadFindings(run(10, { fpThread: 97 })).map((f) => f.kind), ['fp-cpu-bound']);
  assert.deepEqual(fpLoadFindings(run(10, { gpuAll: 99 })).map((f) => f.kind), ['gpu-bound']);
});

test('charge FP : un total au-dessus d’un cœur, sans fil plein, ne désigne pas le processeur (partie réelle du 19/12/2026)', () => {
  // 125,9 % en tout (jeu, son, scripts, PinUP), carte à 65 % : mesuré en vraie partie ; aucun fil n'était lu alors.
  assert.deepEqual(fpLoadFindings(run(10, { fp: 126, fpThread: 70, gpuFp: 65, gpuAll: 70 })), []);
  // Sans lecture des fils : pas de verdict sur le processeur, quel que soit le total.
  assert.deepEqual(fpLoadFindings(run(10, { fp: 250 }).map((s) => ({ ...s, fpThread: undefined }))), []);
});

test('charge FP : une pointe isolée ne fait pas un verdict (médiane)', () => {
  const samples = run(10);
  samples[4] = sample({ menu: 90, fp: 100, gpuAll: 100, gpuOurs: 60 });
  assert.deepEqual(fpLoadFindings(samples), []);
});

test('charge FP : le bilan dit la fréquence de l’écran et VerticalSync, avec les médianes', () => {
  const line = fpLoadReport(run(12), 5000, { playfieldHz: 119.91, verticalSync: true })!;
  assert.match(line, /^Charge pendant la partie de Future Pinball/);
  assert.match(line, /jeu : processeur 40 % \(pointe 40 %\) d'un cœur en tout ; fil le plus chargé 35 % \(pointe 35 %\)/);
  assert.match(line, /carte 55 % \(pointe 55 %\)/);
  assert.match(line, /écran du playfield 119,91 Hz, VerticalSync actif/);
  assert.match(line, /12 relevés sur 60 s/);
  // Sans lecture du compteur de la carte ni du jeu : le bilan reste lisible.
  const bare = fpLoadReport(run(5).map((s) => ({ ours: s.ours })), 5000)!;
  assert.doesNotMatch(bare, /jeu :|écran du playfield/);
  assert.match(bare, /Cyber Pinball : processeur/);
});

test('charge FP : branché sur la partie de Future Pinball seule, jamais sur une partie simulée', () => {
  const frontend = fs.readFileSync(path.join(repo, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(frontend, /if \(fp && simulated === undefined && !fpLoad\) fpLoad = watchFuturePinballLoad\(/);
  assert.match(frontend, /fpLoad\?\.stop\(\)/);
});
