// DOF (dof.ts) : contrôleurs reconnus à leurs identifiants USB sans rien ouvrir, dossier de
// configuration lu comme libdof le lit, ROM retrouvées avec ses trois règles, constats qui disent
// pourquoi une LED ne s'allume pas, et Cabinet.xml des bandes de LED adressables.
//
// Cas réel (04/11/2026) : une KL25Z Pinscape et des bandes WS2812 branchées dessus qui
// « n'ont jamais fonctionné » : la KL25Z ne pilote pas de LED adressables (il faut un Teensy, un
// Wemos D1…), et [Plugin.DOF] Enable n'était jamais écrit.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  cabinetJoystickHids,
  cabinetXml,
  detectDofControllers,
  dofFindings,
  dmdPortHints,
  dofHealthFacts,
  dofIniNumber,
  findLegacyDofConfigs,
  legacyDofInstalls,
  planLegacyCabinet,
  planLegacyDofImport,
  dofIniRoms,
  dofRomNumbers,
  DOF_CONTROLLER_TYPES,
  DOF_CONTROLLERS,
  ledProblems,
  ledsFromCabinet,
  ledsPerOutput,
  nextDofOutput,
  parseXml,
  planDofImport,
  planLedWrite,
  readCabinetXml,
  readDofSetup,
  sdlJoystickUsbIds,
  serialPortCandidates,
  stripFirstLeds,
  tableIniMasksGlobal,
  vpxDofSettings,
  wledLedCount,
  wledSegments,
  type CabinetLeds,
} from '../dof';
import { toPhysicalScreen } from '../fingerprint';
import { dofLines } from '../health';
import { hardwareDmdFacts, vpxDmdSettings, zedmdLogPorts } from '../dmd';
import type { ObservedUsbDevice } from '../model';
import { planVpxSync } from '../sync';
import { devPcDisplays, emptyCabinet } from './fixtures';

function tmp(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'cp-dof-'));
}

const usb = (vid: number, pid: number, extra: Partial<ObservedUsbDevice> = {}): ObservedUsbDevice => ({
  instanceId: `USB\\VID_${vid.toString(16).toUpperCase().padStart(4, '0')}&PID_${pid.toString(16).toUpperCase().padStart(4, '0')}\\1`,
  vid,
  pid,
  ...extra,
});

const INI = ['[version]', 'version=1', '[Colors DOF]', 'Red=#ff0000ff', '[Config DOF]', 'afm_113b,S11 Red,0,0', 'mm_109c,0,W48,0', 'tz,0,0,S7', '# commentaire', '', '[Variables DOF]', 'x=y'].join('\r\n');

test('DOF : chaque type de contrôleur de libdof a sa fiche', () => {
  for (const type of DOF_CONTROLLER_TYPES) assert.ok(DOF_CONTROLLERS[type].label, type);
  assert.equal(DOF_CONTROLLERS.TeensyStripController.auto, false, 'le Teensy doit être déclaré dans Cabinet.xml');
  assert.equal(DOF_CONTROLLERS.Pinscape.addressable, false, 'la KL25Z ne pilote pas de LED adressables');
});

test('DOF : contrôleurs reconnus à leurs identifiants USB', () => {
  const devices = [
    usb(0xfafa, 0x00f0), // Pinscape ou LedWiz, unité 1
    usb(0x1209, 0xeaea), // Pinscape natif
    usb(0x2e8a, 0x106f), // DudesCab
    usb(0xd209, 0x1402), // PacLed64 n°2
    usb(0xd209, 0x1500), // PacDrive
    usb(0xd209, 0x0411), // UIO
    usb(0x16c0, 0x0483, { port: 'COM7', name: 'USB Serial Device (COM7)' }), // Teensy
    usb(0x046d, 0xc077), // souris : rien
  ];
  const found = detectDofControllers(devices);
  const by = (type: string) => found.filter((f) => f.type === type);
  assert.deepEqual(by('LedWiz')[0]!.numbers, [1, 51], 'FAFA:00F0 : LedWiz 1 ou Pinscape 51');
  assert.equal(by('LedWiz')[0]!.certain, false);
  assert.deepEqual(by('Pinscape')[0]!.numbers, [51]);
  assert.equal(by('Pinscape')[0]!.unitAssumed, true);
  assert.deepEqual(by('DudesCab')[0]!.numbers, [90]);
  assert.deepEqual(by('PacLed64')[0]!.numbers, [21]);
  assert.deepEqual(by('PacDrive')[0]!.numbers, [19]);
  assert.deepEqual(by('PacUIO')[0]!.numbers, [28]);
  assert.equal(by('TeensyStripController')[0]!.device.port, 'COM7');
  assert.equal(found.length, 7);
});

test('DOF : le nom du joystick (SDL) départage Pinscape et LedWiz', () => {
  const found = detectDofControllers([usb(0xfafa, 0x00f7)], [{ vid: 0xfafa, pid: 0x00f7, name: 'Pinscape Controller' }]);
  assert.equal(found[0]!.type, 'Pinscape');
  assert.deepEqual(found[0]!.numbers, [8, 51], 'PID 00F7 → LedWiz 8 ; unité Pinscape par défaut → 51');
  assert.equal(found[0]!.certain, true);
});

// Cas réel du 28/11/2026 (deux joueurs et une borne réelle) : Pinscape FAFA:00F7 (LedWiz 8 par défaut),
// configtool importé avec directoutputconfig8.ini et 30.ini, DOF fonctionne. libdof ne déduit pas le
// numéro Pinscape du PID (il le lit dans la carte, 51 à 66) : « aucun directoutputconfig58.ini » était faux.
test('DOF : un Pinscape FAFA:00F7 est satisfait par l’ini 8 (LedWiz) ou par un ini 51 à 66 (Pinscape), jamais exigé en 58', () => {
  const devices = [usb(0xfafa, 0x00f7)];
  const hids = [{ vid: 0xfafa, pid: 0x00f7, name: 'Pinscape Controller' }];
  const findings = (...nums: number[]) => {
    const dir = tmp();
    for (const n of nums) fs.writeFileSync(path.join(dir, `directoutputconfig${n}.ini`), INI);
    return dofFindings(readDofSetup(dir), detectDofControllers(devices, hids), devices).filter((f) => f.code === 'missingIni');
  };
  assert.deepEqual(findings(8, 30), [], 'ini 8 : le Pinscape joue comme LedWiz 8');
  assert.deepEqual(findings(51), [], 'ini 51 : unité Pinscape 1');
  assert.deepEqual(findings(53), [], 'ini 53 : unité Pinscape 3 réglée sur la carte');
  assert.deepEqual(findings(58), [], 'ini 58 : unité Pinscape 8 réglée sur la carte');
  const manque = findings(30);
  assert.equal(manque.length, 1, 'ni 8 ni 51 à 66 : à signaler');
  assert.match(manque[0]!.message, /8 ou 51/);
  // Un ini 8 ou 5x n'est pas orphelin pour ce Pinscape.
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'directoutputconfig8.ini'), INI);
  fs.writeFileSync(path.join(dir, 'directoutputconfig52.ini'), INI);
  assert.deepEqual(dofFindings(readDofSetup(dir), detectDofControllers(devices, hids), devices).filter((f) => f.code === 'orphanIni'), []);
});

test('DOF : un périphérique composite compte une fois, avec le port de son interface', () => {
  const found = detectDofControllers([usb(0x16c0, 0x0483), usb(0x16c0, 0x0483, { instanceId: 'USB\\VID_16C0&PID_0483&MI_00\\2', port: 'COM9' })]);
  assert.equal(found.length, 1);
  assert.equal(found[0]!.device.port, 'COM9');
});

test('DOF : identifiants USB tirés du GUID de SDL', () => {
  // GUID SDL : bus 0x0003 (USB), CRC, fabricant FAFA, produit 00F7, version.
  assert.deepEqual(sdlJoystickUsbIds('SDLJoy_03000000fafa0000f700000000000000_1'), { vid: 0xfafa, pid: 0x00f7 });
  assert.equal(sdlJoystickUsbIds('Key;23'), undefined);
});

test('DOF : ports série proposés pour un Wemos, dans l’ordre', () => {
  const ports = serialPortCandidates([usb(0x1a86, 0x7523, { port: 'COM12' }), usb(0x10c4, 0xea60, { port: 'COM3' }), usb(0x046d, 0xc077)]);
  assert.deepEqual(
    ports.map((p) => p.port),
    ['COM3', 'COM12'],
  );
});

