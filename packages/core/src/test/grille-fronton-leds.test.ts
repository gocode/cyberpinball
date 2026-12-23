// LED de la grille du fronton (app/src/grille-fronton-leds.ts) : des bandes virtuelles animées comme les
// vraies, au menu comme en partie par la scène du haut-parleur (grillefronton-scene.ts) ; une image par haut-parleur.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { DEFAULT_LED_ANIMATIONS } from '../led-animations';

interface Frame {
  leds: 'ring' | 'matrix';
  width: number;
  height: number;
  left: Uint8Array;
  right: Uint8Array;
}

interface GrilleLedsModule {
  GRILLE_LED_GRIDS: Record<'ring' | 'matrix', { width: number; height: number }>;
  createGrilleLeds(deps: {
    settings(): typeof DEFAULT_LED_ANIMATIONS;
    wanted(): 'ring' | 'matrix' | undefined;
    send(frame: Frame): void;
    now?: () => number;
    setInterval?: (run: () => void, ms: number) => unknown;
    clearInterval?: (id: unknown) => void;
  }): {
    update(context: { phase: string; tableKey?: string; index?: number; tint?: string; palette?: readonly string[] }): void;
    startGame(options: { tap: { file: string }; script: string | undefined; color?: string; colors?: readonly string[] }): { stop(): void };
    refresh(): void;
    dispose(): void;
  };
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const load = () => require(path.resolve(__dirname, '../../../../app/dist/grille-fronton-leds.js')) as GrilleLedsModule;

/** Une minuterie à la main : tick() fait passer une image. */
function harness(wanted: () => 'ring' | 'matrix' | undefined) {
  let clock = 1_000_000;
  let run: (() => void) | undefined;
  let cleared = 0;
  const frames: Frame[] = [];
  const leds = load().createGrilleLeds({
    settings: () => ({ ...DEFAULT_LED_ANIMATIONS, enabled: false, brightness: 10 }),
    wanted,
    send: (f) => frames.push(f),
    now: () => clock,
    setInterval: (r) => ((run = r), 1),
    clearInterval: () => {
      run = undefined;
      cleared++;
    },
  });
  return {
    leds,
    frames,
    running: () => run !== undefined,
    cleared: () => cleared,
    tick(ms = 33) {
      clock += ms;
      run?.();
    },
  };
}

const lit = (bytes: Uint8Array) => bytes.some((v) => v > 0);

test('grille du fronton, LED : au menu, la scène anime l’anneau, le côté droit en miroir du gauche', () => {
  const h = harness(() => 'ring');
  h.leds.update({ phase: 'menu', tableKey: 'a', index: 0, tint: '#1fb5ad', palette: ['#1fb5ad', '#ff7a1a'] });
  assert.ok(h.running(), 'l’envoi démarre quand des LED sont voulues');
  for (let i = 0; i < 40; i++) h.tick();
  const f = h.frames.at(-1)!;
  assert.equal(f.leds, 'ring');
  assert.deepEqual([f.width, f.height], [96, 1]);
  assert.equal(f.left.length, 96 * 3);
  // Allumée même quand les LED de la borne sont éteintes ou basses : la grille a ses propres réglages d'éclat.
  assert.ok(lit(f.left), 'l’anneau est allumé');
  // Miroir autour de l'axe vertical de l'anneau, qui passe par sa première LED (en haut).
  for (let x = 0; x < 96; x++) for (let c = 0; c < 3; c++) assert.equal(f.right[((96 - x) % 96) * 3 + c], f.left[x * 3 + c]);
  // Les images changent : l'ambiance est animée.
  const before = Buffer.from(f.left).toString('hex');
  for (let i = 0; i < 60; i++) h.tick();
  h.leds.update({ phase: 'menu', tableKey: 'b', index: 1, tint: '#d8263a' });
  for (let i = 0; i < 10; i++) h.tick();
  assert.notEqual(Buffer.from(h.frames.at(-1)!.left).toString('hex'), before);
  h.leds.dispose();
});

test('grille du fronton, LED : la matrice a ses 24 × 18 LED ; plus de LED voulues, l’envoi s’arrête', () => {
  let wanted: 'ring' | 'matrix' | undefined = 'matrix';
  const h = harness(() => wanted);
  h.leds.update({ phase: 'menu', tint: '#2a6cf0' });
  h.tick();
  const f = h.frames.at(-1)!;
  assert.deepEqual([f.width, f.height, f.left.length], [24, 18, 24 * 18 * 3]);
  wanted = undefined;
  h.tick();
  assert.equal(h.running(), false);
  assert.ok(h.cleared() > 0);
  const sent = h.frames.length;
  h.leds.refresh();
  assert.equal(h.running(), false, 'refresh ne relance rien sans LED voulues');
  wanted = 'ring';
  h.leds.refresh();
  assert.ok(h.running(), 'réglage remis : l’envoi reprend');
  h.tick();
  assert.equal(h.frames.length, sent + 1);
  h.leds.dispose();
});

test('grille du fronton, LED : en partie, la scène des effets suit les évènements de la table, puis l’ambiance revient', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-grille-leds-'));
  const file = path.join(dir, 'tap.txt');
  fs.writeFileSync(file, '', 'latin1');
  const h = harness(() => 'ring');
  h.leds.update({ phase: 'menu', tint: '#1fb5ad' });
  const game = h.leds.startGame({ tap: { file }, script: undefined, color: '#ff7a1a', colors: ['#ff7a1a'] });
  // Le départ de la partie s'allume tout de suite, sans évènement de la table.
  h.tick();
  assert.ok(lit(h.frames.at(-1)!.left) || lit(h.frames.at(-1)!.right), 'le départ de la partie se voit');
  // Un sling gauche dans le fichier d'écoute : la grille gauche réagit.
  for (let i = 0; i < 90; i++) h.tick();
  fs.writeFileSync(file, 'E,103,1,1.000\n', 'latin1');
  await new Promise((resolve) => setTimeout(resolve, 50));
  h.tick();
  h.tick();
  assert.ok(lit(h.frames.at(-1)!.left), 'le sling gauche éclaire la grille gauche');
  game.stop();
  game.stop();
  for (let i = 0; i < 30; i++) h.tick();
  assert.ok(h.running(), 'après la partie, l’ambiance reprend');
  h.leds.dispose();
  assert.equal(h.running(), false);
  fs.rmSync(dir, { recursive: true, force: true });
});
