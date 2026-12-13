import assert from 'node:assert/strict';
import * as path from 'node:path';
import { test } from 'node:test';
import { APP, menuRenderer } from './menu-renderer';
import { frontendSource } from './frontend-source';

// Table UnSpike dont le jeu Stern démarre (13/12/2026) : pendant la retenue, la page du plateau doit
// être devant le jeu ET dessiner l'écran de chargement, vivant. La fenêtre était bien devant, mais la
// vue portait encore le fond de partie, que le rendu préfère au chargement : une image figée.

type Win = { pid: number; title: string; className: string; minimized: boolean; hwnd: bigint };
// game-screens.js charge des modules d'Electron : absent ici, remplacé par un objet qui accepte tout.
const stub: unknown = new Proxy(function () {}, { get: (_t, k) => (k === 'then' ? undefined : k === Symbol.toPrimitive ? () => '' : stub), apply: () => stub });
const loader = require('node:module') as { _load(request: string, ...rest: unknown[]): unknown };
const real = loader._load;
loader._load = function (this: unknown, request: string, ...rest: unknown[]) {
  return request === 'electron' ? stub : real.call(this, request, ...rest);
};
const { coverGame } = require(path.join(APP, 'dist', 'game-screens.js')) as {
  coverGame(input: Record<string, unknown>): { release(): void };
};
loader._load = real;
const win = (pid: number, title: string, className = 'W'): Win => ({ pid, title, className, minimized: false, hwnd: 0n });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function desk(...stack: Win[]) {
  const lines: string[] = [];
  const below = (target: Win, after: Win) => {
    stack.splice(stack.indexOf(target), 1);
    stack.splice(stack.indexOf(after) + 1, 0, target);
    return true;
  };
  const input = { title: 'Plateau', ownPid: 1, gamePid: 2, log: (l: string) => lines.push(l), list: () => [...stack], below, everyMs: 5, checkMs: 20 };
  return { stack, lines, input, order: () => stack.map((w) => w.title) };
}

test('le jeu passe derrière l’écran de chargement dès la pose, et à chaque fois qu’il revient ; la boîte d’erreur reste devant', async () => {
  const d = desk(win(2, 'erreur', '#32770'), win(2, 'table'), win(1, 'Plateau'), win(3, 'bureau'));
  const cover = coverGame(d.input);
  assert.deepEqual(d.order(), ['erreur', 'Plateau', 'table', 'bureau'], 'sans attendre le premier intervalle');
  d.stack.splice(0, 0, ...d.stack.splice(2, 1));
  await wait(60);
  assert.deepEqual(d.order(), ['erreur', 'Plateau', 'table', 'bureau']);
  assert.equal(d.lines.length, 1);
  assert.match(d.lines[0]!, /posé devant le jeu \(1 fenêtre\(s\) du jeu glissée\(s\) derrière sur 1\)/);
  cover.release();
  assert.deepEqual(d.order(), ['erreur', 'table', 'Plateau', 'bureau']);
});

test('une couverture qui ne tient pas, ou sans fenêtre à poser, le dit une fois dans le journal', async () => {
  const d = desk(win(2, 'table'), win(1, 'Plateau'));
  const cover = coverGame({ ...d.input, below: () => false });
  await wait(60);
  cover.release();
  assert.equal(d.lines.filter((l) => /ne tient pas, encore devant : table/.test(l)).length, 1);
  const none = desk(win(2, 'table'));
  const other = coverGame(none.input);
  await wait(30);
  other.release();
  assert.deepEqual(none.lines.length, 1);
  assert.match(none.lines[0]!, /fenêtre « Plateau » introuvable/);
});

test('la vue du plateau retenu ne porte jamais le fond de partie', () => {
  assert.match(frontendSource(), /playing && state\.phase === 'playing' && !loading\r?\n/);
});

test('le rendu dessine le chargement sans fond de partie, et le remplace dès qu’il en reçoit un', () => {
  const page = menuRenderer();
  const Media = Object.getPrototypeOf(page.document.createElement('video'));
  Media.play = () => Promise.resolve();
  Media.pause = () => {};
  const state = {
    role: 'playfield', phase: 'loading', help: false, count: 1, position: 1, table: { title: 'Neon Galaxy', subtitle: '' }, neighbors: [],
    menuLayout: 'medaillons', medias: {}, preload: [], footer: [], menuKeys: [], gameKeys: [], loadingKeys: { title: '', rows: [] }, nav: {},
    loading: { role: 'playfield', type: 'Loading', source: 'file', url: 'cyber-media://fichier/loading.webm', kind: 'video', fit: 'cover', rotation: 0, card: {} },
  };
  const loads = () => page.document.documentElement.classList.contains('loading-video');
  page.send(state);
  assert.ok(loads() && page.document.querySelector('video'));
  page.send({ ...state, game: { role: 'playfield', table: { title: 'Neon Galaxy' }, file: 'x.vpx', mode: 'still', medias: {}, play: { playfield: 'still' } } });
  assert.equal(loads(), false, 'le fond de partie prend le pas sur le chargement');
});
