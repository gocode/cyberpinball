// « Supprimer plusieurs tables » : ce qui part à la corbeille, et l'écran qui coche, confirme et fait le bilan.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { removalPlan, scanTables, type TableEntry } from '../tables';
import { REPO_ROOT } from './i18n-scan';
import { removeTempDir } from './temp-dir';

interface Screen {
  heading: string;
  sections: { rows: { text: string }[] }[];
  actions: { label: string; key?: string; run?: () => unknown }[];
}
interface Host {
  [name: string]: unknown;
}
function factory() {
  return (require(path.join(REPO_ROOT, 'app/dist/table-cleanup.js')) as { createTableCleanup(host: Host): { open(): Promise<void> } }).createTableCleanup;
}

function sandbox() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-cleanup-'));
  const tablesDir = path.join(root, 'tables');
  const write = (file: string) => {
    fs.mkdirSync(path.dirname(path.join(tablesDir, file)), { recursive: true });
    fs.writeFileSync(path.join(tablesDir, file), 'x');
  };
  write('Alpha/Alpha.vpx');
  write('Alpha/media/logo.png');
  write('Beta/Beta.vpx');
  write('Beta/Beta.ini');
  write('Beta/Beta.v2.vpx');
  write('Beta/Beta.v2.ini');
  write('Beta/pupvideos/clip.mp4');
  write('Gamma/Gamma.vpx');
  write('Delta/Delta.vpx');
  return { root, tablesDir, trash: path.join(root, 'trash') };
}
const named = (tables: TableEntry[], file: string) => tables.find((t) => path.basename(t.file) === file)!;
const relative = (dir: string, paths: string[]) => paths.map((p) => path.relative(dir, p).split(path.sep).join('/')).sort();

test('suppression groupée : toutes les versions cochées emportent le dossier, une seule garde l’autre', () => {
  const { root, tablesDir } = sandbox();
  const tables = scanTables(tablesDir);
  const [one] = removalPlan([named(tables, 'Beta.vpx')], tablesDir);
  assert.equal(one!.whole, false);
  assert.deepEqual(relative(tablesDir, one!.paths), ['Beta/Beta.ini', 'Beta/Beta.vpx'], 'la version au nom plus long garde ses fichiers');
  const both = removalPlan([named(tables, 'Beta.vpx'), named(tables, 'Alpha.vpx'), named(tables, 'Beta.v2.vpx')], tablesDir);
  assert.deepEqual(both.map((r) => [r.whole, r.entries.length, relative(tablesDir, r.paths)]), [
    [true, 2, ['Beta']],
    [true, 1, ['Alpha']],
  ]);
  removeTempDir(root);
});

test('suppression groupée : un fichier disparu entre-temps n’emporte pas le dossier de l’autre version', () => {
  const { root, tablesDir } = sandbox();
  const tables = scanTables(tablesDir);
  fs.rmSync(path.join(tablesDir, 'Beta', 'Beta.vpx'));
  assert.deepEqual(removalPlan([named(tables, 'Beta.vpx')], tablesDir), []);
  fs.rmSync(path.join(tablesDir, 'Gamma'), { recursive: true });
  assert.deepEqual(removalPlan([named(tables, 'Gamma.vpx')], tablesDir), []);
  removeTempDir(root);
});

test('écran « Supprimer plusieurs tables » : rien ne bouge avant la confirmation, une table refusée n’arrête pas les autres', async () => {
  const { root, tablesDir, trash } = sandbox();
  let tables = scanTables(tablesDir);
  let build: () => Screen = () => assert.fail('aucun écran');
  let cursor = 0;
  let notice: { heading: string; lines: string[]; then: () => void } | undefined;
  const cleanup = factory()({
    tables: () => tables,
    tablesDir: () => tablesDir,
    trashRoot: () => trash,
    openCustom: (next: () => Screen, at = 0) => ((build = next), (cursor = at)),
    cursor: () => cursor,
    task: (_message: string, work: () => Promise<void>) => work(),
    progress: () => {},
    reload: () => (tables = scanTables(tablesDir)),
    notice: (heading: string, lines: string[], then: () => void) => (notice = { heading, lines, then }),
    holders: () => [],
    back: () => {},
  });
  const act = (label: string) => {
    const action = build().actions.find((a) => a.label === label);
    assert.ok(action, `action « ${label} » (${build().actions.map((a) => a.label).join(' | ')})`);
    return action.run!();
  };

  await cleanup.open();
  assert.equal(build().heading, 'Supprimer plusieurs tables');
  assert.equal(build().sections[0]!.rows.length, 5);
  act('Alpha');
  act('Gamma');
  act('Mettre les 2 tables cochées à la corbeille');
  assert.equal(build().heading, 'Mettre ces 2 tables à la corbeille ?');
  assert.equal(build().actions[0]!.label, 'Annuler', 'le curseur arrive sur « Annuler »');
  assert.equal(cursor, 0);
  assert.equal(scanTables(tablesDir).length, 5, 'rien ne bouge avant la confirmation');
  act('Annuler');
  assert.equal(build().actions[cursor]!.key, 'trash');

  act('Mettre les 2 tables cochées à la corbeille');
  // Gamma disparaît entre la liste montrée et la validation : Alpha part quand même.
  fs.rmSync(path.join(tablesDir, 'Gamma'), { recursive: true });
  await act('Mettre les 2 tables à la corbeille');
  assert.equal(notice?.heading, 'Une table est dans la corbeille');
  assert.ok(notice.lines.some((line) => line.startsWith('« Gamma » est restée')), notice.lines.join('\n'));
  assert.equal(fs.existsSync(path.join(tablesDir, 'Alpha')), false);
  const [kept] = fs.readdirSync(trash);
  assert.ok(fs.existsSync(path.join(trash, kept!, 'Alpha', 'media', 'logo.png')), 'le dossier entier est récupérable');
  assert.deepEqual(tables.map((t) => path.basename(t.file)).sort(), ['Beta.v2.vpx', 'Beta.vpx', 'Delta.vpx']);
  notice.then();
  assert.equal(build().heading, 'Supprimer plusieurs tables');
  removeTempDir(root);
});
