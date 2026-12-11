// Les conflits du train : le lot continue sans la branche, qui est retentée ; avance rapide ou commit de fusion.
// Test lent (il lance git).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { enqueueMerge, mergeQueued, readMergeQueue } from './publication-groupee.mjs';
import { mainBusy, writeJson } from './coordination.mjs';
import { cleanup, isAncestor, makeRepo, trainBench } from './train-banc.mjs';

test('train : un conflit n\'arrête pas le lot ; candidat non préparé : le train s\'arrête sans rien avancer', async () => {
  {
    const bench = trainBench();
    const { root, branch, dir, publishes, runTrain } = bench;
    try {
      const un = branch('un', [['a.txt', '2\n']]);
      const deux = branch('deux', [['a.txt', '3\n']]);
      enqueueMerge({ branche: 'un', head: un }, dir);
      enqueueMerge({ branche: 'deux', head: deux }, dir);
      assert.equal(await runTrain(), 0, bench.said.join('\n'));
      assert.deepEqual(readMergeQueue(dir).map((e) => [e.branche, e.etat, e.fichiers]), [['deux', 'conflit', ['a.txt']]]);
      assert.equal(publishes.length, 1);
      assert.equal(isAncestor(bench.main, un), true);
    } finally {
      cleanup(root);
    }
  }
  {
    const bench = trainBench({ prepare: () => false });
    const { root, git, branch, dir, publishes, runTrain } = bench;
    try {
      const avant = git('rev-parse', 'HEAD');
      enqueueMerge({ branche: 'a', head: branch('a', [['a1.txt', 'a\n']]) }, dir);
      assert.equal(await runTrain(), 1);
      assert.equal(git('rev-parse', 'HEAD'), avant);
      assert.equal(publishes.length, 0);
      assert.equal(readMergeQueue(dir)[0].etat, 'en-file');
    } finally {
      cleanup(root);
    }
  }
});

test('train : un conflit resté sans lecteur est retenté quand proto/ecrans a changé (27/11/2026)', async () => {
  const bench = trainBench();
  const { root, branch, dir, publishes, runTrain } = bench;
  try {
    const a = branch('a', [['a1.txt', 'a\n']]);
    enqueueMerge({ branche: 'a', head: a }, dir);
    // Marquée en conflit sur une ancienne base, sans que sa session l'ait lu : plus aucun conflit réel.
    writeJson(path.join(dir, 'a-fusionner.json'), readMergeQueue(dir).map((e) => ({ ...e, etat: 'conflit', fichiers: ['a.txt'], surBase: 'ancienne-base' })));
    assert.equal(await runTrain(), 0, bench.said.join('\n'));
    assert.equal(isAncestor(bench.main, a), true, 'retentée puis fusionnée');
    assert.equal(publishes.length, 1);
  } finally {
    cleanup(root);
  }
});

test('train : avance rapide, sinon commit de fusion, dans le dossier donné ; un conflit ne fusionne rien et l\'annule', () => {
  const { root, main, git, branch } = makeRepo();
  try {
    const ff = branch('rapide', [['a.txt', '2\n'], ['b.txt', 'b\n']]);
    const autre = branch('autre', [['c.txt', 'c\n']]);
    const conflit = branch('conflit', [['a.txt', '3\n']]);
    const entries = [['rapide', ff], ['autre', autre], ['conflit', conflit]].map(([branche, head]) => ({ branche, head }));
    const said = [];
    const { merged, conflicts } = mergeQueued(main, entries, (t) => said.push(t));
    assert.deepEqual(merged.map((m) => m.entry.branche), ['rapide', 'autre']);
    assert.equal(git('rev-parse', 'HEAD~1'), ff, 'la première en avance rapide');
    assert.equal(merged[0].apres, ff);
    assert.equal(merged[1].avant, ff);
    assert.equal(merged[1].apres, git('rev-parse', 'HEAD'));
    assert.equal(git('log', '-1', '--format=%P').split(' ').length, 2, 'la deuxième par un commit de fusion');
    assert.match(git('log', '-1', '--format=%s'), /Merge branch 'autre' into proto\/ecrans/);
    assert.deepEqual(conflicts.map((c) => [c.entry.branche, c.fichiers]), [['conflit', ['a.txt']]]);
    assert.equal(mainBusy(main), undefined, 'conflit annulé : arbre propre, pas de MERGE_HEAD');
    assert.equal(fs.readFileSync(path.join(main, 'a.txt'), 'utf8'), '2\n');
    assert.ok(said.some((t) => /Conflit en fusionnant conflit : a\.txt/.test(t)));
  } finally {
    cleanup(root);
  }
});
