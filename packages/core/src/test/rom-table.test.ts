// ROM choisie par le joueur pour une table (rom-table.ts, rom-table-menu.ts) : n'importe laquelle de la bibliothèque,
// par un alias propre à la table que le médecin respecte ; puis le même choix aux boutons, dans la vraie bibliothèque.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { diagnose, romBlockers, scriptFacts } from '../doctor';
import { applyOps, sameFile } from '../fileops';
import { t } from '../index';
import { aliasComment, loadedRoms, parseAliases, readTableAliases, wantedAlias, withAlias } from '../romalias';
import { tableRomChoice } from '../rom-table';
import { describeTableFile, scanTables, type TableEntry } from '../tables';
import { fakeLibraryHost } from './doublures';
import { runElectron } from './electron-run';
import { vpxWithScript } from './fixtures';
import { REPO_ROOT } from './i18n-scan';
import { removeTempDir } from './temp-dir';

const SCRIPT = 'Const cGameName = "mm_109c"\r\nLoadVPM "01560000", "WPC.VBS", 3.26\r\nSub Table1_Init\r\n  With Controller\r\n    .GameName = cGameName\r\n    .Run\r\n  End With\r\nEnd Sub\r\n';

function table(roms: string[], stored: string[]): { root: string; tables: string; folder: string; library: string; romsDir: string; trash: string } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-rom-table-'));
  const s = { root, tables: path.join(root, 'tables'), folder: path.join(root, 'tables', 'Medieval Madness (Williams 1997)'), library: path.join(root, 'pinmame', 'roms'), trash: path.join(root, 'corbeille') };
  const romsDir = path.join(s.folder, 'pinmame', 'roms');
  fs.mkdirSync(romsDir, { recursive: true });
  fs.mkdirSync(s.library, { recursive: true });
  fs.writeFileSync(path.join(s.folder, 'Medieval Madness (Williams 1997).vpx'), '');
  for (const r of stored) fs.writeFileSync(path.join(s.library, `${r}.zip`), `rom ${r}`);
  for (const r of roms) fs.linkSync(path.join(s.library, `${r}.zip`), path.join(romsDir, `${r}.zip`));
  return { ...s, romsDir };
}

test('ROM choisie : liée, chargée à la place de celle du script, et le médecin la laisse', () => {
  const s = table(['mm_109c'], ['mm_109c', 'mm_109b', 'mm_109', 'mm_10', 'afm_113b', 'zz_1']);
  try {
    const choice = () => tableRomChoice(s.folder, { roms: ['mm_109c'] }, s.library);
    assert.equal(choice().current, 'mm_109c');
    assert.deepEqual(choice().sameGame, ['mm_10', 'mm_109', 'mm_109b']);
    assert.deepEqual(choice().others, ['afm_113b', 'zz_1']);

    // Une ROM d'un tout autre nom : c'est tout l'intérêt.
    applyOps(choice().ops('zz_1'), { trashDir: s.trash });
    assert.ok(sameFile(path.join(s.library, 'zz_1.zip'), path.join(s.romsDir, 'zz_1.zip')));
    assert.deepEqual(readTableAliases(s.folder).lines, [{ alias: 'mm_109c', rom: 'zz_1' }]);
    assert.deepEqual(loadedRoms(s.folder, ['mm_109c']), ['zz_1']);
    assert.equal(choice().current, 'zz_1');
    const codes = diagnose(scanTables(s.tables)[0]!, { tablesDir: s.tables, script: scriptFacts(SCRIPT), romLibrary: s.library }).map((f) => f.code);
    assert.deepEqual(codes.filter((c) => c.startsWith('rom')), [], 'ni « alias inutile » ni « révision voisine »');

    // Un autre choix remplace le premier : une seule ligne, un seul commentaire.
    applyOps(choice().ops('mm_10'), { trashDir: s.trash });
    const { text, lines } = readTableAliases(s.folder);
    assert.deepEqual(lines, [{ alias: 'mm_109c', rom: 'mm_10' }]);
    assert.equal(text.split(/\r?\n/).filter((l) => l.startsWith('# ROM choisie')).length, 1, text);

    // La ROM choisie disparaît : la table ne démarre plus, même si celle du script est là.
    fs.rmSync(path.join(s.romsDir, 'mm_10.zip'));
    assert.deepEqual(romBlockers(s.folder, ['mm_109c'], s.library).map((f) => f.code), ['romNotLinked']);

    // Retour à la ROM du script.
    applyOps(choice().ops(), { trashDir: s.trash });
    assert.ok(!fs.existsSync(path.join(s.folder, 'pinmame', 'alias.txt')));
    assert.deepEqual(romBlockers(s.folder, ['mm_109c'], s.library), []);
  } finally {
    removeTempDir(s.root);
  }
});

test('ROM choisie : un clone vient avec sa parente', () => {
  const s = table([], ['mm_109c', 'mm_109b', 'tz_94h', 'tz_92']);
  try {
    applyOps(tableRomChoice(s.folder, { roms: ['mm_109c'] }, s.library).ops('tz_94h'), { trashDir: s.trash });
    assert.deepEqual(fs.readdirSync(s.romsDir).sort(), ['tz_92.zip', 'tz_94h.zip']);
  } finally {
    removeTempDir(s.root);
  }
});

