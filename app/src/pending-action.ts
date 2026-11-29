// Action validée qui n'a pas fini : l'écran le dit, sans que la touche ait besoin d'être rappuyée.
//
// Les touches sont traitées dans le processus principal ; les pages n'affichent que l'état diffusé.
// Une action asynchrone (écriture de fichiers, relance, travail sur le réseau…) ne changeait donc rien
// à l'écran avant d'avoir fini : on croyait l'écran figé, on réappuyait (29/11/2026).
//
// Un seul point de passage, `run`, pour tout ce qu'une validation lance :
//   - le travail dure plus de `delayMs` (200 ms) : l'état diffusé porte « action en cours » (libellé,
//     depuis quand, élément validé s'il est connu) ; les pages le montrent par renderer/pending-action.js ;
//   - tant qu'il tourne, une nouvelle validation est ignorée (`run` rend undefined) : pas de double envoi ;
//     la navigation, elle, ne passe pas par ici et reste possible ;
//   - une action qui dure plus de `slowMs` (2 s) est consignée avec son nom, qu'elle soit asynchrone ou
//     qu'elle ait bloqué le processus principal d'un travail synchrone.
//
// Un gestionnaire de touche qui lance une promesse sans passer ici est repéré par le test
// pending-action.test.ts ; l'exception se déclare par `// action-ok : <raison>` sur sa ligne.

/** Ce que les pages reçoivent dans l'état diffusé. */
export interface PendingView {
  /** Ce qui est en cours, dans la langue de l'interface (le nom de l'action validée). */
  label: string;
  /** Depuis quand (Date.now()), pour une page qui voudrait compter. */
  since: number;
  /** L'élément validé (identité d'une action de liste), quand on le connaît : la page l'anime lui. */
  target?: string;
}

export interface PendingOptions {
  /** L'élément validé, repris tel quel dans la vue. */
  target?: string;
  /**
   * Vrai quand l'action n'a plus d'élément à animer ni de raison de bloquer la suite : l'écran qui l'a lancée a
   * été remplacé (une action qui ouvre un écran et attend la suite du parcours ne tient pas le nouvel écran).
   * L'action est alors tenue pour finie (et consignée si elle a duré) ; sa promesse peut se terminer plus tard.
   */
  stale?: () => boolean;
}

export interface Pending {
  /** Une action tourne : toute nouvelle validation est ignorée. */
  busy(): boolean;
  /** L'action en cours, une fois passé le délai d'attente ; undefined avant, et quand rien ne tourne. */
  view(): PendingView | undefined;
  /**
   * Lance l'action `name` (le texte que le joueur lit). Rend son résultat (une promesse reste une promesse,
   * rejet compris), ou undefined si une autre action tourne encore : la validation est ignorée.
   */
  run<T>(name: string, work: () => T, options?: PendingOptions): T | undefined;
  /**
   * Comme `run` pour un travail synchrone connu pour être long (écritures de fichiers, relance) : le
   * processus principal n'y diffuse plus rien, l'écran se figerait. L'état « en cours » part tout de suite,
   * le travail commence un instant après, quand la page a pu le dessiner.
   */
  runDeferred<T>(name: string, work: () => T | Promise<T>, options?: PendingOptions): Promise<T | undefined>;
}

export interface PendingDeps {
  /** L'état affiché a changé : rediffuser. */
  onChange(): void;
  /** Attente avant de montrer l'action en cours (200 ms). */
  delayMs?: number;
  /** Seuil au-delà duquel l'action est consignée (2 s). */
  slowMs?: number;
  /** Instant laissé à la page pour dessiner avant un travail synchrone long (`runDeferred`). */
  paintMs?: number;
  now?: () => number;
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (timer: unknown) => void;
  /** Journal ; le journal de la console par défaut. */
  log?: (line: string) => void;
}

export const PENDING_DELAY_MS = 200;
export const PENDING_SLOW_MS = 2000;
const PAINT_MS = 60;

/** Un résultat qui se termine plus tard. */
function isThenable(value: unknown): value is PromiseLike<unknown> {
  return typeof (value as { then?: unknown } | null | undefined)?.then === 'function';
}

export function createPending(deps: PendingDeps): Pending {
  const delayMs = deps.delayMs ?? PENDING_DELAY_MS;
  const slowMs = deps.slowMs ?? PENDING_SLOW_MS;
  const paintMs = deps.paintMs ?? PAINT_MS;
  const now = deps.now ?? Date.now;
  const setTimer = deps.setTimer ?? ((run: () => void, ms: number) => setTimeout(run, ms));
  const clearTimer = deps.clearTimer ?? ((timer: unknown) => clearTimeout(timer as ReturnType<typeof setTimeout>));
  const log = deps.log ?? ((line: string) => console.warn(line));

  type Entry = { name: string; target?: string; since: number; shown: boolean; timer?: unknown; stale?: () => boolean };
  let current: Entry | undefined;

  /** L'action en cours, sauf si son écran a changé depuis : elle est alors finie pour l'écran. */
  function live(): Entry | undefined {
    if (current?.stale?.()) finish(current);
    return current;
  }

  function finish(entry: Entry): void {
    if (current !== entry) return;
    current = undefined;
    if (entry.timer !== undefined) clearTimer(entry.timer);
    const took = now() - entry.since;
    if (took >= slowMs) log(`Action lente : « ${entry.name} », ${(took / 1000).toFixed(1)} s`); // i18n-ignore : journal
    if (entry.shown) deps.onChange();
  }

  function begin(name: string, options: PendingOptions | undefined, shownAtOnce: boolean): Entry {
    const entry: Entry = { name, ...(options?.target !== undefined ? { target: options.target } : {}), ...(options?.stale ? { stale: options.stale } : {}), since: now(), shown: false };
    current = entry;
    if (shownAtOnce) {
      entry.shown = true;
      deps.onChange();
    } else {
      entry.timer = setTimer(() => {
        entry.timer = undefined;
        if (current !== entry) return;
        entry.shown = true;
        deps.onChange();
      }, delayMs);
    }
    return entry;
  }

  return {
    busy: () => live() !== undefined,

    view() {
      const entry = live();
      if (!entry?.shown) return undefined;
      return { label: entry.name, since: entry.since, ...(entry.target !== undefined ? { target: entry.target } : {}) };
    },

    run<T>(name: string, work: () => T, options?: PendingOptions): T | undefined {
      if (live()) return undefined;
      const entry = begin(name, options, false);
      let result: T;
      try {
        result = work();
      } catch (error) {
        finish(entry);
        throw error;
      }
      if (!isThenable(result)) {
        // Travail synchrone : rien à montrer (la page n'a pas pu dessiner entre-temps), mais s'il a bloqué, le journal le dit.
        finish(entry);
        return result;
      }
      return Promise.resolve(result).then(
        (value) => {
          finish(entry);
          return value;
        },
        (error: unknown) => {
          finish(entry);
          throw error;
        },
      ) as T;
    },

    async runDeferred<T>(name: string, work: () => T | Promise<T>, options?: PendingOptions): Promise<T | undefined> {
      if (live()) return undefined;
      const entry = begin(name, options, true);
      try {
        await new Promise((resolve) => setTimer(() => resolve(undefined), paintMs));
        return await work();
      } finally {
        finish(entry);
      }
    },
  };
}
