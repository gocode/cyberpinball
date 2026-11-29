// VPX classique géré par Cyber Pinball (vpx-gere.ts du cœur, app/src/vpx-gere.ts) : la copie de la série (10.7, 10.6)
// et de l'architecture de l'exécutable d'origine, le registre complété sans écraser, les scripts, le VPReg.stg recopié,
// la migration des anciennes entrées faite une seule fois.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import { writeCompoundFile } from '../cfbwrite';
import { readOtherVpx, writeOtherVpx } from '../autres-vpx';
import { readVpRegStorages } from '../vpreg';
import {
  MANAGED_MIGRATION_FILE,
  MANAGED_VPX,
  completeMusic,
  completeScripts,
  copyVpRegStorages,
  managedVpxFor,
  managedVpxId,
  peArchitecture,
  readManagedMigration,
  vp10PlayerPlan,
  vpxArchitecture,
  type RegistryValues,
} from '../vpx-gere';

const OWN = '10.8.1-5436';
const NOW = Date.now();
const HOUR = 3_600_000;

function temp(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-vpx-gere-'));
}

function write(file: string, data: string | Buffer, mtime?: number): string {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
  if (mtime) fs.utimesSync(file, new Date(mtime), new Date(mtime));
  return file;
}

/** En-tête PE minimal : MZ, adresse de l'en-tête PE, signature, champ Machine. */
function peHead(machine: number): Buffer {
  const head = Buffer.alloc(0x200);
  head.writeUInt16LE(0x5a4d, 0);
  head.writeUInt32LE(0x80, 0x3c);
  head.writeUInt32LE(0x00004550, 0x80);
  head.writeUInt16LE(machine, 0x84);
  return head;
}

const value = (text: string) => Buffer.from(text, 'utf16le');

test('architecture : lue dans l’en-tête PE, à défaut dans le nom de l’exécutable', () => {
  assert.equal(peArchitecture(peHead(0x8664)), 'x64');
  assert.equal(peArchitecture(peHead(0x014c)), 'x86');
  assert.equal(peArchitecture(peHead(0x01c4)), undefined);
  assert.equal(peArchitecture(Buffer.from('pas un exécutable')), undefined);
  const dir = temp();
  // L'en-tête l'emporte sur le nom : un VPinballX64.exe 32 bits (jamais vu, mais l'en-tête dit vrai).
  assert.equal(vpxArchitecture(write(path.join(dir, 'a', 'VPinballX64.exe'), peHead(0x014c))), 'x86');
  assert.equal(vpxArchitecture(write(path.join(dir, 'b', 'VPinballX.exe'), peHead(0x8664))), 'x64');
  // Illisible ou absent : le nom.
  assert.equal(vpxArchitecture(write(path.join(dir, 'c', 'VPinballX64.exe'), 'x')), 'x64');
  assert.equal(vpxArchitecture(path.join(dir, 'absent', 'VPinballX.exe')), 'x86');
  fs.rmSync(dir, { recursive: true });
});

test('copie gérée : même série, même architecture ; 10.6 n’existe qu’en 32 bits ; rien pour la série de notre VPX', () => {
  assert.equal(managedVpxFor('10.7.3.1082', 'x64', OWN)?.version, '10.7.4-x64');
  assert.equal(managedVpxFor('10.7.2.0', 'x86', OWN)?.version, '10.7.4-x86');
  assert.equal(managedVpxFor('10.6.1.3', 'x86', OWN)?.version, '10.6.2-x86');
  assert.equal(managedVpxFor('10.6.1.3', 'x64', OWN)?.version, '10.6.2-x86', '10.6 en 64 bits : repli sur la seule copie, le médecin dit ce qui manque');
  assert.equal(managedVpxFor('10.8.0.2058', 'x64', OWN), undefined, 'la série de notre VPX se joue avec lui');
  assert.equal(managedVpxFor('10.5.0', 'x86', OWN), undefined, 'série que Cyber Pinball ne gère pas');
  assert.equal(managedVpxFor(undefined, 'x64', OWN), undefined);
  assert.equal(managedVpxId(MANAGED_VPX[0]!), 'vpx-10.7.4-x64');
});

test('manifeste : chaque copie gérée y est décrite, à la demande, sans les tables d’essai', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'packages', 'installer', 'components.json'), 'utf8')) as { components: Record<string, unknown>[] };
  const entries = manifest.components.filter((c) => c.id === 'vpx-classique');
  assert.deepEqual(entries.map((c) => c.version).sort(), MANAGED_VPX.map((m) => m.version).sort());
  for (const m of MANAGED_VPX) {
    const c = entries.find((e) => e.version === m.version)!;
    assert.equal(c.distribution, 'on-demand', 'jamais installée d’office');
    assert.equal(c.executable, m.exe);
    assert.equal(c.platform, m.arch === 'x64' ? 'windows-x64' : 'windows-x86');
    assert.match(String(c.sha256), /^[0-9a-f]{64}$/);
    assert.ok(Number(c.size) > 1_000_000);
    assert.ok((c.exclude as string[]).some((x) => x.toLowerCase() === 'tables'), 'les tables d’essai ne sont pas installées');
    assert.equal(c.installDir, 'emulators/vpx');
  }
});

