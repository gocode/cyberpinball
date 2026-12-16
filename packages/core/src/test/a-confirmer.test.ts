// « Importer maintenant, régler plus tard » : les invariants de a-confirmer.ts.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  addConfirm,
  checkConfirm,
  defaultAnswers,
  entriesFromPlan,
  isBulkPlan,
  loadConfirm,
  pendingQuestions,
  pupSettleOps,
  saveConfirm,
  versionSettleOps,
  vpsSettleOps,
} from '../a-confirmer';
import { scriptFacts } from '../doctor';
import { applyOps } from '../fileops';
import { applyImport, planImport, type PlanOptions } from '../tableimport';
import { readInfo, scanTables } from '../tables';
import { createVpsDb, type VpsGame } from '../vps';

const vpx = (id: string, authors: string[]) => ({ id, authors, version: '1.0', tableFormat: 'VPX', features: [] });
const GAMES: VpsGame[] = [
  { id: 'sw-de', name: 'Star Wars', manufacturer: 'Data East', year: 1992, ipdbUrl: 'http://www.ipdb.org/machine.cgi?id=2358', tableFiles: [vpx('a', ['VPW'])] },
  { id: 'sw-so', name: 'Star Wars', manufacturer: 'Sonic', year: 1987, tableFiles: [vpx('b', ['Hmueck'])] },
  { id: 't2', name: 'Terminator 2 - Judgment Day', manufacturer: 'Williams', year: 1991, tableFiles: [vpx('c', ['G5k'])] },
];
const db = createVpsDb(GAMES);

function write(file: string, content = ''): string {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

/** Une table de jeu incertain et une nouvelle version d'un jeu installé. */
function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-confirm-'));
  const tablesDir = path.join(root, 'tables');
  const installed = write(path.join(tablesDir, 'T2 maison', 'T2.vpx'), 'ancien');
  const sources = [
    { path: write(path.join(root, 'usb', 'Star Wars.vpx'), 'sw'), mode: 'copy' as const },
    { path: write(path.join(root, 'usb2', 'Terminator 2 (Williams 1991).vpx'), 't2'), mode: 'copy' as const },
  ];
  const options: PlanOptions = { tablesDir, vps: db, existing: [{ folder: path.dirname(installed), title: 'T2 maison', roms: [], vpsId: 't2' }] };
  return { root, tablesDir, installed, sources, options, dataDir: path.join(root, 'data'), trash: path.join(root, 'trash') };
}

const targets = (plan: ReturnType<typeof planImport>) => plan.tables.map((t) => [t.folderName, t.info.Info, t.steps.map((s) => [s.from, s.to])]);

test('import sans décision : mêmes fichiers qu’avec les choix par défaut donnés comme réponses', () => {
  const f = fixture();
  const silent = planImport(f.sources, f.options);
  assert.deepEqual(pendingQuestions(silent).map((q) => q.kind).sort(), ['version', 'vps']);
  const answered = planImport(f.sources, { ...f.options, ...defaultAnswers(silent) });
  assert.deepEqual(pendingQuestions(answered), []);
  assert.deepEqual(targets(answered), targets(silent));
});

test('jeu VPS réglé après coup : le .info est celui qu’aurait donné le choix avant l’installation', () => {
  const fields = (file: string) => {
    const i = readInfo(file).Info!;
    return [i.Title, i.Manufacturer, i.Year, i.VPSId, i.IPDBId, i.Authors];
  };
  const before = fixture();
  const key = pendingQuestions(planImport(before.sources, before.options)).find((q) => q.kind === 'vps')!.key;
  const decided = planImport(before.sources, { ...before.options, vpsChoices: new Map([[key, 'sw-de']]) });
  const chosen = decided.tables.find((t) => t.info.Info?.VPSId === 'sw-de')!;
  applyImport(chosen, { trashDir: before.trash, cleanupRoots: [] });
  const expected = fields(path.join(chosen.folder, `${chosen.folderName}.info`));

  const after = fixture();
  const plan = planImport(after.sources, after.options);
  const table = plan.tables.find((t) => t.vps && !t.vps.confident)!;
  applyImport(table, { trashDir: after.trash, cleanupRoots: [] });
  const entry = entriesFromPlan(plan).find((e) => e.kind === 'vps')!;
  applyOps(vpsSettleOps(entry, entry.alternatives.find((c) => c.id === 'sw-de')!), { trashDir: after.trash });
  assert.deepEqual(fields(path.join(table.folder, `${table.folderName}.info`)), expected);
  assert.equal(checkConfirm({ version: 1, entries: [entry] }).settled.length, 1);
});

test('version réglée après coup : l’ancienne va à la corbeille, la question s’en va', () => {
  const f = fixture();
  const plan = planImport(f.sources, f.options);
  for (const t of plan.tables) applyImport(t, { trashDir: f.trash, cleanupRoots: [] });
  const entry = entriesFromPlan(plan).find((e) => e.kind === 'version')!;
  applyOps(versionSettleOps(entry, entry.alternatives[0]!), { trashDir: f.trash });
  assert.ok(!fs.existsSync(f.installed));
  assert.equal(fs.readFileSync(path.join(f.trash, 'T2.vpx'), 'utf8'), 'ancien');
  assert.equal(checkConfirm({ version: 1, entries: [entry] }).settled.length, 1);
});

