// Patch d'un PuP-Pack installé (09/12/2026 : patch français de Big Trouble, VPUniverse 14106).
// L'archive « BigTrouble\Backglass\…, BigTrouble\Topper\… » sans screens.pup était lue fichier
// par fichier : sans .vpx pour les placer, ses 257 vidéos partaient à plat à la racine de la table
// et le pack restait en anglais. Invariants fixés ici : un dossier qui complète un pack de la table
// choisie (même nom, ou mêmes sous-dossiers) se fond dans pupvideos\<pack>, arborescence comprise,
// les fichiers remplacés à la corbeille ; un fichier d'un sous-dossier sans place connue n'est
// jamais versé à plat dans le dossier d'une table ; un pack complet remplace toujours l'ancien.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { applyImport, planImport, type ImportSource } from '../tableimport';
import { vpxWithScript } from './fixtures';

const SCRIPT = 'Const cGameName = "BigTrouble"\r\nSet PuPlayer = CreateObject("PinUpPlayer.PinDisplay")\r\nPuPlayer.B2SInit "", cGameName\r\n';

function write(file: string, content: string | Buffer): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

/** Table installée avec son pack en anglais. */
function table(root: string) {
  const tablesDir = path.join(root, 'tables');
  const folder = path.join(tablesDir, 'Big Trouble (Bally 1987)');
  write(path.join(folder, 'Big Trouble 1.8 DOF for puppack.vpx'), vpxWithScript(SCRIPT));
  const pack = path.join(folder, 'pupvideos', 'BigTrouble');
  write(path.join(pack, 'screens.pup'), 'écrans');
  write(path.join(pack, 'Backglass', 'intro.mp4'), 'anglais');
  write(path.join(pack, 'Topper', 'attract.mp4'), 'anglais');
  const existing = [{ folder, title: 'Big Trouble', roms: [], pupNames: ['BigTrouble'] }];
  return { tablesDir, folder, pack, existing };
}

function plan(root: string, source: ImportSource) {
  const t = table(root);
  const p = planImport([source], { tablesDir: t.tablesDir, target: t.folder, existing: t.existing });
  const tp = p.tables.find((x) => x.folder === t.folder)!;
  return { ...t, plan: p, tp };
}

const flatInTable = (folder: string) => fs.readdirSync(folder).filter((f) => /\.(mp4|png|mp3)$/i.test(f));

test('patch dans un dossier au nom du pack : fondu dans pupvideos\\<pack>, arborescence comprise', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-puppatch-'));
  const staging = path.join(root, 'staging', 'recu');
  write(path.join(staging, 'BigTrouble', 'Backglass', 'intro.mp4'), 'français');
  write(path.join(staging, 'BigTrouble', 'Topper', 'nouveau.mp4'), 'français');
  write(path.join(staging, 'instalation.txt'), 'Copier le dossier BigTrouble dans le pack.');
  const { folder, pack, tp } = plan(root, { path: staging, mode: 'move', unpacked: true, label: 'Big Trouble patch french vpx.rar' });
  const patch = tp.steps.find((s) => s.kind === 'pup')!;
  assert.equal(patch.target, path.join('pupvideos', 'BigTrouble'));
  assert.equal(patch.pack, undefined, 'un patch ne remplace pas le pack en entier');
  assert.ok(!tp.steps.some((s) => /\.mp4$/i.test(s.target)), 'aucune vidéo rangée une à une');
  applyImport(tp, { trashDir: path.join(root, 'trash'), cleanupRoots: [] });
  assert.equal(fs.readFileSync(path.join(pack, 'Backglass', 'intro.mp4'), 'utf8'), 'français');
  assert.equal(fs.readFileSync(path.join(pack, 'Topper', 'nouveau.mp4'), 'utf8'), 'français');
  assert.equal(fs.readFileSync(path.join(pack, 'Topper', 'attract.mp4'), 'utf8'), 'anglais', 'ce que le patch ne touche pas reste');
  assert.equal(fs.readFileSync(path.join(pack, 'screens.pup'), 'utf8'), 'écrans');
  assert.ok(fs.readdirSync(path.join(root, 'trash'), { recursive: true }).some((f) => String(f).endsWith('intro.mp4')), 'la vidéo remplacée est à la corbeille');
  assert.deepEqual(flatInTable(folder), []);
  fs.rmSync(root, { recursive: true });
});

