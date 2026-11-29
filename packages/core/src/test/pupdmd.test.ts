// Écran DMD d'un PuP-Pack sur le DMD réel (bêta) : le réglage, la taille du DMD, les clés écrites dans
// VPinballX.ini et leur retrait quand la fonction s'éteint. Le dessin et l'arbitrage ont leurs bancs natifs
// (pup-dmd-natif.test.ts).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toPhysicalScreen } from '../fingerprint';
import { IniDocument } from '../ini';
import type { ObservedUsbDevice } from '../model';
import { DEFAULT_VPX_PROFILE } from '../vpx';
import { nextPupDmdMode, PUP_DMD_OWNED_KEYS, pupDmdMode, pupDmdModeWord, pupDmdPlan, pupDmdShownOnRealDmd, pupDmdTarget } from '../pupdmd';
import { planVpxSync } from '../sync';
import { isOwned, vpxOwnedKeys } from '../vpx-settings';
import { devPcDisplays, emptyCabinet } from './fixtures';

const pin2dmd = (product = 'PIN2DMD'): ObservedUsbDevice => ({ instanceId: 'USB\\VID_0314&PID_E457\\5&1&0&2', vid: 0x0314, pid: 0xe457, service: 'WinUSB', product });
const value = (settings: { key: string; value: string }[], key: string) => settings.find((s) => s.key === key)?.value;

test('réglage : Automatique par défaut, Toujours, Jamais, dans cet ordre', () => {
  assert.equal(pupDmdMode(undefined), 'auto');
  assert.equal(pupDmdMode({ pupDmd: 'off' }), 'off');
  assert.deepEqual(['auto', 'on', 'off'].map((m) => nextPupDmdMode(m as 'auto')), ['on', 'off', 'auto']);
  assert.equal(pupDmdModeWord('auto'), 'automatique');
});

test('taille du DMD réel : celle du PIN2DMD, 128 × 32 pour un ZeDMD en wifi, rien sans DMD', () => {
  assert.deepEqual(pupDmdTarget([pin2dmd('PIN2DMD')], undefined), { width: 128, height: 32 });
  assert.deepEqual(pupDmdTarget([pin2dmd('PIN2DMD XL')], undefined), { width: 192, height: 64 });
  assert.deepEqual(pupDmdTarget([pin2dmd('PIN2DMD HD')], undefined), { width: 256, height: 64 });
  assert.deepEqual(pupDmdTarget([], { zedmdWifi: { enabled: true, address: 'zedmd-wifi.local' } }), { width: 128, height: 32 });
  assert.equal(pupDmdTarget([], undefined), undefined);
  assert.equal(pupDmdTarget([pin2dmd()], { models: { PIN2DMD: 'off' } }), undefined, 'PIN2DMD éteint : pas de DMD réel');
});

test('plan : actif avec un DMD réel, le serveur et le plugin PUP ; sinon coupé, avec la raison', () => {
  const on = pupDmdPlan([pin2dmd('PIN2DMD HD')], undefined, true);
  assert.equal(on.active, true);
  assert.equal(value(on.settings, 'PupDmd'), '1');
  assert.equal(value(on.settings, 'PupDmdWidth'), '256');
  assert.equal(value(on.settings, 'PupDmdHeight'), '64');
  assert.equal(value(on.settings, 'Priority.PUP'), '-1', 'PUP sort de la fenêtre : le rendu du plugin l’appelle, jamais deux fois');
  assert.equal(value(on.settings, 'Priority.CyberPinballDmd.Pup'), '100');

  const never = pupDmdPlan([pin2dmd()], { pupDmd: 'off' }, true);
  assert.equal(never.active, false);
  assert.equal(never.reason, undefined, 'réglé sur Jamais : rien à expliquer');
  assert.equal(value(never.settings, 'PupDmd'), '0');

  assert.match(pupDmdPlan([pin2dmd()], undefined, false).reason!, /serveur du DMD/);
  assert.match(pupDmdPlan([pin2dmd()], undefined, true, false).reason!, /plugin PUP/);
  assert.equal(pupDmdPlan([], undefined, true).reason, undefined, 'sans DMD réel en Automatique : silence');
  assert.match(pupDmdPlan([], { pupDmd: 'on' }, true).reason!, /aucun DMD réel/);
});

test('fiche de table : montré sur le DMD réel seulement si actif et si le pack dessine un écran DMD', () => {
  const places = { dmd: true } as never;
  assert.equal(pupDmdShownOnRealDmd({ active: true }, places), true);
  assert.equal(pupDmdShownOnRealDmd({ active: false }, places), false);
  assert.equal(pupDmdShownOnRealDmd({ active: true }, {} as never), false);
  assert.equal(pupDmdShownOnRealDmd(undefined, places), false);
});

test('synchronisation : les clés sont écrites, puis coupées quand le réglage passe à Jamais', () => {
  const displays = devPcDisplays();
  const cabinet = emptyCabinet();
  cabinet.screens = displays.map(toPhysicalScreen);
  cabinet.roles = { playfield: cabinet.screens[3]!.fingerprint };
  const profile = { ...DEFAULT_VPX_PROFILE, enabledPlugins: ['PUP'] };
  const options = { usb: [pin2dmd()], dmdServer: true };
  const first = planVpxSync(cabinet, displays, '', profile, options);
  const ini1 = IniDocument.parse(first.nextIni ?? '');
  assert.equal(ini1.get('Plugin.CyberPinballDmd', 'PupDmd'), '1');
  assert.equal(ini1.get('Plugin.CyberPinballDmd', 'PupDmdWidth'), '128');

  const off = { ...cabinet, hardwareDmd: { pupDmd: 'off' as const } };
  const second = planVpxSync(off, displays, first.nextIni ?? '', profile, { ...options, memory: first.memory });
  assert.equal(IniDocument.parse(second.nextIni ?? first.nextIni ?? '').get('Plugin.CyberPinballDmd', 'PupDmd'), '0');

  // Sans USB connu (première lecture), rien n'est écrit pour cette fonction.
  const unknown = planVpxSync(cabinet, displays, '', profile, { dmdServer: true });
  assert.equal(IniDocument.parse(unknown.nextIni ?? '').get('Plugin.CyberPinballDmd', 'PupDmd'), undefined);
});

test('clés gérées : celles de la fonction sont listées quand le plugin est suivi', () => {
  const keys = vpxOwnedKeys(DEFAULT_VPX_PROFILE, [], false, { dmdKeys: ['x'] } as never);
  for (const [section, key] of PUP_DMD_OWNED_KEYS) assert.ok(isOwned(keys, section, key), `${section}.${key}`);
});
