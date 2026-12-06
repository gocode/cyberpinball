// Jeux homonymes et versions d'un même jeu (05/12/2026, signalé par un joueur : « Time Machine » de Data East et
// de Zaccaria réunis à l'import, images et fronton impossibles à séparer). Invariants : deux fabricants ou deux
// époques font deux jeux, jamais réunis ni à l'import, ni par un média, ni dans « déjà installée » ; une autre
// version d'un jeu installé a son propre dossier, sauf si le joueur dit qu'elle en remplace une ; un dossier déjà
// mélangé est signalé et se répare sans rien retirer à la table qui reste.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { diagnose, scriptFacts } from '../doctor';
import { applyOps } from '../fileops';
import { alreadyInstalled } from '../installation';
import { installedTables, matchMediaGame } from '../mediaimport';
import { applyImport, planImport, type KnownTable, type PlanOptions } from '../tableimport';
import { scanTables } from '../tables';
import { distinctGames, identityOfName, planOwnFolder } from '../tableversions';

const SCRIPT = ['LoadVPM "01560000", "WPC.VBS", 3.26', 'Const cGameName = "t2_l8"', 'Controller.GameName = cGameName', ''].join('\r\n');

function tmp(): { root: string; tablesDir: string; incoming: string; trash: string } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-homonymes-'));
  const tablesDir = path.join(root, 'Tables');
  const incoming = path.join(root, 'Recu');
  fs.mkdirSync(tablesDir);
  fs.mkdirSync(incoming);
  return { root, tablesDir, incoming, trash: path.join(root, 'corbeille') };
}

