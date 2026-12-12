// Vision 3D, chaîne de la Kinect pour Xbox One sans capteur : une fausse Kinect20.dll (construite par
// scripts/vision3d.mjs, packages/vpx-vision3d/test/kinect2-factice.cpp) sert les interfaces COM du
// SDK 2.0. HeadTracker la lit par koffi, mesure la position de jeu, puis envoie le déplacement de la
// tête (10 cm vers la droite du joueur) par UDP, et relâche tout à l'arrêt.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { kinect2SensorOf, parseVision3dSetting, vision3dHardware, vision3dReadiness, type Vision3dHardware } from '../vision3d';
import type { ObservedUsbDevice } from '../model';
import { runElectron } from './electron-run';
import { REPO } from './interne';
import { removeTempDir } from './temp-dir';

const FAKE_DLL = path.join(REPO, 'build', 'vision3d', 'Release', 'kinect2-factice.dll');

const usb = (pid: number, suffix = '', deviceClass = 'USB'): ObservedUsbDevice => ({ vid: 0x045e, pid, instanceId: `USB\\VID_045E&PID_${pid.toString(16).padStart(4, '0').toUpperCase()}${suffix}\\1`, deviceClass }) as ObservedUsbDevice;
const none: Vision3dHardware = { kinect1: false, kinect1Driver: false, kinect2: false, webcams: [] };
const ready2: Vision3dHardware = { ...none, kinect2: true, kinect2Driver: true, kinect2Camera: { started: true, problem: 0 } };

test('Kinect 2 : reconnue avec son capteur (interface du pilote d’abord), jamais comptée comme webcam', () => {
  const devices = [usb(0x02d9), usb(0x02c4, '', 'USB'), usb(0x02c4, '&MI_00', 'KinectSensor')];
  assert.match(kinect2SensorOf(devices)!.instanceId, /&MI_00/);
  const hw = vision3dHardware(devices, false, false, undefined, false, { driver: true });
  assert.equal(hw.kinect2Driver, true);
  assert.deepEqual(hw.kinect2Camera, { started: true, problem: 0 });
  assert.deepEqual(hw.webcams, []);
  // Le concentrateur seul (adaptateur sans capteur, ou capteur pas vu).
  assert.equal(vision3dHardware([usb(0x02d9)], false).kinect2Camera, 'absent');
  assert.equal(vision3dHardware([], false).kinect2Camera, undefined);
});

test('Kinect 2 : prête, pilote à installer, pilote refusé, capteur absent', () => {
  assert.deepEqual(vision3dReadiness(ready2), { ready: true, source: 'kinect2', label: 'Kinect pour Xbox One' });
  const missing = vision3dReadiness({ ...ready2, kinect2Driver: false });
  assert.ok(!missing.ready && missing.installKinectDriver && missing.kinect2);
  const code28 = vision3dReadiness({ ...ready2, kinect2Camera: { started: false, problem: 28 } });
  assert.ok(!code28.ready && code28.installKinectDriver && code28.kinect2);
  const hvci = vision3dReadiness({ ...ready2, memoryIntegrity: true, kinect2Camera: { started: false, problem: 39 } });
  assert.ok(!hvci.ready && hvci.memoryIntegrity);
  // Intégrité de la mémoire activée mais pilote chargé : la Kinect sert.
  assert.equal(vision3dReadiness({ ...ready2, memoryIntegrity: true }).ready, true);
  const restart = vision3dReadiness({ ...ready2, kinect2Camera: { started: false, problem: 10 } });
  assert.ok(!restart.ready && restart.restart);
  const absent = vision3dReadiness({ ...ready2, kinect2Camera: 'absent' });
  assert.ok(!absent.ready && !absent.installKinectDriver && /USB 3/.test(absent.reason));
  assert.equal(vision3dReadiness(none, 'kinect2').ready, false);
});

