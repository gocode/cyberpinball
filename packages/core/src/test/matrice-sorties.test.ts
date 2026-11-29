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
import { cabinetXml, ledProblems, ledsFromCabinet, ledsPerOutput, planLedWrite, readCabinetXml, stripFirstLeds, stripParts, type CabinetLeds, type LedStripSpec } from '../dof';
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

test('Cabinet.xml écrit à la main : une bande qui déborde de façon inégale reste sur une sortie', () => {
  const dir = tmp();
  const file = path.join(dir, 'Cabinet.xml');
  fs.writeFileSync(
    file,
    `<Cabinet><OutputControllers><TeensyStripController><Name>Teensy</Name><NumberOfLedsStrip1>600</NumberOfLedsStrip1><NumberOfLedsStrip2>424</NumberOfLedsStrip2><ComPortName>COM3</ComPortName></TeensyStripController></OutputControllers>
<Toys><LedStrip><Name>M</Name><Width>64</Width><Height>16</Height><FirstLedNumber>1</FirstLedNumber><OutputControllerName>Teensy</OutputControllerName></LedStrip></Toys></Cabinet>`,
  );
  const leds = ledsFromCabinet(readCabinetXml(file))!;
  assert.equal(leds.strips[0]!.outputs, undefined, 'une répartition que l’éditeur ne sait pas décrire n’est pas inventée');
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
