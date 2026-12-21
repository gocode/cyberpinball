// Contacts d'une table VPMU (vpmu-switches.ts, app/src/vpmu-partie.ts repairVpmuSwitches) : la table des contacts lue
// dans le programme du jeu, et l'invariant : après la préparation, le script d'une table VPMU ne donne au-dessus de
// 1000 que des numéros que la machine a, ou des numéros signalés au journal. Programme de jeu inventé (ELF minimal) ;
// la vraie lecture a été contrôlée sur gotg_115 (21/12/2026 : lignes 71-74 → 42-45, GROOT TROUGH 1-4).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';

import { zipBuffers } from '../romzip';
import { parseSpikeSwitches, readSpikeSwitches, vpmuHighSwitches, vpmuSwitchRepair } from '../vpmu-switches';
import { REPO_ROOT } from './i18n-scan';

const tmp = (prefix: string) => fs.mkdtempSync(path.join(os.tmpdir(), prefix));

/** Numéro de la machine de chaque ligne de la table des contacts inventée : la forme de Guardians, sans règle. */
function numberOf(row: number): number {
  if (row === 5) return 1009; // un contact de la carte CPU d'un jeu qui dépasse 100 : déjà au-dessus de 1000
  if (row >= 63 && row <= 69) return row - 48; // TROUGH 6..1, JAM : 15..21
  if (row >= 70 && row <= 74) return row - 29; // GROOT OPTO, GROOT TROUGH 1..4 : 41..45
  if (row === 79 || row === 80) return row - 40; // GROOT TARGET-LEFT, RIGHT : 39, 40
  return 200 + row;
}
const ROWS = 80;
const nameOf = (row: number) => (row >= 71 && row <= 74 ? `GROOT TROUGH ${row - 70}` : `SWITCH ${row}`);

/** Un programme `game` minimal : ELF 32 bits, un segment inscriptible qui porte appareils, contacts et descripteurs. */
function gameProgram(): Buffer {
  const VA = 0x10000;
  const seg: number[] = [];
  const u32 = (at: number, v: number) => {
    while (seg.length < at + 4) seg.push(0);
    seg[at] = v & 0xff;
    seg[at + 1] = (v >>> 8) & 0xff;
    seg[at + 2] = (v >>> 16) & 0xff;
    seg[at + 3] = (v >>> 24) & 0xff;
  };
  const devices = ROWS + 1 + 3; // ligne 0, un contact par ligne de la table des contacts, trois bobines
  const strings = 0x40;
  const slots = strings + devices * 32;
  const deviceTable = slots + devices * 4;
  const switchTable = deviceTable + devices * 48;
  const descriptors = switchTable + (ROWS + 1) * 40;
  for (let d = 1; d < devices; d++) {
    const name = Buffer.from(d <= ROWS ? nameOf(d) : `COIL ${d}`, 'latin1');
    for (let i = 0; i < name.length; i++) {
      while (seg.length <= strings + d * 32 + i) seg.push(0);
      seg[strings + d * 32 + i] = name[i]!;
    }
    u32(slots + d * 4, VA + strings + d * 32);
    u32(deviceTable + d * 48 + 16, VA + slots + d * 4);
    u32(deviceTable + d * 48 + 28, (d % 8) | ((d % 32) << 16)); // carte | position
    u32(deviceTable + d * 48 + 32, d <= ROWS ? 1 : 2); // 1 contact, 2 bobine
  }
  // ligne r de la table des contacts : l'appareil r (mot haut) et son numéro (mot bas), au mot taille - 20
  for (let r = 1; r <= ROWS; r++) u32(switchTable + r * 40 + 20, (r << 16) | numberOf(r));
  u32(descriptors, VA + deviceTable);
  u32(descriptors + 4, devices);
  u32(descriptors + 8, 48);
  u32(descriptors + 12, VA + switchTable);
  u32(descriptors + 16, ROWS + 1);
  u32(descriptors + 20, 40);
  u32(descriptors + 24, 0);
  const data = Buffer.from(seg);
  const header = Buffer.alloc(0x100);
  header.writeUInt32BE(0x7f454c46, 0);
  header[4] = 1;
  header.writeUInt32LE(52, 28); // e_phoff
  header.writeUInt16LE(32, 42); // e_phentsize
  header.writeUInt16LE(1, 44); // e_phnum
  for (const [i, v] of [1, 0x100, VA, VA, data.length, data.length, 6].entries()) header.writeUInt32LE(v, 52 + i * 4);
  return Buffer.concat([header, data]);
}