test('ROM choisie : un script qui laisse le choix voit tous ses noms couverts ; un ancien nom garde le sien au retour', () => {
  const s = table([], ['a_1', 'a_2', 'b_1', 'bond']);
  try {
    applyOps(tableRomChoice(s.folder, { roms: ['a_1', 'a_2'], romUndecided: true }, s.library).ops('b_1'), { trashDir: s.trash });
    assert.deepEqual(readTableAliases(s.folder).lines, [{ alias: 'a_1', rom: 'b_1' }, { alias: 'a_2', rom: 'b_1' }]);
    const old = () => tableRomChoice(s.folder, { roms: ['goldfinger'] }, s.library);
    assert.equal(old().own, 'bond');
    applyOps(old().ops('a_1'), { trashDir: s.trash });
    assert.equal(old().current, 'a_1');
    applyOps(old().ops(), { trashDir: s.trash });
    assert.equal(old().current, 'bond');
    assert.deepEqual(romBlockers(s.folder, ['goldfinger'], s.library), []);
  } finally {
    removeTempDir(s.root);
  }
});

test('alias.txt : remplacer un alias emporte son commentaire, les autres lignes restent', () => {
  const first = withAlias(withAlias('', 'a', 'b', 'révision voisine choisie le 01/01/2026'), 'c', 'd', 'à garder');
  const second = withAlias(first, 'a', 'e');
  assert.deepEqual(parseAliases(second), [{ alias: 'c', rom: 'd' }, { alias: 'a', rom: 'e' }]);
  assert.equal(aliasComment(second, 'c'), 'à garder');
  assert.ok(!second.includes('révision voisine'));
  assert.equal(wantedAlias(first, 'a'), false, 'une révision voisine prise faute de mieux n’est pas un alias voulu');
});

// --- Dans la vraie bibliothèque, aux seuls boutons ---

interface View {
  heading: string;
  cursor: number;
  actions: { label: string; detail?: string; tone?: string }[];
}
interface Library {
  openSheet(table: TableEntry): void;
  handleKey(input: { code: string; type: 'keyDown'; isAutoRepeat: boolean }): boolean;
  view(): View | undefined;
}
const dist = (file: string) => require(path.join(REPO_ROOT, 'app', 'dist', file));
const press = (library: Library, code: string) => library.handleKey({ type: 'keyDown', code, isAutoRepeat: false });
const selected = (library: Library) => library.view()!.actions[library.view()!.cursor]?.label;
function choose(library: Library, label: string): void {
  const n = library.view()!.actions.length;
  for (let at = 0; at <= n && selected(library) !== label; at++) press(library, 'ShiftRight');
  assert.equal(selected(library), label, `« ${label} » sur « ${library.view()!.heading} » (${library.view()!.actions.map((a) => a.label).join(', ')})`);
  press(library, 'Digit1');
}

export async function parcours(): Promise<void> {
  const many = Array.from({ length: 40 }, (_, i) => `${'bcd'[i % 3]}x_${i}`);
  const s = table(['mm_109c'], ['mm_109c', 'mm_109b', 'mm_10', ...many]);
  try {
    const dataDir = path.join(s.root, 'data');
    fs.mkdirSync(path.join(dataDir, 'logs'), { recursive: true });
    const file = path.join(s.folder, 'Medieval Madness (Williams 1997).vpx');
    fs.writeFileSync(file, vpxWithScript(SCRIPT));
    const entry = describeTableFile(s.tables, file);
    const buttons = { previous: ['ShiftLeft'], next: ['ShiftRight'], confirm: ['Digit1'], exit: ['Escape'] };
    const library = dist('library.js').createLibrary(fakeLibraryHost({ root: s.root, dataDir, tables: () => [entry], keys: () => buttons, playerModeKeys: () => buttons })) as Library;
    const detail = () => library.view()!.actions.find((a) => a.label === t('ROM de la table'))?.detail;
    library.openSheet(entry);
    choose(library, t('Gérer la table…'));
    assert.equal(detail(), t('{rom}, celle que demande la table', { rom: 'mm_109c' }));
    choose(library, t('ROM de la table'));
    assert.equal(library.view()!.cursor, 0);
    choose(library, 'mm_10');
    assert.deepEqual(loadedRoms(s.folder, ['mm_109c']), ['mm_10']);
    if (library.view()!.heading !== t('Gérer la table')) choose(library, t('Gérer la table…'));
    assert.equal(detail(), t('{rom}, à la place de {asked}', { rom: 'mm_10', asked: 'mm_109c' }));
    console.log('même jeu : mm_10 choisie aux boutons');

    choose(library, t('ROM de la table'));
    assert.equal(selected(library), 'mm_10', 'le curseur arrive sur le choix actuel');
    choose(library, t('Toutes les autres ROM'));
    choose(library, 'C');
    press(library, 'Escape');
    assert.equal(selected(library), 'C', 'Exit : retour à la lettre');
    choose(library, 'C');
    choose(library, 'cx_1');
    assert.deepEqual(loadedRoms(s.folder, ['mm_109c']), ['cx_1']);
    if (library.view()!.heading !== t('Gérer la table')) choose(library, t('Gérer la table…'));
    choose(library, t('ROM de la table'));
    assert.equal(selected(library), 'cx_1');
    choose(library, t('{rom} (ROM du script)', { rom: 'mm_109c' }));
    assert.deepEqual(loadedRoms(s.folder, ['mm_109c']), ['mm_109c']);
    console.log('autre jeu puis retour à la ROM du script');
  } finally {
    removeTempDir(s.root);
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
  test('Gérer la table > ROM de la table, dans la vraie bibliothèque Electron, aux seuls boutons', { skip: process.platform !== 'win32' || !electron, timeout: 90_000 }, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-rom-table-electron-'));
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
      assert.match(output, /même jeu : mm_10 choisie/);
      assert.match(output, /autre jeu puis retour/);
      assert.doesNotMatch(output, /lit le disque en se construisant/, output);
    } finally { removeTempDir(dir); }
  });
}
