// Réparer ce que la fiche « quel DMD utilise cette table » a trouvé (dmd-reparation.ts).
// Fichiers et registre sont ceux d'un petit monde en mémoire : rien n'est écrit sur le poste, sauf le journal, dans un dossier d'essai.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  applyDmdRepair,
  applyDmdRepairs,
  dmdTextSha1,
  dmdUsed,
  forgetDmdRepair,
  planDmdRepair,
  readDmdRepairJournal,
  recordDmdRepair,
  repairDmdAndRecord,
  undoDmdRepair,
  undoDmdRepairById,
  validDmdRepair,
  type DmdRepair,
  type DmdRepairHost,
  type DmdUsedReads,
} from '../index';
import type { Rect } from '../model';

const ROOT = path.resolve(path.sep, 'dmd-essai');
const FOLDER = path.join(ROOT, 'Table');
const INI = path.join(FOLDER, 'Table.ini');
const XML = path.join(ROOT, 'B2STableSettings.xml');
const SCREENS: Rect[] = [{ x: 0, y: 0, width: 1920, height: 1080 }];
const SCRIPT = ['Const cGameName = "afm_113b"', 'LoadVPM "01560000", "WPC.VBS", 3.26', 'Controller.GameName = cGameName', 'UseVPMDMD = True', ''].join('\r\n');

/** Un poste en mémoire : fichiers, registre de PinMAME, et un échec d'écriture à la demande. */
class World implements DmdRepairHost {
  files = new Map<string, string>();
  registry = new Map<string, number>();
  writes: string[] = [];
  failOn?: string;

  constructor(files: Record<string, string> = {}, registry: Record<string, number> = {}) {
    for (const [f, text] of Object.entries(files)) this.files.set(f, text);
    for (const [k, v] of Object.entries(registry)) this.registry.set(k, v);
  }
  readText = (file: string): string | undefined => this.files.get(file);
  writeText = (file: string, text: string): void => {
    if (this.failOn === file) throw new Error('disque plein');
    this.files.set(file, text);
    this.writes.push(file);
  };
  removeFile = (file: string): void => void this.files.delete(file);
  registryGet = (rom: string, name: string): number | undefined => this.registry.get(`${rom}/${name}`);
  registrySet = (rom: string, name: string, value: number): void => {
    if (this.failOn === `${rom}/${name}`) throw new Error('clé verrouillée');
    this.registry.set(`${rom}/${name}`, value >>> 0);
    this.writes.push(`${rom}/${name}`);
  };
  reads(): DmdUsedReads {
    return {
      readText: this.readText,
      listFiles: () => [],
      pinmameWindow: (rom) => {
        const get = (name: string) => this.registry.get(`${rom}/${name}`);
        if (get('showwindmd') === undefined && get('dmd_pos_x') === undefined) return undefined;
        return { showwindmd: get('showwindmd'), dmd_pos_x: get('dmd_pos_x'), dmd_pos_y: get('dmd_pos_y'), dmd_width: get('dmd_width'), dmd_height: get('dmd_height') };
      },
      displays: () => SCREENS,
    };
  }
}

const NOW = new Date('2026-12-23T10:00:00Z');
const remove: DmdRepair = { type: 'iniRemove', file: INI, section: 'ScoreView', keys: ['ScoreViewOutput'] };

test('iniRemove : retire la clé et rien d’autre, puis « déjà en ordre » à la seconde passe', () => {
  const world = new World({ [INI]: '; mon réglage\r\n[ScoreView]\r\nScoreViewOutput = 0\r\nScoreViewDisplay = 2\r\n\r\n[Audio]\r\nVolume = 5\r\n' });
  const first = applyDmdRepair(remove, 'Retirer ScoreViewOutput', world, NOW);
  assert.ok(first.ok && first.verified && first.undo);
  assert.equal(world.files.get(INI), '; mon réglage\r\n[ScoreView]\r\nScoreViewDisplay = 2\r\n\r\n[Audio]\r\nVolume = 5\r\n');
  const again = applyDmdRepair(remove, 'Retirer ScoreViewOutput', world, NOW);
  assert.ok(again.ok && !again.undo);
  assert.equal(world.writes.length, 1);
  // Fichier absent : rien à retirer, rien n'est créé.
  const empty = new World();
  const none = applyDmdRepair(remove, 'x', empty, NOW);
  assert.ok(none.ok && !none.undo && empty.files.size === 0);
});

