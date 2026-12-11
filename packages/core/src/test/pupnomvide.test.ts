// The Big Lebowski Pinball (Original 2016, Marty02 / JPSalas), 11/12/2026 : le script met cPuPPack = "" puis appelle
// PuPlayer.B2SInit "", cPuPPack. Le pack est bien rangé dans pupvideos\BigLebowsky, mais le plugin PUP reçoit un nom vide
// et ne charge rien, et le médecin se taisait (les noms vides étaient écartés des noms attendus). Invariants : un nom vide
// en vigueur à l'appel est un nom à remplir ; un seul pack utilisable : le .vbs de Cyber Pinball le nomme, sans toucher
// aux autres « x = "" » ni au premier argument ; plusieurs : constat sans choix ; aucun : silence ; les réparations
// déjà dans le .vbs (usePUP) restent ; une seconde passe ne trouve plus rien.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { diagnose, repairPupForPlay, scriptFacts, type DoctorContext } from '../doctor';
import { repointPupName, type PupCabinet } from '../puppack';
import { readScriptPatch } from '../scriptpatch';
import { scanTables } from '../tables';
import { vpxWithScript } from './fixtures';

const CABINET: PupCabinet = { backglass: true, dmd: true, topper: false, fullDmd: true, tableBackglass: false };
const VPX = 'The Big Lebowski Pinball.vpx';
const SCREENS = ['ScreenNum,ScreenDes,PlayList,PlayFile,Loopit,Active,Priority,CustomPos', '1,DMD,,,0,off,,', '2,Backglass,Backglass,,0,show,,"2,2,4,95,93"', ''].join('\r\n');

/** Script réduit à ce qui compte : variable globale vide passée par une Sub, autres « = "" » à ne pas toucher. */
const BIG_LEBOWSKI = [
  'Option Explicit',
  'Dim usePUP: Dim cPuPPack: Dim PuPlayer: Dim lastName',
  'usePUP = False',
  'cPuPPack = ""   \' name of the PuP-Pack folder',
  'lastName = ""',
  'Const cGameName = "Big Lebowsky"',
  'Sub PuPStart(cPuPPack)',
  '  If usePUP = True Then',
  '    Set PuPlayer = CreateObject("PinUpPlayer.PinDisplay")',
  '    PuPlayer.B2SInit "",cPuPPack',
  '  End If',
  'End Sub',
  'PuPStart(cPuPPack)',
  'Sub pupevent(EventNum)',
  '  If usePUP Then PuPlayer.B2SData "E"&EventNum,1',
  'End Sub',
  'Sub Table1_Init()',
  '  If lastName = "" Then lastName = "x"',
  'End Sub',
  '',
].join('\r\n');

function pack(folder: string, name: string, empty = false): void {
  const root = path.join(folder, 'pupvideos', name);
  fs.mkdirSync(root, { recursive: true });
  if (empty) return;
  fs.writeFileSync(path.join(root, 'screens.pup'), SCREENS);
  fs.mkdirSync(path.join(root, 'Backglass'), { recursive: true });
  fs.writeFileSync(path.join(root, 'Backglass', 'a.mp4'), 'mp4');
}

function setup(script: string, packs: string[]): { tablesDir: string; folder: string } {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-pupvide-'));
  const folder = path.join(tablesDir, 'The Big Lebowski Pinball (Original 2016)');
  fs.mkdirSync(folder, { recursive: true });
  for (const p of packs) pack(folder, p);
  fs.writeFileSync(path.join(folder, VPX), vpxWithScript(script));
  return { tablesDir, folder };
}

const entry = (tablesDir: string) => scanTables(tablesDir).find((e) => e.file.endsWith(VPX))!;
const ctx = (tablesDir: string, script = BIG_LEBOWSKI, others: string[] = []): DoctorContext => ({ tablesDir, script: scriptFacts(script), cabinet: CABINET, otherPackNames: others });
const ops = (tablesDir: string) => ({ trashDir: `${tablesDir}-corbeille` });
const vbsOf = (folder: string) => path.join(folder, VPX.replace(/\.vpx$/, '.vbs'));
const missing = (tablesDir: string, script = BIG_LEBOWSKI, others: string[] = []) => diagnose(entry(tablesDir), ctx(tablesDir, script, others)).find((f) => f.code === 'pupMissing');

