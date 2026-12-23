// Place de la fenêtre du jeu Stern (unspike-screen.ts) : l'écran choisi d'après la borne, le
// screen.ini écrit ou gardé, et les fenêtres remises derrière elle.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import type { Cabinet, ObservedDisplay, Rect } from '../model';
import {
  parseSpikeScreen,
  planSpikeScreen,
  spikeMachines,
  spikeScreenTarget,
  spikeWindowRect,
  uncoveredSpikeWindow,
  windowsOverSpike,
  withSpikeScreen,
  SPIKE_WINDOW_CLASS,
  type SpikeMonitor,
} from '../unspike-screen';

const display = (name: string, bounds: Rect): ObservedDisplay => ({ gdiName: name, friendlyName: name, devicePath: name, bounds, rotation: 0, primary: false });
const PLAY = display('play', { x: 0, y: 0, width: 3840, height: 2160 });
const FRONT = display('front', { x: 3840, y: 0, width: 1920, height: 1080 });
const DMD = display('dmd', { x: -1920, y: 200, width: 1920, height: 1080 });
const MATCHED = new Map([['P', PLAY], ['B', FRONT], ['D', DMD]]);
const cabinet = (roles: Cabinet['roles'], extra: Partial<Cabinet> = {}): Cabinet =>
  ({ version: 1, screens: [], roles, playfield: { flipperEdge: 'left' }, ...extra }) as Cabinet;
const seen = (monitor: Rect, dx = 0, dy = 0): SpikeMonitor => ({ monitor, work: { x: monitor.x + dx, y: monitor.y + dy, width: monitor.width - dx, height: monitor.height - dy } });

test('trois écrans : le DMD entier, coordonnées négatives comprises', () => {
  const t = spikeScreenTarget(cabinet({ playfield: 'P', backglass: 'B', dmd: 'D' }), MATCHED)!;
  assert.equal(t.kind, 'dmd');
  assert.deepEqual(spikeWindowRect(t, seen(DMD.bounds)), DMD.bounds);
});

test('échelle de Windows : la place suit le moniteur tel qu’UnSpike le voit, et la barre des tâches la décale', () => {
  const t = spikeScreenTarget(cabinet({ playfield: 'P', dmd: 'D' }), MATCHED)!;
  // 150 % : le même écran vu en 1280 × 720.
  assert.deepEqual(spikeWindowRect(t, seen({ x: -1280, y: 133, width: 1280, height: 720 })), { x: -1280, y: 133, width: 1280, height: 720 });
  assert.deepEqual(spikeWindowRect(t, seen(DMD.bounds, 48, 40)), { x: -1968, y: 160, width: 1920, height: 1080 });
});

test('deux écrans : la zone DMD du fronton partagé, sinon le fronton, sinon une zone du playfield', () => {
  const zone = { x: 0, y: 0.625, width: 1, height: 0.375 };
  const shared = spikeScreenTarget(cabinet({ playfield: 'P', backglass: 'B', dmd: 'B' }, { zones: { dmd: zone } }), MATCHED)!;
  // Bande 4,7:1 : la fenêtre en 16:9 au centre, sans bandes noires de part et d'autre de l'image.
  assert.deepEqual(spikeWindowRect(shared, seen(FRONT.bounds)), { x: 4440, y: 675, width: 720, height: 405 });
  assert.equal(spikeScreenTarget(cabinet({ playfield: 'P', backglass: 'B' }), MATCHED)!.kind, 'backglass');
  const side = spikeScreenTarget(cabinet({ playfield: 'P', dmd: 'P' }, { zones: { dmd: { x: 0.75, y: 0, width: 0.25, height: 0.25 } } }), MATCHED)!;
  assert.equal(side.kind, 'dmd');
  assert.ok(side.onPlayfield);
});

test('un seul écran : une petite fenêtre à l’opposé des flippers', () => {
  for (const [edge, x, y] of [['left', 2880, 1620], ['right', 0, 0], ['bottom', 2880, 0], ['top', 0, 1620]] as const) {
    const t = spikeScreenTarget(cabinet({ playfield: 'P', dmd: 'P' }, { playfield: { flipperEdge: edge } }), MATCHED)!;
    assert.equal(t.kind, 'playfield');
    assert.deepEqual(spikeWindowRect(t, seen(PLAY.bounds)), { x, y, width: 960, height: 540 }, edge);
  }
});

const target = () => spikeScreenTarget(cabinet({ playfield: 'P', backglass: 'B', dmd: 'D' }), MATCHED)!;

test('sans screen.ini : la place du DMD, guide masqué', () => {
  const plan = planSpikeScreen(undefined, undefined, target(), seen(DMD.bounds));
  assert.deepEqual(parseSpikeScreen(plan.text!), { x: -1920, y: 200, w: 1920, h: 1080, maximized: 0, guide: 0 });
  // Relancé sans rien changer : rien à écrire.
  assert.equal(planSpikeScreen(plan.text, plan.record, target(), seen(DMD.bounds)).text, undefined);
});

test('screen.ini enregistré par UnSpike sur le playfield : corrigé', () => {
  const broken = '[screen]\r\nx=100\r\ny=100\r\nw=1366\r\nh=768\r\nmaximized=0\r\n';
  const plan = planSpikeScreen(broken, undefined, target(), seen(DMD.bounds));
  assert.equal(parseSpikeScreen(plan.text!).x, -1920);
  assert.equal(parseSpikeScreen(plan.text!).guide, 0);
  // Trop petite pour UnSpike : refaite aussi.
  assert.equal(parseSpikeScreen(planSpikeScreen('[screen]\nx=-1900\ny=300\nw=10\nh=10\n', undefined, target(), seen(DMD.bounds)).text!).w, 1920);
});

