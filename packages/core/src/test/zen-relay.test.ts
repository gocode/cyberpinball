// Relais des boutons en fil dédié (app/src/zen-relay*.ts) : Future Pinball et les jeux de Zen ne lisent que le
// clavier ; les boutons du joystick leur sont rejoués en touches. Mesuré le 18/12/2026 sur le PinCab (Windows 11) :
// le sondage du processus principal, setInterval(10), tombait à 15,4 ms quand Windows ignore la demande de
// résolution (fenêtres du front-end masquées pendant une partie) ; le flip partait de 7 ms (moyenne) à 15 ms
// (pire cas) après l'appui. Invariants fixés ici : la lecture du relais ne dort jamais plus de 2 ms et n'utilise
// aucune minuterie de Node ; le journal de chaque partie donne le délai mesuré (médiane et 99e centile) ; un fil
// qui ne démarre pas ou tombe rend la main au relais du processus principal, touches relâchées.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { bamMenuButtons, futurePinballJoystickKeys, type CabinetButtons } from '../index';
import { REPO_ROOT } from './i18n-scan';

const JOY = (n: number) => `SDLJoy_03000000091200006ae8000000000000_1;${n}`;
const DEVICE = 'SDLJoy_03000000091200006ae8000000000000_1';
const PINSCAPE = {
  buttons: { leftFlipper: JOY(5), rightFlipper: JOY(4), start: JOY(12), exit: JOY(8), credit: JOY(1), plunger: JOY(9), rightMagna: JOY(6), leftMagna: JOY(7), pause: JOY(13), coinDoor: JOY(10), volumeUp: JOY(11) },
  navigation: { previous: JOY(5), next: JOY(4), confirm: JOY(6), back: JOY(7) },
} as unknown as { buttons: CabinetButtons; navigation: Record<string, string> };
const MENU_VK = 192;

const app = (name: string) => path.join(REPO_ROOT, 'app', 'dist', name);
const source = (name: string) => fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', name), 'utf8');

interface Summary {
  count: number;
  medianMs: number;
  p99Ms: number;
  maxMs: number;
}
interface StatsModule {
  DelayStats: new () => { add(ms: number): void; count: number; summary(): Summary | undefined };
  formatDelay(summary: Summary): string;
}
interface Config {
  source: unknown;
  game?: string;
  other?: { name: string; keys: Map<string, string[]>; bam?: { buttons: ReturnType<typeof bamMenuButtons>; vk: number } };
}
interface LoopEnv {
  reader: { poll(): Array<{ device: string; button: number; down: boolean }> };
  sleep(ms: number): void;
  now(): number;
  stopped(): boolean;
  windows: { foregroundPid(): number | undefined; key(vk: number, down: boolean): void };
  gamePid(): number | undefined;
  where: string;
  report(error: unknown): void;
  started?(info: { idle: boolean }): void;
}
interface LoopModule {
  RELAY_POLL_MS: number;
  runRelayLoop(config: Config, env: LoopEnv): void;
}
interface Thread {
  on(event: string, listener: (...args: never[]) => void): void;
  terminate(): unknown;
}
interface Host {
  sdlLibrary(): string | undefined;
  startThread(data: { dll: string; config: Config; box: SharedArrayBuffer }): Thread;
  release(vk: number): void;
}
interface RelayModule {
  READY_TIMEOUT_MS: number;
  STOP_TIMEOUT_MS: number;
  startZenRelay(config: Config, gamePid: () => number | undefined, fallback: () => () => void, host: Host): () => void;
}

const stats = () => require(app('relay-stats.js')) as StatsModule;
const loop = () => require(app('zen-relay-loop.js')) as LoopModule;
const relay = () => require(app('zen-relay.js')) as RelayModule;

function fpConfig(): Config {
  const keys = futurePinballJoystickKeys(PINSCAPE, () => undefined);
  return { source: PINSCAPE, other: { name: 'Future Pinball', keys, bam: { buttons: bamMenuButtons(PINSCAPE), vk: MENU_VK } } };
}

test('délais : médiane, 99e centile et maximum d\'un histogramme, au pas de 0,02 ms', () => {
  const { DelayStats, formatDelay } = stats();
  const s = new DelayStats();
  assert.equal(s.summary(), undefined, 'rien de mesuré : pas de ligne de journal');
  for (let i = 0; i < 99; i++) s.add(1.0);
  s.add(14.0);
  const sum = s.summary()!;
  assert.equal(sum.count, 100);
  assert.ok(Math.abs(sum.medianMs - 1.0) <= 0.02, `médiane ${sum.medianMs}`);
  assert.ok(Math.abs(sum.p99Ms - 1.0) <= 0.02, `99e centile ${sum.p99Ms}`);
  assert.equal(sum.maxMs, 14);
  s.add(NaN);
  s.add(-1);
  assert.equal(s.count, 100, 'une mesure absurde n\'est pas comptée');
  s.add(500);
  assert.equal(s.summary()!.maxMs, 500, 'le maximum reste exact au-delà de la dernière case');
  assert.equal(formatDelay({ count: 3, medianMs: 1.1, p99Ms: 1.52, maxMs: 14.04 }), '1,10 ms (médiane), 1,52 ms (99e centile), 14,0 ms au plus');
});

