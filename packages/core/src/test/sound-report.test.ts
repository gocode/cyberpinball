// Rapports du 09/12/2026 (tables trop fortes, réglages du son sans effet) : le rapport de la borne joignait
// VPinballX.ini, mais pas le .ini de la table jouée, où Cyber Pinball écrit les volumes de VPX et qui
// l'emporte sur le réglage commun, ni les volumes gardés pour cette table (au-delà de 100, par sortie).
// Invariants : chaque lancement retient sa table ; le rapport joint son .ini et ses volumes, et seulement les siens.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { tableSoundAttachments, tableVolumesText } from '../index';
import { frontendSource } from './frontend-source';
import { REPO_ROOT } from './i18n-scan';

const evidence = require(path.join(REPO_ROOT, 'app', 'dist', 'launch-evidence.js')) as {
  rememberPlayedTable(t: { id: string; title: string; iniFile?: string }): void;
  lastPlayedTable(): { id: string; title: string; iniFile?: string } | undefined;
};

const relative = JSON.stringify({ version: 1, tables: { 'jp/Comete.vpx': { playfield: 150, backglass: 100 }, 'autre.vpx': { playfield: 120, backglass: 130 } }, gains: { 'jp/Comete.vpx': { pup: 200 }, 'autre.vpx': { rom: 180 } } });
const outputs = JSON.stringify({ version: 2, configurations: { borne: { 'jp/Comete.vpx': { fronton: 40, general: 70 }, 'autre.vpx': { plateau: 20 } }, salon: { 'jp/Comete.vpx': { plateau: 55 } } } });

test('le rapport joint le .ini de la dernière table et ses volumes, sans ceux des autres tables', () => {
  const files = tableSoundAttachments({ id: 'jp/Comete.vpx', title: 'Comète', tableIni: '[Player]\r\nSoundVolume = 30\r\n', relativeVolumes: relative, outputVolumes: outputs });
  assert.deepEqual(files.map((f) => f.name), ['table.ini', 'volumes-table.json']);
  assert.match(files[0]!.text, /SoundVolume = 30/);
  assert.match(files[0]!.about, /Comète/);
  const volumes = JSON.parse(files[1]!.text);
  assert.deepEqual(volumes, {
    table: 'Comète',
    id: 'jp/Comete.vpx',
    volumesRelatifs: { playfield: 150, backglass: 100 },
    gainsVoulus: { pup: 200 },
    volumesSorties: { borne: { fronton: 40, general: 70 }, salon: { plateau: 55 } },
  });
});

test('une table sans .ini ni volume gardé : seulement ses volumes, à leur valeur neutre', () => {
  const files = tableSoundAttachments({ id: 'neuve.vpx', title: 'Neuve', tableIni: '' });
  assert.deepEqual(files.map((f) => f.name), ['volumes-table.json']);
  assert.deepEqual(JSON.parse(tableVolumesText({ id: 'neuve.vpx', title: 'Neuve', relativeVolumes: '{illisible', outputVolumes: undefined })), { table: 'Neuve', id: 'neuve.vpx', volumesRelatifs: null, gainsVoulus: null, volumesSorties: {} });
});

test('chaque lancement retient sa table, et le rapport la joint', () => {
  evidence.rememberPlayedTable({ id: 'a.vpx', title: 'A', iniFile: 'C:/Tables/a.ini' });
  evidence.rememberPlayedTable({ id: 'b.vpx', title: 'B' });
  assert.deepEqual(evidence.lastPlayedTable(), { id: 'b.vpx', title: 'B' });
  // Retenue avant le lancement de VPX, réussi ou non ; le .ini est celui que VPX lit pour cette table.
  const front = frontendSource();
  const remember = front.indexOf('rememberPlayedTable({ id: played.id, title: played.title, iniFile: findTableIni(played.file).path })');
  assert.ok(remember > 0, 'le lancement retient sa table');
  assert.ok(remember < front.indexOf('launchVpx({ exe: install.exe'), 'retenue avant le lancement de VPX');
  const library = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'library.ts'), 'utf8');
  const body = library.slice(library.indexOf('function reportAttachments('), library.indexOf('function maskScreens('));
  assert.match(body, /lastPlayedTable\(\)/);
  assert.match(body, /tableSoundAttachments\(/);
  assert.match(body, /RELATIVE_VOLUMES_FILE/);
  assert.match(body, /OUTPUT_VOLUMES_FILE/);
});