test('registrySet : écrit ce qui diffère, relit, et garde l’ancienne valeur', () => {
  const world = new World({}, { 'afm_113b/dmd_pos_x': 0xfffff000, 'afm_113b/dmd_pos_y': 10, 'afm_113b/showwindmd': 1 });
  const action: DmdRepair = { type: 'registrySet', rom: 'afm_113b', values: { dmd_pos_x: 0, dmd_pos_y: 0 } };
  const outcome = applyDmdRepair(action, 'Ramener la fenêtre', world, NOW);
  assert.ok(outcome.ok && outcome.verified && outcome.undo);
  assert.equal(world.registry.get('afm_113b/dmd_pos_x'), 0);
  assert.deepEqual(outcome.undo!.registry.map((c) => [c.name, c.before, c.after]), [['dmd_pos_x', 0xfffff000, 0], ['dmd_pos_y', 10, 0]]);
  assert.equal(world.registry.get('afm_113b/showwindmd'), 1);
});

test('xmlSet : change la seule balise visée, dans le seul élément visé', () => {
  const xml = '<B2STableSettings>\r\n <other><HideDMD>0</HideDMD></other>\r\n <afm_113b>\r\n  <HideDMD>0</HideDMD>\r\n  <HideB2SDMD>1</HideB2SDMD>\r\n </afm_113b>\r\n</B2STableSettings>';
  const world = new World({ [XML]: xml });
  const outcome = applyDmdRepair({ type: 'xmlSet', file: XML, element: 'afm_113b', tag: 'HideDMD', value: '1' }, 'x', world, NOW);
  assert.ok(outcome.ok && outcome.verified);
  assert.equal(world.files.get(XML), xml.replace('<afm_113b>\r\n  <HideDMD>0', '<afm_113b>\r\n  <HideDMD>1'));
  // Élément ou balise absents : rien.
  const missing = applyDmdRepair({ type: 'xmlSet', file: XML, element: 'inconnue', tag: 'HideDMD', value: '1' }, 'x', world, NOW);
  assert.ok(missing.ok && !missing.undo);
});

test('tableOption : refusée si le .ini a changé depuis l’analyse, rien n’est écrit', () => {
  const before = '[TableOption]\r\nA = 1\r\n';
  const world = new World({ [INI]: before });
  const action: DmdRepair = { type: 'tableOption', file: INI, content: '[TableOption]\r\nA = 1\r\nDMD_Type = 1\r\n', baseSha1: dmdTextSha1(before) };
  world.files.set(INI, '[TableOption]\r\nA = 2\r\n'); // le joueur a retouché le fichier entre-temps
  const refused = applyDmdRepair(action, 'x', world, NOW);
  assert.ok(!refused.ok && refused.reason === 'stale');
  assert.equal(world.writes.length, 0);
  world.files.set(INI, before);
  const done = applyDmdRepair(action, 'x', world, NOW);
  assert.ok(done.ok && done.verified);
  // Un .ini qui n'existait pas : créé, et retiré par le retour en arrière.
  const bare = new World();
  const created = applyDmdRepair({ ...action, baseSha1: dmdTextSha1(undefined) }, 'x', bare, NOW);
  assert.ok(created.ok && created.undo && bare.files.get(INI) === action.content);
  undoDmdRepair(created.undo!, bare);
  assert.equal(bare.files.has(INI), false);
});

test('refus : un fichier, une section, une clé, une ROM ou une balise hors de la liste', () => {
  const bad: DmdRepair[] = [
    { type: 'iniRemove', file: INI, section: 'Display', keys: ['Width'] },
    { type: 'iniRemove', file: INI, section: 'ScoreView', keys: ['Profile1DotSize'] },
    { type: 'iniRemove', file: INI, section: 'DMD', keys: [] },
    { type: 'iniRemove', file: path.join('Table', 'Table.ini'), section: 'ScoreView', keys: ['ScoreViewOutput'] },
    { type: 'iniRemove', file: path.join(ROOT, 'Table.vpx'), section: 'ScoreView', keys: ['ScoreViewOutput'] },
    { type: 'registrySet', rom: '..\\..\\Run', values: { showwindmd: 0 } },
    { type: 'registrySet', rom: 'afm_113b', values: { dmd_width: 0 } },
    { type: 'registrySet', rom: 'afm_113b', values: { showwindmd: 0.5 } },
    { type: 'xmlSet', file: XML, element: 'a/b', tag: 'HideDMD', value: '1' },
    { type: 'xmlSet', file: XML, element: 'afm', tag: 'HideGrill', value: '1' },
    { type: 'xmlSet', file: XML, element: 'afm', tag: 'HideDMD', value: '7' },
    { type: 'tableOption', file: INI, content: 'x', baseSha1: 'pas-une-empreinte' },
  ];
  for (const action of bad) assert.equal(validDmdRepair(action), false, JSON.stringify(action));
  const world = new World({ [INI]: '[ScoreView]\r\nScoreViewOutput = 0\r\n' });
  const outcome = applyDmdRepair(bad[0]!, 'x', world, NOW);
  assert.ok(!outcome.ok && outcome.reason === 'invalid');
  assert.equal(world.writes.length, 0);
  assert.equal(planDmdRepair(bad[1]!, world), 'invalid');
  assert.equal(validDmdRepair({ type: 'iniRemove', file: INI, section: 'Plugin.B2SLegacy', keys: ['B2SHideB2SDMD', 'B2SHideDMD'] }), true);
  assert.equal(validDmdRepair({ type: 'iniRemove', file: INI, section: 'DMD', keys: ['Profile2DotSize'] }), true);
});

