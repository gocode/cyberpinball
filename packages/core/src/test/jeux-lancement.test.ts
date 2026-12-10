// Jeux (04/12/2026) : le jeu lancé et les boutons de la borne (app/src/jeux-lancement.ts, compilé), avec
// un faux système : aucun programme lancé, aucune touche envoyée. Invariants : la partie finit toujours
// (le front-end revient), jamais de lancement avec élévation, toute touche enfoncée est relâchée.

import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { buttonProblems, DEFAULT_BUTTONS, GAME_EXIT_HOLD_MS, gameBindings, joystickCode, PROFILE_KEYS, windowsVk, type CabinetButtons, type GameKeys } from '..';

const APP_DIST = path.join(__dirname, '..', '..', '..', '..', 'app', 'dist');
const { startGame, watchGameButtons, windowsGameSystem } = require(path.join(APP_DIST, 'jeux-lancement.js'));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const FAST = { findMs: 200, findEveryMs: 5, replaceAtMs: [20], closeGraceMs: 40, killGraceMs: 30, quickExitMs: 5000 };
const AT = { x: 1920, y: 0, width: 1920, height: 1080 };

function exeFile(content = 'MZ'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-faux-jeu-'));
  const exe = path.join(dir, 'jeu.exe');
  fs.writeFileSync(exe, content);
  return exe;
}

/** Un faux jeu : une fenêtre, qui obéit ou non à la fermeture et à l’arrêt forcé. */
function fakeSystem(opts: { obeys?: 'close' | 'kill' | 'nothing'; window?: boolean; throws?: string } = {}) {
  const calls: string[] = [];
  const child = Object.assign(new EventEmitter(), { pid: 4242, kill: () => (calls.push('child.kill'), true) });
  const exit = (code: number) => setTimeout(() => child.emit('exit', code, null), 2);
  let framed = true;
  let rect = { x: 0, y: 0, width: 800, height: 600 };
  const system = {
    start: () => {
      calls.push('start');
      if (opts.throws) throw Object.assign(new Error('spawn'), { code: opts.throws });
      return child;
    },
    windows: () => (opts.window === false ? [] : [{ handle: 7n, visible: true, minimized: false, framed, rect }]),
    foregroundPid: () => 4242,
    place: (_w: unknown, at: typeof rect) => {
      calls.push('place');
      framed = false;
      rect = { ...at };
    },
    front: () => calls.push('front'),
    close: () => {
      calls.push('close');
      if (opts.obeys === 'close') exit(0);
    },
    kill: (pid: number) => {
      calls.push(`kill ${pid}`);
      if (opts.obeys === 'kill') exit(1);
    },
    key: () => undefined,
    keysDown: () => [],
    watchJoystick: () => () => undefined,
  };
  return { system, calls, child, exit };
}

const launch = (exe: string) => ({ exe, args: [], cwd: path.dirname(exe), env: {} });

test('lancement : la fenêtre du jeu posée sur l’écran voulu, mise devant une fois', async () => {
  const f = fakeSystem({ obeys: 'close' });
  const session = startGame(launch(exeFile()), AT, { system: f.system, timing: FAST });
  assert.equal(await session.shown, true);
  await wait(60);
  assert.deepEqual(f.calls, ['start', 'place', 'front']);
  assert.equal(session.hasFocus(), true);
  session.quit();
  assert.deepEqual(await session.done, { reason: 'quitte' });
  assert.ok(!f.calls.includes('kill 4242'), 'fermé poliment : aucun arrêt forcé');
});

test('jeu qui gère ses écrans : sa fenêtre n’est jamais déplacée, seulement mise devant', async () => {
  const f = fakeSystem({ obeys: 'close' });
  const session = startGame(launch(exeFile()), AT, { system: f.system, keepWindows: true, timing: FAST });
  assert.equal(await session.shown, true);
  await wait(60);
  assert.deepEqual(f.calls, ['start', 'front']);
  session.quit();
  assert.deepEqual(await session.done, { reason: 'quitte' });
});

