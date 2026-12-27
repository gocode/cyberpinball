// Lecture par bande de cadres : tests purs (géométrie, répartition par cadre, multijoueur) et, si les vraies captures
// d'une partie de Guardians (UnSpike) sont présentes sur ce poste, lecture de ces captures par la chaîne réelle.
// Les captures ne sont jamais dans le dépôt : sans elles, ce test saute.

import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import * as zlib from 'node:zlib';

import { keepDigitSizedShapes, readBandScore, scoreBand, SPIKE2_SCORE_FRAMES, SPIKE2_SCORE_ROWS, type BgraImage, type OcrLine } from '../unspike-dmd-score';

const rows = [
  { top: 0, bottom: 100 },
  { top: 100, bottom: 200 },
  { top: 200, bottom: 300 },
  { top: 300, bottom: 400 },
];
const lineAt = (top: number, ...texts: string[]): OcrLine => ({ words: texts.map((t, i) => ({ text: t, left: i * 100, top, width: 90, height: 60 })) });

function screen(width: number, height: number, draw: (x: number, y: number) => number): BgraImage {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set([draw(x, y), draw(x, y), draw(x, y), 255], (y * width + x) * 4);
  return { width, height, data };
}

test('bande : quatre cadres côte à côte, dans l\'ordre, sans se toucher', () => {
  assert.equal(SPIKE2_SCORE_FRAMES.length, 4);
  SPIKE2_SCORE_FRAMES.forEach((f, i) => {
    assert.ok(f.x0 < f.x1 && f.y0 < f.y1 && f.x0 >= 0 && f.x1 <= 1 && f.y1 <= 1);
    if (i) assert.ok(f.x0 > SPIKE2_SCORE_FRAMES[i - 1]!.x1);
  });
});

test('bande : une image trop petite ou sans forme d\'écran ne donne pas de bande', () => {
  assert.equal(scoreBand(screen(320, 240, () => 0), 'binaire'), undefined);
  assert.equal(scoreBand(screen(1920, 100, () => 0), 'binaire'), undefined);
  const band = scoreBand(screen(1920, 1080, () => 0), 'binaire');
  assert.ok(band && band.rows.length === 4);
  assert.ok(band.rows.every((r, i) => r.bottom > r.top && (i === 0 || r.top === band.rows[i - 1]!.bottom)));
});

test('bande copiée seule (SPIKE2_SCORE_ROWS) : la même image que lue dans la fenêtre entière', () => {
  // La lecture ne copie plus que ces lignes de l'écran : ce qu'elle lit ne doit pas changer.
  const draw = (x: number, y: number) => (x * 7 + y * 13) % 251;
  for (const [w, h] of [
    [1920, 1080],
    [1366, 768],
    [2560, 1440],
  ] as const) {
    const whole = screen(w, h, draw);
    const top = Math.floor(SPIKE2_SCORE_ROWS.y0 * h);
    const bottom = Math.ceil(SPIKE2_SCORE_ROWS.y1 * h);
    assert.ok(bottom - top < h * 0.12, 'une bande, pas la fenêtre');
    const slice = screen(w, bottom - top, (x, y) => draw(x, y + top));
    for (const variant of ['binaire', 'gris'] as const) {
      assert.deepEqual(scoreBand(slice, variant, { top, height: h }), scoreBand(whole, variant), `${w}x${h} ${variant}`);
    }
    assert.equal(scoreBand(slice, 'binaire', { top: top + 40, height: h }), undefined, 'bande décalée : rien plutôt qu\'un cadre coupé');
  }
});

test('bande : un cadre vide (noir uni) ne donne aucun texte noir', () => {
  const band = scoreBand(screen(1920, 1080, () => 0), 'binaire')!;
  assert.ok(band.image.data.every((v) => v === 255));
});

test('bande : seul le cadre du joueur 1 compte, un nombre dans un autre cadre rend la lecture ambiguë', () => {
  assert.deepEqual(readBandScore([lineAt(10, '1', '220')], rows), { kind: 'score', value: 1220 });
  assert.deepEqual(readBandScore([lineAt(110, '1', '220')], rows), { kind: 'none' });
  assert.deepEqual(readBandScore([lineAt(10, '1', '220'), lineAt(110, '5', '000')], rows), { kind: 'ambiguous', values: [1220] });
  assert.deepEqual(readBandScore([lineAt(10, '1', '220'), lineAt(210, 'APPUYEZ', 'SUR', 'START')], rows), { kind: 'score', value: 1220 });
  assert.deepEqual(readBandScore([], rows), { kind: 'none' });
});

test('keepDigitSizedShapes : efface filets, virgules et points, garde les formes de la hauteur des chiffres', () => {
  const w = 200;
  const h = 100;
  const data = new Uint8Array(w * h).fill(255);
  const box = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data[y * w + x] = 0;
  };
  box(2, 0, 5, 100); // filet de cadre
  box(30, 20, 60, 80); // chiffre
  box(70, 20, 100, 80); // chiffre
  box(110, 70, 118, 90); // virgule
  const out = keepDigitSizedShapes({ width: w, height: h, data });
  assert.equal(out.data[50 * w + 3], 255);
  assert.equal(out.data[50 * w + 45], 0);
  assert.equal(out.data[50 * w + 85], 0);
  assert.equal(out.data[80 * w + 113], 255);
});

