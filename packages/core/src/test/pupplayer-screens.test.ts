// Fenêtres de PinUP Player pendant une partie d'un VPX qui le lance lui-même (pupplayer-screens.ts,
// app/src/pup-vpx-placement.ts). Invariants : un PinUpPlayer.ini cohérent avec les écrans de la borne ne fait
// jamais rien bouger ; un PinUP Player déjà ouvert avant la partie n'est jamais touché ; un écran décalé est
// reporté sur l'écran de son rôle avec les fenêtres qui s'y posent (CustomPos), à la même place relative.
// Cas réel : PinCab du 09/12/2026, Big Trouble, PinUpPlayer.ini de PinUP Popper (écrans 2 et 5 inversés).
import assert from 'node:assert/strict';
import * as path from 'node:path';
import { test } from 'node:test';
import { createPupPlayerPlacer, exeDirOfCommandLine, parsePinupPlayerIni, pupDisplayShifts, shiftRect, type PupPlayerRole, type Rect } from '../index';
import { REPO_ROOT } from './i18n-scan';

/** PinUpPlayer.ini du PinCab (extrait : écrans 0 à 5). */
const PINCAB_INI = [
  '[INFO]', 'ScreenXPos=6368', 'ScreenYPos=133', 'ScreenWidth=705', 'ScreenHeight=181', 'ScreenRotation=0',
  '[INFO1]', 'ScreenXPos=0', 'ScreenYPos=0', 'ScreenWidth=128', 'ScreenHeight=32', 'ScreenRotation=0',
  '[INFO2]', 'ScreenXPos=3840', 'ScreenYPos=0', 'ScreenWidth=1920', 'ScreenHeight=1080', 'ScreenRotation=0',
  '[INFO3]', 'ScreenXPos=0', 'ScreenYPos=0', 'ScreenWidth=3840', 'ScreenHeight=2160', 'ScreenRotation=0',
  '[INFO4]', 'ScreenXPos=40', 'ScreenYPos=47', 'ScreenWidth=800', 'ScreenHeight=600', 'ScreenRotation=0',
  '[INFO5]', 'ScreenXPos=5760', 'ScreenYPos=0', 'ScreenWidth=1920', 'ScreenHeight=1080', 'ScreenRotation=0',
  '[POPPERCONFIG]', 'Something=1',
].join('\r\n');

/** Écrans de la borne aujourd'hui : DMD à 3840, fronton à 5760 (l'inverse du fichier), pas de topper. */
const PINCAB_ROLES: Partial<Record<PupPlayerRole, Rect>> = {
  dmd: { x: 3840, y: 0, width: 1920, height: 1080 },
  backglass: { x: 5760, y: 0, width: 1920, height: 1080 },
};
/** Les mêmes écrans rangés comme le fichier : tout est cohérent. */
const COHERENT_ROLES: Partial<Record<PupPlayerRole, Rect>> = {
  backglass: { x: 3840, y: 0, width: 1920, height: 1080 },
  dmd: { x: 5760, y: 0, width: 1920, height: 1080 },
  topper: { x: 6200, y: 100, width: 1000, height: 300 },
};

/** screens.pup de Big Trouble, option 6 : tout posé dans l'écran 2 par CustomPos. */
const BIG_TROUBLE_SCREENS = [
  'ScreenNum,ScreenDes,PlayList,PlayFile,Loopit,Active,Priority,CustomPos',
  '2,Backglass,,,0,off,,',
  '5,Music2,,,0,off,,',
  '9,Other,,,0,off,,',
  '11,PuPoverlays,,,0,ForceBack,,"2,0,0,100,100"',
  '12,Videos,,,0,ForceBack,,"2,12.3,12.1,75.3,73.3"',
  '13,Topper,,,0,ForceBack,,"2,29.9,0.7,39.8,17.7"',
].join('\r\n');

const roles = (r: Partial<Record<PupPlayerRole, Rect>>) => (role: PupPlayerRole) => r[role];
const win = (key: number, title: string, rect: Rect) => ({ key, title, rect });

test('PinUpPlayer.ini : [INFO] est l’écran 0, les autres sections ignorées', () => {
  const info = parsePinupPlayerIni(PINCAB_INI);
  assert.deepEqual(info.get(0), { x: 6368, y: 133, width: 705, height: 181 });
  assert.deepEqual(info.get(2), { x: 3840, y: 0, width: 1920, height: 1080 });
  assert.deepEqual(info.get(5), { x: 5760, y: 0, width: 1920, height: 1080 });
  assert.equal(info.size, 6);
  assert.equal(parsePinupPlayerIni('[INFO2]\nScreenXPos=1\nScreenYPos=2\nScreenWidth=0\nScreenHeight=10\n').size, 0, 'écran sans taille');
});

