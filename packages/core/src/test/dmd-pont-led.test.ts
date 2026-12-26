// Rapport PzCsw2TVsD (20/12/2026) : une Wemos D1 à puce CH340 (COM4) pour des bandes de LED était
// listée comme second ZeDMD dès que « ZeDMD : oui » était choisi, et les LED ont ouvert COM3, le port
// du ZeDMD, à 2 000 000 bauds. Deux gardes : zedmdDoubt (raison dof) et ledPortRefusal.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detectHardwareDmds, hardwareDmdFacts, ledPortRefusal, vpxDmdSettings, zedmdDoubt, zedmdPorts, type DmdPortHints } from '../dmd';
import { addressablePortGuess, type CabinetLeds } from '../dof';
import * as path from 'node:path';
import type { ObservedUsbDevice } from '../model';
import { fakeMenuLibrary } from './doublures';

const usb = (vid: number, pid: number, port: string): ObservedUsbDevice => ({
  instanceId: `USB\\VID_${vid.toString(16).toUpperCase().padStart(4, '0')}&PID_${pid.toString(16).toUpperCase().padStart(4, '0')}\\1`,
  vid,
  pid,
  port,
});

const ZEDMD_COM3 = usb(0x10c4, 0xea60, 'COM3');
const WEMOS_COM4 = usb(0x1a86, 0x7523, 'COM4');
const devices = [ZEDMD_COM3, WEMOS_COM4];
const hints: DmdPortHints = { dof: ['COM4'] };
const zedmdValue = (plan: ReturnType<typeof vpxDmdSettings>) => plan.settings.find((s) => s.key === 'ZeDMD')?.value;

test('DMD réel : « ZeDMD : oui » n’allume pas le port d’un contrôleur de LED de Cabinet.xml', () => {
  for (const setup of [{ models: { ZeDMD: 'on' as const } }, undefined]) {
    const found = detectHardwareDmds(devices);
    const wemos = found.find((d) => d.device.port === 'COM4')!;
    assert.equal(zedmdDoubt(wemos, hints, setup)?.reason, 'dof');
    assert.equal(zedmdDoubt(found.find((d) => d.device.port === 'COM3')!, hints, setup), undefined, 'le vrai ZeDMD reste un ZeDMD');
  }
  // L'écran « DMD réel » : un seul ZeDMD.
  const on = { models: { ZeDMD: 'on' as const } };
  assert.deepEqual(hardwareDmdFacts(devices, on, undefined, hints).devices.length, 1);
  const plan = vpxDmdSettings(devices, on, false, [], hints);
  assert.equal(zedmdValue(plan), '1', 'le ZeDMD de COM3 reste allumé');
  assert.ok(plan.findings.some((f) => /COM4 est le port d’un contrôleur de DOF.*même avec « ZeDMD : oui »/.test(f.message)), plan.findings.map((f) => f.message).join(' | '));
  // Sans autre ZeDMD, le port de DOF n'est pas montré comme un ZeDMD (« oui » s'écrit toujours : c'est le choix du joueur).
  assert.deepEqual(hardwareDmdFacts([WEMOS_COM4], on, undefined, hints).devices, []);
});

test('DMD réel : « ZeDMD : oui » garde son effet hors du port de DOF, « non » reste non', () => {
  const found = detectHardwareDmds([WEMOS_COM4]);
  // Les raisons failed et addressable restent propres à l'automatique.
  const failed: DmdPortHints = { failed: ['COM4'] };
  assert.equal(zedmdDoubt(found[0]!, failed, { models: { ZeDMD: 'on' } }), undefined);
  assert.equal(zedmdDoubt(found[0]!, { addressable: true }, { models: { ZeDMD: 'on' } }), undefined);
  assert.equal(zedmdDoubt(found[0]!, failed, undefined)?.reason, 'failed');
  assert.equal(zedmdDoubt(found[0]!, hints, { models: { ZeDMD: 'off' } }), undefined);
  // Un ZeDMD qui a répondu sur ce port l'emporte sur Cabinet.xml.
  assert.equal(zedmdDoubt(found[0]!, { dof: ['COM4'], confirmed: ['COM4'] }, { models: { ZeDMD: 'on' } }), undefined);
});

