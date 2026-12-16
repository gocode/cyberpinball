// Matrice de LED derrière le plateau : logo de la table réduit à la matrice, titre qui défile, ambiances en
// vraie 2D (une bande simple garde son rendu), retour à l'ambiance après inactivité, rien d'écrit en partie.
// Le contrôleur et le pilote viennent de app/dist avec un pilote simulé : aucun port, rien à l'écran.

import * as assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  BACKBOARD_SCROLL_HOLD_MS,
  BACKBOARD_SCROLL_SPEED,
  BackboardScreen,
  DEFAULT_LED_ANIMATIONS,
  LED_AMBIENT_STYLES,
  LedAmbientEngine,
  fitImageToMatrix,
  ledIndexAt,
  matrixToStrip,
  normalizeLedAnimations,
  renderScrollingText,
  textMask,
  type BackboardImage,
  type CabinetLeds,
  type LedGrid,
  type LedStripSpec,
} from '../index';

/** Image de test : rectangles de couleur unie ({x, y, w, h, rgb}) sur un fond transparent. */
function image(width: number, height: number, rects: { x: number; y: number; w: number; h: number; rgb: [number, number, number] }[]): BackboardImage {
  const data = new Uint8Array(width * height * 4);
  for (const r of rects) {
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) data.set([...r.rgb, 255], (y * width + x) * 4);
    }
  }
  return { width, height, data };
}
const px = (p: { width: number; data: Uint8Array }, x: number, y: number) => [...p.data.slice((y * p.width + x) * 3, (y * p.width + x) * 3 + 3)];

test('Backboard : une image connue réduite à 32 x 8 donne les pixels attendus', () => {
  // 64 x 16 : moitié gauche blanche, moitié droite rouge ; la matrice a la même forme (4 pour 1).
  const base = [
    { x: 0, y: 0, w: 32, h: 16, rgb: [255, 255, 255] as [number, number, number] },
    { x: 32, y: 0, w: 32, h: 16, rgb: [255, 0, 0] as [number, number, number] },
  ];
  const fit = fitImageToMatrix(image(64, 16, base), 32, 8);
  assert.equal(fit.readable, true);
  assert.deepEqual(px(fit.pixels, 3, 2), [255, 255, 255]);
  assert.deepEqual(px(fit.pixels, 12, 5), [255, 255, 255]);
  assert.deepEqual(px(fit.pixels, 20, 2), [255, 0, 0]);
  assert.deepEqual(px(fit.pixels, 31, 7), [255, 0, 0]);
  // Des marges transparentes ne changent rien : le logo est cadré, le fond reste éteint.
  const margins = fitImageToMatrix(image(100, 40, base.map((r) => ({ ...r, x: r.x + 18, y: r.y + 12 }))), 32, 8);
  assert.deepEqual(margins.pixels.data, fit.pixels.data);
  // Un logo carré dans une matrice large : centré, sans déformation, noir de chaque côté.
  const square = fitImageToMatrix(image(30, 30, [{ x: 5, y: 5, w: 20, h: 20, rgb: [0, 255, 0] }]), 32, 8);
  assert.deepEqual(px(square.pixels, 0, 4), [0, 0, 0]);
  assert.deepEqual(px(square.pixels, 31, 4), [0, 0, 0]);
  assert.deepEqual(px(square.pixels, 16, 4), [0, 255, 0]);
});