test('retour au front-end : un jeu sourd à la fermeture est arrêté par son PID, et la partie finit toujours', async () => {
  const deaf = fakeSystem({ obeys: 'kill' });
  const a = startGame(launch(exeFile()), AT, { system: deaf.system, timing: FAST });
  await a.shown;
  a.quit();
  assert.deepEqual(await a.done, { reason: 'quitte' });
  assert.ok(deaf.calls.indexOf('close') < deaf.calls.indexOf('kill 4242'));
  const stuck = fakeSystem({ obeys: 'nothing' });
  const b = startGame(launch(exeFile()), AT, { system: stuck.system, timing: FAST });
  await b.shown;
  b.quit();
  assert.deepEqual(await b.done, { reason: 'bloque' });
  assert.ok(stuck.calls.includes('child.kill'));
  assert.equal(b.hasFocus(), false);
});

test('fin : le jeu se ferme seul, ou ne démarre pas', async () => {
  const f = fakeSystem();
  const a = startGame(launch(exeFile()), AT, { system: f.system, timing: FAST });
  await a.shown;
  f.exit(0);
  assert.deepEqual(await a.done, { reason: 'fini' });
  const g = fakeSystem({ window: false });
  const b = startGame(launch(exeFile()), AT, { system: g.system, timing: FAST });
  g.exit(3);
  assert.deepEqual(await b.done, { reason: 'echec', detail: 'code 3' });
  assert.equal(await b.shown, false);
});

test('jamais d’élévation : programme qui la demande non lancé, refus de Windows signalé', async () => {
  const f = fakeSystem();
  const admin = startGame(launch(exeFile('MZ <requestedExecutionLevel level="requireAdministrator"/>')), AT, { system: f.system });
  assert.equal((await admin.done).reason, 'admin');
  assert.deepEqual(f.calls, []);
  const refused = startGame(launch(exeFile()), AT, { system: fakeSystem({ throws: 'EACCES' }).system });
  assert.equal((await refused.done).reason, 'admin');
  assert.equal((await startGame(launch(path.join(os.tmpdir(), 'absent', 'rien.exe')), AT, { system: f.system }).done).reason, 'absent');
});

test('hors écran : aucun programme démarré, aucune touche envoyée ni lue sur le vrai bureau', async () => {
  const system = windowsGameSystem({ CYBERPINBALL_HORS_ECRAN: '1' });
  system.key(0x41, true);
  assert.deepEqual(system.keysDown([0x41]), []);
  // Un fichier qui n'est pas un programme « tourne » quand même : rien n'est démarré pour de vrai.
  const timing = { findMs: 1000, findEveryMs: 5, replaceAtMs: [], closeGraceMs: 200, killGraceMs: 200, quickExitMs: 1000 };
  const session = startGame(launch(exeFile('essai, pas un programme')), AT, { system, timing });
  assert.equal(await session.shown, true);
  assert.equal(session.hasFocus(), true);
  session.quit();
  assert.deepEqual(await session.done, { reason: 'quitte' });
});

// ---------------------------------------------------------------------------
// Boutons

/** Un relevé complet : incomplet ou incohérent, buttonKeys le remplacerait par les touches par défaut. */
function releve(changes: CabinetButtons): CabinetButtons {
  const buttons = { ...DEFAULT_BUTTONS, ...changes };
  assert.deepEqual(buttonProblems(buttons), []);
  return buttons;
}

const joy = (button: number) => joystickCode('SDLJoy_00000000000000000000000000000000_1', button);

function cabinet(changes: CabinetButtons, keys: Readonly<GameKeys>, options: { focus?: () => boolean; intercept?: (button: string | undefined, code: string) => boolean; others?: [string, string][] } = {}) {
  const buttons = releve(changes);
  const down = new Set<number>();
  const sent: string[] = [];
  let joystick: ((code: string, down: boolean) => void) | undefined;
  let quits = 0;
  const stop = watchGameButtons({
    source: { buttons },
    bindings: gameBindings({ buttons }, keys, options.others),
    system: {
      // Comme Windows : une touche envoyée se lit ensuite comme enfoncée.
      key: (vk: number, d: boolean) => {
        sent.push(`${vk} ${d ? 'bas' : 'haut'}`);
        if (d) down.add(vk);
        else down.delete(vk);
      },
      keysDown: (vks: number[]) => vks.filter((v) => down.has(v)),
      watchJoystick: (listener: (code: string, down: boolean) => void) => ((joystick = listener), () => undefined),
    },
    gameHasFocus: options.focus ?? (() => true),
    intercept: options.intercept,
    quit: () => quits++,
    pollMs: 5,
  });
  return { down, sent, stop, press: (code: string, d: boolean) => joystick!(code, d), quits: () => quits };
}

