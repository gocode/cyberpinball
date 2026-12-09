import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BALL_REACH, ballView, startBall, stepBall } from '../nudge-ball';
import { plumbView, startPlumb, stepPlumb } from '../tilt';

const AXIS = { deadZone: 0, scale: 1, limit: 1 };

/** Secousse de 0,15 g pendant 40 ms sur X, puis repos : même série pour la bille et le pendule. */
function run(scale: number, x = 0.15, y = 0) {
  const sim = startPlumb({ threshold: 0.3, x: { ...AXIS, scale }, y: { ...AXIS, scale } });
  let maxBall = 0;
  let peak = 0;
  for (const [ax, ms] of [[x, 40], [0, 1500]] as const) {
    for (let t = 0; t < ms; t += 8) {
      stepPlumb(sim, { x: ax, y }, 8);
      const b = plumbView(sim).ball;
      maxBall = Math.max(maxBall, Math.hypot(b.x, b.y));
      peak = Math.max(peak, sim.peak);
    }
  }
  return { maxBall, peak, view: plumbView(sim) };
}

test('bille du nudge : immobile au repos, rayon 1 pour la zone montrée', () => {
  const ball = startBall();
  for (let i = 0; i < 2000; i++) stepBall(ball, [0, 0]);
  assert.deepEqual(ballView(ball), { x: 0, y: 0 });
  // Une poussée constante de la caisse la porte au bord, sans la sortir de la zone.
  for (let i = 0; i < 3000; i++) stepBall(ball, [20, 0]);
  const view = ballView(ball);
  assert.ok(Math.hypot(view.x, view.y) <= 1.0001);
  assert.ok(BALL_REACH > 0);
});

test('bille du nudge : la caisse poussée vers la droite, la bille part vers la gauche, puis revient', () => {
  const ball = startBall();
  // Coup bref : 8 m/s² pendant 30 ms.
  for (let i = 0; i < 30; i++) stepBall(ball, [8, 0]);
  let farthest = 0;
  for (let i = 0; i < 400; i++) {
    stepBall(ball, [0, 0]);
    farthest = Math.min(farthest, ballView(ball).x);
  }
  assert.ok(farthest < -0.05, `la bille doit partir à l’opposé de la poussée : ${farthest}`);
  for (let i = 0; i < 20000; i++) stepBall(ball, [0, 0]);
  assert.ok(Math.hypot(...Object.values(ballView(ball))) < 0.05, 'revenue au creux');
  // Poussée vers le fond (y négatif, comme un coup de face) : la bille va vers le joueur (y positif).
  const front = startBall();
  for (let i = 0; i < 30; i++) stepBall(front, [0, -8]);
  let towardPlayer = 0;
  for (let i = 0; i < 300; i++) {
    stepBall(front, [0, 0]);
    towardPlayer = Math.max(towardPlayer, ballView(front).y);
  }
  assert.ok(towardPlayer > 0.05, `la bille doit aller vers le joueur : ${towardPlayer}`);
});

test('bille du nudge : la même secousse que le pendule, donc la force du nudge se voit avant le tilt', () => {
  const weak = run(1);
  const strong = run(2);
  // À ×1, VPX ignore cette secousse (sous 1 m/s²) : la bille ne bouge pas, comme le pendule. À ×2, elle part.
  assert.equal(weak.maxBall, 0);
  assert.ok(strong.maxBall > 0.05, String(strong.maxBall));
  // La bille et le pendule sont deux affichages : la bille bouge sans que le pendule touche l’anneau (seuil du tilt).
  assert.equal(strong.view.tilts, 0);
  // Une secousse bien sous le plancher de VPX : rien, ni pour la bille ni pour le pendule.
  const faint = run(2, 0.02);
  assert.equal(faint.maxBall, 0);
  assert.equal(faint.peak, 0);
});