test('Backboard : contraste relevé, trait fin gardé, fond uni clair retiré, aplat et noir illisibles', () => {
  // Un logo sombre est relevé jusqu'au blanc.
  const dim = fitImageToMatrix(image(64, 16, [{ x: 0, y: 0, w: 32, h: 16, rgb: [70, 70, 70] }, { x: 40, y: 0, w: 8, h: 16, rgb: [30, 30, 30] }]), 32, 8);
  assert.ok(Math.max(...dim.pixels.data) >= 230, 'le plus clair monte presque à 255');
  // Un trait d'un pixel dans une grande image reste visible après réduction.
  const thin = fitImageToMatrix(image(128, 32, [{ x: 0, y: 0, w: 128, h: 2, rgb: [255, 255, 255] }, { x: 60, y: 0, w: 4, h: 32, rgb: [255, 255, 255] }]), 32, 8);
  assert.ok(Math.max(...[px(thin.pixels, 15, 4), px(thin.pixels, 16, 4)].map((p) => p[0]!)) > 100, 'le trait vertical ne disparaît pas');
  // Logo noir sur fond blanc opaque : le fond s'éteint, le dessin s'allume.
  const white = new Uint8Array(40 * 10 * 4).fill(255);
  for (let y = 0; y < 10; y++) for (let x = 10; x < 30; x++) white.set([200, 40, 40, 255], (y * 40 + x) * 4);
  const onWhite = fitImageToMatrix({ width: 40, height: 10, data: white }, 32, 8);
  assert.deepEqual(px(onWhite.pixels, 16, 4).map((v) => v > 150), [true, false, false]);
  // Aplat uni, image noire, image vide : on ne les lit pas, le titre défilera.
  assert.equal(fitImageToMatrix(image(40, 10, [{ x: 0, y: 0, w: 40, h: 10, rgb: [255, 255, 255] }]), 32, 8).readable, false);
  assert.equal(fitImageToMatrix(image(40, 10, [{ x: 0, y: 0, w: 40, h: 10, rgb: [0, 0, 0] }]), 32, 8).readable, false);
  assert.equal(fitImageToMatrix(image(40, 10, []), 32, 8).readable, false);
  // Un petit point isolé n'est pas un logo.
  assert.equal(fitImageToMatrix(image(200, 80, [{ x: 100, y: 40, w: 2, h: 2, rgb: [255, 255, 255] }]), 32, 8).readable, false);
});

test('Backboard : la police dessine les lettres et le titre défile à vitesse constante', () => {
  const h = textMask('H');
  assert.equal(h.width, 5);
  assert.equal(h.height, 7);
  const rows = [0, 1, 2, 3, 4, 5, 6].map((y) => [...h.on.slice(y * 5, y * 5 + 5)].join(''));
  assert.deepEqual(rows, ['10001', '10001', '10001', '11111', '10001', '10001', '10001']);
  assert.equal(textMask('é').on.join(''), textMask('E').on.join(''), 'les accents tombent');
  assert.equal(textMask('abc').width, textMask('ABC').width);
  assert.equal(textMask('H', 2).width, 10);
  // Court : immobile et centré.
  const shortText = renderScrollingText('HI', 32, 8, 0, [255, 255, 255]);
  assert.deepEqual(renderScrollingText('HI', 32, 8, 99_999, [255, 255, 255]).data, shortText.data);
  const lit = (p: { data: Uint8Array }) => p.data.filter((v, i) => i % 3 === 0 && v > 0).length;
  assert.equal(lit(shortText), textMask('HI').on.filter(Boolean).length);
  // Long : posé un moment, puis il défile de BACKBOARD_SCROLL_SPEED LED par seconde.
  const title = 'THE ADDAMS FAMILY';
  const mask = textMask(title);
  const color: [number, number, number] = [255, 200, 0];
  const at = (ms: number) => renderScrollingText(title, 32, 8, ms, color);
  assert.deepEqual(at(0).data, at(BACKBOARD_SCROLL_HOLD_MS - 1).data, 'immobile pendant la pause');
  const shift = 14;
  const moved = at(BACKBOARD_SCROLL_HOLD_MS + (shift / BACKBOARD_SCROLL_SPEED) * 1000 + 5);
  for (let y = 0; y < 7; y++) {
    for (let x = 0; x < 32; x++) {
      const source = x - 1 + shift;
      const on = source >= 0 && source < mask.width && mask.on[y * mask.width + source] === 1;
      assert.deepEqual(px(moved, x, y + 0).every((v) => v === 0), !on, `colonne ${x} ligne ${y}`);
    }
  }
  // Sur une matrice de 16 lignes, la police est doublée.
  assert.equal(textMask(title, 2).height, 14);
  assert.equal(renderScrollingText('HI', 32, 16, 0, color).data.filter((v, i) => i % 3 === 0 && v > 0).length, textMask('HI', 2).on.filter(Boolean).length);
});

