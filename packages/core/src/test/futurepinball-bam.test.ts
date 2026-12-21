// Mode de BackBox de BAM (19/12/2026) : seul l'int32 du profil de la borne change, jamais un mode choisi, toujours une sauvegarde.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import {
  BAM_BACKUP_SUFFIX,
  BAM_CFG_SIZE,
  bamBackboxModeOffset,
  bamCfgWithBackboxMode,
  BAM_HIDE_FP_LOGO_OFFSET,
  BAM_HIDE_OVERLAYS_OFFSET,
  BAM_REALITY_SIZE,
  bamRealityWithHiddenHud,
  BAM_CAMERA_BACKUP_SUFFIX,
  BAM_PROFILE_SIZE,
  bamCfgWithCamera,
  describeFuturePinballBackboxMode,
  describeFuturePinballCamera,
  ensureFuturePinballCamera,
  isDegenerateBamCamera,
  readBamCamera,
  describeFuturePinballHiddenHud,
  ensureFuturePinballHiddenHud,
  ensureFuturePinballBackboxMode,
  readBamBackboxMode,
} from '../futurepinball-bam';

/** Un cfg de BAM de la forme relevée : octets variés, profil de la borne en mode `mode`. */
function cfg(mode: number, seed = 7): Buffer {
  const b = Buffer.alloc(BAM_CFG_SIZE);
  for (let i = 0; i < b.length; i++) b[i] = (i * 31 + seed) & 0xff;
  b.writeInt32LE(1, 0x110);
  b.writeInt32LE(1, 0x510);
  b.writeInt32LE(mode, 0x910);
  return b;
}

function bamDir(files: Record<string, Buffer>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-bam-'));
  for (const [rel, data] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), data);
  }
  return dir;
}

const facts = (dir: string, over: Partial<Parameters<typeof ensureFuturePinballBackboxMode>[0]> = {}) => ({ bamDir: dir, tableName: 'Table (V2)', backglass: true, packDrawsBackglass: false, ...over });

test('BAM : le profil de la borne est le 3e, son mode est à l\'octet 0x910', () => {
  assert.equal(bamBackboxModeOffset(), 0x910);
  assert.equal(readBamBackboxMode(cfg(0)), 0);
  assert.equal(readBamBackboxMode(cfg(4)), 4);
  assert.equal(readBamBackboxMode(Buffer.alloc(100)), undefined, 'pas un cfg de BAM (taille)');
});

test('BAM : seul l\'int32 du mode du profil de la borne change (invariant)', () => {
  for (const seed of [1, 7, 200]) {
    const before = cfg(0, seed);
    const after = bamCfgWithBackboxMode(before, 4);
    const changed = [...before.keys()].filter((i) => before[i] !== after[i]);
    assert.deepEqual(changed, [0x910], 'un seul octet (0 devient 4, les trois autres étaient déjà à 0)');
    assert.equal(after.readInt32LE(0x910), 4);
    assert.equal(before.readInt32LE(0x910), 0, 'la source reste intacte');
    assert.equal(after.length, BAM_CFG_SIZE);
  }
  const wide = bamCfgWithBackboxMode(cfg(0x01020304), 4);
  assert.ok([...cfg(0x01020304).keys()].filter((i) => cfg(0x01020304)[i] !== wide[i]).every((i) => i >= 0x910 && i < 0x914), 'au plus l\'int32 de 4 octets');
  assert.throws(() => bamCfgWithBackboxMode(Buffer.alloc(10), 4));
});

test('BAM : le cfg de la table passe en Full width, avec sauvegarde de l\'original', () => {
  const original = cfg(0);
  const dir = bamDir({ 'cfg/Table (V2).cfg': original, 'default.cfg': cfg(0, 99) });
  const result = ensureFuturePinballBackboxMode(facts(dir));
  assert.equal(result.action, 'written');
  const file = path.join(dir, 'cfg', 'Table (V2).cfg');
  assert.deepEqual(fs.readFileSync(file), bamCfgWithBackboxMode(original, 4));
  assert.deepEqual(fs.readFileSync(file + BAM_BACKUP_SUFFIX), original, 'sauvegarde identique à l\'original');
  assert.deepEqual(fs.readFileSync(path.join(dir, 'default.cfg')), cfg(0, 99), 'default.cfg n\'est pas touché');
  assert.match(describeFuturePinballBackboxMode(result)!, /Full width.*sauvegarde/);
});

