// Autres versions de VPX (autres-vpx.ts) : un VPX déjà installé sur le PC (10.8.0…), choisi table par table.
// Invariants : la liste n'accepte qu'un exécutable de VPX 10 d'une autre série
// que celle de Cyber Pinball, et une table n'est jamais jouée avec un VPX de la même série (10.8.0 pour notre 10.8.1) ; le choix d'une table vit dans son .info sans toucher au reste ; un choix dont le
// VPX a été retiré ne compte plus ; la base de Popper dit avec quel exécutable chaque table était jouée (dossier
// de l'émulateur, ALTEXE), sans rien deviner d'un ALTEXE propre au script de lancement ; une partie avec un autre
// VPX ne prépare rien de ce qui est propre au VPX de Cyber Pinball et n'écrit jamais dans le dossier de l'autre.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import {
  addOtherVpx,
  checkOtherVpx,
  matchOtherVpx,
  otherVpxEndLine,
  otherVpxFor,
  otherVpxLabel,
  otherVpxRefusal,
  ownVpxReplaces,
  popperGameExe,
  readOtherVpx,
  removeOtherVpx,
  repairReplacedOtherVpx,
  replaceVpxChoice,
  vpxSharedInfo,
  sameVpxVersion,
  vpxChoiceOf,
  withVpxChoice,
  writeOtherVpx,
  type OtherVpx,
} from '../autres-vpx';
import { programsDuringGame } from '../coexistence';
import { setLanguage } from '../i18n';
import { findInstallation, listInstallationTables, POPPER_EMULATOR_COLUMNS, POPPER_GAME_COLUMNS, popperScriptExe } from '../installation';
import { NEWS } from '../news';
import { peFileVersion } from '../vc-runtime';
import { frontendSource } from './frontend-source';
import { REPO_ROOT } from './i18n-scan';

/** Le plus petit exécutable Windows (PE32+) qui porte une version de fichier, comme celle de VPinballX64.exe. */
function fakeExe(version: string): Buffer {
  const buf = Buffer.alloc(0x400);
  buf.write('MZ', 0, 'latin1');
  buf.writeUInt32LE(0x80, 0x3c);
  buf.write('PE\0\0', 0x80, 'latin1');
  buf.writeUInt16LE(1, 0x80 + 6); // une section
  buf.writeUInt16LE(0xf0, 0x80 + 20); // en-tête optionnel PE32+
  const opt = 0x98;
  buf.writeUInt16LE(0x20b, opt);
  buf.writeUInt32LE(16, opt + 112 - 4);
  const section = opt + 0xf0;
  buf.write('.rsrc', section, 'latin1');
  buf.writeUInt32LE(0x100, section + 8);
  buf.writeUInt32LE(0x1000, section + 12);
  buf.writeUInt32LE(0x100, section + 16);
  buf.writeUInt32LE(0x200, section + 20);
  const [a, b, c, d] = version.split('.').map(Number) as [number, number, number, number];
  Buffer.from([0xbd, 0x04, 0xef, 0xfe]).copy(buf, 0x200);
  buf.writeUInt32LE(((a << 16) | b) >>> 0, 0x208);
  buf.writeUInt32LE(((c << 16) | d) >>> 0, 0x20c);
  return buf;
}

function write(file: string, data: string | Buffer = 'x'): string {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
  return file;
}

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cp-autres-vpx-'));

test('le faux exécutable porte bien sa version (comme VPinballX64.exe 10.8.0.2051)', () => {
  assert.equal(peFileVersion(fakeExe('10.8.0.2051')), '10.8.0.2051');
});

test('un autre VPX : un exécutable de VPX 10, d’une autre série que celle de Cyber Pinball', () => {
  const dir = tmp();
  const exe = write(path.join(dir, 'VPinballX64.exe'), fakeExe('10.7.4.1'));
  assert.deepEqual(checkOtherVpx(exe, '10.8.1-5436'), { ok: true, version: '10.7.4.1' });
  // La même série (10.8.0 pour notre 10.8.1) : le nôtre lit les mêmes tables (décision du 29/11/2026).
  const series = write(path.join(dir, 'popper', 'VPinballX64.exe'), fakeExe('10.8.0.2058'));
  assert.equal(checkOtherVpx(series, '10.8.1-5436').ok, false);
  assert.equal(checkOtherVpx(series, undefined).ok, true, 'VPX de Cyber Pinball absent : rien à comparer');
  // La même version que celle de Cyber Pinball : la table n'y perdrait que ses fonctions.
  const same = write(path.join(dir, 'copie', 'VPinballX_BGFX64.exe'), fakeExe('10.8.1.5436'));
  assert.equal(checkOtherVpx(same, '10.8.1-5436').ok, false);
  // Pas l'exécutable de VPX, ou pas VPX 10.
  assert.equal(checkOtherVpx(write(path.join(dir, 'PinUpMenu.exe'), fakeExe('10.8.0.1')), undefined).ok, false);
  assert.equal(checkOtherVpx(write(path.join(dir, 'VPinball995.exe'), fakeExe('9.9.5.0')), undefined).ok, false);
  assert.equal(checkOtherVpx(write(path.join(dir, 'VPinballX_vide.exe'), 'pas un exécutable'), undefined).ok, false);
  assert.equal(checkOtherVpx(path.join(dir, 'VPinballX_absent.exe'), undefined).ok, false);
});

