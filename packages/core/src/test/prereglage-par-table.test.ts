// Pré-réglage de VPX par table (14/12/2026). Rapport d'un joueur : Last Action Hero à 35 i/s en Performance sur un
// playfield 4K, les autres tables fluides. Invariants : le choix d'une table ne vaut que pour elle et s'applique par un INI
// à part (l'INI de la borne n'est jamais changé pour une table) ; ce que VPX change pendant la partie revient à la borne,
// sans y faire passer le mode de la table (une valeur réécrite 1 → 1.000000 n'est pas un changement) ; le mode Auto
// apprend par table, une table lourde descend seule, la borne suit la plupart des tables ; une table au mode fixe n'est
// jamais mesurée ; « La table rame » propose de passer cette table seule en mode plus léger.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test, type TestContext } from 'node:test';
import {
  autoReference,
  IniDocument,
  initialQuality,
  lighterTableLevel,
  QUALITY_LEVELS,
  qualitySettings,
  recordingIniCarryBack,
  resolveTableQuality,
  separateIniCarryBack,
  t,
  TABLE_QUALITY_CHOICES,
  tableAutoStart,
  tableQualityIniText,
  tn,
  writeFileAtomic,
  type QualityChoice,
  type QualityLevel,
  type QualityState,
  type TableEntry,
  type TableQualityChoice,
  type TableQualityEntry,
  type TableQualityPlan,
} from '../index';
import { slowTableFinding } from '../slowtable';
import { parseVpxCadence, recordGameCadence } from '../vpxcadence';
import { REPO_ROOT } from './i18n-scan';

interface View {
  heading: string;
  lead?: string;
  actions: { label: string; detail?: string; tone?: string; icon?: string; run(): void }[];
}
interface SeparateIni {
  ini: string;
  base: string;
  launched: string;
  plan: TableQualityPlan;
}
const quality = require(path.join(REPO_ROOT, 'app', 'dist', 'qualite-vpx.js')) as {
  prepareQuality(dataDir: string, iniPath: string, gameIniPath?: string): string | undefined;
  chooseQuality(dataDir: string, iniPath: string, choice: QualityChoice): QualityLevel | undefined;
  readQualityState(dataDir: string, iniPath?: string): QualityState | undefined;
  createVpxPresetsMenu(host: { library: { openCustom(build: () => View, at?: number): void; openSystem(): void }; dataDir(): string; iniPath(): string; byTable?: { detail(): string; open(back: () => void): void } }): { open(): void };
};
const app = require(path.join(REPO_ROOT, 'app', 'dist', 'qualite-vpx-table.js')) as {
  readTableQualities(dataDir: string): Record<string, TableQualityEntry>;
  tableQualityChoice(dataDir: string, tableId: string): TableQualityChoice;
  chooseTableQuality(dataDir: string, tableId: string, choice: TableQualityChoice): void;
  planTableQuality(dataDir: string, iniPath: string, tableId: string): TableQualityPlan;
  prepareTableQualityIni(dataDir: string, iniPath: string, table: TableEntry): SeparateIni | undefined;
  noteTableQualityLaunched(r: SeparateIni): void;
  finishTableQualityIni(r: SeparateIni, table: TableEntry): void;
  applyTableQualityTo(dataDir: string, iniPath: string, table: TableEntry, copy: string): TableQualityPlan | undefined;
  playedTableQuality(dataDir: string, iniPath: string, tableId: string, tableFile: string): QualityLevel | 'custom' | undefined;
  tableQualityAfterGame(dataDir: string, lines: readonly string[], iniPath: string, tableId: string, tableFile: string): string | undefined;
  tableQualitySummary(dataDir: string, iniPath: string, tableId: string): string;
  createTableQualityMenu(host: { library: { openCustom(build: () => View, at?: number): void; kept<T>(key: string, read: () => T): T }; dataDir(): string; iniPath(): string; tables(): readonly TableEntry[] }): {
    open(table: TableEntry, back: () => void): void;
    detail(table: TableEntry): string;
    openByTable(back: () => void): void;
    byTableDetail(): string;
  };
};
const facts = require(path.join(REPO_ROOT, 'app', 'dist', 'tech-facts.js')) as { saveTechFacts(dataDir: string, value: unknown): void };

