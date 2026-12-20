import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { addAddBallGuard, addDofTap, addPinmameTap, addTableDofTap, applyCompatFixes, canalPointer, canalTag, closeCanal, openCanal, vbsString } from '../index';

// 19/12/2026 : VPX 10.9.0-7328 exécute les scripts avec libwinevbs, dont WScript.Shell.Environment n'est pas
// implémenté (« Environment.Item get(L"CYBERPINBALL_DOF_TAP") is not implemented »). Les retouches qui lisaient leur
// fichier dans une variable d'environnement étaient muettes : aucune LED sur une table originale, boîte « ajouter une
// bille » ouverte. Seul Scripting.FileSystemObject (le vrai scrrun de Wine) y marche : la classe de problème est
// « un script injecté ne dépend d'aucune API de WScript.Shell ».

const CTRL = ['Function SoundFX(sound, Toy)', 'End Function', 'Sub DOF(DOFevent, State)', '\tIf B2SOn Then', '\tEnd If', 'End Sub', 'Sub DOFALT(DOFevent, State)', 'End Sub', ''].join('\r\n');
const CORE = ['Sub vpmAddBall', 'End Sub', 'Sub vpmChange', '\tFor ii = 0 To UBound(ChgSol)', '\tNext', 'End Sub', ''].join('\r\n');
const OWN = 'Sub DOF(DOFevent, State)\r\nEnd Sub\r\nSub A_Hit : DOF 101, 1 : End Sub\r\n';