const GUARDIANS = 'PadGrootStack.InitSw 0, 1071, 1072, 1073, 1074, 0, 0, 0';
const SCRIPT = [
  GUARDIANS,
  'bsTrough.InitSw 0,1068,1067,1066,1065,1064,1063,1069',
  'Sub tGrootLeft_Hit : vpmTimer.PulseSw 1079 : End Sub',
  'Sub tGroot_m_Hit : vpmTimer.PulseSwitch 1070, 0, 0 : End Sub',
  'Sub Sw_Hit : Controller.Switch( 1080 ) = True : PadPassSw 1072 : End Sub',
  'bsGrootKicker.InitSaucer GrootKicker, 1071, 180, 20',
  'Controller.Switch(1009) = True',
  'Controller.Switch(1500) = True',
  'vpmTimer.AddTimer 1071, "x" : SolCallback(1071) = "y" : DOF 1074, DOFPulse',
  '',
].join('\r\n');

test('table des contacts du programme du jeu : ligne → numéro de la machine et nom', () => {
  const switches = parseSpikeSwitches(gameProgram());
  assert.ok(switches);
  assert.equal(switches.size, ROWS);
  for (let r = 1; r <= ROWS; r++) assert.equal(switches.get(r)?.number, numberOf(r), `ligne ${r}`);
  assert.equal(switches.get(71)?.name, 'GROOT TROUGH 1');
  assert.equal(parseSpikeSwitches(Buffer.from('pas un programme')), undefined);
});

test('Guardians : InitSw 0, 1071…1074 (espaces que le patcheur ne lit pas) devient 42…45', () => {
  const r = vpmuSwitchRepair(GUARDIANS, parseSpikeSwitches(gameProgram())!);
  assert.equal(r.text, 'PadGrootStack.InitSw 0, 42, 43, 44, 45, 0, 0, 0');
  assert.deepEqual(r.changed.map((c) => `${c.from}>${c.to} ${c.name}`), ['1071>42 GROOT TROUGH 1', '1072>43 GROOT TROUGH 2', '1073>44 GROOT TROUGH 3', '1074>45 GROOT TROUGH 4']);
});

test('invariant : après la réparation, aucun contact au-dessus de 1000 que la machine n’a pas, sauf ceux signalés', () => {
  const switches = parseSpikeSwitches(gameProgram())!;
  const numbers = new Set([...switches.values()].map((s) => s.number));
  const r = vpmuSwitchRepair(SCRIPT, switches);
  for (const n of vpmuHighSwitches(r.text)) assert.ok(numbers.has(n) || r.unknown.includes(n), `${n} resté sans être signalé`);
  assert.deepEqual(r.unknown, [1500], 'aucune ligne du jeu : signalé, laissé');
  assert.match(r.text, /Controller\.Switch\(1009\)/, 'déjà un numéro de la machine : gardé');
  assert.match(r.text, /bsTrough\.InitSw 0,20,19,18,17,16,15,21/);
  assert.match(r.text, /PulseSw 39 /);
  assert.match(r.text, /PulseSwitch 41,/);
  assert.match(r.text, /Controller\.Switch\( 40 \)/);
  assert.match(r.text, /PadPassSw 43 /);
  assert.match(r.text, /InitSaucer GrootKicker, 42, 180, 20/);
  assert.match(r.text, /AddTimer 1071, "x" : SolCallback\(1071\) = "y" : DOF 1074,/, 'ce qui n’est pas un contact ne bouge pas');
  assert.match(r.text, /\r\n/, 'fins de ligne gardées');
  // Une deuxième préparation ne change plus rien : la réparation des tables déjà converties est sûre à chaque lancement.
  const again = vpmuSwitchRepair(r.text, switches);
  assert.equal(again.text, r.text);
  assert.deepEqual(again.changed, []);
});

