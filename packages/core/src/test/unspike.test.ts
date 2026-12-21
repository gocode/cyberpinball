// Tables préparées pour UnSpike et spike2-vpx (unspike.ts) : reconnaissance d'après le code du
// script, aucun faux constat de ROM PinMAME, et un constat pour chaque chose qui manque avant
// de jouer. Scripts courts et cartes inventés : une image de carte pèse 8 à 32 Go.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { after, test } from 'node:test';

import { diagnose, scriptFacts, type DoctorContext } from '../doctor';
import { scanTables } from '../tables';
import { cacheStamp, SPIKE_CARDS, spikeProblems, spikeTable, type CardFile, type SpikeFacts, type SpikeSetup } from '../unspike';
import { scriptCode } from '../vbscript';
import { REPO_ROOT } from './i18n-scan';

const TRIBUTE = [
  'ExecuteGlobal GetTextFile("controller.vbs")',
  'Const cGameName = "inventee_2020"',
  'Set Controller = CreateObject("UnSpike.Controller")',
  'With Controller',
  '  .GameName = "guardians"',
  'End With',
].join('\r\n');

const REMPLACEE = [
  'Const cGameName="godzilla_le",UseSolenoids=2',
  'ExecuteGlobal GetTextFile("UnSpike.vbs")',
  'LoadVPM "01000000", "UnSpike.vbs", 3.10',
  'Sub Table1_Init : With Controller : .GameName = cGameName : End With : End Sub',
].join('\r\n');

const ROM = 'Const cGameName = "inventee_l1"\r\nLoadVPM "01560000", "sam.vbs", 3.10\r\nSub T_Init : Controller.GameName = cGameName : End Sub';
const PADSPIKE = 'ExecuteGlobal GetTextFile("PADSPIKE2.vbs")\r\nSet Controller = CreateObject("Spike2Vpx.Controller")';

const spikeOf = (vbs: string) => spikeTable(scriptCode(vbs));

test('une table « tribute » préparée est reconnue malgré controller.vbs et cGameName, sans ROM', () => {
  assert.deepEqual(spikeOf(TRIBUTE), { engine: 'unspike', game: 'guardians' });
  const facts = scriptFacts(TRIBUTE);
  assert.equal(facts.usesPinmame, false);
  assert.deepEqual(facts.roms, []);
  assert.equal(facts.drawsDmd, true);
});

test('une table préparée avec LoadVPM « UnSpike.vbs » ne demande pas de ROM', () => {
  assert.deepEqual(spikeOf(REMPLACEE), { engine: 'unspike', vbs: true, game: 'godzilla_le' });
  assert.equal(scriptFacts(REMPLACEE).usesPinmame, false);
});

test('une variante désigne le jeu de sa carte ; un nom inconnu ou double ne se devine pas', () => {
  const named = (names: string[]) => ['Set C = CreateObject("UnSpike.Controller")', ...names.map((n) => `C.GameName = "${n}"`)].join('\r\n');
  assert.equal(spikeOf(named(['jurassic_park_30th_le']))?.game, 'jurassic_park_le');
  assert.equal(spikeOf(named(['inconnu']))?.game, undefined);
  assert.equal(spikeOf(named(['guardians', 'aerosmith']))?.game, undefined);
});

test('spike2-vpx est reconnu, sans ROM ni jeu de carte', () => {
  assert.deepEqual(spikeOf(PADSPIKE), { engine: 'spike2vpx', vbs: true });
  assert.equal(scriptFacts(PADSPIKE).usesPinmame, false);
});

test('une mention en commentaire ne compte pas ; une table à ROM ou ordinaire ne change pas', () => {
  const comment = "' Set Controller = CreateObject(\"UnSpike.Controller\")\r\n' LoadVPM \"\", \"PADSPIKE2.vbs\", 1\r\n";
  assert.equal(spikeOf(comment + ROM), undefined);
  assert.equal(scriptFacts(ROM).usesPinmame, true);
  assert.equal(scriptFacts(ROM).spike, undefined);
  assert.equal(spikeOf('Sub T_Init : PlaySound "a" : End Sub'), undefined);
});

