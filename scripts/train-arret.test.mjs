// Un rouge confirmé arrête le train ; la réparation (automatique ou manuelle) passe seule, puis la file reprend.
// Test lent (il lance git).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { enqueueMerge, finaleBloquee, readMergeQueue, readTrainState, trainStatus } from './publication-groupee.mjs';
import { readJson } from './coordination.mjs';
import { declarerManuelle } from './reparation.mjs';
import { cleanup, commitSur, isAncestor, lenteReparable, trainBench } from './train-banc.mjs';

test('train : une suite lente rouge ARRÊTE le train (ni fusion ni préversion) et lance une seule réparation ; fusionnée et la suite verte, la file reprend dans l\'ordre (11/12/2026)', async () => {
  const bench = trainBench({ lenteVerdict: lenteReparable });
  const { root, main, branch, dir, publishes, lentes, lancements, notifications, runTrain } = bench;
  try {
    const a = branch('a', [['a1.txt', 'a\n']]);
    enqueueMerge({ branche: 'a', head: a }, dir);
    assert.equal(await runTrain(), 1, bench.said.join('\n'));
    // La préversion du lot est partie avant la suite lente, qui l'a trouvée rouge (confirmée à part) : le train s'arrête.
    assert.equal(publishes.length, 1);
    assert.equal(lentes.length, 1);
    assert.ok(bench.events.indexOf('publication 1') < bench.events.indexOf('lente 1'));
    const etat = readTrainState(dir);
    assert.equal(etat.etat, 'rouge');
    assert.equal(etat.bloque, true);
    assert.equal(etat.origine, 'lente');
    assert.deepEqual(etat.echecs, ['lente.test.mjs']);
    assert.match(trainStatus(dir), /ARRÊT DU TRAIN : la suite lente complète est rouge/);
    assert.match(trainStatus(dir), /reprise estimée vers \d\d:\d\d/);
    assert.match(finaleBloquee(dir), /rouge/);
    // Une seule réparation, sur une branche créée depuis proto/ecrans ; le mainteneur prévenu au début.
    assert.equal(lancements.length, 1);
    const rep = readJson(path.join(dir, 'reparation.json'));
    assert.equal(rep.etat, 'en-cours');
    assert.match(rep.branche, /^claude\/reparation-[0-9a-f]{8}$/);
    assert.equal(rep.origine, 'lente');
    assert.deepEqual(notifications, ['Cyber Pinball : réparation lancée']);
    // Une branche arrive pendant la réparation : elle reste en file, rien n'est fusionné ni publié, rien n'est relancé.
    const b = branch('b', [['b1.txt', 'b\n']]);
    enqueueMerge({ branche: 'b', head: b }, dir);
    assert.equal(await runTrain(), 1, bench.said.join('\n'));
    assert.equal(isAncestor(main, b), false);
    assert.equal(readMergeQueue(dir).find((e) => e.branche === 'b')?.etat, 'en-file');
    assert.equal(publishes.length, 1);
    assert.equal(lancements.length, 1, 'une seule réparation à la fois');
    // La réparation passe en premier, seule : la suite lente repasse sur le nouveau sommet AVANT toute préversion, verte,
    // l'arrêt est levé et la file reprend (b fusionnée et publiée).
    const fix = commitSur(bench, rep.branche, 'repare-lente.txt', 'ok\n');
    enqueueMerge({ branche: rep.branche, head: fix }, dir);
    assert.equal(await runTrain(), 0, bench.said.join('\n'));
    assert.equal(isAncestor(main, fix), true);
    assert.equal(isAncestor(main, b), true);
    assert.ok(bench.events.indexOf('lente 2') < bench.events.indexOf('publication 2'), bench.events.join(' | '));
    assert.equal(readTrainState(dir).etat, 'vert');
    assert.equal(readJson(path.join(dir, 'reparation.json')).etat, 'reussie');
    assert.equal(trainStatus(dir), undefined);
    assert.equal(finaleBloquee(dir), undefined);
    assert.deepEqual(notifications, ['Cyber Pinball : réparation lancée', 'Cyber Pinball : réparation réussie'], 'une notification au début, une à la fin');
    // Le train dit le lancement (son journal train.txt reçoit tout ce qu'il dit).
    assert.ok(bench.said.some((t) => /Réparation automatique lancée : claude\/reparation-/.test(t)), bench.said.join('\n'));
  } finally {
    cleanup(root);
  }
});

test('train : un marqueur de réparation manuelle empêche le lancement ; la branche manuelle passe seule, la suite verte retire le marqueur et la file reprend', async () => {
  const bench = trainBench({ lenteVerdict: lenteReparable });
  const { root, main, branch, dir, publishes, lancements, notifications, runTrain } = bench;
  try {
    declarerManuelle(dir, { branche: 'surprise-sortie', raison: 'réparée à la main' });
    const a = branch('a', [['a1.txt', 'a\n']]);
    enqueueMerge({ branche: 'a', head: a }, dir);
    assert.equal(await runTrain(), 1, bench.said.join('\n'));
    assert.equal(lancements.length, 0, 'aucune réparation automatique');
    assert.deepEqual(notifications, []);
    assert.match(trainStatus(dir), /Réparation manuelle en cours \(surprise-sortie/);
    const b = branch('b', [['b1.txt', 'b\n']]);
    const fix = branch('surprise-sortie', [['repare-lente.txt', 'ok\n']]);
    enqueueMerge({ branche: 'b', head: b }, dir);
    enqueueMerge({ branche: 'surprise-sortie', head: fix }, dir);
    assert.equal(await runTrain(), 0, bench.said.join('\n'));
    assert.equal(isAncestor(main, fix), true);
    assert.equal(isAncestor(main, b), true);
    assert.ok(bench.said.some((t) => /seule la réparation \(surprise-sortie\) passe/.test(t)), bench.said.join('\n'));
    assert.equal(readTrainState(dir).etat, 'vert');
    assert.equal(fs.existsSync(path.join(dir, 'reparation-manuelle.json')), false);
    assert.equal(publishes.length, 2);
  } finally {
    cleanup(root);
  }
});
