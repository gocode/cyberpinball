// ROM choisie par le script (romchoice.ts, 02/12/2026). Twilight Zone (VPW) propose trois ROM et en
// choisit une par « Romset = 1 » : la première nommée était prise pour celle de la table, la mise en
// route portait sur une ROM absente et la première partie s'arrêtait sur « FACTORY SETTINGS RESTORED ».

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { romBlockers, scriptFacts } from '../doctor';
import { loadedRoms } from '../romalias';
import { romMemoryNeeds } from '../romfirstboot';

const script = (head: string, rest = '') =>
  [head, 'LoadVPM "03060000", "WPC.VBS", 3.49', 'Sub Table1_Init', '  With Controller', '    .GameName = cGameName', '  End With', 'End Sub', rest].join('\r\n');

const select = (n: number) =>
  [
    `Romset = ${n}              ' Choose the ROM: 0 = tz_94ch, 1 = tz_94h, 2 = tz_92`,
    'Const tnob = 5',
    'Dim cGameName',
    'Select Case Romset',
    `    Case 0: cGameName = "tz_94ch"\t'Coin Based`,
    `    Case 1: cGameName = "tz_94h"\t'Free Play`,
    '    Case 2: cGameName = "tz_92"',
    'End Select',
  ].join('\r\n');

test('Select Case sur une option écrite en toutes lettres : la ROM choisie passe en tête', () => {
  for (const [n, rom] of [[0, 'tz_94ch'], [1, 'tz_94h'], [2, 'tz_92']] as const) {
    const facts = scriptFacts(script(select(n)));
    assert.equal(facts.roms[0], rom);
    assert.equal(facts.roms.length, 3);
    assert.equal(facts.romUndecided, undefined);
  }
});

test('If sur une ligne, bloc If / ElseIf, Case Else', () => {
  const lines = 'Const UseRom = 2\r\nIf UseRom = 1 Then cGameName = "a_1"\r\nIf UseRom = 2 Then cGameName = "a_2"';
  assert.equal(scriptFacts(script(lines)).roms[0], 'a_2');
  const inline = 'Const FreePlay = True\r\nIf FreePlay Then cGameName = "a_1" Else cGameName = "a_2"';
  assert.equal(scriptFacts(script(inline)).roms[0], 'a_1');
  const block = 'v = 3\r\nIf v = 1 Then\r\n cGameName = "a_1"\r\nElseIf v = 3 Then\r\n cGameName = "a_3"\r\nElse\r\n cGameName = "a_9"\r\nEnd If';
  assert.equal(scriptFacts(script(block)).roms[0], 'a_3');
  const other = 'v = 7\r\nSelect Case v\r\n Case 1\r\n  cGameName = "a_1"\r\n Case Else\r\n  cGameName = "a_2"\r\nEnd Select';
  assert.equal(scriptFacts(script(other)).roms[0], 'a_2');
});

test('choix inconnu (option relue dans une procédure, valeur calculée) : dit, jamais deviné', () => {
  const reread = scriptFacts(script(select(1), 'Sub Options\r\n  Romset = LoadValue("tz", "rom")\r\nEnd Sub'));
  assert.deepEqual(reread.roms, ['tz_94ch', 'tz_94h', 'tz_92']);
  assert.equal(reread.romUndecided, true);
  assert.equal(scriptFacts(script('v = Choix()\r\nIf v = 1 Then cGameName = "a_1" Else cGameName = "a_2"')).romUndecided, true);
  assert.equal(scriptFacts(script('Const cGameName = "mm_109c"')).romUndecided, undefined);
});

function table(zips: string[]): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-rom-'));
  fs.mkdirSync(path.join(dir, 'pinmame', 'roms'), { recursive: true });
  for (const z of zips) fs.writeFileSync(path.join(dir, 'pinmame', 'roms', `${z}.zip`), 'x');
  return dir;
}

const needs = (dir: string, roms: string[], undecided?: boolean) =>
  romMemoryNeeds({ roms: loadedRoms(dir, roms), undecided, pinmameDir: path.join(dir, 'pinmame'), romDirs: [path.join(dir, 'pinmame', 'roms')] }).map((n) => n.rom);

test('mise en route : la ROM choisie ; sans choix sûr, toutes les présentes, jamais une absente à leur place', () => {
  const all = ['tz_94ch', 'tz_94h', 'tz_92'];
  assert.deepEqual(needs(table(all), ['tz_94h', 'tz_94ch', 'tz_92']), ['tz_94h']);
  assert.deepEqual(needs(table(['tz_94h']), all, true), ['tz_94h']);
  assert.deepEqual(needs(table(['tz_94h', 'tz_92']), all, true), ['tz_94h', 'tz_92']);
  assert.equal(loadedRoms(table(['tz_92']), all)[0], 'tz_92');
});

test('diagnostic : le script choisit sa ROM, une autre ROM de son menu ne la remplace pas (CW1ao7oGoe, 06/12/2026)', () => {
  const all = ['tz_94ch', 'tz_94h', 'tz_92'];
  // Choix sûr : tz_94ch en tête ; seule tz_92.zip est là, PinMAME s'arrêtera sur « tz_94ch.rom NOT FOUND ».
  const blockers = romBlockers(table(['tz_92']), all, undefined, true);
  assert.deepEqual(blockers.map((f) => [f.code, f.rom]), [['romAlias', 'tz_94ch']], 'tz_92 est une révision voisine : alias proposé, la table ne démarre pas sans');
  // La ROM choisie est là : rien à dire, même sans les autres.
  assert.deepEqual(romBlockers(table(['tz_94ch']), all, undefined, true), []);
  // Sans choix sûr, n'importe laquelle peut être jouée : comme avant.
  assert.deepEqual(romBlockers(table(['tz_92']), all), []);
  // Une seule ROM nommée : « choisie » ou non, rien ne change.
  assert.deepEqual(romBlockers(table([]), ['mm_109c'], undefined, true).map((f) => f.code), ['romMissing']);
});
