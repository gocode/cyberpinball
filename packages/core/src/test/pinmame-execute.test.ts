// "ROM absente" ne se réclame que si le script peut exécuter PinMAME (vbsreach.ts). Rapport du
// 05/12/2026 : une table originale qui recopie la bibliothèque générique des contrôleurs et n'appelle
// que LoadEM passait pour une table à ROM.

import * as assert from 'node:assert/strict';
import { test } from 'node:test';
import { scriptFacts } from '../index';

// Bibliothèque inventée pour l'essai, sur le modèle de celle que les scripts recopient.
const LIBRARY = [
  'Sub LoadEM',
  '\tLoadController("EM")',
  'End Sub',
  'Sub LoadPROC(VPMver, VBSfile, VBSver)',
  '\tLoadController("PROC")',
  'End Sub',
  'Sub LoadVPM(VPMver, VBSfile, VBSver)',
  '\tLoadController("VPM")',
  'End Sub',
  'Sub LoadVPMALT(VPMver, VBSfile, VBSver)',
  '\tLoadController("VPMALT")',
  'End Sub',
  'Sub LoadVPinMAME',
  '\tSet Controller = CreateObject("VPinMAME.Controller")',
  '\tIf Err Then MsgBox "Can\'t load VPinMAME."',
  'End Sub',
  'Sub LoadController(TableType)',
  '\tIf TableType = "PROC" or TableType = "VPMALT" Then',
  '\t\tIf TableType = "PROC" Then',
  '\t\t\tSet Controller = CreateObject("VPROC.Controller")',
  '\t\tElse',
  '\t\t\tLoadVPinMAME',
  '\t\tEnd If',
  '\tElse',
  '\t\tIf tempC = 0 Then',
  '\t\t\tSet Controller = CreateObject("B2S.Server")',
  '\t\t\tIf Controller is Nothing Then',
  '\t\t\t\tIf TableType = "VPM" Then ',
  '\t\t\t\t\tLoadVPinMAME',
  '\t\t\t\tEnd If',
  '\t\t\tElse',
  '\t\t\t\tController.B2SName = cGameName',
  '\t\t\tEnd If',
  '\t\tElse',
  '\t\t\tIf TableType = "VPM" Then ',
  '\t\t\t\tLoadVPinMAME',
  '\t\t\tEnd If',
  '\t\tEnd If',
  '\tEnd If',
  'End Sub',
  // Routine à ROM que rien n'appelle : son GameName ne compte pas non plus.
  'Sub StartRom',
  '\tController.GameName = cGameName',
  'End Sub',
];

const table = (...own: string[]) => scriptFacts(['Const cGameName = "inventee"', ...own, ...LIBRARY].join('\r\n'));

test('bibliothèque des contrôleurs recopiée, seul LoadEM appelé : pas de ROM', () => {
  const facts = table('Sub Table1_Init', '\tLoadEM', 'End Sub');
  assert.equal(facts.usesPinmame, false);
  assert.deepEqual(facts.roms, []);
  assert.equal(facts.b2sName, 'inventee');
  assert.equal(table('LoadController("EM")').usesPinmame, false);
  assert.equal(table().usesPinmame, false, 'rien n’est appelé');
  // PROC partage sa branche avec VPMALT : dans le doute, la ROM reste réclamée.
  assert.equal(table('LoadPROC "1", "proc.vbs", 1').usesPinmame, true);
  assert.equal(table('LoadEM', "' LoadVPM \"1\", \"wpc.vbs\", 1").usesPinmame, false, 'appel en commentaire');
});

// Harry Potter and the Goblet of Fire (07/12/2026) : « PinMAME » sans nom de ROM, PinMAME jamais démarré, et le
// nom sous lequel la config DOF connaît la table était jeté : ni DOF de VPX ni relais.
test('PinMAME demandé sans nom de ROM lisible : le nom B2S reste, pour relayer le DOF', () => {
  // Sans la routine qui pose GameName : aucun nom de ROM n'est lisible.
  const facts = scriptFacts(['Const cGameName = "inventee"', 'LoadVPM "01560000", "sys80.vbs", 3.26', ...LIBRARY.slice(0, LIBRARY.indexOf('Sub StartRom'))].join('\r\n'));
  assert.equal(facts.usesPinmame, true);
  assert.deepEqual(facts.roms, []);
  assert.equal(facts.b2sName, 'inventee');
});

test('PinMAME avec son nom de ROM : pas de nom B2S, le DOF de VPX suit la ROM', () => {
  const facts = table('LoadVPM "01560000", "sys80.vbs", 3.26', 'Controller.GameName = cGameName');
  assert.deepEqual(facts.roms, ['inventee']);
  assert.equal(facts.b2sName, undefined);
});

test('PinMAME demandé : la ROM reste réclamée', () => {
  for (const call of [
    'LoadVPM "01560000", "WPC.VBS", 3.26',
    'LoadVPMALT "01560000", "WPC.VBS", 3.26',
    'LoadController("VPM")',
    'LoadController "VPMALT"',
    'LoadController(genre)',
    'LoadVPinMAME',
    'Set Controller = CreateObject("VPinMAME.Controller")',
    'x = GetRef("LoadVPinMAME")',
  ]) {
    assert.equal(table('Sub Table1_Init', '\t' + call, '\tStartRom', 'End Sub').usesPinmame, true, call);
    assert.deepEqual(table(call, 'StartRom').roms, ['inventee'], call);
  }
  // Appel depuis un événement, une classe, une routine appelée par une autre, ou sur la ligne d'un End Sub.
  assert.equal(table('Sub Plunger_Timer : Demarre : End Sub', 'Sub Demarre', '\tLoadVPM "1", "s11.vbs", 1', 'End Sub').usesPinmame, true);
  assert.equal(table('Class Jeu', '  Public Sub Go', '    LoadVPinMAME', '  End Sub', 'End Class').usesPinmame, true);
  assert.equal(table('Sub Rien : End Sub : LoadVPinMAME').usesPinmame, true);
});

test('script qui charge son contrôleur par core.vbs et controller.vbs : inchangé', () => {
  const external = ['Const cGameName = "inventee"', 'ExecuteGlobal GetTextFile("controller.vbs")', 'Sub Table1_Init', '\tLoadVPM "1", "wpc.vbs", 1', '\tController.GameName = cGameName', 'End Sub'];
  assert.deepEqual(scriptFacts(external.join('\r\n')).roms, ['inventee']);
});
