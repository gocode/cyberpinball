// Le démarrage d'une machine Stern : les trames qui configurent les bobines ne sont pas des tirs.
// Le garde-fou de core.vbs est exécuté par le VBScript de Windows, avec une table factice.

import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { gateSpikeCore, installSpikeCore, spikeAction, SPIKE_BOOT_GATE, SPIKE_CORE_MARK } from '../unspike-core';

const STUBS = `Option Explicit
Const GameOnSolenoid = 40
Dim StartGameKey : StartGameKey = 2
Dim GameTime : GameTime = 0
Class FakeController
	Public Ids
	Public Property Get PadStatus : PadStatus = "{""switch_ids"":" & Ids & ",""polls"":1}" : End Property
End Class
Dim Controller : Set Controller = New FakeController
Controller.Ids = 0
Sub Tick(time, nums)
	GameTime = time
	Dim changed, i, out, said : changed = Empty
	If nums <> "" Then
		Dim list : list = Split(nums, " ")
		Dim pairs() : ReDim pairs(UBound(list), 1)
		For i = 0 To UBound(list) : pairs(i, 0) = CLng(list(i)) : pairs(i, 1) = 1 : Next
		changed = pairs
	End If
	out = PadBootSolenoids(changed)
	said = ""
	If IsArray(out) Then
		For i = 0 To UBound(out) : said = said & " " & out(i, 0) : Next
	End If
	WScript.Echo time & ":" & said
End Sub
`;

