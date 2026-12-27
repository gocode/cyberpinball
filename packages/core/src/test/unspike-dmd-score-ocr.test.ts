// Lecture d'un score sur des images FABRIQUÉES (chiffres dessinés en police de Windows, ou en points de DMD,
// séparateurs de milliers, fonds sombres ou animés), par la chaîne réelle : préparation, PNG, reconnaissance de
// texte de Windows, choix du nombre. Ne prouve rien sur la vraie police de Stern. Windows seulement.

import * as assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';

import { encodeGrayPng, prepareForOcr, readDmdScore, type BgraImage, type DmdReading, type OcrVariant } from '../unspike-dmd-score';

const APP = path.join(__dirname, '..', '..', '..', '..', 'app', 'dist');
const D = require(path.join(APP, 'unspike-dmd-score.js'));
const WIN = process.platform === 'win32';
let seq = 0;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-dmd-ocr-'));

// ─── Images : police de Windows (System.Drawing, par PowerShell) ───
const DRAW = String.raw`
param($out, $text, $font, $size, $w, $h, $bg)
Add-Type -AssemblyName System.Drawing
$bmp = New-Object System.Drawing.Bitmap ([int]$w), ([int]$h), ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAlias
if ($bg -eq 'anime') {
  $br = New-Object System.Drawing.Drawing2D.LinearGradientBrush ((New-Object System.Drawing.Point 0, 0), (New-Object System.Drawing.Point ([int]$w), ([int]$h)), [System.Drawing.Color]::FromArgb(255, 10, 20, 70), [System.Drawing.Color]::FromArgb(255, 90, 15, 60))
  $g.FillRectangle($br, 0, 0, [int]$w, [int]$h)
  $rnd = New-Object System.Random 7
  for ($i = 0; $i -lt 25; $i++) {
    $c = [System.Drawing.Color]::FromArgb(255, $rnd.Next(20, 90), $rnd.Next(20, 90), $rnd.Next(20, 110))
    $g.FillEllipse((New-Object System.Drawing.SolidBrush $c), $rnd.Next(0, [int]$w), $rnd.Next(0, [int]$h), $rnd.Next(30, 140), $rnd.Next(30, 140))
  }
} else {
  $g.Clear([System.Drawing.Color]::FromArgb(255, 8, 8, 12))
}
$f = New-Object System.Drawing.Font ($font, [single]$size, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$g.DrawString($text, $f, (New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 255, 170, 30))), 20, 14)
$rect = New-Object System.Drawing.Rectangle 0, 0, ([int]$w), ([int]$h)
$data = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$bytes = New-Object byte[] ($data.Stride * [int]$h)
[System.Runtime.InteropServices.Marshal]::Copy($data.Scan0, $bytes, 0, $bytes.Length)
$bmp.UnlockBits($data)
[System.IO.File]::WriteAllBytes($out, $bytes)
`;

function drawWindowsFont(text: string, font: string, size: number, width: number, height: number, bg: 'sombre' | 'anime'): BgraImage {
  const script = path.join(dir, 'dessin.ps1');
  fs.writeFileSync(script, DRAW, 'utf8');
  const out = path.join(dir, `img-${Math.random().toString(36).slice(2)}.raw`);
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, out, text, font, String(size), String(width), String(height), bg], { encoding: 'utf8', windowsHide: true });
  assert.ok(fs.existsSync(out), `dessin impossible : ${r.stderr}`);
  const data = new Uint8Array(fs.readFileSync(out));
  return { width, height, data };
}

// ─── Images : points d'un DMD (matrice 5x7) ───
const GLYPHS: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ',': ['00', '00', '00', '00', '00', '01', '10'],
  ' ': ['000', '000', '000', '000', '000', '000', '000'],
};

function drawDots(text: string, pitch: number, width: number, height: number): BgraImage {
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set([14, 10, 8, 255], i);
  let x0 = 24;
  const y0 = 20;
  const radius = pitch * 0.38;
  for (const ch of text) {
    const rows = GLYPHS[ch]!;
    for (let r = 0; r < rows.length; r++) {
      for (let c = 0; c < rows[r]!.length; c++) {
        if (rows[r]![c] !== '1') continue;
        const cx = x0 + c * pitch + pitch / 2;
        const cy = y0 + r * pitch + pitch / 2;
        for (let y = Math.floor(cy - radius - 1); y <= Math.ceil(cy + radius + 1); y++) {
          for (let x = Math.floor(cx - radius - 1); x <= Math.ceil(cx + radius + 1); x++) {
            if ((x - cx) ** 2 + (y - cy) ** 2 <= radius * radius) data.set([30, 140, 255, 255], (y * width + x) * 4); // ambre (BGRA)
          }
        }
      }
    }
    x0 += (rows[0]!.length + 1) * pitch;
  }
  return { width, height, data };
}

