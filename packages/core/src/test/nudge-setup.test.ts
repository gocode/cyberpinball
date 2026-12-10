import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nudgeFloor, vpxAnalogSettings, NUDGE_GAIN } from '../plunger';
import {
  calibrateGain,
  checkTap,
  feedNudgeTest,
  feedTapWatch,
  NUDGE_TARGET,
  nudgeTestProgress,
  nudgeTestResult,
  orientationFromTaps,
  startNudgeTest,
  startTapWatch,
  tapOverFloor,
  type NudgeTest,
  type Tap,
} from '../nudge-setup';

const PINSCAPE = 'SDLJoy_03000000fa190000ed00000000000000_1';
const tap = (x: number, y: number): Tap => ({ x, y, magnitude: Math.hypot(x, y) });

/** Un coup lu à 10 ms d’écart : repos, montée, sommet, retour. */
function strike(test: NudgeTest, rest: [number, number], peak: [number, number], t0: number): { test: NudgeTest; end: number } {
  const frames: [number, number][] = [rest, rest, [rest[0] + peak[0] * 0.5, rest[1] + peak[1] * 0.5], [rest[0] + peak[0], rest[1] + peak[1]], [rest[0] + peak[0] * 0.3, rest[1] + peak[1] * 0.3], rest, rest];
  let t = t0;
  for (const [x, y] of frames) {
    test = feedNudgeTest(test, { x, y }, t);
    t += 10;
  }
  // Le temps mort : on attend que la caisse soit calme avant le coup suivant.
  for (let i = 0; i < 60; i++, t += 10) test = feedNudgeTest(test, { x: rest[0], y: rest[1] }, t);
  return { test, end: t };
}

/** Les trois coups d’un joueur, d’après l’orientation de sa carte. */
function play(left: [number, number], right: [number, number], front: [number, number], rest: [number, number] = [0.01, -0.02]): NudgeTest {
  let t = 0;
  let test = startNudgeTest();
  for (const peak of [left, right, front]) {
    const r = strike(test, rest, peak, t);
    test = r.test;
    t = r.end;
  }
  return test;
}

test('coup : repéré sur son premier aller, repos retiré, un coup de moins que le seuil ignoré', () => {
  let w = startTapWatch();
  const rest: [number, number] = [0.02, -0.01];
  for (let i = 0; i < 30; i++) w = feedTapWatch(w, { x: rest[0], y: rest[1] }, i * 10);
  assert.equal(w.count, 0);
  // Un léger bruit n’est pas un coup.
  for (let i = 0; i < 10; i++) w = feedTapWatch(w, { x: rest[0] + 0.02, y: rest[1] }, 300 + i * 10);
  assert.equal(w.count, 0);
  // Un vrai coup : sommet de 0,3 sur X.
  const frames = [0.1, 0.3, 0.12, 0, 0];
  frames.forEach((dx, i) => (w = feedTapWatch(w, { x: rest[0] + dx, y: rest[1] }, 600 + i * 10)));
  assert.equal(w.count, 1);
  assert.ok(Math.abs(w.last!.x - 0.3) < 0.02, String(w.last!.x));
  assert.ok(Math.abs(w.last!.y) < 0.02);
  // Le retour de la caisse juste après (sens opposé) n’est pas un second coup.
  for (const dx of [-0.2, -0.25, -0.1, 0]) w = feedTapWatch(w, { x: rest[0] + dx, y: rest[1] }, 700 + (dx + 1) * 10);
  assert.equal(w.count, 1);
});

test('coup : un écart qui reste (caisse appuyée, penchée) devient le repos, il ne compte jamais comme un coup', () => {
  let w = startTapWatch();
  for (let i = 0; i < 20; i++) w = feedTapWatch(w, { x: 0, y: 0 }, i * 10);
  // Appuyée à 0,3 et tenue pendant deux secondes : aucun coup, ni à l’appui ni au relâchement.
  for (let i = 0; i < 200; i++) w = feedTapWatch(w, { x: 0.3, y: 0 }, 200 + i * 10);
  assert.equal(w.count, 0);
  for (let i = 0; i < 200; i++) w = feedTapWatch(w, { x: 0, y: 0 }, 2200 + i * 10);
  assert.equal(w.count, 0);
  // Puis un vrai coup est encore vu.
  for (const dx of [0.1, 0.3, 0.1, 0, 0]) w = feedTapWatch(w, { x: dx, y: 0 }, 4300 + dx * 100);
  assert.equal(w.count, 1);
});