test('DOF : noms des ini et ROM de [Config DOF]', () => {
  assert.equal(dofIniNumber('directoutputconfig51.ini'), 51);
  assert.equal(dofIniNumber('DirectOutputConfig.ini'), 1);
  assert.equal(dofIniNumber('ledcontrol3.ini'), 3);
  assert.equal(dofIniNumber('directoutputconfig51.bak'), undefined);
  assert.equal(dofIniNumber('directoutputconfig-old.ini'), undefined);
  assert.deepEqual(dofIniRoms(INI), ['afm_113b', 'mm_109c', 'tz']);
});

test('DOF : les trois règles de libdof pour retrouver une ROM', () => {
  const ini = [
    { number: 51, file: 'a', roms: ['afm_113b', 'tz'] },
    { number: 30, file: 'b', roms: ['AFM_113B', 'mm'] },
  ];
  assert.deepEqual(dofRomNumbers(ini, 'afm_113b'), [51, 30], 'égalité sans casse, dans tous les ini');
  assert.deepEqual(dofRomNumbers(ini, 'tz_94h'), [51], '« tz_… »');
  assert.deepEqual(dofRomNumbers(ini, 'mm_109c'), [30], '« mm_… »');
  assert.deepEqual(dofRomNumbers(ini, 'mmx'), [30], 'préfixe, avec casse');
  assert.deepEqual(dofRomNumbers(ini, 'MMX'), [], 'le préfixe tient compte de la casse');
  assert.deepEqual(dofRomNumbers(ini, 'ij_l7'), []);
});

test('DOF : XML simple, commentaires et entités', () => {
  const doc = parseXml('<?xml version="1.0"?><!-- x --><A b="1"><C>t &amp; u</C><D/></A>');
  const a = doc.children[0]!;
  assert.equal(a.attrs.b, '1');
  assert.equal(a.children[0]!.text, 't & u');
  assert.throws(() => parseXml('<A><B></A>'));
});

function teensyLeds(): CabinetLeds {
  return {
    controller: 'TeensyStripController',
    port: 'COM7',
    strips: [
      { name: 'PF Left', output: 1, width: 1, height: 60, arrangement: 'TopDownLeftRight', colorOrder: 'GRB', brightness: 80, dofOutput: 1 },
      { name: 'PF Right', output: 2, width: 1, height: 60, arrangement: 'TopDownLeftRight', colorOrder: 'GRB', brightness: 80, dofOutput: 4 },
      { name: 'PF Back', output: 1, width: 32, height: 8, arrangement: 'LeftRightAlternateTopDown', colorOrder: 'GRB', brightness: 50, dofOutput: 7 },
    ],
  };
}

test('DOF : numérotation des LED d’un bout à l’autre du contrôleur', () => {
  const leds = teensyLeds();
  assert.deepEqual(ledsPerOutput(leds), [60 + 256, 60]);
  assert.deepEqual(stripFirstLeds(leds), [1, 317, 61], 'sortie 1 : PF Left puis PF Back chaînée ; sortie 2 après les 316 LED de la sortie 1');
  assert.equal(nextDofOutput(leds.strips), 10);
  assert.deepEqual(ledProblems(leds), []);
  assert.ok(ledProblems({ ...leds, port: '' }).length);
  assert.ok(ledProblems({ ...leds, strips: [...leds.strips, { ...leds.strips[0]! }] }).some((p) => p.includes('PF Left')));
});

test('DOF : la sortie DOF en double bloque l’écriture de Cabinet.xml, pas le pilotage série des bandes', () => {
  const leds = teensyLeds();
  const same = { ...leds, strips: leds.strips.map((s) => ({ ...s, dofOutput: 1 })) };
  assert.ok(ledProblems(same).some((p) => p.includes('Sortie DOF 1')), 'écrire Cabinet.xml : refusé');
  assert.deepEqual(ledProblems(same, { dofOutputs: false }), [], 'piloter le port série : les sorties DOF ne servent à rien');
  assert.ok(ledProblems({ ...same, port: '' }, { dofOutputs: false }).length, 'les autres contrôles restent');
});

test('DOF : Cabinet.xml écrit puis relu par le même lecteur que libdof', () => {
  const leds = teensyLeds();
  const xml = cabinetXml(leds, new Date('2026-11-05T10:00:00Z'));
  const dir = tmp();
  const file = path.join(dir, 'Cabinet.xml');
  fs.writeFileSync(file, xml);
  const cab = readCabinetXml(file);
  assert.equal(cab.owned, true);
  assert.equal(cab.autoConfig, true, 'les autres contrôleurs restent auto-configurés');
  assert.deepEqual(cab.controllers, [{ type: 'TeensyStripController', name: 'Teensy', comPort: 'COM7', ledsPerOutput: [316, 60] }]);
  assert.deepEqual(
    cab.strips.map((s) => [s.name, s.width, s.height, s.firstLed, s.controller]),
    [
      ['PF Left', 1, 60, 1, 'Teensy'],
      ['PF Right', 1, 60, 317, 'Teensy'],
      ['PF Back', 32, 8, 61, 'Teensy'],
    ],
  );
  assert.deepEqual(cab.equivalents, [
    {
      name: 'LedWizEquivalent 30',
      number: 30,
      outputs: [
        { number: 1, name: 'PF Left' },
        { number: 4, name: 'PF Right' },
        { number: 7, name: 'PF Back' },
      ],
    },
    // Repli des ROM à config pauvre (dof-repli.ts) : mêmes bandes, sous le numéro 99.
    {
      name: 'LedWizEquivalent 99',
      number: 99,
      outputs: [
        { number: 1, name: 'PF Left' },
        { number: 4, name: 'PF Right' },
        { number: 7, name: 'PF Back' },
      ],
    },
  ]);
  // Relu dans l'éditeur : même description.
  const back = ledsFromCabinet(cab)!;
  assert.deepEqual(back, { controller: leds.controller, port: leds.port, strips: leds.strips });
});

test('DOF : dossier lu comme libdof (GlobalConfig, IniFilesPath, Cabinet.xml)', () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'directoutputconfig51.ini'), INI);
  fs.writeFileSync(path.join(dir, 'directoutputconfig30.ini'), INI);
  fs.writeFileSync(path.join(dir, 'ledcontrol.ini'), INI); // ignoré : directoutputconfig passe avant
  let setup = readDofSetup(dir);
  assert.deepEqual(
    setup.ini.map((f) => f.number),
    [30, 51],
  );
  assert.equal(setup.globalConfig, undefined);
  // Un Cabinet.xml sans GlobalConfig qui le désigne n'est pas lu.
  fs.writeFileSync(path.join(dir, 'Cabinet.xml'), cabinetXml(teensyLeds()));
  setup = readDofSetup(dir);
  assert.equal(setup.cabinet, undefined);
  assert.ok(setup.ignoredCabinet);
  // Le GlobalConfig de Cyber Pinball le désigne.
  for (const f of planLedWrite(dir, teensyLeds()).files) fs.writeFileSync(f.file, f.content);
  setup = readDofSetup(dir);
  assert.equal(setup.globalConfig?.owned, true);
  assert.equal(setup.cabinet?.controllers[0]?.type, 'TeensyStripController');
  assert.equal(setup.ignoredCabinet, undefined);
  // IniFilesPath vers un autre dossier : ses ini passent avant.
  const other = tmp();
  fs.writeFileSync(path.join(other, 'directoutputconfig8.ini'), INI);
  fs.writeFileSync(path.join(dir, 'GlobalConfig_B2SServer.xml'), `<GlobalConfig><IniFilesPath>${other}</IniFilesPath></GlobalConfig>`);
  setup = readDofSetup(dir);
  assert.equal(setup.iniDir, other);
  assert.deepEqual(
    setup.ini.map((f) => f.number),
    [8],
  );
  assert.equal(setup.globalConfig?.owned, false);
});