test('registre : les valeurs absentes seulement ; l’écran de jeu corrigé seulement quand il n’existe plus', () => {
  const wanted = { Display: 1, FullScreen: 1, Width: 1080, Height: 1920 };
  // Rien dans le registre : tout s'écrit.
  assert.deepEqual(vp10PlayerPlan({}, wanted, 2), { add: wanted, fix: [] });
  // Valeurs du joueur : jamais écrasées, même différentes de celles de Cyber Pinball.
  const mine: RegistryValues = { Display: 0, FullScreen: 0, Width: 1024, Height: 768, Sync: 1 };
  assert.deepEqual(vp10PlayerPlan(mine, wanted, 2), { add: {}, fix: [] });
  // Seule une valeur absente est ajoutée (noms sans égard à la casse).
  assert.deepEqual(vp10PlayerPlan({ display: 1, fullscreen: 1 }, wanted, 2), { add: { Width: 1080, Height: 1920 }, fix: [] });
  // L'écran de jeu qui n'existe plus est ramené à celui de Cyber Pinball ; un écran présent reste.
  assert.deepEqual(vp10PlayerPlan({ Display: 3, FullScreen: 1, Width: 1, Height: 1 }, wanted, 2), { add: {}, fix: [{ name: 'Display', from: 3, to: 1 }] });
  assert.deepEqual(vp10PlayerPlan({ Display: 1, FullScreen: 1, Width: 1, Height: 1 }, wanted, 2), { add: {}, fix: [] });
  // Sans écran connu pour Cyber Pinball, rien ne se corrige.
  assert.deepEqual(vp10PlayerPlan({ Display: 3 }, {}, 2), { add: {}, fix: [] });
});

test('scripts : les .vbs de l’origine qui manquent ou sont plus récents sont recopiés, les nôtres plus récents restent', () => {
  const dir = temp();
  const origin = path.join(dir, 'origine');
  const own = path.join(dir, 'copie');
  write(path.join(origin, 'Scripts', 'core.vbs'), 'core origine', NOW - HOUR);
  write(path.join(origin, 'Scripts', 'rare.vbs'), 'rare origine', NOW - HOUR);
  write(path.join(origin, 'Scripts', 'neuf.vbs'), 'neuf origine', NOW - HOUR);
  write(path.join(origin, 'Scripts', 'lisez.txt'), 'pas un script', NOW - HOUR);
  write(path.join(own, 'scripts', 'core.vbs'), 'core à nous, plus récent', NOW);
  write(path.join(own, 'scripts', 'neuf.vbs'), 'neuf ancien', NOW - 10 * HOUR);
  const copied = completeScripts(origin, own).sort();
  assert.deepEqual(copied, ['neuf.vbs', 'rare.vbs']);
  assert.equal(fs.readFileSync(path.join(own, 'scripts', 'core.vbs'), 'utf8'), 'core à nous, plus récent');
  assert.equal(fs.readFileSync(path.join(own, 'scripts', 'neuf.vbs'), 'utf8'), 'neuf origine');
  assert.ok(!fs.existsSync(path.join(own, 'scripts', 'lisez.txt')));
  // Une seconde passe ne recopie plus rien.
  assert.deepEqual(completeScripts(origin, own), []);
  // Origine sans dossier de scripts : rien.
  assert.deepEqual(completeScripts(path.join(dir, 'vide'), own), []);
  fs.rmSync(dir, { recursive: true });
});

