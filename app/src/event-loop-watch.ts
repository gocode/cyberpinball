// Surveillance du processus principal : un arrêt de plus de 500 ms est noté au journal.
//
// Toutes les touches passent par le processus principal (key-input.ts, before-input-event), et
// la page attend sa réponse à chaque touche (sendSync « key-handled », preload.ts) : quand il est
// occupé (relevé synchrone, disque lent, antivirus au premier lancement), la page se fige et les
// boutons « ne répondent pas ». Un battement toutes les 100 ms mesure le retard de la boucle
// d'événements ; tout arrêt au-delà du seuil est noté avec la phase en cours, pour savoir si le
// blocage du démarrage vient du processus ou de Windows. Aucun import d'electron : testé seul
// (premier-plan-demarrage.test.ts).

/** Retard à partir duquel un arrêt est noté. */
export const STALL_MS = 500;
/** Cadence du battement. */
export const BEAT_MS = 100;
/** Au plus autant d'arrêts notés : un processus qui se fige sans cesse n'inonde pas le journal. */
const MAX_LINES = process.env.CYBERPINBALL_ARRET_MS ? 4000 : 40;

let phaseOf: () => string = () => 'démarrage'; // i18n-ignore : journal

/** La phase que le journal donne à un arrêt : un texte, ou une lecture de l'état (« menu », « playing »…). */
export function setLoopPhase(phase: string | (() => string)): void {
  phaseOf = typeof phase === 'string' ? () => phase : phase;
}

/** La phase en cours, telle que le journal la donne. */
export function loopPhase(): string {
  return phaseOf();
}

/**
 * Rend la main entre deux morceaux d'un long travail : les touches, les pages et les images en attente
 * sont servies. Un simple `await` sur un résultat déjà connu ne suffit pas, il reprend aussitôt.
 */
export function breathe(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

/** Les tâches annoncées : en cours, et finies depuis le dernier battement (un arrêt ne se constate qu'après). */
const running = new Map<symbol, string>();
const seenSinceBeat = new Set<string>();

/** Annonce une tâche longue du processus principal ; rend de quoi la clore. Un arrêt la cite au journal. */
export function loopTask(name: string): () => void {
  const key = Symbol(name);
  running.set(key, name);
  seenSinceBeat.add(name);
  return () => void running.delete(key);
}

/** Les tâches longues en cours du processus principal (démarrage, relevés) : vide quand l'application est au calme. */
export function loopBusyNames(): string[] {
  return [...running.values()];
}

/** Un arrêt constaté : de `from` à `to` sur l'horloge performance.now. */
export interface LoopStall {
  from: number;
  to: number;
  /** Retard, en ms. */
  late: number;
  /** Secondes depuis le lancement, à son constat. */
  seconds: number;
}

const stallListeners = new Set<(stall: LoopStall) => void>();

/** Prévenu de chaque arrêt, même au-delà des lignes notées (stall-profile.ts) ; rend de quoi s'en défaire. */
export function onLoopStall(listener: (stall: LoopStall) => void): () => void {
  stallListeners.add(listener);
  return () => void stallListeners.delete(listener);
}

export interface LoopWatchOptions {
  stallMs?: number;
  beatMs?: number;
  /** Horloge monotone en ms (performance.now). */
  now?: () => number;
  /** Minuterie ; rend de quoi l'arrêter et ne pas retenir le processus. */
  every?: (fn: () => void, ms: number) => { unref?(): unknown; ref?(): unknown } | undefined;
  stopEvery?: (handle: unknown) => void;
  seconds?: () => number;
  warn?: (line: string) => void;
}

/** Lance le battement ; rend de quoi l'arrêter. */
export function watchEventLoop(options: LoopWatchOptions = {}): () => void {
  // CYBERPINBALL_ARRET_MS : seuil plus bas pour les bancs de fluidité hors écran.
  const stallMs = options.stallMs ?? (Number(process.env.CYBERPINBALL_ARRET_MS) || STALL_MS);
  const beatMs = options.beatMs ?? BEAT_MS;
  const now = options.now ?? (() => performance.now());
  const every = options.every ?? ((fn, ms) => setInterval(fn, ms));
  const stopEvery = options.stopEvery ?? ((handle) => clearInterval(handle as NodeJS.Timeout));
  const seconds = options.seconds ?? (() => process.uptime());
  const warn = options.warn ?? ((line) => console.warn(line));
  let last = now();
  let lines = 0;
  const handle = every(() => {
    const at = now();
    const late = at - last - beatMs;
    const from = last;
    last = at;
    const during = [...seenSinceBeat];
    seenSinceBeat.clear();
    for (const name of running.values()) seenSinceBeat.add(name);
    if (late < stallMs) return;
    for (const listener of stallListeners) listener({ from, to: at, late, seconds: seconds() });
    if (lines >= MAX_LINES) return;
    lines++;
    warn(`Processus principal bloqué ${Math.round(late)} ms (phase : ${phaseOf()}, à ${seconds().toFixed(1)} s du lancement${during.length ? `, pendant : ${during.join(', ')}` : ''}) ; touches, boutons et pages ont attendu.`); // i18n-ignore : journal
    if (lines === MAX_LINES) warn('Processus principal : trop d\'arrêts, les suivants ne sont plus notés.'); // i18n-ignore : journal
  }, beatMs);
  handle?.unref?.();
  return () => stopEvery(handle);
}
