// Pré-réglage de VPX par table, aux seuls boutons de la borne (14/12/2026) : « Pas de touche clavier. Tout doit se faire
// aux flippers. » Chaque parcours est joué geste par geste, flippers, MagnaSave, Start et Exit relevés comme sur une
// borne, jamais une touche du clavier ni un appel direct :
// - la fiche de la table : Gérer la table… > Pré-réglage de VPX > un mode, retenu ;
// - le menu en partie (MagnaSave) : sa ligne, changée à Start, et « Tous les réglages de VPX » atteint de la même façon ;
// - Menu système > Ma borne > Émulateurs > VPX > Pré-réglages > Par table > la table > un mode ;
// - « La table rame » : le bouton « Passer cette table en Léger », atteint aux flippers et validé par Start.
// Les trois écrans de la bibliothèque tournent dans la vraie bibliothèque, sous Electron, hors écran.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  dmdMenuKey,
  dmdMenuKeyNames,
  dmdMenuPanel,
  startDmdMenu,
  t,
  TABLE_QUALITY_CHOICES,
  type DmdMenuHost,
  type DmdMenuState,
  type TableQualityChoice,
} from '../index';
import { describeTableFile, type TableEntry } from '../tables';
import { parseVpxCadence, recordGameCadence } from '../vpxcadence';
import { fakeLibraryHost } from './doublures';
import { runElectron } from './electron-run';
import { REPO_ROOT } from './i18n-scan';
import { removeTempDir } from './temp-dir';

/** Les boutons d'une borne (encodeur au clavier, comme le relève l'étape « Boutons ») : flippers, Start, Exit, MagnaSave. */
const LEFT = 'ShiftLeft';
const RIGHT = 'ShiftRight';
const START = 'Digit1';
const EXIT = 'Escape';
const MAGNA_LEFT = 'ControlLeft';
const MAGNA_RIGHT = 'ControlRight';
const BUTTONS = [LEFT, RIGHT, START, EXIT, MAGNA_LEFT, MAGNA_RIGHT];

// --- Menu en partie (dmdplace.ts) : la ligne du pré-réglage, aux boutons ---

const keys = { previous: [LEFT], next: [RIGHT], confirm: [START], exit: [EXIT], up: [MAGNA_LEFT], down: [MAGNA_RIGHT] };
const screen = { fingerprint: 'fp', label: '1', bounds: { x: 0, y: 0, width: 1920, height: 1080 } };
const spot = { screen: 0, hidden: false, zone: { x: 0.3, y: 0.4, width: 0.4, height: 0.1, aspect: 4 } };
const words = TABLE_QUALITY_CHOICES.map((c) => c);
const gameHost = (): DmdMenuHost => ({ screens: [screen], keys, table: 'T', configuration: 'Borne', ownPlace: false, live: true, vpxPreset: { choices: words, index: 0, note: 'retenu' } });
const panelOf = (host: DmdMenuHost, s: DmdMenuState) => dmdMenuPanel(host, s, dmdMenuKeyNames(keys));
const selectedRow = (host: DmdMenuHost, s: DmdMenuState) => panelOf(host, s).sections.flatMap((x) => x.items).find((i) => i.selected);

/** Avance aux flippers (ou aux MagnaSave) jusqu'à la ligne `label`, en comptant les appuis. */
function reach(host: DmdMenuHost, s: DmdMenuState, label: string, button = RIGHT): number {
  const rows = panelOf(host, s).sections.flatMap((x) => x.items).length;
  for (let presses = 0; presses <= rows; presses++) {
    if (selectedRow(host, s)?.label === label) return presses;
    assert.equal(dmdMenuKey(host, s, { code: button }), 'handled', `${button} déplace le choix`);
  }
  assert.fail(`« ${label} » jamais atteint avec ${button}`);
}