test('LED : jamais le port d’un ZeDMD', () => {
  // Un ZeDMD qui a répondu sur COM3 : les LED ne l'ouvrent pas, même si Windows a donné ce numéro à la carte de LED.
  const answered: DmdPortHints = { confirmed: ['COM3'], dof: ['COM3'] };
  assert.deepEqual(zedmdPorts(devices, answered), ['COM3']);
  assert.match(ledPortRefusal('com3', devices, answered) ?? '', /COM3 est le port de ton ZeDMD/);
  assert.equal(ledPortRefusal('COM4', devices, answered), undefined, 'la carte de LED reste ouvrable');
  // Cabinet.xml de la Wemos (COM4), ZeDMD de COM3 jamais interrogé : rien n'est refusé à tort.
  assert.equal(ledPortRefusal('COM4', devices, hints), undefined);
  assert.equal(ledPortRefusal('COM3', devices, hints), undefined, 'pont courant jamais confirmé : doute, pas refus');
  // Un ZeDMD à USB natif (identifiant sans équivoque) non déclaré à DOF est refusé d'emblée.
  const native = usb(0x303a, 0x1001, 'COM7');
  assert.ok(ledPortRefusal('COM7', [native], {}));
  assert.equal(ledPortRefusal('COM7', [native], { dof: ['COM7'] }), undefined, 'carte de LED à ESP32-S3 déclarée à DOF');
  assert.equal(ledPortRefusal('COM7', [native], {}, { models: { ZeDMD: 'off' } }), undefined, '« ZeDMD : non »');
  // Le choix du port par défaut passe son chemin.
  assert.equal(addressablePortGuess(devices, [], ['COM3']), 'COM4');
  assert.equal(addressablePortGuess(devices, []), 'COM3');
});

const REPO = path.join(__dirname, '..', '..', '..', '..');

test('écran « DMD réel » : avec « ZeDMD : oui », un seul ZeDMD (COM3), COM4 est un pont USB-série', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createHardwareDmdMenu } = require(path.join(REPO, 'app', 'dist', 'hardware-dmd-menu.js')) as {
    createHardwareDmdMenu(host: object): { build(): { sections: { title?: string; rows: { text: string; detail?: string }[] }[] } };
  };
  const rows = createHardwareDmdMenu({
    library: fakeMenuLibrary({}),
    usb: () => devices,
    hints: () => hints,
    cabinet: () => ({ hardwareDmd: { models: { ZeDMD: 'on' } } }),
    save: () => undefined,
    changed: () => undefined,
    menuServer: { problem: () => undefined, ready: () => false },
  })
    .build()
    .sections.flatMap((s) => s.rows);
  const zedmds = rows.filter((r) => /^ZeDMD/.test(r.text) && /COM3|10C4/.test(`${r.text} ${r.detail ?? ''}`));
  assert.equal(zedmds.length, 1, rows.map((r) => r.text).join(' | '));
  assert.ok(rows.some((r) => /^COM4 : pont USB-série, pas un ZeDMD$/.test(r.text)), rows.map((r) => r.text).join(' | '));
  assert.ok(rows.some((r) => /COM4 est le port d’un contrôleur de DOF.*même avec « ZeDMD : oui »/.test(r.text)), 'l’écran dit pourquoi');
  assert.ok(!rows.some((r) => /^ZeDMD/.test(r.text) && /COM4/.test(`${r.text} ${r.detail ?? ''}`)), 'COM4 jamais présenté comme ZeDMD');
});

test('LED : le service n’ouvre jamais un port refusé (celui d’un ZeDMD)', async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createLedService } = require(path.join(REPO, 'app', 'dist', 'led-live.js')) as {
    createLedService(o: Record<string, unknown>): { configure(l: CabinetLeds | undefined): void; start(): Promise<{ state: string }>; stop(): Promise<unknown> };
  };
  const strips: CabinetLeds['strips'] = [{ name: 'Fond', output: 1, width: 1, height: 10, arrangement: 'TopDownLeftRight', colorOrder: 'GRB', brightness: 100, dofOutput: 1 }];
  let opened = 0;
  const transports = {
    openSerial: async () => {
      opened++;
      throw new Error('ne doit pas être appelé');
    },
    openUdp: async () => {
      throw new Error('non');
    },
  };
  const service = createLedService({ transports, manual: true, portRefusal: (port: string) => (port === 'COM3' ? ledPortRefusal(port, devices, { confirmed: ['COM3'] }) : undefined) });
  service.configure({ controller: 'WemosD1MPStripController', port: 'COM3', strips });
  await assert.rejects(service.start(), (e: Error & { code?: string }) => e.code === 'port-denied' && /COM3 est le port de ton ZeDMD/.test(e.message));
  assert.equal(opened, 0, 'aucun octet n’est parti vers le ZeDMD');
  // Le port de la Wemos, lui, est ouvert.
  service.configure({ controller: 'WemosD1MPStripController', port: 'COM4', strips });
  await assert.rejects(service.start(), /ne doit pas être appelé|La liaison/);
  assert.equal(opened, 1);
  await service.stop();
});