const FORBIDDEN = /WScript\s*\.|\bShell\b|\.Environment\b|ExpandEnvironmentStrings|GetEnvironmentVariable|\bRegRead\b|\.Run\s*\(/i;

test('tout script injecté par Cyber Pinball évite WScript.Shell et les variables d’environnement', () => {
  const written = [addDofTap(CTRL)!, addPinmameTap(CORE)!, addAddBallGuard(CORE)!, addTableDofTap(OWN)!, applyCompatFixes(OWN, ['dofTapOwnSub'])!];
  for (const text of written) {
    assert.ok(text.length > 100);
    // Les en-têtes sont des commentaires : seul le code compte.
    const code = text.split(/\r?\n/).map((l) => l.replace(/^\s*'.*$/, '').replace(/\s'[^"]*$/, '')).join('\n');
    assert.doesNotMatch(code, FORBIDDEN);
    assert.ok(code.includes(canalPointer('dof')) || code.includes(canalPointer('addball')), 'lit le repère du canal');
  }
});

// 19/12/2026 : le scrrun de libwinevbs (VPX 10.9) ouvre ses fichiers sans partage. Une écoute qui gardait son fichier
// ouvert toute la partie le rendait illisible pour Cyber Pinball (0 octet vu, aucune LED, tout arrivé à la fermeture de
// VPX). Classe : aucun script injecté ne garde un fichier ouvert au-delà de l'instruction qui l'écrit ou le lit.
test('tout script injecté par Cyber Pinball referme ses fichiers aussitôt (VPX 10.9 les ouvre sans partage)', () => {
  const written = [addDofTap(CTRL)!, addPinmameTap(CORE)!, addAddBallGuard(CORE)!, addTableDofTap(OWN)!];
  for (const text of written) {
    const lines = text.split(/\r?\n/);
    lines.forEach((line, i) => {
      if (!/OpenTextFile\s*\(/i.test(line) || /^\s*'/.test(line)) return;
      // Ouvert et lu ou écrit sur la même ligne, objet aussitôt relâché (.ReadLine … .Close, .WriteLine en chaîne)…
      if (/\.Close\b/.test(line) || /OpenTextFile\([^)]*\)\.Write/i.test(line)) return;
      // … ou dans CyberPinball_Out, refermé à la ligne suivante.
      assert.match(line, /Set CyberPinball_Out = /, `ligne ${i + 1} : ${line.trim()}`);
      assert.match(lines[i + 2] ?? '', /^\s*CyberPinball_Out\.Close : Set CyberPinball_Out = Nothing$/, `ligne ${i + 3}`);
      assert.match(line, /, 8, False\)/, 'jamais créé par le script : un fichier retiré en fin de partie reste retiré');
    });
  }
});

test('aucune source de Cyber Pinball n’écrit CreateObject("WScript…") dans un script VBS', () => {
  const dir = path.resolve(__dirname, '../../../../packages/core/src');
  const sources = fs.readdirSync(dir).filter((n) => n.endsWith('.ts'));
  assert.ok(sources.length > 50);
  for (const name of sources) {
    const text = fs.readFileSync(path.join(dir, name), 'utf8');
    // Seuls les détecteurs (creator-work.ts) et PowerShell (windowssettings.ts : New-Object -ComObject) en parlent.
    const lines = text.split(/\r?\n/).filter((l) => /CreateObject\s*\(\s*['"\\]*"?WScript/i.test(l) && !/New-Object/i.test(l));
    assert.deepEqual(lines, [], `${name} : une retouche VBS ne doit pas dépendre de WScript.Shell (VPX 10.9)`);
  }
});

test('une retouche d’avant le canal (variable d’environnement) est remplacée à la partie suivante', () => {
  const oldTap = ['\' CyberPinball-dof-tap: copy of the DOF events for Cyber Pinball (variable CYBERPINBALL_DOF_TAP)', 'Dim CyberPinball_DofTapFile, CyberPinball_DofTapReady', 'Sub CyberPinball_DofTap(n, s)', '\tDim p : p = CreateObject("WScript." & "Shell").Environment("Process").Item("CYBERPINBALL_DOF_TAP")', 'End Sub'];
  const legacy = ['Sub DOF(DOFevent, State)', "\tOn Error Resume Next : CyberPinball_DofTap DOFevent, State : On Error Goto 0 ' CyberPinball-dof-tap", 'End Sub', ...oldTap, ''].join('\r\n');
  const fixed = addDofTap(legacy)!;
  assert.ok(fixed.includes(canalTag('dof')) && !/Environment/.test(fixed));
  assert.equal(fixed.match(/Sub CyberPinball_DofTap\(/g)!.length, 1);
  assert.equal(addDofTap(fixed), fixed, 'idempotent');

  const legacyCore = addPinmameTap(CORE)!.replace(/' CyberPinball-pinmame-tap v2/g, "' CyberPinball-pinmame-tap v1");
  assert.ok(addPinmameTap(legacyCore)!.includes(canalTag('dof')));

  const current = addTableDofTap(OWN)!;
  const legacyTable = current.slice(0, current.indexOf("' CyberPinball-dof-tap: copy of the DOF events of the table")) + [...oldTap].join('\r\n').replace(/CyberPinball_DofTap\b/g, 'CyberPinball_DofTapTable').replace('events for', 'events of the table for') + '\r\n';
  assert.match(legacyTable, /Environment/);
  const refreshed = addTableDofTap(legacyTable)!;
  assert.ok(refreshed.includes(canalTag('dof')) && !/Environment/.test(refreshed));
  assert.equal(refreshed.match(/Sub CyberPinball_DofTapTable\(/g)!.length, 1);
});

test('le canal : ouvert par le repère, fermé seulement par la partie qui l’a ouvert', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-canal-'));
  process.env.CYBERPINBALL_CANAL_DIR = dir;
  try {
    openCanal('dof', 'C:\\a.txt');
    assert.equal(fs.readFileSync(canalPointer('dof'), 'latin1').trim(), 'C:\\a.txt');
    openCanal('dof', 'C:\\b.txt');
    closeCanal('dof', 'C:\\a.txt');
    assert.ok(fs.existsSync(canalPointer('dof')), 'la partie suivante garde son canal');
    closeCanal('dof', 'C:\\b.txt');
    assert.equal(fs.existsSync(canalPointer('dof')), false);
    closeCanal('dof', 'C:\\b.txt'); // déjà fermé : sans erreur
  } finally {
    delete process.env.CYBERPINBALL_CANAL_DIR;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('vbsString : guillemets doublés, hors ASCII en ChrW', () => {
  assert.equal(vbsString('C:\\a b\\c.txt'), '"C:\\a b\\c.txt"');
  assert.equal(vbsString('a"b'), '"a""b"');
  assert.equal(vbsString('Éric'), 'ChrW(201) & "ric"');
  assert.equal(vbsString(''), '""');
});
