// Jeux (04/12/2026) : lancer un jeu externe sur l'écran voulu, lui rendre les boutons de la borne, et
// revenir au front-end quoi qu'il arrive. Fermer : demande polie à ses fenêtres, puis arrêt forcé de son
// processus (et de ceux qu'il a lancés) par son PID ; la partie se termine même si rien ne répond.
//
// Les boutons deviennent des touches du clavier (SendInput, comme pour les jeux de Zen, zen-keys.ts) :
// aucun pilote. Un appui ne part que vers le jeu au premier plan ; un relâchement suit toujours son appui.
// Hors écran, aucune touche n'est envoyée ni lue (Windows les confondrait avec celles du vrai bureau) et
// aucun programme n'est démarré : un jeu fictif « tourne » jusqu'à sa fermeture.
//
// Sans electron : les essais chargent ce module tel quel, avec un faux système.

import { spawn, type ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';
import * as fs from 'node:fs';
import {
  buttonKeys,
  GAME_BUTTONS,
  exeRequiresAdmin,
  GAME_EXIT_HOLD_MS,
  isElevationRefusal,
  offscreenMode,
  windowsVk,
  ZenKeyPresser,
  type ButtonsSource,
  type GameBindings,
  stickDirections,
  type GameButton,
  type GameLaunch,
  type PadBindings,
  type PadDevice,
  type ScreenRect,
} from '@cyberpinball/core';
import { joinBindings } from './jeux-manette';
import { bringToFront, closeWindow, foregroundWindow, keysDown, setKeyDown, setWindowBounds, stripWindowFrame, visibleWindowsOf, type WindowInfo } from '@cyberpinball/win-displays';

/** Temps laissé au jeu pour montrer une fenêtre. */
export const GAME_FIND_MS = 30_000;
/** Après la demande de fermeture, avant l'arrêt forcé. */
export const GAME_CLOSE_GRACE_MS = 6_000;
/** Après l'arrêt forcé, la partie est tenue pour finie même si le processus s'accroche. */
export const GAME_KILL_GRACE_MS = 5_000;
/** Un jeu qui se ferme de lui-même avant ce temps, en échec, n'a pas démarré. */
export const GAME_QUICK_EXIT_MS = 5_000;
/** Frappe envoyée pour un appui bref sur Exit. */
const TAP_MS = 80;
/** Après avoir lâché une touche, ce temps où le sondage ne la croit pas (Windows ne l'a pas encore oubliée). */
const ECHO_QUIET_MS = 60;
const POLL_MS = 15;
/** Les manettes branchées se relisent à ce rythme : une manette sans fil s'allume en cours de partie. */
const PADS_MS = 1_000;

export interface GameSystem {
  start(launch: GameLaunch): ChildProcess;
  /** Fenêtres visibles du jeu. */
  windows(pid: number): WindowInfo[];
  foregroundPid(): number | undefined;
  /** Sans bordure, posée sur `at` (pixels physiques du bureau). */
  place(window: WindowInfo, at: ScreenRect): void;
  front(window: WindowInfo): void;
  close(window: WindowInfo): void;
  /** Arrêt forcé du processus `pid` et de ceux qu'il a lancés. */
  kill(pid: number): void;
  /** Enfonce ou relâche une touche (code de touche virtuelle). */
  key(vk: number, down: boolean): void;
  keysDown(vks: readonly number[]): number[];
  watchJoystick(listener: (code: string, down: boolean) => void): () => void;
  /** Manettes et joysticks branchés ; undefined : illisibles (pas de SDL). Absent : hors écran, aucun. */
  pads?(): readonly PadDevice[] | undefined;
  /** Position des axes, de -1 à 1. */
  axes?(): readonly { device: string; values: readonly number[] }[];
}

/** Faux identifiants des jeux fictifs : aucun vrai processus n'est jamais visé avec. */
const SIMULATED_PID = 4_000_000_000;

/** Des jeux fictifs (essais hors écran) : une « fenêtre » aussitôt, fermée à la demande, rien de réel. */
function simulatedGames(): Pick<GameSystem, 'start' | 'windows' | 'foregroundPid' | 'place' | 'front' | 'close' | 'kill'> {
  let seq = 0;
  const running = new Map<number, { child: ChildProcess; window: WindowInfo }>();
  const end = (pid: number, code: number) => {
    const game = running.get(pid);
    if (!game) return;
    running.delete(pid);
    setImmediate(() => game.child.emit('exit', code, null));
  };
  return {
    start: () => {
      const pid = SIMULATED_PID + ++seq;
      const child = Object.assign(new EventEmitter(), { pid, kill: () => (end(pid, 1), true) }) as unknown as ChildProcess;
      const window: WindowInfo = { hwnd: undefined, handle: BigInt(pid), pid, threadId: 0, title: '', className: '', visible: true, minimized: false, topmost: false, framed: true, rect: { x: 0, y: 0, width: 640, height: 480 } };
      running.set(pid, { child, window });
      return child;
    },
    windows: (pid) => {
      const game = running.get(pid);
      return game ? [game.window] : [];
    },
    foregroundPid: () => [...running.keys()].at(-1),
    place: (window, at) => {
      window.rect = { ...at };
      window.framed = false;
    },
    front: () => undefined,
    close: (window) => end(window.pid, 0),
    kill: (pid) => end(pid, 1),
  };
}

export function windowsGameSystem(env: NodeJS.ProcessEnv = process.env): GameSystem {
  const hidden = offscreenMode(env);
  // Chargé à l'usage : les essais, sans Electron, passent leur propre système.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const joysticks = () => require('./joystick-input') as typeof import('./joystick-input');
  const real: GameSystem = {
    // Le jeu est un programme à voir : sa fenêtre n'est pas cachée.
    start: (launch) => spawn(launch.exe, launch.args, { cwd: launch.cwd, env: { ...process.env, ...launch.env }, stdio: 'ignore' }), // fenêtre voulue
    windows: (pid) => visibleWindowsOf(pid),
    foregroundPid: () => foregroundWindow()?.pid,
    place: (window, at) => {
      stripWindowFrame(window);
      setWindowBounds(window, at);
    },
    front: (window) => void bringToFront(window),
    close: (window) => closeWindow(window),
    kill: (pid) => void spawn('taskkill.exe', ['/T', '/F', '/PID', String(pid)], { stdio: 'ignore', windowsHide: true }).once('error', () => undefined),
    key: (vk, down) => void (hidden || setKeyDown(vk, down)),
    keysDown: (vks) => (hidden ? [] : keysDown(vks)),
    watchJoystick: (listener) => (hidden ? () => undefined : joysticks().watchJoystickButtons(listener)),
    ...(hidden
      ? {}
      : {
          pads: () => {
            joysticks().joystickAxes(); // ouvre le lecteur s'il ne l'est pas
            const status = joysticks().joystickStatus();
            return status.state === 'ready' ? status.devices : undefined;
          },
          axes: () => joysticks().joystickAxes(),
        }),
  };
  return hidden ? { ...real, ...simulatedGames() } : real;
}

// ---------------------------------------------------------------------------
// Boutons de la borne

export interface GameButtonsInput {
  source: ButtonsSource;
  bindings: GameBindings;
  /** Les manettes traduites dans ce jeu (jeux-manette.ts, padReader) ; absent : aucune. */
  pads?(): PadBindings;
  system: Pick<GameSystem, 'key' | 'keysDown' | 'watchJoystick' | 'axes'>;
  gameHasFocus(): boolean;
  /** Exit tenu : fermer le jeu. */
  quit(): void;
  /** Un bouton appuyé : vrai s'il est pris ailleurs (un téléphone à accepter), le jeu ne le reçoit pas. */
  intercept?(button: GameButton | undefined, code: string): boolean;
  /** Tout geste sur un bouton (l'écran assombri se rallume). */
  activity?(): void;
  log?(line: string): void;
  now?(): number;
  pollMs?: number;
}

const STICK_SIDES = ['left', 'right', 'up', 'down'] as const;

/**
 * Rend au jeu les boutons de la borne sous forme de touches, tenues tant que le bouton l'est. Exit tenu
 * GAME_EXIT_HOLD_MS ferme le jeu, même s'il n'a plus le premier plan. Rend de quoi arrêter, qui relâche
 * tout ce qui est encore enfoncé.
 */
export function watchGameButtons(input: GameButtonsInput): () => void {
  const now = input.now ?? Date.now;
  const { bindings, system } = input;
  const cabinet = buttonKeys(input.source?.buttons);
  const buttonOf = new Map<string, GameButton>();
  for (const button of GAME_BUTTONS) {
    const code = cabinet[button];
    if (code && !buttonOf.has(code)) buttonOf.set(code, button);
  }
  let pads = input.pads?.();
  /** Bouton → touches ; le presseur garde cette table, changée sur place quand une manette se branche. */
  const keysOf = joinBindings(bindings, pads);
  const presser = new ZenKeyPresser(keysOf);
  const polled = [...new Set([...buttonOf.keys(), ...bindings.keyboard.keys()])].flatMap((code) => {
    const vk = code.startsWith('SDLJoy_') ? undefined : windowsVk(code);
    return vk === undefined ? [] : [{ code, vk }];
  });
  /** Touches que ce module tient dans le jeu, et jusqu'à quand une touche lâchée n'est pas crue. */
  const injected = new Set<number>();
  const quiet = new Map<number, number>();
  const held = new Set<string>();
  const taken = new Set<string>();
  let exitTimer: ReturnType<typeof setTimeout> | undefined;
  let tapTimer: ReturnType<typeof setTimeout> | undefined;
  let tapped: number | undefined;
  let exitFired = false;
  let sent = 0;
  let kept = 0;
  let stopped = false;

  function send(key: string, down: boolean): void {
    const vk = windowsVk(key);
    if (vk === undefined) return;
    if (down) injected.add(vk);
    else {
      injected.delete(vk);
      quiet.set(vk, now() + ECHO_QUIET_MS);
    }
    system.key(vk, down);
  }

  function endTap(): void {
    clearTimeout(tapTimer);
    if (tapped === undefined) return;
    const vk = tapped;
    tapped = undefined;
    injected.delete(vk);
    quiet.set(vk, now() + ECHO_QUIET_MS);
    system.key(vk, false);
  }

  function tap(key: string): void {
    const vk = windowsVk(key);
    if (vk === undefined) return;
    endTap();
    tapped = vk;
    injected.add(vk);
    system.key(vk, true);
    tapTimer = setTimeout(endTap, TAP_MS);
  }

  function change(code: string, down: boolean): void {
    if (stopped || down === held.has(code)) return;
    input.activity?.();
    if (down) held.add(code);
    else held.delete(code);
    const button = buttonOf.get(code);
    if (down && input.intercept?.(button, code)) {
      taken.add(code);
      return;
    }
    if (!down && taken.delete(code)) return;
    if (code === bindings.exit.code) {
      if (down) {
        exitFired = false;
        exitTimer = setTimeout(() => {
          exitFired = true;
          input.quit();
        }, GAME_EXIT_HOLD_MS);
        return;
      }
      clearTimeout(exitTimer);
      if (!exitFired && bindings.exit.key && input.gameHasFocus()) tap(bindings.exit.key);
      return;
    }
    if (down) {
      if (!keysOf.has(code)) return;
      if (!input.gameHasFocus()) {
        kept++;
        return;
      }
      sent++;
    }
    for (const k of presser.press(code, down)) send(k.key, k.down);
  }

  const timer = polled.length
    ? setInterval(() => {
        let down: Set<number>;
        try {
          down = new Set(system.keysDown(polled.map((p) => p.vk)));
        } catch {
          return; // API de Windows indisponible
        }
        for (const { code, vk } of polled) {
          // Une touche que le module envoie lui-même (Start envoie Échap, qui est Exit sur la borne) n'est pas un bouton.
          if (injected.has(vk) || now() < (quiet.get(vk) ?? 0)) continue;
          change(code, down.has(vk));
        }
      }, input.pollMs ?? POLL_MS)
    : undefined;
  const joystickWanted = input.pads !== undefined || [...buttonOf.keys(), ...bindings.joystick.keys()].some((code) => code.startsWith('SDLJoy_'));
  const stopJoystick = joystickWanted ? system.watchJoystick((code, down) => (buttonOf.has(code) || keysOf.has(code) || held.has(code)) && change(code, down)) : undefined;

  /** Une manette s'est branchée, éteinte, ou a changé de rang : ce qu'elle tenait est lâché. */
  function refreshPads(): void {
    const next = input.pads!();
    const gone = [...(pads?.joystick.keys() ?? [])].filter((code) => !next.joystick.has(code));
    for (const code of gone) change(code, false);
    pads = next;
    const all = joinBindings(bindings, pads);
    for (const code of [...keysOf.keys()]) if (!all.has(code)) keysOf.delete(code);
    for (const [code, keys] of all) keysOf.set(code, keys);
  }

  function readSticks(): void {
    if (!pads?.sticks.length || !system.axes) return;
    const axes = new Map(system.axes().map((a) => [a.device, a.values]));
    for (const stick of pads.sticks) {
      const values = axes.get(stick.device);
      const before = new Set(STICK_SIDES.filter((side) => held.has(stick.codes[side])));
      const on = values ? stickDirections(values[stick.x] ?? 0, values[stick.y] ?? 0, before) : new Set<string>();
      for (const side of STICK_SIDES) change(stick.codes[side], on.has(side));
    }
  }

  let padsRead = now();
  const padTimer = input.pads
    ? setInterval(() => {
        if (now() - padsRead >= PADS_MS) {
          padsRead = now();
          refreshPads();
        }
        readSticks();
      }, input.pollMs ?? POLL_MS)
    : undefined;

  return () => {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    clearInterval(padTimer);
    clearTimeout(exitTimer);
    stopJoystick?.();
    endTap();
    for (const key of presser.releaseAll()) send(key, false);
    input.log?.(`Jeux : ${sent} appui(s) de bouton envoyé(s) au jeu, ${kept} gardé(s) (jeu pas au premier plan).`); // i18n-ignore : journal
  };
}

// ---------------------------------------------------------------------------
// Le jeu lui-même

export type GameEndReason =
  /** Le jeu s'est fermé de lui-même. */
  | 'fini'
  /** Fermé à la demande. */
  | 'quitte'
  /** Il demande les droits d'administrateur : jamais lancé avec. */
  | 'admin'
  /** Programme introuvable. */
  | 'absent'
  /** Il n'a pas démarré. */
  | 'echec'
  /** Il n'a pas voulu se fermer, même de force. */
  | 'bloque';

export interface GameEnd {
  reason: GameEndReason;
  detail?: string;
}

export interface GameSession {
  readonly pid: number | undefined;
  /** Fenêtre trouvée et posée sur l'écran voulu. */
  readonly shown: Promise<boolean>;
  /** Toujours tenue : le front-end revient à sa résolution. */
  readonly done: Promise<GameEnd>;
  readonly closing: boolean;
  hasFocus(): boolean;
  front(): void;
  /** Fermer : poliment, puis de force après GAME_CLOSE_GRACE_MS. */
  quit(): void;
  /** Arrêt immédiat (Cyber Pinball se ferme). */
  kill(): void;
}

export interface GameStartOptions {
  system: GameSystem;
  log?: (line: string) => void;
  /** Le jeu gère lui-même ses écrans : ses fenêtres restent où il les met (il est seulement passé au premier plan). */
  keepWindows?: boolean;
  /** Essais : délais raccourcis. */
  timing?: Partial<{ findMs: number; findEveryMs: number; replaceAtMs: readonly number[]; closeGraceMs: number; killGraceMs: number; quickExitMs: number }>;
}

const area = (w: WindowInfo) => Math.max(0, w.rect.width) * Math.max(0, w.rect.height);
const largest = (windows: readonly WindowInfo[]) => windows.filter((w) => !w.minimized && area(w) >= 200 * 150).sort((a, b) => area(b) - area(a))[0];

function ended(reason: GameEndReason, detail?: string): GameSession {
  return {
    pid: undefined,
    shown: Promise.resolve(false),
    done: Promise.resolve({ reason, ...(detail ? { detail } : {}) }),
    closing: false,
    hasFocus: () => false,
    front: () => undefined,
    quit: () => undefined,
    kill: () => undefined,
  };
}

function refusal(error: unknown): GameSession {
  const code = (error as NodeJS.ErrnoException).code;
  // ERROR_ELEVATION_REQUIRED arrive en EACCES : jamais d'élévation demandée, le jeu n'est pas lancé (droits-admin.ts).
  return ended(isElevationRefusal(error) ? 'admin' : code === 'ENOENT' ? 'absent' : 'echec', (error as Error).message);
}

export function startGame(launch: GameLaunch, at: ScreenRect, opts: GameStartOptions): GameSession {
  const { system } = opts;
  const log = opts.log ?? (() => undefined);
  const timing = { findMs: GAME_FIND_MS, findEveryMs: 200, replaceAtMs: [2000, 6000] as readonly number[], closeGraceMs: GAME_CLOSE_GRACE_MS, killGraceMs: GAME_KILL_GRACE_MS, quickExitMs: GAME_QUICK_EXIT_MS, ...opts.timing };
  if (!fs.existsSync(launch.exe)) return ended('absent', launch.exe);
  if (exeRequiresAdmin(launch.exe)) return ended('admin', launch.exe);
  let child: ChildProcess;
  try {
    if (launch.saves) fs.mkdirSync(launch.saves, { recursive: true });
    child = system.start(launch);
  } catch (error) {
    return refusal(error);
  }
  const started = Date.now();
  const pid = child.pid;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const later = (ms: number, what: () => void) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      what();
    }, ms);
    timers.add(timer);
  };
  let over = false;
  let closing = false;
  let window: WindowInfo | undefined;
  let settle!: (end: GameEnd) => void;
  let settleShown!: (shown: boolean) => void;
  const shown = new Promise<boolean>((r) => (settleShown = r));
  const done = new Promise<GameEnd>((r) => (settle = r));
  const finish = (end: GameEnd) => {
    if (over) return;
    over = true;
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    settleShown(false);
    log(`Jeux : partie terminée (${end.reason}${end.detail ? `, ${end.detail}` : ''})`); // i18n-ignore : journal
    settle(end);
  };
  child.once('error', (error) => {
    const refused = refusal(error);
    void refused.done.then(finish);
  });
  child.once('exit', (code, signal) => {
    const quick = Date.now() - started < timing.quickExitMs && !window;
    finish(closing ? { reason: 'quitte' } : quick && (code !== 0 || signal) ? { reason: 'echec', detail: `code ${code ?? signal}` } : { reason: 'fini' });
  });
  log(`Jeux : ${launch.exe} lancé (PID ${pid ?? '?'}) pour ${Math.round(at.width)} × ${Math.round(at.height)} en ${Math.round(at.x)}, ${Math.round(at.y)}`); // i18n-ignore : journal

  /** La plus grande fenêtre du jeu, posée sur l'écran voulu. */
  const place = (): boolean => {
    if (over || closing || pid === undefined) return false;
    const found = largest(system.windows(pid));
    if (!found) return false;
    const fresh = found.handle !== window?.handle;
    window = found;
    const r = found.rect;
    const off = Math.abs(r.x - at.x) > 2 || Math.abs(r.y - at.y) > 2 || Math.abs(r.width - at.width) > 2 || Math.abs(r.height - at.height) > 2;
    if (!opts.keepWindows && (off || found.framed)) system.place(found, at);
    if (fresh) system.front(found);
    return true;
  };
  const search = () => {
    if (place()) {
      settleShown(true);
      // Un jeu refait souvent sa fenêtre ou la recentre en démarrant : on repasse.
      for (const ms of timing.replaceAtMs) later(ms, () => void place());
      return;
    }
    if (Date.now() - started >= timing.findMs) {
      log('Jeux : aucune fenêtre du jeu trouvée'); // i18n-ignore : journal
      settleShown(false);
      return;
    }
    later(timing.findEveryMs, search);
  };
  later(timing.findEveryMs, search);

  const force = (): void => {
    if (over) return;
    log(`Jeux : arrêt forcé du processus ${pid ?? '?'}`); // i18n-ignore : journal
    if (pid !== undefined) system.kill(pid);
    later(timing.killGraceMs, () => {
      if (over) return;
      child.kill();
      later(timing.killGraceMs, () => finish({ reason: 'bloque' }));
    });
  };

  return {
    pid,
    shown,
    done,
    get closing() {
      return closing;
    },
    hasFocus: () => !over && pid !== undefined && system.foregroundPid() === pid,
    front: () => {
      if (!over && window) system.front(window);
    },
    quit: () => {
      if (over || closing) return;
      closing = true;
      const open = pid === undefined ? [] : system.windows(pid);
      for (const w of open) system.close(w);
      if (!open.length) force();
      else later(timing.closeGraceMs, force);
    },
    kill: () => {
      if (over) return;
      closing = true;
      if (pid !== undefined) system.kill(pid);
      else child.kill();
    },
  };
}
