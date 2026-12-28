// Carte graphique perdue par Windows en pleine partie (rapports du 23/12/2026) : l'écran d'arrêt disait
// « 0xC0000409 » et « Rien ne manque pour jouer ». Invariants : la perte se lit dans le journal de la dernière
// partie seulement, passe avant le PuP-Pack et le script, se regroupe toutes tables, et le conseil de pilote ne
// fait jamais installer un pilote qui ne gère plus l'une des cartes de la borne.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deviceLostLines, diagnoseVpxFailure, legacyNvidiaCard, pcLines, vpxDeviceLost } from '../index';
import { frontendSource } from './frontend-source';

const ABORT = 0xc0000409;
const START = '2026-12-23 08:28:47.074 INFO  [Main] [VPApp::InitInstance@332] Starting VPX - v10.8.1 Beta';
const LOAD = '2026-12-23 08:28:47.080 INFO  [Main] [PinTable::LoadGameFromFilename@1419] LoadGameFromFilename C:\\Tables\\Essai\\Essai.vpx';
const READY = '2026-12-23 08:28:50.240 INFO  [Main] [Player::Player@842] Startup done';
const PUP = '2026-12-23 08:28:49.900 INFO  [Main] [PUP:PUP::PUPManager::Start@80] PUP Manager start';
const LOST =
  '2026-12-23 08:28:52.427 ERROR [RenderThread] [RenderDevice::tBGFXCallback::fatal@93] renderer_d3d11.cpp:2550BGFX FATAL 4: Device is lost. FAILED HRESULT(887a0005) DXGI_ERROR_DEVICE_REMOVED (DXGI_ERROR_DEVICE_HUNG)';

test('règle : la perte de la carte se lit dans la dernière partie du journal, avec la raison la plus précise', () => {
  assert.equal(vpxDeviceLost([LOAD, READY, LOST]), 'DXGI_ERROR_DEVICE_HUNG');
  assert.equal(vpxDeviceLost(['x BGFX FATAL 4: Device is lost.']), 'Device is lost');
  // Une partie précédente l'avait perdue, pas celle-ci.
  assert.equal(vpxDeviceLost([LOAD, READY, LOST, LOAD, READY]), undefined);
  // Relancé, puis arrêté avant même de charger la table.
  assert.equal(vpxDeviceLost([START, LOAD, READY, LOST, START]), undefined);
  assert.equal(vpxDeviceLost([LOAD, READY]), undefined);
  // Repli de NVIDIA 3D Vision (0x887A0004) : la carte est toujours là.
  assert.equal(vpxDeviceLost(['NVIDIA 3D Vision: creating the stereo swapchain failed (0x887A0004), falling back']), undefined);
});

test('écran d’arrêt : la carte est nommée, avant le PuP-Pack qui venait de démarrer et avant une erreur du script', () => {
  const d = diagnoseVpxFailure([LOAD, PUP, READY, LOST], ABORT, 'Essai.vbs', undefined, { logWritten: true, pupActive: true })!;
  assert.equal(d.title, 'La carte graphique a cessé de répondre');
  assert.equal(d.deviceLost, true);
  assert.equal(d.withoutPup, undefined);
  assert.match(d.lines[0]!, /DXGI_ERROR_DEVICE_HUNG/);
  assert.ok(!d.lines.some((l) => /Rien ne manque/.test(l)));
  assert.match(d.journal, /^VPX arrêté \(Essai\.vbs\) : carte graphique perdue par Windows \(DXGI_ERROR_DEVICE_HUNG\) ; 0xC0000409/);
  const script = diagnoseVpxFailure([LOAD, 'Runtime error on line 3, col 1: Type incompatible', LOST], ABORT, 'Essai.vbs')!;
  assert.equal(script.deviceLost, true);
  // Sans la perte : le PuP-Pack garde son écran, et un code ordinaire ne donne rien.
  assert.equal(diagnoseVpxFailure([LOAD, PUP, READY], ABORT, 'Essai.vbs', undefined, { pupActive: true })!.withoutPup, true);
  assert.equal(diagnoseVpxFailure([LOAD, LOST], 0, 'Essai.vbs'), undefined);
});

test('conseil de pilote : une GTX 900 ou 10, même en seconde carte, borne la série du pilote', () => {
  assert.equal(legacyNvidiaCard(['NVIDIA GeForce RTX 3080 Ti', 'NVIDIA GeForce GTX 1050']), 'GeForce GTX 1050');
  for (const n of ['NVIDIA GeForce GTX 980 Ti', 'NVIDIA GeForce GTX 750 Ti', 'NVIDIA GeForce GT 1030']) assert.ok(legacyNvidiaCard([n]), n);
  for (const n of ['NVIDIA GeForce GTX 1650', 'NVIDIA GeForce GTX 1660 Ti', 'NVIDIA GeForce 9800 GT', 'NVIDIA GeForce RTX 4070', 'AMD Radeon RX 6700 XT', 'Intel(R) UHD Graphics 770']) assert.equal(legacyNvidiaCard([n]), undefined, n);
  assert.match(deviceLostLines('x', ['NVIDIA GeForce RTX 3080 Ti', 'NVIDIA GeForce GTX 1050']).at(-1)!, /série 580 .* GeForce GTX 1050/);
  assert.equal(deviceLostLines('x', ['NVIDIA GeForce RTX 3080 Ti']).length, 2);
  // Santé de la borne : même prudence ; une carte d'un autre fabricant garde le conseil général.
  const driverDate = '2020-01-10T00:00:00.000Z';
  const advice = (names: string[]) => pcLines({ displays: [], gpus: names.map((name) => ({ name, driverDate })) }, Date.parse('2026-12-28')).map((l) => l.detail);
  const [rtx, gtx, intel] = advice(['NVIDIA GeForce RTX 3080 Ti', 'NVIDIA GeForce GTX 1050', 'Intel(R) UHD Graphics 770']);
  for (const d of [rtx, gtx]) assert.match(d!, /série 580, la dernière qui gère ta GeForce GTX 1050/);
  assert.match(intel!, /installe le pilote récent/);
  assert.match(advice(['NVIDIA GeForce RTX 3080 Ti'])[0]!, /installe le pilote récent/);
});

test('application : les cartes de la borne vont au diagnostic, et ces arrêts se regroupent toutes tables', () => {
  const front = frontendSource();
  assert.match(front, /gpus: \(loadTechFacts\(loc\.dataDir\)\?\.pc\?\.gpus \?\? \[\]\)\.map\(\(g\) => g\.name\)/);
  assert.match(front, /known\?\.deviceLost \? 'carte-graphique' : known\?\.startup \? 'demarrage' : table\.id/);
});