test('DOF : un fichier écrit à la main n’est jamais remplacé', () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'Cabinet.xml'), '<Cabinet><Name>Le mien</Name></Cabinet>');
  const plan = planLedWrite(dir, teensyLeds());
  assert.deepEqual(
    plan.files.map((f) => path.basename(f.file)),
    ['GlobalConfig_B2SServer.xml'],
  );
  assert.equal(path.basename(plan.refused[0]!.file), 'Cabinet.xml');
  // GlobalConfig à la main sans CabinetConfigFilePattern : refusé aussi, rien n'est écrit dessus.
  fs.rmSync(path.join(dir, 'Cabinet.xml'));
  fs.writeFileSync(path.join(dir, 'GlobalConfig_B2SServer.xml'), '<GlobalConfig><EnableLogging>true</EnableLogging></GlobalConfig>');
  const plan2 = planLedWrite(dir, teensyLeds());
  assert.deepEqual(
    plan2.files.map((f) => path.basename(f.file)),
    ['Cabinet.xml'],
  );
  assert.equal(path.basename(plan2.refused[0]!.file), 'GlobalConfig_B2SServer.xml');
  // GlobalConfig à la main qui désigne un Cabinet.xml ailleurs : on écrit là où il pointe.
  fs.writeFileSync(path.join(dir, 'GlobalConfig_B2SServer.xml'), '<GlobalConfig><CabinetConfigFilePattern>{GlobalConfigDir}\\leds\\cab.xml</CabinetConfigFilePattern></GlobalConfig>');
  const plan3 = planLedWrite(dir, teensyLeds());
  assert.deepEqual(
    plan3.files.map((f) => path.relative(dir, f.file)),
    [path.join('leds', 'cab.xml')],
  );
});

test('DOF : constats, du cas réel au cas réglé', () => {
  const dir = tmp();
  const kl25z = usb(0x1209, 0xeaea);
  const teensy = usb(0x16c0, 0x0483, { port: 'COM7' });
  // Rien de configuré, une KL25Z seule : il manque les ini.
  let devices = [kl25z];
  let setup = readDofSetup(dir);
  let codes = dofFindings(setup, detectDofControllers(devices), devices).map((f) => f.code);
  assert.deepEqual(codes, ['noIni']);
  // Le configtool importé, un Teensy branché mais non déclaré.
  fs.writeFileSync(path.join(dir, 'directoutputconfig51.ini'), INI);
  devices = [kl25z, teensy];
  setup = readDofSetup(dir);
  codes = dofFindings(setup, detectDofControllers(devices), devices).map((f) => f.code);
  assert.deepEqual(codes, ['addressableUndeclared']);
  // Bandes décrites, mais le configtool n'a pas encore de numéro 30.
  for (const f of planLedWrite(dir, teensyLeds()).files) fs.writeFileSync(f.file, f.content);
  setup = readDofSetup(dir);
  codes = dofFindings(setup, detectDofControllers(devices), devices).map((f) => f.code);
  assert.deepEqual(codes, ['equivalentWithoutIni']);
  // Configtool complet : plus rien à dire.
  fs.writeFileSync(path.join(dir, 'directoutputconfig30.ini'), INI);
  setup = readDofSetup(dir);
  assert.deepEqual(dofFindings(setup, detectDofControllers(devices), devices), []);
  // Teensy débranché : son port manque.
  devices = [kl25z, usb(0x1a86, 0x7523, { port: 'COM3' })];
  codes = dofFindings(setup, detectDofControllers(devices), devices).map((f) => f.code);
  assert.deepEqual(codes, ['cabinetPortMissing'], 'le 30 reste celui du Cabinet.xml, même Teensy débranché');
});

test('DOF : contrôleur inconnu de libdof et bande que rien ne vise', () => {
  const dir = tmp();
  const file = path.join(dir, 'Cabinet.xml');
  fs.writeFileSync(
    file,
    '<Cabinet><OutputControllers><SSFImpactController><Name>SSF</Name></SSFImpactController></OutputControllers><Toys><LedStrip><Name>Seule</Name><Width>1</Width><Height>10</Height></LedStrip></Toys></Cabinet>',
  );
  fs.writeFileSync(path.join(dir, 'GlobalConfig_B2SServer.xml'), '<GlobalConfig><CabinetConfigFilePattern>{GlobalConfigDir}\\Cabinet.xml</CabinetConfigFilePattern></GlobalConfig>');
  const setup = readDofSetup(dir);
  const codes = dofFindings(setup, [], []).map((f) => f.code);
  assert.ok(codes.includes('unknownControllerType'));
  assert.ok(codes.includes('stripUnmapped'));
});

test('DOF : sans contrôleur ni configuration, rien n’est dit d’alarmant et le plugin n’est pas touché', () => {
  const setup = readDofSetup(tmp());
  const findings = dofFindings(setup, [], []);
  assert.deepEqual(
    findings.map((f) => [f.code, f.severity]),
    [['noController', 'info']],
  );
  assert.deepEqual(vpxDofSettings(setup, []), []);
});

test('DOF : ini dans le dossier d’une table, qui masque ceux de la borne', () => {
  const global = tmp();
  const table = tmp();
  fs.writeFileSync(path.join(global, 'directoutputconfig51.ini'), INI);
  fs.writeFileSync(path.join(table, 'directoutputconfig51.ini'), INI);
  assert.equal(tableIniMasksGlobal(readDofSetup(global), table), true);
  // IniFilesPath réglé : il passe avant le dossier de la table.
  fs.writeFileSync(path.join(global, 'GlobalConfig_B2SServer.xml'), `<GlobalConfig><IniFilesPath>${global}</IniFilesPath></GlobalConfig>`);
  assert.equal(tableIniMasksGlobal(readDofSetup(global), table), false);
});

test('DOF : [Plugin.DOF] Enable écrit par la synchronisation, et gardé si on le change à la main', () => {
  const displays = devPcDisplays();
  const cabinet = emptyCabinet();
  cabinet.screens = displays.map(toPhysicalScreen);
  cabinet.roles = { playfield: cabinet.screens[3]!.fingerprint };
  const devices = [usb(0x1209, 0xeaea)];
  const plan = planVpxSync(cabinet, displays, '', undefined, { usb: devices });
  assert.ok(plan.nextIni?.includes('[Plugin.DOF]'));
  assert.match(plan.nextIni!, /Enable = 1/);
  assert.equal(plan.memory['Plugin.DOF.Enable'], '1');
  assert.equal(plan.dof[0]!.type, 'Pinscape');
  // Sans contrôleur : la clé n'est pas touchée, la mémoire garde la dernière valeur écrite.
  const plain = planVpxSync(cabinet, displays, plan.nextIni!, undefined, { usb: [], memory: plan.memory });
  assert.equal(plain.memory['Plugin.DOF.Enable'], '1');
  assert.ok(!plain.changes.some((c) => c.section === 'Plugin.DOF'));
  // Éteint à la main avec un contrôleur branché : signalé, jamais écrasé en silence.
  const off = plan.nextIni!.replace(/(\[Plugin\.DOF\][^[]*Enable = )1/, '$10');
  const again = planVpxSync(cabinet, displays, off, undefined, { usb: devices, memory: plan.memory });
  assert.ok(again.manualEdits.some((e) => e.section === 'Plugin.DOF'));
});

test('DOF : un FAFA:00Fx relevé comme joystick est un Pinscape (un LedWiz n’est jamais un joystick)', () => {
  const cabinet = { buttons: { leftFlipper: 'SDLJoy_03000000fafa0000f700000000000000_1;3' } };
  const hids = cabinetJoystickHids(cabinet);
  assert.deepEqual(hids, [{ vid: 0xfafa, pid: 0x00f7, name: 'Pinscape (joystick)' }]);
  assert.equal(detectDofControllers([usb(0xfafa, 0x00f7)], hids)[0]!.type, 'Pinscape');
});

test('DOF : import du ZIP du configtool, qui remplace toute la configuration précédente', () => {
  const unpacked = tmp();
  fs.mkdirSync(path.join(unpacked, 'sous'));
  fs.writeFileSync(path.join(unpacked, 'directoutputconfig51.ini'), INI);
  fs.writeFileSync(path.join(unpacked, 'sous', 'directoutputconfig30.ini'), INI);
  fs.writeFileSync(path.join(unpacked, 'tablemappings.xml'), '<x/>');
  fs.writeFileSync(path.join(unpacked, 'Cabinet.xml'), '<Cabinet/>');
  fs.writeFileSync(path.join(unpacked, 'lisezmoi.txt'), 'x');
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'directoutputconfig8.ini'), INI); // ancien contrôleur
  fs.writeFileSync(path.join(dir, 'Cabinet.xml'), '<Cabinet><Name>Le mien</Name></Cabinet>');
  const plan = planDofImport(unpacked, dir);
  assert.deepEqual(plan.numbers, [30, 51]);
  assert.deepEqual(plan.copies.map((c) => path.basename(c.to)).sort(), ['directoutputconfig30.ini', 'directoutputconfig51.ini', 'tablemappings.xml']);
  assert.deepEqual(plan.replaced.map((f) => path.basename(f)), ['directoutputconfig8.ini']);
  assert.ok(plan.skipped.some((s) => path.basename(s.file) === 'Cabinet.xml'), 'Cabinet.xml existant gardé');
  assert.throws(() => planDofImport(tmp(), dir), /directoutputconfig/);
});

