import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { diagnose, scriptFacts } from '../doctor';
import { applyOps } from '../fileops';
import { gameVersionGroups } from '../gameversions';
import { planImport } from '../tableimport';
import { scanTables } from '../tables';
import { strangersByTitle } from '../tableversions';
import { createVpsDb, type VpsGame } from '../vps';

// Un dossier choisi à l'import est un « paquet » : les versions d'une même table. Un dossier qui
// rassemble des jeux différents (le dossier Tables d'une autre installation, glissé tel quel) donnait
// une seule table : 37 .vpx dans un dossier, sous le titre d'un seul d'entre eux.

function tmpRoot(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-collection-'));
}

function write(file: string, content = 'x'): string {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

const vpxOf = (plan: ReturnType<typeof planImport>) => plan.tables.map((t) => t.steps.filter((s) => s.kind === 'table').length);

test('dossier de jeux différents : une table par jeu, pas un seul dossier pour tous', () => {
  const root = tmpRoot();
  const dir = path.join(root, 'Tables');
  for (const n of ['Addams Family (Bally 1992)', 'Batman Forever (Sega 1995)', 'Ace Of Speed (2021)', 'Iron Man (Stern 2014)']) write(path.join(dir, `${n}.vpx`));
  const plan = planImport([{ path: dir, mode: 'copy' }], { tablesDir: path.join(root, 'cp') });
  assert.equal(plan.tables.length, 4);
  assert.deepEqual(vpxOf(plan), [1, 1, 1, 1]);
  assert.equal(new Set(plan.tables.map((t) => t.folder)).size, 4);
  fs.rmSync(root, { recursive: true });
});

test('dossier de versions d’une même table : une seule table', () => {
  const root = tmpRoot();
  const dir = path.join(root, 'Tables');
  for (const n of ['AC-DC Premium (Stern 2012) 1.0', 'AC-DC Premium (Stern 2012) VR', 'AC-DC Premium (Stern 2012) 1.1 FS']) write(path.join(dir, `${n}.vpx`));
  const plan = planImport([{ path: dir, mode: 'copy' }], { tablesDir: path.join(root, 'cp') });
  assert.equal(plan.tables.length, 1);
  assert.deepEqual(vpxOf(plan), [3]);
  fs.rmSync(root, { recursive: true });
});

test('dossier mêlant versions et autres jeux : les versions restent ensemble, les autres à part', () => {
  const root = tmpRoot();
  const dir = path.join(root, 'Tables');
  for (const n of ['AC-DC Premium (Stern 2012) 1.0', 'AC-DC Premium (Stern 2012) VR', 'Batman Forever (Sega 1995)', 'Addams Family (Bally 1992)']) write(path.join(dir, `${n}.vpx`));
  const plan = planImport([{ path: dir, mode: 'copy' }], { tablesDir: path.join(root, 'cp') });
  assert.deepEqual(vpxOf(plan).sort(), [1, 1, 2]);
  fs.rmSync(root, { recursive: true });
});

test('archive d’une table dont les versions ont des noms éloignés du titre : toujours une table', () => {
  const root = tmpRoot();
  const dir = path.join(root, 'Stranger Things 4');
  write(path.join(dir, 'Stranger Things 4 Desktop.vpx'));
  write(path.join(dir, 'Stranger Things 4 VR.vpx'));
  const plan = planImport([{ path: dir, mode: 'move', unpacked: true, label: 'Stranger Things 4.zip' }], { tablesDir: path.join(root, 'cp') });
  assert.equal(plan.tables.length, 1);
  assert.deepEqual(vpxOf(plan), [2]);
  fs.rmSync(root, { recursive: true });
});

// Rapport de joueur du 14/12/2026 : un dossier Tables à plat, des noms sans fabricant ni année, chaque fronton à côté
// de sa table. Avec la base VPS, le fronton « 24 (Stern 2009) » d'une seule table prêtait Stern 2009 à toutes les
// autres : 75 tables reconnues comme « 24 », dans un seul dossier, un seul médaillon. Invariants : un paquet qui
// rassemble plusieurs jeux ne prête ni son nom ni les frontons des autres ; un dossier déjà mélangé ainsi est signalé
// et se répare en une fois ; la roue n'en fait jamais un seul médaillon.

const vpsGame = (id: string, name: string, manufacturer: string, year: number): VpsGame => ({ id, name, manufacturer, year, type: 'SS', tableFiles: [{ id: `${id}-t`, tableFormat: 'VPX' }] });
const VPS = createVpsDb([
  vpsGame('g24', '24', 'Stern', 2009),
  vpsGame('fred', "Freddy's Nightmares", 'Original', 2025),
  vpsGame('thun', 'ThunderCats', 'Original', 2023),
  vpsGame('beas', 'Beastie Boys', 'Original', 2025),
]);
const COLLECTION = ['24 (Stern 2009)', 'Freddys Nightmares', 'Thundercats', 'BeastieBoysv1.0'];

test('dossier collection et base VPS : le fronton d’une table ne donne pas son jeu aux autres', () => {
  const root = tmpRoot();
  const dir = path.join(root, 'Tables');
  for (const n of COLLECTION) {
    write(path.join(dir, `${n}.vpx`));
    write(path.join(dir, `${n}.directb2s`), `fronton ${n}`);
  }
  const plan = planImport([{ path: dir, mode: 'copy' }], { tablesDir: path.join(root, 'cp'), vps: VPS });
  assert.equal(plan.tables.length, COLLECTION.length);
  const of = (name: string) => plan.tables.find((t) => t.steps.some((s) => s.kind === 'table' && path.basename(s.from) === `${name}.vpx`))!;
  assert.equal(of('24 (Stern 2009)').vps?.chosen?.game.id, 'g24');
  for (const n of COLLECTION.slice(1)) {
    const table = of(n);
    assert.notEqual(table.vps?.chosen?.game.id, 'g24', n);
    assert.ok(!path.basename(table.folder).startsWith('24'), `${n} → ${table.folder}`);
    // Son fronton le suit, pas celui des autres.
    const b2s = table.steps.filter((s) => s.from.toLowerCase().endsWith('.directb2s')).map((s) => path.basename(s.from));
    assert.deepEqual(b2s, [`${n}.directb2s`], n);
  }
  assert.equal(new Set(plan.tables.map((t) => t.folder.toLowerCase())).size, COLLECTION.length);
  fs.rmSync(root, { recursive: true, force: true });
});

function mixedFolder(): { root: string; tablesDir: string; folder: string } {
  const root = tmpRoot();
  const tablesDir = path.join(root, 'Tables');
  const folder = path.join(tablesDir, '24 (Stern 2009)');
  for (const n of COLLECTION) {
    write(path.join(folder, `${n}.vpx`));
    write(path.join(folder, `${n}.directb2s`), `fronton ${n}`);
  }
  // Une deuxième version d'un de ces jeux.
  write(path.join(folder, 'Freddys Nightmares v2.vpx'));
  // Le titre que l'import avait donné à tout le dossier.
  write(path.join(folder, '24 (Stern 2009).info'), JSON.stringify({ Info: { Title: '24', Manufacturer: 'Stern', Year: 2009 } }));
  return { root, tablesDir, folder };
}

test('dossier déjà mélangé par l’import : signalé, réparé en une fois, chaque jeu avec son fronton', () => {
  const { root, tablesDir, folder } = mixedFolder();
  const script = scriptFacts('');
  const ctx = { tablesDir, script, scriptOf: () => script };
  const entries = scanTables(tablesDir);
  const findings = (name: string) => diagnose(entries.find((e) => path.basename(e.file) === `${name}.vpx`)!, ctx).filter((f) => f.code === 'otherGameInFolder');
  assert.deepEqual(findings('24 (Stern 2009)'), []);
  const [finding] = findings('Thundercats');
  assert.ok(finding?.fix, 'réparation proposée');
  assert.match(finding.fix.label, /3/);
  applyOps(finding.fix.ops, { trashDir: path.join(root, 'corbeille') });
  for (const n of COLLECTION.slice(1)) {
    const own = fs.readdirSync(tablesDir).map((d) => path.join(tablesDir, d)).find((d) => fs.existsSync(path.join(d, `${n}.vpx`)))!;
    assert.ok(own && own !== folder && !path.basename(own).includes('()'), `${n} → ${own}`);
    assert.equal(fs.readFileSync(path.join(own, `${n}.directb2s`), 'utf8'), `fronton ${n}`);
    assert.deepEqual(fs.readdirSync(own).filter((f) => f.endsWith('.directb2s')), [`${n}.directb2s`]);
  }
  // Les deux versions de Freddy's partent ensemble : un médaillon, pas deux.
  const freddys = fs.readdirSync(tablesDir).find((d) => fs.existsSync(path.join(tablesDir, d, 'Freddys Nightmares.vpx')))!;
  assert.ok(fs.existsSync(path.join(tablesDir, freddys, 'Freddys Nightmares v2.vpx')));
  assert.equal(fs.readdirSync(tablesDir).length, 4);
  assert.deepEqual(fs.readdirSync(folder).filter((f) => f.endsWith('.vpx')), ['24 (Stern 2009).vpx']);
  assert.ok(!scanTables(tablesDir).some((e) => diagnose(e, ctx).some((f) => f.code === 'otherGameInFolder')));
  fs.rmSync(root, { recursive: true, force: true });
});

test('dossier mélangé : la roue garde un médaillon par jeu, malgré le titre commun du .info', () => {
  const { root, tablesDir } = mixedFolder();
  assert.equal(gameVersionGroups(scanTables(tablesDir)).size, 0);
  fs.rmSync(root, { recursive: true, force: true });
});

test('versions d’un jeu aux noms éloignés du dossier : jamais prises pour une collection', () => {
  assert.equal(strangersByTitle('Twilight Zone (Bally 1993)', ['Twilight Zone (Bally 1993).vpx', 'TZ 2.0.vpx', 'TZ VR.vpx']).size, 0);
  assert.equal(strangersByTitle('Terminator 2 (Williams 1991)', ['Terminator 2 (Williams 1991).vpx', 'T2 VPW.vpx', 'Judgment Day mod.vpx']).size, 0);
  assert.equal(strangersByTitle('24 (Stern 2009)', COLLECTION.map((n) => `${n}.vpx`)).size, 3);
});