test('ROM VPMU : le programme game lu dans le zip, celui de la racine d’abord', () => {
  const dir = tmp('vpmu-contacts-rom-');
  const rom = path.join(dir, 'jeu_invente_115.zip');
  fs.writeFileSync(rom, zipBuffers([{ name: 'image.bin', data: Buffer.alloc(16) }, { name: 'autre/game', data: Buffer.from('pas lui') }, { name: 'game', data: gameProgram() }]));
  assert.equal(readSpikeSwitches(rom)?.get(74)?.number, 45);
  assert.equal(readSpikeSwitches(path.join(dir, 'absente.zip')), undefined);
});

test('avant la partie : le .vbs d’une table VPMU réparé une fois, l’original gardé, le reste signalé au journal', () => {
  const { repairVpmuSwitches } = require(path.join(REPO_ROOT, 'app', 'dist', 'vpmu-partie.js')) as {
    repairVpmuSwitches(o: { table: { id: string; file: string }; dataDir: string; pinmamePath: string; rom: string | undefined; log?(line: string): void }): void;
  };
  const dir = tmp('vpmu-contacts-table-');
  const pinmame = path.join(dir, 'pinmame');
  fs.mkdirSync(path.join(pinmame, 'roms'), { recursive: true });
  fs.writeFileSync(path.join(pinmame, 'roms', 'jeu_invente_115.zip'), zipBuffers([{ name: 'game', data: gameProgram() }]));
  const table = { id: 'invente', file: path.join(dir, 'tables', 'Invente (VPMU).vpx') };
  fs.mkdirSync(path.dirname(table.file), { recursive: true });
  fs.writeFileSync(table.file, '');
  const vbs = table.file.replace(/\.vpx$/, '.vbs');
  fs.writeFileSync(vbs, Buffer.from(SCRIPT + "' é\r\n", 'latin1'));
  const data = path.join(dir, 'data');
  const lines: string[] = [];
  const run = () => repairVpmuSwitches({ table, dataDir: data, pinmamePath: pinmame, rom: 'jeu_invente_115', log: (l) => void lines.push(l) });
  run();
  const after = fs.readFileSync(vbs, 'latin1');
  assert.match(after, /PadGrootStack\.InitSw 0, 42, 43, 44, 45, 0, 0, 0/);
  assert.match(after, /' é\r\n$/, 'octets gardés (latin-1)');
  assert.equal(fs.readFileSync(path.join(data, 'vpmu', 'origine', path.basename(vbs)), 'latin1'), SCRIPT + "' é\r\n", 'original gardé');
  assert.ok(lines.some((l) => /1071 → 42 \(GROOT TROUGH 1\)/.test(l)), lines.join('\n'));
  assert.ok(lines.some((l) => /1500/.test(l) && /inconnus de la machine/.test(l)), 'détection au journal');
  // Prochain lancement : rien à corriger, l'original d'avant reste celui d'origine.
  lines.length = 0;
  run();
  assert.equal(fs.readFileSync(vbs, 'latin1'), after);
  assert.ok(!lines.some((l) => /renumérotés/.test(l)));
  // Sans ROM lisible : rien n'est touché, et le journal dit quoi vérifier.
  lines.length = 0;
  fs.writeFileSync(vbs, GUARDIANS);
  repairVpmuSwitches({ table, dataDir: data, pinmamePath: pinmame, rom: 'absente', log: (l) => void lines.push(l) });
  assert.equal(fs.readFileSync(vbs, 'latin1'), GUARDIANS);
  assert.ok(lines.some((l) => /1071, 1072, 1073, 1074 au-dessus de 1000/.test(l)), lines.join('\n'));
});

test('la partie d’une table VPMU passe par la réparation des contacts', () => {
  const src = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  const block = src.indexOf('if (vpmuTable && vpmuPath) {');
  const call = src.indexOf('repairVpmuSwitches({ table, dataDir: loc.dataDir, pinmamePath: vpmuPath, rom: vpmuTable.rom');
  assert.ok(block > 0 && call > block && call - block < 600, 'appel dans le bloc VPMU de la partie');
});
