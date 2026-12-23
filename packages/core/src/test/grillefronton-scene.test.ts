// Effets des LED de la Grille du fronton en partie (grillefronton-scene.ts) : aucun bord franc entre deux
// LED voisines, de la lumière pour chaque évènement, jamais la moitié du haut-parleur allumée sur l'autre éteinte
// (retour d'essai, 21/12/2026, Medieval Madness), et de la cohérence : sur une table, un évènement garde sa
// forme et sa couleur, celle du DOF quand la config en donne une (second retour du même jour).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DofEventKind } from '../dof-evenements-script';
import { dofKindColors, parseDofIni } from '../dof-repli';
import { createGrilleScene, grillePalette, grilleSceneEffects, grilleSceneSignature, type GrilleEffect, type GrilleSceneGrid } from '../grillefronton-scene';

const PALETTE = { primary: [230, 40, 20], secondary: [255, 170, 0], accent: [60, 120, 255] } as const;
const RING: GrilleSceneGrid = { width: 96, height: 1 };
const MATRIX: GrilleSceneGrid = { width: 24, height: 18 };
const KINDS: DofEventKind[] = ['flipper', 'sling', 'bumper', 'launch', 'ball-start', 'drain', 'kicker', 'target', 'spinner', 'ramp', 'rollover', 'award', 'jackpot', 'multiball', 'tilt', 'game-start', 'game-over', 'flasher', 'other'];

/** La forme imposée à un évènement, tirages fixes. */
function forced(kind: DofEventKind, effect: GrilleEffect) {
  return { effects: { [kind]: effect }, random: () => 0.37 };
}

/** Les plus grands écarts (0..1) entre deux LED voisines : de luminosité, et d'un canal (dégradé de couleur). */
function maxStep(frame: Uint8Array, grid: GrilleSceneGrid): { light: number; channel: number } {
  let light = 0;
  let channel = 0;
  const at = (x: number, y: number, ch: number) => frame[(y * grid.width + x) * 3 + ch]! / 255;
  const luma = (x: number, y: number) => 0.3 * at(x, y, 0) + 0.59 * at(x, y, 1) + 0.11 * at(x, y, 2);
  const pair = (x: number, y: number, x2: number, y2: number) => {
    light = Math.max(light, Math.abs(luma(x, y) - luma(x2, y2)));
    for (let ch = 0; ch < 3; ch++) channel = Math.max(channel, Math.abs(at(x, y, ch) - at(x2, y2, ch)));
  };
  for (let y = 0; y < grid.height; y++)
    for (let x = 0; x < grid.width; x++) {
      if (grid.height === 1) pair(x, y, (x + 1) % grid.width, y);
      else {
        if (x + 1 < grid.width) pair(x, y, x + 1, y);
        if (y + 1 < grid.height) pair(x, y, x, y + 1);
      }
    }
  return { light, channel };
}

const light = (frame: Uint8Array) => frame.reduce((s, v) => s + v, 0) / frame.length / 255;

test('aucun bord franc : deux LED voisines ne passent jamais d\'allumée à éteinte, pour chaque effet', () => {
  for (const kind of KINDS)
    for (const effect of grilleSceneEffects(kind)) {
      if (effect === 'strobe') continue; // tout le haut-parleur à la fois : uni
      // Plusieurs tables : chacune donne sa teinte fixe à l'évènement, aucune ne doit faire de bord franc.
      for (const table of [undefined, 'mm_109c', 'gotg']) for (const grid of [RING, MATRIX]) {
        const scene = createGrilleScene(PALETTE, { ...forced(kind, effect), table });
        scene.trigger(kind, 'left', 1000);
        for (let t = 1000; t < 4000; t += 23) {
          for (const side of ['left', 'right'] as const) {
            const step = maxStep(scene.render(side, grid, t), grid);
            const where = `${table ?? 'palette'} / ${kind} / ${effect} / ${grid.height === 1 ? 'anneau' : 'matrice'} / ${side} à ${t - 1000} ms`;
            assert.ok(step.light <= 0.35, `${where} : écart de luminosité ${step.light.toFixed(2)}`);
            assert.ok(step.channel <= 0.6, `${where} : écart de couleur ${step.channel.toFixed(2)}`);
          }
        }
      }
    }
});