test('DOF : la borne de référence (05/11/2026), deux bandes verticales et deux anneaux de haut-parleurs', () => {
  // Deux bandes de plus de 100 LED de part et d'autre du playfield, deux anneaux autour des
  // haut-parleurs du fronton, chacun sur sa sortie de l'OctoWS2811 ; câble de données long vers le fronton.
  const leds: CabinetLeds = {
    controller: 'TeensyStripController',
    port: 'COM5',
    strips: [
      { name: 'Côté gauche', output: 1, width: 1, height: 110, arrangement: 'TopDownLeftRight', colorOrder: 'GRB', brightness: 100, dofOutput: 1 },
      { name: 'Côté droit', output: 2, width: 1, height: 130, arrangement: 'TopDownLeftRight', colorOrder: 'GRB', brightness: 100, dofOutput: 4 },
      { name: 'Haut-parleur gauche', output: 3, width: 24, height: 1, arrangement: 'LeftRightTopDown', colorOrder: 'GRB', brightness: 60, dofOutput: 7 },
      { name: 'Haut-parleur droit', output: 4, width: 24, height: 1, arrangement: 'LeftRightTopDown', colorOrder: 'GRB', brightness: 60, dofOutput: 10 },
    ],
  };
  assert.deepEqual(ledProblems(leds), []);
  assert.deepEqual(ledsPerOutput(leds), [110, 130, 24, 24]);
  assert.deepEqual(stripFirstLeds(leds), [1, 111, 241, 265], 'numérotation continue d’une sortie à l’autre');
  const dir = tmp();
  for (const f of planLedWrite(dir, leds).files) fs.writeFileSync(f.file, f.content);
  const cab = readCabinetXml(path.join(dir, 'Cabinet.xml'));
  assert.deepEqual(cab.controllers[0]!.ledsPerOutput, [110, 130, 24, 24]);
  assert.deepEqual(
    cab.strips.map((s) => [s.name, s.firstLed]),
    [
      ['Côté gauche', 1],
      ['Côté droit', 111],
      ['Haut-parleur gauche', 241],
      ['Haut-parleur droit', 265],
    ],
  );
  assert.deepEqual(ledsFromCabinet(cab), leds, 'relu dans l’éditeur sans rien perdre');
  // Avec la KL25Z et le Teensy branchés, la configtool importée (51 et 30) : rien à redire.
  fs.writeFileSync(path.join(dir, 'directoutputconfig51.ini'), INI);
  fs.writeFileSync(path.join(dir, 'directoutputconfig30.ini'), INI);
  const devices = [usb(0x1209, 0xeaea), usb(0x16c0, 0x0483, { port: 'COM5' })];
  assert.deepEqual(dofFindings(readDofSetup(dir), detectDofControllers(devices), devices), []);
});

test('DOF : LED adressables en Art-Net (WLED), un contrôleur par univers, 170 LED au plus chacun', () => {
  const leds: CabinetLeds = {
    controller: 'ArtNet',
    port: '',
    address: '192.168.1.50',
    universe: 0,
    strips: [
      { name: 'Côté gauche', output: 1, width: 1, height: 110, arrangement: 'TopDownLeftRight', colorOrder: 'RGB', brightness: 100, dofOutput: 1 },
      { name: 'Haut-parleur gauche', output: 1, width: 24, height: 1, arrangement: 'LeftRightTopDown', colorOrder: 'RGB', brightness: 100, dofOutput: 7 },
      { name: 'Côté droit', output: 2, width: 1, height: 130, arrangement: 'TopDownLeftRight', colorOrder: 'RGB', brightness: 100, dofOutput: 4 },
    ],
  };
  assert.deepEqual(ledProblems(leds), []);
  assert.deepEqual(stripFirstLeds(leds), [1, 111, 1], 'la numérotation repart de 1 à chaque univers');
  const dir = tmp();
  for (const f of planLedWrite(dir, leds).files) fs.writeFileSync(f.file, f.content);
  const setup = readDofSetup(dir);
  assert.deepEqual(
    setup.cabinet!.controllers.map((c) => [c.type, c.name, c.universe, c.address]),
    [
      ['ArtNet', 'Art-Net 0', 0, '192.168.1.50'],
      ['ArtNet', 'Art-Net 1', 1, '192.168.1.50'],
    ],
  );
  assert.deepEqual(
    setup.cabinet!.strips.map((s) => [s.name, s.controller, s.firstLed]),
    [
      ['Côté gauche', 'Art-Net 0', 1],
      ['Haut-parleur gauche', 'Art-Net 0', 111],
      ['Côté droit', 'Art-Net 1', 1],
    ],
  );
  assert.deepEqual(ledsFromCabinet(setup.cabinet!), leds, 'relu dans l’éditeur sans rien perdre');
  // Art-Net n'a pas de port série : rien à redire, même sans périphérique USB.
  fs.writeFileSync(path.join(dir, 'directoutputconfig30.ini'), INI);
  assert.deepEqual(dofFindings(readDofSetup(dir), [], []), []);
  // Un univers trop chargé, une adresse fausse.
  const crowded = { ...leds, address: 'wled.local', strips: [{ ...leds.strips[0]!, height: 200 }] };
  const problems = ledProblems(crowded);
  assert.ok(problems.some((p) => p.includes('200')), problems.join(' | '));
  assert.ok(problems.some((p) => p.includes('wled.local')), problems.join(' | '));
});

test('DOF : DudesCab et Pinscape Pico portent leurs bandes, Cyber Pinball n’écrit rien pour elles', () => {
  for (const controller of ['DudesCab', 'PinscapePico'] as const) {
    const problems = ledProblems({ controller, port: '', strips: [] });
    assert.equal(problems.length, 1, controller);
    assert.match(problems[0]!, /outil de la carte/);
  }
  assert.equal(DOF_CONTROLLERS.DudesCab.addressable, true);
  assert.equal(DOF_CONTROLLERS.PinscapePico.addressable, true);
});

test('DOF : alignement avec WLED en Art-Net « Multi RGB » (170 LED par univers, « Start » de chaque bande)', () => {
  // Cas réel du 05/11/2026 : un ESP32 sous WLED, 2 bandes de 120 LED de part et d'autre du playfield
  // et 2 anneaux au fronton, une bande par univers à partir de l'univers 0.
  const strip = (name: string, output: number, width: number, height: number, dofOutput: number) =>
    ({ name, output, width, height, arrangement: 'TopDownLeftRight', colorOrder: 'GRB', brightness: 100, dofOutput }) as const;
  const leds: CabinetLeds = {
    controller: 'ArtNet',
    port: '',
    universe: 0,
    strips: [strip('Côté gauche', 1, 1, 120, 1), strip('Côté droit', 2, 1, 120, 4), strip('Haut-parleur gauche', 3, 32, 1, 7), strip('Haut-parleur droit', 4, 32, 1, 10)],
  };
  assert.deepEqual(
    wledSegments(leds).map((g) => [g.name, g.universe, g.start, g.length]),
    [
      ['Côté gauche', 0, 0, 120],
      ['Côté droit', 1, 170, 120],
      ['Haut-parleur gauche', 2, 340, 32],
      ['Haut-parleur droit', 3, 510, 32],
    ],
    'chaque bande commence au début de son univers dans WLED : des trous, pas 0, 120, 240…',
  );
  assert.equal(wledLedCount(leds), 542);
  // Ce que DOF envoie concorde : chaque bande au canal 1 de son univers (FirstLedNumber 1, contrôleur par univers).
  const dir = tmp();
  for (const f of planLedWrite(dir, leds).files) fs.writeFileSync(f.file, f.content);
  const cab = readDofSetup(dir).cabinet!;
  for (const g of wledSegments(leds)) {
    const s = cab.strips.find((x) => x.name === g.name)!;
    const c = cab.controllers.find((x) => x.name === s.controller)!;
    assert.equal(c.universe, g.universe, g.name);
    // LED k de WLED : univers 0 + k ÷ 170, position k mod 170 (+1 pour FirstLedNumber).
    assert.equal(Math.floor(g.start / 170), c.universe! - 0, g.name);
    assert.equal((g.start % 170) + 1, s.firstLed, g.name);
  }
  // Deux bandes sur un même univers : la seconde suit la première, puis l'univers suivant repart à 170.
  const shared: CabinetLeds = { ...leds, universe: 1, strips: [strip('A', 1, 1, 100, 1), strip('B', 1, 1, 50, 4), strip('C', 2, 1, 60, 7)] };
  assert.deepEqual(
    wledSegments(shared).map((g) => [g.name, g.universe, g.start]),
    [
      ['A', 1, 0],
      ['B', 1, 100],
      ['C', 2, 170],
    ],
  );
  assert.deepEqual(wledSegments({ ...leds, controller: 'TeensyStripController', port: 'COM5' }), []);
});