test('versions : celle du fichier et celle du manifeste se comparent', () => {
  assert.ok(sameVpxVersion('10.8.1.5436', '10.8.1-5436'));
  assert.ok(!sameVpxVersion('10.8.0.2051', '10.8.1-5436'));
  assert.ok(!sameVpxVersion('10.8.1.5436', '10.8.1-5437'));
  assert.equal(otherVpxLabel({ version: '10.8.0.2051' }), 'VPX 10.8.0');
});

test('la liste : un exécutable n’y est qu’une fois, chaque entrée a un identifiant stable', () => {
  const dir = tmp();
  let { list, id } = addOtherVpx([], 'C:\\vPinball\\VisualPinball\\VPinballX64.exe', '10.8.0.2051');
  assert.equal(id, 'vpx-10.8.0-2051');
  ({ list, id } = addOtherVpx(list, 'c:\\vpinball\\visualpinball\\vpinballx64.exe', '10.8.0.2051'));
  assert.equal(list.length, 1);
  assert.equal(id, 'vpx-10.8.0-2051');
  ({ list, id } = addOtherVpx(list, 'D:\\Autre\\VPinballX64.exe', '10.8.0.2051'));
  assert.equal(id, 'vpx-10.8.0-2051-2');
  writeOtherVpx(dir, list);
  assert.deepEqual(readOtherVpx(dir), list);
  assert.deepEqual(readOtherVpx(dir).map((v) => v.id), ['vpx-10.8.0-2051', 'vpx-10.8.0-2051-2']);
  assert.deepEqual(removeOtherVpx(list, 'vpx-10.8.0-2051').map((v) => v.id), ['vpx-10.8.0-2051-2']);
  // Un fichier abîmé : liste vide, jamais d'exception (la borne joue avec son VPX).
  fs.writeFileSync(path.join(dir, 'autres-vpx.json'), '{ abîmé');
  assert.deepEqual(readOtherVpx(dir), []);
  fs.writeFileSync(path.join(dir, 'autres-vpx.json'), JSON.stringify({ versions: [{ id: 'x' }, { id: 'y', exe: 'C:\\a\\VPinballX.exe', version: '10.7.4.1' }] }));
  assert.deepEqual(readOtherVpx(dir).map((v) => v.id), ['y']);
});

test('le choix d’une table : dans son .info, sans toucher au reste ; un VPX retiré ne compte plus', () => {
  const list: OtherVpx[] = [{ id: 'vpx-10.8.0-2051', exe: 'C:\\vPinball\\VisualPinball\\VPinballX64.exe', version: '10.8.0.2051' }];
  const info = { Info: { Title: 'T' }, User: { Favorite: true }, CyberPinball: { source: { kind: 'catalog' } } };
  const chosen = withVpxChoice(info, 'vpx-10.8.0-2051');
  assert.equal(vpxChoiceOf(chosen), 'vpx-10.8.0-2051');
  assert.deepEqual(chosen.CyberPinball, { source: { kind: 'catalog' }, vpx: 'vpx-10.8.0-2051' });
  assert.deepEqual(chosen.User, { Favorite: true });
  assert.equal(otherVpxFor(chosen, list)?.exe, list[0]!.exe);
  assert.equal(otherVpxFor(chosen, []), undefined);
  const back = withVpxChoice(chosen, undefined);
  assert.equal(vpxChoiceOf(back), undefined);
  assert.deepEqual(back.CyberPinball, { source: { kind: 'catalog' } });
  // Rien d'autre dans CyberPinball : la section disparaît.
  assert.equal('CyberPinball' in withVpxChoice(withVpxChoice({ Info: {} }, 'x'), undefined), false);
});

test('l’exécutable d’une autre installation retrouve son VPX dans la liste : le même fichier, sinon la même version', () => {
  const list: OtherVpx[] = [{ id: 'a', exe: 'D:\\Copie\\VPinballX64.exe', version: '10.8.0.2051' }];
  assert.equal(matchOtherVpx(list, 'd:\\copie\\vpinballx64.exe', undefined)?.id, 'a');
  assert.equal(matchOtherVpx(list, 'C:\\vPinball\\VisualPinball\\VPinballX_GL64.exe', '10.8.0.2051')?.id, 'a');
  assert.equal(matchOtherVpx(list, 'C:\\vPinball\\VisualPinball\\VPinballX64.exe', '10.8.1.5436'), undefined);
});