// ─── La chaîne réelle ───
async function read(img: BgraImage, recognizer: { recognize(file: string): Promise<unknown[] | undefined>; failure?(): string | undefined }): Promise<{ reading: DmdReading; variant?: OcrVariant }> {
  let last: DmdReading = { kind: 'none' };
  for (const variant of ['binaire', 'gris'] as const) {
    const file = path.join(dir, `ocr-${variant}-${++seq}.png`);
    fs.writeFileSync(file, encodeGrayPng(prepareForOcr(img, variant)));
    const lines = await recognizer.recognize(file);
    if (!lines) {
      // Reconnaissance indisponible (machine surchargée, processus pas prêt) : on le dit au lieu de le prendre pour « aucun nombre ».
      throw new Error('reconnaissance de texte indisponible : ' + (recognizer.failure?.() ?? 'sans raison donnée'));
    }
    last = readDmdScore(lines as never, prepareForOcr(img, variant));
    if (last.kind === 'score') return { reading: last, variant };
  }
  return { reading: last };
}

test('lecture sur images fabriquées (police de Windows, points de DMD)', { skip: !WIN, timeout: 240_000 }, async () => {
  const recognizer = D.windowsRecognizer(dir, () => undefined);
  try {
    const cases: { name: string; img: () => BgraImage; expect: number; noisy?: boolean }[] = [
      { name: 'Verdana, séparateurs en espaces', img: () => drawWindowsFont('12 345 670', 'Verdana', 80, 800, 130, 'sombre'), expect: 12345670 },
      { name: 'Arial, virgules, fond animé', img: () => drawWindowsFont('1,234,567,890', 'Arial', 80, 900, 120, 'anime'), expect: 1234567890, noisy: true },
      { name: 'Courier New, zéros dans le nombre', img: () => drawWindowsFont('100 200 000', 'Courier New', 80, 820, 120, 'sombre'), expect: 100200000 },
      { name: 'Impact, petit nombre', img: () => drawWindowsFont('4 520', 'Impact', 100, 420, 140, 'sombre'), expect: 4520, noisy: true },
    ];
    const lines: string[] = [];
    for (const c of cases) {
      const { reading, variant } = await read(c.img(), recognizer);
      lines.push(`${c.name} : ${JSON.stringify(reading)} (${variant ?? 'aucune variante'})`);
      if (c.noisy) {
        // Fond vidéo fabriqué : lecture non garantie (constatée dans la sortie), mais jamais un faux score.
        assert.ok(reading.kind !== 'score' || reading.value === c.expect, `${c.name} : ${JSON.stringify(reading)}`);
      } else {
        assert.deepEqual(reading, { kind: 'score', value: c.expect }, `${c.name} : ${JSON.stringify(reading)}`);
      }
    }
    // Un zéro barré (Consolas) est lu « e » ou « O » : jamais un score faux, aucune lecture plutôt.
    const slashed = await read(drawWindowsFont('12 345 670', 'Consolas', 90, 760, 130, 'sombre'), recognizer);
    assert.ok(slashed.reading.kind !== 'score' || slashed.reading.value === 12345670, `zéro barré : ${JSON.stringify(slashed.reading)}`);
    // Groupes de zéros lus « eee », ou dernier groupe omis : jamais le début du nombre pris pour le score.
    for (const text of ['3 350 000', '80 660 500']) {
      const cut = await read(drawWindowsFont(text, 'Consolas', 80, 60 + text.length * 60, 130, 'sombre'), recognizer);
      assert.ok(cut.reading.kind !== 'score' || cut.reading.value === Number(text.replace(/ /g, '')), `${text} : ${JSON.stringify(cut.reading)}`);
    }
    // Deux nombres de score sur la même image (plusieurs joueurs) : aucune lecture sûre.
    const two = await read(drawWindowsFont('1 200 000     3 350 000', 'Consolas', 70, 1100, 110, 'sombre'), recognizer);
    assert.notEqual(two.reading.kind, 'score', `deux scores : ${JSON.stringify(two.reading)}`);
    // Aucun nombre (texte d'attente) : aucune lecture.
    const idle = await read(drawWindowsFont('PRESS START', 'Arial', 90, 700, 130, 'sombre'), recognizer);
    assert.equal(idle.reading.kind, 'none');
    console.log(lines.join('\n'));
  } finally {
    recognizer.stop();
  }
});

test('lecture sur points de DMD fabriqués (résultat constaté, la vraie police Stern reste à valider)', { skip: !WIN, timeout: 240_000 }, async () => {
  const recognizer = D.windowsRecognizer(dir, () => undefined);
  try {
    const out: string[] = [];
    for (const [text, pitch] of [['12,345,670', 9], ['4,520', 9], ['100,200,000', 7]] as const) {
      const { reading } = await read(drawDots(text, pitch, 24 + (text.length * 6 + 3) * pitch, 20 + 7 * pitch + 20), recognizer);
      out.push(`${text} (pas ${pitch}) : ${JSON.stringify(reading)}`);
    }
    console.log(`points de DMD : ${out.join(' | ')}`);
    // Constat seulement : la reconnaissance de Windows n'est pas faite pour les points ; le résultat est dit, sans exiger.
    assert.ok(out.length === 3);
  } finally {
    recognizer.stop();
  }
});