test('BAM : jamais par-dessus un mode choisi, ni deux fois, ni sans fronton, ni avec un PuP-Pack au fronton', () => {
  const chosen = bamDir({ 'cfg/Table (V2).cfg': cfg(3) });
  assert.deepEqual(ensureFuturePinballBackboxMode(facts(chosen)), { action: 'skipped', reason: 'mode-chosen', detail: '3' });
  assert.equal(readBamBackboxMode(fs.readFileSync(path.join(chosen, 'cfg', 'Table (V2).cfg'))), 3);

  const dir = bamDir({ 'cfg/Table (V2).cfg': cfg(0) });
  assert.equal(ensureFuturePinballBackboxMode(facts(dir)).action, 'written');
  // Le joueur remet « import from FP » : on ne recommence pas.
  fs.writeFileSync(path.join(dir, 'cfg', 'Table (V2).cfg'), cfg(0));
  assert.deepEqual(ensureFuturePinballBackboxMode(facts(dir)), { action: 'skipped', reason: 'already-done' });
  assert.equal(readBamBackboxMode(fs.readFileSync(path.join(dir, 'cfg', 'Table (V2).cfg'))), 0);

  const plain = bamDir({ 'cfg/Table (V2).cfg': cfg(0) });
  assert.deepEqual(ensureFuturePinballBackboxMode(facts(plain, { backglass: false })), { action: 'skipped', reason: 'no-backglass' });
  assert.deepEqual(ensureFuturePinballBackboxMode(facts(plain, { packDrawsBackglass: true })), { action: 'skipped', reason: 'pup-pack' });
  assert.equal(readBamBackboxMode(fs.readFileSync(path.join(plain, 'cfg', 'Table (V2).cfg'))), 0);
  assert.equal(fs.existsSync(path.join(plain, 'cfg', 'Table (V2).cfg' + BAM_BACKUP_SUFFIX)), false);
});

test('BAM : une table sans cfg reçoit la copie de default.cfg avec le seul mode changé ; sans default.cfg, rien', () => {
  const base = cfg(0, 55);
  const dir = bamDir({ 'default.cfg': base });
  const result = ensureFuturePinballBackboxMode(facts(dir));
  assert.equal(result.action, 'created');
  assert.deepEqual(fs.readFileSync(path.join(dir, 'cfg', 'Table (V2).cfg')), bamCfgWithBackboxMode(base, 4));
  assert.equal(fs.statSync(path.join(dir, 'cfg', 'Table (V2).cfg' + BAM_BACKUP_SUFFIX)).size, 0, 'sauvegarde vide : le cfg n\'existait pas');
  assert.deepEqual(ensureFuturePinballBackboxMode(facts(dir)), { action: 'skipped', reason: 'already-done' });

  const empty = bamDir({ 'cfg/autre.cfg': cfg(0) });
  assert.deepEqual(ensureFuturePinballBackboxMode(facts(empty)), { action: 'skipped', reason: 'no-default' });
  assert.equal(fs.existsSync(path.join(empty, 'cfg', 'Table (V2).cfg')), false);

  const bad = bamDir({ 'cfg/Table (V2).cfg': Buffer.alloc(500) });
  assert.equal(ensureFuturePinballBackboxMode(facts(bad)).action, 'skipped');
  assert.equal(fs.statSync(path.join(bad, 'cfg', 'Table (V2).cfg')).size, 500);
  assert.deepEqual(ensureFuturePinballBackboxMode(facts(path.join(os.tmpdir(), 'cp-bam-absent-xyz'))), { action: 'skipped', reason: 'no-bam' });
});