test('test des coups : un coup faible, en diagonale, du même côté ou sur le même axe est refusé', () => {
  assert.equal(checkTap('left', tap(0.02, 0), {}), 'weak');
  assert.equal(checkTap('left', tap(0.2, 0.2), {}), 'diagonal');
  assert.equal(checkTap('left', tap(0.3, 0.02), {}), undefined);
  const left = tap(0.3, 0.02);
  assert.equal(checkTap('right', tap(0.28, 0), { left }), 'wrong-side', 'à droite tapé comme à gauche');
  assert.equal(checkTap('right', tap(-0.28, 0), { left }), undefined);
  assert.equal(checkTap('front', tap(0.3, 0), { left }), 'wrong-axis', 'de face tapé sur le côté');
  assert.equal(checkTap('front', tap(0, -0.3), { left }), undefined);
});

test('orientation : carte à plat, X gauche positif, face en Y négatif → rien à changer', () => {
  const o = orientationFromTaps({ left: tap(0.3, 0), right: tap(-0.3, 0), front: tap(0, -0.4) })!;
  assert.deepEqual(o, { swap: false, invertX: false, invertY: false });
});

test('orientation : les sens inversés se déduisent des coups', () => {
  assert.deepEqual(orientationFromTaps({ left: tap(-0.3, 0), right: tap(0.3, 0), front: tap(0, -0.4) }), { swap: false, invertX: true, invertY: false });
  // Coup de face en Y positif : VPX ne le garderait pas (il ne garde que Y négatif) : Y est inversé.
  assert.deepEqual(orientationFromTaps({ left: tap(0.3, 0), right: tap(-0.3, 0), front: tap(0, 0.4) }), { swap: false, invertX: false, invertY: true });
});

test('orientation : carte tournée d’un quart de tour, X et Y échangés', () => {
  assert.deepEqual(orientationFromTaps({ left: tap(0, 0.3), right: tap(0, -0.3), front: tap(-0.4, 0) }), { swap: true, invertX: false, invertY: false });
  assert.deepEqual(orientationFromTaps({ left: tap(0, -0.3), right: tap(0, 0.3), front: tap(0.4, 0) }), { swap: true, invertX: true, invertY: true });
  // Le même axe pour le côté et la face, ou un coup en diagonale : pas d’orientation, le test se refait.
  assert.equal(orientationFromTaps({ left: tap(0.3, 0), right: tap(-0.3, 0), front: tap(0.4, 0) }), undefined);
  assert.equal(orientationFromTaps({ left: tap(0.2, 0.2), right: tap(-0.2, -0.2), front: tap(0, -0.4) }), undefined);
});

test('test des coups joué en entier : repos décalé, orientation et force, puis le Y de face est négatif dans VPX', () => {
  // Carte tournée : le côté est sur Y (gauche = Y négatif), la face sur X positif ; repos décalé.
  const done = play([0, -0.15], [0, 0.15], [0.2, 0], [0.05, -0.04]);
  assert.equal(done.step, 'done', done.problem ?? '');
  const result = nudgeTestResult(done)!;
  assert.deepEqual(result.orientation, { swap: true, invertX: true, invertY: true });
  // Appliqué comme le fait l’étape : X de VPX = le côté (Y de la carte, inversé), Y de VPX = la face (X de la carte, inversé).
  const sensor = { device: PINSCAPE, x: 1, y: 0, gain: result.gain.gain, invertX: true, invertY: true };
  const settings = Object.fromEntries(vpxAnalogSettings({ nudge: sensor }).map((s) => [s.key, s.value]));
  assert.match(settings['Mapping.Nudge0.X']!, /;513;A;0\.000000;-/, 'X de VPX : axe 2 de la carte, échelle négative');
  assert.match(settings['Mapping.Nudge0.Y']!, /;512;A;0\.000000;-/, 'Y de VPX : axe 1 de la carte, échelle négative');
});

test('test des coups : un coup refusé garde le pas, et le test sait dire pourquoi', () => {
  let test = startNudgeTest();
  const first = strike(test, [0, 0], [0.01, 0], 0);
  assert.equal(first.test.step, 'left', 'coup trop faible : on reste au premier pas');
  test = first.test;
  const second = strike(test, [0, 0], [0.3, 0], first.end);
  assert.equal(second.test.step, 'right');
  // « À droite » tapé du même côté : refusé.
  const third = strike(second.test, [0, 0], [0.3, 0], second.end);
  assert.equal(third.test.step, 'right');
  assert.equal(third.test.problem, 'wrong-side');
  assert.equal(nudgeTestResult(third.test), undefined, 'pas de résultat avant les trois coups');
});

