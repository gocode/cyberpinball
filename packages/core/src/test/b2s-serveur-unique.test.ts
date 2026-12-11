// Wizard of Oz (Original 2018), signalé par brentgl le 11/12/2026 : fronton B2S noir, « Runtime error: Type mismatch ».
// Deux causes. (1) Le script crée un second serveur B2S après controller.vbs (« Invalid script: multiple B2S server are
// created. » dans le journal de VPX) : un seul serveur doit rester. (2) Le wrapper des appels B2S passait le nom d'une
// lampe par une variable de Sub, donc par référence : l'aiguillage du plugin (DynamicScript.cpp, Invoke) ne reconnaît un
// texte que reçu par valeur, prenait B2SSetData(int, int) et refusait « L1_0 » (« Failed to convert from COM variant type 8 »).
// Invariants : le message du journal réclame la règle ; chaque création passe par une fonction qui rend le serveur déjà
// tenu ; le wrapper passe les places qui ne sont pas des entiers par valeur ; lignes à leur place ; rien sans ce message.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { applyCompatFixes, compatFixesApplied, compatFixesFound, compatFixesFromLog } from '../scriptcompat';
import { scriptCode } from '../vbscript';

const MULTIPLE = [
  '2026-12-11 15:41:02.100 ERROR [Main] [B2S:B2SPluginLoad] Invalid script: multiple B2S server are created.',
];
const FAILED = [
  '2026-12-11 15:41:03.200 ERROR [Main] [DynamicTypeLibrary::COMToScriptVariant@387] Failed to convert from COM variant type 8',
  '2026-12-11 15:41:03.200 ERROR [Main] [DynamicTypeLibrary::Invoke@979] Failed to convert a parameter in call to B2S_Server.B2SSetData',
];

/** Le motif du rapport, inventé : controller.vbs a déjà créé « Controller », la table en recrée un. */
const SCRIPT = [
  'Dim B2SOverride, B2SOn : B2SOverride = True : B2SOn = False',
  'Sub LoadCore',
  '  If B2SOverride=True AND B2SOn=False Then',
  '    Set Controller = CreateObject("B2S.Server")',
  '  End If',
  '  Controller.B2SName = "demo" : Controller.Run()',
  'End Sub',
  'Sub Lamps',
  '  Controller.B2SSetData "L1_0", 0',
  '  Controller.B2SSetData "L1_1", 1 \' lampe par son nom',
  'End Sub',
  '',
].join('\r\n');

test('repérage : seulement par le message du journal, et seulement si le script crée un serveur', () => {
  assert.deepEqual(compatFixesFound(scriptCode(SCRIPT)), [], 'sans journal : rien, une création unique est normale');
  assert.ok(compatFixesFromLog(MULTIPLE, scriptCode(SCRIPT)).includes('b2sSingleServer'));
  assert.deepEqual(compatFixesFromLog(['INFO rien'], scriptCode(SCRIPT)), []);
  assert.deepEqual(compatFixesFromLog(MULTIPLE, scriptCode('Sub A : Controller.Run : End Sub\r\n')), [], 'aucune création : rien à corriger');
  // Un nom de lampe passé en texte (journal du refus) : le wrapper b2sArgs, corrigé, est réclamé.
  assert.ok(compatFixesFromLog(FAILED, scriptCode(SCRIPT)).includes('b2sArgs'));
});

test('correction ligne pour ligne : la création rend le serveur déjà tenu', () => {
  const fixed = applyCompatFixes(SCRIPT, ['b2sSingleServer'])!;
  const before = SCRIPT.split('\r\n');
  const after = fixed.split('\r\n');
  assert.equal(after[3], '    Set Controller = CyberPinball_B2S_Server(Controller)');
  for (const i of [0, 1, 2, 4, 5, 6, 8, 9]) assert.equal(after[i], before[i], `ligne ${i + 1} inchangée`);
  assert.deepEqual(compatFixesApplied(fixed), ['b2sSingleServer']);
  assert.equal(applyCompatFixes(fixed, ['b2sSingleServer']), fixed, 'déjà là : rien de plus');
  // Un commentaire ou une chaîne qui parle d'une création n'est pas touché.
  const quiet = 'Sub A\r\n  \' Set c = CreateObject("B2S.Server")\r\n  x = "Set c = CreateObject(""B2S.Server"")"\r\nEnd Sub\r\n';
  assert.equal(applyCompatFixes(quiet, ['b2sSingleServer']), undefined);
});

