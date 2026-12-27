import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { ObservedUsbDevice } from '../model';
import { readZenDmdFacts, zenDmdFaults, zenDmdFx3Note, zenDmdIniFile, zenDmdJournal, zenDmdModels, type ZenDmdFacts } from '../zen-dmd-externe';

const PIN2DMD: ObservedUsbDevice = { vid: 0x0314, pid: 0xe457, instanceId: 'USB\\VID_0314&PID_E457\\1', name: 'PIN2DMD' } as ObservedUsbDevice;

const settings = (value: string) => `[General]\r\nCabinetEnabled=True\r\n[DotMatrixWindow]\r\nEnabled=True\r\n${value}`;
const ini = (body: string) => ({ file: 'C:\\VPinMAME\\DmdDevice.ini', text: `[virtualdmd]\r\nenabled = true\r\n${body}` });
const facts = (over: Partial<ZenDmdFacts>): ZenDmdFacts => ({ models: ['PIN2DMD'], pinballFx3: false, ...over });
const causes = (f: ZenDmdFacts) => zenDmdFaults(f).map((x) => x.cause);

describe('DMD réel de la borne', () => {
  it('reconnu en USB, ou réglé sur « oui » ; jamais réglé sur « non »', () => {
    assert.deepEqual(zenDmdModels([PIN2DMD], undefined), ['PIN2DMD']);
    assert.deepEqual(zenDmdModels([PIN2DMD], { models: { PIN2DMD: 'off' } }), []);
    assert.deepEqual(zenDmdModels([], { models: { PinDMD3: 'on' } }), ['PinDMD3']);
    assert.deepEqual(zenDmdModels([], undefined), []);
  });

  it('sans DMD réel : aucun constat, aucune ligne de journal', () => {
    const f = facts({ models: [], pinballFx3: true, pinballFx: { settings: settings('ExternalDevice=False') }, dmdIni: ini('') });
    assert.deepEqual(zenDmdFaults(f), []);
    assert.equal(zenDmdJournal('pinballfx', f), undefined);
  });
});

describe('Pinball FX : « External DMD Device »', () => {
  it('désactivé : constat avec le chemin dans le jeu', () => {
    const found = zenDmdFaults(facts({ pinballFx: { settings: settings('ExternalDevice=False\r\n') } }));
    assert.deepEqual(found.map((f) => f.cause), ['external-device']);
    assert.ok(found[0]!.message!.includes('PIN2DMD'));
    assert.ok(found[0]!.message!.includes('External DMD Device'));
  });

  it('activé, clé absente, fichier absent ou jeu pas installé : rien', () => {
    assert.deepEqual(causes(facts({ pinballFx: { settings: settings('ExternalDevice=True') } })), []);
    assert.deepEqual(causes(facts({ pinballFx: { settings: settings('') } })), []);
    assert.deepEqual(causes(facts({ pinballFx: {} })), []);
    assert.deepEqual(causes(facts({})), []);
  });

  it('une autre section « ExternalDevice = False » (fronton) ne compte pas', () => {
    assert.deepEqual(causes(facts({ pinballFx: { settings: '[BackglassWindow]\r\nExternalDevice=False\r\n' } })), []);
  });
});

describe('Pinball FX : DmdDevice.ini', () => {
  const fx = { settings: settings('ExternalDevice=True') };

  it('[pin2dmd] absente, false ou illisible par la DLL : constat', () => {
    for (const body of ['', '[pin2dmd]\r\nenabled = false', '[pin2dmd]\r\nenabled = 1', '[zedmd]\r\nenabled = true']) {
      const found = zenDmdFaults(facts({ pinballFx: fx, dmdIni: ini(body) }));
      assert.deepEqual(found.map((f) => f.cause), ['ini-disabled'], body);
      assert.ok(found[0]!.message!.includes('[pin2dmd]'));
      assert.ok(found[0]!.message!.includes('DmdDevice.ini'));
    }
  });

  it('carte allumée : rien, quelle que soit la casse', () => {
    assert.deepEqual(causes(facts({ pinballFx: fx, dmdIni: ini('[pin2dmd]\r\nenabled = True') })), []);
    assert.deepEqual(causes(facts({ models: ['ZeDMD'], pinballFx: fx, dmdIni: ini('[zedmdhd]\r\nenabled = true') })), []);
  });

  it('deux cartes : une seule allumée suffit', () => {
    assert.deepEqual(causes(facts({ models: ['PIN2DMD', 'PinDMD3'], pinballFx: fx, dmdIni: ini('[pin2dmd]\r\nenabled = true') })), []);
  });

  it('fichier pas déterminé : rien', () => {
    assert.deepEqual(causes(facts({ pinballFx: fx })), []);
  });
});

