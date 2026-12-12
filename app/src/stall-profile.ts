// Qui a retardé les boutons au démarrage : le code en cours pendant chaque arrêt du processus
// principal.
//
// event-loop-watch.ts dit qu'il s'est arrêté, et quand ; pas pourquoi. Sur une borne
// (03/12/2026), des arrêts d'une seconde restaient au premier lancement après l'allumage, aux
// mêmes instants, introuvables à froid : un banc ne reproduit ni le disque froid ni les écrans.
// Pendant la première minute, l'échantillonneur de V8 relève donc la pile du processus principal ;
// à la fin, une ligne de journal par arrêt nomme les fonctions qui l'occupaient. Démarrer ce relevé
// coûte environ 0,1 s : après dix démarrages sans arrêt il ne se lance plus, et le premier arrêt
// constaté le rallume. Après le démarrage, rien ne tourne tant que tout va bien ; des arrêts qui se
// répètent hors partie lancent le même relevé pour une minute (profileRepeatedStalls, 12/12/2026 : une
// roue qui se figeait une heure après l'allumage, sans rien au journal pour dire pourquoi).
// Aucun import d'electron : testé seul (profil-demarrage.test.ts).

import * as fs from 'node:fs';
import { Session } from 'node:inspector';
import { writeFileAtomic } from '@cyberpinball/core';
import { loopPhase, onLoopStall, type LoopStall } from './event-loop-watch';

/** Durée relevée depuis le lancement : les arrêts du démarrage sont passés, le front-end est là. */
export const STARTUP_PROFILE_MS = 75_000;
/** Autant de démarrages de suite sans arrêt, et le relevé ne se lance plus. */
export const CALM_LAUNCHES = 10;
/** Un échantillon toutes les 5 ms : un arrêt de 500 ms en compte une centaine. */
const SAMPLE_US = 5_000;
/** Au plus autant d'arrêts détaillés. */
const MAX_STALLS = 12;
/** Fonctions citées par pile, de la plus profonde à son appelant. */
const MAX_FRAMES = 8;
/** Piles citées par arrêt, la plus fréquente d'abord ; une pile sous cette part est tue. */
const MAX_STACKS = 3;
const MIN_SHARE = 0.1;

export interface CpuProfile {
  nodes: { id: number; callFrame: { functionName: string; url: string; lineNumber: number }; children?: number[] }[];
  /** Microsecondes. */
  startTime: number;
  endTime: number;
  samples?: number[];
  timeDeltas?: number[];
}

type Frame = CpuProfile['nodes'][number]['callFrame'];

/** Ce que V8 ne sait pas détailler : le fil attendait dans du code natif, ou nettoyait la mémoire. */
function outsideJavaScript(frame: Frame): string | undefined {
  if (frame.functionName === '(idle)' || frame.functionName === '(program)') return 'hors JavaScript (Windows, Chromium, pilote)'; // i18n-ignore : journal
  if (frame.functionName === '(garbage collector)') return 'ramasse-miettes'; // i18n-ignore : journal
  return undefined;
}

/** « fonction (main.js:12) » : le nom du fichier seul, jamais son chemin. */
function frameLabel(frame: Frame): string {
  const name = frame.functionName || '(anonyme)'; // i18n-ignore : journal
  const file = frame.url.split(/[\\/]/).pop();
  return file ? `${name} (${file}:${frame.lineNumber + 1})` : name;
}

/**
 * Les piles les plus fréquentes entre `from` et `to` (horloge performance.now, en ms ; `stoppedAt` :
 * cette horloge à l'arrêt du relevé) ; undefined si aucun échantillon n'y tombe.
 */
export function describeStall(profile: CpuProfile, stoppedAt: number, from: number, to: number): string | undefined {
  const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
  const parents = new Map<number, number>();
  for (const node of profile.nodes) for (const child of node.children ?? []) parents.set(child, node.id);
  const stackOf = (id: number): string => {
    const leaf = nodes.get(id)!.callFrame;
    const outside = outsideJavaScript(leaf);
    if (outside) return outside;
    const frames: string[] = [];
    for (let at: number | undefined = id; at !== undefined && frames.length < MAX_FRAMES; at = parents.get(at)) {
      const frame = nodes.get(at)!.callFrame;
      if (frame.functionName !== '(root)') frames.push(frameLabel(frame));
    }
    return frames.join(' ← ');
  };
  const counts = new Map<string, number>();
  let total = 0;
  let time = profile.startTime;
  for (const [i, id] of (profile.samples ?? []).entries()) {
    time += profile.timeDeltas?.[i] ?? 0;
    const at = stoppedAt - (profile.endTime - time) / 1000;
    if (at < from || at > to) continue;
    const stack = stackOf(id);
    counts.set(stack, (counts.get(stack) ?? 0) + 1);
    total++;
  }
  if (!total) return undefined;
  const sorted = [...counts].sort((a, b) => b[1] - a[1]);
  return sorted
    .filter(([, n], i) => i === 0 || (i < MAX_STACKS && n / total >= MIN_SHARE))
    .map(([stack, n]) => `${Math.round((100 * n) / total)} % ${stack}`)
    .join(' ; ');
}

export interface StartupProfileOptions {
  /** Où compter les démarrages sans arrêt. */
  stateFile: string;
  ms?: number;
  log?: (line: string) => void;
}

/** Démarrages de suite sans arrêt (fichier absent ou illisible : aucun). */
function calmLaunches(file: string): number {
  try {
    const calm = (JSON.parse(fs.readFileSync(file, 'utf8')) as { calm?: unknown }).calm;
    return typeof calm === 'number' ? calm : 0;
  } catch {
    return 0;
  }
}

