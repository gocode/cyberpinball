// Diagnostic reporté après un grand import (app/src/a-verifier.ts) : aucune file à la fin, un seul
// diagnostic à la première partie, « maintenant » garde la file d'avant.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const { createToVerify } = require('../app/dist/a-verifier.js');
const { DIAGNOSE_NOW_UP_TO } = require('../packages/core/dist/index.js');

function setup(findings = []) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-verify-'));
  const files = Array.from({ length: DIAGNOSE_NOW_UP_TO + 2 }, (_, i) => {
    const file = path.join(root, `T${i}.vpx`);
    fs.writeFileSync(file, '');
    return file;
  });
  const seen = { analyse: 0, repair: [], doctor: [], screen: undefined };
  const host = {
    dataDir: path.join(root, 'data'),
    analyse: async () => (seen.analyse++, { findings }),
    repair: (table, fixes) => (seen.repair.push(...fixes), table.file),
    needsChoice: (f) => f.code === 'framing',
    find: (file) => ({ file }),
    openDoctor: (list) => seen.doctor.push(list),
    show: (build) => (seen.screen = build()),
    leave: () => {},
  };
  return { files, seen, host, verify: createToVerify(host), table: { id: 'T0', file: files[0] } };
}

test('grand import : aucune file de diagnostic, et le choix proposé en premier ne fait que partir', () => {
  const { files, seen, verify } = setup();
  verify.record(files);
  verify.openDone(files, []);
  assert.deepEqual(seen.doctor, []);
  seen.screen.actions[0].run();
  assert.deepEqual(seen.doctor, []);
  assert.equal(verify.count(), files.length);
});

test('« Vérifier maintenant » : la file de toutes les tables, comme avant', () => {
  const { files, seen, verify } = setup();
  verify.record(files);
  verify.openDone(files, []);
  seen.screen.actions[1].run();
  assert.deepEqual(seen.doctor, [files]);
});

test('première partie : un diagnostic, réparations faites, puis plus jamais, même après redémarrage', async () => {
  const { files, seen, host, verify, table } = setup([{ code: 'x', severity: 'warning', fix: { ops: [] } }]);
  verify.record(files);
  assert.equal(await verify.beforePlay(table), true);
  assert.equal(await createToVerify(host).beforePlay(table), true);
  assert.equal(seen.analyse, 1);
  assert.equal(seen.repair.length, 1);
  assert.equal(verify.count(), files.length - 1);
});

test('première partie : une question bloque, l’écran de la table s’ouvre et elle ne part pas', async () => {
  for (const finding of [{ code: 'x', severity: 'error' }, { code: 'framing', severity: 'warning', fix: { ops: [] } }]) {
    const { files, seen, verify, table } = setup([finding]);
    verify.record(files);
    assert.equal(await verify.beforePlay(table), false);
    assert.deepEqual(seen.doctor, [[table.file]]);
    assert.equal(seen.repair.length, 0);
  }
});

test('une table supprimée ne compte plus', () => {
  const { files, verify } = setup();
  verify.record(files);
  verify.record(files);
  fs.rmSync(files[1]);
  assert.equal(verify.count(), files.length - 1);
});
