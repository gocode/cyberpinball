// Délais du relais des boutons, pour le journal d'une partie (zen-keys.ts) : un rapport de joueur montre
// ainsi le temps réel entre l'appui et la touche, médiane et 99e centile, sans rien rejouer.
//
// Un histogramme à pas fixe : ajouter une mesure ne coûte qu'une incrémentation (le relais en fait une
// par lecture, plus de 800 par seconde), sans tableau qui grossit pendant la partie.

/** Pas de l'histogramme : 0,02 ms. */
const STEP_MS = 0.02;
/** Au-delà de 100 ms, une mesure est comptée dans la dernière case (le maximum reste exact). */
const CAPACITY = 5000;

export interface DelaySummary {
  count: number;
  medianMs: number;
  p99Ms: number;
  maxMs: number;
}

export class DelayStats {
  private readonly bins = new Uint32Array(CAPACITY);
  private total = 0;
  private max = 0;

  add(ms: number): void {
    if (!Number.isFinite(ms) || ms < 0) return;
    this.bins[Math.min(CAPACITY - 1, Math.floor(ms / STEP_MS))]!++;
    this.total++;
    if (ms > this.max) this.max = ms;
  }

  get count(): number {
    return this.total;
  }

  /** Valeur sous laquelle tombe la part `p` (0 à 1) des mesures, au pas de l'histogramme près (milieu de case). */
  private quantile(p: number): number {
    const target = Math.max(1, Math.ceil(this.total * p));
    let seen = 0;
    for (let i = 0; i < CAPACITY; i++) {
      seen += this.bins[i]!;
      if (seen >= target) return Math.min(this.max, (i + 0.5) * STEP_MS);
    }
    return this.max;
  }

  summary(): DelaySummary | undefined {
    if (!this.total) return undefined;
    return { count: this.total, medianMs: this.quantile(0.5), p99Ms: this.quantile(0.99), maxMs: this.max };
  }
}

const ms = (value: number) => (value < 10 ? value.toFixed(2) : value.toFixed(1)).replace('.', ',');

/** « 1,10 ms (médiane), 1,52 ms (99e centile) » : la forme du journal. */
export function formatDelay(summary: DelaySummary): string {
  return `${ms(summary.medianMs)} ms (médiane), ${ms(summary.p99Ms)} ms (99e centile), ${ms(summary.maxMs)} ms au plus`; // i18n-ignore : journal
}