// Cas réel (18/11/2026) : un joueur venu de PinUP Popper, KL25Z unité 1, aucune LED : sa
// configuration du configtool était restée dans C:\DirectOutput\Config, que le plugin DOF de VPX ne
// lit pas. Toute borne qui vient d'un autre front-end est dans ce cas.
function legacyDof(root: string, sub: string, files: Record<string, string>, when?: Date): string {
  const config = path.join(root, sub, 'DirectOutput', 'Config');
  fs.mkdirSync(config, { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(config, name), content);
    if (when) fs.utimesSync(path.join(config, name), when, when);
  }
  return config;
}

const OLD_GLOBAL = '<?xml version="1.0"?>\r\n<GlobalConfig>\r\n  <IniFilesPath>{InstallDir}\\Config</IniFilesPath>\r\n  <CabinetConfigFilePattern>{InstallDir}\\Config\\Cabinet.xml</CabinetConfigFilePattern>\r\n</GlobalConfig>\r\n';
const TEENSY_CABINET = [
  '<?xml version="1.0"?>',
  '<Cabinet>',
  '  <OutputControllers><TeensyStripController><Name>Teensy</Name><NumberOfLedsStrip1>120</NumberOfLedsStrip1><ComPortName>COM5</ComPortName></TeensyStripController></OutputControllers>',
  '  <Toys><LedStrip><Name>Côté gauche</Name><Width>1</Width><Height>120</Height><FirstLedNumber>1</FirstLedNumber><OutputControllerName>Teensy</OutputControllerName></LedStrip>',
  '  <LedWizEquivalent><Name>LedWizEquivalent 30</Name><Outputs><LedWizEquivalentOutput><OutputName>Côté gauche</OutputName><LedWizEquivalentOutputNumber>1</LedWizEquivalentOutputNumber></LedWizEquivalentOutput></Outputs><LedWizNumber>30</LedWizNumber></LedWizEquivalent></Toys>',
  '</Cabinet>',
].join('\r\n');

test('DOF : configuration d’un ancien DOF (Popper, PinballX, PinballY) trouvée, signalée et reprise sans son GlobalConfig', () => {
  const c = tmp();
  const d = tmp();
  // C:\DirectOutput (installateur de DOF), avec son GlobalConfig ({InstallDir}\Config) et ses tablemappings.
  const oldConfig = legacyDof(c, '', { 'directoutputconfig51.ini': INI, 'tablemappings.xml': '<TableMappings/>', 'GlobalConfig_B2SServer.xml': OLD_GLOBAL }, new Date('2026-03-01T12:00:00Z'));
  // D:\vPinball\DirectOutput (Baller Installer), plus récent ; un dossier système n'est jamais parcouru.
  legacyDof(d, 'vPinball', { 'directoutputconfig30.ini': INI }, new Date('2026-06-01T12:00:00Z'));
  legacyDof(d, 'Windows', { 'directoutputconfig1.ini': INI });
  const installs = legacyDofInstalls([c, d]);
  assert.deepEqual(installs, [path.join(c, 'DirectOutput'), path.join(d, 'vPinball', 'DirectOutput')]);
  const legacy = findLegacyDofConfigs(installs);
  assert.deepEqual(
    legacy.map((l) => [l.dir, l.ini.map((f) => f.number)]),
    [
      [path.join(d, 'vPinball', 'DirectOutput', 'Config'), [30]],
      [path.resolve(oldConfig), [51]],
    ],
    'la plus récente d’abord, ini lus là où l’ancien GlobalConfig les désignait',
  );
  assert.deepEqual(legacy[1]!.tablemappings, [path.join(path.resolve(oldConfig), 'tablemappings.xml')]);
  assert.deepEqual(legacy[1]!.ini[0]!.roms, ['afm_113b', 'mm_109c', 'tz']);

  // Le dossier que lit le plugin DOF de VPX est vide : le constat montre l'ancien dossier, pas « aucun ini ».
  const vpxDir = tmp();
  const kl25z = [usb(0x1209, 0xeaea)];
  const setup = readDofSetup(vpxDir, undefined, [path.join(c, 'DirectOutput')]);
  assert.equal(setup.legacy?.length, 1);
  const findings = dofFindings(setup, detectDofControllers(kl25z), kl25z);
  assert.deepEqual(
    findings.map((f) => f.code),
    ['legacyIni'],
  );
  assert.ok(findings[0]!.message.includes(path.resolve(oldConfig)), findings[0]!.message);
  assert.ok(findings[0]!.message.includes('directoutputconfig51.ini'), findings[0]!.message);
  // Sans contrôleur reconnu (périphériques illisibles), l'ancienne configuration est signalée quand même.
  assert.deepEqual(
    dofFindings(setup, [], []).map((f) => f.code),
    ['legacyIni'],
  );
  // Même constat dans la Santé de la borne.
  const lines = dofLines(dofHealthFacts(setup, detectDofControllers(kl25z), kl25z));
  assert.equal(lines.length, 1);
  assert.equal(lines[0]!.state, 'check');
  assert.ok(lines[0]!.title.includes(path.resolve(oldConfig)), lines[0]!.title);

  // Reprise : ini et tablemappings seulement, jamais le GlobalConfig ({InstallDir} désignerait ici le dossier de VPX).
  const plan = planLegacyDofImport(setup.legacy![0]!, vpxDir);
  assert.deepEqual(plan.copies.map((x) => path.basename(x.to)).sort(), ['directoutputconfig51.ini', 'tablemappings.xml']);
  assert.deepEqual(plan.numbers, [51]);
  for (const x of plan.copies) fs.copyFileSync(x.from, x.to);
  const after = readDofSetup(vpxDir, undefined, [path.join(c, 'DirectOutput')]);
  assert.deepEqual(after.ini.map((f) => f.number), [51]);
  assert.equal(after.legacy, undefined, 'la borne a ses ini : l’ancien DOF n’est plus cherché');
  assert.equal(after.globalConfig, undefined);
  assert.equal(after.iniFilesPathMissing, undefined, 'aucun avertissement IniFilesPath');
  assert.deepEqual(dofFindings(after, detectDofControllers(kl25z), kl25z), [], 'KL25Z unité 1 et directoutputconfig51.ini : rien à redire');
  assert.ok(fs.existsSync(path.join(oldConfig, 'directoutputconfig51.ini')), 'l’ancien dossier ne change pas');

  // Le dossier de VPX lui-même n'est jamais pris pour un ancien DOF.
  assert.deepEqual(findLegacyDofConfigs([path.join(c, 'DirectOutput')], [oldConfig]), []);
});

