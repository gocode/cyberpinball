// Pré-réglage « Léger » (14/12/2026). Rapport d'un joueur : playfield 4K rendu en 2160x3840 par une carte de 8 Go ;
// sur une table lourde, VPX occupait 9,8 Go de mémoire vidéo et la carte mettait 60 ms par image (35 i/s, creux à 22),
// déjà en Performance, le plus léger d'alors. Invariants : Léger est Performance avec l'image calculée à 75 % et des
// textures de 2048 pixels au plus, dans les bornes de VPX ; MaxTexDimension n'est géré que par Léger (la valeur du
// joueur revient en le quittant, et reste la sienne dans les autres modes) ; un ancien état reste valable ; le mode
// Auto ne choisit pas Léger seul ; le constat « La table rame » propose un mode plus léger quand la carte graphique
// saturait pendant la partie, jamais sans mesure ni déjà en Léger.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test, type TestContext } from 'node:test';
import {
  adaptQuality,
  IniDocument,
  initialQuality,
  QUALITY_AUTO,
  QUALITY_AUTO_FLOOR,
  QUALITY_KEYS,
  QUALITY_LEVELS,
  qualitySettings,
  t,
  writeFileAtomic,
  type GpuFrameStats,
  type QualityChoice,
  type QualityLevel,
  type QualityState,
} from '../index';
import { slowTableFinding } from '../slowtable';
import { parseVpxCadence, recordGameCadence } from '../vpxcadence';
import { REPO_ROOT } from './i18n-scan';

interface PresetsView {
  actions: { label: string; tone?: string; detail?: string; run(): void }[];
}
const app = require(path.join(REPO_ROOT, 'app', 'dist', 'qualite-vpx.js')) as {
  prepareQuality(dataDir: string, iniPath: string, gameIniPath?: string): string | undefined;
  chooseQuality(dataDir: string, iniPath: string, choice: QualityChoice): QualityLevel | undefined;
  readQualityState(dataDir: string, iniPath?: string): QualityState | undefined;
  playedQuality(dataDir: string, iniPath: string, tableFile: string): QualityLevel | 'custom' | undefined;
  createVpxPresetsMenu(host: { library: { openCustom(build: () => PresetsView, at?: number): void; openSystem(): void }; dataDir(): string; iniPath(): string }): { open(): void };
};
const keyOf = (file: string) => path.resolve(file).toLowerCase();
const tex = (file: string) => IniDocument.parse(fs.readFileSync(file, 'utf8')).get('Player', 'MaxTexDimension');

function fixture(ctx: TestContext, text = '') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-vpx-leger-'));
  ctx.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dataDir = path.join(root, 'data');
  fs.mkdirSync(dataDir);
  const ini = path.join(root, 'VPinballX.ini');
  writeFileAtomic(ini, text);
  return { root, dataDir, ini, stateFile: path.join(dataDir, 'qualite-vpx.json') };
}

test('Léger : Performance, image calculée à 75 % et textures de 2048 pixels au plus, dans les bornes de VPX', () => {
  const values = (level: QualityLevel) => Object.fromEntries(qualitySettings(level).map((s) => [s.key, s.value]));
  assert.equal(QUALITY_LEVELS[0], 'leger', 'le plus léger en tête');
  assert.deepEqual(values('leger'), { ...values('performance'), AAFactor: '0.75', MaxTexDimension: '2048' });
  assert.deepEqual(values('performance'), { AAFactor: '1', MSAASamples: '0', FXAA: '1', Sharpen: '0', PFReflection: '2', DisableAO: '1', DynamicAO: '0', ForceBloomOff: '1' }, 'Performance inchangé');
  assert.ok(QUALITY_KEYS.includes('MaxTexDimension'));
  const schema = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'packages', 'installer', 'vpx-settings', '10.8.1-5436.json'), 'utf8')) as { settings: { key: string; min?: number; max?: number; default?: unknown }[] };
  const limit = schema.settings.find((s) => s.key === 'MaxTexDimension')!;
  assert.deepEqual([limit.min, limit.max, limit.default], [512, 16384, 16384]);
  const aa = schema.settings.find((s) => s.key === 'AAFactor')!;
  assert.ok(Number(values('leger').AAFactor) >= aa.min! && Number(values('leger').AAFactor) < 1);
});