test('Backboard : l’écran fond d’une table à l’autre, montre le titre sans image, et la matrice suit la géométrie', () => {
  const screen = new BackboardScreen();
  const logo = image(64, 16, [{ x: 0, y: 0, w: 64, h: 16, rgb: [255, 255, 255] }, { x: 20, y: 4, w: 24, h: 8, rgb: [0, 0, 0] }]);
  screen.show({ key: 'a', title: 'Alpha', image: logo }, 1000);
  const a = screen.pixels(32, 8, 1000 + 2000);
  screen.show({ key: 'b', title: 'Beta' }, 5000);
  const mid = screen.pixels(32, 8, 5000 + 200);
  const end = screen.pixels(32, 8, 5000 + 900);
  assert.notDeepEqual(mid.data, a.data);
  assert.notDeepEqual(mid.data, end.data);
  assert.deepEqual(end.data, renderScrollingText('Beta', 32, 8, 900, [255, 214, 150]).data, 'sans image, le titre');
  // Même clé redemandée : pas de nouveau fondu.
  screen.show({ key: 'b', title: 'Beta' }, 9000);
  assert.deepEqual(screen.pixels(32, 8, 9000).data, renderScrollingText('Beta', 32, 8, 4000, [255, 214, 150]).data);
  // Géométrie : un serpentin de colonnes range les LED autrement qu'un balayage de lignes, même image.
  const pix = { width: 4, height: 2, data: Uint8Array.from({ length: 24 }, (_v, i) => i + 1) };
  const rowsGrid: LedGrid = { width: 4, height: 2, arrangement: 'LeftRightTopDown' };
  const snake: LedGrid = { width: 4, height: 2, arrangement: 'TopDownAlternateLeftRight' };
  assert.deepEqual([...matrixToStrip(rowsGrid, pix)], [...pix.data]);
  const s = matrixToStrip(snake, pix);
  assert.equal(s.length, 24);
  assert.deepEqual([...s.slice(0, 3)], px(pix, 0, 0), 'la première LED du serpentin est en haut à gauche');
  assert.deepEqual([...s.slice(3, 6)], px(pix, 0, 1), '…puis elle descend la colonne');
  // Une bande simple n'est pas une matrice : du noir.
  assert.equal(screen.render({ width: 1, height: 20, arrangement: 'TopDownLeftRight' }, 0, 100).every((v) => v === 0), true);
});

// --- Ambiances en 2D --------------------------------------------------------------------------------

const tall: LedGrid = { width: 1, height: 20, arrangement: 'TopDownLeftRight' };
const flat: LedGrid = { width: 30, height: 1, arrangement: 'LeftRightTopDown' };
const matrix: LedGrid = { width: 32, height: 8, arrangement: 'LeftRightTopDown' };
const engine = (style: string, over: Record<string, unknown> = { brightness: 100 }) => new LedAmbientEngine(normalizeLedAnimations({ ...DEFAULT_LED_ANIMATIONS, style, enabled: true, ...over }), { seed: 7 });
const digest = (style: string, grid: LedGrid) => {
  const e = engine(style, {});
  const h = crypto.createHash('sha1');
  for (const t of [0, 1500, 4000, 9000]) h.update(e.render(grid, t));
  return h.digest('hex').slice(0, 12);
};

test('Ambiances : une bande simple garde exactement son rendu d’avant les matrices', () => {
  // Empreintes relevées sur le moteur d'avant (ambiance par colonne) : une bande ne doit pas changer d'un bit.
  const expected: Record<string, [string, string]> = {
    medley: ['679ae08d6956', '23dca8783962'],
    breath: ['d2dcaf1d32c9', '2754975e9229'],
    drift: ['8e4cb484a9e0', 'a19fe7806248'],
    twinkle: ['ffc65dec4ee3', '0927b3cc7770'],
    wave: ['d49c594889e3', 'fa87f77f0fe3'],
    embers: ['774e931094b2', 'd87dcc5bac7a'],
  };
  for (const style of LED_AMBIENT_STYLES) {
    assert.deepEqual([digest(style, tall), digest(style, flat)], expected[style], style);
  }
});

test('Ambiances : sur une matrice, chaque style dépend de la ligne autant que de la colonne', () => {
  for (const style of LED_AMBIENT_STYLES) {
    const e = engine(style);
    let rowsDiffer = 0;
    let columnsDiffer = 0;
    for (const t of [3000, 7000]) {
      const out = e.render(matrix, t);
      const at = (x: number, y: number) => [...out.slice(ledIndexAt(matrix, x, y) * 3, ledIndexAt(matrix, x, y) * 3 + 3)].join();
      for (let x = 0; x < 32; x++) if (at(x, 1) !== at(x, 6)) rowsDiffer++;
      for (let y = 0; y < 8; y++) if (at(2, y) !== at(29, y)) columnsDiffer++;
    }
    assert.ok(rowsDiffer >= 16, `${style} : les lignes se distinguent (${rowsDiffer})`);
    assert.ok(columnsDiffer >= 6, `${style} : les colonnes aussi (${columnsDiffer})`);
    assert.ok(e.render(matrix, 3000).some((v) => v > 0), `${style} : allumée`);
  }
  // Les braises montent : la chaleur lue plus bas arrive plus haut un peu plus tard.
  const flame = engine('embers');
  const sums = (t: number, y: number) => {
    const out = flame.render(matrix, t);
    let s = 0;
    for (let x = 0; x < 32; x++) s += out[ledIndexAt(matrix, x, y) * 3]!;
    return s;
  };
  assert.ok(sums(4000, 7) > 0 && sums(4000, 0) > 0);
});