test('DOF : le Cabinet.xml d’un ancien DOF n’est repris que s’il est cohérent, jamais à la place d’un fichier présent', () => {
  const root = tmp();
  const config = legacyDof(root, '', { 'directoutputconfig30.ini': INI, 'Cabinet.xml': TEENSY_CABINET, 'GlobalConfig_B2SServer.xml': OLD_GLOBAL });
  const legacy = findLegacyDofConfigs(legacyDofInstalls([root]));
  assert.equal(legacy[0]!.cabinet, path.join(path.resolve(config), 'Cabinet.xml'));
  assert.deepEqual(planLegacyDofImport(legacy[0]!, tmp()).skipped.map((s) => path.basename(s.file)), ['Cabinet.xml'], 'examiné à part, pas copié avec les ini');

  // Cohérent : repris tel quel, avec un GlobalConfig de Cyber Pinball qui le désigne.
  const vpxDir = tmp();
  const plan = planLegacyCabinet(legacy[0]!.cabinet!, vpxDir);
  assert.deepEqual(plan.problems, []);
  assert.deepEqual(plan.files.map((f) => path.basename(f.file)), ['GlobalConfig_B2SServer.xml', 'Cabinet.xml']);
  for (const f of plan.files) fs.writeFileSync(f.file, f.content);
  for (const x of planLegacyDofImport(legacy[0]!, vpxDir).copies) fs.copyFileSync(x.from, x.to);
  const setup = readDofSetup(vpxDir);
  assert.equal(setup.iniFilesPathMissing, undefined);
  assert.equal(setup.cabinet?.owned, false, 'il reste un fichier écrit à la main');
  assert.deepEqual(setup.cabinet?.strips.map((s) => s.name), ['Côté gauche']);
  const teensy = [usb(0x16c0, 0x0483, { port: 'COM5' })];
  assert.deepEqual(dofFindings(setup, detectDofControllers(teensy), teensy), []);
  // Un Cabinet.xml est déjà là : gardé tel quel.
  assert.ok(planLegacyCabinet(legacy[0]!.cabinet!, vpxDir).problems.some((p) => p.includes('Cabinet.xml')));

  // Incohérent : contrôleur que libdof ne gère pas, bande sans contrôleur déclaré.
  const odd = path.join(tmp(), 'Cabinet.xml');
  fs.writeFileSync(
    odd,
    '<Cabinet><OutputControllers><DirectStripController><Name>Strip</Name></DirectStripController></OutputControllers><Toys><LedStrip><Name>A</Name><OutputControllerName>Absent</OutputControllerName></LedStrip></Toys></Cabinet>',
  );
  const refused = planLegacyCabinet(odd, tmp());
  assert.equal(refused.files.length, 0);
  assert.ok(refused.problems.some((p) => p.includes('DirectStripController')), refused.problems.join(' | '));
  assert.ok(refused.problems.some((p) => p.includes('Absent')), refused.problems.join(' | '));
  // Illisible.
  fs.writeFileSync(odd, '<Cabinet><Toys></Cabinet>');
  assert.equal(planLegacyCabinet(odd, tmp()).problems.length, 1);
  // Le port qu'il désigne n'est pas branché : pas repris tel quel.
  const away = planLegacyCabinet(legacy[0]!.cabinet!, tmp(), { devices: [usb(0x10c4, 0xea60, { port: 'COM3' })] });
  assert.ok(away.problems.some((p) => p.includes('COM5')), away.problems.join(' | '));
  assert.deepEqual(planLegacyCabinet(legacy[0]!.cabinet!, tmp(), { devices: [usb(0x16c0, 0x0483, { port: 'COM5' })] }).problems, []);
});

// Cas réel (18/11/2026, second rapport) : directoutputconfig30.ini (LED adressables) et 51 (KL25Z)
// importés, ni Cabinet.xml ni GlobalConfig : libdof ne crée jamais le contrôleur 30, les bandes restent
// éteintes, et l'écran disait « Rien n'empêche DOF d'allumer la borne ». Le contrôleur des bandes, un
// pont CP210x sur COM3, était pris pour un ZeDMD : DMDUtil lui envoyait sa poignée de main à chaque partie.
const CP210X_COM3 = usb(0x10c4, 0xea60, { port: 'COM3', name: 'Silicon Labs CP210x USB to UART Bridge (COM3)' });
const ZEDMD_FAILED_LOG = [
  '2026-11-18 14:34:21.319 INFO  [13352] [DMDUtil:DMDUtilPlugin::OnDMDUtilLog@91] Searching for ZeDMD...',
  '2026-11-18 14:34:21.351 INFO  [13352] [DMDUtil:DMDUtilPlugin::OnDMDUtilLog@91] ZeDMD candidate: device=COM3, vid=0x10C4, pid=0xEA60',
  '2026-11-18 14:34:22.338 INFO  [13352] [DMDUtil:DMDUtilPlugin::OnDMDUtilLog@91] ZeDMD handshake response error, first 8 bytes of response: ý ý ý ý ý ý ý ý',
  '2026-11-18 14:34:23.244 INFO  [13352] [DMDUtil:DMDUtilPlugin::OnDMDUtilLog@91] ZeDMD handshake response error, first 8 bytes of response: ý ý ý ý ý ý ý ý',
  '2026-11-18 14:34:23.265 INFO  [13352] [DMDUtil:DMDUtilPlugin::OnDMDUtilLog@91] ZeDMD candidate: device=COM1',
  '2026-11-18 14:34:23.266 INFO  [13352] [DMDUtil:DMDUtilPlugin::OnDMDUtilLog@91] Unable to set baudrate on device COM1, error code 0',
  '2026-11-18 14:34:23.266 INFO  [13352] [DMDUtil:DMDUtilPlugin::OnDMDUtilLog@91] Unable to find ZeDMD',
].join('\r\n');

// Cabinet.xml d'une borne réelle qui marchait sous PinUP Popper (18/11/2026), noms changés : une Wemos D1
// sur COM3, des bandes sur les sorties 1, 2, 3 et 6 (4 et 5 vides), et les réglages de port et de
// protocole que son micrologiciel attend (libdof prend sinon ceux du Teensy : 9600 bauds, sans compression).
const WEMOS_CABINET = `<?xml version="1.0"?>
<Cabinet xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema">
  <Name>Borne d'essai</Name>
  <OutputControllers>
    <WemosD1MPStripController>
      <Name>Bandes</Name>
      <NumberOfLedsStrip1>256</NumberOfLedsStrip1>
      <NumberOfLedsStrip2>103</NumberOfLedsStrip2>
      <NumberOfLedsStrip3>103</NumberOfLedsStrip3>
      <NumberOfLedsStrip6>78</NumberOfLedsStrip6>
      <ComPortName>COM3</ComPortName>
      <ComPortTimeOutMs>300</ComPortTimeOutMs>
      <ComPortBaudRate>2000000</ComPortBaudRate>
      <ComPortOpenWaitMs>300</ComPortOpenWaitMs>
      <ComPortHandshakeStartWaitMs>100</ComPortHandshakeStartWaitMs>
      <ComPortHandshakeEndWaitMs>100</ComPortHandshakeEndWaitMs>
      <SendPerLedstripLength>true</SendPerLedstripLength>
      <UseCompression>true</UseCompression>
      <TestOnConnect>true</TestOnConnect>
    </WemosD1MPStripController>
  </OutputControllers>
  <Toys>
    <LedStrip><Name>backboard</Name><Width>32</Width><Height>8</Height><LedStripArrangement>BottomUpAlternateRightLeft</LedStripArrangement><ColorOrder>RGB</ColorOrder><FirstLedNumber>1</FirstLedNumber><FadingCurveName>SwissLizardsLedCurve</FadingCurveName><Brightness>50</Brightness><OutputControllerName>Bandes</OutputControllerName></LedStrip>
    <LedStrip><Name>side gauche</Name><Width>103</Width><Height>1</Height><LedStripArrangement>LeftRightTopDown</LedStripArrangement><ColorOrder>RGB</ColorOrder><FirstLedNumber>257</FirstLedNumber><FadingCurveName>SwissLizardsLedCurve</FadingCurveName><Brightness>50</Brightness><OutputControllerName>Bandes</OutputControllerName></LedStrip>
    <LedStrip><Name>side droit</Name><Width>103</Width><Height>1</Height><LedStripArrangement>LeftRightTopDown</LedStripArrangement><ColorOrder>RGB</ColorOrder><FirstLedNumber>360</FirstLedNumber><FadingCurveName>SwissLizardsLedCurve</FadingCurveName><Brightness>50</Brightness><OutputControllerName>Bandes</OutputControllerName></LedStrip>
    <LedStrip><Name>HP</Name><Width>1</Width><Height>78</Height><LedStripArrangement>LeftRightTopDown</LedStripArrangement><ColorOrder>RGB</ColorOrder><FirstLedNumber>463</FirstLedNumber><FadingCurveName>SwissLizardsLedCurve</FadingCurveName><Brightness>50</Brightness><OutputControllerName>Bandes</OutputControllerName></LedStrip>
    <LedWizEquivalent>
      <Name>LedWizEquivalent 30</Name>
      <Outputs>
        <LedWizEquivalentOutput><OutputName>backboard</OutputName><LedWizEquivalentOutputNumber>1</LedWizEquivalentOutputNumber></LedWizEquivalentOutput>
        <LedWizEquivalentOutput><OutputName>side gauche</OutputName><LedWizEquivalentOutputNumber>4</LedWizEquivalentOutputNumber></LedWizEquivalentOutput>
        <LedWizEquivalentOutput><OutputName>side droit</OutputName><LedWizEquivalentOutputNumber>7</LedWizEquivalentOutputNumber></LedWizEquivalentOutput>
        <LedWizEquivalentOutput><OutputName>HP</OutputName><LedWizEquivalentOutputNumber>10</LedWizEquivalentOutputNumber></LedWizEquivalentOutput>
      </Outputs>
      <LedWizNumber>30</LedWizNumber>
    </LedWizEquivalent>
  </Toys>
</Cabinet>`;

