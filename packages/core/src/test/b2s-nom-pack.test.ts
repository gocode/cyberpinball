// Nom du pack d'une table sans ROM : celui que le script donne à B2S Server, sous lequel PinUP Player
// cherchait le pack. Ghostbusters LE (VPinSPA), 29 novembre 2026 : cGameName "spagb_100" pour le
// contrôleur, `B2SController.B2SName = B2ScGameName` ("spagb_100b2s") pour B2S ; seule la forme
// littérale était lue, Cyber Pinball lançait et importait le pack spagb_100 (186 fichiers) au lieu
// du pack complet spagb_100b2s (374).
// Invariant : .B2SName, littéral ou variable, passe avant cGameName.
// Le correctif n'avait pas pris sur la borne : le .vbs de Cyber Pinball déjà écrit lançait toujours
// spagb_100. Invariant : un .vbs de Cyber Pinball qui lance un autre pack que celui attendu est
// refait avant la partie, sans action du joueur, et la réparation est rendue pour le journal.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { b2sGameName, diagnose, repairPupForPlay, scriptFacts, type DoctorContext } from '../doctor';
import { expectedPackNames } from '../puppack';
import { readScriptPatch } from '../scriptpatch';
import { scanTables } from '../tables';
import { scriptCode } from '../vbscript';
import { vpxWithScript } from './fixtures';

const GHOSTBUSTERS = [
  'Option Explicit',
  'Const cGameName = "spagb_100"',
  'Const B2ScGameName = "spagb_100b2s"',
  'Sub LoadVPinSPA',
  '  Set Controller = CreateObject("VPinSPA.Controller")',
  '  With Controller : .GameName = cGameName : End With',
  '  Set B2SController = CreateObject("B2S.Server")',
  '  B2SController.B2SName = B2ScGameName',
  '  B2SController.Run()',
  'End Sub',
  '',
].join('\r\n');

test('Nom B2S donné par une variable : le pack est celui de B2S, pas celui du contrôleur', () => {
  const facts = scriptFacts(GHOSTBUSTERS);
  assert.equal(facts.b2sName, 'spagb_100b2s');
  assert.deepEqual(expectedPackNames(facts), ['spagb_100b2s']);
});

test('Nom B2S : forme littérale, variable, puis cGameName à défaut', () => {
  assert.equal(b2sGameName(scriptCode('Const cGameName = "a"\r\nController.B2SName = "b"\r\n')), 'b');
  assert.equal(b2sGameName(scriptCode('Const cGameName = "a"\r\nController.B2SName = cGameName\r\n')), 'a');
  assert.equal(b2sGameName(scriptCode('Const cGameName = "a"\r\n')), 'a');
  // Une ligne en commentaire ne compte pas.
  assert.equal(b2sGameName(scriptCode('Const cGameName = "a"\r\nConst N = "b"\r\n\' Controller.B2SName = N\r\n')), 'a');
  assert.equal(b2sGameName(scriptCode('Dim x\r\n')), undefined);
});

const TABLE = [
  'Option Explicit',
  'Const cGameName = "spagb_100"',
  'Const B2ScGameName = "spagb_100b2s"',
  'Sub Table1_Init()',
  '  LoadVPinSPA',
  'End Sub',
  'Sub LoadVPinSPA',
  '  Set B2SController = CreateObject("B2S.Server")',
  '  B2SController.B2SName = B2ScGameName',
  'End Sub',
  '',
].join('\r\n');

test('Script déjà adapté sous un ancien nom de pack : refait avant la partie avec le pack du nom B2S', () => {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-b2s-'));
  const folder = path.join(tablesDir, 'Ghostbusters (Stern 2016)');
  for (const pack of ['spagb_100', 'spagb_100b2s']) {
    const root = path.join(folder, 'pupvideos', pack, 'Backglass');
    fs.mkdirSync(root, { recursive: true });
    fs.writeFileSync(path.join(root, '..', 'screens.pup'), 'ScreenNum,ScreenDes,PlayList,PlayFile,Loopit,Active,Priority,CustomPos\r\n2,Backglass,Backglass,,0,show,,\r\n');
    fs.writeFileSync(path.join(root, 'fond.mp4'), pack === 'spagb_100b2s' ? 'complet'.repeat(100) : 'mp4');
  }
  fs.writeFileSync(path.join(folder, 'Ghostbusters.vpx'), vpxWithScript(TABLE));
  const vbs = path.join(folder, 'Ghostbusters.vbs');
  const trashDir = `${tablesDir}-corbeille`;
  const launched = () => readScriptPatch(fs.readFileSync(vbs, 'latin1'))?.loader?.pack;
  // Adaptation écrite par une version qui lisait cGameName (lecture du script d'avant).
  const before: DoctorContext = { tablesDir, script: { ...scriptFacts(TABLE), b2sName: 'spagb_100' } };
  repairPupForPlay(scanTables(tablesDir)[0]!, before, { trashDir });
  assert.equal(launched(), 'spagb_100');
  // Lecture d'aujourd'hui : le .vbs est refait d'office, la réparation est rendue pour le journal.
  const ctx: DoctorContext = { tablesDir, script: scriptFacts(TABLE) };
  const found = diagnose(scanTables(tablesDir)[0]!, ctx).find((f) => f.code === 'pupNotLoaded');
  assert.match(found?.detail ?? '', /spagb_100b2s/);
  const done = repairPupForPlay(scanTables(tablesDir)[0]!, ctx, { trashDir });
  assert.deepEqual(done.map((f) => f.code), ['pupNotLoaded']);
  assert.equal(launched(), 'spagb_100b2s');
  assert.match(fs.readFileSync(vbs, 'latin1'), /B2SInit "", "spagb_100b2s"/);
  // Plus rien à refaire.
  assert.deepEqual(repairPupForPlay(scanTables(tablesDir)[0]!, ctx, { trashDir }), []);
});
