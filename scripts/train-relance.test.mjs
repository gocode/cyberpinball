// Le train se relance avec le nouveau code quand un lot change son outillage (scripts/, sans les tests).
// Test lent (il lance git).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enqueueMerge, trainHolder } from './publication-groupee.mjs';
import { cleanup, trainBench } from './train-banc.mjs';

/** Le relanceur simulé : jamais de vrai train lancé ; note les arguments et si le verrou du train était déjà rendu. */
function relanceur(dir) {
  const relances = [];
  const relancer = (args) => {
    relances.push({ args, verrouTenu: Boolean(trainHolder(dir)) });
    return 4242;
  };
  return { relances, relancer };
}

test('train : un lot qui change scripts/ fait relancer le train entre deux lots, après l envoi, verrou rendu (25/12/2026)', async () => {
  const bench = trainBench();
  const { root, branch, dir, publishes, said, events, runTrain } = bench;
  try {
    const { relances, relancer } = relanceur(dir);
    const a = branch('a', [['scripts/outil.mjs', 'export const v = 2;\n']]);
    enqueueMerge({ branche: 'a', head: a }, dir);
    assert.equal(await runTrain({ deps: { relancer } }), 0, said.join('\n'));
    assert.equal(publishes.length, 1, 'le lot est publié avant la relance');
    assert.ok(events.includes("fin de l'envoi 1"), 'l envoi est fini avant la relance');
    assert.deepEqual(relances, [{ args: [], verrouTenu: false }]);
    assert.ok(said.some((l) => /Outillage du train changé sur proto\/ecrans : je me relance avec le nouveau code/.test(l)), said.join('\n'));
    assert.ok(said.some((l) => /Nouveau train lancé \(processus 4242\)/.test(l)), said.join('\n'));
  } finally {
    cleanup(root);
  }
});

test('train : un lot sans changement d outillage (tests de scripts/, autres fichiers) ne relance pas le train', async () => {
  const bench = trainBench();
  const { root, branch, dir, publishes, said, runTrain } = bench;
  try {
    const { relances, relancer } = relanceur(dir);
    const b = branch('b', [['scripts/outil.test.mjs', '// essai\n'], ['b.txt', 'b\n']]);
    enqueueMerge({ branche: 'b', head: b }, dir);
    assert.equal(await runTrain({ deps: { relancer }, publier: false }), 0, said.join('\n'));
    assert.deepEqual(relances, []);
    assert.ok(!said.some((l) => /Outillage du train changé/.test(l)), said.join('\n'));
    assert.ok(publishes.length <= 1);
  } finally {
    cleanup(root);
  }
});
