// Préparation des machines Stern SPIKE 2 (UnSpike) hors partie : la mise en route de Stern, la langue, le Free
// Play et le volume (unspike-prepare.ts) se font à la fin de l'installation d'une table UnSpike, sur l'écran
// où le joueur attend déjà (unspike-menu.ts), plus à sa première partie (32,7 s relevées sur Jaws le
// 15/12/2026, 52 s sur Guardians le 13/12). Jamais sur la roue : rien n'y ralentit ni n'y saccade (décision
// du 15/12/2026). Ce que l'installation n'a pas pu faire (coupure, échec, machine installée avant)
// revient à la première partie, derrière l'écran de chargement, comme avant.
//
// Règles :
// - une seule préparation à la fois, jamais pendant un lancement ni une partie (`idle`), rien après la fermeture ;
// - une partie qui démarre l'interrompt et attend que son jeu de service soit arrêté (handOver) : jamais
//   deux machines du même jeu, ni la partie à côté d'un jeu de service. La partie d'une table du même jeu
//   reprend la préparation en cours au lieu de la recommencer ;
// - rien n'est lancé quand la machine n'a rien à faire (spikeMachineSignature, unspike-prepare.ts).
//
// Sans electron à l'exécution : les tests le chargent tel quel.

import type { SpikePrepareHooks } from './unspike-prepare';

export interface SternMachineGame {
  /** Jeu de la carte (« jaws_le ») : deux tables du même jeu partagent la même machine. */
  game: string;
  /** undefined : rien à faire hors partie (machine prête, aucune carte, essai manqué). */
  signature(): string | undefined;
  prepare(hooks: SpikePrepareHooks): Promise<void>;
}

export interface SternMachinesOptions {
  /** Aucun lancement ni partie, application pas en train de se fermer. */
  idle(): boolean;
  log(line: string): void;
  now?(): number;
}

/** faite : la préparation a tourné jusqu'au bout ; rien : rien à faire ; occupee : une partie ou une autre préparation. */
export type SternMachineOutcome = 'faite' | 'rien' | 'occupee' | 'interrompue';

export interface SternMachines {
  /** Préparer maintenant la machine de ce jeu ; `signal` l'arrête (Annuler de l'écran d'installation). */
  prepare(game: SternMachineGame, o?: { starting?(): void; signal?: AbortSignal }): Promise<SternMachineOutcome>;
  /**
   * Avant toute partie : la préparation en cours s'arrête (son jeu de service fermé) avant que la partie
   * démarre. Même jeu : la partie la reprend (hooks de la partie : écran de chargement, Retour).
   */
  handOver(game: string | undefined, hooks?: SpikePrepareHooks): Promise<void>;
  /** Le jeu préparé en ce moment. */
  running(): string | undefined;
  close(): Promise<void>;
}

interface Job {
  game: string;
  started: number;
  began: boolean;
  interrupted: boolean;
  stop?: () => void;
  done: Promise<void>;
}

export function sternMachines(o: SternMachinesOptions): SternMachines {
  const now = o.now ?? Date.now;
  let current: Job | undefined;
  let closed = false;

  const interrupt = (job: Job) => {
    job.interrupted = true;
    job.stop?.();
  };

  return {
    async prepare(game, { starting, signal } = {}) {
      if (closed || signal?.aborted) return 'rien';
      if (current || !o.idle()) return 'occupee';
      let signature: string | undefined;
      try {
        signature = game.signature();
      } catch {
        signature = undefined; // machine illisible : la première partie s'en chargera
      }
      if (signature === undefined) return 'rien';
      const job: Job = { game: game.game, started: now(), began: false, interrupted: false, done: Promise.resolve() };
      current = job;
      const abort = () => interrupt(job);
      signal?.addEventListener('abort', abort, { once: true });
      job.done = (async () => {
        try {
          await game.prepare({
            starting: () => {
              job.began = true;
              o.log(`UnSpike : préparation de la machine de ${game.game} commencée (installation).`); // i18n-ignore : journal
              starting?.();
            },
            stopper: (stop) => {
              job.stop = stop;
              if (job.interrupted) stop();
            },
          });
        } catch (error) {
          o.log(`UnSpike : préparation de la machine de ${game.game} abandonnée (${(error as Error).message}).`); // i18n-ignore : journal
        }
        const ms = now() - job.started;
        if (job.interrupted) o.log(`UnSpike : préparation de la machine de ${game.game} interrompue après ${ms} ms ; la première partie la fera.`); // i18n-ignore : journal
        else if (job.began) o.log(`UnSpike : préparation de la machine de ${game.game} finie en ${ms} ms.`); // i18n-ignore : journal
        signal?.removeEventListener('abort', abort);
        current = undefined;
      })();
      await job.done;
      return job.interrupted ? 'interrompue' : job.began ? 'faite' : 'rien';
    },
    async handOver(game, hooks = {}) {
      const job = current;
      if (!job) return;
      const seconds = Math.round((now() - job.started) / 1000);
      if (game !== undefined && game === job.game && !job.interrupted) {
        o.log(`UnSpike : la partie reprend la préparation de la machine de ${game}, commencée il y a ${seconds} s.`); // i18n-ignore : journal
        if (job.began) hooks.starting?.();
        hooks.stopper?.(() => interrupt(job));
      } else {
        if (!job.interrupted) o.log(`UnSpike : une partie démarre ; préparation de la machine de ${job.game} arrêtée (commencée il y a ${seconds} s).`); // i18n-ignore : journal
        interrupt(job);
      }
      await job.done;
    },
    running: () => current?.game,
    async close() {
      closed = true;
      const job = current;
      if (!job) return;
      interrupt(job);
      await job.done;
    },
  };
}