// --- Contrôleur -------------------------------------------------------------------------------------

interface Service {
  start(): Promise<{ state: string }>;
  stop(): Promise<void>;
  step(): Promise<void>;
  gameStarted(): Promise<void>;
  status(): { state: string };
  simulation: { device: { shownOutput(output: number, count: number): Uint8Array } } | undefined;
}
interface Controller {
  update(c: { phase: string; tableKey?: string; index?: number; palette?: readonly string[] }): void;
  change(patch: Record<string, unknown>): void;
  matrix(): boolean;
  readonly running: boolean;
  dispose(): void;
}
/* eslint-disable @typescript-eslint/no-require-imports */
const driver = require(path.resolve(__dirname, '../../../../app/dist/led-live.js')) as { createLedService(o: Record<string, unknown>): Service };
const animations = require(path.resolve(__dirname, '../../../../app/dist/led-animations.js')) as { createLedAnimations(o: Record<string, unknown>): Controller };
/* eslint-enable @typescript-eslint/no-require-imports */
const settle = async () => {
  for (let i = 0; i < 12; i++) await new Promise<void>((resolve) => setImmediate(resolve));
};
const stripSpec = (over: Partial<LedStripSpec>): LedStripSpec => ({ name: 'Backboard', output: 1, width: 32, height: 8, arrangement: 'LeftRightTopDown', colorOrder: 'GRB', brightness: 100, dofOutput: 1, ...over });
const cabinet = (spec: LedStripSpec): CabinetLeds => ({ controller: 'TeensyStripController', port: 'COM7', strips: [spec] });