test('la lecture du relais ne dort jamais plus de 2 ms : plus lent, il ne vaut plus le sondage de 10 ms qu\'il remplace', () => {
  assert.ok(loop().RELAY_POLL_MS > 0 && loop().RELAY_POLL_MS <= 2, `RELAY_POLL_MS = ${loop().RELAY_POLL_MS}`);
});

test('la boucle du relais n\'a aucune minuterie de Node : ni setInterval ni setTimeout dans le chemin du bouton à la touche', () => {
  for (const name of ['zen-relay-loop.ts', 'zen-relay-worker.ts']) {
    const code = source(name).replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(code, /\bsetInterval\b|\bsetTimeout\b|\bsetImmediate\b/, `${name} : une minuterie de Node suit la résolution de Windows (15,4 ms)`);
  }
  const keys = source('zen-keys.ts');
  assert.match(keys, /system\.after \?\? /, 'les relâchements différés passent par le système du relais');
  assert.match(source('zen-relay-worker.ts'), /createFastSleeper/, 'attente de haute résolution');
});

test('sans système donné, la partie réelle passe par le fil ; le sondage du processus principal n\'est qu\'un repli', () => {
  const keys = source('zen-keys.ts');
  assert.match(keys, /require\('\.\/zen-relay'\)[\s\S]{0,200}startZenRelay\(/);
  assert.match(keys, /startZenRelay\(\{ source, game, other \}, gamePid, \(\) => bridgeZenKeysIn\(source, gamePid, realSystem, game, other\)\)/);
  const frontend = source('frontend.ts');
  assert.doesNotMatch(frontend, /bridgeZenKeys\([^)]*realSystem/, 'frontend.ts ne choisit pas le système : il n\'en passe aucun');
});

test('ce que le fil reçoit se clone (postMessage) : boutons, touches, menu de BAM', () => {
  const copy = structuredClone({ dll: 'SDL364.dll', config: fpConfig(), box: new SharedArrayBuffer(8) });
  assert.equal(copy.config.other!.name, 'Future Pinball');
  assert.ok(copy.config.other!.keys instanceof Map && copy.config.other!.keys.size > 0);
  assert.equal(copy.config.other!.bam!.vk, MENU_VK);
});

test('le fil est enregistré parmi les scripts regroupés à part (le paquet le livre)', () => {
  const text = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'paquet-application.mjs'), 'utf8');
  assert.match(text, /SEPARATE_SCRIPTS = \[[^\]]*'zen-relay-worker\.js'/);
  assert.match(source('zen-relay.ts'), /path\.join\(__dirname, 'zen-relay-worker\.js'\)/);
});

