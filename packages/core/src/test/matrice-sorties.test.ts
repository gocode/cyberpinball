// Matrice de LED répartie sur plusieurs sorties du contrôleur (dof.ts : stripParts, ledsFromCabinet ;
// led-live.ts : ledWireOutputs).
//
// Cas réel (29/11/2026) : une backboard HD de trois dalles 32 × 16 (512 LED chacune), une par sortie
// d'un Teensy, forme une seule matrice 96 × 16 dans DOF (un seul toy, FirstLedNumber 1, 512 LED
// déclarées sur chacune des sorties 1 à 3). L'éditeur ne savait mettre une matrice que sur une sortie :
// 1536 LED déclarées sur la sortie 1, rien sur les sorties 2 et 3, seule la première dalle s'allumait.
// Le Cabinet.xml d'origine, relu, était ramené au même défaut.
//
// Invariants : une matrice couvre des sorties voisines, à parts égales, seule sur chacune ; ce que
// Cyber Pinball écrit puis relit décrit les mêmes bandes ; les octets envoyés au contrôleur suivent la
// même répartition que le Cabinet.xml.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { cabinetXml, ledProblems, ledsFromCabinet, ledsPerOutput, planLedWrite, readCabinetXml, stripFirstLeds, stripPartLeds, stripParts, type CabinetLeds, type LedStripSpec } from '../dof';
import { ledWireOutputs, stripSerialConfig } from '../led-live';

function tmp(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'cp-matrice-'));
}

const strip = (name: string, output: number, width: number, height: number, dofOutput: number, extra: Partial<LedStripSpec> = {}): LedStripSpec => ({
  name,
  output,
  width,
  height,
  arrangement: 'LeftRightTopDown',
  colorOrder: 'RGB',
  brightness: 100,
  dofOutput,
  ...extra,
});

const backboard = (): CabinetLeds => ({
  controller: 'TeensyStripController',
  port: 'COM5',
  strips: [strip('Backboard', 1, 96, 16, 1, { outputs: 3 }), strip('PF Left', 4, 1, 60, 4)],
});

test('Matrice sur trois sorties : 512 LED par sortie, numérotation continue', () => {
  const leds = backboard();
  assert.deepEqual(ledProblems(leds), []);
  assert.deepEqual(stripParts(leds.strips[0]!), [
    { output: 1, from: 0, count: 512 },
    { output: 2, from: 512, count: 512 },
    { output: 3, from: 1024, count: 512 },
  ]);
  assert.deepEqual(ledsPerOutput(leds), [512, 512, 512, 60], 'aucune sortie ne reçoit les 1536 LED à elle seule');
  assert.deepEqual(stripFirstLeds(leds), [1, 1537]);
  assert.equal(stripSerialConfig(leds).ledsPerStrip.slice(0, 4).join(','), '512,512,512,60');
});

test('Matrice sur trois sorties : Cabinet.xml écrit, relu, réécrit à l’identique', () => {
  const leds = backboard();
  const dir = tmp();
  for (const f of planLedWrite(dir, leds).files) fs.writeFileSync(f.file, f.content);
  const cab = readCabinetXml(path.join(dir, 'Cabinet.xml'));
  assert.deepEqual(cab.controllers[0]!.ledsPerOutput, [512, 512, 512, 60]);
  assert.deepEqual(
    cab.strips.map((s) => [s.name, s.width, s.height, s.firstLed]),
    [
      ['Backboard', 96, 16, 1],
      ['PF Left', 1, 60, 1537],
    ],
  );
  const back = ledsFromCabinet(cab)!;
  assert.deepEqual(back.strips, leds.strips, 'la matrice garde ses trois sorties à la relecture');
  const now = new Date('2026-11-29T12:00:00Z');
  assert.equal(cabinetXml({ ...back, port: 'COM5' }, now), cabinetXml(leds, now));
});