test('nom vide : reconnu en variable comme en littéral, pas pour un nom rempli', () => {
  assert.equal(scriptFacts(BIG_LEBOWSKI).pup?.emptyName, true);
  assert.deepEqual(scriptFacts(BIG_LEBOWSKI).pup?.packNames, []);
  const literal = ['Set PuPlayer = CreateObject("PinUpPlayer.PinDisplay")', 'PuPlayer.B2SInit "", ""'].join('\r\n');
  assert.equal(scriptFacts(literal).pup?.emptyName, true);
  // La variable reçoit un vrai nom avant l'appel : ce nom est le bon, rien n'est vide.
  const filled = ['cPuPPack = ""', 'cPuPPack = "Lebowski"', 'Set PuPlayer = CreateObject("PinUpPlayer.PinDisplay")', 'PuPlayer.B2SInit "", cPuPPack'].join('\r\n');
  assert.equal(scriptFacts(filled).pup?.emptyName, undefined);
  assert.deepEqual(scriptFacts(filled).pup?.packNames, ['Lebowski']);
});

test('nom vide : seule l’affectation lue par l’appel est remplie', () => {
  const out = repointPupName(BIG_LEBOWSKI, '', 'BigLebowsky')!;
  assert.match(out, /^cPuPPack = "BigLebowsky"   ' name of the PuP-Pack folder$/m);
  assert.match(out, /^lastName = ""$/m);
  assert.match(out, /PuPlayer\.B2SInit "",cPuPPack/);
  assert.match(out, /If lastName = "" Then lastName = "x"/);
  assert.equal(out.split('\r\n').length, BIG_LEBOWSKI.split('\r\n').length);
  assert.equal(scriptFacts(out).pup?.emptyName, undefined);
  assert.deepEqual(scriptFacts(out).pup?.packNames, ['BigLebowsky']);
  // Littéral : le deuxième argument change, le premier reste.
  const literal = ['Set PuPlayer = CreateObject("PinUpPlayer.PinDisplay")', 'x = ""', 'PuPlayer.B2SInit "", ""'].join('\n');
  assert.equal(repointPupName(literal, '', 'Pack')!, ['Set PuPlayer = CreateObject("PinUpPlayer.PinDisplay")', 'x = ""', 'PuPlayer.B2SInit "", "Pack"'].join('\n'));
  // Nom rempli, ou affectation qui n'en est pas une : rien à écrire.
  assert.equal(repointPupName(BIG_LEBOWSKI.replace('cPuPPack = ""', 'cPuPPack = "A"'), '', 'B'), undefined);
  assert.equal(repointPupName(BIG_LEBOWSKI.replace('cPuPPack = ""', 'If cPuPPack = "" Then Beep'), '', 'B'), undefined);
});

test('nom vide, un seul pack : le .vbs le nomme d’office, la réparation usePUP reste, la seconde passe est muette', () => {
  const { tablesDir, folder } = setup(BIG_LEBOWSKI, ['BigLebowsky']);
  const before = fs.readFileSync(path.join(folder, VPX));
  const found = missing(tablesDir);
  assert.ok(found?.fix, found?.detail);
  assert.match(found.fix.label, /BigLebowsky/);
  assert.match(found.detail, /seul pack/);
  const done = repairPupForPlay(entry(tablesDir), ctx(tablesDir), ops(tablesDir));
  assert.ok(done.some((f) => f.code === 'pupMissing'));
  const vbs = fs.readFileSync(vbsOf(folder), 'latin1');
  // Le nom est écrit, l'interrupteur allumé, rien d'autre ne bouge.
  assert.match(vbs, /^cPuPPack = "BigLebowsky"/m);
  assert.match(vbs, /^usePUP = True/m);
  assert.match(vbs, /^lastName = ""$/m);
  assert.match(vbs, /PuPlayer\.B2SInit "",cPuPPack/);
  assert.deepEqual(readScriptPatch(vbs)?.loader, { pack: 'BigLebowsky', replaces: '' });
  assert.equal(readScriptPatch(vbs)?.switches[0]?.variable, 'usePUP');
  assert.deepEqual(scriptFacts(vbs).pup?.packNames, ['BigLebowsky']);
  assert.deepEqual(fs.readFileSync(path.join(folder, VPX)), before);
  assert.ok(fs.existsSync(path.join(folder, 'pupvideos', 'BigLebowsky', 'screens.pup')));
  // Seconde passe : plus aucun constat, plus aucune réparation.
  const after = diagnose(entry(tablesDir), ctx(tablesDir));
  assert.ok(!after.some((f) => ['pupMissing', 'pupNotLoaded', 'pupDisabledByScript', 'scriptPatchStale', 'scriptOverride'].includes(f.code)), after.map((f) => f.code).join(', '));
  assert.deepEqual(repairPupForPlay(entry(tablesDir), ctx(tablesDir), ops(tablesDir)), []);
  // Le .vbs déjà réparé (usePUP) avant le nom : même résultat dans l'autre ordre.
  const { tablesDir: dir2, folder: folder2 } = setup(BIG_LEBOWSKI, ['BigLebowsky']);
  repairPupForPlay(entry(dir2), ctx(dir2), ops(dir2));
  assert.equal(fs.readFileSync(vbsOf(folder2), 'latin1'), vbs);
});

test('nom vide, plusieurs packs : constat qui les liste, sans choisir ni écrire', () => {
  const { tablesDir, folder } = setup(BIG_LEBOWSKI, ['BigLebowsky', 'Autre pack']);
  const found = missing(tablesDir);
  assert.equal(found?.fix, undefined);
  assert.match(found!.detail, /BigLebowsky/);
  assert.match(found!.detail, /Autre pack/);
  assert.deepEqual(repairPupForPlay(entry(tablesDir), ctx(tablesDir), ops(tablesDir)).filter((f) => f.code === 'pupMissing'), []);
  assert.ok(!/cPuPPack = "/.test(fs.existsSync(vbsOf(folder)) ? fs.readFileSync(vbsOf(folder), 'latin1') : ''));
  // Un pack réclamé par une autre version du dossier n'est pas un candidat.
  const one = missing(tablesDir, BIG_LEBOWSKI, ['Autre pack']);
  assert.match(one!.fix!.label, /BigLebowsky/);
});

test('nom vide, aucun pack : pas de fausse alerte', () => {
  const { tablesDir } = setup(BIG_LEBOWSKI, []);
  assert.equal(missing(tablesDir), undefined);
  // Un dossier vide n'est pas un pack.
  const { tablesDir: dir2, folder } = setup(BIG_LEBOWSKI, []);
  pack(folder, 'Vide', true);
  assert.equal(missing(dir2), undefined);
});

test('nom vide : un .vbs d’ailleurs n’est pas récrit, le constat le dit', () => {
  const { tablesDir, folder } = setup(BIG_LEBOWSKI, ['BigLebowsky']);
  const mine = BIG_LEBOWSKI + "' à moi\r\n";
  fs.writeFileSync(vbsOf(folder), mine, 'latin1');
  const found = missing(tablesDir);
  assert.equal(found?.fix, undefined);
  assert.match(found!.detail, /BigLebowsky/);
  repairPupForPlay(entry(tablesDir), ctx(tablesDir), ops(tablesDir));
  assert.match(fs.readFileSync(vbsOf(folder), 'latin1'), /^cPuPPack = ""/m);
});

test('nom vide : table mise à jour, le .vbs est refait avec le nom tant que le script le laisse vide', () => {
  const { tablesDir, folder } = setup(BIG_LEBOWSKI, ['BigLebowsky']);
  repairPupForPlay(entry(tablesDir), ctx(tablesDir), ops(tablesDir));
  const updated = BIG_LEBOWSKI.replace('Option Explicit', "' 3.7\r\nOption Explicit");
  fs.writeFileSync(path.join(folder, VPX), vpxWithScript(updated));
  const stale = diagnose(entry(tablesDir), ctx(tablesDir, updated)).find((f) => f.code === 'scriptPatchStale');
  const op = stale?.fix?.ops[0];
  assert.match(op?.op === 'write' ? op.content : '', /cPuPPack = "BigLebowsky"/);
  // L'auteur met enfin le vrai nom : la redirection n'a plus lieu d'être.
  const named = BIG_LEBOWSKI.replace('cPuPPack = ""', 'cPuPPack = "BigLebowsky"');
  fs.writeFileSync(path.join(folder, VPX), vpxWithScript(named));
  const gone = diagnose(entry(tablesDir), ctx(tablesDir, named)).find((f) => f.code === 'scriptPatchStale');
  const kept = gone?.fix?.ops[0];
  assert.equal(readScriptPatch(kept?.op === 'write' ? kept.content : '')?.loader, undefined);
});
