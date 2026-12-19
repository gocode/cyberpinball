// Veille du fronton de Future Pinball pendant la partie (app/src/futurepinball-backbox.ts) et préparation de
// dmdext avant elle (app/src/futurepinball-dmdext.ts), sur des fenêtres et un système simulés.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
interface FakeWindow {
  handle: bigint;
  pid: number;
  title: string;
  className: string;
  visible: boolean;
  minimized: boolean;
  rect: Rect;
}

const watchModule = require(path.join(REPO_ROOT, 'app', 'dist', 'futurepinball-backbox.js')) as {
  MAX_BACKBOX_MOVES: number;
  MAX_BACKBOX_REPORTS: number;
  BACKBOX_RESISTANCE: number;
  createFuturePinballBackboxWatch(opts: {
    pid(): number | undefined;
    roleRect(role: 'playfield' | 'backglass'): Rect | undefined;
    windows(): FakeWindow[];
    moveWindow(w: FakeWindow, r: Rect): boolean;
    log(line: string): void;
  }): { tick(): Rect[]; moves(): number };
};
const dmdextModule = require(path.join(REPO_ROOT, 'app', 'dist', 'futurepinball-dmdext.js')) as {
  ensureFuturePinballDmdext(
    root: string,
    game: { gameDir: string },
    opts: { wantsDmd: boolean; log(line: string): void; now?: () => number; install?: (root: string, component: unknown, onProgress?: (a: number, b: number) => void) => Promise<{ executable: string }> },
  ): Promise<string[]>;
};

const PLAYFIELD: Rect = { x: 0, y: 0, width: 3840, height: 2160 };
const BACKGLASS: Rect = { x: 5760, y: 101, width: 1920, height: 1080 };

function fixture() {
  const main: FakeWindow = { handle: 1n, pid: 7, title: 'Future Pinball', className: 'FuturePinball', visible: true, minimized: false, rect: { ...PLAYFIELD } };
  const small: FakeWindow = { handle: 2n, pid: 7, title: 'Future Pinball', className: 'FuturePinball', visible: true, minimized: false, rect: { x: 4300, y: 400, width: 640, height: 360 } };
  const lines: string[] = [];
  const moves: Rect[] = [];
  let stubborn = false;
  const options = {
    pid: () => 7 as number | undefined,
    roleRect: (role: 'playfield' | 'backglass') => (role === 'playfield' ? PLAYFIELD : BACKGLASS),
    windows: () => [main, small],
    moveWindow: (w: FakeWindow, r: Rect) => {
      moves.push(r);
      if (!stubborn) w.rect = { ...r };
      return true;
    },
    log: (line: string) => lines.push(line),
  };
  return { main, small, lines, moves, options, stubborn: (v: boolean) => (stubborn = v) };
}

