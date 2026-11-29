// Compilations de texte pendant la partie que les premières règles ne couvraient pas (29/11/2026, rapport d'une borne sous
// Defender : 95 à 98 % des relevés des à-coups dans MPCLIENT.DLL sur Hellboy et Daredevil). Formes couvertes : ExecuteGlobal
// d'une variable (FlipperPolarity : « str = "Sub " & t.Name & "_Hit() … End Sub'" : ExecuteGlobal(str) », dans une Class),
// texte de procédure avec commentaire final, Execute d'un texte écrit tel quel ou d'une expression simple, Eval d'un nom
// d'élément bâti (« Eval("LU" & i) »). Invariants : le script fait ce qu'il faisait (même sortie, cscript), les lignes
// restent à leur place, et le journal d'une partie mesurée dans l'antivirus nomme ce qui reste compilé.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { applyCompatFixes, compatFixesApplied, compatFixesFound, compileSitesJournal, compileSitesLeft } from '../scriptcompat';
import { scriptCode } from '../vbscript';
import { stallIsScan } from '../vpxcadence';

function run(script: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-compile-'));
  const file = path.join(dir, 'table.vbs');
  fs.writeFileSync(file, `${script}\r\nWScript.Echo said\r\n`, 'latin1');
  const result = spawnSync('cscript', ['//NoLogo', '//E:vbscript', file], { encoding: 'latin1', windowsHide: true, timeout: 60_000 });
  fs.rmSync(dir, { recursive: true, force: true });
  assert.ok(result.status === 0 && !result.stderr.trim(), result.stdout + result.stderr);
  return result.stdout.trim().replace(/\r\n/g, ' ');
}

/** Éléments inventés (un objet qui porte son nom, comme ceux de VPX) et les trois formes. */
const TABLE = [
  'Dim said : said = ""',
  'Class El',
  '  Public Name, Image',
  'End Class',
  'Dim LU1, LU2, LU3',
  'Set LU1 = New El : LU1.Name = "LU1"',
  'Set LU2 = New El : LU2.Name = "LU2"',
  'Set LU3 = New El : LU3.Name = "LU3"',
  'Dim Score3 : Score3 = 30',
  'Class Pol',
  '  Public Sub SetObjects(aName)',
  '    Dim str',
  '    str = "Sub " & aName & "_Hit() : said = said & ""hit" & aName & ","" : End Sub\'"',
  '    ExecuteGlobal(str)',
  '    ExecuteGlobal(str)',
  '  End Sub',
  'End Class',
  'Sub Paint(s)',
  '  Dim i',
  '  For i = 1 To 3',
  '    Eval("LU" & i).Image = s & i',
  '  Next',
  '  said = said & LU1.Image & LU2.Image & LU3.Image & ","',
  '  said = said & Eval("Score" & 3) & ","',
  'End Sub',
  'Sub Say(x) : said = said & x & "," : End Sub',
  'Sub Literal',
  '  Execute "Say ""lit"""',
  'End Sub',
  'Sub Joined(p)',
  '  Dim q : q = """pj"""',
  '  Execute "Say " & q',
  'End Sub',
  'Dim p1 : Set p1 = New Pol',
  'p1.SetObjects "A"',
  'A_Hit',
  'Paint "x" : Paint "y"',
  'Literal : Literal : Joined 1',
  '',
].join('\r\n');

test('repérage : ExecuteGlobal d’une variable (dans une Class), Eval de nom, Execute d’un texte ou d’une expression simple', () => {
  const found = (code: string) => compatFixesFound(scriptCode(code));
  assert.deepEqual(found(TABLE), ['executeGlobalOnce', 'executeOnce']);
  assert.deepEqual(found('Sub P(s)\r\n  ExecuteGlobal s\r\nEnd Sub\r\n'), ['executeGlobalOnce']);
  assert.deepEqual(found('ExecuteGlobal s\r\n'), [], 'premier niveau : une fois, au chargement');
  assert.deepEqual(found('Sub L\r\n  ExecuteGlobal GetTextFile("core.vbs")\r\nEnd Sub\r\n'), [], 'chargement de fichier');
  assert.deepEqual(found('Sub P\r\n  Dim o : o = Eval(x)\r\nEnd Sub\r\n'), [], 'Eval sans nom bâti');
  assert.deepEqual(found('Sub P\r\n  Dim n : n = Eval("&H" & s)\r\nEnd Sub\r\n'), [], 'Eval d’un nombre');
  assert.deepEqual(found('Class C\r\n  Sub P\r\n    Dim o : Set o = Eval("m_" & i)\r\n  End Sub\r\nEnd Class\r\n'), [], 'membres de Class : Eval laissé');
  assert.deepEqual(found('Sub P\r\n  Execute f(1)\r\nEnd Sub\r\n'), [], 'appel de fonction : évaluer deux fois changerait quelque chose');
});