test('dossier de PinUP Player d’après sa ligne de commande', () => {
  assert.equal(exeDirOfCommandLine('"C:\\vPinball\\PinUPSystem\\PinUpDisplay.exe" -x'), 'C:\\vPinball\\PinUPSystem');
  assert.equal(exeDirOfCommandLine('C:\\Pin UP\\PinUpPlayer.exe /Embedding'), 'C:\\Pin UP');
  assert.equal(exeDirOfCommandLine(undefined), undefined);
});

test('invariant : un fichier cohérent avec la borne ne fait rien bouger', () => {
  const info = parsePinupPlayerIni(PINCAB_INI);
  assert.deepEqual(pupDisplayShifts(info, roles(COHERENT_ROLES)), []);
  const placer = createPupPlayerPlacer(info, roles(COHERENT_ROLES), BIG_TROUBLE_SCREENS);
  const windows = [
    win(1, 'PUPSCREEN12', { x: 4076, y: 131, width: 1446, height: 792 }),
    win(2, 'PUPSCREEN2', { x: 3840, y: 0, width: 1920, height: 1080 }),
    win(3, 'PUPSCREEN5', { x: 5760, y: 0, width: 1920, height: 1080 }),
    win(4, 'Fenêtre inconnue', { x: 3900, y: 10, width: 300, height: 200 }),
  ];
  for (let i = 0; i < 3; i++) assert.deepEqual(placer.tick(windows), []);
  // Un réglage fin du joueur (fronton dans une partie de l'écran) reste aussi cohérent.
  const partial = parsePinupPlayerIni('[INFO2]\nScreenXPos=3840\nScreenYPos=101\nScreenWidth=1920\nScreenHeight=979\n');
  assert.deepEqual(pupDisplayShifts(partial, roles(COHERENT_ROLES)), []);
});

test('un rôle que la borne n’a pas : l’écran de PinUP reste où il est', () => {
  const info = parsePinupPlayerIni(PINCAB_INI);
  // Pas de topper sur le PinCab : l'écran 0 n'est jamais décalé.
  assert.deepEqual(pupDisplayShifts(info, roles(PINCAB_ROLES)).map((s) => s.display), [2, 5]);
});

test('PinCab, Big Trouble : les fenêtres de l’écran 2 passent du DMD au fronton, à la même place relative', () => {
  const info = parsePinupPlayerIni(PINCAB_INI);
  const placer = createPupPlayerPlacer(info, roles(PINCAB_ROLES), BIG_TROUBLE_SCREENS);
  const videos = win(12, 'PUPSCREEN12', { x: 4076, y: 131, width: 1446, height: 792 });
  const overlays = win(11, 'PUPSCREEN11', { x: 3840, y: 0, width: 1920, height: 1080 });
  const other = win(9, 'PUPSCREEN9', { x: 2026, y: 368, width: 1381, height: 1424 });
  const moves = placer.tick([videos, overlays, other]);
  assert.deepEqual(
    moves.map((m) => [m.window.title, m.to, m.shift.role]),
    [
      ['PUPSCREEN12', { x: 5996, y: 131, width: 1446, height: 792 }, 'backglass'],
      ['PUPSCREEN11', { x: 5760, y: 0, width: 1920, height: 1080 }, 'backglass'],
    ],
  );
  // Reportées, elles sont dans la place du fichier de l'écran 5 : jamais renvoyées vers le DMD.
  const after = moves.map((m) => ({ ...m.window, rect: m.to }));
  assert.deepEqual(placer.tick([...after, other]), []);
  // PinUP qui remet une fenêtre à son ancienne place : elle est reportée de nouveau, sans fin impossible.
  let again = 0;
  for (let i = 0; i < 30; i++) again += placer.tick([videos]).length;
  assert.equal(again, 9, 'dix déplacements au plus par fenêtre');
});

