import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { applyOps } from '../fileops';
import { infoFileFor, namesakeVersion, readInfo, saveTableIdentity, scanTables, type TableEntry } from '../tables';
import { planOwnFolder } from '../tableversions';

const FOLDER = 'Rock Machine (Acme 2013)';
const MAIN = `${FOLDER}.vpx`;
const PUP = `${FOLDER} PuP.vpx`;
const ADULT = `${FOLDER} Adult.vpx`;

function setup(files: string[]) {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-versions-titres-'));
  const folder = path.join(tablesDir, FOLDER);
  fs.mkdirSync(folder);
  for (const f of files) fs.writeFileSync(path.join(folder, f), 'x');
  fs.writeFileSync(path.join(folder, `${FOLDER}.info`), JSON.stringify({ Info: { Title: 'Rock Machine' }, User: { StartCount: 3 } }));
  const find = (file: string): TableEntry => scanTables(tablesDir).find((t) => path.basename(t.file) === file)!;
  const rename = (file: string, Title: string) => {
    const table = find(file);
    saveTableIdentity(table.file, infoFileFor(table, tablesDir), { Title, Manufacturer: 'Acme', Year: 2013 });
  };
  return { tablesDir, folder, find, rename };
}

// Whichever version is renamed, the one named like the folder included, the others keep their title.
for (const renamed of [MAIN, PUP, ADULT]) {
  test(`versions of one folder: renaming "${renamed}" renames it alone`, () => {
    const { folder, find, rename } = setup([MAIN, PUP, ADULT]);
    rename(renamed, 'Rock Machine edited');
    for (const file of [MAIN, PUP, ADULT]) assert.equal(find(file).title, file === renamed ? 'Rock Machine edited' : 'Rock Machine');
    // What other frontends read, and the statistics, are untouched.
    const info = readInfo(path.join(folder, `${FOLDER}.info`));
    assert.equal(info.Info?.Title, 'Rock Machine');
    assert.equal(info.User?.StartCount, 3);
  });
}

test('a table alone in its folder keeps being saved in "Info", and forgets its former own title', () => {
  const { folder, find, rename } = setup([MAIN, PUP]);
  rename(MAIN, 'First');
  fs.rmSync(path.join(folder, PUP));
  rename(MAIN, 'Second');
  const info = readInfo(path.join(folder, `${FOLDER}.info`));
  assert.equal(info.Info?.Title, 'Second');
  assert.equal(info.CyberPinball, undefined);
  assert.equal(find(MAIN).title, 'Second');
});

test('a version given its own folder takes its title along', () => {
  const { tablesDir, find, rename } = setup([MAIN, PUP]);
  rename(PUP, 'Rock Machine PuP-Pack');
  const plan = planOwnFolder(find(PUP).file, tablesDir)!;
  applyOps(plan.ops, { trashDir: path.join(tablesDir, '..', 'cp-trash') });
  assert.equal(find(PUP).title, 'Rock Machine PuP-Pack');
  assert.equal(find(MAIN).title, 'Rock Machine');
});

test('tables of the same name say their version; a table with a name of its own does not', () => {
  const { tablesDir, find, rename } = setup([MAIN, PUP, ADULT]);
  assert.equal(namesakeVersion(find(PUP), scanTables(tablesDir)), 'PuP');
  assert.equal(namesakeVersion(find(ADULT), scanTables(tablesDir)), 'Adult');
  rename(ADULT, 'Rock Machine for adults');
  assert.equal(namesakeVersion(find(ADULT), scanTables(tablesDir)), undefined);
});
