// Issue 16 de brentgl (10/12/2026) : le nom de pack lu dans le script est celui en vigueur à l'appel
// (dernière affectation avant B2SInit), un nom d'exemple ne sert jamais de dossier, un dossier sans
// fichier n'est ni copié ni créé, et le médecin signale ceux que l'import d'avant avait laissés.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { diagnose, scriptFacts, type DoctorContext } from '../doctor';
import { expectedPackNames, isPlaceholderPackName } from '../puppack';
import { packFolderNames } from '../pupnom';
import { planImport } from '../tableimport';
import { scanTables } from '../tables';
import { vpxWithScript } from './fixtures';

function write(file: string, content = ''): string {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

/** Type Iron Maiden (VPW 1.0.12) : le modèle laisse "pup-pack_name", puis la table donne son vrai nom. */
const IRON_MAIDEN = [
  'Dim cPuPPack : cPuPPack = "pup-pack_name"',
  'Dim pGameName : pGameName = "pup-pack_name"',
  'Set PuPlayer = CreateObject("PinUpPlayer.PinDisplay")',
  'pGameName = "IM_LOTB"',
  'PuPlayer.B2SInit "", pGameName',
].join('\r\n');

/** Type Blood Machines : deux affectations, c'est la dernière avant l'appel qui compte. */
const BLOOD_MACHINES = [
  'Dim pGameName',
  'pGameName = "BloodMachines"',
  'Set PuPlayer = CreateObject("PinUpPlayer.PinDisplay")',
  'pGameName = "bloodmach"',
  'PuPlayer.B2SInit "", pGameName',
].join('\r\n');

test('script : la valeur en vigueur à l’appel passe en tête, les autres restent en repli', () => {
  assert.deepEqual(scriptFacts(IRON_MAIDEN).pup?.packNames, ['IM_LOTB', 'pup-pack_name']);
  assert.deepEqual(scriptFacts(BLOOD_MACHINES).pup?.packNames, ['bloodmach', 'BloodMachines']);
  // Une affectation postérieure à l'appel ne passe pas devant celle qui est en vigueur.
  const late = ['pGameName = "A"', 'PuPlayer.B2SInit "", pGameName', 'pGameName = "B"'].join('\r\n');
  assert.deepEqual(scriptFacts(`Set PuPlayer = CreateObject("PinUpPlayer.PinDisplay")\r\n${late}`).pup?.packNames, ['A', 'B']);
});

test('nom d’exemple : jamais un dossier de destination', () => {
  assert.equal(isPlaceholderPackName('pup-pack_name'), true);
  assert.deepEqual(packFolderNames(expectedPackNames(scriptFacts(IRON_MAIDEN))), ['IM_LOTB']);
  assert.deepEqual(packFolderNames(['pup-pack_name']), []);
});

function importOf(script: string, packs: Record<string, string[]>): { dirs: string[]; warnings: string[]; skipped: string[] } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-pupnom-'));
  try {
    const tablesDir = path.join(root, 'tables');
    const src = path.join(root, 'source', 'Table (VPW 2026)');
    const vpx = write(path.join(src, 'Table (VPW 2026) 1.0.vpx'), 'vpx');
    for (const [name, files] of Object.entries(packs)) {
      fs.mkdirSync(path.join(root, 'source', 'PUPVideos', name), { recursive: true });
      for (const f of files) write(path.join(root, 'source', 'PUPVideos', name, f), 'x');
    }
    const scripts = new Map([[vpx.toLowerCase(), scriptFacts(script)]]);
    const plan = planImport([{ path: path.join(root, 'source'), mode: 'copy' }], { tablesDir, scripts });
    const table = plan.tables[0]!;
    return {
      dirs: table.steps.filter((s) => s.kind === 'pup').map((s) => path.basename(s.to)),
      warnings: table.warnings,
      skipped: (table.skipped ?? []).map((s) => path.basename(s.from)),
    };
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test('import : Iron Maiden copie IM_LOTB, jamais un dossier « pup-pack_name »', () => {
  const r = importOf(IRON_MAIDEN, { IM_LOTB: ['screens.pup', 'playlists.pup', 'a/b.mp4'] });
  assert.deepEqual(r.dirs, ['IM_LOTB']);
});

test('import : Blood Machines copie « bloodmach », le dossier vide « BloodMachines » n’est ni copié ni créé', () => {
  const r = importOf(BLOOD_MACHINES, { bloodmach: ['screens.pup', 'playlists.pup', 'a/b.mp4'], BloodMachines: [] });
  assert.deepEqual(r.dirs, ['bloodmach']);
  assert.ok(!r.dirs.includes('BloodMachines'));
});

test('import : un seul dossier, vide : rien n’est planifié et l’import avertit', () => {
  const r = importOf(BLOOD_MACHINES, { BloodMachines: [] });
  assert.deepEqual(r.dirs, []);
  assert.ok(r.warnings.some((w) => /BloodMachines/.test(w) && /aucun fichier/.test(w)), r.warnings.join(' | '));
});

test('médecin : le dossier vide laissé par un ancien import est signalé, avec sa mise à la corbeille ; le pack plein reste', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-pupnom-'));
  try {
    const folder = path.join(root, 'Iron Maiden (VPW 2025)');
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, 'Iron Maiden.vpx'), vpxWithScript(IRON_MAIDEN));
    fs.mkdirSync(path.join(folder, 'pupvideos', 'pup-pack_name'), { recursive: true });
    write(path.join(folder, 'pupvideos', 'IM_LOTB', 'screens.pup'), 'x');
    write(path.join(folder, 'pupvideos', 'IM_LOTB', 'Backglass', 'a.mp4'), 'x');
    const ctx: DoctorContext = { tablesDir: root, script: scriptFacts(IRON_MAIDEN), cabinet: { backglass: true, dmd: true, topper: false, fullDmd: true, tableBackglass: false } };
    const found = diagnose(scanTables(root)[0]!, ctx).find((f) => f.code === 'pupOrphan' && /pup-pack_name/.test(f.title));
    assert.ok(found, 'dossier vide non signalé');
    assert.deepEqual(found.fix?.ops.map((o) => (o.op === 'trash' ? path.basename(o.path) : o.op)), ['pup-pack_name']);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