test('musiques : le dossier Music de l’origine complète celui de la copie (sous-dossiers compris), sans rien remplacer', () => {
  // PinCab, 29/11/2026 : Halloween sans sa musique de fond (VPX 10.7 la lit dans <dossier de l'exe>\Music).
  const dir = temp();
  const origin = path.join(dir, 'origine');
  const own = path.join(dir, 'copie');
  write(path.join(origin, 'Music', 'Halloween', 'theme.mp3'), 'thème');
  write(path.join(origin, 'Music', 'intro.ogg'), 'intro origine');
  write(path.join(own, 'music', 'INTRO.ogg'), 'intro à nous');
  assert.deepEqual(completeMusic(origin, own).sort(), ['Halloween/theme.mp3']);
  assert.equal(fs.readFileSync(path.join(own, 'music', 'Halloween', 'theme.mp3'), 'utf8'), 'thème');
  assert.equal(fs.readFileSync(path.join(own, 'music', 'INTRO.ogg'), 'utf8'), 'intro à nous');
  assert.deepEqual(completeMusic(origin, own), [], 'une seconde passe ne reprend rien');
  // Copie sans dossier Music : il est créé ; origine sans Music : rien.
  const bare = path.join(dir, 'nue');
  assert.deepEqual(completeMusic(origin, bare).sort(), ['Halloween/theme.mp3', 'intro.ogg']);
  assert.ok(fs.existsSync(path.join(bare, 'Music', 'intro.ogg')));
  assert.deepEqual(completeMusic(path.join(dir, 'vide'), own), []);
  fs.rmSync(dir, { recursive: true });
});

const SCRIPT = ['Const cGameName = "gnr_300"', 'LoadVPM "01560000", "DE.VBS", 3.26', 'Sub Table1_Init : Controller.GameName = cGameName : SaveValue cGameName, "Balls", 3 : End Sub', ''].join('\r\n');

function originVpReg(dir: string): string {
  return write(
    path.join(dir, 'origine', 'User', 'VPReg.stg'),
    writeCompoundFile({
      storages: [
        { name: 'gnr_300', modified: NOW - HOUR, streams: [{ name: 'Balls', data: value('5') }, { name: 'HighScore1', data: value('120000') }] },
        { name: 'TheGoonies', modified: NOW - HOUR, streams: [{ name: 'HighScore1', data: value('9000') }] },
      ],
    }),
  );
}

test('VPReg.stg : les stockages du script recopiés dans celui de la copie, l’ancien gardé, jamais ceux des autres tables', () => {
  const dir = temp();
  originVpReg(dir);
  const target = write(path.join(dir, 'copie', 'User', 'VPReg.stg'), writeCompoundFile({ storages: [{ name: 'gnr_300', streams: [{ name: 'Balls', data: value('3') }] }, { name: 'Autre', streams: [{ name: 'X', data: value('1') }] }] }), NOW - 5 * HOUR);
  const lines: string[] = [];
  const taken = copyVpRegStorages(path.join(dir, 'origine'), path.join(dir, 'copie'), SCRIPT, (l) => lines.push(l), 'Guns N Roses');
  assert.deepEqual(taken, ['gnr_300']);
  const names = readVpRegStorages(target)!.map((s) => s.name).sort();
  assert.deepEqual(names, ['Autre', 'gnr_300'], 'notre autre stockage reste, TheGoonies n’est pas repris');
  assert.ok(fs.existsSync(target + '.avant-reprise'), 'l’ancien fichier est gardé');
  assert.equal(lines.length, 1);
  // Une seconde passe : la copie est maintenant la plus récente, rien ne bouge.
  assert.deepEqual(copyVpRegStorages(path.join(dir, 'origine'), path.join(dir, 'copie'), SCRIPT, (l) => lines.push(l), 'Guns N Roses'), []);
  // Sans VPReg.stg à la copie : créé.
  const fresh = path.join(dir, 'neuve');
  assert.deepEqual(copyVpRegStorages(path.join(dir, 'origine'), fresh, SCRIPT, () => undefined, 'Guns N Roses'), ['gnr_300']);
  assert.ok(fs.existsSync(path.join(fresh, 'User', 'VPReg.stg')));
  assert.ok(!fs.existsSync(path.join(fresh, 'User', 'VPReg.stg.avant-reprise')));
  fs.rmSync(dir, { recursive: true });
});

// ---------------------------------------------------------------------------
// Migration (app/src/vpx-gere.ts)

interface Gere {
  migrateToManagedVpx(host: unknown, tables: { file: string; infoFile: string; info: { [key: string]: unknown } }[]): Promise<number>;
}
const gere = require(path.join(REPO_ROOT, 'app', 'dist', 'vpx-gere.js')) as Gere;

