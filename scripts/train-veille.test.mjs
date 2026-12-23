// La veille du PC pendant le train : la demande est prise en entrant au travail (lot, porte rapide, publication, envoi,
// suite lente) et rendue au repos, quelle que soit la sortie du train ; prise et rendu sont au journal du train.
// Test lent (le banc du train lance git). L'appel Windows est simulé : jamais l'état du vrai poste.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as path from 'node:path';
import { LEADER, enqueueMerge } from './publication-groupee.mjs';
import { tryLock } from './coordination.mjs';
import { ES_CONTINUOUS, ES_DISPLAY_REQUIRED, ES_SYSTEM_REQUIRED, ETAT_RENDU, ETAT_TENU } from './veille-train.mjs';
import { cleanup, lenteReparable, trainBench } from './train-banc.mjs';

const etapes = (bench) => bench.veilleVue.map((v) => v.etape);
const lignesVeille = (bench) => bench.said.filter((t) => /^Veille :/.test(t));

test('train : la veille est tenue de la prise du train à son repos, porte, publication, envoi et suite lente compris', async () => {
  const bench = trainBench();
  const { root, branch, dir, runTrain } = bench;
  try {
    const a = branch('a', [['a1.txt', 'a\n']]);
    enqueueMerge({ branche: 'a', head: a }, dir);
    assert.equal(bench.veilleTenue(), false, 'rien de demandé avant le train');
    assert.equal(await runTrain(), 0, bench.said.join('\n'));

    // Chaque étape qui travaille l'a vue tenue.
    for (const etape of ['porte', 'publication', 'envoi', 'lente']) assert.ok(etapes(bench).includes(etape), `l'étape « ${etape} » a eu lieu : ${etapes(bench).join(', ')}`);
    assert.deepEqual(bench.veilleVue.filter((v) => !v.tenue), [], 'jamais une étape de travail sans la demande');

    // Une prise, un rendu, dans cet ordre, sans l'écran ; au repos, plus rien n'est demandé.
    assert.deepEqual(bench.veilleAppels, [ETAT_TENU, ETAT_RENDU]);
    assert.equal(bench.veilleAppels[0] & ES_DISPLAY_REQUIRED, 0);
    assert.notEqual(bench.veilleAppels[0] & ES_SYSTEM_REQUIRED, 0);
    assert.equal(bench.veilleAppels[1], ES_CONTINUOUS);
    assert.equal(bench.veilleTenue(), false, 'rendue au repos');

    // Au journal du train : une ligne à la prise, une au rendu, la prise avant tout travail, le rendu après tout.
    const lignes = lignesVeille(bench);
    assert.equal(lignes.length, 2, lignes.join('\n'));
    assert.match(lignes[0], /le PC reste éveillé/);
    assert.match(lignes[1], /demande rendue/);
    assert.equal(bench.said.indexOf(lignes[0]), 0, 'prise dès l\'entrée au travail');
    assert.equal(bench.said.lastIndexOf(lignes[1]), bench.said.length - 1, 'rendue en dernier, après l\'envoi et la suite lente');
  } finally {
    cleanup(root);
  }
});

test('train : rien à publier, la demande est prise puis rendue aussitôt', async () => {
  const bench = trainBench();
  try {
    assert.equal(await bench.runTrain(), 0, bench.said.join('\n'));
    assert.equal(bench.publishes.length, 0);
    assert.deepEqual(bench.veilleAppels, [ETAT_TENU, ETAT_RENDU]);
    assert.equal(bench.veilleTenue(), false);
  } finally {
    cleanup(bench.root);
  }
});

test('train : un train arrêté par une suite lente rouge rend la demande en sortant', async () => {
  const bench = trainBench({ lenteVerdict: lenteReparable });
  const { root, branch, dir, runTrain } = bench;
  try {
    const a = branch('a', [['a1.txt', 'a\n']]);
    enqueueMerge({ branche: 'a', head: a }, dir);
    assert.equal(await runTrain(), 1, bench.said.join('\n'));
    for (const etape of ['porte', 'publication', 'lente']) assert.ok(etapes(bench).includes(etape), `l'étape « ${etape} » a eu lieu : ${etapes(bench).join(', ')}`);
    assert.deepEqual(bench.veilleVue.filter((v) => !v.tenue), [], 'tout a travaillé sous la demande');
    assert.deepEqual(bench.veilleAppels, [ETAT_TENU, ETAT_RENDU], 'une prise, un rendu : rouge ou non');
    assert.equal(bench.veilleTenue(), false);
    assert.equal(lignesVeille(bench).length, 2, bench.said.join('\n'));
  } finally {
    cleanup(root);
  }
});

test('train : un deuxième train qui trouve le premier en route ne prend aucune demande', async () => {
  const bench = trainBench();
  const { root, dir, runTrain } = bench;
  try {
    const release = tryLock(path.join(dir, LEADER), { branche: 'train', etat: 'attente', phase: 'attente' });
    assert.ok(release, 'le premier train tient le verrou');
    try {
      assert.equal(await runTrain(), 0);
    } finally {
      release();
    }
    assert.deepEqual(bench.veilleAppels, [], 'c\'est le premier train qui tient la demande, pas celui-ci');
    assert.deepEqual(lignesVeille(bench), []);
  } finally {
    cleanup(root);
  }
});