const machine = { vramMb: 8 * 1024, width: 1920, height: 1080, hz: 60 };
const start = initialQuality(machine).level;
const values = (level: QualityLevel) => Object.fromEntries(qualitySettings(level).map((s) => [s.key, s.value]));
const player = (file: string) => {
  const doc = IniDocument.parse(fs.readFileSync(file, 'utf8'));
  return (key: string) => doc.get('Player', key);
};
/** Bilan de la carte graphique d'une partie : `load` fois le temps disponible par image. */
const gpu = (load: number) => [`GPU frame end: frames=30000 mean=1.00ms p50=1.00ms p95=${(load * 8.34).toFixed(2)}ms max=30.00ms budget=8.34ms`];

function fixture(ctx: TestContext, text = '[Player]\nBGSet = 1\n') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-vpx-par-table-'));
  ctx.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dataDir = path.join(root, 'data');
  fs.mkdirSync(dataDir);
  const ini = path.join(root, 'VPinballX.ini');
  writeFileAtomic(ini, text);
  facts.saveTechFacts(dataDir, { at: new Date().toISOString(), pc: { gpus: [{ name: 'Carte de test', memory: 8 * 1024 ** 3 }] }, displays: [{ role: 'playfield', name: 'Écran de test', width: machine.width, height: machine.height, hz: machine.hz, rotation: 0, primary: true }] });
  const table = (id: string): TableEntry => {
    const file = path.join(root, `${id}.vpx`);
    fs.writeFileSync(file, '');
    return { id, title: id, file } as TableEntry;
  };
  return { root, dataDir, ini, table };
}

test('plan d’une table : comme la borne par défaut, son mode fixe sinon, Auto appris par machine', () => {
  const general: QualityState = { choice: 'equilibre' };
  assert.deepEqual(resolveTableQuality(general, undefined, 'm', 'performance'), { kind: 'general', separate: false });
  assert.deepEqual(resolveTableQuality(general, { choice: 'leger' }, 'm', 'performance'), { kind: 'level', level: 'leger', auto: false, separate: true });
  assert.equal(resolveTableQuality(general, { choice: 'equilibre' }, 'm', 'performance').separate, false, 'même mode que la borne : pas d’INI à part');
  assert.deepEqual(resolveTableQuality(general, { choice: 'custom' }, 'm', 'performance'), { kind: 'custom', separate: true });
  assert.deepEqual(resolveTableQuality({ choice: 'custom' }, { choice: 'custom' }, 'm', 'performance'), { kind: 'custom', separate: false });
  // Auto : le mode appris sur cette machine, sinon le départ ; appris sur une autre machine, il ne compte plus.
  const auto: QualityState = { choice: 'auto', level: 'equilibre' };
  assert.deepEqual(resolveTableQuality(auto, undefined, 'm', 'equilibre'), { kind: 'level', level: 'equilibre', auto: true, separate: false });
  assert.deepEqual(resolveTableQuality(auto, { auto: { level: 'leger', machine: 'm' } }, 'm', 'equilibre'), { kind: 'level', level: 'leger', auto: true, separate: true });
  assert.equal(resolveTableQuality(auto, { auto: { level: 'leger', machine: 'autre' } }, 'm', 'equilibre').separate, false);
  // Un mode fixe garde la priorité sur ce que le mode Auto a appris (retrouvé en revenant à Auto).
  assert.deepEqual(resolveTableQuality(auto, { choice: 'ultra', auto: { level: 'leger', machine: 'm' } }, 'm', 'equilibre'), { kind: 'level', level: 'ultra', auto: false, separate: true });
  // Borne en mode fixe, table en Auto : elle apprend seule.
  assert.deepEqual(resolveTableQuality(general, { choice: 'auto' }, 'm', 'performance'), { kind: 'level', level: 'performance', auto: true, separate: true });
  assert.deepEqual(TABLE_QUALITY_CHOICES, ['general', 'auto', ...QUALITY_LEVELS, 'custom']);
});

