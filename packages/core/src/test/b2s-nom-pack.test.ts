// Nom du pack d'une table sans ROM : celui que le script donne à B2S Server, sous lequel PinUP Player
// cherchait le pack. Ghostbusters LE (VPinSPA), 29 novembre 2026 : cGameName "spagb_100" pour le
// contrôleur, `B2SController.B2SName = B2ScGameName` ("spagb_100b2s") pour B2S ; seule la forme
// littérale était lue, Cyber Pinball lançait et importait le pack spagb_100 (186 fichiers) au lieu
// du pack complet spagb_100b2s (374).
// Invariant : .B2SName, littéral ou variable, passe avant cGameName.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { b2sGameName, scriptFacts } from '../doctor';
import { expectedPackNames } from '../puppack';
import { scriptCode } from '../vbscript';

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