test('mode Auto : jamais Léger au départ, mais il y descend depuis Performance quand la carte graphique sature, et en remonte', () => {
  assert.equal(QUALITY_AUTO_FLOOR, 'leger');
  for (const vram of [undefined, 1, 2, 4, 8, 16]) {
    for (const [w, h, hz] of [[1920, 1080, 60], [3840, 2160, 120], [undefined, undefined, undefined]] as const) {
      assert.notEqual(initialQuality({ vramMb: vram && vram * 1024, width: w, height: h, hz }).level, 'leger', `${vram} Go, ${w}x${h}`);
    }
  }
  const gpu = (load: number): GpuFrameStats => ({ frames: 20000, meanMs: load * 8, p50Ms: load * 8, p95Ms: load * 8.34, maxMs: 30, budgetMs: 8.34 });
  // Le rapport d'origine : Performance, GPU à 60 ms pour 16,7 (bien au-dessus) : une seule partie suffit.
  let r = adaptQuality({ choice: 'auto', level: 'performance' }, gpu(QUALITY_AUTO.farOver + 2));
  assert.deepEqual([r.change?.from, r.change?.to], ['performance', 'leger']);
  // Juste au-dessus du seuil : deux parties sur trois.
  r = adaptQuality({ choice: 'auto', level: 'performance' }, gpu(1.0));
  assert.equal(r.change, undefined, 'une partie un peu au-dessus ne suffit pas');
  r = adaptQuality(r.state, gpu(1.0));
  assert.equal(r.change?.to, 'leger');
  // Plancher : Léger ne descend plus.
  let state = r.state;
  r = adaptQuality(state, gpu(QUALITY_AUTO.farOver + 2));
  assert.equal(r.change, undefined, 'rien sous Léger');
  // De la marge revenue : Performance à l'essai ; s'il peine, retour à Léger, qui devient le plafond.
  state = { choice: 'auto', level: 'leger' };
  for (let i = 0; i < QUALITY_AUTO.gamesToRaise; i++) {
    r = adaptQuality(state, gpu(0.3));
    state = r.state;
  }
  assert.deepEqual([r.change?.to, state.trial], ['performance', true]);
  r = adaptQuality(state, gpu(1.0));
  assert.deepEqual([r.change?.to, r.state.ceiling], ['leger', 'leger']);
  assert.equal(adaptQuality({ choice: 'leger', level: 'leger' }, gpu(3)).change, undefined, 'un mode fixe ne bouge pas');
});

test('MaxTexDimension : écrit par Léger, la valeur du joueur revient en le quittant', (ctx) => {
  const b = fixture(ctx, '[Player]\nMaxTexDimension = 4096\nBGSet = 1\n');
  app.chooseQuality(b.dataDir, b.ini, 'performance');
  assert.equal(tex(b.ini), '4096', 'Performance ne touche pas aux textures');
  app.chooseQuality(b.dataDir, b.ini, 'leger');
  assert.equal(tex(b.ini), '2048');
  assert.equal(IniDocument.parse(fs.readFileSync(b.ini, 'utf8')).get('Player', 'AAFactor'), '0.75');
  app.prepareQuality(b.dataDir, b.ini);
  assert.equal(app.readQualityState(b.dataDir, b.ini)?.choice, 'leger', 'ses propres valeurs ne passent pas en Personnalisé');
  app.chooseQuality(b.dataDir, b.ini, 'equilibre');
  assert.equal(tex(b.ini), '4096', 'retour de la valeur du joueur');
  // Changée à la main hors de Léger : à lui, gardée, et c'est elle qui revient après un passage par Léger.
  const doc = IniDocument.parse(fs.readFileSync(b.ini, 'utf8'));
  doc.set('Player', 'MaxTexDimension', '8192');
  writeFileAtomic(b.ini, doc.toString());
  app.prepareQuality(b.dataDir, b.ini);
  assert.equal(app.readQualityState(b.dataDir, b.ini)?.choice, 'equilibre', 'une clé que le mode ne gère pas n’est pas un changement à la main');
  assert.equal(tex(b.ini), '8192');
  app.chooseQuality(b.dataDir, b.ini, 'leger');
  app.chooseQuality(b.dataDir, b.ini, 'auto');
  assert.equal(tex(b.ini), '8192');
  assert.equal(IniDocument.parse(fs.readFileSync(b.ini, 'utf8')).get('Player', 'BGSet'), '1', 'les autres réglages restent');
});

