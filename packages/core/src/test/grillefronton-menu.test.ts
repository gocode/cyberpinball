// LED de la Grille du fronton à la roue (grillefronton-menu.ts). retour d'essai, 22/12/2026 (v6) : une « rosace
// multicolore arc-en-ciel qui correspond pas du tout à la table », pas assez de « fun » (scintillements, flashs,
// cercles concentriques, gouttes à la Matrix), et une animation qui suive la thématique de la table.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FullDmdWorld } from '../fulldmdbackdrop';
import { createGrilleMenuScene, type GrilleMenuScene } from '../grillefronton-menu';
import { grilleMenuPalette, type GrilleSceneGrid } from '../grillefronton-scene';

const RING: GrilleSceneGrid = { width: 96, height: 1 };
const MATRIX: GrilleSceneGrid = { width: 24, height: 18 };
const WORLDS: FullDmdWorld[] = ['circuit', 'tempete', 'abysses', 'espace', 'vitesse', 'scene', 'lumieres', 'western', 'sortilege'];

function hue([r, g, b]: readonly number[]): { h: number; s: number; v: number } {
  const max = Math.max(r!, g!, b!);
  const min = Math.min(r!, g!, b!);
  const d = max - min;
  let h = 0;
  if (d > 0) h = max === r ? ((g! - b!) / d + 6) % 6 : max === g ? (b! - r!) / d + 2 : (r! - g!) / d + 4;
  return { h: h * 60, s: max ? d / max : 0, v: max / 255 };
}
const gap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

function frames(scene: GrilleMenuScene, grid: GrilleSceneGrid, from = 1000, to = 9000, step = 100): Uint8Array[] {
  const out: Uint8Array[] = [];
  for (let t = from; t <= to; t += step) out.push(scene.render('left', grid, t));
  return out;
}

test("palette de la roue : une teinte, celle de la table, jamais les couleurs voisines sur le cercle (rosace de la v6)", () => {
  // Rouge de table, visuel bleu et or : la palette reste rouge.
  const red = grilleMenuPalette('#c81e19', ['#2a6cff', '#f0c020', '#20c040']);
  for (const c of [red.primary, red.secondary, red.accent]) {
    const { h, s } = hue(c);
    if (s > 0.2) assert.ok(gap(h, 2) < 32, `teinte ${h.toFixed(0)}° hors du rouge`);
  }
  // Une deuxième couleur voisine entre (bleu et cyan) ; la couleur de la table l'emporte sur le visuel.
  const blue = grilleMenuPalette('#1e8cff', ['#20b0ff']);
  assert.ok(gap(hue(blue.secondary).h, hue(blue.primary).h) < 32);
  assert.ok(gap(hue(blue.primary).h, 210) < 15);
  // Sans couleur de table utile (gris), la première mesure saturée ; sans rien, le cyan de Cyber Pinball.
  assert.ok(gap(hue(grilleMenuPalette('#808080', ['#ff8000']).primary).h, 30) < 8);
  assert.deepEqual(grilleMenuPalette(undefined).primary, [0, 230, 190]);
});

test('roue : chaque monde, matrice et anneau, reste dans la teinte de la table', () => {
  const palette = grilleMenuPalette('#c81e19', ['#2a6cff', '#f0c020']);
  for (const world of WORLDS)
    for (const grid of [MATRIX, RING]) {
      const scene = createGrilleMenuScene(palette, { world, table: 'Medieval Madness' });
      scene.gesture('arrive', 1000);
      for (const f of frames(scene, grid, 1000, 7000, 150))
        for (let i = 0; i < f.length; i += 3) {
          const { h, s, v } = hue([f[i]!, f[i + 1]!, f[i + 2]!]);
          // Les éclats tirent vers le blanc (saturation basse) : seule une couleur franche compte.
          if (s > 0.35 && v > 0.12) assert.ok(gap(h, 2) < 35, `${world} ${grid.height > 1 ? 'matrice' : 'anneau'} : ${h.toFixed(0)}° sur une table rouge`);
        }
    }
});

test('roue : chaque monde anime (contraste, mouvement), sans rester éteint ni tout allumé', () => {
  const palette = grilleMenuPalette('#1e8cff');
  for (const world of WORLDS)
    for (const grid of [MATRIX, RING]) {
      const scene = createGrilleMenuScene(palette, { world, table: 'Twilight Zone' });
      const list = frames(scene, grid, 1000, 13000, 100);
      let peak = 0;
      let change = 0;
      let mean = 0;
      list.forEach((f, k) => {
        let sum = 0;
        for (let i = 0; i < f.length; i++) {
          peak = Math.max(peak, f[i]!);
          sum += f[i]!;
          if (k) change += Math.abs(f[i]! - list[k - 1]![i]!);
        }
        mean += sum / f.length / list.length;
      });
      const name = `${world} ${grid.height > 1 ? 'matrice' : 'anneau'}`;
      assert.ok(peak > 200, `${name} : pas d'éclat (${peak})`);
      assert.ok(mean < 110, `${name} : trop uniforme (${mean.toFixed(0)})`);
      assert.ok(change / (list.length - 1) / list[0]!.length > 1.5, `${name} : immobile`);
    }
});

test('roue : une table garde son animation (stable), le haut-parleur droit en miroir du gauche', () => {
  const palette = grilleMenuPalette('#20c040');
  const a = createGrilleMenuScene(palette, { world: 'circuit', table: 'Attack from Mars' });
  const b = createGrilleMenuScene(palette, { world: 'circuit', table: 'Attack from Mars' });
  for (const t of [1000, 2500, 4000]) assert.deepEqual(a.render('left', MATRIX, t), b.render('left', MATRIX, t));
  for (const world of WORLDS) {
    const c = createGrilleMenuScene(palette, { world, table: 'Attack from Mars' });
    c.gesture('arrive', 1000);
    for (const t of [1300, 2600, 4100]) {
      const l = c.render('left', MATRIX, t);
      const r = c.render('right', MATRIX, t);
      for (let y = 0; y < 18; y++)
        for (let x = 0; x < 24; x++)
          for (let ch = 0; ch < 3; ch++) assert.equal(r[(y * 24 + 23 - x) * 3 + ch], l[(y * 24 + x) * 3 + ch], world);
      const lr = c.render('left', RING, t);
      const rr = c.render('right', RING, t);
      for (let x = 0; x < 96; x++) for (let ch = 0; ch < 3; ch++) assert.equal(rr[((96 - x) % 96) * 3 + ch], lr[x * 3 + ch], world);
    }
  }
});

test("roue : les gestes (arrivée, fiche, ouverture) éclairent par-dessus l'animation", () => {
  const palette = grilleMenuPalette('#ff2080');
  for (const kind of ['arrive', 'fiche', 'intro'] as const) {
    const calm = createGrilleMenuScene(palette, { world: 'abysses', table: 'Fish Tales' });
    const lit = createGrilleMenuScene(palette, { world: 'abysses', table: 'Fish Tales' });
    calm.render('left', MATRIX, 1000);
    lit.render('left', MATRIX, 1000);
    lit.gesture(kind, 1000);
    const sum = (f: Uint8Array) => f.reduce((s, v) => s + v, 0);
    assert.ok(sum(lit.render('left', MATRIX, 1250)) > sum(calm.render('left', MATRIX, 1250)) * 1.1, kind);
  }
});
