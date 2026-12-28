// PupVideos en lien (jonction) vers PupVideos_2D / PupVideos_VR : la configuration d'un joueur de la VR (essai.11).
// Sous Windows, readdirSync rapporte une jonction avec isDirectory() === false : toute recherche de
// <table>\pupvideos par isDirectory() ignorait le pack, la table passait pour « sans PuP-Pack ».
// Invariant fixé ici : le pack est vu à travers le lien ; installer une option n'écrit que dans la copie
// visée par le lien, jamais dans l'autre ; le lien reste un lien. Données d'essai inventées.

import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { pupMemory, pupOptionOps, tablePupPacks } from '../doctor';
import { applyOps } from '../fileops';
import { detectPupLink, importLinkedModes } from '../modeconfig-link';
import { activeMode, modeStoreDir, modeSummary } from '../modeconfig';
import { isDirectoryLink } from '../dirlink';
import { activePacks, pupVideosDir } from '../pupdisabled';
import { readInfo, scanTables } from '../tables';
import { gotgPack, vpxWithScript } from './fixtures';

const SCRIPT = 'Set PuPlayer = CreateObject("PinUpPlayer.PinDisplay")\r\nPuPlayer.B2SInit "", "gotg_2020"\r\n';
const OPTION_0 = 'Option 0 - 3 Screen Desktop';
const OPTION_2 = 'Option 2 - 3 Screen FullDMD';

function digest(dir: string): string {
  const h = crypto.createHash('sha1');
  const walk = (d: string, rel: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      h.update(`${rel}/${e.name}:${e.isDirectory() ? 'd' : 'f'}\n`);
      if (e.isDirectory()) walk(path.join(d, e.name), `${rel}/${e.name}`);
      else h.update(fs.readFileSync(path.join(d, e.name)));
    }
  };
  walk(dir, '');
  return h.digest('hex');
}

/** Dossier de table : PupVideos_2D (option 0) et PupVideos_VR (option 2), pupvideos → PupVideos_2D. */
function linked(): { tablesDir: string; folder: string; infoFile: string } {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-lien-'));
  const folder = path.join(tablesDir, 'GOTG_2.1.1');
  fs.mkdirSync(folder);
  fs.mkdirSync(path.join(folder, 'PupVideos_2D', 'gotg_2020'), { recursive: true });
  fs.mkdirSync(path.join(folder, 'PupVideos_VR', 'gotg_2020'), { recursive: true });
  gotgPack(path.join(folder, 'PupVideos_2D', 'gotg_2020'), 0);
  gotgPack(path.join(folder, 'PupVideos_VR', 'gotg_2020'), 2);
  fs.symlinkSync(path.join(folder, 'PupVideos_2D'), path.join(folder, 'pupvideos'), 'junction');
  fs.writeFileSync(path.join(folder, 'GOTG_2.1.1.vpx'), vpxWithScript(SCRIPT));
  const infoFile = path.join(folder, 'GOTG_2.1.1.info');
  fs.writeFileSync(infoFile, JSON.stringify({ Info: { Title: 'Gardiens de la galaxie 2.1.1' } }));
  return { tablesDir, folder, infoFile };
}

test('PupVideos en lien : le pack est vu à travers le lien (médecin, listes, options)', () => {
  const { tablesDir, folder } = linked();
  assert.ok(isDirectoryLink(path.join(folder, 'pupvideos')));
  assert.equal(pupVideosDir(folder), path.join(folder, 'pupvideos'));
  assert.deepEqual(activePacks(folder), ['gotg_2020']);
  const [pack] = tablePupPacks(scanTables(tablesDir)[0]!);
  assert.equal(pack?.applied?.label, OPTION_0);
  fs.rmSync(tablesDir, { recursive: true, force: true });
});

test('PupVideos en lien : installer une option n’écrit que dans la copie visée, et le lien reste un lien', () => {
  const { tablesDir, folder, infoFile } = linked();
  const other = digest(path.join(folder, 'PupVideos_VR'));
  const entry = () => scanTables(tablesDir)[0]!;
  const [pack] = tablePupPacks(entry());
  const two = pack!.variants.find((v) => v.label === OPTION_2)!;
  const trashDir = `${tablesDir}-corbeille`;
  applyOps(pupOptionOps(entry(), pack!.root, pack!.pack, two, { chosen: 'user' }), { trashDir });
  assert.equal(tablePupPacks(entry())[0]!.applied?.label, OPTION_2);
  assert.ok(isDirectoryLink(path.join(folder, 'pupvideos')), 'le lien est intact');
  assert.equal(fs.readlinkSync(path.join(folder, 'pupvideos')).replace(/[\\/]+$/, '').toLowerCase().endsWith('pupvideos_2d'), true);
  assert.equal(digest(path.join(folder, 'PupVideos_VR')), other, 'l’autre copie n’a pas bougé d’un octet');
  assert.equal(pupMemory(readInfo(infoFile), 'gotg_2020')?.option, OPTION_2);
  // Ce que l'option a remplacé est à la corbeille, jamais supprimé à travers le lien.
  assert.ok(fs.existsSync(path.join(trashDir, 'PuPDesktopPunch.exe')));
  for (const dir of [tablesDir, trashDir]) fs.rmSync(dir, { recursive: true, force: true });
});

test('reprise : les copies voisines deviennent les instantanés de chaque mode, sans rien écrire dans le pack', () => {
  const { tablesDir, folder } = linked();
  const link = detectPupLink(path.join(folder, 'pupvideos'));
  assert.ok(link);
  const before = [digest(path.join(folder, 'PupVideos_2D')), digest(path.join(folder, 'PupVideos_VR'))];
  const dataDir = path.join(tablesDir, 'data');
  const imported = importLinkedModes(link!, dataDir);
  assert.ok(imported);
  const root = path.join(folder, 'pupvideos', 'gotg_2020');
  const summary = modeSummary(modeStoreDir(dataDir, root));
  assert.equal(summary.screens?.option, OPTION_0);
  assert.equal(summary.vr?.option, OPTION_2);
  assert.equal(activeMode(modeStoreDir(dataDir, root)), undefined, 'rien n’est dit en place : le lien décide');
  assert.deepEqual([digest(path.join(folder, 'PupVideos_2D')), digest(path.join(folder, 'PupVideos_VR'))], before);
  assert.ok(isDirectoryLink(path.join(folder, 'pupvideos')));
  fs.rmSync(tablesDir, { recursive: true, force: true });
});