test('patch sans le nom du pack : reconnu à ses sous-dossiers, ou à son nom d’archive', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-puppatch-'));
  const staging = path.join(root, 'staging', 'recu');
  write(path.join(staging, 'Backglass', 'intro.mp4'), 'français');
  write(path.join(staging, 'Topper', 'nouveau.mp4'), 'français');
  const { folder, pack, tp } = plan(root, { path: staging, mode: 'move', unpacked: true, label: 'French patch.zip' });
  assert.deepEqual(tp.steps.map((s) => s.target), [path.join('pupvideos', 'BigTrouble')]);
  applyImport(tp, { trashDir: path.join(root, 'trash'), cleanupRoots: [] });
  assert.equal(fs.readFileSync(path.join(pack, 'Backglass', 'intro.mp4'), 'utf8'), 'français');
  assert.equal(fs.readFileSync(path.join(pack, 'Topper', 'nouveau.mp4'), 'utf8'), 'français');
  assert.deepEqual(flatInTable(folder), []);
  fs.rmSync(root, { recursive: true });

  const root2 = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-puppatch-'));
  const named = path.join(root2, 'staging', 'recu');
  write(path.join(named, 'Videos', 'fr.mp4'), 'français');
  const r2 = plan(root2, { path: named, mode: 'move', unpacked: true, label: 'BigTrouble.rar' });
  assert.deepEqual(r2.tp.steps.map((s) => s.target), [path.join('pupvideos', 'BigTrouble')], 'archive au nom du pack');
  fs.rmSync(root2, { recursive: true });
});

test('fichiers d’un sous-dossier sans place connue : jamais versés à plat dans la table', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-puppatch-'));
  const staging = path.join(root, 'staging', 'recu');
  write(path.join(staging, 'Divers', 'Sous', 'clip1.mp4'), 'x');
  write(path.join(staging, 'Divers', 'clip2.mp4'), 'x');
  const { folder, tp } = plan(root, { path: staging, mode: 'move', unpacked: true, label: 'Autre chose.zip' });
  assert.ok(!tp.steps.some((s) => /clip\d\.mp4$/i.test(s.target)), 'aucun fichier rangé à la racine');
  assert.ok(tp.warnings.some((w) => /Divers/.test(w) && /pas importés/.test(w)), 'l’avertissement le dit, une ligne par dossier');
  assert.equal(tp.warnings.filter((w) => /pas importés/.test(w)).length, 2);
  applyImport(tp, { trashDir: path.join(root, 'trash'), cleanupRoots: [] });
  assert.deepEqual(flatInTable(folder), []);
  fs.rmSync(root, { recursive: true });
});

test('pack complet au nom du pack installé : il remplace toujours l’ancien en entier', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-puppatch-'));
  const staging = path.join(root, 'staging', 'recu');
  write(path.join(staging, 'BigTrouble', 'screens.pup'), 'nouveaux écrans');
  write(path.join(staging, 'BigTrouble', 'Backglass', 'intro.mp4'), 'v2');
  const { tp } = plan(root, { path: staging, mode: 'move', unpacked: true, label: 'BigTrouble v2.zip' });
  const step = tp.steps.find((s) => s.kind === 'pup')!;
  assert.equal(step.target, path.join('pupvideos', 'BigTrouble'));
  assert.ok(step.pack, 'pack complet : rangé comme un pack');
  assert.ok(step.pack.replaces, 'l’ancien part à la corbeille en entier');
  fs.rmSync(root, { recursive: true });
});
