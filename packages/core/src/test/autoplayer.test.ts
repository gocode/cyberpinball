// Joueur automatique des essais de la borne (autoplayer.ts) : branché sur le script de la table, retiré sans rien laisser,
// relevé résumé en chiffres.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { buildPlayerScript, installPlayer, isPlayerScript, playerPlan, PLAYER_BACKUP_SUFFIX, removePlayer, summarizePlayer, sweepPlayerLeftovers } from '../autoplayer';

const SCRIPT = [
  'Option Explicit',
  "' un commentaire avec Sub Fake_Timer",
  'Const cGameName = "ss_15"',
  'Sub Table1_KeyDown(ByVal keycode)',
  '  If keycode = LeftFlipperKey Then LeftFlipper.RotateToEnd',
  '  If keycode = RightFlipperKey Then RightFlipper.RotateToEnd',
  'End Sub',
  'Sub Table1_KeyUp(ByVal keycode)',
  '  If keycode = LeftFlipperKey Then LeftFlipper.RotateToStart',
  'End Sub',
  'Sub GameTimer_Timer()',
  '  RollingUpdate',
  'End Sub',
  'Sub FrameTimer_Timer',
  'End Sub',
  '',
].join('\r\n');

test('le plan retrouve la table, les flippers et les minuteurs, sans les commentaires', () => {
  const plan = playerPlan(SCRIPT)!;
  assert.equal(plan.table, 'Table1');
  assert.equal(plan.left, 'LeftFlipper');
  assert.equal(plan.right, 'RightFlipper');
  assert.deepEqual(plan.candidates, ['LeftFlipper', 'RightFlipper']);
  assert.deepEqual(plan.timers, ['GameTimer', 'FrameTimer']);
});

test('sans KeyUp, sans KeyDown ou sans minuteur, le joueur ne se pose pas', () => {
  assert.equal(playerPlan(SCRIPT.replace(/Table1_KeyUp/g, 'Table1_Autre')), undefined);
  assert.equal(playerPlan(SCRIPT.replace(/Table1_KeyDown/g, 'Table1_Autre')), undefined);
  assert.equal(playerPlan(SCRIPT.replace(/_Timer/g, '_Autre')), undefined);
  assert.equal(buildPlayerScript('Sub Table1_KeyDown(k)\nEnd Sub', 'x.csv'), undefined);
});

test('le script construit garde l\'original ligne pour ligne, branche chaque minuteur et se marque', () => {
  const built = buildPlayerScript(SCRIPT, 'D:\\logs\\joueur-1.csv')!;
  const rows = built.split('\r\n');
  const original = SCRIPT.split('\r\n');
  assert.equal(rows[10], 'Sub GameTimer_Timer() : CPJ_Tick');
  assert.equal(rows[13], 'Sub FrameTimer_Timer : CPJ_Tick');
  for (let i = 0; i < original.length - 1; i++) if (i !== 10 && i !== 13) assert.equal(rows[i], original[i]);
  assert.ok(isPlayerScript(built));
  assert.match(built, /Table1_KeyDown LeftFlipperKey/);
  assert.match(built, /CPJ_Cand LeftFlipper, "LeftFlipper"/);
  assert.match(built, /CPJ_Cand RightFlipper, "RightFlipper"/);
  assert.match(built, /Table1_KeyDown PlungerKey/);
  assert.match(built, /D:\\logs\\joueur-1\.csv/);
  assert.equal(built.includes('\n') && !built.replace(/\r\n/g, '').includes('\n'), true, 'fins de ligne CRLF conservées');
});