test('correction : lignes à leur place, même sortie, une seule fois', () => {
  const before = run(TABLE);
  assert.equal(before, 'hitA,x1x2x3,30,y1y2y3,30,lit,lit,pj,');
  const fixed = applyCompatFixes(TABLE, ['executeGlobalOnce', 'executeOnce'])!;
  const a = TABLE.split('\r\n');
  const b = fixed.split('\r\n');
  const changed = a.flatMap((line, i) => (i < a.length - 1 && line !== b[i] ? [i] : []));
  assert.deepEqual(changed, [13, 14, 20, 23, 27, 31]);
  assert.match(b[13]!, /^ {4}CyberPinball_ExecuteGlobal\(str\)$/);
  assert.match(b[20]!, /^ {4}CyberPinball_Eval\("LU" & i\)\.Image = s & i$/);
  assert.equal(run(fixed), before);
  assert.deepEqual(compatFixesApplied(fixed), ['executeGlobalOnce', 'executeOnce']);
  assert.equal(applyCompatFixes(fixed, ['executeGlobalOnce', 'executeOnce']), fixed, 'déjà là : rien de plus');
  assert.deepEqual(compatFixesFound(scriptCode(fixed)), [], 'plus rien à réécrire');
});

test('Eval : un nom inconnu lève la même erreur ; un résultat qui n’est pas un élément reste évalué à chaque appel', () => {
  const script = [
    'Dim said : said = ""',
    'Dim Counter : Counter = 0',
    'Sub Tick',
    '  Counter = Counter + 1',
    '  said = said & Eval("Count" & "er") & ","',
    'End Sub',
    'Sub Bad',
    '  On Error Resume Next',
    '  Dim o : Set o = Eval("Nope" & 1)',
    '  said = said & "err" & Err.Number & ","',
    'End Sub',
    'Tick : Tick : Bad : Bad',
    '',
  ].join('\r\n');
  const before = run(script);
  assert.equal(before, '1,2,err424,err424,');
  const fixed = applyCompatFixes(script, ['executeOnce'])!;
  assert.notEqual(fixed, script);
  assert.equal(run(fixed), before);
});

test('journal : une partie mesurée dans l’antivirus nomme la forme et la ligne de ce qui reste compilé', () => {
  const left = compileSitesLeft(scriptCode('Sub P(s)\r\n  Execute f(1)\r\n  ExecuteGlobal s\r\nEnd Sub\r\nClass C\r\n  Sub Q\r\n    Set o = Eval("m_" & i)\r\n  End Sub\r\nEnd Class\r\n'));
  assert.deepEqual(left, [
    { line: 2, form: 'Execute' },
    { line: 3, form: 'ExecuteGlobal' },
    { line: 7, form: 'Eval' },
  ]);
  const fixed = applyCompatFixes(TABLE, ['executeGlobalOnce', 'executeOnce'])!;
  assert.deepEqual(compileSitesLeft(scriptCode(fixed)), [], 'nos propres Sub et le repli d’Execute ne comptent pas');
  const line = compileSitesJournal('T', fixed, compatFixesApplied(fixed));
  assert.match(line, /réécritures : executeGlobalOnce, executeOnce ; aucune compilation repérée/);
  assert.match(compileSitesJournal('T', 'Sub P(s)\r\n  Execute f(1)\r\nEnd Sub\r\n', undefined), /script du \.vpx, sans réécriture ; compilations restées au script pendant la partie : Execute l\. 2\./);
  const timers = 'Sub P : vpmTimer.AddTimer 5, "Say 1" : End Sub\r\n';
  assert.deepEqual(compileSitesLeft(scriptCode(timers)), [{ line: 1, form: 'AddTimer' }]);
});

test('stallIsScan : seulement quand VPX attendait dans un antivirus', () => {
  const stall = (module: string) => [`Cadence: stall of 200 ms; main thread 10 samples: in ${module} 10; under ${module} 10`];
  assert.equal(stallIsScan(stall('MPCLIENT.DLL')), true);
  assert.equal(stallIsScan(stall('SDL364.dll')), false);
  assert.equal(stallIsScan([]), false);
});