test('mode de la borne en Auto : celui de plus de la moitié des tables qui la suivent, dès trois tables', () => {
  const at = (level: QualityLevel, extra: Partial<TableQualityEntry> = {}): TableQualityEntry => ({ auto: { level, machine: 'm' }, ...extra });
  assert.equal(autoReference([], 'm', 'equilibre'), 'equilibre');
  assert.equal(autoReference([at('leger')], 'm', 'equilibre'), 'equilibre', 'une table lourde seule ne fait pas descendre la borne');
  assert.equal(autoReference([at('qualite'), at('qualite'), at('leger')], 'm', 'equilibre'), 'qualite');
  assert.equal(autoReference([at('qualite'), at('leger'), at('performance')], 'm', 'equilibre'), 'equilibre', 'pas de majorité : la borne garde son mode');
  assert.equal(autoReference([at('leger', { choice: 'leger' }), at('leger', { choice: 'auto' }), at('ultra'), at('ultra'), at('ultra')], 'm', 'equilibre'), 'ultra', 'les tables à leur propre choix ne comptent pas');
  assert.equal(autoReference([{ auto: { level: 'leger', machine: 'autre' } }], 'm', 'equilibre'), 'equilibre', 'autre machine');
  assert.deepEqual(tableAutoStart('qualite', 'equilibre'), { level: 'qualite', trial: true }, 'au-dessus du départ de la machine : à l’essai');
  assert.deepEqual(tableAutoStart('performance', 'equilibre'), { level: 'performance' });
});

test('INI à part : les clés du mode de la table, MaxTexDimension du joueur rendu hors de Léger', () => {
  const base = '[Player]\nBGSet = 1\nMaxTexDimension = 2048\nAAFactor = 0.75\n';
  // La borne en Léger (MaxTexDimension écrit par le pré-réglage), la table en Ultra : la valeur du joueur revient (absente).
  const ultra = IniDocument.parse(tableQualityIniText(base, { kind: 'level', level: 'ultra', auto: false, separate: true }, { MaxTexDimension: null }, values('leger')));
  for (const [key, value] of Object.entries(values('ultra'))) assert.equal(ultra.get('Player', key), value, key);
  assert.equal(ultra.get('Player', 'MaxTexDimension'), undefined);
  assert.equal(ultra.get('Player', 'BGSet'), '1', 'les autres réglages restent ceux de la borne');
  // Personnalisé : les valeurs du joueur.
  const custom = IniDocument.parse(tableQualityIniText(base, { kind: 'custom', separate: true }, { AAFactor: '1.25', FXAA: null, MaxTexDimension: '8192' }, values('leger')));
  assert.deepEqual([custom.get('Player', 'AAFactor'), custom.get('Player', 'FXAA'), custom.get('Player', 'MaxTexDimension')], ['1.25', undefined, '8192']);
  assert.equal(tableQualityIniText(base, { kind: 'general', separate: false }, {}, undefined), base);
});

test('retour de l’INI à part : ce que VPX change revient, jamais une valeur réécrite sous une autre forme', () => {
  const launched = '[Player]\nAAFactor = 0.75\nFXAA = 1\nBGSet = 1\n';
  const after = '[Player]\nAAFactor = 0.750000\nFXAA = 1\nBGSet = 2\n[Standalone]\nNew = \n';
  assert.deepEqual(separateIniCarryBack(launched, after), [{ section: 'Player', key: 'BGSet', value: '2' }]);
  assert.deepEqual(separateIniCarryBack(launched, ''), [], 'INI vidé par un plantage : rien');
  // L'enregistrement d'une partie (recordingini.ts) : même règle, sinon le mode de la table passerait dans la borne.
  assert.deepEqual(recordingIniCarryBack('[Player]\nAAFactor = 1\nPlumbEnabled = 0\n', '[Player]\nAAFactor = 1.000000\nPlumbEnabled = 0\n'), []);
});