test('menu en partie : la ligne « Pré-réglage de VPX de cette table » se change à Start, flippers et MagnaSave y mènent', () => {
  const host = gameHost();
  const s = startDmdMenu(spot);
  const label = t('Pré-réglage de VPX de cette table');
  assert.ok(reach(host, s, label) > 0, 'flipper droit');
  // Retour en haut, puis la même ligne au MagnaSave droit.
  reach(host, s, panelOf(host, s).sections[0]!.items[0]!.label, LEFT);
  reach(host, s, label, MAGNA_RIGHT);
  assert.equal(selectedRow(host, s)?.value, 'general');
  // Start : le choix suivant, retenu à chaque appui (l'hôte l'enregistre), le menu reste ouvert ; huit appuis, le tour.
  for (let press = 1; press <= TABLE_QUALITY_CHOICES.length; press++) {
    assert.deepEqual(dmdMenuKey(host, s, { code: START }), { vpxPreset: press % TABLE_QUALITY_CHOICES.length });
    assert.equal(selectedRow(host, s)?.value, TABLE_QUALITY_CHOICES[press % TABLE_QUALITY_CHOICES.length]);
    assert.equal(panelOf(host, s).notice, 'retenu');
  }
  assert.deepEqual(dmdMenuKey(host, s, { code: START }), { vpxPreset: 1 }, 'Auto');
  assert.deepEqual(dmdMenuKey(host, s, { code: START }), { vpxPreset: 2 }, 'Léger');
  // « Tous les réglages de VPX », par le même chemin : flippers puis Start.
  reach(host, s, t('Tous les réglages de VPX'));
  assert.deepEqual(dmdMenuKey(host, s, { code: START }), { vpx: true, discard: false });
  // Exit, de la page principale : la partie reprend.
  const again = startDmdMenu(spot);
  assert.deepEqual(dmdMenuKey(host, again, { code: EXIT }), { resume: true, discard: false });
  // L'aide du panneau nomme les boutons de la borne, jamais une touche.
  const hint = panelOf(host, s).hint;
  assert.doesNotMatch(hint, /F12|touche|clavier/i, hint);
});

test('menu en partie : l’application retient le choix de chaque appui, pour la table jouée', () => {
  const src = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'in-game-menu.ts'), 'utf8');
  // La ligne part du choix de la table, dans l'ordre de TABLE_QUALITY_CHOICES ; chaque appui l'enregistre.
  assert.match(src, /vpxPreset: \{ choices: TABLE_QUALITY_CHOICES\.map\(tableChoiceWord\), index: Math\.max\(0, TABLE_QUALITY_CHOICES\.indexOf\(tableQualityChoice\(g\.dataDir, g\.table\.id\)\)\)/);
  assert.match(src, /'vpxPreset' in out\) \{[\s\S]{0,200}chooseTableQuality\(game\.dataDir, game\.table\.id, TABLE_QUALITY_CHOICES\[out\.vpxPreset\] \?\? 'general'\)/);
  // Dans toute la partie, la ligne n'est offerte qu'avec un pré-réglage préparé, hors VR.
  assert.match(fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8'), /\.\.\.\(qualityPrepared && !playedVr && \{ vpxPreset: true \}\)/);
});

test('aucun texte du pré-réglage par table ne parle de F12 ni d’une touche', () => {
  const banned = /F12|touche|clavier|keyboard|\bkey\b/i;
  // Les textes montrés : ceux passés à t() et tn() dans le code, et toute la fiche des changements (FR et EN).
  for (const file of ['app/src/qualite-vpx-table.ts', 'app/src/qualite-vpx.ts', 'packages/core/src/slowtable.ts', 'packages/core/src/vpxtablequality.ts']) {
    const shown = [...fs.readFileSync(path.join(REPO_ROOT, file), 'utf8').matchAll(/\btn?\(([^)]*)\)/g)].map((m) => m[1]!);
    assert.ok(shown.length > 0 || file.endsWith('vpxtablequality.ts'), file);
    for (const text of shown) assert.doesNotMatch(text, banned, `${file} : ${text}`);
  }
  // La fiche est retirée à la publication et remplacée par les CHANGELOG : on lit la fiche si elle est encore là,
  // puis, dans les deux CHANGELOG, chaque point qui parle du réglage par table.
  const fiche = path.join(REPO_ROOT, 'changements', 'vpx-par-table.md');
  const sources = fs.existsSync(fiche) ? [fs.readFileSync(fiche, 'utf8')] : [];
  const parTable = /pré-réglage[^.]*par table|chaque table peut avoir|each table can have|per[- ]table[^.]*preset|own VPX preset/i;
  for (const log of ['CHANGELOG.md', 'CHANGELOG.en.md']) {
    const points = fs.readFileSync(path.join(REPO_ROOT, log), 'utf8').split(/\r?\n/).filter((l) => l.startsWith('- ') && parTable.test(l));
    sources.push(...points);
  }
  assert.ok(sources.length > 0, 'ni fiche ni point de CHANGELOG pour le pré-réglage par table');
  for (const text of sources) assert.doesNotMatch(text, banned, text);
});

// --- Bibliothèque : la fiche, Par table et « La table rame », dans la vraie bibliothèque ---

