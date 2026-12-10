// Le rapport commencé à la borne et quitté avant l'envoi (app/src/feedback-menu.ts) : le joueur part
// capturer le problème en partie (captures pour un rapport, report-captures.ts), puis revient le
// finir. Son titre, sa description et ses fichiers joints l'attendent en mémoire autant que les
// captures elles-mêmes (CAPTURE_KEEP_MS depuis la dernière ouverture), puis sont oubliés. Rien
// n'est écrit sur le disque : un rapport commencé ne survit pas à la fermeture de Cyber Pinball.

import { CAPTURE_KEEP_MS } from './report-captures';

export interface DraftKeeper<T> {
  /**
   * Le formulaire ouvert ou rouvert : c'est lui qui est gardé, et son délai repart. Un formulaire vierge
   * ne remplace pas un brouillon commencé : il ne le fera qu'une fois commencé à son tour.
   */
  keep(draft: T): void;
  /** Le brouillon à reprendre : commencé, ni envoyé, ni effacé, ni trop ancien ; undefined sinon. */
  get(): T | undefined;
  /** Jusqu'à quand il reste gardé (ms depuis l'époque) ; undefined sans brouillon à reprendre. */
  until(): number | undefined;
  /** Envoyé ou effacé : plus rien à reprendre. */
  clear(): void;
}

export function createDraftKeeper<T>(opts: { started: (draft: T) => boolean; now?: () => number; keepMs?: number }): DraftKeeper<T> {
  const now = opts.now ?? Date.now;
  const keepMs = opts.keepMs ?? CAPTURE_KEEP_MS;
  let kept: { draft: T; at: number } | undefined;
  const alive = () => {
    if (kept && now() - kept.at >= keepMs) kept = undefined;
    return kept && opts.started(kept.draft) ? kept : undefined;
  };
  return {
    keep(draft) {
      const other = alive();
      if (other && other.draft !== draft && !opts.started(draft)) return;
      kept = { draft, at: now() };
    },
    get: () => alive()?.draft,
    until() {
      const k = alive();
      return k && k.at + keepMs;
    },
    clear() {
      kept = undefined;
    },
  };
}