test('DOF : un Cabinet.xml de Wemos D1 relu puis réécrit garde ses réglages de port et de protocole', () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'Cabinet.xml'), WEMOS_CABINET);
  fs.writeFileSync(path.join(dir, 'GlobalConfig_B2SServer.xml'), '<GlobalConfig><CabinetConfigFilePattern>{GlobalConfigDir}\\Cabinet.xml</CabinetConfigFilePattern></GlobalConfig>');
  fs.writeFileSync(path.join(dir, 'directoutputconfig30.ini'), INI);
  const cab = readDofSetup(dir).cabinet!;
  const keys = ['ComPortTimeOutMs', 'ComPortBaudRate', 'ComPortOpenWaitMs', 'ComPortHandshakeStartWaitMs', 'ComPortHandshakeEndWaitMs', 'SendPerLedstripLength', 'UseCompression', 'TestOnConnect'];
  assert.deepEqual(Object.keys(cab.controllers[0]!.settings ?? {}).sort(), [...keys].sort());
  const leds = ledsFromCabinet(cab)!;
  assert.deepEqual(
    leds.strips.map((s) => [s.name, s.output, s.dofOutput]),
    [
      ['backboard', 1, 1],
      ['side gauche', 2, 4],
      ['side droit', 3, 7],
      ['HP', 6, 10],
    ],
    'sorties 4 et 5 vides : la bande « HP » reste sur la sortie 6',
  );
  const again = readCabinetXml(path.join(dir, 'réécrit.xml'), cabinetXml(leds));
  assert.deepEqual(again.controllers[0]!.settings, cab.controllers[0]!.settings, 'aucun réglage perdu');
  assert.deepEqual(again.controllers[0]!.ledsPerOutput, [256, 103, 103, 0, 0, 78]);
  assert.deepEqual(
    again.strips.map((s) => s.firstLed),
    cab.strips.map((s) => s.firstLed),
  );
  // Décrites dans Cyber Pinball, les bandes d'une Wemos D1 ont d'office le débit et le protocole de son micrologiciel.
  const fresh = readCabinetXml('neuf.xml', cabinetXml({ controller: 'WemosD1MPStripController', port: 'COM3', strips: leds.strips }));
  assert.equal(fresh.controllers[0]!.settings?.ComPortBaudRate, '2000000');
  assert.equal(fresh.controllers[0]!.settings?.UseCompression, 'true');
  assert.equal(fresh.controllers[0]!.settings?.SendPerLedstripLength, 'true');
  // Le Teensy (USB natif) garde les valeurs de libdof.
  assert.equal(readCabinetXml('teensy.xml', cabinetXml({ controller: 'TeensyStripController', port: 'COM5', strips: leds.strips })).controllers[0]!.settings, undefined);
  // Repris d'un ancien DOF : copié tel quel.
  const legacy = planLegacyCabinet(path.join(dir, 'Cabinet.xml'), tmp(), { devices: [usb(0x10c4, 0xea60, { port: 'COM3' })] });
  assert.deepEqual(legacy.problems, []);
  assert.equal(legacy.files.find((f) => f.file.endsWith('Cabinet.xml'))!.content, WEMOS_CABINET);
});

test('DOF : ini des LED adressables sans Cabinet.xml signalé, avec le port série probable', () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'directoutputconfig30.ini'), INI);
  fs.writeFileSync(path.join(dir, 'directoutputconfig51.ini'), INI);
  const devices = [usb(0x1209, 0xeaea), CP210X_COM3];
  const setup = readDofSetup(dir);
  const findings = dofFindings(setup, detectDofControllers(devices), devices);
  const undeclared = findings.find((f) => f.code === 'addressableIniUndeclared');
  assert.ok(undeclared, findings.map((f) => f.code).join(', '));
  assert.equal(undeclared.severity, 'warning', 'plus de « Rien n’empêche DOF d’allumer la borne »');
  assert.match(undeclared.message, /contrôleur 30/);
  assert.match(undeclared.message, /COM3/);
  // Même constat dans la Santé.
  assert.ok(dofLines(dofHealthFacts(setup, detectDofControllers(devices), devices)).some((l) => l.state === 'check' && l.title.includes('COM3')));
  // Sans port série : le constat reste, sans port proposé.
  const alone = dofFindings(setup, detectDofControllers([usb(0x1209, 0xeaea)]), [usb(0x1209, 0xeaea)]).find((f) => f.code === 'addressableIniUndeclared');
  assert.ok(alone && !alone.message.includes('COM'), alone?.message);
  // DudesCab : il porte lui-même ses bandes, rien à dire.
  const dudes = [usb(0x1209, 0xeaea), usb(0x2e8a, 0x106f)];
  assert.ok(!dofFindings(setup, detectDofControllers(dudes), dudes).some((f) => f.code === 'addressableIniUndeclared'));
  // Les bandes décrites (Cabinet.xml du contrôleur 30 sur COM3) : plus rien à redire.
  const leds: CabinetLeds = {
    controller: 'WemosD1MPStripController',
    port: 'COM3',
    strips: [{ name: 'Côté gauche', output: 1, width: 1, height: 120, arrangement: 'TopDownLeftRight', colorOrder: 'GRB', brightness: 100, dofOutput: 1 }],
  };
  for (const f of planLedWrite(dir, leds).files) fs.writeFileSync(f.file, f.content);
  assert.deepEqual(dofFindings(readDofSetup(dir), detectDofControllers(devices), devices), []);
});

