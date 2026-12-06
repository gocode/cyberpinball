// Écran qui se présente après le processus : Cyber Pinball lancé au démarrage de Windows part
// parfois avant que la carte graphique ait présenté tous ses écrans (rapport keJRylmYA5 : un 4K
// retrouvé en partie, « Écrans à revoir », alors que lancé à la main tout allait bien).
// Deux règles, pour tous les écrans de toutes les bornes :
// 1. au démarrage, on laisse aux écrans le temps de se présenter (attente bornée, journalisée) ;
// 2. tant que le blocage est à l'écran, chaque changement d'écrans relit la configuration, et le
//    blocage se lève de lui-même quand l'écran est là (ScreensBlockWatch).
// Jamais d'écriture ni de changement de configuration choisi sur un écran absent : ce module ne
// fait que mesurer et journaliser, le reste est rejoué par le démarrage habituel.

/** Attente maximale au démarrage : au-delà, l'écran est réputé absent et « Écrans à revoir » s'affiche. */
export const SCREENS_WAIT_MS = 30_000;
/** Intervalle de relecture pendant l'attente. */
export const SCREENS_POLL_MS = 1000;

export interface ScreensWaitOptions {
  /** Vrai quand la configuration de la borne bloque (écran manquant, choix à faire) avec les écrans d'à présent. */
  blocked: () => boolean;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
  log: (line: string) => void;
  timeoutMs?: number;
  pollMs?: number;
}

export interface ScreensWaitResult {
  /** Temps passé à attendre, en ms (0 : rien à attendre). */
  waitedMs: number;
  /** Faux : les écrans manquent toujours à la fin de l'attente. */
  cleared: boolean;
}

/** Durée en secondes avec une décimale, pour le journal. */
export function secondsLabel(ms: number): string {
  return `${(ms / 1000).toFixed(1)} s`;
}

/**
 * Démarrage : si la configuration bloque, relit les écrans jusqu'à ce qu'elle ne bloque plus ou que
 * le délai soit écoulé. Un démarrage sans blocage ne coûte rien et n'écrit rien au journal.
 */
export async function waitForScreens(options: ScreensWaitOptions): Promise<ScreensWaitResult> {
  const { blocked, sleep, now, log, timeoutMs = SCREENS_WAIT_MS, pollMs = SCREENS_POLL_MS } = options;
  if (!blocked()) return { waitedMs: 0, cleared: true };
  const start = now();
  log(`Écran attendu : la configuration de la borne n'est pas complète au démarrage ; les écrans ont jusqu'à ${secondsLabel(timeoutMs)} pour se présenter.`); // i18n-ignore : journal
  for (;;) {
    const waited = now() - start;
    if (waited >= timeoutMs) {
      log(`Écran toujours absent après ${secondsLabel(waited)} : le front-end démarre avec ce que Windows montre, et relira les écrans à chaque changement.`); // i18n-ignore : journal
      return { waitedMs: waited, cleared: false };
    }
    await sleep(Math.min(pollMs, timeoutMs - waited));
    if (!blocked()) {
      const total = now() - start;
      log(`Écran apparu après ${secondsLabel(total)} : configuration de la borne retrouvée.`); // i18n-ignore : journal
      return { waitedMs: total, cleared: true };
    }
  }
}

/**
 * Pendant que le blocage est à l'écran : à chaque relecture (écrans changés), dit s'il vient de se
 * lever. Le journal garde « apparu après N s » depuis le démarrage du processus.
 */
export class ScreensBlockWatch {
  private since: number | undefined;
  constructor(private readonly log: (line: string) => void) {}

  /** Le blocage est à l'écran depuis `now` (démarrage du processus, ou premier constat). */
  begin(now: number): void {
    this.since = now;
  }

  get active(): boolean {
    return this.since !== undefined;
  }

  /** Rend vrai quand l'écran est apparu : le blocage est levé, il faut revenir au menu. */
  update(blocked: boolean, now: number): boolean {
    if (this.since === undefined || blocked) return false;
    this.log(`Écran apparu après ${secondsLabel(now - this.since)} : le blocage « Écrans à revoir » est levé, retour au menu.`); // i18n-ignore : journal
    this.since = undefined;
    return true;
  }
}