// Rapport du 28/11/2026 (borne d'un joueur) : les tables reprises de PinUP Popper se jouaient avec le VPX 10.8.0 de
// Popper, déclaré dans Autres versions de VPX, et quittaient dès Start. Décision du 29/11/2026 : même série que le
// VPX de Cyber Pinball, c'est le nôtre, sans rien proposer ; jamais le VPX d'une autre installation de cette série.
test('même série que le VPX de Cyber Pinball : jamais proposé, jamais lu, jamais rapproché', () => {
  const own = '10.8.1-5436';
  assert.ok(ownVpxReplaces('10.8.0.2058', own));
  assert.ok(ownVpxReplaces('10.8.1.5436', own));
  assert.ok(!ownVpxReplaces('10.7.4.0', own));
  assert.ok(!ownVpxReplaces('10.6.0.0', own));
  assert.ok(!ownVpxReplaces('10.8.0.2058', undefined), 'VPX de Cyber Pinball absent : rien n’est remplacé');
  // Une préversion 10.9 numérotée 10.8.1.6012 ouvre des tables que le nôtre n'ouvre pas : gardée.
  assert.ok(!ownVpxReplaces('10.8.1.6012', own));
  const popper = 'C:\\vPinball\\VisualPinball\\VPinballX64.exe';
  const list: OtherVpx[] = [
    { id: 'vpx-10.8.0-2058', exe: popper, version: '10.8.0.2058' },
    { id: 'vpx-10.7.4-0', exe: 'C:\\vPinball\\VisualPinball\\VPinballX107_64bit.exe', version: '10.7.4.0' },
  ];
  // Rapprochement de l'installation d'origine : la table de l'émulateur 10.8.0 garde le VPX de Cyber Pinball.
  assert.equal(matchOtherVpx(list, popper, '10.8.0.2058', own), undefined);
  assert.equal(matchOtherVpx(list, 'D:\\Autre\\VPinballX64.exe', '10.8.0.2058', own), undefined);
  assert.equal(matchOtherVpx(list, list[1]!.exe, '10.7.4.0', own)?.id, 'vpx-10.7.4-0');
  // La liste lue pour jouer, la fiche et le plan : sans la 10.8.0.
  const dir = tmp();
  writeOtherVpx(dir, list);
  assert.deepEqual(readOtherVpx(dir, own).map((v) => v.id), ['vpx-10.7.4-0']);
  assert.deepEqual(readOtherVpx(dir).map((v) => v.id), ['vpx-10.8.0-2058', 'vpx-10.7.4-0']);
  // Une table qui l'avait choisie se joue avec le nôtre.
  assert.equal(otherVpxFor(withVpxChoice({}, 'vpx-10.8.0-2058'), readOtherVpx(dir, own)), undefined);
  // Le plan d'installation et le menu passent la version du nôtre.
  const menu = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'autres-vpx-menu.ts'), 'utf8');
  assert.match(menu, /matchOtherVpx\(others, exe, versionOf\(exe\), ownVersion\)/);
  assert.match(menu, /readOtherVpx\(host\.dataDir\(\), host\.ownVersion\(\)\)/);
});

test('réparation : les tables déjà installées avec un autre VPX 10.8.x repassent sur celui de Cyber Pinball', () => {
  const dir = tmp();
  const own = '10.8.1-5436';
  writeOtherVpx(dir, [
    { id: 'vpx-10.8.0-2058', exe: 'C:\\vPinball\\VisualPinball\\VPinballX64.exe', version: '10.8.0.2058' },
    { id: 'vpx-10.7.4-0', exe: 'C:\\vPinball\\VisualPinball\\VPinballX107_64bit.exe', version: '10.7.4.0' },
  ]);
  const table = (name: string, vpx: string | undefined) => {
    const infoFile = path.join(dir, 'Tables', name, `${name}.info`);
    const info = withVpxChoice({ Info: { Title: name }, User: { StartCount: 3 } }, vpx);
    write(infoFile, JSON.stringify(info));
    return { file: path.join(dir, 'Tables', name, `${name}.vpx`), infoFile, info };
  };
  const tables = [
    table('Apollo', 'vpx-10.8.0-2058'),
    table('Indiana', 'vpx-10.7.4-0'),
    table('Ancien', 'vpx-10.8.0-2051'), // VPX déjà retiré de la liste : son identifiant dit sa version
    table('Maison', undefined),
  ];
  const lines: string[] = [];
  assert.equal(repairReplacedOtherVpx(dir, own, tables, (l) => lines.push(l)), 2);
  const choice = (i: number) => vpxChoiceOf(JSON.parse(fs.readFileSync(tables[i]!.infoFile, 'utf8')) as Record<string, unknown>);
  assert.equal(choice(0), undefined);
  assert.equal(choice(1), 'vpx-10.7.4-0', 'une autre série garde son VPX');
  assert.equal(choice(2), undefined);
  assert.equal(choice(3), undefined);
  // Le reste du .info est gardé.
  assert.deepEqual(JSON.parse(fs.readFileSync(tables[0]!.infoFile, 'utf8')).User, { StartCount: 3 });
  // La liste ne garde que la 10.7 ; chaque réparation a sa ligne au journal.
  assert.deepEqual(readOtherVpx(dir).map((v) => v.id), ['vpx-10.7.4-0']);
  assert.equal(lines.length, 4);
  assert.match(lines.join('\n'), /Apollo\.vpx : jouée avec VPX 10\.8\.1 de Cyber Pinball au lieu de VPX 10\.8\.0/);
  assert.match(lines.at(-1)!, /2 tables de la même série repassées sur VPX 10\.8\.1 de Cyber Pinball/, 'le total, en dernier');
  // Une seconde fois : rien à faire, rien au journal, la table 10.7 toujours avec son VPX.
  const again = tables.map((x) => ({ ...x, info: JSON.parse(fs.readFileSync(x.infoFile, 'utf8')) as Record<string, unknown> }));
  const quiet: string[] = [];
  assert.equal(repairReplacedOtherVpx(dir, own, again, (l) => quiet.push(l)), 0);
  assert.deepEqual(quiet, []);
  assert.equal(choice(1), 'vpx-10.7.4-0');
  // VPX de Cyber Pinball absent : rien n'est touché.
  assert.equal(repairReplacedOtherVpx(dir, undefined, tables, () => {}), 0);
});

