// Lanceur analogique, étape de l'assistant : la force du tir est le plus grand recul des 100 ms
// avant le retour au repos (comme VPX). Relevée toutes les 30 ms (cadence de l'écran), la jauge
// manquait ce recul quand le joueur lâchait aussitôt tiré (novembre 2026, rapports d'un joueur :
// « tiré à fond, 40 % ») ; elle est relevée à chaque sondage des joysticks (10 ms).
// Étape chargée depuis app/dist (compilé) ; joystick fictif.

import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as path from 'node:path';
import type { CabinetAnalog } from '../model';
import type { AxisReading } from '../plunger';

const APP_DIST = path.resolve(__dirname, '../../../../app/dist');
const DEVICE = 'SDLJoy_030037728a2e00006f10000000000000_4';
const reading = (value: number): AxisReading => ({ device: DEVICE, name: 'DudesCab', values: [0, 0, value] });

interface StepLike {
  mode: 'detect' | 'settings';
  shot: { last?: { strength: number } };
}
interface StepModule {
  startPlungerStep(saved: CabinetAnalog | undefined, ini: string): StepLike;
  plungerSample(step: StepLike, readings: AxisReading[], now: number): boolean;
  plungerTick(step: StepLike, readings: AxisReading[], now: number): boolean;
}
const stepModule = (): StepModule => require(path.join(APP_DIST, 'plunger-step.js')) as StepModule;

const saved: CabinetAnalog = { plunger: { device: DEVICE, name: 'DudesCab', axis: 2, reversed: false, deadZone: 0 } };

/** Tiré à fond, tenu `hold` ms, lâché : 100 % puis retour au repos en 40 ms, rebond à 25 %. */
function release(sample: (value: number, at: number) => void, hold: number): void {
  let at = 0;
  const put = (value: number, ms: number) => {
    for (let i = 0; i < ms / 10; i++) sample(value, (at += 10));
  };
  put(0, 100);
  put(1, hold);
  put(0.5, 20);
  put(0, 20);
  put(0.25, 20);
  put(0, 200);
}

test('lâcher aussitôt tiré : relevé à chaque sondage, le tir garde son plein recul', () => {
  const m = stepModule();
  const step = m.startPlungerStep(saved, '');
  assert.equal(step.mode, 'settings');
  release((value, at) => m.plungerSample(step, [reading(value)], at), 10);
  assert.equal(step.shot.last?.strength, 1);
});

test('lâcher aussitôt tiré, lu seulement toutes les 30 ms : le recul est manqué (ce que corrige le relevé par sondage)', () => {
  const m = stepModule();
  const step = m.startPlungerStep(saved, '');
  release((value, at) => at % 30 === 0 && m.plungerTick(step, [reading(value)], at), 10);
  assert.ok((step.shot.last?.strength ?? 0) < 1);
});

test('l’écran ne recompte pas une lecture que le sondage vient de relever', () => {
  const m = stepModule();
  const step = m.startPlungerStep(saved, '');
  release((value, at) => {
    m.plungerSample(step, [reading(value)], at);
    m.plungerTick(step, [reading(value)], at + 5);
  }, 10);
  assert.equal(step.shot.last?.strength, 1);
});