function migrationSetup() {
  const dir = temp();
  const root = path.join(dir, 'CyberPinball');
  const dataDir = path.join(root, 'data');
  // La copie 10.7.4 x64 est déjà là (fichier d'essai) : aucun téléchargement.
  write(path.join(root, 'emulators', 'vpx', '10.7.4-x64', 'VPinballX64.exe'), 'exe');
  // L'installation d'origine : son VPX 10.7.3, ses scripts, son VPReg.stg.
  const originExe = write(path.join(dir, 'PinUPSystem', 'VisualPinball', 'VPinballX64.exe'), 'exe origine');
  write(path.join(dir, 'PinUPSystem', 'VisualPinball', 'Scripts', 'rare.vbs'), 'rare', NOW - HOUR);
  const origin = path.join(dir, 'PinUPSystem', 'VisualPinball');
  write(path.join(origin, 'User', 'VPReg.stg'), writeCompoundFile({ storages: [{ name: 'gnr_300', modified: NOW - HOUR, streams: [{ name: 'Balls', data: value('5') }] }] }));
  const folder = path.join(dir, 'tables', 'Guns N Roses');
  const file = write(path.join(folder, 'Guns N Roses.vpx'), 'vpx');
  write(path.join(folder, 'Guns N Roses.vbs'), SCRIPT);
  const infoFile = write(path.join(folder, 'Guns N Roses.info'), JSON.stringify({ CyberPinball: { vpx: 'vpx-10.7.3-1082' } }));
  fs.mkdirSync(dataDir, { recursive: true });
  writeOtherVpx(dataDir, [{ id: 'vpx-10.7.3-1082', exe: originExe, version: '10.7.3.1082' }]);
  const registry: Record<string, RegistryValues> = { 'HKCU\\Software\\Visual Pinball\\VP10\\Player': { Width: 1024 } };
  const writes: string[] = [];
  const lines: string[] = [];
  const host = {
    root,
    dataDir,
    ownVersion: OWN,
    log: (line: string) => lines.push(line),
    playfield: () => ({ index: 1, width: 1080, height: 1920 }),
    displayCount: () => 2,
    registry: {
      read: (key: string) => ({ ...registry[key] }),
      write: (key: string, name: string, v: number) => {
        (registry[key] ??= {})[name] = v;
        writes.push(name);
      },
    },
  };
  const tables = [{ file, infoFile, info: JSON.parse(fs.readFileSync(infoFile, 'utf8')) as { [key: string]: unknown } }];
  return { dir, root, dataDir, host, tables, infoFile, originExe, registry, writes, lines };
}

test('migration : l’entrée d’une autre installation passe sur la copie gérée, ses tables, son VPReg.stg et ses scripts avec elle', async () => {
  const s = migrationSetup();
  assert.equal(await gere.migrateToManagedVpx(s.host, s.tables), 1);
  // La liste : l'entrée d'origine remplacée par la copie gérée, dans le dossier de Cyber Pinball.
  const list = readOtherVpx(s.dataDir);
  assert.equal(list.length, 1);
  assert.equal(list[0]!.id, 'vpx-10.7.4-x64');
  assert.equal(list[0]!.managed, true);
  assert.ok(list[0]!.exe.startsWith(s.root), 'jamais l’exécutable d’une autre installation');
  // La table : son .info pointe la copie.
  assert.equal((JSON.parse(fs.readFileSync(s.infoFile, 'utf8')) as { CyberPinball: { vpx: string } }).CyberPinball.vpx, 'vpx-10.7.4-x64');
  // Le VPReg.stg et les scripts de la copie.
  const copy = path.dirname(list[0]!.exe);
  assert.deepEqual(readVpRegStorages(path.join(copy, 'User', 'VPReg.stg'))!.map((x) => x.name), ['gnr_300']);
  assert.ok(fs.existsSync(path.join(copy, 'scripts', 'rare.vbs')));
  // Le registre : seules les valeurs absentes écrites, Width du joueur gardé.
  assert.deepEqual(s.writes.sort(), ['Display', 'FullScreen', 'Height']);
  assert.equal(s.registry['HKCU\\Software\\Visual Pinball\\VP10\\Player']!.Width, 1024);
  // L'état note la migration.
  assert.deepEqual(readManagedMigration(s.dataDir).done, { 'vpx-10.7.3-1082': 'vpx-10.7.4-x64' });
  assert.ok(fs.existsSync(path.join(s.dataDir, MANAGED_MIGRATION_FILE)));
  fs.rmSync(s.dir, { recursive: true });
});

test('migration : une seule fois, même si l’entrée d’origine revient dans la liste', async () => {
  const s = migrationSetup();
  assert.equal(await gere.migrateToManagedVpx(s.host, s.tables), 1);
  const writesAfterFirst = s.writes.length;
  // Le joueur ajoute de nouveau le VPX de l'autre installation : il reste tel quel, aucune table n'y est reprise.
  const list = readOtherVpx(s.dataDir);
  writeOtherVpx(s.dataDir, [...list, { id: 'vpx-10.7.3-1082', exe: s.originExe, version: '10.7.3.1082' }]);
  assert.equal(await gere.migrateToManagedVpx(s.host, s.tables), 0);
  assert.equal(readOtherVpx(s.dataDir).filter((v) => v.id === 'vpx-10.7.3-1082').length, 1);
  assert.equal(s.writes.length, writesAfterFirst, 'le registre n’est pas réécrit');
  fs.rmSync(s.dir, { recursive: true });
});
