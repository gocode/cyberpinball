// Tour par tour automatique de « Jouer à plusieurs » (13/12/2026) : Cyber Pinball inscrit lui-même les
// joueurs choisis, un crédit puis Start par joueur ; la table alterne ensuite d'elle-même, bille par
// bille. Jamais plus de joueurs que choisi, plus aucun appui après la bille 1 ni après une partie finie.
//
// Deux façons : le relevé en direct dit le nombre de joueurs inscrits (il fait foi, on recommence s'il
// en manque) ; sans lui, on attend le premier Start du joueur et on ajoute les autres, sans pouvoir
// confirmer. Pur : les touches et le relevé sont dans l'application (app/src/auto-join.ts).

/** Entre deux de nos Start, et après un Start du joueur : le relevé (une lecture par seconde) doit suivre. */
export const AUTOJOIN_STEP_MS = 2500;
/** Entre la pièce et le Start : la table compte le crédit. */
export const AUTOJOIN_COIN_MS = 800;
/** La table prête (relevé lisible), un instant avant le premier crédit. */
export const AUTOJOIN_SETTLE_MS = 1500;
/** Sans relevé : après le premier Start du joueur, le temps que la partie parte. */
export const AUTOJOIN_FIRST_MS = 4000;
/** Appuis en trop tolérés (crédit à deux pièces, table lente) avant d'abandonner. */
export const AUTOJOIN_SPARE_TRIES = 6;

export interface AutoJoinSample {
  inGame: boolean;
  ball: number;
  players?: number;
}

export interface AutoJoinTick {
  now: number;
  /** VPX a le premier plan : sinon rien n'est envoyé. */
  foreground: boolean;
  /** Le dernier relevé fiable ; absent : table pas prête, ou sans relevé. */
  sample?: AutoJoinSample;
  /** Appuis sur Start faits par le joueur depuis le lancement. */
  playerStarts: number;
}

/** complet : le relevé voit tous les joueurs ; envoyé : appuis faits, sans confirmation ; incomplet. */
export type AutoJoinOutcome = 'complete' | 'sent' | 'incomplete';

export interface AutoJoinResult {
  press?: 'coin' | 'start';
  outcome?: AutoJoinOutcome;
}

export class AutoJoin {
  /** Nos Start envoyés. */
  starts = 0;
  /** Le plus grand nombre de joueurs vu au relevé. */
  registered = 0;
  outcome: AutoJoinOutcome | undefined;
  private coinAt: number | undefined;
  private lastAt: number | undefined;
  private readyAt: number | undefined;
  private played = false;
  private seenStarts = 0;

  /** `counts` : le relevé de cette table dit le nombre de joueurs. */
  constructor(readonly wanted: number, readonly counts: boolean) {}

  tick(t: AutoJoinTick): AutoJoinResult {
    if (this.outcome) return {};
    if (t.playerStarts > this.seenStarts) {
      this.seenStarts = t.playerStarts;
      // Le joueur a appuyé : on attend d'en voir l'effet, et notre crédit en cours repart.
      this.lastAt = t.now + (this.counts ? 0 : Math.max(0, AUTOJOIN_FIRST_MS - AUTOJOIN_STEP_MS));
      this.coinAt = undefined;
    }
    const s = t.sample;
    if (s?.inGame) this.played = true;
    if (s?.inGame && s.players) this.registered = Math.max(this.registered, s.players);
    if (this.counts && this.registered >= this.wanted) return this.end('complete');
    // Bille 2 atteinte ou partie finie : on ne touche plus à rien.
    if (s && ((s.inGame && s.ball > 1) || (this.played && !s.inGame))) return this.end(this.counts ? 'incomplete' : 'sent');
    if (this.counts) {
      if (!s) return {};
      this.readyAt ??= t.now;
      if (t.now - this.readyAt < AUTOJOIN_SETTLE_MS) return {};
    } else {
      if (this.seenStarts === 0) return {};
      if (this.seenStarts + this.starts >= this.wanted) return this.end('sent');
    }
    if (!t.foreground) {
      this.coinAt = undefined;
      return {};
    }
    if (this.coinAt !== undefined) {
      if (t.now - this.coinAt < AUTOJOIN_COIN_MS) return {};
      this.coinAt = undefined;
      this.lastAt = t.now;
      this.starts++;
      return { press: 'start' };
    }
    if (this.lastAt !== undefined && t.now - this.lastAt < AUTOJOIN_STEP_MS) return {};
    if (this.starts >= this.wanted + AUTOJOIN_SPARE_TRIES) return this.end('incomplete');
    this.coinAt = t.now;
    return { press: 'coin' };
  }

  private end(outcome: AutoJoinOutcome): AutoJoinResult {
    this.outcome = outcome;
    return { outcome };
  }
}