test('veille du fronton : la fenêtre du jeu est posée une fois sur l’écran du fronton, et dite au journal', () => {
  const f = fixture();
  const watch = watchModule.createFuturePinballBackboxWatch(f.options);
  assert.deepEqual(watch.tick(), [BACKGLASS]);
  assert.deepEqual(f.small.rect, BACKGLASS);
  assert.deepEqual(watch.tick(), [], 'en place : plus rien à faire');
  assert.equal(watch.moves(), 1);
  assert.ok(f.lines.some((l) => /fenêtres du jeu 2 .*640 × 360 en \(4300, 400\).*écran du fronton 1920 × 1080 en \(5760, 101\)/.test(l)), 'ce que le jeu avait fait, avant la correction');
  assert.ok(f.lines.some((l) => /fenêtre du fronton du jeu posée sur l'écran du fronton \(5760, 101, 1920 × 1080\), elle était en \(4300, 400, 640 × 360\)/.test(l)));
  assert.ok(!f.lines.some((l) => /diagnostic/.test(l)));
});

test('veille du fronton : un jeu qui remet sa fenêtre ailleurs est dit, et la veille est bornée', () => {
  const f = fixture();
  f.stubborn(true);
  const watch = watchModule.createFuturePinballBackboxWatch(f.options);
  for (let i = 0; i < 200; i++) watch.tick();
  assert.equal(watch.moves(), watchModule.MAX_BACKBOX_MOVES, 'jamais plus de déplacements que la borne');
  assert.equal(f.lines.filter((l) => /diagnostic : le jeu remet la fenêtre du fronton ailleurs/.test(l)).length, 1, 'dit une fois');
  assert.ok(f.lines.length < 60, 'un journal qui ne déborde pas');
});

test('veille du fronton : sans processus, sans écran de fronton ou en partie sans fenêtre, rien ne bouge', () => {
  const f = fixture();
  const noPid = watchModule.createFuturePinballBackboxWatch({ ...f.options, pid: () => undefined });
  assert.deepEqual(noPid.tick(), []);
  const noBackglass = watchModule.createFuturePinballBackboxWatch({ ...f.options, roleRect: (role) => (role === 'playfield' ? PLAYFIELD : undefined) });
  assert.deepEqual(noBackglass.tick(), []);
  assert.deepEqual(f.moves, []);
  const silent = watchModule.createFuturePinballBackboxWatch({ ...f.options, windows: () => [] });
  assert.deepEqual(silent.tick(), []);
});

test('dmdext : une borne sans écran DMD ne télécharge ni ne pose rien', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-dmdext-'));
  const lines: string[] = [];
  let installs = 0;
  const dirs = await dmdextModule.ensureFuturePinballDmdext(root, { gameDir: path.join(root, 'game') }, {
    wantsDmd: false,
    log: (l) => lines.push(l),
    install: async () => {
      installs++;
      return { executable: path.join(root, 'x', 'dmdext.exe') };
    },
  });
  assert.deepEqual(dirs, []);
  assert.equal(installs, 0);
  assert.deepEqual(lines, []);
});

test('dmdext : téléchargé une fois, préparé à côté du jeu ; un échec est dit et n’est pas réessayé à chaque partie', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-dmdext-'));
  const game = path.join(root, 'emulators', 'futurepinball');
  fs.mkdirSync(game, { recursive: true });
  fs.writeFileSync(path.join(game, 'Future Pinball.exe'), '');
  const lines: string[] = [];
  let installs = 0;
  let clock = 1_000_000;
  const dmdext = path.join(root, 'tools', 'dmdext', '2.5.0');
  const make = (fail: boolean) => async () => {
    installs++;
    if (fail) throw new Error('hors ligne');
    fs.mkdirSync(path.join(dmdext, 'ini-template'), { recursive: true });
    fs.mkdirSync(path.join(dmdext, 'Future Pinball'), { recursive: true });
    fs.writeFileSync(path.join(dmdext, 'dmdext.exe'), '');
    fs.writeFileSync(path.join(dmdext, 'ini-template', 'DmdDevice.ini'), '[virtualdmd]\n');
    fs.writeFileSync(path.join(dmdext, 'Future Pinball', 'OpenGL32.dll'), 'fp');
    return { executable: path.join(dmdext, 'dmdext.exe') };
  };
  const options = (fail: boolean) => ({ wantsDmd: true, log: (l: string) => lines.push(l), now: () => clock, install: make(fail) });

  // Hors ligne : dit, sans bloquer la partie.
  assert.deepEqual(await dmdextModule.ensureFuturePinballDmdext(root, { gameDir: game }, options(true)), []);
  assert.equal(installs, 1);
  assert.ok(lines.some((l) => /dmdext n'a pas pu être téléchargé \(hors ligne\)/.test(l)));
  assert.ok(lines.some((l) => /dmdext est absent/.test(l)), 'le DMD non recopiable est dit au journal');
  // Quelques minutes après : pas de nouveau téléchargement à chaque partie.
  clock += 60_000;
  await dmdextModule.ensureFuturePinballDmdext(root, { gameDir: game }, options(false));
  assert.equal(installs, 1, 'échec récent : pas de nouvel essai');
  // Plus tard, le réseau est revenu.
  clock += 11 * 60_000;
  const dirs = await dmdextModule.ensureFuturePinballDmdext(root, { gameDir: game }, options(false));
  assert.equal(installs, 2);
  assert.deepEqual(dirs, [dmdext]);
  assert.equal(fs.readFileSync(path.join(game, 'OpenGL32.dll'), 'utf8'), 'fp', 'FP Intercept à côté du jeu');
  assert.ok(fs.existsSync(path.join(dmdext, 'DmdDevice.ini')));
  assert.ok(lines.some((l) => /dmdext préparé pour ce jeu/.test(l)));
});