test('DMD réel : un pont USB-série qui ne répond pas comme un ZeDMD n’est plus allumé d’office', () => {
  assert.deepEqual(zedmdLogPorts(ZEDMD_FAILED_LOG), { failed: ['COM3'], confirmed: [] });
  const ok = ZEDMD_FAILED_LOG + '\r\n2026-11-18 15:00:00.000 INFO  [1] [DMDUtil:DMDUtilPlugin::OnDMDUtilLog@91] ZeDMD candidate: device=COM3, vid=0x10C4, pid=0xEA60\r\n2026-11-18 15:00:01.000 INFO  [1] [DMDUtil:DMDUtilPlugin::OnDMDUtilLog@91] ZeDMD found: device=COM3, width=128, height=32';
  assert.deepEqual(zedmdLogPorts(ok), { failed: [], confirmed: ['COM3'] }, 'le dernier essai de chaque port l’emporte');

  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'directoutputconfig30.ini'), INI);
  fs.writeFileSync(path.join(dir, 'directoutputconfig51.ini'), INI);
  const devices = [usb(0x1209, 0xeaea), CP210X_COM3];
  const zedmd = (plan: ReturnType<typeof vpxDmdSettings>) => plan.settings.find((s) => s.key === 'ZeDMD')?.value;

  // Poignée de main échouée au dernier journal : ZeDMD pas allumé, dit à l'écran et dans la Santé.
  const failed = dmdPortHints(readDofSetup(dir), ZEDMD_FAILED_LOG);
  const plan = vpxDmdSettings(devices, undefined, false, [], failed);
  assert.equal(zedmd(plan), undefined, 'ZeDMD = 1 n’est plus écrit');
  assert.ok(plan.findings.some((f) => f.severity === 'warning' && /COM3 ne répond pas comme un ZeDMD/.test(f.message)), plan.findings.map((f) => f.message).join(' | '));
  const facts = hardwareDmdFacts(devices, undefined, undefined, failed);
  assert.deepEqual(facts.devices, [], 'jamais montré comme « ZeDMD (COM3) »');
  assert.ok(facts.problems.some((p) => p.includes('COM3')));
  // Des LED adressables sans Cabinet.xml, sans journal : pas allumé non plus, sans alarme côté DMD (DOF le dit).
  const addressable = dmdPortHints(readDofSetup(dir), undefined);
  assert.equal(zedmd(vpxDmdSettings(devices, undefined, false, [], addressable)), undefined);
  assert.deepEqual(hardwareDmdFacts(devices, undefined, undefined, addressable).problems, []);
  // « ZeDMD : oui » passe outre ; un ZeDMD qui a répondu reste allumé ; sans indice, rien ne change.
  assert.equal(zedmd(vpxDmdSettings(devices, { models: { ZeDMD: 'on' } }, false, [], failed)), '1');
  assert.equal(zedmd(vpxDmdSettings(devices, undefined, false, [], dmdPortHints(readDofSetup(dir), ok))), '1');
  assert.equal(zedmd(vpxDmdSettings(devices)), '1');
  // Rapport du 25/11/2026 (ZeDMD 4.0.2) : « ZeDMD : oui » choisi, DMDUtil n'a toujours aucune réponse ;
  // la borne le disait nulle part (problems vide). Elle nomme maintenant le firmware ancien.
  const forced = vpxDmdSettings(devices, { models: { ZeDMD: 'on' } }, false, [], failed);
  assert.ok(forced.findings.some((f) => f.severity === 'warning' && /COM3 : « ZeDMD : oui » est choisi.*firmware/.test(f.message)), forced.findings.map((f) => f.message).join(' | '));
  assert.ok(hardwareDmdFacts(devices, { models: { ZeDMD: 'on' } }, undefined, failed).problems.some((p) => /firmware/.test(p)));
  assert.ok(!vpxDmdSettings(devices, { models: { ZeDMD: 'on' } }, false, [], dmdPortHints(readDofSetup(dir), ok)).findings.some((f) => /firmware/.test(f.message)), 'répondu : rien à dire');
  assert.ok(plan.findings.some((f) => /firmware est peut-être trop ancien/.test(f.message)), 'le doute annonce aussi le firmware');

  // Bandes déclarées sur COM3 : c'est le port de DOF, plus jamais celui d'un ZeDMD, même sans journal.
  const leds: CabinetLeds = {
    controller: 'WemosD1MPStripController',
    port: 'COM3',
    strips: [{ name: 'Côté gauche', output: 1, width: 1, height: 120, arrangement: 'TopDownLeftRight', colorOrder: 'GRB', brightness: 100, dofOutput: 1 }],
  };
  for (const f of planLedWrite(dir, leds).files) fs.writeFileSync(f.file, f.content);
  const declared = dmdPortHints(readDofSetup(dir), undefined);
  assert.deepEqual(declared.dof, ['COM3']);
  assert.equal(declared.addressable, false);
  // Éteint, pas seulement tu : un 1 resté dans l'ini ferait encore chercher DMDUtil sur ce port.
  assert.equal(zedmd(vpxDmdSettings(devices, undefined, false, [], declared)), '0');
  // Un vrai ZeDMD sur un autre pont (CH340, COM4) reste allumé.
  const both = [...devices, usb(0x1a86, 0x7523, { port: 'COM4' })];
  assert.equal(zedmd(vpxDmdSettings(both, undefined, false, [], declared)), '1');

  // Synchronisation de VPinballX.ini : avec le journal, ZeDMD n'est pas écrit à 1.
  const displays = devPcDisplays();
  const cabinet = emptyCabinet();
  cabinet.screens = displays.map(toPhysicalScreen);
  cabinet.roles = { playfield: cabinet.screens[3]!.fingerprint };
  const before = tmp();
  fs.writeFileSync(path.join(before, 'directoutputconfig30.ini'), INI);
  const synced = planVpxSync(cabinet, displays, '', undefined, { usb: devices, dof: readDofSetup(before), vpxLog: ZEDMD_FAILED_LOG });
  assert.ok(!/ZeDMD = 1/.test(synced.nextIni ?? ''), synced.nextIni);
});

test('DMD réel : un ZeDMD = 1 resté dans l’ini ne fait plus chercher DMDUtil sur le port des LED', () => {
  const devices = [usb(0x1209, 0xeaea), CP210X_COM3];
  const displays = devPcDisplays();
  const cabinet = emptyCabinet();
  cabinet.screens = displays.map(toPhysicalScreen);
  cabinet.roles = { playfield: cabinet.screens[3]!.fingerprint };

  const addressableDir = tmp();
  fs.writeFileSync(path.join(addressableDir, 'directoutputconfig30.ini'), INI);
  const declaredDir = tmp();
  fs.writeFileSync(path.join(declaredDir, 'directoutputconfig30.ini'), INI);
  const leds: CabinetLeds = { controller: 'WemosD1MPStripController', port: 'COM3', strips: [{ name: 'PF Left Flippers MX', output: 1, width: 1, height: 20, arrangement: 'LeftRightTopDown', colorOrder: 'RGB', brightness: 100, dofOutput: 1 }] };
  for (const f of planLedWrite(declaredDir, leds).files) fs.writeFileSync(f.file, f.content);

  // Allumé par Cyber Pinball avant que quoi que ce soit ne désigne le port.
  const before = planVpxSync(cabinet, displays, '', undefined, { usb: devices });
  assert.match(before.nextIni!, /ZeDMD = 1/);

  // Le Cabinet.xml donne COM3 à DOF : coupé, que le 1 soit de nous ou repris d'ailleurs.
  const declared = readDofSetup(declaredDir);
  for (const memory of [before.memory, undefined]) {
    const after = planVpxSync(cabinet, displays, before.nextIni!, undefined, { usb: devices, dof: declared, memory });
    assert.match(after.nextIni!, /ZeDMD = 0/);
    assert.equal(after.memory['Plugin.DMDUtil.ZeDMD'], '0');
    const again = planVpxSync(cabinet, displays, after.nextIni!, undefined, { usb: devices, dof: declared, memory: after.memory });
    assert.ok(!again.changes.some((c) => c.key === 'ZeDMD'), 'une fois coupé, plus rien à écrire');
  }

  // LED adressables sans contrôleur déclaré : on ne retire que notre propre 1.
  const addressable = readDofSetup(addressableDir);
  const ours = planVpxSync(cabinet, displays, before.nextIni!, undefined, { usb: devices, dof: addressable, memory: before.memory });
  assert.match(ours.nextIni!, /ZeDMD = 0/);
  const theirs = planVpxSync(cabinet, displays, before.nextIni!, undefined, { usb: devices, dof: addressable });
  assert.ok(!theirs.changes.some((c) => c.key === 'ZeDMD'));

  // Poignée de main échouée seule : rien n'est retiré (sinon le 1 reviendrait une partie sur deux).
  const failed = planVpxSync(cabinet, displays, before.nextIni!, undefined, { usb: devices, vpxLog: ZEDMD_FAILED_LOG, memory: before.memory });
  assert.ok(!failed.changes.some((c) => c.key === 'ZeDMD'));

  // « ZeDMD : oui » passe outre ; un autre ZeDMD plausible le garde allumé.
  cabinet.hardwareDmd = { models: { ZeDMD: 'on' } };
  assert.match(planVpxSync(cabinet, displays, before.nextIni!, undefined, { usb: devices, dof: declared, memory: before.memory }).nextIni ?? before.nextIni!, /ZeDMD = 1/);
  cabinet.hardwareDmd = undefined;
  const other = [...devices, usb(0x1a86, 0x7523, { port: 'COM4' })];
  assert.ok(!planVpxSync(cabinet, displays, before.nextIni!, undefined, { usb: other, dof: declared, memory: before.memory }).changes.some((c) => c.key === 'ZeDMD'));
});