test('le choix d’une table s’applique par un INI à part ; l’INI de la borne ne change pas', (ctx) => {
  const b = fixture(ctx);
  quality.chooseQuality(b.dataDir, b.ini, 'equilibre');
  quality.prepareQuality(b.dataDir, b.ini);
  const lah = b.table('Last Action Hero');
  const other = b.table('Autre table');
  assert.equal(app.tableQualityChoice(b.dataDir, lah.id), 'general');
  assert.equal(app.prepareTableQualityIni(b.dataDir, b.ini, lah), undefined, 'sans choix : l’INI de la borne');
  app.chooseTableQuality(b.dataDir, lah.id, 'leger');
  const before = fs.readFileSync(b.ini, 'utf8');
  const separate = app.prepareTableQualityIni(b.dataDir, b.ini, lah)!;
  assert.ok(separate);
  assert.notEqual(path.resolve(separate.ini), path.resolve(b.ini));
  const own = player(separate.ini);
  for (const [key, value] of Object.entries(values('leger'))) assert.equal(own(key), value, key);
  assert.equal(own('BGSet'), '1');
  assert.equal(fs.readFileSync(b.ini, 'utf8'), before, 'INI de la borne intact');
  assert.equal(app.prepareTableQualityIni(b.dataDir, b.ini, other), undefined, 'les autres tables suivent la borne');
  assert.equal(app.playedTableQuality(b.dataDir, b.ini, lah.id, lah.file), 'leger');
  assert.equal(app.playedTableQuality(b.dataDir, b.ini, other.id, other.file), 'equilibre');
  // VPX réécrit ses valeurs en quittant, et le joueur a changé un réglage en partie : seul ce réglage revient.
  app.noteTableQualityLaunched(separate);
  const played = IniDocument.parse(fs.readFileSync(separate.ini, 'utf8'));
  played.set('Player', 'AAFactor', '0.750000');
  played.set('Player', 'BGSet', '3');
  writeFileAtomic(separate.ini, played.toString());
  app.finishTableQualityIni(separate, lah);
  const borne = player(b.ini);
  assert.equal(borne('BGSet'), '3');
  assert.equal(borne('AAFactor'), values('equilibre').AAFactor, 'le mode de la table ne passe pas dans la borne');
  assert.equal(borne('MaxTexDimension'), undefined);
  quality.prepareQuality(b.dataDir, b.ini);
  assert.equal(quality.readQualityState(b.dataDir, b.ini)?.choice, 'equilibre', 'la borne reste en Équilibré');
  // Retour à « Comme la borne » : plus d'INI à part.
  app.chooseTableQuality(b.dataDir, lah.id, 'general');
  assert.equal(app.prepareTableQualityIni(b.dataDir, b.ini, lah), undefined);
});

test('INI déjà à part (double d’une partie entre amis, enregistrement) : le mode de la table y est écrit', (ctx) => {
  const b = fixture(ctx);
  quality.chooseQuality(b.dataDir, b.ini, 'qualite');
  const lah = b.table('Last Action Hero');
  const copy = path.join(b.root, 'double.ini');
  fs.copyFileSync(b.ini, copy);
  assert.equal(app.applyTableQualityTo(b.dataDir, b.ini, lah, copy), undefined);
  app.chooseTableQuality(b.dataDir, lah.id, 'performance');
  assert.equal(app.applyTableQualityTo(b.dataDir, b.ini, lah, copy)?.kind, 'level');
  assert.equal(player(copy)('PFReflection'), values('performance').PFReflection);
  assert.equal(player(b.ini)('PFReflection'), values('qualite').PFReflection);
});

