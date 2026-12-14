import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';

// Un calque transparent qui reçoit la souris passe, pour Chromium, pour une fenêtre opaque : ce qu'il
// recouvre n'est plus dessiné. Le fond du FullDMD passait au noir pendant les réglages en partie,
// impossible d'y placer le DMD (app/src/draw-under.ts).
const APP = path.join(__dirname, '..', '..', '..', '..', 'app');
const SOURCES = path.join(APP, 'src');

type Rect = { x: number; y: number; width: number; height: number };

function fakeWindow(title: string, bounds: Rect, throttled = true) {
  let allowed = throttled;
  let gone = false;
  const closed: (() => void)[] = [];
  const calls: boolean[] = [];
  return {
    calls,
    throttled: () => allowed,
    getTitle: () => title,
    getBounds: () => bounds,
    isDestroyed: () => gone,
    once: (_event: string, run: () => void) => void closed.push(run),
    close: () => {
      gone = true;
      for (const run of closed.splice(0)) run();
    },
    webContents: {
      isDestroyed: () => gone,
      getBackgroundThrottling: () => allowed,
      setBackgroundThrottling: (value: boolean) => {
        allowed = value;
        calls.push(value);
      },
    },
  };
}

// Compilé avec l'application (npm test construit tout avant de lancer les tests).
const load = () =>
  require(path.join(APP, 'dist', 'draw-under.js')) as {
    keepDrawnUnder(overlay: unknown, bounds: Rect, windows: readonly unknown[]): string[];
    keepContentsDrawn(contents: unknown): () => void;
  };

const PLAYFIELD = { x: 0, y: 0, width: 3840, height: 2160 };
const FULLDMD = { x: 3840, y: 0, width: 1920, height: 1080 };

test('sous un calque, les fenêtres recouvertes restent dessinées, jusqu’à sa fermeture', () => {
  const { keepDrawnUnder } = load();
  const dmd = fakeWindow('FullDMD', FULLDMD);
  const field = fakeWindow('Plateau', PLAYFIELD);
  const overlay = fakeWindow('Calque', FULLDMD, false);
  assert.deepEqual(keepDrawnUnder(overlay, FULLDMD, [dmd, field, overlay]), ['FullDMD']);
  assert.equal(dmd.throttled(), false);
  assert.deepEqual(field.calls, [], 'un écran voisin, bord à bord, n’est pas recouvert');
  assert.deepEqual(overlay.calls, [], 'le calque ne se compte pas lui-même');
  overlay.close();
  assert.equal(dmd.throttled(), true);
});

test('le frein revient avec le dernier calque fermé, jamais sur une fenêtre qui n’en avait pas', () => {
  const { keepDrawnUnder } = load();
  const dmd = fakeWindow('FullDMD', FULLDMD);
  const free = fakeWindow('Toujours dessinée', FULLDMD, false);
  const first = fakeWindow('Calque 1', FULLDMD, false);
  const second = fakeWindow('Calque 2', FULLDMD, false);
  keepDrawnUnder(first, FULLDMD, [dmd, free, first]);
  keepDrawnUnder(second, FULLDMD, [dmd, free, first, second]);
  first.close();
  assert.equal(dmd.throttled(), false, 'le second calque la recouvre encore');
  second.close();
  assert.equal(dmd.throttled(), true);
  assert.deepEqual(dmd.calls, [false, true]);
  assert.deepEqual(free.calls, []);
});

test('une fenêtre fermée avant le calque est laissée tranquille', () => {
  const { keepDrawnUnder } = load();
  const dmd = fakeWindow('FullDMD', FULLDMD);
  const overlay = fakeWindow('Calque', FULLDMD, false);
  keepDrawnUnder(overlay, FULLDMD, [dmd]);
  dmd.close();
  overlay.close();
  assert.deepEqual(dmd.calls, [false]);
});

test('tout calque transparent affiché traverse la souris ou garde dessiné ce qu’il recouvre', () => {
  const offenders = fs
    .readdirSync(SOURCES)
    .filter((f) => f.endsWith('.ts'))
    .filter((file) => {
      const text = fs.readFileSync(path.join(SOURCES, file), 'utf8');
      // Une page rendue hors écran puis capturée n'est posée sur aucun écran.
      const shown = text.split('\n').some((line) => /transparent:\s*true/.test(line) && !/offscreen:\s*true/.test(line));
      return shown && !/setIgnoreMouseEvents\(true\)|keepDrawnUnder\(/.test(text);
    });
  assert.deepEqual(offenders, [], 'appeler keepDrawnUnder (app/src/draw-under.ts) avant de montrer le calque');
});

// Chargement d'une table (13/12/2026) : VPX ouvre ses fenêtres avant d'avoir dessiné, Chromium croit les
// pages du menu recouvertes et met en pause la vidéo et la musique du chargement quelques secondes.
test('une retenue garde la page dessinée, le frein revient avec la dernière rendue, une seule fois chacune', () => {
  const { keepContentsDrawn } = load();
  const field = fakeWindow('Plateau', PLAYFIELD);
  const loading = keepContentsDrawn(field.webContents);
  const cover = keepContentsDrawn(field.webContents);
  assert.equal(field.throttled(), false);
  loading();
  loading();
  assert.equal(field.throttled(), false, 'rendre deux fois la même retenue ne compte qu’une fois');
  cover();
  assert.equal(field.throttled(), true);
  assert.deepEqual(field.calls, [false, true]);
});

test('le front-end garde ses fenêtres dessinées pendant le chargement d’une table', () => {
  const text = fs.readFileSync(path.join(SOURCES, 'frontend.ts'), 'utf8');
  assert.match(text, /holdWindowsWhileLoading\(state\.phase === 'loading'\)/, 'broadcast() retient les fenêtres tant que la phase est « loading »');
  assert.match(text, /keepContentsDrawn\(win\.webContents\)/);
});