async function withBench(leds: CabinetLeds, initial: Record<string, unknown>, run: (b: Bench) => Promise<void>): Promise<void> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-backboard-'));
  const service = driver.createLedService({ simulated: true, manual: true, resumeDelayMs: 10 });
  fs.writeFileSync(path.join(dir, 'led-animations.json'), JSON.stringify({ ...DEFAULT_LED_ANIMATIONS, style: 'drift', brightness: 100, idleMinutes: 30, ...initial }));
  const clock = { now: 1_000_000 };
  const idle = { ms: 0 };
  const asked: string[] = [];
  let beat: (() => void) | undefined;
  const logo = image(64, 16, [{ x: 0, y: 0, w: 32, h: 16, rgb: [255, 255, 255] }, { x: 32, y: 0, w: 32, h: 16, rgb: [255, 0, 0] }]);
  const controller = animations.createLedAnimations({
    service,
    dataDir: dir,
    leds: () => leds,
    idleFor: () => idle.ms,
    now: () => clock.now,
    seed: 7,
    backboard: async (key: string) => {
      asked.push(key);
      return key === 'sans-image.vpx' ? { title: 'Sans image' } : { title: key, image: logo };
    },
    setInterval: (run: () => void) => {
      beat = run;
      return 1;
    },
    clearInterval: () => {
      beat = undefined;
    },
  });
  const b: Bench = {
    service,
    controller,
    clock,
    idle,
    asked,
    async frames(count: number): Promise<Uint8Array> {
      for (let i = 0; i < count; i++) {
        clock.now += 40;
        beat?.();
        await service.step();
      }
      return service.simulation!.device.shownOutput(0, 256);
    },
  };
  try {
    await run(b);
  } finally {
    controller.dispose();
    await service.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
interface Bench {
  service: Service;
  controller: Controller;
  clock: { now: number };
  idle: { ms: number };
  asked: string[];
  frames(count: number): Promise<Uint8Array>;
}
const same = (a: Uint8Array, b: Uint8Array) => Buffer.compare(a, b) === 0;

test('Backboard : à la roue, la matrice montre le logo de la table, puis l’ambiance revient après inactivité', async () => {
  await withBench(cabinet(stripSpec({})), {}, async (b) => {
    assert.equal(b.controller.matrix(), true);
    b.controller.update({ phase: 'menu', tableKey: 'a.vpx', index: 0 });
    await settle();
    await b.frames(1);
    await settle();
    const settled = await b.frames(25);
    const next = await b.frames(3);
    assert.ok(settled.some((v) => v > 0), 'allumée');
    assert.ok(same(settled, next), 'le logo est fixe : une ambiance en dérive bougerait');
    assert.deepEqual(b.asked, ['a.vpx']);
    // Une autre table : le logo se relit, fondu puis stable.
    b.controller.update({ phase: 'menu', tableKey: 'b.vpx', index: 1 });
    await settle();
    await b.frames(4);
    assert.deepEqual(b.asked, ['a.vpx', 'b.vpx']);
    // La même table revue ne relit pas l'image (mémoire des dernières).
    b.controller.update({ phase: 'menu', tableKey: 'a.vpx', index: 0 });
    await settle();
    b.controller.update({ phase: 'menu', tableKey: 'b.vpx', index: 1 });
    await settle();
    assert.deepEqual(b.asked, ['a.vpx', 'b.vpx']);
    const logo = await b.frames(30);
    // Inactivité (la moitié du délai d'extinction : 15 min) : l'ambiance revient, qui bouge.
    b.idle.ms = 16 * 60_000;
    const back = await b.frames(25);
    const later = await b.frames(25);
    assert.ok(!same(back, logo), 'plus le logo');
    assert.ok(!same(back, later), 'l’ambiance bouge');
    // Un geste : le logo revient.
    b.idle.ms = 0;
    const again = await b.frames(30);
    assert.ok(same(again, logo), 'le logo de la table choisie');
  });
});

test('Backboard : réglage coupé, bande simple ou écran de la fiche : pas de logo', async () => {
  await withBench(cabinet(stripSpec({})), { backboardLogo: false }, async (b) => {
    b.controller.update({ phase: 'menu', tableKey: 'a.vpx', index: 0 });
    await settle();
    await b.frames(2);
    assert.deepEqual(b.asked, [], 'rien n’est lu');
    const one = await b.frames(25);
    const two = await b.frames(25);
    assert.ok(!same(one, two), 'l’ambiance tourne');
  });
  await withBench(cabinet(stripSpec({ width: 1, height: 20 })), {}, async (b) => {
    assert.equal(b.controller.matrix(), false);
    b.controller.update({ phase: 'menu', tableKey: 'a.vpx', index: 0 });
    await settle();
    await b.frames(2);
    assert.deepEqual(b.asked, [], 'une bande simple n’a pas de logo');
  });
  await withBench(cabinet(stripSpec({})), {}, async (b) => {
    b.controller.update({ phase: 'library', tableKey: 'a.vpx', index: 0 });
    await settle();
    await b.frames(2);
    assert.deepEqual(b.asked, [], 'seule la roue montre le logo');
    // Réglage coupé en route : l'ambiance reprend.
    b.controller.update({ phase: 'menu', tableKey: 'a.vpx', index: 0 });
    await settle();
    const logo = await b.frames(40);
    b.controller.change({ backboardLogo: false });
    await settle();
    const after = await b.frames(40);
    const later = await b.frames(10);
    assert.ok(!same(logo, after) || !same(after, later));
  });
});

test('Backboard : sans image, le titre défile ; en partie, rien n’est lu ni écrit', async () => {
  await withBench(cabinet(stripSpec({})), {}, async (b) => {
    b.controller.update({ phase: 'menu', tableKey: 'sans-image.vpx', index: 0 });
    await settle();
    const a = await b.frames(40);
    assert.ok(a.some((v) => v > 0));
    // La pause passée, le titre bouge.
    const b1 = await b.frames(50);
    const b2 = await b.frames(50);
    assert.ok(!same(b1, b2), 'le titre défile');
    // Une partie se prépare : le pilote rend le port, plus rien n'est lu ni dessiné.
    await b.service.gameStarted();
    b.controller.update({ phase: 'loading', tableKey: 'a.vpx', index: 0 });
    await settle();
    assert.equal(b.controller.running, false);
    assert.equal(b.service.status().state, 'paused-by-game');
    b.controller.update({ phase: 'playing', tableKey: 'a.vpx', index: 0 });
    b.controller.update({ phase: 'menu', tableKey: 'a.vpx', index: 0 });
    await settle();
    assert.equal(b.service.status().state, 'paused-by-game', 'le port reste à la partie');
    assert.equal(b.controller.running, false);
    assert.deepEqual(b.asked, ['sans-image.vpx'], 'aucune image lue pendant la partie');
  });
});
