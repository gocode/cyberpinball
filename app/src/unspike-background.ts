// Préparation des machines Stern SPIKE 2 (UnSpike) hors partie : la mise en route de Stern, la langue, le Free
// Play et le volume (unspike-prepare.ts) se font en tâche de fond quand aucune partie ne tourne, dès que la
// table et sa carte sont là. Le joueur n'attend plus cette préparation à sa première partie (32,7 s relevées
// sur Jaws le 15/12/2026, 52 s sur Guardians le 13/12).
//
// Règles :
// - une seule préparation à la fois, jamais pendant un lancement ni une partie (`idle`) ;
// - une partie qui démarre l'interrompt et attend que son jeu de service soit arrêté (handOver) : jamais
//   deux machines du même jeu, ni la partie à côté d'un jeu de service. La partie d'une table du même jeu
//   reprend la préparation en cours au lieu de la recommencer ;
// - un essai manqué n'est pas refait hors partie (spikeBackgroundSignature) : le dernier essai reste à la
//   partie, préparée comme avant ;
// - un jeu déjà essayé n'est repris que si ses cartes ou l'état de sa machine changent.
//
// Sans electron à l'exécution : les tests le chargent tel quel.

import type { SpikePrepareHooks } from './unspike-prepare';

/** Après le démarrage : le front-end s'installe d'abord. */
export const STERN_BACKGROUND_FIRST_MS = 45_000;
/** Une partie ou un lancement en cours : nouvel essai plus tard. */
export const STERN_BACKGROUND_BUSY_MS = 30_000;
/** Entre deux jeux à préparer. */
export const STERN_BACKGROUND_NEXT_MS = 5_000;
/** Relecture des tables et des cartes, pour une carte posée autrement que par Cyber Pinball. */
export const STERN_BACKGROUND_EVERY_MS = 5 * 60_000;

export interface SternBackgroundGame {
  /** Jeu de la carte (« jaws_le ») : deux tables du même jeu partagent la même machine. */
  game: string;
  /** undefined : rien à faire hors partie ; sinon ce qui, s'il change, justifie un nouvel essai. */
  signature(): string | undefined;
  prepare(hooks: SpikePrepareHooks): Promise<void>;
}

export interface SternBackgroundOptions {
  games(): SternBackgroundGame[];
  /** Aucun lancement ni partie, application pas en train de se fermer. */
  idle(): boolean;
  log(line: string): void;
  now?(): number;
  timer?(run: () => void, ms: number): { cancel(): void };
}

interface Job {
  game: string;
  started: number;
  began: boolean;
  interrupted: boolean;
  stop?: () => void;
  done: Promise<void>;
}

export interface SternBackground {
  /** Regarder s'il y a une machine à préparer, dans `ms`. */
  kick(ms?: number): void;
  /**
   * Avant toute partie : la préparation de fond s'arrête (son jeu de service fermé) avant que la partie
   * démarre. Même jeu : la partie la reprend (hooks de la partie : écran de chargement, Retour).
   */
  handOver(game: string | undefined, hooks?: SpikePrepareHooks): Promise<void>;
  /** Le jeu préparé en ce moment. */
  running(): string | undefined;
  close(): Promise<void>;
}

const defaultTimer = (run: () => void, ms: number) => {
  const t = setTimeout(run, ms);
  t.unref?.();
  return { cancel: () => clearTimeout(t) };
};

export function sternBackground(o: SternBackgroundOptions): SternBackground {
  const now = o.now ?? Date.now;
  const timer = o.timer ?? defaultTimer;
  const tried = new Map<string, string>();
  let current: Job | undefined;
  let pending: { cancel(): void } | undefined;
  let closed = false;

  const schedule = (ms: number) => {
    if (closed) return;
    pending?.cancel();
    pending = timer(tick, ms);
  };

  function tick(): void {
    pending = undefined;
    if (closed || current) return;
    if (!o.idle()) return schedule(STERN_BACKGROUND_BUSY_MS);
    let games: SternBackgroundGame[];
    try {
      games = o.games();
    } catch (error) {
      o.log(`UnSpike : tables à préparer illisibles (${(error as Error).message}).`); // i18n-ignore : journal
      return schedule(STERN_BACKGROUND_EVERY_MS);
    }
    for (const game of games) {
      let signature: string | undefined;
      try {
        signature = game.signature();
      } catch {
        continue; // machine illisible un instant : au prochain passage
      }
      if (signature === undefined || tried.get(game.game) === signature) continue;
      return run(game, signature);
    }
    schedule(STERN_BACKGROUND_EVERY_MS);
  }

  function run(game: SternBackgroundGame, signature: string): void {
    const job: Job = { game: game.game, started: now(), began: false, interrupted: false, done: Promise.resolve() };
    current = job;
    const prepared = (async () => {
      try {
        await game.prepare({
          starting: () => {
            job.began = true;
            o.log(`UnSpike : préparation de fond de ${game.game} commencée (aucune partie en cours).`); // i18n-ignore : journal
          },
          stopper: (stop) => {
            job.stop = stop;
          },
        });
      } catch (error) {
        o.log(`UnSpike : préparation de fond de ${game.game} abandonnée (${(error as Error).message}).`); // i18n-ignore : journal
      }
    })();
    job.done = prepared.then(() => {
      const ms = now() - job.started;
      if (job.interrupted) {
        o.log(`UnSpike : préparation de fond de ${game.game} interrompue après ${ms} ms ; reprise hors partie.`); // i18n-ignore : journal
      } else {
        if (job.began) o.log(`UnSpike : préparation de fond de ${game.game} finie en ${ms} ms.`); // i18n-ignore : journal
        let after: string | undefined;
        try {
          after = game.signature();
        } catch {
          after = signature;
        }
        tried.set(game.game, after ?? signature);
      }
      current = undefined;
      schedule(job.interrupted ? STERN_BACKGROUND_BUSY_MS : STERN_BACKGROUND_NEXT_MS);
    });
  }

  return {
    kick(ms = STERN_BACKGROUND_NEXT_MS) {
      if (!current) schedule(ms);
    },
    async handOver(game, hooks = {}) {
      const job = current;
      if (!job) return;
      const seconds = Math.round((now() - job.started) / 1000);
      if (game !== undefined && game === job.game && !job.interrupted) {
        o.log(`UnSpike : la partie reprend la préparation de fond de ${game}, commencée il y a ${seconds} s.`); // i18n-ignore : journal
        if (job.began) hooks.starting?.();
        hooks.stopper?.(() => {
          job.interrupted = true;
          job.stop?.();
        });
      } else {
        if (!job.interrupted) o.log(`UnSpike : une partie démarre ; préparation de fond de ${job.game} arrêtée (commencée il y a ${seconds} s).`); // i18n-ignore : journal
        job.interrupted = true;
        job.stop?.();
      }
      await job.done;
    },
    running: () => current?.game,
    async close() {
      closed = true;
      pending?.cancel();
      pending = undefined;
      const job = current;
      if (!job) return;
      job.interrupted = true;
      job.stop?.();
      await job.done;
    },
  };
}