test('chaque évènement allume le haut-parleur, au-dessus de la lueur de fond', () => {
  for (const kind of KINDS)
    for (const grid of [RING, MATRIX]) {
      const calm = createGrilleScene(PALETTE, () => 0.5);
      const scene = createGrilleScene(PALETTE, () => 0.5);
      scene.trigger(kind, 'center', 1000);
      let gain = 0;
      for (let t = 1000; t < 1600; t += 20) gain = Math.max(gain, light(scene.render('left', grid, t)) - light(calm.render('left', grid, t)));
      assert.ok(gain > 0.04, `${kind} : ${gain.toFixed(3)}`);
    }
});

/** Part de chaque canal dans la lumière d'une image (teinte moyenne). */
function tint(frame: Uint8Array): [number, number, number] {
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < frame.length; i += 3) { r += frame[i]!; g += frame[i + 1]!; b += frame[i + 2]!; }
  const sum = r + g + b || 1;
  return [r / sum, g / sum, b / sum];
}

test('cohérence : sur une table, le même évènement garde sa forme et sa couleur', () => {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const scene = createGrilleScene(PALETTE, { table: 'mm_109c', random });
  const quiet = createGrilleScene(PALETTE, { table: 'mm_109c', random });
  const tints: [number, number, number][] = [];
  for (let i = 0; i < 12; i++) {
    const at = 10000 * (i + 1);
    scene.trigger('bumper', 'center', at);
    // La lumière de l'évènement seule : l'image moins la lueur de fond au même instant.
    const f = scene.render('left', MATRIX, at + 150);
    const calm = quiet.render('left', MATRIX, at + 150);
    tints.push(tint(f.map((v, k) => Math.max(0, v - calm[k]!))));
  }
  for (const t of tints) for (let ch = 0; ch < 3; ch++) assert.ok(Math.abs(t[ch]! - tints[0]![ch]!) < 0.12, `teinte ${t.map((x) => x.toFixed(2))} contre ${tints[0]!.map((x) => x.toFixed(2))}`);
  // Une seule forme par évènement, la même d'une partie à l'autre.
  assert.deepEqual(grilleSceneSignature('mm_109c'), grilleSceneSignature('mm_109c'));
});

test('d\'une table à l\'autre, les formes changent ; sur une table, bumper et sling diffèrent', () => {
  const tables = ['mm_109c', 'afm_113b', 'tz_94h', 'mb_106b', 'ij_l7', 'Galaxy', 'Dark Princess', 'taf_l7'];
  const bumpers = new Set(tables.map((t) => grilleSceneSignature(t).bumper));
  assert.ok(bumpers.size >= 2, `${bumpers.size} forme(s) de bumper sur ${tables.length} tables`);
  for (const t of tables) {
    const sig = grilleSceneSignature(t);
    assert.notEqual(sig.bumper, sig.sling, t);
    for (const [kind, effect] of Object.entries(sig)) assert.ok(grilleSceneEffects(kind as DofEventKind).includes(effect!), `${t} / ${kind}`);
  }
});

test('la couleur DOF de la table l\'emporte pour son évènement', () => {
  const blue = createGrilleScene(PALETTE, { table: 'mm_109c', colors: { bumper: [0, 40, 255] }, random: () => 0.5 });
  const calm = createGrilleScene(PALETTE, { table: 'mm_109c', random: () => 0.5 });
  blue.trigger('bumper', 'center', 1000);
  const f = blue.render('left', MATRIX, 1150);
  const c = calm.render('left', MATRIX, 1150);
  const t = tint(f.map((v, k) => Math.max(0, v - c[k]!)));
  assert.ok(t[2] > t[0] && t[2] > 0.45, `teinte ${t.map((x) => x.toFixed(2))}`);
});

test('couleurs DOF par sorte d\'évènement : la couleur la plus employée du déclencheur', () => {
  const ini = parseDofIni(['[Colors DOF]', 'Blue=#0000ffff', 'Orange=#ff8000ff', 'Red=255,0,0', '[Config DOF]', 'mm,E101 Blue AL0 AT0 AW100 AH100/E102 Orange,E101 Blue,S9 Red 300,E150 White'].join('\r\n'), 30);
  const classes = new Map([
    ['E101', { kind: 'bumper' as const, side: 'center' as const }],
    ['E102', { kind: 'sling' as const, side: 'left' as const }],
    ['S9', { kind: 'drain' as const, side: 'center' as const }],
    ['E150', { kind: 'other' as const, side: 'center' as const }],
  ]);
  assert.deepEqual(dofKindColors([ini], ['mm_109c'], classes), { bumper: '#0000ff', sling: '#ff8000', drain: '#ff0000' });
  assert.deepEqual(dofKindColors([ini], ['tz_94h'], classes), {});
});

