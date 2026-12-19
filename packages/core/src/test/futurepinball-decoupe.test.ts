// Backbox de Future Pinball réparti sur le fronton et l'écran du DMD (19/12/2026) : zones, proportions, décision, mode de BAM.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import { BAM_BACKUP_SUFFIX, BAM_CFG_SIZE, backboxModeShowsAll, bamCfgWithBackboxMode, ensureFuturePinballBackboxMode, readBamBackboxMode } from '../futurepinball-bam';
import { backboxCutPieces, backboxWindowFits, backboxZonesOf, backboxZoneRect, containRect, decideBackboxCut, describeBackboxCutSkipped, PINEVENT_V2_ZONES } from '../futurepinball-decoupe';

const SCREEN = { width: 1920, height: 1080 };

test('découpe : les zones PinEvent V2 retombent sur les rectangles relevés sur la borne (1920 × 1080)', () => {
  assert.deepEqual(backboxZoneRect(PINEVENT_V2_ZONES.translite, SCREEN), { x: 460, y: 0, width: 996, height: 628 });
  assert.deepEqual(backboxZoneRect(PINEVENT_V2_ZONES.panel, SCREEN), { x: 692, y: 738, width: 528, height: 282 });
});

test('découpe : les zones suivent la taille de la fenêtre (même proportion), jamais de pixels codés en dur', () => {
  const small = backboxZoneRect(PINEVENT_V2_ZONES.translite, { width: 1280, height: 720 });
  assert.deepEqual(small, { x: 307, y: 0, width: 664, height: 419 });
  const big = backboxZoneRect(PINEVENT_V2_ZONES.panel, { width: 3840, height: 2160 });
  assert.deepEqual(big, { x: 1384, y: 1476, width: 1056, height: 564 });
});

test('découpe : une zone tient en entier sur son écran, centrée, proportions gardées (la preuve de la borne)', () => {
  // Translite 996 × 628 sur 1920 × 1080 : 1713 × 1080 centré en x=103 ; panneau 528 × 282 : 1920 × 1025 en y=27.
  assert.deepEqual(containRect({ width: 996, height: 628 }, SCREEN), { x: 103, y: 0, width: 1713, height: 1080 });
  assert.deepEqual(containRect({ width: 528, height: 282 }, SCREEN), { x: 0, y: 27, width: 1920, height: 1025 });
  for (const [w, h] of [[996, 628], [528, 282], [100, 900], [3000, 600]] as const) {
    const r = containRect({ width: w, height: h }, SCREEN);
    assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.width <= SCREEN.width && r.y + r.height <= SCREEN.height, `${w}×${h} dans l'écran`);
    assert.ok(Math.abs(r.width / r.height - w / h) < 0.02 * (w / h) + 0.01, `${w}×${h} proportions`);
  }
});

test('découpe : la fenêtre du jeu doit être 16/9 ; sinon aucune pièce', () => {
  assert.equal(backboxWindowFits({ width: 1920, height: 1080 }), true);
  assert.equal(backboxWindowFits({ width: 1280, height: 720 }), true);
  assert.equal(backboxWindowFits({ width: 1920, height: 1200 }), false);
  assert.equal(backboxWindowFits({ width: 1000, height: 1000 }), false);
  assert.equal(backboxWindowFits({ width: 0, height: 0 }), false);
  assert.deepEqual(backboxCutPieces(PINEVENT_V2_ZONES, { width: 1920, height: 1200 }, SCREEN, SCREEN), []);
  const pieces = backboxCutPieces(PINEVENT_V2_ZONES, SCREEN, SCREEN, SCREEN);
  assert.deepEqual(pieces.map((p) => p.role), ['backglass', 'dmd']);
  assert.deepEqual(pieces[0]!.dest, { x: 103, y: 0, width: 1713, height: 1080 });
  assert.deepEqual(pieces[1]!.dest, { x: 0, y: 27, width: 1920, height: 1025 });
});

test('découpe : la famille se lit dans le script ou le nom du fichier de la table', () => {
  assert.equal(backboxZonesOf("'FullDMD - PinEvent V2 only supports FullDMD!\r\n", 'x.fpt'), PINEVENT_V2_ZONES);
  assert.equal(backboxZonesOf(undefined, "Masters (PinEvent V2, FizX - 1.41).fpt"), PINEVENT_V2_ZONES);
  assert.equal(backboxZonesOf('Sub Table_Init\r\nEnd Sub', 'Autre table.fpt'), undefined);
  assert.equal(backboxZonesOf('PinEvent V1 seulement', 'Autre.fpt'), undefined);
});

const facts = (over: Partial<Parameters<typeof decideBackboxCut>[0]> = {}) => ({ script: 'PinEvent V2', tableFile: 't.fpt', backglassScreen: SCREEN, dmdScreen: SCREEN, packDraws: false, bamShowsAll: true, ...over });

test('découpe : seulement avec fronton ET DMD, sans PuP-Pack qui dessine, famille connue, BAM montrant tout', () => {
  assert.deepEqual(decideBackboxCut(facts()), { cut: true, zones: PINEVENT_V2_ZONES });
  assert.deepEqual(decideBackboxCut(facts({ backglassScreen: undefined })), { cut: false, reason: 'no-backglass' });
  assert.deepEqual(decideBackboxCut(facts({ dmdScreen: undefined })), { cut: false, reason: 'no-dmd' });
  assert.deepEqual(decideBackboxCut(facts({ packDraws: true })), { cut: false, reason: 'pup-pack' });
  assert.deepEqual(decideBackboxCut(facts({ script: 'rien', tableFile: 'z.fpt' })), { cut: false, reason: 'unknown-family' });
  assert.deepEqual(decideBackboxCut(facts({ bamShowsAll: false })), { cut: false, reason: 'bam-mode' });
  for (const reason of ['no-backglass', 'no-dmd', 'pup-pack', 'unknown-family', 'bam-mode'] as const) assert.ok(describeBackboxCutSkipped(reason).length > 5);
});