interface View {
  heading: string;
  cursor: number;
  actions: { label: string; detail?: string; tone?: string }[];
}
interface Library {
  openSheet(table: TableEntry): void;
  openSystem(): void;
  provideSystemItem(id: string, item: unknown): void;
  handleKey(input: { code: string; type: 'keyDown'; isAutoRepeat: boolean }): boolean;
  view(): View | undefined;
}
const dist = (file: string) => require(path.join(REPO_ROOT, 'app', 'dist', file));

const press = (library: Library, code: string) => {
  assert.ok(BUTTONS.includes(code), `${code} : un bouton de la borne`);
  library.handleKey({ type: 'keyDown', code, isAutoRepeat: false });
};
const selected = (library: Library) => {
  const v = library.view()!;
  return v.actions[v.cursor]?.label;
};
/** Flipper droit jusqu'à l'action `label` (en faisant au plus un tour), puis Start. */
function choose(library: Library, label: string): void {
  const n = library.view()!.actions.length;
  for (let at = 0; at <= n && selected(library) !== label; at++) press(library, RIGHT);
  assert.equal(selected(library), label, `« ${label} » atteint aux flippers sur « ${library.view()!.heading} » (${library.view()!.actions.map((a) => a.label).join(', ')})`);
  press(library, START);
}

async function until(check: () => boolean, what: string): Promise<void> {
  for (let i = 0; i < 400; i++) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  assert.fail(what);
}

const RAME = "2026-12-13 21:10:00.000 INFO  [Main] [CyberPinballDmd:`anonymous-namespace'::direBilan@287] Cadence end: frames=21000 duration=600.0s fps=35.0 p50=28ms p95=45ms p99=60ms max=90ms late=40.0% stalls=0 worst10s=22.0fps mem=3000MB";

export async function parcours(): Promise<void> {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-vpx-par-table-boutons-'));
  try {
    const dataDir = path.join(root, 'data');
    fs.mkdirSync(path.join(dataDir, 'logs'), { recursive: true });
    const ini = path.join(root, 'VPinballX.ini');
    fs.writeFileSync(ini, '[Player]\nBGSet = 1\n');
    const file = path.join(root, 'Table lourde.vpx');
    fs.writeFileSync(file, '');
    const table = describeTableFile(root, file);
    const quality = dist('qualite-vpx.js');
    const perTable = dist('qualite-vpx-table.js');
    quality.chooseQuality(dataDir, ini, 'equilibre');
    const choice = (): TableQualityChoice => perTable.tableQualityChoice(dataDir, table.id);
    const buttons = { previous: [LEFT], next: [RIGHT], confirm: [START], exit: [EXIT] };
    let menu: { detail(t: TableEntry): string; mode(t: TableEntry): string | undefined; open(t: TableEntry, back: () => void): void; openByTable(back: () => void): void; byTableDetail(): string } | undefined;
    const library = dist('library.js').createLibrary(fakeLibraryHost({
      root, dataDir, tables: () => [table],
      keys: () => buttons, playerModeKeys: () => buttons,
      tableQuality: {
        detail: (t: TableEntry) => menu!.detail(t),
        mode: (t: TableEntry) => menu!.mode(t),
        open: (t: TableEntry, back: () => void) => menu!.open(t, back),
        choose: (t: TableEntry, c: TableQualityChoice) => perTable.chooseTableQuality(dataDir, t.id, c),
      },
    })) as Library;
    menu = perTable.createTableQualityMenu({ library, dataDir: () => dataDir, iniPath: () => ini, tables: () => [table] });
    library.provideSystemItem('vpx-presets', quality.createVpxPresetsMenu({ library, dataDir: () => dataDir, iniPath: () => ini, byTable: { detail: () => menu!.byTableDetail(), open: (back: () => void) => menu!.openByTable(back) } }).item);

    // 1. La fiche : Gérer la table… > Pré-réglage de VPX > Léger, puis Exit jusqu'à la fiche.
    library.openSheet(table);
    choose(library, t('Gérer la table…'));
    choose(library, t('Pré-réglage de VPX'));
    assert.equal(library.view()!.heading, t('Pré-réglage de VPX'));
    choose(library, t('Léger'));
    assert.equal(choice(), 'leger');
    assert.equal(selected(library), t('Léger'), 'le curseur reste sur le mode retenu');
    press(library, EXIT);
    assert.equal(library.view()!.heading, t('Gérer la table'), 'Exit : retour à Gérer la table…, d’où la liste est ouverte');
    press(library, EXIT);
    assert.equal(library.view()!.heading, table.title, 'Exit : retour à la fiche');
    const play = library.view()!.actions.find((a) => a.label === t('Jouer'));
    assert.match(play?.detail ?? '', new RegExp(t('Léger')), '« Jouer » dit le pré-réglage qui va se lancer');
    console.log('fiche : Léger choisi aux flippers et à Start');

    // 2. Menu système > Ma borne > Émulateurs > VPX > Pré-réglages > Par table > la table > Comme la borne.
    library.openSystem();
    choose(library, t('Ma borne'));
    choose(library, t('Émulateurs'));
    choose(library, 'VPX');
    choose(library, t('Pré-réglages'));
    choose(library, t('Par table'));
    assert.equal(library.view()!.heading, t('Par table'));
    choose(library, table.title);
    choose(library, t('Comme la borne'));
    assert.equal(choice(), 'general');
    press(library, EXIT);
    assert.equal(library.view()!.heading, t('Par table'), 'Exit : retour à la liste');
    press(library, EXIT);
    assert.equal(library.view()!.heading, t('Pré-réglages'));
    console.log('Par table : Comme la borne choisi aux flippers et à Start');

    // 3. « La table rame » : le diagnostic, ouvert de la fiche, propose « Passer cette table en Léger ».
    recordGameCadence(path.join(dataDir, 'logs'), file, parseVpxCadence(RAME)!, 60, new Date('2026-12-13T21:10:00Z'), false, [], undefined, undefined, undefined, { gpuLoad: 60 / 16.7, quality: 'performance' });
    library.openSheet(table);
    choose(library, t('Gérer la table…'));
    choose(library, t('Diagnostiquer et réparer'));
    const lighter = t('Passer cette table en Léger');
    await until(() => Boolean(library.view()?.actions.some((a) => a.label === lighter)), `« ${lighter} » absent du diagnostic : ${library.view()?.actions.map((a) => a.label).join(', ')}`);
    choose(library, lighter);
    assert.equal(choice(), 'leger');
    assert.equal(library.view()!.heading, t('Pré-réglage de VPX'), 'la liste de la table, où Léger se voit retenu');
    assert.equal(library.view()!.actions.find((a) => a.label === t('Léger'))?.tone, 'ok');
    press(library, EXIT);
    await until(() => library.view()?.heading !== t('Pré-réglage de VPX'), 'Exit : retour au diagnostic');
    console.log('La table rame : Passer cette table en Léger, aux flippers et à Start');
  } finally {
    removeTempDir(root);
  }
}