test('mode Auto par table : la table lourde descend seule, la borne et les autres tables gardent leur mode', (ctx) => {
  const b = fixture(ctx);
  quality.chooseQuality(b.dataDir, b.ini, 'auto');
  quality.prepareQuality(b.dataDir, b.ini);
  const borne = quality.readQualityState(b.dataDir, b.ini)!.level!;
  assert.equal(borne, start);
  const lah = b.table('Last Action Hero');
  const easy = b.table('Table légère');
  // Une partie très au-dessus du temps disponible : un cran plus bas, pour elle seule.
  const line = app.tableQualityAfterGame(b.dataDir, gpu(2.4), b.ini, lah.id, lah.file);
  assert.match(line ?? '', /pour cette table/);
  const lower = QUALITY_LEVELS[QUALITY_LEVELS.indexOf(start) - 1]!;
  assert.deepEqual(app.planTableQuality(b.dataDir, b.ini, lah.id), { kind: 'level', level: lower, auto: true, separate: true });
  app.tableQualityAfterGame(b.dataDir, gpu(0.6), b.ini, easy.id, easy.file);
  app.tableQualityAfterGame(b.dataDir, gpu(0.6), b.ini, b.table('Troisième').id, b.table('Troisième').file);
  assert.equal(quality.readQualityState(b.dataDir, b.ini)?.level, start, 'la borne suit la plupart des tables');
  assert.equal(app.planTableQuality(b.dataDir, b.ini, easy.id).separate, false);
  // Jusqu'à Léger, puis plus bas rien.
  for (let i = 0; i < 4; i++) app.tableQualityAfterGame(b.dataDir, gpu(2.4), b.ini, lah.id, lah.file);
  assert.equal((app.planTableQuality(b.dataDir, b.ini, lah.id) as { level: QualityLevel }).level, 'leger');
  assert.match(app.tableQualitySummary(b.dataDir, b.ini, lah.id), new RegExp(t('Léger')));
  // Une table au mode fixe n'est jamais mesurée ; le .ini de la table qui surcharge les clés non plus.
  app.chooseTableQuality(b.dataDir, easy.id, 'ultra');
  const fixed = JSON.stringify(app.readTableQualities(b.dataDir)[easy.id]);
  assert.equal(app.tableQualityAfterGame(b.dataDir, gpu(2.4), b.ini, easy.id, easy.file), undefined);
  assert.equal(JSON.stringify(app.readTableQualities(b.dataDir)[easy.id]), fixed);
  const third = b.table('Surchargée');
  writeFileAtomic(path.join(b.root, 'Surchargée.ini'), '[Player]\nAAFactor = 1.5\n');
  assert.equal(app.tableQualityAfterGame(b.dataDir, gpu(2.4), b.ini, third.id, third.file), undefined);
  assert.equal(app.readTableQualities(b.dataDir)[third.id], undefined);
});

test('borne en mode fixe, table en Auto : elle apprend seule, sans toucher à la borne', (ctx) => {
  const b = fixture(ctx);
  quality.chooseQuality(b.dataDir, b.ini, 'equilibre');
  const lah = b.table('Last Action Hero');
  assert.equal(app.tableQualityAfterGame(b.dataDir, gpu(2.4), b.ini, lah.id, lah.file), undefined, 'sans choix : la borne fixe ne bouge pas');
  app.chooseTableQuality(b.dataDir, lah.id, 'auto');
  app.tableQualityAfterGame(b.dataDir, gpu(2.4), b.ini, lah.id, lah.file);
  const plan = app.planTableQuality(b.dataDir, b.ini, lah.id);
  assert.equal(plan.kind === 'level' && plan.auto && QUALITY_LEVELS.indexOf(plan.level) < QUALITY_LEVELS.indexOf(start), true);
  assert.equal(quality.readQualityState(b.dataDir, b.ini)?.choice, 'equilibre');
});

test('fichier des tables abîmé ou incohérent : chaque table suit la borne', (ctx) => {
  const b = fixture(ctx);
  const file = path.join(b.dataDir, 'qualite-vpx-tables.json');
  for (const text of ['{', '[]', '{"tables":[]}', JSON.stringify({ tables: { a: { choice: 'turbo' }, b: { auto: { level: 'leger' } }, c: 'x' } })]) {
    writeFileAtomic(file, text);
    assert.deepEqual(Object.keys(app.readTableQualities(b.dataDir)), [], text);
    assert.equal(app.tableQualityChoice(b.dataDir, 'a'), 'general');
  }
});