test('sans screens.pup : une fenêtre est rattachée à la plus petite place qui la contient, une seule fois', () => {
  const info = parsePinupPlayerIni(PINCAB_INI);
  const placer = createPupPlayerPlacer(info, roles(PINCAB_ROLES));
  const child = win(12, 'PUPSCREEN12', { x: 4076, y: 131, width: 1446, height: 792 });
  const moved = placer.tick([child]);
  assert.deepEqual(moved.map((m) => m.to), [{ x: 5996, y: 131, width: 1446, height: 792 }]);
  // À sa nouvelle place (dans celle de l'écran 5 du fichier), elle ne repart pas vers le DMD.
  assert.deepEqual(placer.tick([{ ...child, rect: moved[0]!.to }]), []);
  // Une fenêtre posée dans un écran cohérent ne bouge pas, même quand un écran décalé partage son moniteur.
  const overlap = parsePinupPlayerIni('[INFO2]\nScreenXPos=5760\nScreenYPos=0\nScreenWidth=1920\nScreenHeight=1080\n[INFO5]\nScreenXPos=5760\nScreenYPos=700\nScreenWidth=1920\nScreenHeight=380\n');
  const p2 = createPupPlayerPlacer(overlap, roles(PINCAB_ROLES));
  assert.deepEqual(p2.shifts.map((s) => s.display), [5]);
  assert.deepEqual(p2.tick([win(20, 'PUPSCREEN14', { x: 5800, y: 100, width: 400, height: 300 })]), []);
});

test('tailles différentes : la place relative est gardée à l’échelle', () => {
  assert.deepEqual(shiftRect({ x: 960, y: 540, width: 960, height: 540 }, { x: 0, y: 0, width: 1920, height: 1080 }, { x: 4000, y: 0, width: 3840, height: 2160 }), { x: 5920, y: 1080, width: 1920, height: 1080 });
});

test('suivi d’une partie : PinUP déjà ouvert jamais touché, fichier lu à côté de l’exécutable', () => {
  const placement = require(path.join(REPO_ROOT, 'app', 'dist', 'pup-vpx-placement.js')) as {
    pupVpxPlacement(opts: Record<string, unknown>): () => void;
  };
  const fake = (handle: number, pid: number, title: string, rect: Rect) => ({ hwnd: handle, handle: BigInt(handle), pid, threadId: 1, title, className: 'TPUPScreen', visible: true, minimized: false, topmost: false, rect });
  let pids = [100];
  const windows = [fake(1, 100, 'PUPSCREEN12', { x: 4076, y: 131, width: 1446, height: 792 })];
  const bounds: [string, Rect][] = [];
  const read: string[] = [];
  const log: string[] = [];
  const tick = placement.pupVpxPlacement({
    label: 'VPX (essai)',
    roleRect: roles(PINCAB_ROLES),
    log: (l: string) => log.push(l),
    pids: () => pids,
    commandLine: (pid: number) => `"D:\\Essai\\PinUPSystem\\PinUpDisplay.exe" ${pid}`,
    readFile: (f: string) => (read.push(f), PINCAB_INI),
    windows: () => windows,
    setBounds: (w: { title: string }, r: Rect) => (bounds.push([w.title, r]), true),
  });
  tick();
  assert.deepEqual(bounds, [], 'PinUP Player ouvert avant la partie : jamais touché');
  assert.deepEqual(read, []);
  pids = [100, 200];
  windows.push(fake(2, 200, 'PUPSCREEN12', { x: 4076, y: 131, width: 1446, height: 792 }));
  tick();
  assert.deepEqual(read, [path.join('D:\\Essai\\PinUPSystem', 'PinUpPlayer.ini')]);
  assert.deepEqual(bounds, [['PUPSCREEN12', { x: 5996, y: 131, width: 1446, height: 792 }]]);
  assert.ok(log.some((l) => l.includes('écran 2 (fronton)') && l.includes("le fichier n'est pas modifié")), log.join('\n'));
  tick();
  assert.equal(read.length, 1, 'fichier lu une fois par partie');
});

test('suivi d’une partie : fichier cohérent, aucun déplacement ni ligne au journal', () => {
  const placement = require(path.join(REPO_ROOT, 'app', 'dist', 'pup-vpx-placement.js')) as {
    pupVpxPlacement(opts: Record<string, unknown>): () => void;
  };
  let pids: number[] = [];
  const bounds: unknown[] = [];
  const log: string[] = [];
  const tick = placement.pupVpxPlacement({
    label: 'VPX (essai)',
    roleRect: roles(COHERENT_ROLES),
    log: (l: string) => log.push(l),
    pids: () => pids,
    commandLine: () => '"C:\\PinUPSystem\\PinUpPlayer.exe"',
    readFile: () => PINCAB_INI,
    windows: () => [{ hwnd: 1, handle: 1n, pid: 7, threadId: 1, title: 'PUPSCREEN2', className: 'x', visible: true, minimized: false, topmost: false, rect: { x: 3840, y: 0, width: 1920, height: 1080 } }],
    setBounds: () => (bounds.push(1), true),
  });
  pids = [7];
  tick();
  tick();
  assert.deepEqual(bounds, []);
  assert.deepEqual(log, []);
});