test('Cabinet.xml écrit à la main : une matrice 96 × 16 sur les sorties 1 à 3 est reconnue comme telle', () => {
  const dir = tmp();
  const file = path.join(dir, 'Cabinet.xml');
  fs.writeFileSync(
    file,
    `<?xml version="1.0" encoding="utf-8"?>
<Cabinet>
  <Name>Borne</Name>
  <OutputControllers>
    <TeensyStripController>
      <Name>Teensy</Name>
      <NumberOfLedsStrip1>512</NumberOfLedsStrip1>
      <NumberOfLedsStrip2>512</NumberOfLedsStrip2>
      <NumberOfLedsStrip3>512</NumberOfLedsStrip3>
      <NumberOfLedsStrip4>144</NumberOfLedsStrip4>
      <ComPortName>COM3</ComPortName>
    </TeensyStripController>
  </OutputControllers>
  <Toys>
    <LedStrip>
      <Name>Combo1</Name>
      <Width>96</Width>
      <Height>16</Height>
      <LedStripArrangement>TopDownAlternateRightLeft</LedStripArrangement>
      <ColorOrder>GRB</ColorOrder>
      <FirstLedNumber>1</FirstLedNumber>
      <OutputControllerName>Teensy</OutputControllerName>
    </LedStrip>
    <LedStrip>
      <Name>Undercab</Name>
      <Width>144</Width>
      <Height>1</Height>
      <FirstLedNumber>1537</FirstLedNumber>
      <OutputControllerName>Teensy</OutputControllerName>
    </LedStrip>
    <LedWizEquivalent>
      <Name>LedWizEquivalent 30</Name>
      <Outputs>
        <LedWizEquivalentOutput><OutputName>Combo1</OutputName><LedWizEquivalentOutputNumber>1</LedWizEquivalentOutputNumber></LedWizEquivalentOutput>
        <LedWizEquivalentOutput><OutputName>Undercab</OutputName><LedWizEquivalentOutputNumber>4</LedWizEquivalentOutputNumber></LedWizEquivalentOutput>
      </Outputs>
      <LedWizNumber>30</LedWizNumber>
    </LedWizEquivalent>
  </Toys>
</Cabinet>
`,
  );
  const leds = ledsFromCabinet(readCabinetXml(file))!;
  assert.deepEqual(
    leds.strips.map((s) => [s.name, s.output, s.outputs ?? 1, s.dofOutput]),
    [
      ['Combo1', 1, 3, 1],
      ['Undercab', 4, 1, 4],
    ],
  );
  assert.deepEqual(ledProblems(leds), []);
  assert.deepEqual(ledsPerOutput(leds), [512, 512, 512, 144], 'même répartition que le fichier d’origine');
  assert.deepEqual(stripFirstLeds(leds), [1, 1537]);
});

test('Cabinet.xml écrit à la main : des sorties inégales mais pleines sont reconnues, longueurs gardées', () => {
  const dir = tmp();
  const file = path.join(dir, 'Cabinet.xml');
  fs.writeFileSync(
    file,
    `<Cabinet><OutputControllers><TeensyStripController><Name>Teensy</Name><NumberOfLedsStrip1>600</NumberOfLedsStrip1><NumberOfLedsStrip2>424</NumberOfLedsStrip2><ComPortName>COM3</ComPortName></TeensyStripController></OutputControllers>
<Toys><LedStrip><Name>M</Name><Width>64</Width><Height>16</Height><FirstLedNumber>1</FirstLedNumber><OutputControllerName>Teensy</OutputControllerName></LedStrip></Toys></Cabinet>`,
  );
  const leds = ledsFromCabinet(readCabinetXml(file))!;
  assert.equal(leds.strips[0]!.outputs, 2);
  assert.deepEqual(leds.strips[0]!.partLeds, [600, 424]);
  assert.deepEqual(ledsPerOutput(leds), [600, 424]);
});

test('Cabinet.xml écrit à la main : une bande qui ne remplit pas ses sorties jusqu’au bout reste sur une sortie', () => {
  const dir = tmp();
  const file = path.join(dir, 'Cabinet.xml');
  fs.writeFileSync(
    file,
    `<Cabinet><OutputControllers><TeensyStripController><Name>Teensy</Name><NumberOfLedsStrip1>600</NumberOfLedsStrip1><NumberOfLedsStrip2>424</NumberOfLedsStrip2><ComPortName>COM3</ComPortName></TeensyStripController></OutputControllers>
<Toys><LedStrip><Name>M</Name><Width>60</Width><Height>16</Height><FirstLedNumber>1</FirstLedNumber><OutputControllerName>Teensy</OutputControllerName></LedStrip></Toys></Cabinet>`,
  );
  const leds = ledsFromCabinet(readCabinetXml(file))!;
  assert.equal(leds.strips[0]!.outputs, undefined, '960 LED sur 600 + 424 : la deuxième sortie n’est pas remplie, rien n’est inventé');
  assert.equal(leds.strips[0]!.partLeds, undefined);
});