function run(body: string): string[] {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-gate-'));
  try {
    const file = path.join(dir, 'gate.vbs');
    fs.writeFileSync(file, `${STUBS}\r\n${SPIKE_BOOT_GATE}\r\n${body}`, 'latin1');
    return execFileSync('cscript.exe', ['//nologo', file], { encoding: 'latin1', windowsHide: true }).split(/\r?\n/).filter(Boolean);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const skip = process.platform !== 'win32';

test('la rafale de configuration est retenue, les bobines passent ensuite', { skip }, () => {
  const out = run(`Tick 100, "40"
Tick 30400, "1"
Tick 30600, "2 7"
Controller.Ids = 95
Tick 31500, "40 4"
Tick 32300, ""
Tick 33500, "1"
`);
  assert.deepEqual(out.filter((l) => !l.startsWith('log ')), ['100: 40', '30400:', '30600:', '31500: 40', '32300:', '33500: 1']);
});

test('une bobine isolée à 10 s n’ouvre pas la retenue : rien ne passe avant la lecture des contacts', { skip }, () => {
  const out = run(`Tick 10000, "3"
Tick 13000, ""
Tick 30400, "1 2"
Tick 33000, "2"
Controller.Ids = 95
Tick 34000, ""
Tick 36000, "1"
`);
  assert.deepEqual(out.filter((l) => !l.startsWith('log ')), ['10000:', '13000:', '30400:', '33000:', '34000:', '36000: 1']);
});

test('bobines actionnées sans pause : ouverture 5 s après la lecture des contacts', { skip }, () => {
  const out = run(`Controller.Ids = 95
Tick 31000, "1"
Tick 32500, "1"
Tick 34000, "1"
Tick 35500, "1"
Tick 36000, "1"
`);
  assert.deepEqual(out.filter((l) => !l.startsWith('log ')), ['31000:', '32500:', '34000:', '35500:', '36000: 1']);
});

test('rafale absorbée par le contrôleur : ouverture après la lecture des contacts', { skip }, () => {
  const out = run(`Controller.Ids = 95
Tick 31000, ""
Tick 36000, "1"
`);
  assert.deepEqual(out.filter((l) => !l.startsWith('log ')), ['31000:', '36000: 1']);
});

test('sans lecture des contacts, rien ne reste retenu au-delà de deux minutes', { skip }, () => {
  assert.deepEqual(run('Tick 120000, "1"').filter((l) => !l.startsWith('log ')), ['120000: 1']);
});

test('Start reste ignoré tant que les bobines sont retenues, puis les deux reviennent ensemble', { skip }, () => {
  const out = run(`WScript.Echo "avant " & StartGameKey
Tick 30400, "1"
WScript.Echo "boot " & StartGameKey
Controller.Ids = 95
Tick 31500, ""
WScript.Echo "lu " & StartGameKey
Tick 33000, "1"
WScript.Echo "retenu " & StartGameKey
Tick 36500, "1"
WScript.Echo "ouvert " & StartGameKey
`);
  assert.deepEqual(out.filter((l) => /^[a-zé]+ -?\d+$/.test(l)), ['avant -1', 'boot -1', 'lu -1', 'retenu -1', 'ouvert 2']);
  assert.deepEqual(out.filter((l) => l.startsWith('36500:')), ['36500: 1']);
});

test('au plafond, Start et bobines reviennent ensemble, pas avant', { skip }, () => {
  const out = run(`Tick 119000, "1"
WScript.Echo "avant " & StartGameKey
Tick 120000, "1"
WScript.Echo "plafond " & StartGameKey
`);
  assert.deepEqual(out.filter((l) => !l.startsWith('log ')), ['119000:', 'avant -1', '120000: 1', 'plafond 2']);
});

test('un autre contrôleur (PinMAME) n’est jamais retenu', { skip }, () => {
  const out = run(`Class Other : End Class
Set Controller = New Other
Tick 100, "1 2"
`);
  assert.deepEqual(out, ['100: 1 2']);
});

test('core.vbs est refait à côté de la table avant chaque partie, celui du joueur reste', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-spike-core-'));
  try {
    const exe = path.join(root, 'vpx', 'VPinballX.exe');
    const table = path.join(root, 'tables', 'Jeu (UnSpike)', 'jeu.vpx');
    const source = path.join(root, 'vpx', 'scripts', 'core.vbs');
    const beside = path.join(path.dirname(table), 'core.vbs');
    for (const d of [path.dirname(source), path.dirname(table)]) fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(source, 'Sub A\r\n\tIf UseSolenoids Then ChgSol = Controller.ChangedSolenoids\r\nEnd Sub\r\n', 'latin1');
    assert.equal(installSpikeCore(table, exe, path.join(root, 'pref')), 'absent');
    fs.writeFileSync(path.join(path.dirname(table), 'UnSpike.vbs'), '', 'latin1');
    assert.equal(installSpikeCore(table, exe, path.join(root, 'pref')), 'refait');
    const first = fs.readFileSync(beside, 'latin1');
    assert.ok(first.startsWith(SPIKE_CORE_MARK));
    assert.match(first, /ChgSol = PadBootSolenoids\(Controller\.ChangedSolenoids\)/);
    // VPX mis à jour : la copie suit, sans empiler les retenues.
    fs.writeFileSync(source, 'If UseSolenoids Then ChgSol = .ChangedSolenoids \' v2\r\n', 'latin1');
    assert.equal(installSpikeCore(table, exe, path.join(root, 'pref')), 'refait');
    const second = fs.readFileSync(beside, 'latin1');
    assert.match(second, /PadBootSolenoids\(\.ChangedSolenoids\) ' v2/);
    assert.equal(second.split('Function PadBootSolenoids').length, 2);
    fs.writeFileSync(beside, 'le mien', 'latin1');
    assert.equal(installSpikeCore(table, exe, path.join(root, 'pref')), 'garde-joueur');
    assert.equal(fs.readFileSync(beside, 'latin1'), 'le mien');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('un core.vbs sans la lecture attendue reste tel quel', () => {
  assert.equal(gateSpikeCore('Sub A\r\nEnd Sub\r\n'), undefined);
});

const ACTION = [
  'Sub Table1_KeyDown(ByVal keycode)',
  '  If KeyCode = LockBarKey Then Controller.Switch(1034) = True \' action',
  '  If keycode = LeftMagnaSave or keycode = RightMagnaSave Then HandleDebugDown(keycode)',
  'End Sub',
].join('\r\n');

test('bouton d’action : Lockbar réglé inchangé, sinon MagnaSave gauche, sauf s’il sert au jeu', () => {
  assert.equal(spikeAction(ACTION, { lockbar: 'AltLeft' } as never), 'lockbar');
  assert.equal(spikeAction(ACTION, {} as never), 'magna');
  assert.equal(spikeAction(ACTION, undefined, 'Key;226'), 'magna');
  assert.equal(spikeAction(ACTION, undefined, 'Joystick;3'), 'lockbar');
  const played = ACTION + '\r\nIf keycode = LeftMagnaSave Then\r\n  Controller.Switch(70) = True\r\nEnd If';
  assert.equal(spikeAction(played, {} as never), 'magna-pris');
  // Action sur une autre touche (James Bond : lance-bille ; Sword of Rage : MagnaSave droit) : rien à déplacer.
  assert.equal(spikeAction('If KeyCode = PlungerKey Then Controller.Switch(1034) = True', {} as never), 'autre');
});

test('MagnaSave gauche : la table le reçoit comme Lockbar, le script d’origine ne le voit plus', () => {
  const source = 'If UseSolenoids Then ChgSol = Controller.ChangedSolenoids';
  const on = gateSpikeCore(source, true)!;
  assert.match(on, /ExecuteGlobal "Dim LockBarKey"\r?\nLockBarKey = PadActionKey/);
  assert.match(on, /LeftMagnaSave = -2/);
  assert.doesNotMatch(on, /RightMagnaSave/);
  assert.doesNotMatch(gateSpikeCore(source)!, /PadActionKey/);
});

test('MagnaSave gauche : LockBarKey prend sa touche, le script d’origine ne le reconnaît plus', { skip }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-magna-'));
  try {
    const file = path.join(dir, 'magna.vbs');
    const gated = gateSpikeCore('If UseSolenoids Then ChgSol = Controller.ChangedSolenoids', true)!;
    const action = gated.slice(gated.indexOf("' The cabinet has no Lockbar button"));
    fs.writeFileSync(file, `Dim LockBarKey : LockBarKey = 38\r\nDim LeftMagnaSave : LeftMagnaSave = 29\r\nDim RightMagnaSave : RightMagnaSave = 157\r\n${action}\r\nWScript.Echo LockBarKey & " " & LeftMagnaSave & " " & RightMagnaSave\r\n`, 'latin1');
    assert.equal(execFileSync('cscript.exe', ['//nologo', file], { encoding: 'latin1', windowsHide: true }).trim(), '29 -2 157');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
