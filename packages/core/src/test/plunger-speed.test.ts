import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analogFromIni, vpxAnalogSettings } from '../plunger';
import { currentSpeedShot, FULL_SHOT_SPEED, judgeSpeed, speedCandidateAxis, speedForce, startSpeedWatch, watchSpeed } from '../plunger-speed';

const PINSCAPE = 'SDLJoy_03000000fa190000ed00000000000000_1';

test('vitesse du lanceur : la force que VPX en tire, négative vers l’avant, à l’échelle 12,5', () => {
  // Un tir à fond vaut 100/13 dans VPX ; la carte l’envoie en -0,615 (×12,5 = 100/13 en valeur absolue).
  assert.ok(Math.abs(speedForce(-FULL_SHOT_SPEED / 12.5, false) - 1) < 1e-9);
  assert.ok(Math.abs(speedForce(-0.3, false) - (0.3 * 12.5) / FULL_SHOT_SPEED) < 1e-9);
  // Un axe dans le mauvais sens : VPX y lirait un tir vers l’arrière, donc aucune force ; inversé, la même valeur tire.
  assert.equal(speedForce(0.3, false), 0);
  assert.ok(speedForce(0.3, true) > 0.4);
  assert.equal(speedForce(-5, false), 1, 'bornée à 1');
});

test('vitesse du lanceur : jugée sur un tir, jamais proposée si la carte ne la mesure pas', () => {
  // Vitesse proche de celle que VPX calculerait depuis la position : cohérente, avec son sens.
  const good = judgeSpeed(-0.5, 0.9);
  assert.equal(good.verdict, 'coherent');
  assert.equal(good.reversed, false);
  assert.equal(judgeSpeed(0.5, 0.9).reversed, true, 'axe positif : échelle négative à écrire');
  assert.equal(judgeSpeed(0.5, 0.9).verdict, 'coherent');
  // Tir mou (firmware ancien : valeur trop faible) ou trop fort : à ne pas utiliser.
  assert.equal(judgeSpeed(-0.12, 0.9).verdict, 'off');
  assert.equal(judgeSpeed(-1, 0.4).verdict, 'off');
  // Rien mesuré : l’axe ne bouge pas.
  assert.equal(judgeSpeed(0.01, 0.9).verdict, 'flat');
  // Petit tir : on ne juge pas.
  assert.equal(judgeSpeed(-0.2, 0.2).verdict, 'short');
});

test('vitesse du lanceur : candidat RZ seulement sur une carte à six axes dont le lanceur n’est pas là', () => {
  assert.equal(speedCandidateAxis(6, 2), 5);
  assert.equal(speedCandidateAxis(3, 2), undefined);
  assert.equal(speedCandidateAxis(6, 5), undefined);
});

test('vitesse du lanceur : relevé autour du lâcher, la valeur de la carte garde son plus grand pic', () => {
  let w = startSpeedWatch();
  // La carte garde la vitesse quelques dizaines de ms avant que la position ne soit vue au repos.
  w = watchSpeed(w, 0, 1000);
  w = watchSpeed(w, -0.6, 1010);
  w = watchSpeed(w, -0.2, 1020);
  assert.equal(currentSpeedShot(w), undefined, 'pas de tir sans lâcher détecté');
  w = watchSpeed(w, 0, 1030, { apex: 0.95 });
  assert.equal(currentSpeedShot(w)?.verdict, 'coherent', 'le pic vu avant le lâcher compte');
  w = watchSpeed(w, -0.7, 1100);
  assert.equal(currentSpeedShot(w)?.raw, -0.7, 'la fenêtre suit le pic');
  // La fenêtre se ferme : le tir devient « dernier tir ».
  w = watchSpeed(w, 0, 1400);
  assert.equal(w.window, undefined);
  assert.equal(w.last?.raw, -0.7);
  // Une carte sans vitesse : un tir, rien mesuré.
  let flat = startSpeedWatch();
  flat = watchSpeed(flat, 0.001, 2000);
  flat = watchSpeed(flat, 0.001, 2020, { apex: 0.9 });
  flat = watchSpeed(flat, 0.001, 2400);
  assert.equal(flat.last?.verdict, 'flat');
});

test('vitesse du lanceur : écrite seulement si elle est réglée, avec le sens mesuré ; reprise de VPX', () => {
  const settings = (analog: Parameters<typeof vpxAnalogSettings>[0]) => Object.fromEntries(vpxAnalogSettings(analog).map((s) => [s.key, s.value]));
  const base = { device: PINSCAPE, axis: 2, reversed: false, deadZone: 0 };
  assert.equal(settings({ plunger: base })['Mapping.Plunger0.Velocity'], '', 'pas de vitesse mappée par défaut');
  assert.equal(settings({ plunger: { ...base, speedAxis: 5 } })['Mapping.Plunger0.Velocity'], `${PINSCAPE};517;V;0.000000;12.500000;1.000000`);
  // Axe de vitesse inversé alors que la position ne l’est pas : le sens se règle à part.
  assert.equal(settings({ plunger: { ...base, speedAxis: 5, speedReversed: true } })['Mapping.Plunger0.Velocity'], `${PINSCAPE};517;V;0.000000;-12.500000;1.000000`);
  const ini = ['[Input]', 'PlungerSensorCount = 1', `Mapping.Plunger0.Position = ${PINSCAPE};514;P;0.000000;1.000000;1.000000`, `Mapping.Plunger0.Velocity = ${PINSCAPE};517;V;0.000000;-12.500000;1.000000`, ''].join('\r\n');
  const read = analogFromIni(ini).plunger!;
  assert.equal(read.speedAxis, 5);
  assert.equal(read.speedReversed, true);
});