// Cas réel (19/12/2026, rapport d'un joueur en 0.3.0) : Wemos D1 MP, sorties 144, 144, 512, 512, 512, 256,
// 202, 202 ; Back Panel 112 × 16 = 1792 LED sur les sorties 3 à 6. DOF marche (numérotation à plat) ;
// Cyber Pinball retombait sur une sortie (1792 LED) et refusait de piloter : « au plus 1024 LED par sortie ».
const joueur = `<?xml version="1.0" encoding="utf-8"?>
<Cabinet>
  <Name>Borne</Name>
  <OutputControllers>
    <WemosD1MPStripController>
      <Name>Wemos</Name>
      <NumberOfLedsStrip1>144</NumberOfLedsStrip1><NumberOfLedsStrip2>144</NumberOfLedsStrip2>
      <NumberOfLedsStrip3>512</NumberOfLedsStrip3><NumberOfLedsStrip4>512</NumberOfLedsStrip4>
      <NumberOfLedsStrip5>512</NumberOfLedsStrip5><NumberOfLedsStrip6>256</NumberOfLedsStrip6>
      <NumberOfLedsStrip7>202</NumberOfLedsStrip7><NumberOfLedsStrip8>202</NumberOfLedsStrip8>
      <ComPortName>COM3</ComPortName>
    </WemosD1MPStripController>
  </OutputControllers>
  <Toys>
    <LedStrip><Name>Right Side</Name><Width>1</Width><Height>144</Height><FirstLedNumber>1</FirstLedNumber><OutputControllerName>Wemos</OutputControllerName></LedStrip>
    <LedStrip><Name>Left Side</Name><Width>1</Width><Height>144</Height><FirstLedNumber>145</FirstLedNumber><OutputControllerName>Wemos</OutputControllerName></LedStrip>
    <LedStrip><Name>Back Panel</Name><Width>112</Width><Height>16</Height><FirstLedNumber>289</FirstLedNumber><OutputControllerName>Wemos</OutputControllerName></LedStrip>
    <LedStrip><Name>R Speaker</Name><Width>1</Width><Height>202</Height><FirstLedNumber>2081</FirstLedNumber><OutputControllerName>Wemos</OutputControllerName></LedStrip>
    <LedStrip><Name>L Speaker</Name><Width>1</Width><Height>202</Height><FirstLedNumber>2283</FirstLedNumber><OutputControllerName>Wemos</OutputControllerName></LedStrip>
  </Toys>
</Cabinet>
`;

test('Matrice sur des sorties inégales (512, 512, 512, 256) : reconnue, pilotable, réécrite à l’identique', () => {
  const dir = tmp();
  const file = path.join(dir, 'Cabinet.xml');
  fs.writeFileSync(file, joueur);
  const leds = ledsFromCabinet(readCabinetXml(file))!;
  const back = leds.strips.find((s) => s.name === 'Back Panel')!;
  assert.deepEqual([back.output, back.outputs, back.partLeds], [3, 4, [512, 512, 512, 256]]);
  assert.deepEqual(
    leds.strips.map((s) => [s.name, s.output, s.outputs ?? 1]),
    [['Right Side', 1, 1], ['Left Side', 2, 1], ['Back Panel', 3, 4], ['R Speaker', 7, 1], ['L Speaker', 8, 1]],
  );
  assert.deepEqual(ledProblems(leds, { dofOutputs: false }), [], 'plus de « 1792 LED sur une sortie »');
  assert.deepEqual(ledsPerOutput(leds), [144, 144, 512, 512, 512, 256, 202, 202]);
  assert.deepEqual(stripFirstLeds(leds), [1, 145, 289, 2081, 2283], 'FirstLedNumber du fichier d’origine');
  assert.equal(Math.max(...stripSerialConfig(leds).ledsPerStrip), 512, 'le contrôle des 1024 LED porte sur chaque sortie');
  // Les octets : la 513e LED de la matrice est la première de la sortie 4, la dernière est au bout de la sortie 6.
  const frame = [new Uint8Array(144 * 3), new Uint8Array(144 * 3), new Uint8Array(1792 * 3), new Uint8Array(202 * 3), new Uint8Array(202 * 3)];
  frame[2]!.set([1, 2, 3], 512 * 3);
  frame[2]!.set([4, 5, 6], 1791 * 3);
  const out = ledWireOutputs(leds, frame);
  assert.deepEqual(out.map((o) => o.length / 3), [144, 144, 512, 512, 512, 256, 202, 202]);
  assert.deepEqual([...out[3]!.slice(0, 3)], [1, 2, 3]);
  assert.deepEqual([...out[5]!.slice(255 * 3, 256 * 3)], [4, 5, 6]);
  // Aller-retour : écrit, relu, réécrit ; les longueurs des sorties ne changent pas.
  const dir2 = tmp();
  for (const f of planLedWrite(dir2, leds).files) fs.writeFileSync(f.file, f.content);
  const again = readCabinetXml(path.join(dir2, 'Cabinet.xml'));
  assert.deepEqual(again.controllers[0]!.ledsPerOutput, [144, 144, 512, 512, 512, 256, 202, 202]);
  assert.deepEqual(again.strips.map((s) => s.firstLed), [1, 145, 289, 2081, 2283]);
  const second = ledsFromCabinet(again)!;
  assert.deepEqual(second.strips, leds.strips);
  const now = new Date('2026-12-19T12:00:00Z');
  assert.equal(cabinetXml({ ...second, port: 'COM3' }, now), cabinetXml(leds, now));
});