function write(file: string, content = path.basename(file)): string {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

const read = (file: string) => fs.readFileSync(file, 'utf8');

function known(tablesDir: string): KnownTable[] {
  const out: KnownTable[] = [];
  for (const t of scanTables(tablesDir)) {
    if (!out.some((k) => k.folder === t.folder)) out.push({ folder: t.folder, title: t.title, manufacturer: t.manufacturer, year: t.year, roms: [] });
  }
  return out;
}

function plan(tablesDir: string, files: string[], extra: Partial<PlanOptions> = {}) {
  return planImport(
    files.map((f) => ({ path: f, mode: 'copy' as const })),
    { tablesDir, scripts: new Map(), existing: known(tablesDir), ...extra },
  );
}

const folders = (p: ReturnType<typeof plan>) => p.tables.map((t) => path.basename(t.folder)).sort();

test('deux jeux : autre fabricant ou autre époque, pas une autre signature de la même famille', () => {
  const two = (a: string, b: string) => distinctGames(identityOfName(a), identityOfName(b));
  assert.equal(two('Time Machine (Data East 1988)', 'Time Machine (Zaccaria 1983) 1.3'), true);
  assert.equal(two('Royal Flush (Gottlieb 1957)', 'Royal Flush (Gottlieb 1976)'), true);
  assert.equal(two('Volley (Gottlieb 1976)', 'Volley (Taito do Brasil 1981)'), true);
  assert.equal(two('Twilight Zone (Bally 1993)', 'Twilight Zone (Midway 1993)'), false);
  assert.equal(two('Fish Tales (Williams 1992)', 'Fish Tales (VPW 2021)'), false);
  assert.equal(two('Fish Tales (Williams 1992)', 'Fish Tales 1.2'), false);
});

test('homonymes importés ensemble : une table chacun, quel que soit l’ordre', () => {
  const { root, tablesDir, incoming } = tmp();
  const a = write(path.join(incoming, 'Time Machine (Data East 1988) v.2.4.2.vpx'));
  const b = write(path.join(incoming, 'Time Machine (Zaccaria 1983) 1.3.vpx'));
  const c = write(path.join(incoming, 'Time Machine.vpx'));
  for (const files of [[a, b, c], [c, b, a], [b, c, a]]) {
    const p = plan(tablesDir, files);
    const tables = p.tables.map((t) => t.steps.filter((s) => s.kind === 'table').map((s) => path.basename(s.from)));
    assert.equal(p.tables.length, 2);
    assert.ok(!tables.some((names) => names.includes(path.basename(a)) && names.includes(path.basename(b))));
  }
  fs.rmSync(root, { recursive: true, force: true });
});

test('homonyme d’une table installée : son propre dossier, rien d’écrit chez l’autre', () => {
  const { root, tablesDir, incoming, trash } = tmp();
  const installed = path.join(tablesDir, 'Time Machine (Data East 1988)');
  write(path.join(installed, 'Time Machine (Data East 1988).vpx'));
  write(path.join(installed, 'Time Machine (Data East 1988).directb2s'), 'fronton Data East');
  const files = [write(path.join(incoming, 'Time Machine (Zaccaria 1983) 1.3.vpx')), write(path.join(incoming, 'Time Machine (Zaccaria 1983).directb2s'), 'fronton Zaccaria')];
  const p = plan(tablesDir, files);
  assert.equal(p.tables.length, 1);
  assert.equal(p.tables[0]!.isNew, true);
  assert.equal(p.tables[0]!.version, undefined);
  assert.ok(p.tables[0]!.steps.every((s) => !s.to.startsWith(installed + path.sep)));
  applyImport(p.tables[0]!, { trashDir: trash, cleanupRoots: [] });
  assert.equal(read(path.join(installed, 'Time Machine (Data East 1988).directb2s')), 'fronton Data East');
  assert.equal(scanTables(tablesDir).length, 2);
  fs.rmSync(root, { recursive: true, force: true });
});

function withVersion() {
  const dirs = tmp();
  const installed = path.join(dirs.tablesDir, 'Terminator 2 (Williams 1991)');
  write(path.join(installed, 'Terminator 2 (Williams 1991).vpx'), 'version 1');
  write(path.join(installed, 'Terminator 2 (Williams 1991).directb2s'), 'fronton');
  write(path.join(installed, 'Terminator 2 (Williams 1991).ini'), 'réglages');
  write(path.join(installed, 'pinmame', 'roms', 't2_l8.zip'), 'rom');
  write(path.join(installed, 'pinmame', 'nvram', 't2_l8.nv'), 'scores');
  // La mémoire d'avant les réglages changés dans Cyber Pinball (romadjust.ts).
  write(path.join(installed, 'pinmame', 'nvram', 't2_l8.nv.cyberpinball-origine'), 'origine');
  write(path.join(installed, 'medias', '(Wheel) Terminator 2 (Williams 1991).png'), 'roue');
  write(path.join(installed, 'Terminator 2 (Williams 1991).info'), JSON.stringify({ Info: { Title: 'Terminator 2', Manufacturer: 'Williams', Year: 1991 }, User: { Favorite: 1 } }));
  const vpx = write(path.join(dirs.incoming, 'Terminator 2 (Williams 1991) VPW 2.0.vpx'), 'version 2');
  const scripts = new Map([[vpx.toLowerCase(), scriptFacts(SCRIPT)]]);
  return { ...dirs, installed, vpx, scripts };
}

test('autre version d’un jeu installé : gardée à part sans réponse, avec une copie de ce qu’elle demande', () => {
  const { root, tablesDir, installed, vpx, scripts, trash } = withVersion();
  const before = fs.readdirSync(installed, { recursive: true }).map(String).sort();
  const p = plan(tablesDir, [vpx], { scripts });
  const table = p.tables[0]!;
  const own = path.join(tablesDir, 'Terminator 2 (Williams 1991) VPW 2.0');
  assert.equal(table.folder, own);
  assert.equal(table.version?.choice, undefined);
  assert.deepEqual(table.version?.installed.map((f) => path.basename(f)), ['Terminator 2 (Williams 1991).vpx']);
  applyImport(p.tables[0]!, { trashDir: trash, cleanupRoots: [] });
  assert.deepEqual(fs.readdirSync(installed, { recursive: true }).map(String).sort(), before);
  assert.equal(read(path.join(own, 'pinmame', 'roms', 't2_l8.zip')), 'rom');
  assert.equal(read(path.join(own, 'pinmame', 'nvram', 't2_l8.nv.cyberpinball-origine')), 'origine');
  assert.equal(read(path.join(own, 'Terminator 2 (Williams 1991) VPW 2.0.directb2s')), 'fronton');
  assert.equal(read(path.join(own, 'medias', '(Wheel) Terminator 2 (Williams 1991) VPW 2.0.png')), 'roue');
  // Ses scores à elle : une copie, pas un lien.
  fs.writeFileSync(path.join(own, 'pinmame', 'nvram', 't2_l8.nv'), 'autres scores');
  assert.equal(read(path.join(installed, 'pinmame', 'nvram', 't2_l8.nv')), 'scores');
  const entries = scanTables(tablesDir);
  assert.equal(entries.length, 2);
  assert.ok(!entries.find((e) => e.folder === own)!.info.User?.Favorite);
  fs.rmSync(root, { recursive: true, force: true });
});

test('« Mettre à jour » : même dossier, l’ancien .vpx à la corbeille, ses réglages suivent le nouveau', () => {
  const { root, tablesDir, installed, vpx, scripts, trash } = withVersion();
  const old = path.join(installed, 'Terminator 2 (Williams 1991).vpx');
  const p = plan(tablesDir, [vpx], { scripts, versionChoices: new Map([[vpx.toLowerCase(), { mode: 'update', file: old }]]) });
  assert.equal(p.tables[0]!.folder, installed);
  applyImport(p.tables[0]!, { trashDir: trash, cleanupRoots: [] });
  assert.equal(fs.existsSync(old), false);
  assert.equal(read(path.join(installed, 'Terminator 2 (Williams 1991) VPW 2.0.ini')), 'réglages');
  const [entry, ...others] = scanTables(tablesDir);
  assert.equal(others.length, 0);
  assert.ok(entry!.info.User?.Favorite);
  fs.rmSync(root, { recursive: true, force: true });
});

test('dossier déjà mélangé : le médecin le dit, l’autre jeu part avec ce que son script demande', () => {
  const { root, tablesDir, trash } = tmp();
  const folder = path.join(tablesDir, 'Time Machine (Data East 1988)');
  write(path.join(folder, 'Time Machine (Data East 1988) v.2.4.2.vpx'));
  write(path.join(folder, 'Time Machine (Data East 1988).directb2s'), 'fronton Data East');
  write(path.join(folder, 'Time Machine (Zaccaria 1983) 1.3.vpx'));
  write(path.join(folder, 'Time Machine (Zaccaria 1983) 1.3.ini'), 'réglages');
  write(path.join(folder, 'pinmame', 'roms', 't2_l8.zip'), 'rom');
  const of = (name: string) => scanTables(tablesDir).find((e) => path.basename(e.file).startsWith(name))!;
  const codes = (name: string) => diagnose(of(name), { tablesDir, script: scriptFacts(SCRIPT) }).filter((f) => f.code === 'otherGameInFolder');
  assert.deepEqual(codes('Time Machine (Data East'), []);
  const [finding] = codes('Time Machine (Zaccaria');
  assert.equal(finding?.code, 'otherGameInFolder');
  applyOps(finding!.fix!.ops, { trashDir: trash });
  const own = path.join(tablesDir, 'Time Machine (Zaccaria 1983)');
  assert.equal(read(path.join(own, 'Time Machine (Zaccaria 1983) 1.3.ini')), 'réglages');
  assert.equal(read(path.join(own, 'pinmame', 'roms', 't2_l8.zip')), 'rom');
  // Le fronton de l'autre jeu ne le suit pas.
  assert.deepEqual(fs.readdirSync(own).filter((f) => f.endsWith('.directb2s')), []);
  assert.equal(read(path.join(folder, 'Time Machine (Data East 1988).directb2s')), 'fronton Data East');
  assert.deepEqual(codes('Time Machine (Zaccaria'), []);
  fs.rmSync(root, { recursive: true, force: true });
});

test('versions d’un même jeu dans un dossier : aucun défaut, et chacune peut avoir le sien', () => {
  const { root, tablesDir, trash } = tmp();
  const folder = path.join(tablesDir, 'Terminator 2 (Williams 1991)');
  write(path.join(folder, 'Terminator 2 (Williams 1991).vpx'));
  write(path.join(folder, 'Terminator 2 (Williams 1991).directb2s'), 'fronton');
  const vpx = write(path.join(folder, 'Terminator 2 (Williams 1991) VPW 2.0.vpx'));
  write(path.join(folder, 'pinmame', 'roms', 't2_l8.zip'), 'rom');
  for (const entry of scanTables(tablesDir)) {
    assert.ok(!diagnose(entry, { tablesDir, script: scriptFacts(SCRIPT) }).some((f) => f.code === 'otherGameInFolder'), entry.file);
  }
  assert.equal(planOwnFolder(path.join(folder, 'Terminator 2 (Williams 1991).vpx'), tablesDir), undefined);
  const own = planOwnFolder(vpx, tablesDir, scriptFacts(SCRIPT))!;
  assert.equal(own.otherGame, false);
  applyOps(own.ops, { trashDir: trash });
  assert.equal(own.folder, path.join(tablesDir, 'Terminator 2 (Williams 1991) VPW 2.0'));
  assert.equal(read(path.join(own.folder, 'pinmame', 'roms', 't2_l8.zip')), 'rom');
  assert.equal(read(path.join(own.folder, 'Terminator 2 (Williams 1991) VPW 2.0.directb2s')), 'fronton');
  assert.equal(read(path.join(folder, 'Terminator 2 (Williams 1991).directb2s')), 'fronton');
  assert.equal(scanTables(tablesDir).length, 2);
  fs.rmSync(root, { recursive: true, force: true });
});

test('« déjà installée » et les médias ne confondent pas deux homonymes', () => {
  const { root, tablesDir } = tmp();
  write(path.join(tablesDir, 'Time Machine (Data East 1988)', 'Time Machine (Data East 1988).vpx'));
  const entries = scanTables(tablesDir);
  const installed = entries.map((e) => ({ title: e.title, manufacturer: e.manufacturer, year: e.year, files: [e.file] }));
  const zaccaria = { vpx: 'D:\\Autre\\Time Machine (Zaccaria 1983).vpx', title: 'Time Machine', manufacturer: 'Zaccaria', year: 1983, backglass: false, medias: 0, playlists: [] };
  assert.equal(alreadyInstalled(zaccaria, installed), false);
  assert.equal(alreadyInstalled({ ...zaccaria, manufacturer: 'Data East', year: 1988 }, installed), true);
  assert.equal(matchMediaGame('Time Machine (Zaccaria 1983)', installedTables(entries)), undefined);
  fs.rmSync(root, { recursive: true, force: true });
});