test('Kinect 2 à côté des autres : la webcam reste servie, la Kinect pour Xbox 360 reste devant', () => {
  // Pilote de la v2 manquant : la partie garde la webcam qui marchait, l'installation est proposée.
  const webcam = vision3dReadiness({ ...ready2, kinect2Driver: false, webcams: ['Cam'] });
  assert.ok(webcam.ready && webcam.source === 'webcam' && webcam.offerKinect2Driver && webcam.note);
  // Capteur choisi : son pilote passe avant la webcam.
  const chosen = vision3dReadiness({ ...ready2, kinect2Driver: false, webcams: ['Cam'] }, 'kinect2');
  assert.ok(!chosen.ready && chosen.installKinectDriver && chosen.kinect2);
  const both: Vision3dHardware = { ...ready2, kinect1: true, kinect1Driver: true, webcams: ['Cam'] };
  const source = (hw: Vision3dHardware, choice?: 'kinect1' | 'kinect2' | 'webcam') => {
    const r = vision3dReadiness(hw, choice);
    return r.ready ? r.source : r.reason;
  };
  assert.equal(source(both), 'kinect1');
  assert.equal(source(both, 'kinect2'), 'kinect2');
  assert.equal(source(both, 'webcam'), 'webcam');
  // La 360 inutilisable (sans courant) : la v2 prend le relais.
  assert.equal(source({ ...both, kinectCamera: 'absent' }), 'kinect2');
  assert.equal(parseVision3dSetting({ source: 'kinect2', neutral: { a: { x: 1, y: 2, z: 3, source: 'kinect2' } } }).neutral.a!.source, 'kinect2');
});

test('Kinect 2 : le manifeste prend les quatre paquets de l’enveloppe de Microsoft, sans lancer son interface', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(REPO, 'packages', 'installer', 'components.json'), 'utf8')) as { components: { id: string; sha256: string; bundlePackages?: { source: string; file: string }[]; silentArguments?: unknown }[] };
  const kinect = manifest.components.find((c) => c.id === 'kinect-runtime-2.0')!;
  assert.deepEqual(kinect.bundlePackages!.map((p) => `${p.source} ${p.file}`), ['a2 vcredist_x86.exe', 'a3 vcredist_x64.exe', 'a0 KinectRuntime-x64.msi', 'a1 KinectDrivers-v2.0_1409-x64.WHQL.msi']);
  assert.match(kinect.sha256, /^[0-9a-f]{64}$/);
  assert.equal(kinect.silentArguments, undefined);
});

function electronPath(): string | undefined {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require(require.resolve('electron', { paths: [REPO] })) as string;
  } catch {
    return undefined;
  }
}
const electron = electronPath();
const skip = process.platform !== 'win32' ? 'Windows seulement' : !electron ? 'Electron absent' : !fs.existsSync(FAKE_DLL) ? 'fausse Kinect20.dll pas construite (node scripts/vision3d.mjs)' : false;