function cfg(mode: number): Buffer {
  const b = Buffer.alloc(BAM_CFG_SIZE);
  for (let i = 0; i < b.length; i++) b[i] = (i * 31 + 7) & 0xff;
  b.writeInt32LE(mode, 0x910);
  return b;
}
function bamDir(files: Record<string, Buffer>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-decoupe-'));
  for (const [rel, data] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), data);
  }
  return dir;
}
const bamFacts = (dir: string) => ({ bamDir: dir, tableName: 'T', backglass: true, packDrawsBackglass: false, wanted: 'backglass' as const });
const modeOf = (dir: string) => readBamBackboxMode(fs.readFileSync(path.join(dir, 'cfg', 'T.cfg')));

test('BAM « Backglass » (mode 2) : réglé depuis « import from FP », jamais par-dessus un mode choisi, repris depuis notre Full width', () => {
  const fresh = bamDir({ 'cfg/T.cfg': cfg(0) });
  const done = ensureFuturePinballBackboxMode(bamFacts(fresh));
  assert.equal(done.action, 'written');
  assert.equal(modeOf(fresh), 2);
  assert.deepEqual(fs.readFileSync(path.join(fresh, 'cfg', 'T.cfg')), bamCfgWithBackboxMode(cfg(0), 2));
  assert.deepEqual(fs.readFileSync(path.join(fresh, 'cfg', 'T.cfg' + BAM_BACKUP_SUFFIX)), cfg(0));
  assert.equal(backboxModeShowsAll(done), true);
  // Deuxième partie : déjà réglé, ça montre tout.
  const again = ensureFuturePinballBackboxMode(bamFacts(fresh));
  assert.deepEqual(again, { action: 'skipped', reason: 'already-set' });
  assert.equal(backboxModeShowsAll(again), true);

  // Un joueur qui a choisi un autre mode est obéi, et la découpe n'a pas lieu.
  const chosen = bamDir({ 'cfg/T.cfg': cfg(3) });
  const refused = ensureFuturePinballBackboxMode(bamFacts(chosen));
  assert.deepEqual(refused, { action: 'skipped', reason: 'mode-chosen', detail: '3' });
  assert.equal(backboxModeShowsAll(refused), false);
  assert.equal(modeOf(chosen), 3);

  // Notre ancien Full width (sauvegarde déjà posée) est repris, sans écraser la sauvegarde d'origine.
  const old = bamDir({ 'cfg/T.cfg': cfg(0) });
  ensureFuturePinballBackboxMode({ bamDir: old, tableName: 'T', backglass: true, packDrawsBackglass: false });
  assert.equal(modeOf(old), 4);
  const migrated = ensureFuturePinballBackboxMode(bamFacts(old));
  assert.equal(migrated.action, 'written');
  assert.equal(modeOf(old), 2);
  assert.deepEqual(fs.readFileSync(path.join(old, 'cfg', 'T.cfg' + BAM_BACKUP_SUFFIX)), cfg(0), 'la sauvegarde reste celle d\'origine');

  // Un Full width choisi à la main (aucune sauvegarde de nous) reste.
  const manual = bamDir({ 'cfg/T.cfg': cfg(4) });
  assert.equal(ensureFuturePinballBackboxMode(bamFacts(manual)).action, 'skipped');
  assert.equal(modeOf(manual), 4);
});

test('découpe : branchée dans la partie de Future Pinball, sans dmdext ni déplacement du fronton, écrans noirs dessous', () => {
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(frontend, /const fpCut = fpCutWanted\?\.cut && fpCutBam && backboxModeShowsAll\(fpCutBam\) \? fpCutWanted : undefined;/);
  assert.match(frontend, /wantsDmd: Boolean\(menuAssignments\.dmd\) && !fpPackScreens\?\.fullDmd && !fpCut,/, 'pas de dmdext quand le panneau va sur le DMD');
  assert.match(frontend, /fp\?\.dmdMirror && !fpPackScreens\?\.fullDmd && !fpCut \? startDmdMirror/);
  assert.match(frontend, /const backboxWatch =\s*simulated === undefined && command && fp && !fpCut/, 'la fenêtre du jeu n\'est pas déplacée quand la découpe a lieu');
  assert.match(frontend, /backboxCut\?\.tick\(\);/);
  assert.match(frontend, /backboxCut\?\.stop\(\);\s*backboxCutRoles = new Set\(\);/, 'miniatures désinscrites à la fin de la partie');
  assert.match(frontend, /blank: backboxCutRoles\.has\(r\) \|\| blankGameDmd\(/, 'nos écrans sont noirs sous les miniatures');
  assert.match(frontend, /ignored: \(stack\) => backboxCut\?\.sourceOf\(stack\) \}/, 'la fenêtre découpée n\'occupe aucun écran (suivi des écrans occupés)');
  const app = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'futurepinball-decoupe.ts'), 'utf8');
  assert.doesNotMatch(app, /setWindowBounds|moveWindow|minimi[sz]e|ShowWindow/, 'la fenêtre du jeu n\'est ni déplacée ni réduite');
});