test('une écriture qui échoue remet tout comme avant', () => {
  const world = new World({}, { 'afm_113b/dmd_pos_x': 5, 'afm_113b/dmd_pos_y': 7 });
  world.failOn = 'afm_113b/dmd_pos_y';
  const outcome = applyDmdRepair({ type: 'registrySet', rom: 'afm_113b', values: { dmd_pos_x: 0, dmd_pos_y: 0 } }, 'x', world, NOW);
  assert.ok(!outcome.ok && outcome.reason === 'failed');
  assert.match(outcome.message, /clé verrouillée/);
  assert.equal(world.registry.get('afm_113b/dmd_pos_x'), 5);
  assert.equal(world.registry.get('afm_113b/dmd_pos_y'), 7);
  const files = new World({ [INI]: '[ScoreView]\r\nScoreViewOutput = 0\r\n' });
  files.failOn = INI;
  const failed = applyDmdRepair(remove, 'x', files, NOW);
  assert.ok(!failed.ok);
  assert.equal(files.files.get(INI), '[ScoreView]\r\nScoreViewOutput = 0\r\n');
});

test('retour en arrière : remet l’ancien contenu, laisse ce qui a changé depuis', () => {
  const original = '[ScoreView]\r\nScoreViewOutput = 0\r\nScoreViewDisplay = 2\r\n';
  const world = new World({ [INI]: original }, { 'afm_113b/showwindmd': 1 });
  const a = applyDmdRepair(remove, 'a', world, NOW);
  const b = applyDmdRepair({ type: 'registrySet', rom: 'afm_113b', values: { showwindmd: 0 } }, 'b', world, NOW);
  assert.ok(a.ok && a.undo && b.ok && b.undo);
  const undoneA = undoDmdRepair(a.undo!, world);
  assert.deepEqual(undoneA, { restored: 1, kept: [], notRestored: [] });
  assert.equal(world.files.get(INI), original);
  const undoneB = undoDmdRepair(b.undo!, world);
  assert.equal(undoneB.restored, 1);
  assert.equal(world.registry.get('afm_113b/showwindmd'), 1);
  // Modifié depuis la réparation : on n'écrase pas.
  const c = applyDmdRepair(remove, 'c', world, NOW);
  assert.ok(c.ok && c.undo);
  world.files.set(INI, '[ScoreView]\r\nScoreViewDisplay = 3\r\n');
  const undoneC = undoDmdRepair(c.undo!, world);
  assert.deepEqual(undoneC.kept, ['Table.ini']);
  assert.equal(world.files.get(INI), '[ScoreView]\r\nScoreViewDisplay = 3\r\n');
  // Une valeur de registre qui n'existait pas ne se vide pas d'ici : dite, pas cachée.
  const fresh = new World();
  const created = applyDmdRepair({ type: 'registrySet', rom: 'afm_113b', values: { showwindmd: 0 } }, 'x', fresh, NOW);
  assert.ok(created.ok && created.undo);
  assert.deepEqual(undoDmdRepair(created.undo!, fresh), { restored: 0, kept: [], notRestored: ['afm_113b\\showwindmd'] });
});