test('liste : rien de perdu ni doublé après redémarrage, une table supprimée en sort', () => {
  const f = fixture();
  const plan = planImport(f.sources, f.options);
  for (const t of plan.tables) applyImport(t, { trashDir: f.trash, cleanupRoots: [] });
  const entries = entriesFromPlan(plan);
  saveConfirm(f.dataDir, addConfirm(loadConfirm(f.dataDir), entries));
  saveConfirm(f.dataDir, addConfirm(loadConfirm(f.dataDir), entries));
  const reloaded = loadConfirm(f.dataDir);
  assert.deepEqual(reloaded.entries.map((e) => e.id).sort(), entries.map((e) => e.id).sort());
  assert.equal(checkConfirm(reloaded).store.entries.length, entries.length);
  const gone = entries.find((e) => e.kind === 'vps')!;
  fs.rmSync(gone.folder, { recursive: true });
  const checked = checkConfirm(reloaded);
  assert.deepEqual(checked.gone.map((e) => e.id), [gone.id]);
  assert.equal(checked.store.entries.length, entries.length - 1);
});

/** Un PuP-Pack à deux options, chacune appliquée par son .bat. */
function packFixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-confirm-pup-'));
  const src = path.join(root, 'source', 'Goonies');
  const table = write(path.join(src, 'Goonies.vpx'), 'vpx');
  const pack = path.join(src, 'TheGoonies');
  for (const name of ['Option 1', 'Option 2']) {
    write(path.join(pack, 'PuP-Pack_Options', name, 'playlists.pup'), `playlists ${name}`);
    write(path.join(pack, `${name}.bat`), `xcopy /y "PuP-Pack_Options\\${name}\\*"\r\n`);
  }
  write(path.join(pack, 'screens.pup'), 'ScreenNum,ScreenDes,PlayList,PlayFile,Loopit,Active,Priority,CustomPos\r\n2,Backglass,,,0,ForceON,0,\r\n');
  const scripts = new Map([[table.toLowerCase(), scriptFacts('Set PuPlayer = CreateObject("PinUpPlayer.PinDisplay")\nPuPlayer.B2SInit "", "TheGoonies"')]]);
  const options: PlanOptions = { tablesDir: path.join(root, 'tables'), scripts };
  return { options, sources: [{ path: src, mode: 'copy' as const }], trash: path.join(root, 'trash') };
}

test('PuP-Pack réglé après coup : mêmes fichiers que l’option choisie avant l’installation', () => {
  const install = (option?: string) => {
    const f = packFixture();
    let plan = planImport(f.sources, f.options);
    // La clé d'une question dépend des dossiers : celle de ce plan-ci.
    if (option) plan = planImport(f.sources, { ...f.options, pupChoices: new Map([[pendingQuestions(plan)[0]!.key, option]]) });
    applyImport(plan.tables[0]!, { trashDir: f.trash, cleanupRoots: [] });
    return { ...f, plan };
  };
  const silent = install();
  const entry = entriesFromPlan(silent.plan)[0]!;
  const other = entry.alternatives[0]!.id;
  const before = install(other);
  const applied = scanTables(silent.options.tablesDir)[0]!;
  const ops = pupSettleOps(entry, applied, other);
  applyOps(ops, { trashDir: silent.trash });
  const playlists = (f: ReturnType<typeof install>) => fs.readFileSync(path.join(f.plan.tables[0]!.folder, 'pupvideos', 'TheGoonies', 'playlists.pup'), 'utf8');
  assert.equal(playlists(silent), `playlists ${other}`);
  assert.equal(playlists(silent), playlists(before));
});

test('un import en masse : le plan n’offre aucune action par table, quel que soit le chemin d’ouverture', () => {
  const plan = (tables: number, questions = 0) =>
    ({ tables: Array.from({ length: tables }, (_, i) => ({ folder: `T${i}`, steps: [], ...(i < questions ? { vps: { key: `k${i}`, decided: false, candidates: [{ game: GAMES[0], score: 0.5 }], chosen: GAMES[0], fromFiles: { folderName: 'x' } } } : {}) })) }) as never;
  assert.equal(isBulkPlan(undefined), false);
  assert.equal(isBulkPlan(plan(3)), false, 'jusqu’à ASK_UP_TO tables : le plan pose ses questions une à une');
  assert.equal(isBulkPlan(plan(4)), true, 'au-delà de ASK_UP_TO tables, même sans question : les choix de VPX par table non plus');
  assert.equal(isBulkPlan(plan(12, 3)), true, 'une seule table de plus que le seuil suffit : 12 tables et 3 questions (le cas d’une autre installation)');
  assert.equal(isBulkPlan(plan(3, 3)), false);
  // La règle est unique : tout geste par table du plan passe par elle, et aucun drapeau d'ouverture ne la contourne.
  const library = fs.readFileSync(path.join(__dirname, '..', '..', '..', '..', 'app', 'src', 'library.ts'), 'utf8');
  assert.ok(!/\bs\.deferred\b/.test(library), 'un drapeau posé à l’ouverture du plan laisserait un autre chemin d’ouverture sans la règle');
  const loop = library.slice(library.indexOf('for (const tp of shownTables)'), library.indexOf('const askLater'));
  for (const label of ["t('Changer le jeu')", "t('Changer le VPX')", "t('Mettre à jour ou garder les deux')"]) {
    const at = loop.indexOf(label);
    assert.ok(at >= 0, label);
    assert.match(loop.slice(Math.max(0, at - 700), at), /deferredOf\(s\)/, `${label} : offert sans passer par la règle de l’import en masse`);
  }
  assert.match(loop, /if \(step\.pack && deferredOf\(s\)\)[^\n]*action: undefined/, 'l’option du PuP-Pack : sans action en masse');
});