test('force : réglée pour que le coup moyen soit nettement au-dessus du plancher de VPX', () => {
  for (const mean of [0.06, 0.08, 0.15, 0.4]) {
    const choice = calibrateGain([mean, mean, mean]);
    assert.equal(choice.weak, false, String(mean));
    assert.ok(choice.gain >= NUDGE_GAIN.min && choice.gain <= NUDGE_GAIN.max);
    assert.ok(tapOverFloor(mean, choice.gain) >= NUDGE_TARGET - 1e-9, `${mean} → ×${choice.gain} : ${tapOverFloor(mean, choice.gain)}`);
    // Arrondie au pas le plus proche vers le haut : pas plus de 25 % au-dessus de la cible.
    assert.ok(tapOverFloor(mean, choice.gain) <= NUDGE_TARGET * 1.3 || choice.gain === NUDGE_GAIN.min, `${mean} → ×${choice.gain}`);
  }
  // Un coup fort sur une carte déjà sensible : force réduite, jamais sous le minimum.
  assert.equal(calibrateGain([0.9, 0.9, 0.9]).gain, 0.75);
  assert.equal(calibrateGain([5, 5, 5]).gain, NUDGE_GAIN.min);
  // Coups trop doux même à la force maximale : signalé, sans inventer une force hors limites.
  const weak = calibrateGain([0.004, 0.004, 0.004]);
  assert.equal(weak.weak, true);
  assert.equal(weak.gain, NUDGE_GAIN.max);
  // La force de départ ×2 d’une carte « 1G » : un coup de 0,06 reste sous la cible, d’où le test.
  assert.ok(tapOverFloor(0.06, NUDGE_GAIN.start) < NUDGE_TARGET);
  // La force de la secousse (Strength de VPX) entre dans le calcul.
  assert.ok(calibrateGain([0.1, 0.1, 0.1], 2).gain < calibrateGain([0.1, 0.1, 0.1], 1).gain);
  assert.equal(Math.round(nudgeFloor(2) * 100), 10);
});

/** Les trois coups lus sur une carte à six axes : la paire réglée (axes 0 et 1) et toutes les valeurs. */
function playBoard(alts: readonly (readonly [number, number])[], motion: (peak: [number, number]) => number[], peaks: [number, number][], plunger = 0): NudgeTest {
  let test = startNudgeTest(alts);
  let t = 0;
  const frames = [0, 0, 0.5, 1, 0.3, 0, 0];
  for (const peak of peaks) {
    for (const k of [...frames, ...Array(60).fill(0)] as number[]) {
      const values = motion([peak[0] * k, peak[1] * k]);
      values[2] = plunger;
      test = feedNudgeTest(test, { x: values[0]!, y: values[1]! }, t, values);
      t += 10;
    }
  }
  return test;
}

test('test des coups : un accéléromètre sur RX/RY est trouvé quand X/Y ne bouge pas', () => {
  const rxry = ([x, y]: [number, number]) => [0, 0, 0, x, y, 0];
  const done = playBoard([[3, 4]], rxry, [[0.3, 0], [-0.3, 0], [0, -0.4]]);
  assert.equal(nudgeTestProgress(done).step, 'done');
  const result = nudgeTestResult(done)!;
  assert.deepEqual(result.pair, [3, 4]);
  assert.deepEqual(result.orientation, { swap: false, invertX: false, invertY: false });
});

test('test des coups : RX/RY tournés (côté sur RY) sont trouvés, échange compris', () => {
  const rxry = ([x, y]: [number, number]) => [0, 0, 0, x, y, 0];
  const done = playBoard([[3, 4]], rxry, [[0, 0.3], [0, -0.3], [-0.4, 0]]);
  const result = nudgeTestResult(done)!;
  assert.deepEqual(result.pair, [3, 4]);
  assert.equal(result.orientation.swap, true);
});

test('test des coups : le lanceur (axe Z) qui bouge n’est jamais pris pour l’accéléromètre', () => {
  // Seul l’axe 2 bouge, très fort : aucune paire (0/1, 3/4) ne le lit.
  let test = startNudgeTest([[3, 4]]);
  for (let i = 0; i < 400; i++) {
    const z = Math.sin(i / 3) * 0.8;
    test = feedNudgeTest(test, { x: 0, y: 0 }, i * 10, [0, 0, z, 0, 0, z]);
  }
  assert.equal(nudgeTestProgress(test).step, 'left');
  assert.equal(nudgeTestResult(test), undefined);
});

test('test des coups : l’accéléromètre sur X/Y ne change pas, même avec RX/RY immobiles', () => {
  const xy = ([x, y]: [number, number]) => [x, y, 0, 0, 0, 0];
  const done = playBoard([[3, 4]], xy, [[0.3, 0], [-0.3, 0], [0, -0.4]]);
  const result = nudgeTestResult(done)!;
  assert.equal(result.pair, undefined);
  assert.deepEqual(result.orientation, { swap: false, invertX: false, invertY: false });
});