// ─── Vraies captures (hors dépôt) ───
function decodeGray(file: string): { width: number; height: number; data: Uint8Array } {
  const b = fs.readFileSync(file);
  let p = 8;
  let width = 0;
  let height = 0;
  const idat: Buffer[] = [];
  while (p < b.length) {
    const len = b.readUInt32BE(p);
    const type = b.toString('latin1', p + 4, p + 8);
    const d = b.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') {
      width = d.readUInt32BE(0);
      height = d.readUInt32BE(4);
      assert.equal(d[9], 0);
    }
    if (type === 'IDAT') idat.push(d);
    p += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const out = new Uint8Array(width * height);
  const stride = width + 1;
  for (let y = 0; y < height; y++) {
    const f = raw[y * stride]!;
    for (let x = 0; x < width; x++) {
      const v = raw[y * stride + 1 + x]!;
      const a = x ? out[y * width + x - 1]! : 0;
      const u = y ? out[(y - 1) * width + x]! : 0;
      const c = x && y ? out[(y - 1) * width + x - 1]! : 0;
      let r: number;
      if (f === 0) r = v;
      else if (f === 1) r = v + a;
      else if (f === 2) r = v + u;
      else if (f === 3) r = v + ((a + u) >> 1);
      else {
        const pp = a + u - c;
        const pa = Math.abs(pp - a);
        const pb = Math.abs(pp - u);
        const pc = Math.abs(pp - c);
        r = v + (pa <= pb && pa <= pc ? a : pb <= pc ? u : c);
      }
      out[y * width + x] = r & 255;
    }
  }
  return { width, height, data: out };
}

const REAL = process.env.CP_UNSPIKE_CAPTURES ?? path.join(__dirname, '..', '..', '..', '..', 'tmp', 'unspike-essai-20261214', 'unspike-dmd');
const APP = path.join(__dirname, '..', '..', '..', '..', 'app', 'dist', 'unspike-dmd-score.js');
const hasReal = process.platform === 'win32' && fs.existsSync(REAL) && fs.existsSync(APP);

test('vraies captures de Guardians (UnSpike) : 9 803 710 et 1 220 lus, les écrans d\'attente ne donnent rien', { skip: !hasReal && 'captures absentes de ce poste' }, async () => {
  const D = require(APP);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-bande-'));
  const recognizer = D.windowsRecognizer(dir, () => undefined);
  let seq = 0;
  try {
    for (const [suffix, expected] of [['03', 1220], ['07', 9803710], ['01', undefined], ['02', undefined], ['04', undefined], ['06', undefined], ['08', undefined]] as const) {
      const name = fs.readdirSync(REAL).find((f) => f.endsWith(`-${suffix}.png`));
      if (!name) continue;
      // Les PNG sauvegardés portent une marge de 24 px de chaque côté : on la retire pour retrouver l'écran de 1920x1080.
      const g = decodeGray(path.join(REAL, name));
      const width = g.width - 48;
      const height = g.height - 48;
      const img = screen(width, height, (x, y) => g.data[(y + 24) * g.width + x + 24]!);
      const band = scoreBand(img, 'binaire')!;
      const file = path.join(dir, `b-${suffix}-${++seq}.png`);
      fs.writeFileSync(file, require('../unspike-dmd-score').encodeGrayPng(band.image));
      const lines = await recognizer.recognize(file);
      assert.ok(lines, `reconnaissance indisponible : ${recognizer.failure?.() ?? ''}`);
      const reading = readBandScore(lines, band.rows);
      if (expected) assert.deepEqual(reading, { kind: 'score', value: expected }, `capture ${suffix}`);
      else assert.notEqual(reading.kind, 'score', `capture ${suffix}`);
    }
  } finally {
    recognizer.stop();
  }
});

test('bande : compteur au milieu du texte et fragment du second joueur ne valident pas un score', () => {
  assert.deepEqual(readBandScore([lineAt(10, 'JOUEUR', '1'), lineAt(30, '12')], rows), { kind: 'none' });
  assert.deepEqual(readBandScore([lineAt(10, 'Mon'), lineAt(30, '19'), lineAt(60, 'USA')], rows), { kind: 'none' });
  assert.deepEqual(readBandScore([lineAt(10, '740'), lineAt(110, 'ss.710')], rows), { kind: 'ambiguous', values: [740] });
  assert.deepEqual(readBandScore([lineAt(10, '3', '350', 'eee'), lineAt(110, '5', '000')], rows), { kind: 'ambiguous', values: [5000] }, 'plusieurs joueurs, pas une simple lecture ratée');
  assert.deepEqual(readBandScore([lineAt(10, '30')], rows), { kind: 'score', value: 30 });
});