/** Lance `body` dans Electron avec `tracker`, `seen`, `wait` et la fausse DLL ; rend `seen`. */
function inElectron(port: number, env: Record<string, string>, body: string): Record<string, unknown> & { log: string[]; error?: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-kinect2-'));
  try {
    const main = path.join(dir, 'main.js');
    const report = path.join(dir, 'rapport.json');
    fs.writeFileSync(
      main,
      `const { app } = require('electron');
const fs = require('node:fs');
const dgram = require('node:dgram');
const koffi = require(${JSON.stringify(require.resolve('koffi', { paths: [REPO] }))});
app.on('window-all-closed', () => undefined);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
app.whenReady().then(async () => {
  const seen = { packets: [], log: [] };
  const sock = dgram.createSocket('udp4');
  sock.on('message', (m) => seen.packets.push([m.readDoubleLE(0), m.readDoubleLE(8), m.readDoubleLE(16)]));
  await new Promise((r) => sock.bind(${port}, '127.0.0.1', r));
  try {
    const { HeadTracker } = require(${JSON.stringify(path.join(REPO, 'app', 'dist', 'vision3d.js'))});
    const { parseVision3dSetting } = require(${JSON.stringify(path.join(REPO, 'packages', 'core', 'dist', 'vision3d.js'))});
    const fake = koffi.load(${JSON.stringify(FAKE_DLL)});
    const objects = fake.func('int32_t __stdcall FacticeObjets()');
    const opened = fake.func('int32_t __stdcall FacticeOuvert()');
    const tracker = new HeadTracker({ dataDir: ${JSON.stringify(dir)}, appDir: ${JSON.stringify(path.join(REPO, 'app'))}, log: (l) => seen.log.push(l) });
    ${body}
  } catch (e) {
    seen.error = String(e && e.stack || e);
  }
  sock.close();
  fs.writeFileSync(${JSON.stringify(report)}, JSON.stringify(seen));
  app.exit(0);
});
`,
    );
    const run = runElectron(electron!, [`--user-data-dir=${path.join(dir, 'profil')}`, main], {
      dir,
      timeout: 60_000,
      env: { ...process.env, CYBERPINBALL_HORS_ECRAN: '1', CYBERPINBALL_VISION3D_PORT: String(port), CYBERPINBALL_KINECT2_DLL: FAKE_DLL, ...env },
    });
    assert.ok(fs.existsSync(report), `pas de rapport : ${run.stdout}\n${run.stderr}`);
    return JSON.parse(fs.readFileSync(report, 'utf8')) as ReturnType<typeof inElectron>;
  } finally {
    removeTempDir(dir);
  }
}

test('Kinect 2 : tête suivie par koffi, tête à droite -> x ≈ +10 cm par UDP, tout relâché à l’arrêt', { skip, timeout: 120_000 }, () => {
  const seen = inElectron(
    47425,
    {},
    `tracker.start('kinect2', 'essai', parseVision3dSetting({ intensity: 1 }));
    await wait(3000);
    seen.state = tracker.state;
    seen.failure = tracker.failureReason;
    seen.full = seen.packets.at(-1);
    seen.held = objects();
    tracker.stop();
    seen.left = objects();
    seen.open = opened();
    // Rallumée après un arrêt : la même chaîne repart.
    tracker.test('kinect2', parseVision3dSetting({}), () => { seen.again = (seen.again || 0) + 1; });
    await wait(500);
    tracker.stop();
    seen.leftAgain = objects();`,
  );
  const trace = `\n${seen.log.join('\n')}\n${seen.error ?? ''}`;
  assert.equal(seen.error, undefined, trace);
  assert.equal(seen.failure, undefined, trace);
  assert.equal(seen.state, 'tracking', trace);
  const last = seen.full as number[];
  assert.ok(Math.abs(last[0]! - 10) < 1, `x : ${last[0]} cm (10 attendus)${trace}`);
  assert.ok(Math.abs(last[1]!) < 0.5 && Math.abs(last[2]!) < 0.5, `y, z : ${last[1]}, ${last[2]}`);
  // Capteur, source, lecteur et six corps : l'image, elle, est relâchée à chaque lecture.
  assert.equal(seen.held, 9, trace);
  assert.equal(seen.left, 0, trace);
  assert.equal(seen.open, 0, trace);
  assert.ok((seen.again as number) > 5, trace);
  assert.equal(seen.leftAgain, 0, trace);
});

test('Kinect 2 : capteur muet, la panne est dite en clair après 15 s', { skip, timeout: 120_000 }, () => {
  const seen = inElectron(
    47426,
    { KINECT2_FACTICE_MUET: '1' },
    `tracker.start('kinect2', 'essai', parseVision3dSetting({}));
    await wait(16500);
    seen.state = tracker.state;
    seen.failure = tracker.failureReason;
    tracker.stop();
    seen.left = objects();`,
  );
  const trace = `\n${seen.log.join('\n')}\n${seen.error ?? ''}`;
  assert.equal(seen.error, undefined, trace);
  assert.equal(seen.state, 'failed', trace);
  assert.match(seen.failure as string, /USB 3/, trace);
  assert.equal(seen.left, 0, trace);
});
