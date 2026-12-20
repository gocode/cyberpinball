// Garde-fou des reprises du premier plan : quand deux fenêtres se le disputent (la fenêtre de jeu de VPX et son
// ScoreView, l'écran de chargement d'une table UnSpike, 20/12/2026 : VPX 10.9 en rafale « Playfield window lost
// focus to window with title Visual Pinball Score View », borne figée), la reprise de Cyber Pinball entretient la
// dispute au lieu de la finir. Au-delà de `max` reprises dans `windowMs`, elle s'arrête `pauseMs` et le dit une fois.
//
// Sans electron : testé seul.

export interface RetakeGuard {
  /** Vrai : la reprise peut se faire ; faux : suspendue (dispute en cours). */
  allow(now: number): boolean;
  /** Vrai une seule fois, au moment où le garde-fou se déclenche (le diagnostic se note alors). */
  justTripped(): boolean;
  /** Reprises comptées dans la fenêtre courante (pour le diagnostic). */
  count(): number;
}

export function createRetakeGuard(o: { max: number; windowMs: number; pauseMs: number }): RetakeGuard {
  let times: number[] = [];
  let pausedUntil = 0;
  let tripped = false;
  return {
    allow(now) {
      if (now < pausedUntil) return false;
      times = times.filter((t) => now - t < o.windowMs);
      if (times.length >= o.max) {
        pausedUntil = now + o.pauseMs;
        times = [];
        tripped = true;
        return false;
      }
      times.push(now);
      return true;
    },
    justTripped() {
      const was = tripped;
      tripped = false;
      return was;
    },
    count: () => times.length,
  };
}

/** Réglage commun : 12 reprises en 10 s (la reprise du lanceur a lieu toutes les 500 ms), puis 10 s de pause. */
export const FOCUS_RETAKE_LIMIT = { max: 12, windowMs: 10_000, pauseMs: 10_000 };