test('MaxTexDimension absent avant Léger : retiré en le quittant (défaut de VPX) ; Personnalisé le restaure aussi', (ctx) => {
  const b = fixture(ctx, '[Player]\nFXAA = 3\n');
  app.chooseQuality(b.dataDir, b.ini, 'leger');
  assert.equal(tex(b.ini), '2048');
  app.chooseQuality(b.dataDir, b.ini, 'performance');
  assert.equal(tex(b.ini), undefined);
  app.chooseQuality(b.dataDir, b.ini, 'leger');
  app.chooseQuality(b.dataDir, b.ini, 'custom');
  assert.equal(tex(b.ini), undefined);
  assert.equal(IniDocument.parse(fs.readFileSync(b.ini, 'utf8')).get('Player', 'FXAA'), '3');
});

test('textures changées à la main en Léger : Personnalisé, plus rien d’écrit', (ctx) => {
  const b = fixture(ctx);
  app.chooseQuality(b.dataDir, b.ini, 'leger');
  const doc = IniDocument.parse(fs.readFileSync(b.ini, 'utf8'));
  doc.set('Player', 'MaxTexDimension', '1024');
  writeFileAtomic(b.ini, doc.toString());
  app.prepareQuality(b.dataDir, b.ini);
  assert.equal(app.readQualityState(b.dataDir, b.ini)?.choice, 'custom');
  assert.equal(tex(b.ini), '1024');
});

test('état écrit avant Léger (sans MaxTexDimension) : toujours valable, la valeur du joueur est reprise de l’INI', (ctx) => {
  const b = fixture(ctx, '[Player]\nMaxTexDimension = 4096\n');
  const old = Object.fromEntries(QUALITY_KEYS.filter((k) => k !== 'MaxTexDimension').map((k) => [k, null]));
  const written = Object.fromEntries(qualitySettings('performance').map((s) => [s.key, s.value]));
  writeFileAtomic(b.stateFile, JSON.stringify({ active: keyOf(b.ini), configurations: { [keyOf(b.ini)]: { choice: 'performance', customSettings: old, written } } }));
  assert.equal(app.readQualityState(b.dataDir, b.ini)?.choice, 'performance');
  app.chooseQuality(b.dataDir, b.ini, 'leger');
  app.chooseQuality(b.dataDir, b.ini, 'performance');
  assert.equal(tex(b.ini), '4096');
});

test('l’écran des pré-réglages propose Léger en tête des modes, avec son aide', (ctx) => {
  const b = fixture(ctx);
  let view: PresetsView | undefined;
  const presets = app.createVpxPresetsMenu({ dataDir: () => b.dataDir, iniPath: () => b.ini, library: { openCustom: (build) => { view = build(); }, openSystem() {} } });
  presets.open();
  const labels = view!.actions.map((a) => a.label);
  assert.deepEqual(labels.slice(0, 3), [t('Auto'), t('Léger'), t('Performance')]);
  const leger = view!.actions[1]!;
  assert.match(leger.detail ?? '', /75 %/);
  leger.run();
  assert.equal(app.readQualityState(b.dataDir, b.ini)?.choice, 'leger');
  assert.equal(view!.actions[1]!.tone, 'ok');
});