test('jamais une moitié allumée et l\'autre éteinte (bumper, sling, flipper en matrice)', () => {
  for (const kind of ['bumper', 'sling', 'flipper'] as const)
    for (const effect of grilleSceneEffects(kind)) {
      const scene = createGrilleScene(PALETTE, forced(kind, effect));
      scene.trigger(kind, 'left', 1000);
      for (let t = 1040; t < 1400; t += 40) {
        const f = scene.render('left', MATRIX, t);
        const rows = Array.from({ length: MATRIX.height }, (_, y) => {
          let s = 0;
          for (let x = 0; x < MATRIX.width; x++) for (let ch = 0; ch < 3; ch++) s += f[(y * MATRIX.width + x) * 3 + ch]!;
          return s / (MATRIX.width * 3 * 255);
        });
        for (let y = 1; y < rows.length; y++) assert.ok(Math.abs(rows[y]! - rows[y - 1]!) < 0.25, `${kind} / ${effect} à ${t - 1000} ms, ligne ${y}`);
      }
    }
});

test('hors évènement, une lueur de fond aux couleurs de la table : jamais tout éteint', () => {
  const scene = createGrilleScene(PALETTE);
  for (const grid of [RING, MATRIX]) {
    const f = scene.render('left', grid, 5000);
    assert.ok(light(f) > 0.02 && light(f) < 0.2, String(light(f)));
  }
});

/** Teinte (0..1) et saturation d'une couleur. */
function hueSat(c: readonly number[]): [number, number] {
  const [r, g, b] = c as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return [0, 0];
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, d / max];
}
const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 1 - Math.abs(a - b));

test('palette de la grille : les couleurs de la table seules, franches (Terror, Fish Tales, 22/12/2026)', () => {
  // Une table d'une seule couleur rouge : aucune teinte voisine (le vert venait de là).
  const red = grillePalette('#b01818', ['#a02020']);
  for (const c of [red.primary, red.secondary, red.accent]) assert.ok(hueGap(hueSat(c)[0], 0) < 0.04, String(c));
  // Couleurs ternes d'un visuel (ocre, bleu gris) : la même teinte, saturation relevée.
  const dull = grillePalette(undefined, ['#a08860', '#607080']);
  assert.ok(hueGap(hueSat(dull.primary)[0], hueSat([160, 136, 96])[0]) < 0.02);
  assert.ok(hueSat(dull.primary)[1] >= 0.7 && hueSat(dull.secondary)[1] >= 0.6, JSON.stringify(dull));
  // Gris et noirs ne disent rien de la table : écartés.
  const grey = grillePalette('#1060e0', ['#808080', '#101010']);
  assert.ok(hueGap(hueSat(grey.primary)[0], hueSat([16, 96, 224])[0]) < 0.02);
});

test('couleurs franches sur la matrice : les effets qui se croisent ne blanchissent pas (retour d’essai, 22/12/2026)', () => {
  let r = 7;
  const random = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  const scene = createGrilleScene(grillePalette('#c08020', ['#c8902a', '#6a2a10', '#3050a0']), { table: 'mm_109c', random });
  const kinds: DofEventKind[] = ['bumper', 'sling', 'flipper', 'target', 'ramp', 'kicker', 'spinner'];
  let lit = 0;
  let pale = 0;
  for (let t = 0; t < 20000; t += 33) {
    if (t % 300 === 0) scene.trigger(kinds[Math.floor(random() * kinds.length)]!, random() < 0.5 ? 'left' : 'right', t);
    const f = scene.render('left', MATRIX, t);
    for (let i = 0; i < f.length; i += 3) {
      if (Math.max(f[i]!, f[i + 1]!, f[i + 2]!) < 90) continue;
      lit++;
      if (hueSat([f[i]!, f[i + 1]!, f[i + 2]!])[1] < 0.5) pale++;
    }
  }
  assert.ok(lit > 200, String(lit));
  assert.ok(pale / lit < 0.1, `${pale} pâles sur ${lit}`);
});