test('BAM : branché avant la partie, seulement avec BAM, d\'après les écrans et les packs de la table', () => {
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(frontend, /if \(fpInstall\?\.loader\) \{\s*(?:\/\/[^\n]*\s*)*const bamLine = describeFuturePinballBackboxMode\(fpCutBam \?\? ensureFuturePinballBackboxMode\(\{ bamDir: path\.dirname\(fpInstall\.loader\), tableName: path\.basename\(table\.file, path\.extname\(table\.file\)\), backglass: Boolean\(menuAssignments\.backglass\), packDrawsBackglass: Boolean\(fpPackScreens\?\.backglass\) \}\)\);/);
});

/** Un Reality.dat de BAM de la forme relevée : octets variés, logo et cadre aux valeurs données. */
function reality(logo: number, overlays = 0, size = BAM_REALITY_SIZE): Buffer {
  const b = Buffer.alloc(size);
  for (let i = 0; i < b.length; i++) b[i] = (i * 17 + 3) & 0xff;
  if (size > BAM_HIDE_OVERLAYS_OFFSET) {
    b[BAM_HIDE_FP_LOGO_OFFSET] = logo;
    b[BAM_HIDE_OVERLAYS_OFFSET] = overlays;
  }
  return b;
}

test('BAM : "Hide FP logo" (0x38C) et "Hide overlays" (0x390) de Reality.dat (928 octets) : eux seuls changent (invariant)', () => {
  assert.equal(BAM_REALITY_SIZE, 928);
  assert.equal(BAM_HIDE_FP_LOGO_OFFSET, 0x38c);
  assert.equal(BAM_HIDE_OVERLAYS_OFFSET, 0x390);
  for (const before of [reality(0), Buffer.alloc(BAM_REALITY_SIZE)]) {
    const after = bamRealityWithHiddenHud(before);
    const changed = [...before.keys()].filter((i) => before[i] !== after[i]);
    assert.deepEqual(changed, [0x38c, 0x390]);
    assert.equal(after[0x38c], 1);
    assert.equal(after[0x390], 1);
    assert.equal(before[0x38c], 0, 'la source reste intacte');
    assert.deepEqual([...before.keys()].filter((i) => before[i] !== bamRealityWithHiddenHud(before, ['logo'])[i]), [0x38c]);
    assert.deepEqual([...before.keys()].filter((i) => before[i] !== bamRealityWithHiddenHud(before, ['overlays'])[i]), [0x390]);
  }
  assert.throws(() => bamRealityWithHiddenHud(Buffer.alloc(100)), 'autre forme : refus');
});

test('BAM : logo et cadre ne sont cachés que dans un Reality.dat de la bonne taille, une fois, avec sauvegarde', () => {
  const dir = bamDir({ 'Reality.dat': reality(0) });
  const file = path.join(dir, 'Reality.dat');
  const before = fs.readFileSync(file);
  const result = ensureFuturePinballHiddenHud({ bamDir: dir });
  assert.equal(result.action, 'written');
  assert.deepEqual(fs.readFileSync(`${file}${BAM_BACKUP_SUFFIX}`), before, 'sauvegarde identique à l\'original');
  assert.deepEqual(fs.readFileSync(file), bamRealityWithHiddenHud(before));
  assert.match(describeFuturePinballHiddenHud(result)!, /logo de Future Pinball et cadre du DMD cachés.*Hide FP logo.*Hide overlays/);
  assert.deepEqual(ensureFuturePinballHiddenHud({ bamDir: dir }), { action: 'skipped', reason: 'already-hidden' });

  // Le joueur remet logo et cadre : obéi, rien n'est réécrit.
  fs.writeFileSync(file, before);
  assert.deepEqual(ensureFuturePinballHiddenHud({ bamDir: dir }), { action: 'skipped', reason: 'already-done' });
  assert.deepEqual(fs.readFileSync(file), before);

  // Le logo déjà caché par le joueur, le cadre à 0 : seul le cadre est posé.
  const half = bamDir({ 'Reality.dat': reality(1, 0) });
  const halfResult = ensureFuturePinballHiddenHud({ bamDir: half });
  assert.deepEqual(halfResult.action === 'written' ? halfResult.set : undefined, ['overlays']);
  // Un cadre réglé à une autre valeur par le joueur (2 = always) est laissé, le logo posé.
  const mixed = bamDir({ 'Reality.dat': reality(0, 2) });
  const mixedResult = ensureFuturePinballHiddenHud({ bamDir: mixed });
  assert.deepEqual(mixedResult.action === 'written' ? mixedResult.set : undefined, ['logo']);
  assert.equal(fs.readFileSync(path.join(mixed, 'Reality.dat'))[0x390], 2);

  // Autre version de BAM (taille), fichier absent (jamais créé), valeurs inattendues, pas de BAM.
  const other = bamDir({ 'Reality.dat': reality(0, 0, 1000) });
  assert.deepEqual(ensureFuturePinballHiddenHud({ bamDir: other }), { action: 'skipped', reason: 'bad-size', detail: '1000 octets' });
  assert.equal(fs.statSync(path.join(other, 'Reality.dat')).size, 1000);
  assert.match(describeFuturePinballHiddenHud({ action: 'skipped', reason: 'bad-size', detail: '1000 octets' })!, /autre version de BAM/);
  const none = bamDir({ 'cfg/x.cfg': cfg(0) });
  assert.deepEqual(ensureFuturePinballHiddenHud({ bamDir: none }), { action: 'skipped', reason: 'no-file' });
  assert.equal(fs.existsSync(path.join(none, 'Reality.dat')), false, 'jamais créé : BAM l\'écrit à son premier lancement');
  const odd = bamDir({ 'Reality.dat': reality(2, 2) });
  assert.deepEqual(ensureFuturePinballHiddenHud({ bamDir: odd }), { action: 'skipped', reason: 'value-chosen', detail: 'logo = 2, overlays = 2' });
  assert.deepEqual(ensureFuturePinballHiddenHud({ bamDir: path.join(os.tmpdir(), 'cp-bam-absent-xyz') }), { action: 'skipped', reason: 'no-bam' });
});

test('BAM : logo et cadre sont cachés avant la partie, avec BAM, sur une borne à fronton ou à écran DMD', () => {
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(frontend, /const hudHideLine = menuAssignments\.backglass \|\| menuAssignments\.dmd \? describeFuturePinballHiddenHud\(ensureFuturePinballHiddenHud\(\{ bamDir: path\.dirname\(fpInstall\.loader\) \}\)\) : undefined;/);
});

// Table réduite au centre du playfield (20/12/2026) : la caméra du cfg de BAM remise à zéro, rétablie d'après default.cfg.
/** Un cfg de BAM dont les trois profils ont la caméra donnée (null : celle du profil de `defaults`). */
function cfgWithCameras(cameras: Array<[number, number, number]>, mode = 1): Buffer {
  let b = cfg(mode);
  cameras.forEach(([x, y, z], profile) => { b = bamCfgWithCamera(b, profile, { x, y, z }); });
  return b;
}
const STOCK: Array<[number, number, number]> = [[-550, 810, 25], [-550, 810, 25], [-100, 80, 0]];

test('BAM : une caméra à zéro (table réduite au centre du playfield) est remise à celle de default.cfg, avec sauvegarde', () => {
  const broken = cfgWithCameras([[0, 0, 25.01], [-550, 810, 25], [-549, 796, 25.01]], 2);
  const dir = bamDir({ 'cfg/Ma table.cfg': broken, 'default.cfg': cfgWithCameras(STOCK) });
  const file = path.join(dir, 'cfg', 'Ma table.cfg');
  assert.equal(isDegenerateBamCamera(readBamCamera(broken, 0)!), true);
  const result = ensureFuturePinballCamera({ bamDir: dir, tableName: 'Ma table' });
  assert.equal(result.action, 'repaired');
  assert.deepEqual(result.action === 'repaired' ? result.profiles : undefined, [0]);
  const fixed = fs.readFileSync(file);
  assert.deepEqual(readBamCamera(fixed, 0), { x: -550, y: 810, z: 25 });
  // Les autres profils et tous les autres octets (dont le mode du fronton) ne bougent pas.
  assert.deepEqual(fixed.subarray(BAM_PROFILE_SIZE), broken.subarray(BAM_PROFILE_SIZE));
  assert.deepEqual(fixed.subarray(0, 120), broken.subarray(0, 120));
  assert.deepEqual(fixed.subarray(144), broken.subarray(144));
  assert.deepEqual(fs.readFileSync(`${file}${BAM_CAMERA_BACKUP_SUFFIX}`), broken);
  assert.match(describeFuturePinballCamera(result)!, /caméra du profil 1 .* à zéro .* default\.cfg/);
  // Idempotent : rien de plus, la sauvegarde d'origine reste la plus ancienne.
  assert.deepEqual(ensureFuturePinballCamera({ bamDir: dir, tableName: 'Ma table' }), { action: 'skipped', reason: 'ok' });
  assert.deepEqual(fs.readFileSync(`${file}${BAM_CAMERA_BACKUP_SUFFIX}`), broken);
});

test('BAM : une vue réglée par le joueur, un cfg absent ou étranger, une référence inutilisable ne sont jamais touchés', () => {
  // Vue réglée à la main (aucune caméra à 0 / 0) : intacte, même éloignée du défaut.
  const tuned = cfgWithCameras([[-300, 500, 25], [-550, 810, 25], [-120, 60, 0]]);
  const dir = bamDir({ 'cfg/t.cfg': tuned, 'default.cfg': cfgWithCameras(STOCK) });
  assert.deepEqual(ensureFuturePinballCamera({ bamDir: dir, tableName: 't' }), { action: 'skipped', reason: 'ok' });
  assert.deepEqual(fs.readFileSync(path.join(dir, 'cfg', 't.cfg')), tuned);
  assert.equal(fs.existsSync(path.join(dir, 'cfg', `t.cfg${BAM_CAMERA_BACKUP_SUFFIX}`)), false);
  // Le 3e profil « non touché » de BAM (0 / 0 / 0, Z = 0) n'est pas une caméra cassée.
  assert.equal(isDegenerateBamCamera({ x: 0, y: 0, z: 0 }), false);
  const untouched = bamDir({ 'cfg/u.cfg': cfgWithCameras([[-550, 810, 25], [-550, 810, 25], [0, 0, 0]]), 'default.cfg': cfgWithCameras(STOCK) });
  assert.deepEqual(ensureFuturePinballCamera({ bamDir: untouched, tableName: 'u' }), { action: 'skipped', reason: 'ok' });
  // Pas de cfg de la table (elle lit default.cfg), pas de BAM, cfg d'une autre taille.
  assert.deepEqual(ensureFuturePinballCamera({ bamDir: dir, tableName: 'absente' }), { action: 'skipped', reason: 'no-cfg' });
  assert.deepEqual(ensureFuturePinballCamera({ bamDir: path.join(os.tmpdir(), 'cp-bam-absent-xyz'), tableName: 'x' }), { action: 'skipped', reason: 'no-bam' });
  const odd = bamDir({ 'cfg/o.cfg': Buffer.alloc(1000) });
  assert.deepEqual(ensureFuturePinballCamera({ bamDir: odd, tableName: 'o' }), { action: 'skipped', reason: 'bad-cfg', detail: '1000 octets' });
  // Caméra cassée mais pas de default.cfg, ou un default.cfg à zéro aussi : rien d'inventé, le cfg reste tel quel.
  const broken = cfgWithCameras([[0, 0, 25], [0, 0, 25], [0, 0, 0]]);
  const noDefault = bamDir({ 'cfg/b.cfg': broken });
  assert.deepEqual(ensureFuturePinballCamera({ bamDir: noDefault, tableName: 'b' }), { action: 'skipped', reason: 'no-default' });
  const zeroDefault = bamDir({ 'cfg/b.cfg': broken, 'default.cfg': broken });
  assert.equal(ensureFuturePinballCamera({ bamDir: zeroDefault, tableName: 'b' }).action, 'skipped');
  assert.deepEqual(fs.readFileSync(path.join(zeroDefault, 'cfg', 'b.cfg')), broken);
  assert.match(describeFuturePinballCamera({ action: 'skipped', reason: 'no-default' })!, /laissée telle quelle/);
});

test('BAM : la caméra du cfg est vérifiée avant la partie, avec BAM, juste après le mode du fronton', () => {
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(frontend, /const cameraLine = describeFuturePinballCamera\(ensureFuturePinballCamera\(\{ bamDir: path\.dirname\(fpInstall\.loader\), tableName: /);
});