test('de la fiche à la réparation : tout ce qui cache ou double le DMD est réparé, relu, et la fiche ne le voit plus', () => {
  const script = [SCRIPT, 'Sub Table1_OptionEvent(ByVal e)', '  x = Table1.Option("DMD Type", 0, 1, 1, 0, 0, Array("Desktop DMD", "FlexDMD"))', 'End Sub', ''].join('\r\n');
  const world = new World(
    { [INI]: '[ScoreView]\r\nScoreViewOutput = 0\r\n\r\n[Plugin.B2SLegacy]\r\nB2SHideB2SDMD = true\r\n' },
    { 'afm_113b/showwindmd': 1, 'afm_113b/dmd_pos_x': 0xfffff000, 'afm_113b/dmd_pos_y': 10, 'afm_113b/dmd_width': 400, 'afm_113b/dmd_height': 120 },
  );
  const options = { folder: FOLDER, base: 'Table' };
  const before = dmdUsed({ script }, options, world.reads());
  assert.deepEqual(before.findings.map((f) => f.id).sort(), ['b2sHidesDmd', 'desktopOption', 'pinmameOutside', 'scoreViewOff']);

  const runs = applyDmdRepairs(before.findings, world, { now: NOW });
  assert.equal(runs.length, 4);
  assert.ok(runs.every((r) => r.outcome.ok && r.outcome.verified), JSON.stringify(runs.map((r) => r.outcome)));
  assert.equal(runs[0]!.finding.id, 'desktopOption', 'l’option de table réécrit le .ini en entier : elle passe la première');

  // Le DMD de VPX est revenu et la fenêtre de PinMAME, ramenée à l'écran, le double : la fiche le dit à la passe suivante.
  const after = dmdUsed({ script }, options, world.reads());
  assert.deepEqual(after.findings.map((f) => f.id), ['pinmameDouble']);
  assert.match(world.files.get(INI)!, /DMD_Type = 1/);
  assert.doesNotMatch(world.files.get(INI)!, /ScoreViewOutput|B2SHideB2SDMD/);
  assert.equal(world.registry.get('afm_113b/dmd_pos_x'), 0);
  const second = applyDmdRepairs(after.findings, world, { now: NOW });
  assert.ok(second.every((r) => r.outcome.ok && r.outcome.verified));
  assert.deepEqual(dmdUsed({ script }, options, world.reads()).findings, []);
});

test('les constats « info » ne sont réparés que sur demande', () => {
  const xmlText = '<B2STableSettings><afm_113b><HideDMD>0</HideDMD></afm_113b></B2STableSettings>';
  const world = new World({ [XML]: xmlText });
  const found = dmdUsed({ script: SCRIPT }, { folder: FOLDER, base: 'Table', b2sSettings: XML }, world.reads());
  assert.deepEqual(found.findings.map((f) => f.severity), ['info']);
  assert.deepEqual(applyDmdRepairs(found.findings, world, { now: NOW }), []);
  const runs = applyDmdRepairs(found.findings, world, { includeInfo: true, now: NOW });
  assert.equal(runs.length, 1);
  assert.equal(world.files.get(XML), xmlText.replace('<HideDMD>0', '<HideDMD>1'));
});

test('journal : se range dans les données, garde les trente dernières, et revient en arrière par son numéro', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-dmd-rep-'));
  try {
    const world = new World({ [INI]: '[ScoreView]\r\nScoreViewOutput = 0\r\n' });
    const outcome = repairDmdAndRecord(remove, 'Retirer ScoreViewOutput', world, dir, NOW);
    assert.ok(outcome.ok && outcome.undo);
    assert.deepEqual(readDmdRepairJournal(dir).entries.map((e) => e.label), ['Retirer ScoreViewOutput']);
    // Déjà en ordre : rien n'entre au journal.
    repairDmdAndRecord(remove, 'encore', world, dir, NOW);
    assert.equal(readDmdRepairJournal(dir).entries.length, 1);

    const result = undoDmdRepairById(dir, outcome.undo!.id, world);
    assert.equal(result?.restored, 1);
    assert.equal(world.files.get(INI), '[ScoreView]\r\nScoreViewOutput = 0\r\n');
    assert.equal(readDmdRepairJournal(dir).entries.length, 0);
    assert.equal(undoDmdRepairById(dir, 'inconnu', world), undefined);

    for (let i = 0; i < 35; i++) recordDmdRepair(dir, { id: `id${i}`, at: NOW.toISOString(), label: `r${i}`, files: [], registry: [] });
    const entries = readDmdRepairJournal(dir).entries;
    assert.equal(entries.length, 30);
    assert.equal(entries[0]!.id, 'id5');
    forgetDmdRepair(dir, 'id5');
    assert.equal(readDmdRepairJournal(dir).entries.length, 29);
    // Journal abîmé : vide, sans planter.
    fs.writeFileSync(path.join(dir, 'reparations-dmd.json'), '{ pas du json');
    assert.deepEqual(readDmdRepairJournal(dir), { version: 1, entries: [] });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