test('partLeds : ignoré s’il ne décrit plus la bande, partage égal alors', () => {
  const s = strip('Back', 3, 112, 16, 1, { outputs: 4, partLeds: [512, 512, 512, 256] });
  assert.deepEqual(stripPartLeds(s), [512, 512, 512, 256]);
  assert.deepEqual(ledProblems({ controller: 'WemosD1MPStripController', port: 'COM3', strips: [s] }), []);
  const resized = { ...s, width: 96 }; // 1536 LED : la somme ne tombe plus juste
  assert.equal(stripPartLeds(resized), undefined);
  assert.deepEqual(stripParts(resized).map((p) => p.count), [384, 384, 384, 384]);
  const wrongSpan = { ...s, outputs: 3 };
  assert.equal(stripPartLeds(wrongSpan), undefined);
  assert.match(ledProblems({ controller: 'TeensyStripController', port: 'COM3', strips: [{ ...s, width: 111, height: 15 }] }).join('\n'), /ne se partagent pas également/);
});

test('Matrice sur plusieurs sorties : ce qui empêche d’enregistrer', () => {
  const problems = (strips: LedStripSpec[], controller: CabinetLeds['controller'] = 'TeensyStripController') => ledProblems({ controller, port: 'COM5', strips });
  assert.match(problems([strip('Backboard', 1, 96, 16, 1, { outputs: 3 }), strip('PF Left', 2, 1, 60, 4)]).join('\n'), /couvre les sorties 1 à 3 : « PF Left »/);
  assert.match(problems([strip('Backboard', 1, 95, 16, 1, { outputs: 3 })]).join('\n'), /1520 LED ne se partagent pas également entre 3 sorties/);
  assert.match(problems([strip('Backboard', 9, 96, 16, 1, { outputs: 3 })]).join('\n'), /sorties 9 à 11, hors de 1 à 10/);
  assert.match(problems([strip('Backboard', 1, 10, 10, 1, { outputs: 2 })], 'ArtNet').join('\n'), /univers Art-Net/);
  assert.deepEqual(problems([strip('Backboard', 2, 96, 16, 1, { outputs: 3 }), strip('PF Left', 1, 1, 60, 4), strip('PF Right', 5, 1, 60, 7)]), []);
});

test('Matrice sur trois sorties : chaque sortie reçoit sa dalle', () => {
  const leds = backboard();
  const matrix = new Uint8Array(1536 * 3);
  matrix.set([10, 20, 30], 512 * 3); // première LED de la deuxième dalle
  matrix.set([40, 50, 60], 1535 * 3); // dernière LED de la troisième
  const out = ledWireOutputs(leds, [matrix, new Uint8Array(60 * 3)]);
  assert.deepEqual(
    out.map((o) => o.length / 3),
    [512, 512, 512, 60],
  );
  assert.deepEqual([...out[1]!.slice(0, 3)], [10, 20, 30]);
  assert.deepEqual([...out[2]!.slice(511 * 3, 512 * 3)], [40, 50, 60]);
  assert.deepEqual([...out[0]!.slice(0, 3)], [0, 0, 0]);
});
