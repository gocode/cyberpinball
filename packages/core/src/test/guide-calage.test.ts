// Calage de la vue de la table sur le dessin à plat du plateau (app\renderer\guide-calage.js) : les
// numéros du guide du jeu sont placés d'après le dessin, la vue redressée doit donc le recouvrir.
// Dessin inventé, vu avec une perspective connue, un autre éclairage et des objets posés dessus.

import assert from 'node:assert/strict';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

interface Gray {
  data: Float32Array;
  w: number;
  h: number;
}
const calage = require(path.join(REPO_ROOT, 'app', 'renderer', 'guide-calage.js')) as {
  gcCalibrate(flat: Gray, view: Gray): { turn: number; matrix: number[] } | undefined;
  gcApply(h: number[], x: number, y: number): [number, number];
  gcTurn(img: Gray, turn: number): Gray;
};

function random(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}

/** Plateau inventé : des aplats et des disques de toutes tailles. */
function drawing(seed: number, w = 270, h = 560): Gray {
  const r = random(seed);
  const data = new Float32Array(w * h).fill(90);
  for (let k = 0; k < 420; k++) {
    const cx = r() * w;
    const cy = r() * h;
    const rx = 3 + r() * 18;
    const ry = 3 + r() * 18;
    const round = r() < 0.5;
    const v = r() * 255;
    for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(h, cy + ry); y++) {
      for (let x = Math.max(0, Math.floor(cx - rx)); x < Math.min(w, cx + rx); x++) {
        if (!round || ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) data[y * w + x] = v;
      }
    }
  }
  return { data, w, h };
}

/** Des fractions du dessin aux fractions de la vue : le haut du plateau, plus loin, est plus étroit. */
const SEEN = [0.86, -0.035, 0.085, 0, 0.9, 0.045, 0, -0.07, 1];

function inverse(m: number[]): number[] {
  const [a, b, c, d, e, f, g, h, i] = m as [number, number, number, number, number, number, number, number, number];
  return [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d];
}

/** La vue de ce dessin : perspective, éclairage inégal, rampes et bumpers (des masses unies) dessus. */
function seen(flat: Gray, w = 300, h = 560): Gray {
  const back = inverse(SEEN);
  const data = new Float32Array(w * h).fill(8);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [u, v] = calage.gcApply(back, x / (w - 1), y / (h - 1));
      if (u < 0 || v < 0 || u > 1 || v > 1) continue;
      data[y * w + x] = flat.data[Math.round(v * (flat.h - 1)) * flat.w + Math.round(u * (flat.w - 1))]! * (0.45 + 0.4 * v) + 20;
    }
  }
  for (const [cx, cy, rx, ry] of [[60, 90, 45, 60], [220, 150, 35, 35], [150, 330, 14, 90]] as const) {
    for (let y = cy - ry; y < cy + ry; y++) for (let x = cx - rx; x < cx + rx; x++) data[y * w + x] = 200 - ((x + y) % 23);
  }
  return { data, w, h };
}

function offset(matrix: number[]): number {
  let worst = 0;
  for (const x of [0.1, 0.5, 0.9]) {
    for (const y of [0.1, 0.5, 0.9]) {
      const [a, b] = calage.gcApply(matrix, x, y);
      const [c, d] = calage.gcApply(SEEN, x, y);
      worst = Math.max(worst, Math.hypot(a - c, b - d));
    }
  }
  return worst;
}

const flat = drawing(11);
const view = seen(flat);

test('calage : la perspective de la vue est retrouvée malgré l’éclairage et les objets', () => {
  const found = calage.gcCalibrate(flat, view);
  assert.ok(found, 'vue non calée');
  assert.equal(found.turn, 0);
  assert.ok(offset(found.matrix) < 0.012, `écart ${offset(found.matrix)}`);
});

test('calage : une vidéo couchée est remise debout', () => {
  const found = calage.gcCalibrate(flat, calage.gcTurn(view, 3));
  assert.ok(found, 'vue non calée');
  assert.equal(found.turn, 1);
  assert.ok(offset(found.matrix) < 0.012, `écart ${offset(found.matrix)}`);
});

test('calage : la vue d’une autre table est refusée, le dessin reste', () => {
  assert.equal(calage.gcCalibrate(flat, seen(drawing(977))), undefined);
});