const vk = (code: string) => windowsVk(code)!;

test('encodeur : Start envoie Échap sans passer pour le bouton Exit de la borne', async () => {
  const c = cabinet({ start: 'Digit1', exit: 'Escape' }, { ...PROFILE_KEYS.course, start: 'Escape' });
  c.down.add(vk('Digit1'));
  await wait(GAME_EXIT_HOLD_MS + 200);
  c.down.delete(vk('Digit1'));
  await wait(150);
  c.stop();
  assert.deepEqual(c.sent, [`${vk('Escape')} bas`, `${vk('Escape')} haut`]);
  assert.equal(c.quits(), 0);
});

test('encodeur : le lanceur Entrée n’est pas déclenché par la touche Entrée envoyée au jeu', async () => {
  const c = cabinet({ start: 'Digit1', plunger: 'Enter', exit: 'Escape' }, PROFILE_KEYS.plateforme);
  c.down.add(vk('Digit1'));
  await wait(100);
  c.down.delete(vk('Digit1'));
  await wait(150);
  c.stop();
  assert.deepEqual(c.sent, [`${vk('Enter')} bas`, `${vk('Enter')} haut`]);
});

test('joystick : flipper tenu, Exit bref envoyé au jeu, Exit tenu quitte', async () => {
  const c = cabinet({ leftFlipper: joy(8), exit: joy(2) }, PROFILE_KEYS.tir);
  c.press(joy(8), true);
  assert.deepEqual(c.sent, [`${vk('ArrowLeft')} bas`]);
  c.press(joy(8), false);
  c.press(joy(2), true);
  await wait(50);
  c.press(joy(2), false);
  await wait(150);
  assert.deepEqual(c.sent.slice(2), [`${vk('Escape')} bas`, `${vk('Escape')} haut`]);
  c.press(joy(2), true);
  await wait(GAME_EXIT_HOLD_MS + 100);
  c.press(joy(2), false);
  assert.equal(c.quits(), 1);
  assert.equal(c.sent.length, 4, 'un Exit tenu n’envoie rien au jeu');
  c.stop();
});

test('premier plan : rien n’est envoyé ailleurs, et tout ce qui est tenu est relâché à l’arrêt', async () => {
  let focus = false;
  const c = cabinet({ leftFlipper: joy(8), rightFlipper: joy(9), exit: joy(2) }, PROFILE_KEYS.tir, { focus: () => focus });
  c.press(joy(8), true);
  c.press(joy(8), false);
  assert.deepEqual(c.sent, []);
  focus = true;
  c.press(joy(9), true);
  focus = false;
  c.stop();
  assert.deepEqual(c.sent, [`${vk('ArrowRight')} bas`, `${vk('ArrowRight')} haut`]);
});

test('navigation au clavier hors des boutons de jeu : la touche relevée envoie celle du jeu', async () => {
  const c = cabinet({ exit: 'Escape' }, PROFILE_KEYS.course, { others: [['KeyB', 'Escape']] });
  c.down.add(vk('KeyB'));
  await wait(100);
  c.down.delete(vk('KeyB'));
  await wait(150);
  c.stop();
  assert.deepEqual(c.sent, [`${vk('Escape')} bas`, `${vk('Escape')} haut`]);
});

test('téléphone à accepter : le bouton pris ne va pas au jeu', () => {
  const c = cabinet({ start: joy(1) }, PROFILE_KEYS.tir, { intercept: (b) => b === 'start' });
  c.press(joy(1), true);
  c.press(joy(1), false);
  c.stop();
  assert.deepEqual(c.sent, []);
});