test('installPlayer pose le .vbs, removePlayer remet l\'ancien ou retire tout', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'joueur-'));
  try {
    const table = path.join(dir, 'T.vpx');
    fs.writeFileSync(table, 'pas un vrai vpx');
    const vbs = path.join(dir, 'T.vbs');
    fs.writeFileSync(vbs, SCRIPT, 'latin1');
    const out = path.join(dir, 'logs', 'joueur.csv');
    assert.deepEqual(installPlayer(table, out), { ok: true });
    assert.ok(isPlayerScript(fs.readFileSync(vbs, 'latin1')));
    assert.equal(fs.readFileSync(vbs + PLAYER_BACKUP_SUFFIX, 'latin1'), SCRIPT);
    // Une seconde pose repart de l'original, pas du script déjà modifié.
    assert.deepEqual(installPlayer(table, out), { ok: true });
    assert.equal(fs.readFileSync(vbs + PLAYER_BACKUP_SUFFIX, 'latin1'), SCRIPT);
    assert.equal(removePlayer(table), true);
    assert.equal(fs.readFileSync(vbs, 'latin1'), SCRIPT);
    assert.equal(fs.existsSync(vbs + PLAYER_BACKUP_SUFFIX), false);
    assert.equal(removePlayer(table), false);
    // Sans .vbs au départ, il ne reste rien après.
    fs.rmSync(vbs);
    const bare = path.join(dir, 'U.vpx');
    fs.writeFileSync(bare, 'x');
    assert.equal(installPlayer(bare, out).ok, false, 'script de la table illisible : refus, rien posé');
    assert.equal(fs.existsSync(path.join(dir, 'U.vbs')), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('le balayage du démarrage défait un joueur resté après un arrêt brutal', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'joueur-'));
  try {
    const table = path.join(dir, 'T.vpx');
    fs.writeFileSync(table, 'x');
    const vbs = path.join(dir, 'T.vbs');
    fs.writeFileSync(vbs, SCRIPT, 'latin1');
    installPlayer(table, path.join(dir, 'j.csv'));
    assert.deepEqual(sweepPlayerLeftovers([table, table, path.join(dir, 'autre.vpx')]), [table]);
    assert.equal(fs.readFileSync(vbs, 'latin1'), SCRIPT);
    assert.deepEqual(sweepPlayerLeftovers([table]), []);
    // Crash entre le renommage et l'écriture : seul le .avant-joueur reste, il revient.
    fs.renameSync(vbs, vbs + PLAYER_BACKUP_SUFFIX);
    assert.deepEqual(sweepPlayerLeftovers([table]), [table]);
    assert.equal(fs.readFileSync(vbs, 'latin1'), SCRIPT);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('le relevé est résumé : cadence, à-coups, bille, délai des flippers, bille renvoyée', () => {
  const rows: string[] = ['H,1000,5000'];
  // 100 échantillons toutes les 10 ms, la table suit l'horloge, un trou de 150 ms, une bille qui descend puis remonte.
  let t = 1000;
  let g = 5000;
  for (let i = 0; i < 100; i++) {
    const gap = i === 50 ? 150 : 10;
    t += gap;
    g += gap;
    const descending = i < 60;
    rows.push(`S,${t},${g},1,${300 + i},${400 + i * 2},0,${descending ? 4 : -4},0,0`);
    if (i === 55) rows.push(`F,0,${t},22,20`);
  }
  rows.push('P,2300');
  const s = summarizePlayer(rows.join('\n'));
  assert.equal(s.samples, 100);
  assert.equal(s.gapMedian, 10);
  assert.equal(s.gapMax, 150);
  assert.equal(s.stalls, 1);
  assert.equal(s.tableRatio, 1);
  assert.equal(s.flips, 1);
  assert.equal(s.flipRealMedian, 22);
  assert.equal(s.flipTableMedian, 20);
  assert.equal(s.flipsOnDescending, 1);
  assert.equal(s.sent, 1);
  assert.equal(s.plunges, 1);
  assert.equal(summarizePlayer('').samples, 0);
});

test('le VBScript du joueur, exécuté pour de vrai (cscript, objets de VPX simulés), lève le flipper devant une bille qui descend et relève le délai', { skip: process.platform !== 'win32' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'joueur-'));
  try {
    const out = path.join(dir, 'joueur.csv');
    const script = SCRIPT.replace('  RollingUpdate', '  Dim q : q = 1').replace('Sub Table1_KeyDown(ByVal keycode)', 'Sub Table1_KeyDown(ByVal keycode)\r\n  If keycode = PlungerKey Then PlungeCount = PlungeCount + 1\r\n  LeftFlipperHaut.RotateToEnd').replace('Sub GameTimer_Timer()', 'Sub Fake(Flipper)\r\n  If Flipper.CurrentAngle > 5 Then Flipper.RotateToStart\r\nEnd Sub\r\nSub GameTimer_Timer()');
    // Un flipper du haut de la table, cité en premier dans le script : le joueur doit prendre celui du bas.
    const built = buildPlayerScript(script, out)!;
    const stubs = [
      'Class FakeBall : Public X, Y, VelX, VelY : End Class',
      'Class FakeFlipper',
      '  Public X, Y, Length, CurrentAngle, StartAngle, EndAngle',
      '  Sub RotateToEnd : CurrentAngle = 60 : End Sub',
      '  Sub RotateToStart : CurrentAngle = 0 : End Sub',
      'End Class',
      'Class FakeTable : Public Width, Height : End Class',
      'Const LeftFlipperKey = 30',
      'Const RightFlipperKey = 31',
      'Const PlungerKey = 28',
      'Dim LeftFlipper, RightFlipper, LeftFlipperHaut, Table1, ball, PlungeCount, step',
      'PlungeCount = 0',
      'Set LeftFlipper = New FakeFlipper : LeftFlipper.CurrentAngle = 0 : LeftFlipper.StartAngle = 121 : LeftFlipper.EndAngle = 60 : LeftFlipper.X = 100 : LeftFlipper.Y = 1000 : LeftFlipper.Length = 120',
      'Set RightFlipper = New FakeFlipper : RightFlipper.CurrentAngle = 0 : RightFlipper.StartAngle = -121 : RightFlipper.EndAngle = -60 : RightFlipper.X = 400 : RightFlipper.Y = 1000 : RightFlipper.Length = 120',
      'Set LeftFlipperHaut = New FakeFlipper : LeftFlipperHaut.CurrentAngle = 0 : LeftFlipperHaut.StartAngle = 121 : LeftFlipperHaut.EndAngle = 60 : LeftFlipperHaut.X = 100 : LeftFlipperHaut.Y = 300 : LeftFlipperHaut.Length = 90',
      'Set Table1 = New FakeTable : Table1.Width = 520 : Table1.Height = 2000',
      'Set ball = New FakeBall : ball.X = 150 : ball.Y = 960 : ball.VelX = 0 : ball.VelY = 5',
      'Function GetBalls : GetBalls = Array(ball) : End Function',
      'Function GameTime : GameTime = CLng(Timer * 1000) : End Function',
      'For step = 1 To 120',
      '  If step > 40 Then ball.VelY = -5',
      '  WScript.Sleep 8',
      '  GameTimer_Timer',
      'Next',
      // Une bille immobile au bas du couloir de plongeur : plongée après 1,2 s.
      'ball.X = 500 : ball.Y = 1900 : ball.VelX = 0 : ball.VelY = 0',
      'For step = 1 To 200',
      '  WScript.Sleep 8',
      '  GameTimer_Timer',
      'Next',
      'CPJ_Flush',
      'WScript.Echo "plongeur=" & PlungeCount & " gauche=" & LeftFlipper.CurrentAngle',
    ];
    const file = path.join(dir, 'essai.vbs');
    fs.writeFileSync(file, [built, ...stubs].join('\r\n'), 'latin1');
    const run = spawnSync('cscript.exe', ['//nologo', file], { encoding: 'utf8', timeout: 60_000 });
    assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
    assert.match(run.stdout, /plongeur=\d/);
    const csv = fs.readFileSync(out, 'utf8');
    const s = summarizePlayer(csv);
    assert.ok(s.samples > 50, `échantillons : ${s.samples}`);
    assert.ok(s.flips >= 1, `levées de flipper : ${s.flips}`);
    assert.ok(s.flipRealMax < 300, `délai : ${s.flipRealMax}`);
    assert.ok(s.plunges >= 1, `plongées : ${s.plunges}`);
    // Le début du relevé dit la table et les flippers (taille, pivot, rayon, angles) : de quoi contrôler la zone du joueur.
    assert.match(csv, /^H,\d+,\d+,520,2000,100,1000,120,121,60,400,1000,120,-121,-60,LeftFlipper,RightFlipper$/m);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