test('les dossiers FlexDMD et UltraDMD neutralisés par la préparation ne sont plus réclamés', () => {
  const dmd = 'Set UltraDMD = New PadNoUltra\r\nUltraDMD.SetProjectFolder curDir & "\\Inventee.UltraDMD"';
  assert.equal(scriptFacts(`${TRIBUTE}\r\n${dmd}`).dmdFolder, undefined);
});

// ---------------------------------------------------------------------------

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-unspike-'));
after(() => fs.rmSync(root, { recursive: true, force: true }));

const write = (file: string, content: string | Buffer = '') => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
};

/** Un UnSpike complet et inscrit, dans un dossier à part. */
function engine(name: string): string {
  const dir = path.join(root, name);
  for (const f of ['unspike-vpx.dll', 'unspike-launcher.exe', 'unspike.exe', 'runtime/guest/lib/hwshim.so']) write(path.join(dir, f));
  return path.join(dir, 'unspike-vpx.dll');
}

/** Exécutable PE réduit à son champ Machine. */
function exe(name: string, machine: number): string {
  const head = Buffer.alloc(0x100);
  head.writeUInt16LE(0x5a4d, 0);
  head.writeUInt32LE(0x80, 0x3c);
  head.writeUInt32LE(0x4550, 0x80);
  head.writeUInt16LE(machine, 0x84);
  return write(path.join(root, 'vpx', name), head);
}

const GUARDIANS = SPIKE_CARDS.find((c) => c.game === 'guardians')!;
const EIGHT_GB = 7861174272n;
const card = (name = GUARDIANS.file, size = EIGHT_GB): CardFile => ({ name, size, mtimeNs: 1_700_000_000_000_000_000n });
const FACTS: SpikeFacts = { engine: 'unspike', game: 'guardians' };
const codes = (setup: SpikeSetup, facts = FACTS) => spikeProblems(facts, setup).map((p) => p.code);
const tableDir = path.join(root, 'table');

test('rien à signaler quand moteur, inscription, carte et VPX 64 bits sont là', () => {
  assert.deepEqual(codes({ dll: engine('complet'), tableDir, vpxExe: exe('VPinballX64.exe', 0x8664), cardFiles: () => [card('nom libre.raw')] }), []);
});

test('chaque manque a son constat', () => {
  const dll = engine('manques');
  const setup: SpikeSetup = { dll, tableDir, cardFiles: () => [card()] };
  assert.deepEqual(codes({ ...setup, dll: undefined }), ['spikeNotRegistered']);
  assert.deepEqual(codes({ ...setup, dll: path.join(root, 'parti', 'unspike-vpx.dll') }), ['spikeEngineMissing']);
  assert.deepEqual(codes({ ...setup, vpxExe: exe('VPinballX.exe', 0x14c) }), ['spikeVpx32']);
  assert.deepEqual(codes(setup, { ...FACTS, vbs: true }), ['spikeVbsMissing']);
  assert.deepEqual(codes({ ...setup, cardFiles: () => [] }), ['spikeCardMissing']);
  fs.rmSync(path.join(path.dirname(dll), 'runtime'), { recursive: true });
  assert.deepEqual(codes(setup), ['spikeEngineMissing']);
  assert.deepEqual(codes(setup, { engine: 'spike2vpx' }), []);
});

test('UnSpike.vbs à côté de la table ou dans les scripts de VPX suffit', () => {
  const vpxExe = exe('VPinballX64.exe', 0x8664);
  write(path.join(root, 'vpx', 'scripts', 'UnSpike.vbs'));
  assert.deepEqual(codes({ dll: engine('vbs'), tableDir, vpxExe, cardFiles: () => [card()] }, { ...FACTS, vbs: true }), []);
});