test('place choisie par le joueur sur le DMD : gardée, sauf si les écrans ont changé', () => {
  const first = planSpikeScreen(undefined, undefined, target(), seen(DMD.bounds));
  const moved = withSpikeScreen(first.text!, { x: -1500, y: 400, w: 800, h: 450, guide: 1 });
  const kept = planSpikeScreen(moved, first.record, target(), seen(DMD.bounds));
  assert.deepEqual(parseSpikeScreen(kept.text!), { x: -1500, y: 400, w: 800, h: 450, maximized: 0, guide: 0 });
  // Et gardée encore à la partie suivante.
  assert.equal(planSpikeScreen(kept.text, kept.record, target(), seen(DMD.bounds)).text, undefined);
  const other = { x: -2560, y: 0, width: 2560, height: 1440 };
  assert.equal(parseSpikeScreen(planSpikeScreen(kept.text, kept.record, target(), seen(other)).text!).w, 2560);
});

test('écran partagé avec le plateau : une place hors de la zone, ou agrandie, est refaite', () => {
  const t = spikeScreenTarget(cabinet({ playfield: 'P', dmd: 'P' }, { zones: { dmd: { x: 0.75, y: 0, width: 0.25, height: 0.25 } } }), MATCHED)!;
  const off = planSpikeScreen('[screen]\nx=100\ny=1000\nw=800\nh=450\n', undefined, t, seen(PLAY.bounds));
  assert.equal(parseSpikeScreen(off.text!).x, 2880);
  const big = planSpikeScreen('[screen]\nx=3000\ny=10\nw=800\nh=450\nmaximized=1\n', undefined, t, seen(PLAY.bounds));
  assert.equal(parseSpikeScreen(big.text!).maximized, 0);
});

test('le reste du fichier est gardé', () => {
  const text = withSpikeScreen('[other]\r\na=1\r\n[screen]\r\nvolume=3\r\nx=5\r\n[end]\r\nb=2\r\n', { x: 7, guide: 0 });
  assert.equal(text, '[other]\r\na=1\r\n[screen]\r\nvolume=3\r\nx=7\r\nguide=0\r\n[end]\r\nb=2\r\n');
});

test('machines : les cartes du jeu dans roms.ini et les dossiers nvram existants', () => {
  const ini = '[_common]\nenv=A\n[godzilla_le-1.16.0]\ngame=godzilla_le\n[guardians_le-1.06.0]\ngame = guardians_le\n';
  assert.deepEqual(spikeMachines(ini, 'guardians_le', ['guardians_le-1.05.0', 'godzilla_le-1.0.0']), ['guardians_le-1.06.0', 'guardians_le-1.05.0']);
  assert.deepEqual(spikeMachines(ini, undefined, []), ['godzilla_le-1.16.0', 'guardians_le-1.06.0']);
});

test('fenêtres devant le jeu Stern : un PuP-Pack est remis derrière, pas les nôtres', () => {
  const w = (pid: number, className: string, rect: Rect) => ({ pid, className, rect, minimized: false });
  const zone = DMD.bounds;
  const stern = w(2, SPIKE_WINDOW_CLASS, zone);
  const pup = w(3, 'PinUP', zone);
  const stack = [w(1, 'Chrome', zone), pup, w(4, 'Petit', { x: -1900, y: 210, width: 100, height: 50 }), stern, w(5, 'Dessous', zone)];
  assert.deepEqual(windowsOverSpike(stack, 1)!.over, [pup]);
  assert.equal(windowsOverSpike([pup], 1), undefined);
});

test('lecture du score : la fenêtre du jeu Stern n\'est copiée que si rien ne la recouvre, et jamais par PrintWindow', () => {
  const win = (className: string, rect: Rect, extra = {}) => ({ className, rect, minimized: false, visible: true, ...extra });
  const spike = win(SPIKE_WINDOW_CLASS, { x: 0, y: 0, width: 1920, height: 1080 });
  assert.equal(uncoveredSpikeWindow([spike]), spike);
  // Une fenêtre devant (PuP-Pack, chargement de Cyber Pinball) : pas de copie ; derrière ou réduite : libre.
  assert.equal(uncoveredSpikeWindow([win('PuP', { x: 100, y: 100, width: 800, height: 600 }), spike]), undefined);
  assert.equal(uncoveredSpikeWindow([spike, win('PuP', { x: 0, y: 0, width: 1920, height: 1080 })]), spike);
  assert.equal(uncoveredSpikeWindow([win('PuP', { x: 0, y: 0, width: 1920, height: 1080 }, { minimized: true }), spike]), spike);
  assert.equal(uncoveredSpikeWindow([win('Ombre', { x: 1900, y: 0, width: 40, height: 40 }), spike]), spike);
  assert.equal(uncoveredSpikeWindow([win('Autre', { x: 0, y: 0, width: 10, height: 10 })]), undefined);
  // Invariant : aucune copie ne passe par PrintWindow pour cette fenêtre GL (scintillement du DMD, 14/12/2026).
  const root = path.resolve(__dirname, '..', '..', '..', '..');
  const source = fs.readFileSync(path.join(root, 'app', 'src', 'unspike-dmd-score.ts'), 'utf8');
  assert.ok(!/captureRegion/.test(source), 'unspike-dmd-score.ts ne doit pas utiliser captureRegion (PrintWindow)');
  assert.ok(/captureScreen/.test(source));
});
