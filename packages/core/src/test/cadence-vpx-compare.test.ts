// Cadence d'une table comparée d'un VPX à l'autre (vpxcadence.ts, cadenceVersusJournal). Le 22/12/2026, une partie
// d'AC/DC sous le VPX d'essai 10.9 « laguait » (115,9 images/s pour 119,9, 7,9 % en retard) et rien ne disait si la
// 10.8.1 tenait la même table sur la même borne : chaque partie note désormais son VPX, garde la dernière partie de
// l'autre branche et écrit au journal si elle est au niveau ou en retrait.

import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { CADENCE_PER_TABLE, cadenceVersusJournal, parseVpxCadence, readVpxBuild, recordGameCadence, stallCauseOf, stallPlace, tableCadence } from '../vpxcadence';

const START_109 = '2026-12-27 12:36:51.012 INFO  [Main] [VPApp::InitInstance@354] Starting VPX - v10.9.0 Beta (Rev. 7328 (01908a0fb), windows BGFX 64bits)';
const START_108 = '2026-12-25 11:57:51.161 INFO  [Main] [VPApp::InitInstance@332] Starting VPX - v10.8.1 Beta (Rev. 5436 (af26b2d93-patched-cyberpinball-35), windows BGFX 64bits)';
const TABLE = 'C:\\CyberPinball\\tables\\AC DC (LUCI Premium) (Stern 2013)\\AC-DC LUCI Premium (Stern 2013) v1.3.vpx';
const end = (fps: number, p99: number, late: number, stalls = 0) => parseVpxCadence(`Cadence end: frames=5000 duration=45.0s fps=${fps} p50=8ms p95=9ms p99=${p99}ms max=29ms late=${late}% stalls=${stalls} worst10s=${fps - 1}fps`)!;

function logs(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-cadence-vpx-'));
}

test('cadence comparée : le VPX de la partie, lu dans sa ligne de démarrage', () => {
  assert.equal(readVpxBuild(['autre ligne', START_109]), '10.9.0-7328');
  assert.equal(readVpxBuild([START_108]), '10.8.1-5436');
  assert.equal(readVpxBuild(['2026-12-27 12:36:51.013 INFO  [Main] [VPApp::InitInstance@355] Settings file was loaded']), undefined);
});

test('cadence comparée : la 10.9 en retrait sur la 10.8.1 (partie du 22/12/2026), puis au niveau', () => {
  const dir = logs();
  recordGameCadence(dir, TABLE, end(119.8, 9, 0.1), 119.91, new Date('2026-12-21T10:00:00Z'), false, [], undefined, undefined, undefined, {}, '10.8.1-5436');
  recordGameCadence(dir, TABLE, end(115.9, 17, 7.9, 1), 119.91, new Date('2026-12-22T10:00:00Z'), false, [], undefined, undefined, undefined, {}, '10.9.0-7328');
  const lagged = cadenceVersusJournal('AC/DC', tableCadence(dir, TABLE));
  assert.match(lagged!, /EN RETRAIT sur la 10\.8 : 3,9 images\/s de moins, 7,8 point\(s\) d'images en retard de plus, 8 ms de plus au 99e centile, 1 à-coup\(s\) de plus/);
  assert.match(lagged!, /cette partie VPX 10\.9\.0-7328 115,9 images\/s pour 119,9 visées/);
  assert.match(lagged!, /dernière partie en 10\.8 \(2026-12-21\) VPX 10\.8\.1-5436 119,8 images\/s/);
  // Après le correctif des écrans : la partie du 27/12/2026 sur la borne.
  recordGameCadence(dir, TABLE, end(119.4, 10, 0.5), 119.91, new Date('2026-12-27T10:00:00Z'), false, [], undefined, undefined, undefined, {}, '10.9.0-7328');
  assert.match(cadenceVersusJournal('AC/DC', tableCadence(dir, TABLE))!, /au niveau de la 10\.8 — cette partie VPX 10\.9\.0-7328 119,4 images\/s/);
  // Et la 10.8.1 comparée à la dernière 10.9.
  recordGameCadence(dir, TABLE, end(119.7, 10, 0.2), 119.91, new Date('2026-12-28T10:00:00Z'), false, [], undefined, undefined, undefined, {}, '10.8.1-5436');
  assert.match(cadenceVersusJournal('AC/DC', tableCadence(dir, TABLE))!, /au niveau de la 10\.9 .* dernière partie en 10\.9 \(2026-12-27\)/);
});

test('cadence comparée : la dernière partie de l’autre VPX reste gardée au-delà des trois parties', () => {
  const dir = logs();
  recordGameCadence(dir, TABLE, end(119.8, 9, 0.1), 119.91, new Date('2026-12-20T10:00:00Z'), false, [], undefined, undefined, undefined, {}, '10.8.1-5436');
  for (let i = 0; i < CADENCE_PER_TABLE + 2; i++) recordGameCadence(dir, TABLE, end(119, 10, 0.5), 119.91, new Date(`2026-12-2${i + 1}T10:00:00Z`), false, [], undefined, undefined, undefined, {}, '10.9.0-7328');
  const kept = tableCadence(dir, TABLE);
  assert.equal(kept.filter((g) => g.vpx?.startsWith('10.9')).length, CADENCE_PER_TABLE);
  assert.equal(kept.filter((g) => g.vpx?.startsWith('10.8')).length, 1);
  assert.match(cadenceVersusJournal('AC/DC', kept)!, /dernière partie en 10\.8 \(2026-12-20\)/);
});

test('cadence comparée : rien à dire sans autre VPX, sans VPX connu, ou entre casque et écrans', () => {
  const dir = logs();
  recordGameCadence(dir, TABLE, end(119.8, 9, 0.1), 119.91, new Date('2026-12-21T10:00:00Z'), false, [], undefined, undefined, undefined, {}, '10.9.0-7328');
  recordGameCadence(dir, TABLE, end(119.8, 9, 0.1), 119.91, new Date('2026-12-22T10:00:00Z'), false, [], undefined, undefined, undefined, {}, '10.9.0-7482');
  assert.equal(cadenceVersusJournal('AC/DC', tableCadence(dir, TABLE)), undefined);
  recordGameCadence(dir, TABLE, end(89.9, 12, 0.3), 90, new Date('2026-12-23T10:00:00Z'), true, [], undefined, undefined, undefined, {}, '10.8.1-5436');
  assert.equal(cadenceVersusJournal('AC/DC', tableCadence(dir, TABLE)), undefined);
  recordGameCadence(dir, TABLE, end(119.8, 9, 0.1), 119.91, new Date('2026-12-24T10:00:00Z'));
  assert.equal(cadenceVersusJournal('AC/DC', tableCadence(dir, TABLE)), undefined);
});

test('cadence comparée : le compilateur de shaders de NVIDIA (VPX 10.9 en Direct3D 12) est reconnu comme le pilote', () => {
  const lines = ['Cadence: stall of 100 ms at 31.2s; main thread 12 samples: in ntdll.dll 12; under nvgpucomp64.dll 9, SDL364.dll 3'];
  assert.equal(stallPlace(lines)?.what, 'le pilote de la carte graphique');
  assert.deepEqual(stallCauseOf(lines), { kind: 'gpu', module: 'nvgpucomp64.dll', share: 0.75 });
});
