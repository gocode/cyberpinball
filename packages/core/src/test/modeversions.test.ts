// Version par défaut de la VR dans un groupe de versions : la roue garde la version des écrans, la partie en VR
// prend celle qu'on a choisie pour elle ; une version lancée exprès n'est jamais remplacée. Données d'essai inventées.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { gameGroupOf, gameVersionsInfoFile } from '../gameversions';
import { chosenVrVersion, setVrVersion, versionForMode, vrVersionOf } from '../modeversions';
import { scanTables } from '../tables';
import { vpxWithScript } from './fixtures';

function group(): { dir: string; tables: ReturnType<typeof scanTables> } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-vrver-'));
  const folder = path.join(dir, 'Demo');
  fs.mkdirSync(folder);
  fs.writeFileSync(path.join(folder, 'Demo 1.0.vpx'), vpxWithScript('Const cGameName="demo"\r\n'));
  fs.writeFileSync(path.join(folder, 'Demo VR 1.0.vpx'), vpxWithScript('Const cGameName="demo"\r\n'));
  fs.writeFileSync(gameVersionsInfoFile(folder), JSON.stringify({ Info: { Title: 'Demo' }, Other: { keep: 1 } }));
  return { dir, tables: scanTables(dir) };
}

test('version de la VR : choisie, relue, retirée ; le reste du .info est gardé', () => {
  const { dir, tables } = group();
  const folder = path.join(dir, 'Demo');
  assert.equal(chosenVrVersion(folder), undefined);
  setVrVersion(folder, path.join(folder, 'Demo VR 1.0.vpx'));
  assert.equal(chosenVrVersion(folder), 'demo vr 1.0.vpx');
  const info = JSON.parse(fs.readFileSync(gameVersionsInfoFile(folder), 'utf8'));
  assert.deepEqual(info.Other, { keep: 1 });
  assert.equal(vrVersionOf(tables[0]!, tables)?.file.toLowerCase().endsWith('demo vr 1.0.vpx'), true);
  setVrVersion(folder, undefined);
  assert.equal(chosenVrVersion(folder), undefined);
  assert.deepEqual(JSON.parse(fs.readFileSync(gameVersionsInfoFile(folder), 'utf8')).Other, { keep: 1 });
  fs.rmSync(dir, { recursive: true, force: true });
});

test('partie en VR : la version de la VR, sans choix la version par défaut ; une version lancée exprès reste', () => {
  const { dir, tables } = group();
  const folder = path.join(dir, 'Demo');
  const members = gameGroupOf(tables[0]!, tables)!.members;
  const wheel = members[0]!;
  const vrOne = members.find((m) => m.file !== wheel.file)!;
  assert.equal(versionForMode(wheel, tables, true).file, wheel.file, 'sans choix VR : la version par défaut');
  setVrVersion(folder, vrOne.file);
  assert.equal(versionForMode(wheel, tables, true).file, vrOne.file);
  assert.equal(versionForMode(wheel, tables, false).file, wheel.file, 'sur les écrans : inchangé');
  assert.equal(versionForMode(vrOne, tables, true).file, vrOne.file);
  const forced = members.find((m) => m.file !== wheel.file)!;
  assert.equal(versionForMode(forced, tables, true).file, forced.file, 'une version lancée exprès n’est pas remplacée');
  fs.rmSync(dir, { recursive: true, force: true });
});