/** Début des lignes de journal : le relevé du démarrage, ou celui d'arrêts répétés ensuite. */
const STARTUP = 'Démarrage'; // i18n-ignore : journal
const REPEATED = 'Arrêts répétés'; // i18n-ignore : journal

/** La session du relevé, ou undefined : V8 l'a refusé. */
function startSampling(log: (line: string) => void, label: string): Session | undefined {
  try {
    const session = new Session();
    session.connect();
    session.post('Profiler.enable');
    session.post('Profiler.setSamplingInterval', { interval: SAMPLE_US });
    session.post('Profiler.start');
    return session;
  } catch (error) {
    log(`${label} : relevé des arrêts impossible (${(error as Error).message}).`); // i18n-ignore : journal
    return undefined;
  }
}

/** Les lignes de journal des arrêts, d'après le relevé qui s'arrête ici. */
function reportStalls(session: Session, stalls: LoopStall[], log: (line: string) => void, label: string): void {
  const stoppedAt = performance.now();
  // La session répond sur ce fil, avant le retour de post.
  session.post('Profiler.stop', (error, result) => {
    if (error) return log(`${label} : relevé des arrêts perdu (${error.message}).`); // i18n-ignore : journal
    for (const stall of stalls) {
      const what = describeStall(result.profile as CpuProfile, stoppedAt, stall.from, stall.to);
      if (what) log(`${label} : arrêt de ${Math.round(stall.late)} ms à ${stall.seconds.toFixed(1)} s : ${what}`); // i18n-ignore : journal
    }
  });
  session.disconnect();
}

/**
 * Suit les arrêts du démarrage, et relève le code en cours tant que les dix derniers démarrages
 * n'ont pas tous été sans arrêt. Rend de quoi clore le suivi avant l'heure (essais).
 */
export function profileStartup(options: StartupProfileOptions): () => void {
  const log = options.log ?? ((line: string) => console.log(line));
  const calm = calmLaunches(options.stateFile);
  const session = calm < CALM_LAUNCHES ? startSampling(log, STARTUP) : undefined;
  const stalls: LoopStall[] = [];
  const stopListening = onLoopStall((stall) => {
    if (stalls.length < MAX_STALLS) stalls.push(stall);
  });
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    stopListening();
    if (session) reportStalls(session, stalls, log, STARTUP);
    const next = stalls.length ? 0 : Math.min(calm + 1, CALM_LAUNCHES);
    if (next === calm) return;
    try {
      writeFileAtomic(options.stateFile, JSON.stringify({ calm: next }));
    } catch (error) {
      log(`Démarrage : compte des démarrages sans arrêt non gardé (${(error as Error).message}).`); // i18n-ignore : journal
    }
  };
  const timer = setTimeout(finish, options.ms ?? STARTUP_PROFILE_MS);
  timer.unref?.();
  return finish;
}

/** Autant d'arrêts en si peu de temps lancent un relevé. */
const REPEATED_STALLS = 3;
const REPEATED_WITHIN_MS = 60_000;
/** Durée d'un relevé, et leur nombre au plus par lancement. */
const REPEATED_PROFILE_MS = 60_000;
const REPEATED_PROFILES = 3;

export interface RepeatedStallsOptions {
  log?: (line: string) => void;
  /** Le relevé du démarrage tourne jusque-là : un seul à la fois. */
  startAfterMs?: number;
  ms?: number;
  phase?: () => string;
}

/** En partie, rien ne s'ajoute au processeur, même un relevé léger. */
const inGame = (phase: string) => phase === 'loading' || phase === 'playing';

/**
 * Après le démarrage : trois arrêts en une minute, hors partie, et le code en cours est relevé pendant
 * la minute suivante. Une partie qui commence clôt le relevé. Rend de quoi tout arrêter (essais).
 */
export function profileRepeatedStalls(options: RepeatedStallsOptions = {}): () => void {
  const log = options.log ?? ((line: string) => console.log(line));
  const phase = options.phase ?? loopPhase;
  const from = performance.now() + (options.startAfterMs ?? STARTUP_PROFILE_MS + 1_000);
  let recent: number[] = [];
  let left = REPEATED_PROFILES;
  let running: { session: Session; stalls: LoopStall[]; timer: NodeJS.Timeout; watch: NodeJS.Timeout } | undefined;
  const finish = () => {
    if (!running) return;
    const { session, stalls, timer, watch } = running;
    running = undefined;
    clearTimeout(timer);
    clearInterval(watch);
    reportStalls(session, stalls, log, REPEATED);
  };
  const stopListening = onLoopStall((stall) => {
    if (running) {
      if (running.stalls.length < MAX_STALLS) running.stalls.push(stall);
      return;
    }
    if (stall.to < from || !left || inGame(phase())) return;
    recent = [...recent.filter((at) => stall.to - at < REPEATED_WITHIN_MS), stall.to];
    if (recent.length < REPEATED_STALLS) return;
    recent = [];
    left--;
    const session = startSampling(log, REPEATED);
    if (!session) return;
    const timer = setTimeout(finish, options.ms ?? REPEATED_PROFILE_MS);
    const watch = setInterval(() => inGame(phase()) && finish(), 1_000);
    timer.unref();
    watch.unref();
    running = { session, stalls: [], timer, watch };
  });
  return () => {
    stopListening();
    finish();
  };
}