test('fin d’une partie avec un autre VPX : la cause au journal', () => {
  const v = { exe: 'C:\\vPinball\\VisualPinball\\VPinballX107_64bit.exe', version: '10.7.4.0' };
  const base = { ok: true, exitCode: 0, seconds: 14.2, loadSeconds: 8.4, stopAsked: false, exitButton: false };
  assert.match(otherVpxEndLine(v, base), /VPX 10\.7\.4 .*fin après 14 s de jeu, chargement 8 s ; cause : VPX s’est fermé de lui-même, code 0\./);
  assert.match(otherVpxEndLine(v, { ...base, stopAsked: true, exitButton: true }), /cause : Exit de la borne/);
  assert.match(otherVpxEndLine(v, { ...base, stopAsked: true }), /cause : arrêt demandé par Cyber Pinball/);
  assert.match(otherVpxEndLine(v, { ...base, ok: false, failure: 'crash', exitCode: 0xc0000005 }), /échec « crash ».*code -?\d+ \(0xC0000005/);
  assert.match(otherVpxEndLine(v, { ...base, exitCode: null, logWritten: false }), /sans code, aucun journal écrit par VPX/);
  // Branché dans la partie : après game.done, pour un autre VPX seulement, avec Exit de la borne.
  const src = frontendSource();
  assert.match(src, /if \(otherVpx\) console\.log\(otherVpxEndLine\(otherVpx, \{ \.\.\.result, stopAsked: gameStopAsked, exitButton: otherExitPressed \}\)\);/);
  assert.match(src, /otherExitPressed = true; game\.stop\(\);/);
  // Réparation au démarrage, et la liste lue sans les VPX remplacés partout où elle sert à jouer.
  assert.match(src, /repairReplacedOtherVpx\(loc\.dataDir, install\?\.version, tables,/);
  assert.doesNotMatch(src, /readOtherVpx\(loc\.dataDir\)/);
});

test('PinUP Popper : l’exécutable de chaque table d’après son émulateur et son ALTEXE, rien de deviné', () => {
  const root = tmp();
  const vp = path.join(root, 'vPinball');
  const vpx = path.join(vp, 'VisualPinball');
  const old = path.join(vp, 'VisualPinball107');
  const tables = path.join(vpx, 'Tables');
  write(path.join(vpx, 'VPinballX64.exe'), fakeExe('10.8.1.5436'));
  write(path.join(vpx, 'VPinballX_GL64.exe'), fakeExe('10.8.0.2051'));
  write(path.join(old, 'VPinballX.exe'), fakeExe('10.7.4.433'));
  for (const name of ['Habituelle', 'En GL', 'Script maison', 'Ancienne', 'Inconnue de Popper']) write(path.join(tables, `${name}.vpx`));
  const db = new DatabaseSync(write(path.join(vp, 'PinUPSystem', 'PUPDatabase.db'), ''));
  // Le schéma d'un vrai PUPDatabase.db : le dossier de l'émulateur est EmuLaunchDir ([DIREMU] du script de lancement).
  db.exec('create table Emulators (EMUID integer, EmuName text, DirGames text, DirMedia text, DirRoms text, GamesExt text, EmuLaunchDir text, LaunchScript text)');
  db.exec('create table Games (GameID integer, EMUID integer, GameName text, GameFileName text, ROM text, ALTEXE text)');
  db.prepare('insert into Emulators values (1, ?, ?, ?, ?, ?, ?, ?)').run('Visual Pinball X', tables, path.join(vp, 'POPMedia'), '', 'vpx', vpx, '');
  db.prepare('insert into Emulators values (2, ?, ?, ?, ?, ?, ?, ?)').run('Visual Pinball 10.7', tables, path.join(vp, 'POPMedia'), '', 'vpx', old, '');
  db.prepare('insert into Games values (1, 1, ?, ?, null, null)').run('Habituelle', 'Habituelle.vpx');
  db.prepare('insert into Games values (2, 1, ?, ?, null, ?)').run('En GL', 'En GL.vpx', 'VPinballX_GL64');
  db.prepare('insert into Games values (3, 1, ?, ?, null, ?)').run('Script maison', 'Script maison.vpx', 'VPX 10.6');
  db.prepare('insert into Games values (4, 2, ?, ?, null, ?)').run('Ancienne', 'Ancienne.vpx', '');
  db.close();

  const layout = findInstallation(tables)!;
  assert.ok(layout, 'installation reconnue');
  const exeOf = (title: string) => listInstallationTables(layout).find((x) => x.title === title)?.vpxExe;
  assert.equal(exeOf('Habituelle'), path.join(vpx, 'VPinballX64.exe'));
  assert.equal(exeOf('En GL'), path.join(vpx, 'VPinballX_GL64.exe'));
  // Un ALTEXE qui ne nomme aucun fichier : propre au script de lancement de cette installation.
  assert.equal(exeOf('Script maison'), undefined);
  assert.equal(exeOf('Ancienne'), path.join(old, 'VPinballX.exe'));
  // Une table que Popper ne connaît pas : le VPX de l'installation.
  assert.equal(exeOf('Inconnue de Popper'), path.join(vpx, 'VPinballX64.exe'));
  // Ce qu'on propose d'ajouter dans Menu système > Ma borne > Émulateurs > VPX > Autres versions de VPX.
  assert.deepEqual(
    [...layout.vpxExes!].sort(),
    [path.join(vpx, 'VPinballX64.exe'), path.join(vpx, 'VPinballX_GL64.exe'), path.join(old, 'VPinballX.exe')].sort(),
  );
  assert.equal(popperGameExe('relatif\\dossier', ''), undefined);
  assert.equal(popperGameExe(vpx, '..\\VisualPinball107\\VPinballX.exe'), undefined);
});

// Le script de lancement des émulateurs d'une installation PinUP Popper d'origine (abrégé).
const POPPER_SCRIPT = (exe: string) =>
  [
    '@echo off',
    'rem START "" "C:\\vPinball\\PinUPSystem\\PinUPCapture.exe" ij_l7 0 0 0',
    'START "" "[STARTDIR]Launch\\VPXSTARTER.exe" 30 10 60 "Visual Pinball Player" 2',
    'cd /d "[DIREMU]"',
    'SET FSMODE=DisableTrueFullScreen',
    `SET VPXEXE=${exe}`,
    'if NOT "[ALTEXE]"=="" (SET VPXEXE=[ALTEXE] )',
    'START /min "" %VPXEXE% -%FSMODE% -minimized -play "[GAMEFULLNAME]"',
  ].join('\r\n');

test('PinUP Popper d’origine : deux émulateurs dans le même dossier, chacun son VPX d’après son script de lancement', () => {
  const root = tmp();
  const vp = path.join(root, 'vPinball');
  const vpx = path.join(vp, 'VisualPinball');
  const tables = path.join(vpx, 'Tables');
  write(path.join(vpx, 'VPinballX64.exe'), fakeExe('10.8.0.2058'));
  write(path.join(vpx, 'VPinballX.exe'), fakeExe('10.8.0.2058'));
  write(path.join(vpx, 'VPinballX107_64bit.exe'), fakeExe('10.7.4.0'));
  for (const name of ['CityHunter', 'Indiana', 'Sur le disque seulement']) write(path.join(tables, name, `${name}.vpx`));
  const db = new DatabaseSync(write(path.join(vp, 'PinUPSystem', 'PUPDatabase.db'), ''));
  // Colonnes telles qu'un vrai PUPDatabase.db les nomme (relevé d'une installation de PinUP Popper).
  db.exec(
    'create table Emulators (EMUID integer, EmuName text, Description text, DirGames text, DirMedia text, EmuDisplay text, Visible integer, DirRoms text, EmuLaunchDir text, HideScreens integer, GamesExt text, LaunchScript text, PostScript text)',
  );
  db.exec('create table Games (GameID integer, EMUID integer, GameName text, GameFileName text, ROM text, ALTEXE text)');
  const emu = db.prepare('insert into Emulators (EMUID, EmuName, EmuDisplay, DirGames, DirMedia, DirRoms, EmuLaunchDir, GamesExt, LaunchScript) values (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  emu.run(1, 'Visual Pinball X', 'Visual Pinball X - 10.7', tables, path.join(vp, 'POPMedia'), '', vpx, 'vpx', POPPER_SCRIPT('VPinballX107_64bit.exe'));
  emu.run(7, 'Visual Pinball X', 'Visual Pinball X - 10.8.0', tables, path.join(vp, 'POPMedia'), '', vpx, 'vpx', POPPER_SCRIPT('VPinballX.exe'));
  db.prepare('insert into Games values (74, 7, ?, ?, null, null)').run('CityHunter', 'CityHunter\\CityHunter.vpx');
  db.prepare('insert into Games values (7, 1, ?, ?, null, null)').run('Indiana', 'Indiana\\Indiana.vpx');
  db.close();

  const layout = findInstallation(tables)!;
  assert.ok(layout, 'installation reconnue');
  const exeOf = (title: string) => listInstallationTables(layout).find((x) => x.title === title)?.vpxExe;
  assert.equal(exeOf('CityHunter'), path.join(vpx, 'VPinballX.exe'), 'émulateur 10.8.0 : le VPinballX.exe de son script');
  assert.equal(exeOf('Indiana'), path.join(vpx, 'VPinballX107_64bit.exe'), 'émulateur 10.7 : jamais le VPX 10.8 du même dossier');
  assert.equal(exeOf('Sur le disque seulement'), path.join(vpx, 'VPinballX64.exe'));
});

test('import depuis Popper : la version (GAMEVER) et le jeu VPS (WEBGameID, CUSTOM3) sont lus, seulement s’ils sont valables', () => {
  const root = tmp();
  const vp = path.join(root, 'vPinball');
  const vpx = path.join(vp, 'VisualPinball');
  const tables = path.join(vpx, 'Tables');
  write(path.join(vpx, 'VPinballX64.exe'), fakeExe('10.8.0.2058'));
  for (const name of ['Sorcerer', 'Sans version', 'Version libre', 'Identifiant numérique']) write(path.join(tables, name, `${name}.vpx`));
  const db = new DatabaseSync(write(path.join(vp, 'PinUPSystem', 'PUPDatabase.db'), ''));
  db.exec('create table Emulators (EMUID integer, EmuName text, DirGames text, DirMedia text, DirRoms text, EmuLaunchDir text, GamesExt text, LaunchScript text)');
  db.exec('create table Games (GameID integer, EMUID integer, GameName text, GameFileName text, ROM text, ALTEXE text, GAMEVER text, WEBGameID text, CUSTOM3 text)');
  db.prepare('insert into Emulators values (1, ?, ?, ?, ?, ?, ?, ?)').run('Visual Pinball X', tables, path.join(vp, 'POPMedia'), '', vpx, 'vpx', POPPER_SCRIPT('VPinballX64.exe'));
  const game = db.prepare('insert into Games values (?, 1, ?, ?, null, null, ?, ?, ?)');
  game.run(1, 'Sorcerer', 'Sorcerer\\Sorcerer.vpx', ' 4.0.4 ', 'BunvWvh9', null);
  game.run(2, 'Sans version', 'Sans version\\Sans version.vpx', '', null, 'aT_GONvw');
  game.run(3, 'Version libre', 'Version libre\\Version libre.vpx', 'ma version perso', null, null);
  game.run(4, 'Identifiant numérique', 'Identifiant numérique\\Identifiant numérique.vpx', 'v1.2', '123456', null);
  db.close();

  const list = listInstallationTables(findInstallation(tables)!);
  const of = (title: string) => list.find((x) => x.title === title)!;
  assert.deepEqual([of('Sorcerer').version, of('Sorcerer').vpsId], ['4.0.4', 'BunvWvh9'], 'GAMEVER et WEBGameID');
  assert.deepEqual([of('Sans version').version, of('Sans version').vpsId], [undefined, 'aT_GONvw'], 'CUSTOM3 si WEBGameID est vide');
  assert.equal(of('Version libre').version, undefined, 'une version que compareVersions ne lit pas n’est pas gardée');
  assert.deepEqual([of('Identifiant numérique').version, of('Identifiant numérique').vpsId], ['v1.2', undefined], 'un identifiant numérique (IPDB) n’est pas un jeu VPS');
});

test('script de lancement de Popper : l’exécutable lancé sans ALTEXE', () => {
  assert.equal(popperScriptExe(POPPER_SCRIPT('VPinballX107_64bit.exe')), 'VPinballX107_64bit.exe');
  assert.equal(popperScriptExe('set "VPXEXE=VPinballX_GL64"'), 'VPinballX_GL64.exe');
  assert.equal(popperScriptExe('rem SET VPXEXE=VPinballX106.exe\r\nSTART "" "[DIREMU]\\VPinballX64.exe" -play "[GAMEFULLNAME]"'), 'VPinballX64.exe');
  assert.equal(popperScriptExe('SET VPXEXE=%MONVPX%'), undefined);
  assert.equal(popperScriptExe('SET VPXEXE=C:\\Ailleurs\\VPinballX.exe'), undefined);
  assert.equal(popperScriptExe(''), undefined);
  assert.equal(popperScriptExe(null), undefined);
});

test('lecture de la base de Popper : chaque colonne lue existe dans un vrai PUPDatabase.db', () => {
  // Relevé du schéma d'une installation de PinUP Popper (pragma table_info). DirEmulator n'y est pas : lu à sa
  // place, il laissait toutes les tables de Popper sans VPX connu, donc sans cadrage d'origine repris.
  const real = {
    Emulators: 'EMUID, EmuName, Description, DirGames, DirMedia, EmuDisplay, Visible, DirRoms, EmuLaunchDir, HideScreens, GamesExt, ImageExt, VideoExt, EscapeKeyCode, LaunchScript, PostScript, KeepDisplays, ProcessName, WinTitle, SkipScan, emuVolume, DirGamesShare, DirRomsShare, DirMediaShare, CanPause, CoreFile, HelpScript, AutoScanStartup, IgnoreFileScan, SafeLaunch, SafeReturn',
    // GAMEVER, WEBGameID et CUSTOM3 : les colonnes que le joueur de l'issue 19 cite (VPin Studio y garde la version et le jeu VPS).
    Games: 'GameID, EMUID, GameName, GameFileName, ROM, ALTEXE, GAMEVER, WEBGameID, CUSTOM1, CUSTOM2, CUSTOM3',
  };
  const has = (table: keyof typeof real, column: string) => real[table].split(', ').some((c) => c.toLowerCase() === column.toLowerCase());
  for (const c of POPPER_EMULATOR_COLUMNS) assert.ok(has('Emulators', c), `Emulators.${c}`);
  for (const c of POPPER_GAME_COLUMNS) assert.ok(has('Games', c), `Games.${c}`);
  // La requête ne lit que ces colonnes (DirEmulator seulement en repli, jamais seul).
  const source = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'core', 'src', 'installation.ts'), 'utf8');
  const read = [...source.matchAll(/col\((emuCols|gameCols), '(\w+)'\)/g)].map((m) => [m[1]!, m[2]!] as const);
  assert.ok(read.length > 0);
  for (const [table, column] of read) {
    if (column === 'DirEmulator') continue;
    const list: readonly string[] = table === 'emuCols' ? POPPER_EMULATOR_COLUMNS : POPPER_GAME_COLUMNS;
    assert.ok(list.includes(column), `${column} lu mais absent de la liste des colonnes de Popper`);
  }
  assert.match(source, /launchDir\?\.trim\(\) \|\| e\?\.emulatorDir/);
});

test('une partie refusée avec un autre VPX : introuvable, réglage de l’affichage, partie entre amis', () => {
  const v: OtherVpx = { id: 'a', exe: 'C:\\vPinball\\VisualPinball\\VPinballX64.exe', version: '10.8.0.2051' };
  assert.equal(otherVpxRefusal(v, { exists: true }), undefined);
  assert.match(otherVpxRefusal(v, { exists: false })!.title, /VPX 10\.8\.0/);
  assert.ok(otherVpxRefusal(v, { exists: false })!.lines.includes(v.exe));
  assert.ok(otherVpxRefusal(v, { exists: true, display: true }));
  assert.ok(otherVpxRefusal(v, { exists: true, friends: true }));
});

test('avec un autre VPX, le lecteur des PuP-Packs, dmdext et B2S Server font la partie ; un menu de borne reste un intrus', () => {
  const open = ['PinUpPlayer.exe', 'dmdext.exe', 'B2SBackglassServerEXE.exe', 'PinUpMenu.exe'];
  assert.deepEqual(programsDuringGame(open), ['PinUP Popper', 'PinUP Player', 'dmdext', 'B2S Server']);
  assert.deepEqual(programsDuringGame(open, true), ['PinUP Popper']);
});

test('une partie avec un autre VPX ne prépare rien du VPX de Cyber Pinball et n’écrit pas dans son dossier', () => {
  const src = frontendSource();
  const body = src.slice(src.indexOf('async function play('), src.indexOf('const stopGame = game.stop;'));
  assert.match(body, /const otherVpx = table\.emulator === 'vpx' \? otherVpxFor\(table\.info, readOtherVpx\(loc\.dataDir, vpxInstall\(loc\)\?\.version\), table\.file\) : undefined;/);
  // Chaque préparation propre au VPX 10.8.1 de Cyber Pinball est gardée par !otherVpx.
  for (const [what, pattern] of [
    ['PuP-Pack', /if \(!otherVpx\) preparePupPack\(table\);/],
    ['volume de la ROM', /const romVolumeWatched = [^;\n]*!otherVpx;/],
    ['habillage FullDMD', /dressing = loc\.root && !otherVpx/],
    ['position du DMD, réglages en partie', /const configuration = otherVpx \? undefined : loadCabinet/],
    ['réalité virtuelle', /const vrGame = [^;\n]*!otherVpx \? (vrFront\.)?prepareVr/],
    ['plugin du DMD copié dans VPX', /if \(simulated === undefined && !otherVpx\) \{\n\s*const dmdPlugin = installVpxPlugin/],
    ['activation .NET de VPX', /if \(simulated === undefined && !otherVpx\) prepareVpxClr\(install\.exe\);/],
    ['Vision 3D', /const vision3dSource = [^;\n]*!otherVpx \? prepareVision3d/],
    ['INI de l’enregistrement', /const recordIni = [^;\n]*!otherVpx \? prepareRecordingIni/],
    ['INI de Cyber Pinball', /launchVpx\(\{ exe: install\.exe, ini: otherVpx \? undefined : /],
  ] as const) {
    assert.match(body, pattern, what);
  }
  // Pas de partie dont on ne saurait pas dire pourquoi elle ne se lance pas.
  assert.match(body, /const otherRefused = otherVpx && otherVpxRefusal\(/);
});

// Décision du 18/11/2026 : la fonction dit ce qu'elle fait, sans nommer PinUP Popper ni s'y comparer.
// Popper ne se nomme que dans la reprise d'une autre installation et des médias (installation-import.ts, media-import.ts).
test('les textes visibles des autres versions de VPX ne citent pas PinUP Popper, en français ni en anglais', () => {
  const popper = /popper/i;
  const read = (rel: string) => fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');

  // La ligne des Nouveautés, tant qu'elle y est (sortie le 05/12/2026 pour garder la liste à 24) :
  // titre, détail, suite et chemin, dans les deux langues.
  try {
    for (const lang of ['fr', 'en'] as const) {
      setLanguage(lang);
      const item = NEWS.find((n) => n.id === 'autres-vpx');
      if (!item) continue;
      for (const text of [item.title, item.detail, ...item.more, item.where]) assert.doesNotMatch(text, popper, `Nouveautés (${lang}) : ${text}`);
    }
  } finally {
    setLanguage('fr');
  }

  // Les textes de l'écran, de la fiche et du plan d'installation (français), puis leur dictionnaire anglais, qui
  // ne sert qu'à cette fonction (clés françaises et traductions).
  for (const rel of ['app/src/autres-vpx-menu.ts', 'packages/core/src/autres-vpx.ts']) {
    for (const [, text] of read(rel).matchAll(/\b(?:t|tn|tLater)\(\s*'((?:[^'\\]|\\.)*)'/g)) {
      assert.doesNotMatch(text!, popper, `${rel} : ${text}`);
    }
  }
  for (const line of read('packages/core/src/i18n/en/autresvpx.ts').split(/\r?\n/)) {
    if (!line.trim().startsWith('//')) assert.doesNotMatch(line, popper, `i18n/en/autresvpx.ts : ${line.trim()}`);
  }

  // Les notes de version de la fonction : en attente dans changements/, puis rassemblées dans les CHANGELOG.
  const feature = /Autres versions de VPX|cet autre VPX|VPX qui la jouait|Other VPX versions|that other VPX|VPX that played it/;
  const notes = [
    'CHANGELOG.md',
    'CHANGELOG.en.md',
    ...fs.readdirSync(path.join(REPO_ROOT, 'changements')).filter((f) => f.endsWith('.md') && f !== 'LISEZMOI.md').map((f) => `changements/${f}`),
  ];
  let seen = 0;
  for (const rel of notes) {
    for (const line of read(rel).split(/\r?\n/)) {
      if (!line.startsWith('- ') || !feature.test(line)) continue;
      seen++;
      assert.doesNotMatch(line, popper, `${rel} : ${line}`);
    }
  }
  assert.ok(seen >= 6, `notes de version de la fonction retrouvées (${seen})`);
});

// Plusieurs versions d'une table partagent le .info de leur dossier (retour du 05/12/2026 : choisir VPX 10.7 pour
// une version le choisissait pour l'autre).
test('le VPX choisi pour une version d’une table ne change pas celui des autres versions du dossier', () => {
  const folder = path.join(tmp(), 'Medieval Castle (Maker 1997)');
  const a = write(path.join(folder, 'Medieval Castle Remake.vpx'));
  // Seule dans son dossier : le choix garde sa forme d'avant, et une version ajoutée ensuite le reprend.
  let info = withVpxChoice<{ [key: string]: unknown }>({ User: { StartCount: 2 } }, 'vpx-10.7.4-x64', vpxSharedInfo(a));
  assert.deepEqual(info.CyberPinball, { vpx: 'vpx-10.7.4-x64' });
  const b = write(path.join(folder, 'Medieval Castle_Redux.vpx'));
  assert.equal(vpxChoiceOf(info, b), 'vpx-10.7.4-x64');
  // La seconde version revient au VPX de Cyber Pinball : la première garde le sien.
  info = withVpxChoice(info, undefined, vpxSharedInfo(b));
  assert.equal(vpxChoiceOf(info, a), 'vpx-10.7.4-x64');
  assert.equal(vpxChoiceOf(info, b), undefined);
  info = withVpxChoice(info, 'vpx-10.9.0-0', vpxSharedInfo(a));
  assert.equal(vpxChoiceOf(info, a), 'vpx-10.9.0-0');
  assert.equal(vpxChoiceOf(info, b), undefined);
  assert.deepEqual(info.User, { StartCount: 2 });
  // Un VPX remplacé (copie gérée) ou retiré l'est pour chaque version, sans toucher aux autres choix.
  assert.equal(vpxChoiceOf(replaceVpxChoice(info, 'vpx-10.9.0-0', 'vpx-10.9.1-0'), a), 'vpx-10.9.1-0');
  assert.equal(vpxChoiceOf(replaceVpxChoice(info, 'vpx-10.9.0-0', undefined), a), undefined);
  assert.equal(vpxChoiceOf(replaceVpxChoice(info, 'vpx-10.7.4-x64', undefined), a), 'vpx-10.9.0-0');
  // Deux versions installées d'un coup dans un dossier neuf : chacune le sien.
  const neuf = [path.join(folder, 'Neuf', 'A.vpx'), path.join(folder, 'Neuf', 'B.vpx')];
  let planned: { [key: string]: unknown } = {};
  planned = withVpxChoice(planned, 'vpx-10.7.4-x64', vpxSharedInfo(neuf[0]!, neuf));
  planned = withVpxChoice(planned, undefined, vpxSharedInfo(neuf[1]!, neuf));
  assert.equal(vpxChoiceOf(planned, neuf[0]), 'vpx-10.7.4-x64');
  assert.equal(vpxChoiceOf(planned, neuf[1]), undefined);
});

// La classe de problème : qui lit ou écrit le VPX d'une table installée doit nommer son fichier.
test('chaque lecture ou écriture du VPX d’une table installée nomme son fichier', () => {
  const sources = ['app/src/library.ts', 'app/src/frontend.ts', 'app/src/autres-vpx-menu.ts', 'app/src/vpx-gere.ts', 'packages/core/src/doctor.ts', 'packages/core/src/reprise-sauvegardes.ts'];
  for (const file of sources) {
    const src = fs.readFileSync(path.join(REPO_ROOT, file), 'utf8');
    assert.doesNotMatch(src, /vpxChoiceOf\((?:t|e|table|entry)\.info\)/, file);
    assert.doesNotMatch(src, /otherVpxFor\((?:table|entry)\.info, (?:others|ctx\.vpx\.others|otherVpxMenu\.list\(\))\)/, file);
    assert.doesNotMatch(src, /withVpxChoice\((?:readInfo\(\w+\)|entry\.info), [\w.]+\)/, file);
  }
});