test('boucle : appui lu, touche envoyée, relâchement ; menu de BAM aux deux MagnaSave ; arrêt propre avec délais au journal', (t) => {
  const logs: string[] = [];
  t.mock.method(console, 'log', (...a: unknown[]) => void logs.push(a.join(' ')));
  const { RELAY_POLL_MS, runRelayLoop } = loop();
  let clock = 0;
  const sleeps: number[] = [];
  const out: string[] = [];
  const script = new Map<number, Array<{ device: string; button: number; down: boolean }>>([
    [3, [{ device: DEVICE, button: 5, down: true }]],
    [10, [{ device: DEVICE, button: 5, down: false }]],
    [20, [{ device: DEVICE, button: 7, down: true }]],
    [21, [{ device: DEVICE, button: 6, down: true }]],
  ]);
  let step = 0;
  runRelayLoop(fpConfig(), {
    reader: { poll: () => script.get(step) ?? [] },
    sleep: (ms) => {
      sleeps.push(ms);
      clock += 1.2;
      step++;
    },
    now: () => clock,
    stopped: () => step >= 120,
    windows: { foregroundPid: () => 42, key: (vk, down) => void out.push(`${vk}${down ? '↓' : '↑'}`) },
    gamePid: () => 42,
    where: 'en fil dédié (essai)',
    report: (e) => assert.fail(String(e)),
  });
  assert.ok(sleeps.length >= 100 && sleeps.every((ms) => ms === RELAY_POLL_MS), 'chaque lecture est suivie de la même attente courte');
  assert.equal(out[0]!.slice(-1), '↓', 'le flipper enfoncé part dès sa lecture');
  assert.equal(out[1]!.slice(-1), '↑', 'et son relâchement');
  assert.ok(out.includes(`${MENU_VK}↓`) && out.includes(`${MENU_VK}↑`), 'les deux MagnaSave : la touche du menu de BAM, enfoncée puis relâchée par la boucle');
  const line = logs.find((l) => /relais des boutons en fil dédié \(essai\)/.test(l));
  assert.ok(line, `le journal donne où le relais tourne : ${logs.join(' | ')}`);
  assert.match(line!, /lecture espacée de 1,(19|20) ms \(médiane\), 1,(19|20) ms \(99e centile\)/, 'écart mesuré entre deux lectures');
  assert.match(line!, /touche envoyée \d[\d,]* ms \(médiane\), \d[\d,]* ms \(99e centile\), \d[\d,]* ms au plus après la lecture de l'appui \(\d+ appui\(s\) mesuré\(s\)\)/);
});

test('boucle : une erreur de lecture est signalée, le relais continue ; rien à lire (aucun bouton relayé) : la boucle ne tourne pas', (t) => {
  t.mock.method(console, 'log', () => undefined);
  const { runRelayLoop } = loop();
  let calls = 0;
  const errors: string[] = [];
  let step = 0;
  runRelayLoop(fpConfig(), {
    reader: {
      poll: () => {
        if (calls++ === 1) throw new Error('SDL a perdu le joystick');
        return [];
      },
    },
    sleep: () => void step++,
    now: () => step,
    stopped: () => step >= 5,
    windows: { foregroundPid: () => 42, key: () => undefined },
    gamePid: () => 42,
    where: 'x',
    report: (e) => errors.push((e as Error).message),
  });
  assert.deepEqual(errors, ['SDL a perdu le joystick']);
  assert.equal(calls, 5, 'la boucle a continué après l\'erreur');
  let idle: boolean | undefined;
  runRelayLoop({ source: { buttons: {}, navigation: {} }, other: { name: 'Future Pinball', keys: new Map() } } as unknown as Config, {
    reader: { poll: () => assert.fail('rien à lire') },
    sleep: () => assert.fail('rien à attendre'),
    now: () => 0,
    stopped: () => false,
    windows: { foregroundPid: () => 42, key: () => undefined },
    gamePid: () => 42,
    where: 'x',
    report: () => undefined,
    started: (info) => void (idle = info.idle),
  });
  assert.equal(idle, true);
});

test('journal du relais du processus principal : la cadence de son sondage et le délai de chaque touche', (t) => {
  const logs: string[] = [];
  t.mock.method(console, 'log', (...a: unknown[]) => void logs.push(a.join(' ')));
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const zen = require(app('zen-keys.js')) as { bridgeZenKeysIn(...args: unknown[]): () => void };
  let listener: ((code: string, down: boolean) => void) | undefined;
  let clock = 0;
  const system = {
    foregroundPid: () => 42,
    key: () => void (clock += 0.1),
    watch: (l: typeof listener) => ((listener = l), () => undefined),
    now: () => clock,
    readCadence: () => ({ where: 'dans le processus principal', summary: { count: 200, medianMs: 15.4, p99Ms: 16.2, maxMs: 31 } }),
  };
  const stop = zen.bridgeZenKeysIn(PINSCAPE, () => 42, system, undefined, fpConfig().other);
  listener!(JOY(5), true);
  listener!(JOY(5), false);
  stop();
  const line = logs.find((l) => /relais des boutons dans le processus principal/.test(l));
  assert.ok(line, logs.join(' | '));
  assert.match(line!, /lecture espacée de 15,4 ms \(médiane\), 16,2 ms \(99e centile\), 31,0 ms au plus/);
  assert.match(line!, /touche envoyée 0,\d+ ms \(médiane\)/);
  assert.match(line!, /\(1 appui\(s\) mesuré\(s\)\)/);
});

// --- Côté processus principal : démarrage, repli, arrêt ---

function fakeThread() {
  const handlers: Record<string, Array<(...args: never[]) => void>> = {};
  const thread: Thread & { emit(event: string, ...args: unknown[]): void; terminated: number } = {
    terminated: 0,
    on: (event, listener) => void (handlers[event] ??= []).push(listener),
    terminate() {
      thread.terminated++;
      return Promise.resolve(0);
    },
    emit: (event, ...args) => void (handlers[event] ?? []).forEach((h) => (h as (...a: unknown[]) => void)(...args)),
  };
  return thread;
}

function relayHost(overrides: Partial<Host> = {}) {
  const released: number[] = [];
  const data: Array<{ dll: string; box: SharedArrayBuffer }> = [];
  const thread = fakeThread();
  const host: Host = {
    sdlLibrary: () => 'C:/SDL364.dll',
    startThread: (d) => (data.push(d), thread),
    release: (vk) => void released.push(vk),
    ...overrides,
  };
  return { host, thread, released, data };
}

test('démarrage : le fil reçoit la bibliothèque SDL et le pid du jeu ; prêt, aucun repli ; l\'arrêt lève le drapeau d\'arrêt', (t) => {
  t.mock.method(console, 'log', () => undefined);
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const { startZenRelay } = relay();
  const { host, thread, released, data } = relayHost();
  let fallbacks = 0;
  const pid = { value: undefined as number | undefined };
  const stop = startZenRelay(fpConfig(), () => pid.value, () => (fallbacks++, () => undefined), host);
  assert.equal(data[0]!.dll, 'C:/SDL364.dll');
  const box = new Int32Array(data[0]!.box);
  assert.equal(box[0], 0, 'pas de jeu encore');
  pid.value = 4242;
  t.mock.timers.tick(60);
  assert.equal(box[0], 4242, 'le pid du jeu est recopié dans le fil en moins de 50 ms');
  thread.emit('message', { type: 'ready', precise: true });
  t.mock.timers.tick(10_000);
  assert.equal(fallbacks, 0, 'un fil prêt n\'est pas remplacé');
  assert.equal(box[1], 0);
  stop();
  assert.equal(box[1], 1, 'arrêt demandé au fil');
  thread.emit('exit');
  t.mock.timers.tick(10_000);
  assert.equal(thread.terminated, 0, 'sorti de lui-même : rien à couper');
  assert.deepEqual(released, []);
});

test('arrêt : un fil qui ne sort pas est coupé après STOP_TIMEOUT_MS, ses touches relâchées', (t) => {
  t.mock.method(console, 'log', () => undefined);
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const { startZenRelay, STOP_TIMEOUT_MS } = relay();
  const { host, thread, released } = relayHost();
  const stop = startZenRelay(fpConfig(), () => 1, () => () => undefined, host);
  thread.emit('message', { type: 'ready', precise: true });
  stop();
  t.mock.timers.tick(STOP_TIMEOUT_MS - 1);
  assert.equal(thread.terminated, 0);
  t.mock.timers.tick(2);
  assert.equal(thread.terminated, 1);
  assert.ok(released.length > 0, 'les touches du relais sont relâchées par précaution');
});

test('repli : fil absent, SDL introuvable, échec au démarrage, retard au démarrage, chute en route : le relais du processus principal prend la suite, une fois', (t) => {
  const logs: string[] = [];
  t.mock.method(console, 'log', (...a: unknown[]) => void logs.push(a.join(' ')));
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const { startZenRelay, READY_TIMEOUT_MS } = relay();
  const cases: Array<[string, (h: ReturnType<typeof relayHost>) => void, Partial<Host>?]> = [
    ['SDL introuvable', () => undefined, { sdlLibrary: () => undefined }],
    ['fichier du fil absent', () => undefined, { startThread: () => { throw new Error('Cannot find module'); } }],
    ['échec annoncé', (h) => h.thread.emit('message', { type: 'failed', error: 'koffi' })],
    ['erreur du fil', (h) => h.thread.emit('error', new Error('boum'))],
    ['pas prêt à temps', () => t.mock.timers.tick(READY_TIMEOUT_MS + 1)],
    ['chute après être prêt', (h) => (h.thread.emit('message', { type: 'ready', precise: true }), h.thread.emit('exit'))],
  ];
  for (const [name, trigger, overrides] of cases) {
    let fallbacks = 0;
    let fallbackStops = 0;
    const h = relayHost(overrides);
    const stop = startZenRelay(fpConfig(), () => 1, () => (fallbacks++, () => void fallbackStops++), h.host);
    trigger(h);
    h.thread.emit('error', new Error('encore')); // un second signal ne relance rien
    assert.equal(fallbacks, 1, `${name} : repli une seule fois`);
    stop();
    assert.equal(fallbackStops, 1, `${name} : l'arrêt arrête le repli`);
    if (!overrides) assert.ok(h.released.length > 0, `${name} : touches du fil relâchées`);
  }
  assert.ok(logs.some((l) => /relais des boutons en fil dédié indisponible \(SDL introuvable|bibliothèque SDL introuvable\)/.test(l)), logs.join(' | '));
});

test('un fil sans bouton à lire sort sans rien annoncer : pas de repli', (t) => {
  t.mock.method(console, 'log', () => undefined);
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const { startZenRelay, READY_TIMEOUT_MS } = relay();
  const { host, thread } = relayHost();
  let fallbacks = 0;
  const stop = startZenRelay(fpConfig(), () => 1, () => (fallbacks++, () => undefined), host);
  thread.emit('message', { type: 'done' });
  thread.emit('exit');
  t.mock.timers.tick(READY_TIMEOUT_MS + 100);
  assert.equal(fallbacks, 0);
  stop();
});