test('pré-réglage de la partie : celui du mode Auto, Personnalisé quand le .ini de la table le surcharge', (ctx) => {
  const b = fixture(ctx);
  const table = path.join(b.root, 'Table.vpx');
  fs.writeFileSync(table, '');
  assert.equal(app.playedQuality(b.dataDir, b.ini, table), undefined, 'aucun état');
  app.chooseQuality(b.dataDir, b.ini, 'leger');
  assert.equal(app.playedQuality(b.dataDir, b.ini, table), 'leger');
  writeFileAtomic(path.join(b.root, 'Table.ini'), '[Player]\nAAFactor = 1.5\n');
  assert.equal(app.playedQuality(b.dataDir, b.ini, table), 'custom');
});

const RAME = "2026-12-13 21:10:00.000 INFO  [Main] [CyberPinballDmd:`anonymous-namespace'::direBilan@287] Cadence end: frames=21000 duration=600.0s fps=35.0 p50=28ms p95=45ms p99=60ms max=90ms late=40.0% stalls=0 worst10s=22.0fps mem=3000MB";
const TENUE = RAME.replace('fps=35.0', 'fps=60.0').replace('worst10s=22.0', 'worst10s=59.8').replace('late=40.0%', 'late=0.1%').replace('p50=28ms p95=45ms p99=60ms max=90ms', 'p50=17ms p95=17ms p99=18ms max=20ms');

test('« La table rame » propose un pré-réglage plus léger quand la carte graphique saturait', (ctx) => {
  const logs = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-vpx-leger-rame-'));
  ctx.after(() => fs.rmSync(logs, { recursive: true, force: true }));
  const c = parseVpxCadence(RAME)!;
  assert.ok(c);
  let n = 0;
  const finding = (gpu: Parameters<typeof recordGameCadence>[10], line = RAME) => {
    const file = path.join(logs, `Table ${++n}.vpx`);
    recordGameCadence(logs, file, parseVpxCadence(line)!, 60, new Date(`2026-12-13T21:${String(n).padStart(2, '0')}:00Z`), false, [], undefined, undefined, undefined, gpu);
    return slowTableFinding(logs, file);
  };
  const leger = /Passe cette table en Léger/;
  // Le rapport : 60 ms par image pour 16,7 disponibles, en Performance.
  const perf = finding({ gpuLoad: 60 / 16.7, quality: 'performance' })!;
  assert.equal(perf.code, 'slowTable');
  assert.match(perf.detail, leger);
  assert.match(perf.detail, /359 % du temps disponible/);
  assert.match(perf.detail, /les autres tables gardent le pré-réglage de la borne/);
  assert.deepEqual([perf.command?.id, perf.command?.level], ['tableQualityLighter', 'leger'], 'un bouton, pour cette table seule (prereglage-par-table.test.ts)');
  assert.match(finding({ gpuLoad: 1.5, quality: 'custom' })!.detail, leger, 'réglages du joueur : Léger aussi');
  assert.match(finding({ gpuLoad: 1.5 })!.detail, leger, 'pré-réglage inconnu');
  assert.match(finding({ gpuLoad: 1.5, quality: 'qualite' })!.detail, /Passe cette table en Performance/);
  // Déjà en Léger, carte graphique à l'aise (le script ou le processeur ralentit), ou sans mesure : rien sur les pré-réglages.
  for (const gpu of [{ gpuLoad: 2, quality: 'leger' as const }, { gpuLoad: 0.4, quality: 'performance' as const }, { quality: 'performance' as const }]) {
    const f = finding(gpu)!;
    assert.equal(f.code, 'slowTable');
    assert.doesNotMatch(f.detail, /pré-réglage/, JSON.stringify(gpu));
  }
  assert.equal(finding({ gpuLoad: 2, quality: 'performance' }, TENUE), undefined, 'partie tenue : pas de constat');
});
