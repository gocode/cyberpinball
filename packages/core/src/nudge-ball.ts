// Bille posée sur le plateau, secouée par la caisse : ce que le nudge fait à une bille, à côté du pendule
// du tilt (étape « Nudge et tilt »). Elle reçoit la même accélération de la caisse que le pendule de
// tilt.ts (`stepPlumb`, la chaîne de VPX : accéléromètre, intention de secousse, caisse de 113 kg), donc
// la même secousse ou le même rien.
//
// Pourquoi (décembre 2026) : le test de l'étape disait « si la bille bouge » alors qu'aucune bille n'était
// montrée, et les joueurs confondaient la force du nudge (ce que fait la bille) et le seuil du tilt (à
// partir de quel angle le pendule touche l'anneau). La bille montre la force, l'anneau le seuil.
//
// Ce n'est pas la physique de VPX (un plateau incliné, des flippers, du roulement) : une bille retenue
// dans un creux peu profond, qui prend la secousse de la caisse (un solide qui roule : 5/7 de
// l'accélération) et revient doucement. Elle sert à voir si le coup passe et à quel point, pas à prédire
// un trajet.

type V2 = [number, number];

/** Fréquence propre du creux, en Hz : lente, pour que la bille garde un instant ce que le coup lui a donné. */
const FREQ = 0.4;
/** Amortissement du creux (0 : jamais de retour au calme, 1 : aucun va-et-vient). */
const ZETA = 0.18;
/** Part de l'accélération de la caisse que prend une bille qui roule (sphère pleine : 5/7). */
const ROLLING = 5 / 7;
/**
 * Rayon de la zone montrée, en mètres du creux : au-delà, la bille rebondit sur le bord. Il est petit
 * parce que la caisse de 113 kg ne bouge que de quelques dixièmes de m/s² : un coup qui amène le pendule
 * au contact de l'anneau (1° de VPX) porte la bille aux deux tiers de la zone, un coup franc au bord.
 */
export const BALL_REACH = 0.001;

export interface BallState {
  /** Position en mètres, à partir du centre du creux ; x vers la droite, y vers le joueur (comme le pendule). */
  pos: V2;
  vel: V2;
}

export function startBall(): BallState {
  return { pos: [0, 0], vel: [0, 0] };
}

/** Une milliseconde, avec l'accélération de la caisse ([x, y] en m/s², celle que reçoit le pendule). */
export function stepBall(ball: BallState, cab: V2): void {
  const omega = 2 * Math.PI * FREQ;
  for (const i of [0, 1] as const) {
    const a = -ROLLING * cab[i] - omega * omega * ball.pos[i] - 2 * ZETA * omega * ball.vel[i];
    ball.vel[i] += a * 0.001;
    ball.pos[i] += ball.vel[i] * 0.001;
  }
  const r = Math.hypot(ball.pos[0], ball.pos[1]);
  if (r > BALL_REACH) {
    // Bord de la zone : la bille y rebondit, en perdant la moitié de sa vitesse vers l'extérieur.
    const nx = ball.pos[0] / r;
    const ny = ball.pos[1] / r;
    ball.pos = [nx * BALL_REACH, ny * BALL_REACH];
    const out = ball.vel[0] * nx + ball.vel[1] * ny;
    if (out > 0) ball.vel = [ball.vel[0] - 1.5 * out * nx, ball.vel[1] - 1.5 * out * ny];
  }
}

/** Position vue de dessus, la zone ayant pour rayon 1. */
export function ballView(ball: BallState): { x: number; y: number } {
  const r = (v: number) => Math.round((v / BALL_REACH) * 1000) / 1000;
  return { x: r(ball.pos[0]), y: r(ball.pos[1]) };
}