function electronPath(): string | undefined {
  try { return require(require.resolve('electron', { paths: [REPO_ROOT] })) as string; }
  catch { return undefined; }
}

if (process.versions.electron) {
  module.exports.done = parcours();
} else {
  const electron = electronPath();
  test('fiche, Par table et « La table rame » dans la vraie bibliothèque Electron, aux seuls boutons', { skip: process.platform !== 'win32' || !electron, timeout: 90_000 }, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-vpx-par-table-electron-'));
    try {
      const program = path.join(dir, 'bench.cjs');
      fs.writeFileSync(program, [
        'const { app } = require("electron");',
        'app.setPath("userData", ' + JSON.stringify(path.join(dir, 'chromium')) + ');',
        'let done;',
        'try { done = require(' + JSON.stringify(__filename) + ').done; } catch (error) { console.error(error); app.exit(1); }',
        'Promise.resolve(done).then(() => app.exit(0), (error) => { console.error(error); app.exit(1); });',
      ].join('\n'));
      const env: NodeJS.ProcessEnv = { ...process.env, CYBERPINBALL_HORS_ECRAN: '1', CYBERPINBALL_RESEAU: 'off', CYBERPINBALL_HOME: dir, CYBERPINBALL_ROOT: dir };
      delete env.ELECTRON_RUN_AS_NODE;
      delete env.CYBERPINBALL_A_L_ECRAN;
      const result = runElectron(electron!, [program, '--user-data-dir=' + path.join(dir, 'chromium')], { dir, env, cwd: REPO_ROOT, timeout: 75_000 });
      const output = result.stdout + result.stderr;
      assert.equal(result.status, 0, output);
      assert.match(output, /fiche : Léger choisi/);
      assert.match(output, /Par table : Comme la borne choisi/);
      assert.match(output, /La table rame : Passer cette table en Léger/);
      // Chaque bouton reconstruit l'écran : rien n'y relit le disque (lu à l'ouverture, avec kept).
      assert.doesNotMatch(output, /lit le disque en se construisant/, output);
    } finally { removeTempDir(dir); }
  });
}