describe('Pinball FX3', () => {
  it('installé avec un DMD réel : aucun problème de Santé, seulement une information', () => {
    const f = facts({ pinballFx3: true });
    assert.deepEqual(zenDmdFaults(f), []);
    assert.ok(zenDmdFx3Note(f)!.includes('dmdext mirror --source=pinballfx3 --no-virtual'));
    assert.ok(zenDmdJournal('pinballfx3', f)!.includes('dmdext mirror'));
  });

  it('pas installé, ou sans DMD réel : rien', () => {
    assert.equal(zenDmdFx3Note(facts({})), undefined);
    assert.equal(zenDmdFx3Note(facts({ models: [], pinballFx3: true })), undefined);
  });
});

describe('journal d’avant partie', () => {
  it('dit ce qui a été lu, même sans constat', () => {
    const line = zenDmdJournal('pinballfx', facts({ pinballFx: { settings: settings('') }, dmdIni: ini('[pin2dmd]\r\nenabled = true') }));
    assert.ok(line!.includes('ExternalDevice = absent'));
    assert.ok(line!.includes('[pin2dmd] enabled = true'));
    assert.ok(zenDmdJournal('pinballfx', facts({ pinballFx: {} }))!.includes('absent ou illisible'));
  });

  it('ne mêle pas les constats d’un jeu à l’autre', () => {
    const f = facts({ pinballFx3: true, pinballFx: { settings: settings('ExternalDevice=False') } });
    assert.ok(!zenDmdJournal('pinballfx', f)!.includes('dmdext mirror'));
    assert.ok(!zenDmdJournal('pinballfx3', f)!.includes('External DMD Device'));
  });
});

describe('lecture des fichiers', () => {
  const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'zen-dmd-'));
  const put = (dir: string, name: string, data: string | Buffer) => {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, name), data);
  };

  it('Settings.ini en UTF-16, comme l’écrit le jeu', () => {
    const cabinet = temp();
    put(cabinet, 'Settings.ini', Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(settings('ExternalDevice=False'), 'utf16le')]));
    const found = readZenDmdFacts({ models: ['PIN2DMD'], pinballFxCabinetDir: cabinet, pinballFx3: false, env: {} });
    assert.deepEqual(causes(found), ['external-device']);
  });

  it('dossier sans fichiers : rien', () => {
    const found = readZenDmdFacts({ models: ['PIN2DMD'], pinballFxCabinetDir: temp(), pinballFx3: false, vpinmameDir: temp(), env: {} });
    assert.deepEqual(zenDmdFaults(found), []);
  });

  it('DMDDEVICE_CONFIG l’emporte ; sinon le .ini à côté de la seule DmdDevice64.dll', () => {
    const vpm = temp();
    assert.equal(zenDmdIniFile(vpm, {}), undefined);
    put(vpm, 'DmdDevice64.dll', 'x');
    put(vpm, 'DmdDevice.ini', '[pin2dmd]\r\nenabled = false\r\n');
    assert.equal(zenDmdIniFile(vpm, {}), path.join(vpm, 'DmdDevice.ini'));
    assert.equal(zenDmdIniFile(vpm, { DMDDEVICE_CONFIG: 'D:\\ailleurs\\DmdDevice.ini' }), 'D:\\ailleurs\\DmdDevice.ini');
    const found = readZenDmdFacts({ models: ['PIN2DMD'], pinballFxCabinetDir: temp(), pinballFx3: false, vpinmameDir: vpm, env: {} });
    assert.deepEqual(causes(found), ['ini-disabled']);
    // Deux DLL : on ne sait pas laquelle le jeu charge.
    put(path.join(vpm, 'DMDext'), 'DmdDevice64.dll', 'x');
    assert.equal(zenDmdIniFile(vpm, {}), undefined);
  });

  it('DMDDEVICE_CONFIG vers un fichier absent : rien', () => {
    const found = readZenDmdFacts({ models: ['PIN2DMD'], pinballFxCabinetDir: temp(), pinballFx3: false, env: { DMDDEVICE_CONFIG: path.join(temp(), 'DmdDevice.ini') } });
    assert.deepEqual(zenDmdFaults(found), []);
  });
});
