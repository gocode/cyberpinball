// Le candidat du train : échec déjà présent, sortie illisible refaite, proto/ecrans qui bouge.
// Test lent (il lance git).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { enqueueMerge, readMergeQueue, readRefus, readTrainState, trainStatus } from './publication-groupee.mjs';
import { readJson } from './coordination.mjs';
import { cleanup, isAncestor, trainBench } from './train-banc.mjs';

test('train : un échec déjà présent sur proto/ecrans n\'écarte personne ; le lot avance, le train s\'arrête et lance la réparation', async () => {
  const bench = trainBench();
  const { root, git, branch, commit, dir, publishes, lancements, runTrain } = bench;
  try {
    commit('cassee.txt', 'déjà rouge\n', 'rouge avant le lot');
    const a = branch('a', [['a1.txt', 'a\n']]);
    enqueueMerge({ branche: 'a', head: a }, dir);
    assert.equal(await runTrain(), 1, bench.said.join('\n'));
    assert.deepEqual(readRefus(dir), []);
    assert.equal(isAncestor(bench.main, a), true, 'le lot avance : il n\'a rien cassé');
    assert.equal(publishes.length, 0);
    assert.equal(readJson(path.join(dir, 'train-etat.json')).etat, 'rouge');
    assert.equal(readTrainState(dir).origine, 'porte');
    assert.match(trainStatus(dir), /ARRÊT DU TRAIN : la porte rapide est rouge/);
    assert.equal(lancements.length, 1, 'une réparation lancée');
    assert.deepEqual(lancements[0].echecs, ['rouge.test.mjs']);
  } finally {
    cleanup(root);
  }
});

test('train : sortie illisible refaite sans rien reprocher à personne ; trois fois de suite, le train s\'arrête et la file reste', async () => {
  // Illisible deux fois, puis vert : le lot passe.
  {
    const bench = trainBench({ verdict: (n) => (n < 3 ? 'illisible' : true) });
    const { root, branch, dir, verifies, publishes, runTrain } = bench;
    try {
      enqueueMerge({ branche: 'a', head: branch('a', [['a1.txt', 'a\n']]) }, dir);
      assert.equal(await runTrain(), 0, bench.said.join('\n'));
      assert.equal(verifies.length, 3);
      assert.equal(publishes.length, 1);
      assert.deepEqual(readRefus(dir), []);
    } finally {
      cleanup(root);
    }
  }
  // Toujours illisible : aucun refus, aucune fusion, la file intacte, un diagnostic.
  {
    const bench = trainBench({ verdict: () => 'illisible' });
    const { root, git, branch, dir, publishes, verifies, rechecks, runTrain } = bench;
    try {
      const avant = git('rev-parse', 'HEAD');
      enqueueMerge({ branche: 'a', head: branch('a', [['a1.txt', 'a\n']]) }, dir);
      assert.equal(await runTrain(), 1);
      assert.equal(verifies.length, 3);
      assert.equal(rechecks.length, 0, 'aucune recherche de coupable sur une sortie illisible');
      assert.equal(publishes.length, 0);
      assert.equal(git('rev-parse', 'HEAD'), avant);
      assert.deepEqual(readRefus(dir), []);
      assert.equal(readMergeQueue(dir)[0].etat, 'en-file');
      assert.match(trainStatus(dir), /sortie des tests/);
    } finally {
      cleanup(root);
    }
  }
});

test('train : proto/ecrans qui bouge pendant la vérification refait le lot sur le nouveau proto/ecrans avant d\'avancer ou de publier', async () => {
  let bench;
  bench = trainBench({ duringVerify: (n) => n === 1 && bench.commit('d.txt', 'd\n', 'commit à la main') });
  const { root, branch, dir, publishes, verifies, runTrain } = bench;
  try {
    const b = branch('bouge', [['b.txt', 'b\n']]);
    enqueueMerge({ branche: 'bouge', head: b }, dir);
    assert.equal(await runTrain(), 0, bench.said.join('\n'));
    assert.equal(verifies.length, 2, 'refait après le commit');
    assert.equal(isAncestor(bench.main, b), true);
    assert.deepEqual(publishes.map((p) => p.head), [verifies[1].sha]);
    assert.equal(fs.existsSync(path.join(bench.main, 'd.txt')), true, 'le commit à la main est gardé');
  } finally {
    cleanup(root);
  }
});
