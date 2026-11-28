// Reconnaissance des images du DMD sur une table Stern Spike (VPinSPA.Controller, sans ROM PinMAME
// ni FlexDMD), Ghostbusters LE le 28 novembre 2026 : l'image vient de Controller.RawDmdPixels.
// Invariants : un script VPinSPA reçoit la reconnaissance (source « spa »), un script sans source
// connue est refusé avec le blocage « source », le VBScript généré reconnaît les captures sur des
// niveaux 0 à 15.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { addCaptureWatch, captureBlock, captureSettings, captureWatchLines, findSpaController, sameCapture, type CaptureImage, type PupCapture } from '../pupcapture';
import { scriptCode } from '../vbscript';

const W = 128;
const H = 32;
const SCRIPT = [
  'Option Explicit',
  'LampTimer.Interval = -1',
  'Sub LampTimer_Timer()',
  '  UpdateLamps',
  'End Sub',
  'Sub LoadVPinSPA',
  '  Set Controller = CreateObject("VPinSPA.Controller")',
  '  Controller.GameName = cGameName',
  'End Sub',
  'Sub CyberPinball_PuPStart : On Error Resume Next : Set CyberPinball_PuP = CreateObject("PinUpPlayer.PinDisplay") : End Sub',
  '',
].join('\r\n');

function root(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-spa-'));
  fs.mkdirSync(path.join(dir, 'PuPCapture'));
  return dir;
}

test('VPinSPA.Controller : la reconnaissance est branchée sur RawDmdPixels, en 16 niveaux', () => {
  const code = scriptCode(SCRIPT);
  assert.equal(findSpaController(code), 'Controller');
  const settings = captureSettings(code, 'spagb_100', root(), 'CyberPinball_PuP') as PupCapture;
  assert.equal(settings.flex, 'Controller');
  assert.equal(settings.src, 'spa');
  assert.equal(settings.top, 15);
  assert.equal(settings.depth, 4);
  assert.equal(settings.timer, 'LampTimer');
  const image: CaptureImage = { id: 3, region: { x: 0, y: 0, w: W, h: H }, pixels: Uint8Array.from({ length: W * H }, (_, i) => (i % 16) * 17) };
  const lines = captureWatchLines([image], settings);
  const text = lines.join('\n');
  assert.match(text, /RawDmdPixels/);
  assert.doesNotMatch(text, /Controller\.DmdPixels/);
  // Le bloc relu garde la source ; changer de source refait la reconnaissance.
  const patched = addCaptureWatch(SCRIPT, 'LampTimer', lines)!;
  const block = captureBlock(patched)!;
  assert.equal(block.settings.src, 'spa');
  assert.ok(sameCapture(block.settings, settings));
  assert.ok(!sameCapture({ ...settings, src: undefined, top: undefined }, settings));
});

test('FlexDMD garde sa lecture (DmdPixels, sans source ajoutée) ; un script sans source connue est refusé', () => {
  const flex = SCRIPT.replace('VPinSPA.Controller', 'FlexDMD.FlexDMD').replace('Set Controller', 'Set FlexDMD') + 'FlexDMD.RenderMode = FlexDMD_RenderMode_DMD_GRAY_4\r\n';
  const s = captureSettings(scriptCode(flex), 'p', root(), 'CyberPinball_PuP') as PupCapture;
  assert.equal(s.src, undefined);
  assert.equal(s.flex, 'FlexDMD');
  assert.deepEqual(captureSettings(scriptCode(SCRIPT.replace('VPinSPA.Controller', 'UltraDMD.DMDObject')), 'p', root(), 'CyberPinball_PuP'), { blocker: 'source' });
  // Un VPinSPA mis en commentaire n'est pas une source.
  assert.deepEqual(captureSettings(scriptCode(SCRIPT.replace('  Set Controller', "  ' Set Controller")), 'p', root(), 'CyberPinball_PuP'), { blocker: 'source' });
});

test('VBScript généré (cscript) : une image de RawDmdPixels en niveaux 0 à 15 déclenche la capture', { skip: process.platform !== 'win32' }, () => {
  const mk = (seed: number) => Uint8Array.from({ length: W * H }, (_, i) => ((i * seed + (i >> 5)) % 16) * 17);
  const [a, b] = [mk(3), mk(7)];
  const captures: CaptureImage[] = [
    { id: 5, region: { x: 0, y: 0, w: W, h: H }, pixels: a },
    { id: 9, region: { x: 0, y: 0, w: W, h: H }, pixels: b },
  ];
  const settings = captureSettings(scriptCode(SCRIPT), 'spagb_100', root(), 'CyberPinball_PuP') as PupCapture;
  const table = ['Sub LampTimer_Timer() \' lamps', 'End Sub', ''].join('\r\n');
  const watched = addCaptureWatch(table, 'LampTimer', captureWatchLines(captures, settings))!;
  const frames = [new Uint8Array(W * H), a, a, b, a];
  const hex = (f: Uint8Array) => Array.from(f, (v) => (v / 17).toString(16)).join('');
  const harness = [
    'Dim GameTime : GameTime = 0',
    'Class FakeSpa : Public RawDmdPixels : End Class',
    'Class FakePup : Public Sub B2SData(n, v) : WScript.Echo n & "=" & v : End Sub : End Class',
    'Dim Controller : Set Controller = New FakeSpa',
    'Dim CyberPinball_PuP : Set CyberPinball_PuP = New FakePup',
    'Function Frame(s) : Dim x(4095), i : For i = 0 To 4095 : x(i) = CInt("&H" & Mid(s, i + 1, 1)) : Next : Frame = x : End Function',
    watched,
    ...frames.map((f) => `Controller.RawDmdPixels = Frame("${hex(f)}") : GameTime = GameTime + 300 : LampTimer_Timer : WScript.Echo "-"`),
  ].join('\r\n');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-vbs-')), 'watch.vbs');
  fs.writeFileSync(file, harness, 'latin1');
  const run = spawnSync('cscript', ['//NoLogo', '//E:vbscript', file], { encoding: 'latin1', windowsHide: true, timeout: 60_000 });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const trace = run.stdout.split(/\r?\n/).filter(Boolean).join(' ').split('-').slice(0, frames.length).map((s) => s.trim());
  assert.deepEqual(trace, ['', 'D5=1 D5=0', '', 'D9=1 D9=0', 'D5=1 D5=0']);
});
