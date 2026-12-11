// La suite lente du train, passée après la publication : instable noté, dette plafonnée, version finale.
// Test lent (il lance git).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { LOTS_SANS_LENTE_MAX, enqueueMerge, finaleBloquee, readLente, readTrainState } from './publication-groupee.mjs';
import { readFlaky, writeJson } from './coordination.mjs';
import { cleanup, isAncestor, trainBench, wait } from './train-banc.mjs';

test('train : une rouge de la suite lente qui passe seule à la confirmation est un instable noté, pas un rouge', async () => {
  const bench = trainBench({ lenteVerdict: () => false, lenteConfirmee: false });
  const { root, branch, dir, publishes, runTrain } = bench;
  try {
    const a = branch('a', [['a1.txt', 'a\n']]);
    enqueueMerge({ branche: 'a', head: a }, dir);
    assert.equal(await runTrain(), 0, bench.said.join('\n'));
    assert.equal(publishes.length, 1);
    assert.equal(readTrainState(dir).etat, 'vert');
    assert.equal(finaleBloquee(dir), undefined);
    assert.ok(Object.keys(readFlaky(dir)).some((k) => /lente\.test\.mjs/.test(k)), 'l\'instable est noté');
  } finally {
    cleanup(root);
  }
});

test('train : la suite lente est due sur plusieurs lots, passée une fois ; au plafond de lots sans elle, elle passe avant le suivant', async () => {
  let bench;
  const total = LOTS_SANS_LENTE_MAX + 1;
  bench = trainBench({
    envoi: async (n) => {
      if (n >= total) return true;
      // La branche suivante arrive pendant l'envoi : elle fait un lot à elle.
      enqueueMerge({ branche: `b${n + 1}`, head: bench.heads[n] }, bench.dir);
      for (let i = 0; i < 800; i++) {
        if (isAncestor(bench.main, bench.heads[n]) && bench.verifies.length >= n + 1) return true;
        await wait(25);
      }
      return false;
    },
  });
  const { root, branch, dir, events, lentes, publishes, runTrain } = bench;
  try {
    bench.heads = [];
    for (let i = 1; i <= total; i++) bench.heads.push(branch(`b${i}`, [[`f${i}.txt`, `${i}\n`]]));
    enqueueMerge({ branche: 'b1', head: bench.heads[0] }, dir);
    assert.equal(await runTrain(), 0, bench.said.join('\n'));
    assert.equal(publishes.length, total);
    // Une suite lente au plafond (avant le dernier lot), une dernière quand la file est vide : jamais une par lot.
    assert.equal(lentes.length, 2, events.join(' | '));
    assert.ok(events.indexOf('lente 1') < events.indexOf(`verification ${total}`), 'la suite lente passe avant le lot qui dépasserait le plafond');
    assert.ok(events.indexOf('lente 1') > events.indexOf(`publication ${LOTS_SANS_LENTE_MAX}`), events.join(" | "));
    assert.equal(events.at(-1), 'lente 2');
    assert.equal(readLente(dir), undefined);
    assert.equal(readTrainState(dir).etat, 'vert');
  } finally {
    cleanup(root);
  }
});

test('train : --sans-publier passe aussi la suite lente ; une porte rouge arrête toujours le train (bloque)', async () => {
  const bench = trainBench();
  const { root, branch, dir, publishes, lentes, runTrain } = bench;
  try {
    const a = branch('a', [['a1.txt', 'a\n']]);
    enqueueMerge({ branche: 'a', head: a }, dir);
    assert.equal(await runTrain({ publier: false }), 0, bench.said.join('\n'));
    assert.equal(publishes.length, 0);
    assert.equal(lentes.length, 1);
    assert.equal(readTrainState(dir).etat, 'vert');
  } finally {
    cleanup(root);
  }
});

test('train : finaleBloquee exige la suite lente verte et soldée sur proto/ecrans', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-finale-'));
  try {
    assert.equal(finaleBloquee(dir), undefined, 'aucun train n\'a tourné : rien à exiger');
    writeJson(path.join(dir, 'train-etat.json'), { etat: 'vert', sha: 'abcdef12' });
    assert.equal(finaleBloquee(dir), undefined);
    writeJson(path.join(dir, 'train-lente.json'), { sha: 'abcdef12', depuis: new Date().toISOString(), lots: 2 });
    assert.match(finaleBloquee(dir), /pas encore passé sur les derniers lots/);
    fs.rmSync(path.join(dir, 'train-lente.json'));
    writeJson(path.join(dir, 'train-etat.json'), { etat: 'rouge', sha: 'abcdef12', echecs: ['x.test.mjs'], bloque: false });
    assert.match(finaleBloquee(dir), /x\.test\.mjs/);
    writeJson(path.join(dir, 'train-etat.json'), { etat: 'illisible' });
    assert.match(finaleBloquee(dir), /pas verte/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