test('le wrapper b2sArgs passe un nom de lampe par valeur (entre parenthèses), le nombre par la conversion', () => {
  const fixed = applyCompatFixes(SCRIPT, ['b2sArgs'])!;
  assert.match(fixed, /^ {2}CyberPinball_B2S_B2SSetData_2 Controller, "L1_0", 0 $/m);
  assert.match(fixed, /^ {2}aServer\.B2SSetData \(a0\), CyberPinball_B2S_Int\(a1\)$/m);
  // Un nom de lampe à la place « string », une variable ou non : jamais de variable nue transmise au plugin.
  assert.doesNotMatch(fixed, /aServer\.B2SSetData a0/);
});

/** Un serveur B2S inventé, qui compte ses créations ; « CreateObject » est redéfini pour ne pas chercher un vrai COM. */
const FAKE = [
  'Dim made : made = 0',
  'Class FakeB2S',
  '  Public Id, B2SName',
  '  Public Sub Run : End Sub',
  '  Public Property Get B2SServerVersion : B2SServerVersion = "fake" : End Property',
  '  Public Sub B2SSetData(a, b) : said = said & a & "=" & b & "," : End Sub',
  'End Class',
  'Dim said : said = ""',
  'Function CreateObject(p)',
  '  made = made + 1',
  '  Dim o : Set o = New FakeB2S : o.Id = made',
  '  Set CreateObject = o',
  'End Function',
  'Class OtherController : Public Sub Run : End Sub : End Class',
].join('\r\n');

function run(body: string): { ok: boolean; out: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-b2s1-'));
  const file = path.join(dir, 'table.vbs');
  fs.writeFileSync(file, `${FAKE}\r\n${body}\r\n`, 'latin1');
  const r = spawnSync('cscript', ['//NoLogo', '//E:vbscript', file], { encoding: 'latin1', windowsHide: true, timeout: 60_000 });
  fs.rmSync(dir, { recursive: true, force: true });
  return { ok: r.status === 0 && !r.stderr.trim(), out: (r.stdout + r.stderr).trim() };
}

test('exécuté : un seul serveur, celui de controller.vbs, ou un seul créé quand il n’y en a pas', { skip: process.platform !== 'win32' }, () => {
  const fixed = applyCompatFixes(SCRIPT, ['b2sSingleServer', 'b2sArgs'])!;
  // controller.vbs a déjà créé « Controller » : le script de la table le garde.
  const kept = run(`Dim Controller : Set Controller = CreateObject("B2S.Server")\r\n${fixed}\r\nLoadCore\r\nLamps\r\nWScript.Echo "made=" & made & " id=" & Controller.Id & " said=" & said`);
  assert.ok(kept.ok, kept.out);
  assert.equal(kept.out, 'made=1 id=1 said=L1_0=0,L1_1=1,');
  // Sans la correction, deux serveurs.
  const twice = run(`Dim Controller : Set Controller = CreateObject("B2S.Server")\r\n${SCRIPT}\r\nLoadCore\r\nWScript.Echo "made=" & made`);
  assert.equal(twice.out, 'made=2');
  // Aucun serveur avant : un seul créé, et un second appel le réutilise.
  const first = run(`Dim Controller\r\n${fixed}\r\nLoadCore\r\nLoadCore\r\nWScript.Echo "made=" & made`);
  assert.ok(first.ok, first.out);
  assert.equal(first.out, 'made=1');
  // Un autre contrôleur (sans B2SServerVersion) n'est pas pris pour un serveur B2S : le serveur est créé.
  const other = run(`Dim Controller : Set Controller = New OtherController\r\n${fixed}\r\nLoadCore\r\nWScript.Echo "made=" & made & " " & TypeName(Controller)`);
  assert.ok(other.ok, other.out);
  assert.equal(other.out, 'made=1 FakeB2S');
});