test('la carte : bonne taille, image d’un autre jeu écartée, MD5 en cache lu s’il est à jour', () => {
  const dll = engine('cartes');
  const problems = (files: CardFile[], facts = FACTS) => spikeProblems(facts, { dll, tableDir, cardFiles: () => files });
  assert.equal(problems([card(GUARDIANS.file, 12n)]).length, 1);
  assert.equal(problems([card(SPIKE_CARDS[0]!.file)]).length, 1);
  // Jeu sans carte connue : rien à affirmer.
  assert.deepEqual(problems([], { engine: 'unspike' }), []);

  const file = card('image.raw');
  const cache = (stamp: string, md5: string) => write(path.join(path.dirname(dll), 'config', 'romcache.ini'), Buffer.from(`﻿[md5]\r\nimage.raw=${stamp}|${md5}\r\n`, 'utf16le'));
  cache(cacheStamp(file), '0'.repeat(32));
  assert.deepEqual(problems([file]).map((p) => p.code === 'spikeCardMissing' && p.wrong), [true]);
  cache(cacheStamp(file), GUARDIANS.md5);
  assert.deepEqual(problems([file]), []);
  cache(cacheStamp({ ...file, mtimeNs: 0n }), '0'.repeat(32));
  assert.deepEqual(problems([file]), []);
});

// ---------------------------------------------------------------------------

function diagnosed(name: string, vbs: string, unspike: DoctorContext['unspike']): string[] {
  const tablesDir = path.join(root, `tables-${name}`);
  write(path.join(tablesDir, name, `${name}.vpx`));
  const [entry] = scanTables(tablesDir);
  return diagnose(entry!, { tablesDir, script: scriptFacts(vbs), logsDir: path.join(root, 'logs'), unspike }).map((f) => f.code);
}

test('le médecin : pas de fausse ROM, les manques d’UnSpike, rien pour spike2-vpx', () => {
  const unknown = diagnosed('remplacee', REMPLACEE, {});
  assert.ok(unknown.includes('spikeNotRegistered') && unknown.includes('spikeVbsMissing'), unknown.join(' '));
  for (const found of [unknown, diagnosed('tribute', TRIBUTE, {}), diagnosed('pad', PADSPIKE, {})]) assert.deepEqual(found.filter((c) => c.startsWith('rom')), []);
  assert.deepEqual(diagnosed('pad2', PADSPIKE, {}).filter((c) => c.startsWith('spike')), []);
  assert.deepEqual(diagnosed('rom', ROM, {}).filter((c) => c.startsWith('spike')), []);
  assert.ok(diagnosed('rom2', ROM, {}).includes('romMissing'));
});

test('avant la partie : un message dit ce qui manque', () => {
  const { spikeRefusal } = require(path.join(REPO_ROOT, 'app', 'dist', 'unspike.js'));
  const folder = path.join(root, 'tables-refus', 'Refus');
  write(path.join(folder, 'Refus.vpx'));
  write(path.join(folder, 'Refus.vbs'), TRIBUTE);
  const [entry] = scanTables(path.dirname(folder));
  const refusal = spikeRefusal(entry, path.join(root, 'data'), 'absent.exe', path.join(root, 'parti', 'unspike-vpx.dll'));
  assert.equal(refusal.lines.length, 2);
  assert.match(refusal.lines[0], /unspike-vpx\.dll/);
  // Dernier recours : un VPX qui ne crée pas UnSpike.Controller est refusé avant tout le reste, avec sa version.
  const on109 = spikeRefusal(entry, path.join(root, 'data'), 'absent.exe', path.join(root, 'parti', 'unspike-vpx.dll'), '10.9.0-7328');
  assert.match(on109.title, /UnSpike ne démarre pas avec VPX 10\.9\.0-7328/);
  assert.match(on109.lines[0], /UnSpike\.Controller/);
  const on108 = spikeRefusal(entry, path.join(root, 'data'), 'absent.exe', path.join(root, 'parti', 'unspike-vpx.dll'), '10.8.1-5436');
  assert.deepEqual(on108.lines, refusal.lines, 'en 10.8.1 : seulement les vrais manques');
});
