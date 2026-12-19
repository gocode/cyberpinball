// Attente précise d'un fil dédié (relais des boutons du joystick, app/src/zen-relay-worker.ts).
//
// Les minuteries de Node (setInterval, setTimeout) suivent la résolution de la minuterie de Windows : 15,6 ms
// quand rien ne l'a abaissée. Mesuré le 18/12/2026 sur le PinCab (Windows 11 26100) : setInterval(10) tombe à
// 15,4 ms (médiane), et même une demande timeBeginPeriod(1) n'y change rien quand Windows l'ignore (processus
// dont les fenêtres sont masquées, ce qu'est le front-end pendant une partie). Une minuterie attendable de
// haute résolution (CreateWaitableTimerExW, CREATE_WAITABLE_TIMER_HIGH_RESOLUTION) ne dépend pas de cette
// résolution : 1,1 à 1,7 ms pour une attente de 0,5 à 1 ms, avec ou sans la demande, demande ignorée comprise.
//
// Sans elle (Windows avant la 1803), repli sur timeBeginPeriod(1) et une attente de 1 ms ; `precise` le dit.

import * as koffi from 'koffi';

/** CREATE_WAITABLE_TIMER_HIGH_RESOLUTION. */
const HIGH_RESOLUTION = 0x2;
/** TIMER_ALL_ACCESS. */
const TIMER_ALL_ACCESS = 0x1f0003;
const WAIT_OBJECT_0 = 0;
const THREAD_PRIORITY_HIGHEST = 2;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type NativeFn = (...args: any[]) => any;

interface TimerApi {
  CreateWaitableTimerExW: NativeFn;
  SetWaitableTimer: NativeFn;
  WaitForSingleObject: NativeFn;
  CloseHandle: NativeFn;
  SetThreadPriority: NativeFn;
  GetCurrentThread: NativeFn;
  timeBeginPeriod: NativeFn;
}

let api: TimerApi | undefined;

function loadApi(): TimerApi {
  if (api) return api;
  const kernel32 = koffi.load('kernel32.dll');
  const winmm = koffi.load('winmm.dll');
  api = {
    CreateWaitableTimerExW: kernel32.func('void *__stdcall CreateWaitableTimerExW(void *attributes, void *name, uint32_t flags, uint32_t access)'),
    SetWaitableTimer: kernel32.func('bool __stdcall SetWaitableTimer(void *timer, int64_t *due, int32_t period, void *completion, void *argument, bool resume)'),
    WaitForSingleObject: kernel32.func('uint32_t __stdcall WaitForSingleObject(void *handle, uint32_t ms)'),
    CloseHandle: kernel32.func('bool __stdcall CloseHandle(void *handle)'),
    SetThreadPriority: kernel32.func('bool __stdcall SetThreadPriority(void *thread, int priority)'),
    GetCurrentThread: kernel32.func('void *__stdcall GetCurrentThread()'),
    timeBeginPeriod: winmm.func('uint32_t __stdcall timeBeginPeriod(uint32_t period)'),
  };
  return api;
}

export interface FastSleeper {
  /** Bloque le fil appelant pendant environ `ms` (à partir de 0,1), à la précision de la minuterie. */
  sleep(ms: number): void;
  /** Minuterie de haute résolution (indépendante de la résolution de Windows) ; sinon repli à 1 ms. */
  precise: boolean;
  close(): void;
}

/** Attente précise pour le fil qui l'appelle (un sleeper par fil : la minuterie n'est pas partagée). */
export function createFastSleeper(): FastSleeper {
  const w = loadApi();
  const timer = w.CreateWaitableTimerExW(null, null, HIGH_RESOLUTION, TIMER_ALL_ACCESS) as unknown;
  const gate = new Int32Array(new SharedArrayBuffer(4));
  let fallback = !timer;
  if (fallback) w.timeBeginPeriod(1);
  const sleepFallback = (ms: number) => void Atomics.wait(gate, 0, 0, Math.max(1, Math.round(ms)));
  return {
    precise: !fallback,
    sleep(ms) {
      if (fallback) return sleepFallback(ms);
      // Délai relatif : valeur négative, en pas de 100 ns.
      w.SetWaitableTimer(timer, [-Math.max(1, Math.round(ms * 10_000))], 0, null, null, false);
      // La minuterie se déclenche dans la milliseconde ; la borne de 100 ms ne sert qu'à ne jamais bloquer.
      if ((w.WaitForSingleObject(timer, 100) as number) !== WAIT_OBJECT_0) fallback = true;
    },
    close() {
      if (timer) w.CloseHandle(timer);
    },
  };
}

/** Passe le fil appelant en priorité « haute » : une lecture de bouton ne doit pas attendre derrière le jeu. */
export function raiseThreadPriority(): boolean {
  const w = loadApi();
  return Boolean(w.SetThreadPriority(w.GetCurrentThread(), THREAD_PRIORITY_HIGHEST));
}