test('écrans : la liste de la fiche, et « Par table » dans les pré-réglages', (ctx) => {
  const b = fixture(ctx);
  quality.chooseQuality(b.dataDir, b.ini, 'equilibre');
  const lah = b.table('Last Action Hero');
  let view: View | undefined;
  // kept lit tel quel, comme la bibliothèque hors construction : chaque écran ouvert relit le disque.
  const host = { library: { openCustom: (build: () => View) => { view = build(); }, kept: <T>(_key: string, read: () => T): T => read() }, dataDir: () => b.dataDir, iniPath: () => b.ini, tables: () => [lah] };
  const menu = app.createTableQualityMenu(host);
  assert.equal(menu.byTableDetail(), t('Toutes les tables suivent la borne'));
  menu.open(lah, () => {});
  const labels = view!.actions.map((a) => a.label);
  assert.deepEqual(labels, [t('Comme la borne'), t('Auto pour cette table'), t('Léger'), t('Performance'), t('Équilibré'), t('Qualité'), t('Ultra'), t('Personnalisé'), t('Retour')]);
  assert.equal(view!.actions[0]!.tone, 'ok');
  const icons = view!.actions.map((a) => a.icon);
  assert.equal(new Set(icons).size, icons.length, 'une icône par ligne');
  view!.actions[2]!.run();
  assert.equal(app.tableQualityChoice(b.dataDir, lah.id), 'leger');
  assert.equal(view!.actions[2]!.tone, 'ok');
  assert.equal(menu.detail(lah), t('Léger'));
  assert.equal(menu.byTableDetail(), tn(1, '{n} table avec son propre mode', '{n} tables avec leur propre mode', { n: 1 }));
  // « Par table » : la table y est, et y mène à sa liste.
  let presets: View | undefined;
  quality.createVpxPresetsMenu({ library: { openCustom: (build) => { presets = build(); }, openSystem() {} }, dataDir: () => b.dataDir, iniPath: () => b.ini, byTable: { detail: () => menu.byTableDetail(), open: (back) => menu.openByTable(back) } }).open();
  const entry = presets!.actions.find((a) => a.label === t('Par table'))!;
  assert.ok(entry);
  const presetIcons = presets!.actions.map((a) => a.icon);
  assert.equal(new Set(presetIcons).size, presetIcons.length, 'une icône par ligne');
  entry.run();
  assert.equal(view!.heading, t('Par table'));
  assert.deepEqual(view!.actions.map((a) => a.label), [lah.title, t('Retour')]);
  assert.equal(view!.actions[0]!.detail, t('Léger'));
});

const RAME = "2026-12-13 21:10:00.000 INFO  [Main] [CyberPinballDmd:`anonymous-namespace'::direBilan@287] Cadence end: frames=21000 duration=600.0s fps=35.0 p50=28ms p95=45ms p99=60ms max=90ms late=40.0% stalls=0 worst10s=22.0fps mem=3000MB";

test('« La table rame » : un bouton passe cette table seule en mode plus léger', (ctx) => {
  const logs = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-vpx-par-table-rame-'));
  ctx.after(() => fs.rmSync(logs, { recursive: true, force: true }));
  let n = 0;
  const finding = (gpuStats: Parameters<typeof recordGameCadence>[10]) => {
    const file = path.join(logs, `Table ${++n}.vpx`);
    recordGameCadence(logs, file, parseVpxCadence(RAME)!, 60, new Date(`2026-12-13T21:${String(n).padStart(2, '0')}:00Z`), false, [], undefined, undefined, undefined, gpuStats);
    return slowTableFinding(logs, file)!;
  };
  const perf = finding({ gpuLoad: 60 / 16.7, quality: 'performance' });
  assert.deepEqual(perf.command, { id: 'tableQualityLighter', label: t('Passer cette table en Léger'), level: 'leger' });
  assert.match(perf.detail, /les autres tables gardent le pré-réglage de la borne/);
  assert.doesNotMatch(perf.detail, /Menu système/, 'plus de conseil de changer toute la borne');
  assert.deepEqual(finding({ gpuLoad: 1.5, quality: 'ultra' }).command?.level, 'performance');
  assert.equal(finding({ gpuLoad: 1.5, quality: 'leger' }).command, undefined);
  assert.equal(finding({ gpuLoad: 0.4, quality: 'performance' }).command, undefined, 'carte graphique à l’aise');
  assert.deepEqual([lighterTableLevel('custom'), lighterTableLevel(undefined), lighterTableLevel('equilibre'), lighterTableLevel('leger')], ['leger', 'leger', 'performance', undefined]);
});
