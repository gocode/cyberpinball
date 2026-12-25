// La réparation du train qui échoue : abandon, train arrêté sans relance, levée à la main.
// Test lent (il lance git).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as path from 'node:path';
import { enqueueMerge, finaleBloquee, readTrainState, trainStatus } from './publication-groupee.mjs';
import { readJson, writeJson } from './coordination.mjs';
import { leverArret } from './reparation.mjs';
import { tempsEveilMs } from './eveil.mjs';
import { cleanup, commitSur, isAncestor, lenteReparable, trainBench } from './train-banc.mjs';

test('train : réparation fusionnée mais toujours rouge, ou superviseur disparu : abandon, le train reste arrêté sans relance ; levée à la main, la file reprend', async () => {
  const bench = trainBench({ lenteVerdict: lenteReparable });
  const { root, main, branch, dir, publishes, lancements, notifications, runTrain } = bench;
  try {
    const a = branch('a', [['a1.txt', 'a\n']]);
    enqueueMerge({ branche: 'a', head: a }, dir);
    assert.equal(await runTrain(), 1, bench.said.join('\n'));
    const rep = readJson(path.join(dir, 'reparation.json'));
    // La « correction » ne corrige rien : fusionnée, la suite lente reste rouge, la réparation est abandonnée.
    const rate = commitSur(bench, rep.branche, 'autre.txt', 'rien\n');
    enqueueMerge({ branche: rep.branche, head: rate }, dir);
    assert.equal(await runTrain(), 1, bench.said.join('\n'));
    assert.equal(isAncestor(main, rate), true);
    assert.equal(readJson(path.join(dir, 'reparation.json')).etat, 'echec');
    assert.equal(publishes.length, 1, 'aucune préversion pendant l\'arrêt');
    assert.equal(notifications.at(-1), 'Cyber Pinball : réparation abandonnée');
    assert.match(trainStatus(dir), /a ÉCHOUÉ/);
    assert.match(trainStatus(dir), /--lever/);
    // Sans boucle de relances : le train suivant ne relance rien et le redit.
    const b = branch('b', [['b1.txt', 'b\n']]);
    enqueueMerge({ branche: 'b', head: b }, dir);
    assert.equal(await runTrain(), 1, bench.said.join('\n'));
    assert.equal(lancements.length, 1);
    assert.equal(isAncestor(main, b), false);
    // Le mainteneur lève l'arrêt : b part, proto/ecrans reste rouge (la version finale attend), ce rouge ne relance rien.
    assert.equal(leverArret(dir), true);
    assert.equal(await runTrain(), 0, bench.said.join('\n'));
    assert.equal(isAncestor(main, b), true);
    assert.equal(publishes.length, 2);
    assert.equal(lancements.length, 1);
    assert.equal(readTrainState(dir).etat, 'rouge');
    assert.match(trainStatus(dir), /Arrêt du train levé à la main/);
    assert.match(finaleBloquee(dir), /rouge/);
  } finally {
    cleanup(root);
  }
});

test('train : superviseur de la réparation disparu ou délai dépassé : abandon au passage suivant du train, sans relance', async () => {
  const bench = trainBench({ lenteVerdict: lenteReparable });
  const { root, branch, dir, lancements, notifications, runTrain } = bench;
  try {
    const a = branch('a', [['a1.txt', 'a\n']]);
    enqueueMerge({ branche: 'a', head: a }, dir);
    assert.equal(await runTrain(), 1, bench.said.join('\n'));
    const rep = readJson(path.join(dir, 'reparation.json'));
    const limite = new Date(Date.now() - 3600_000).toISOString();
    // Limite du mur passée pendant une veille du poste, superviseur vivant : celle en temps d'éveil ne l'est pas (ou, hors
    // de Windows, le superviseur juge lui-même son délai). Le train attend, sans conclure ni relancer.
    writeJson(path.join(dir, 'reparation.json'), { ...rep, limite, pid: process.pid });
    const b = branch('b', [['b1.txt', 'b\n']]);
    enqueueMerge({ branche: 'b', head: b }, dir);
    assert.equal(await runTrain(), 1, bench.said.join('\n'));
    assert.equal(readJson(path.join(dir, 'reparation.json')).etat, 'en-cours');
    assert.equal(lancements.length, 1);
    // Délai dépassé en temps d'éveil aussi (2 h, plus la marge), superviseur disparu : le train conclut l'échec.
    const eveil = tempsEveilMs();
    const depasse = Number.isFinite(eveil) ? { limiteEveil: eveil - 3600_000 } : {};
    writeJson(path.join(dir, 'reparation.json'), { ...readJson(path.join(dir, 'reparation.json')), ...depasse, pid: 2 ** 22 + 12345 });
    assert.equal(await runTrain(), 1, bench.said.join('\n'));
    assert.equal(readJson(path.join(dir, 'reparation.json')).etat, 'echec');
    assert.match(readJson(path.join(dir, 'reparation.json')).raison, /délai/);
    assert.equal(lancements.length, 1);
    assert.equal(notifications.at(-1), 'Cyber Pinball : réparation abandonnée');
  } finally {
    cleanup(root);
  }
});
