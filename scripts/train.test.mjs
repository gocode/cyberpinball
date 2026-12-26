// Le train de fusion dans un vrai dépôt git d'essai (scripts/train-banc.mjs) : le lot est fusionné et vérifié dans un
// candidat, proto/ecrans n'avance que s'il est vert ; la branche fautive est cherchée et écartée (refus.json) sans arrêter
// les autres. La suite : train-refus, train-candidat, train-conflits, train-publication, train-lente, train-arret, train-abandon.
// Test lent (il lance git).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { certifiedBy, enqueueMerge, readLente, readMergeQueue, readRefus, refusBrief, refusStatus, trainStatus } from './publication-groupee.mjs';
import { readFlaky, readJson, writeJson } from './coordination.mjs';
import { cleanup, isAncestor, trainBench, wait } from './train-banc.mjs';

test('train : lot vérifié dans le candidat, arbre déjà certifié sans tests rapides ; une branche en file est fusionnée et vérifiée pendant l’envoi', async () => {
  let bench;
  bench = trainBench({
    // L'envoi de la première préversion ne finit qu'une fois la branche arrivée entre-temps fusionnée
    // et sa vérification lancée : le train n'attend pas la fin de l'envoi pour fusionner.
    envoi: async (n) => {
      if (n !== 1) return true;
      enqueueMerge({ branche: 'pendant', head: bench.pendant }, bench.dir);
      for (let i = 0; i < 400; i++) {
        if (isAncestor(bench.main, bench.pendant) && bench.verifies.length >= 2) return true;
        await wait(25);
      }
      return false;
    },
  });
  const { root, main, git, branch, dir, events, verifies, publishes, runTrain } = bench;
  try {
    const certifiee = branch('certifiee', [['b.txt', 'b\n']]);
    bench.pendant = branch('pendant', [['c.txt', 'c\n']]);
    // Certificat de la branche (avant-fusion.mjs : tous les tests rapides passés sur ce commit).
    writeJson(path.join(dir, 'certificats', 'certifiee.json'), { empreinte: 'x', head: certifiee, base: certifiee, niveau: 'branche', date: new Date().toISOString() });
    assert.deepEqual(certifiedBy(main, dir, certifiee), { branche: 'certifiee', head: certifiee, date: readJson(path.join(dir, 'certificats', 'certifiee.json')).date });
    // Vérification de branche ciblée (23/12/2026 : seulement les tests qu'elle touche) : jamais de passe-droit à la porte,
    // qui passe alors tous les tests rapides une fois pour le lot.
    const ciblee = path.join(dir, 'certificats', 'ciblee.json');
    writeJson(ciblee, { empreinte: 'y', head: bench.pendant, base: bench.pendant, niveau: 'ciblee', date: new Date().toISOString() });
    assert.equal(certifiedBy(main, dir, bench.pendant), undefined, 'certificat ciblé ignoré');
    fs.rmSync(ciblee, { force: true });
    const avant = git('rev-parse', 'HEAD');
    enqueueMerge({ branche: 'certifiee', head: certifiee }, dir);
    assert.equal(await runTrain(), 0, bench.said.join('\n'));
    // Lot 1 : avance rapide, arbre certifié : sans tests rapides. Lot 2 : commit de fusion, arbre nouveau : suite complète.
    assert.deepEqual(verifies.map((v) => v.testsRapides), [false, true]);
    assert.equal(verifies[0].sha, certifiee);
    assert.equal(certifiedBy(main, dir, verifies[1].sha), undefined);
    // La suite tourne dans le candidat, jamais dans le dossier principal ; celui-ci n'avance qu'après elle.
    assert.ok(verifies.every((v) => v.cwd !== main && v.cwd.includes('train-candidat')));
    assert.equal(verifies[0].mainHead, avant, 'proto/ecrans n\'a pas bougé pendant la suite du premier lot');
    // Chaque publication porte le commit vérifié, plus son seul commit « Version … ».
    assert.deepEqual(publishes.map((p) => p.head), verifies.map((v) => v.sha));
    assert.ok(publishes.every((p) => !p.problem));
    // La deuxième branche fusionnée et vérifiée pendant l'envoi de la première préversion ; publications en série.
    // La suite lente complète ne passe qu'une fois, après la dernière publication, pour les deux lots.
    assert.deepEqual(events, ['verification 1', 'publication 1', 'verification 2', "fin de l'envoi 1", 'publication 2', "fin de l'envoi 2", 'lente 1']);
    assert.equal(bench.lentes.length, 1);
    assert.equal(bench.lentes[0].testsRapides, false, 'la suite lente passe sans refaire les tests rapides déjà passés par la porte');
    assert.match(git('log', '-1', '--format=%s'), /^Version 0\.0\.1-essai\.3$/);
    assert.equal(readLente(dir), undefined, 'dette soldée');
    assert.deepEqual(readJson(path.join(dir, 'train-etat.json')).etat, 'vert');
    assert.deepEqual(readMergeQueue(dir), []);
  } finally {
    cleanup(root);
  }
});

test('train : la branche fautive est trouvée sur les préfixes du lot, écartée avec sa cause ; le reste du lot part sans elle', async () => {
  const bench = trainBench();
  const { root, main, git, branch, dir, verifies, rechecks, publishes, runTrain } = bench;
  try {
    const avant = git('rev-parse', 'HEAD');
    const a = branch('a', [['a1.txt', 'a\n']]);
    const b = branch('b', [['cassee.txt', 'x\n']]);
    const c = branch('c', [['c1.txt', 'c\n']]);
    for (const [branche, head] of [['a', a], ['b', b], ['c', c]]) enqueueMerge({ branche, head }, dir);
    assert.equal(await runTrain(), 0, bench.said.join('\n'));
    // Lot entier rouge, puis le lot sans b, vert et revérifié en entier.
    assert.equal(verifies.length, 2, bench.said.join('\n'));
    assert.notEqual(verifies[1].sha, verifies[0].sha);
    assert.equal(verifies[0].mainHead, avant, 'proto/ecrans n\'a pas avancé sur un lot rouge');
    // Confirmation sur le lot entier (un fichier à la fois), puis le préfixe 0 et la dichotomie ; seuls les fichiers en échec sont rejoués.
    assert.ok(rechecks.length >= 3 && rechecks.length <= 4, `${rechecks.length} recherches`);
    assert.equal(rechecks[0].concurrence, 1, 'la confirmation rejoue un fichier à la fois');
    assert.equal(rechecks[0].sha, verifies[0].sha, 'la confirmation porte sur le lot entier');
    assert.ok(rechecks.every((r) => r.failures.length === 1 && r.failures[0] === 'rouge.test.mjs'));
    // b écartée, a et c fusionnées et publiées ; b n'est jamais entrée dans proto/ecrans.
    assert.equal(isAncestor(main, b), false);
    assert.equal(isAncestor(main, a), true);
    assert.equal(isAncestor(main, c), true);
    assert.equal(fs.existsSync(path.join(main, 'cassee.txt')), false);
    assert.equal(publishes.length, 1);
    assert.equal(publishes[0].head, verifies[1].sha, 'la publication porte le lot vérifié sans b');
    const refus = readRefus(dir);
    assert.deepEqual(refus.map((r) => [r.branche, r.head, r.fichiers, r.lot]), [['b', b, ['rouge.test.mjs'], ['a', 'b', 'c']]]);
    assert.match(refus[0].message, /attendu vert/);
    assert.equal(readMergeQueue(dir).find((e) => e.branche === 'b')?.etat, 'refusee');
    assert.equal(readMergeQueue(dir).find((e) => e.branche === 'a'), undefined);
    // Visible en tête de npm run fusionner, avec un brief de reprise.
    assert.match(refusStatus(dir), /REFUSÉES par le train[\s\S]*- b \(commit /);
    assert.match(refusBrief(refus[0]), /rouge\.test\.mjs/);
    assert.equal(trainStatus(dir), undefined, 'le train n\'est pas rouge : la branche fautive est écartée');
    assert.equal(readJson(path.join(dir, 'train-etat.json')).etat, 'vert');
    // Reconfiée, la branche n'est plus refusée.
    enqueueMerge({ branche: 'b', head: b }, dir);
    assert.deepEqual(readRefus(dir), []);
  } finally {
    cleanup(root);
  }
});

test('train : deux branches fautives dans un lot (25/12/2026, 23 h 33 rejoué) : chacune est écartée avec ses seuls échecs, en une recherche qui garde ses jetons', async () => {
  const bench = trainBench();
  const { root, main, branch, dir, publishes, runTrain } = bench;
  // Chaque branche fautive casse son propre fichier de test (faute-<x>.txt fait tomber <x>.test.mjs).
  const tombes = (cwd) => ['a', 'c'].filter((x) => fs.existsSync(path.join(cwd, `faute-${x}.txt`))).map((x) => `${x}.test.mjs`);
  const portes = [];
  // Les jetons de la recherche : gardés d'une étape à l'autre, rendus avant la porte suivante et la publication.
  const reserves = [];
  let tenus = false;
  const reserverJetons = async (options) => {
    reserves.push(options);
    tenus = true;
    return { n: options.voulu, rendre: () => (tenus = false) };
  };
  const pendant = { porte: [], recherche: [] };
  const verify = async (options) => {
    if (options.lents !== false) return { ok: true, failures: [], flaky: [] };
    pendant.porte.push(tenus);
    const failures = tombes(options.cwd);
    portes.push(failures);
    return { ok: !failures.length, failures, flaky: [], details: failures.map((file) => ({ file, details: [{ name: 'tient', error: `attendu vert (${file})` }] })) };
  };
  const recheck = async ({ cwd, failures }) => {
    pendant.recherche.push(tenus);
    return tombes(cwd).filter((f) => failures.includes(f));
  };
  try {
    const a = branch('a', [['faute-a.txt', 'a\n']]);
    const b = branch('b', [['b1.txt', 'b\n']]);
    const c = branch('c', [['faute-c.txt', 'c\n']]);
    const d = branch('d', [['d1.txt', 'd\n']]);
    for (const [branche, head] of [['a', a], ['b', b], ['c', c], ['d', d]]) enqueueMerge({ branche, head }, dir);
    assert.equal(await runTrain({ deps: { verify, recheck, reserverJetons } }), 0, bench.said.join('\n'));
    // Une porte rouge (les deux échecs), puis le lot sans a ni c, vert du premier coup.
    assert.deepEqual(portes, [['a.test.mjs', 'c.test.mjs'], []], bench.said.join('\n'));
    // Une réserve pour toute la recherche (deux fichiers en échec), tenue à chaque étape, rendue avant la porte suivante.
    assert.equal(reserves.length, 1);
    assert.equal(reserves[0].voulu, 2);
    assert.ok(pendant.recherche.length >= 4 && pendant.recherche.every(Boolean), `étapes de la recherche sans les jetons : ${pendant.recherche}`);
    assert.deepEqual(pendant.porte, [false, false]);
    assert.equal(tenus, false, 'rendus à la fin');
    const refus = readRefus(dir);
    assert.deepEqual(refus.map((r) => [r.branche, r.fichiers]).sort(), [['a', ['a.test.mjs']], ['c', ['c.test.mjs']]], 'chaque fautive porte ses seuls échecs');
    assert.match(refus.find((r) => r.branche === 'a').message, /a\.test\.mjs/);
    assert.match(refus.find((r) => r.branche === 'c').message, /c\.test\.mjs/);
    assert.equal(isAncestor(main, a), false);
    assert.equal(isAncestor(main, c), false);
    assert.equal(isAncestor(main, b), true);
    assert.equal(isAncestor(main, d), true);
    assert.equal(publishes.length, 1);
  } finally {
    cleanup(root);
  }
});

test('train : un échec qui passe seul sur le lot entier (charge) n\'écarte personne : instable noté, le lot part', async () => {
  // Rouge à la suite complète, mais le lot (sans cassee.txt) passe quand l'échec est rejoué seul.
  const bench = trainBench({ verdict: (n) => n > 1 });
  const { root, main, git, branch, dir, verifies, rechecks, publishes, runTrain } = bench;
  try {
    const a = branch('a', [['a1.txt', 'a\n']]);
    const b = branch('b', [['b1.txt', 'b\n']]);
    for (const [branche, head] of [['a', a], ['b', b]]) enqueueMerge({ branche, head }, dir);
    assert.equal(await runTrain(), 0, bench.said.join('\n'));
    assert.equal(rechecks.length, 1, 'une seule confirmation, aucune recherche de coupable');
    assert.equal(rechecks[0].concurrence, 1);
    assert.equal(verifies.length, 1, 'le lot n\'est pas refait : sa suite complète est la bonne');
    assert.deepEqual(readRefus(dir), [], 'aucune branche écartée');
    assert.equal(isAncestor(main, a), true);
    assert.equal(isAncestor(main, b), true);
    assert.equal(publishes.length, 1);
    assert.equal(publishes[0].head, verifies[0].sha, 'la préversion porte le lot vérifié');
    assert.equal(readJson(path.join(dir, 'train-etat.json')).etat, 'vert');
    assert.ok(readFlaky(dir)['rouge.test.mjs'], 'noté instable');
    assert.match(bench.said.join('\n'), /instable \(charge\)/);
    assert.equal(git('log', '-1', '--format=%s').startsWith('Version '), true);
  } finally {
    cleanup(root);
  }
});

test('train : une seule branche rouge est écartée, proto/ecrans reste intact et rien ne part', async () => {
  const bench = trainBench();
  const { root, git, branch, dir, publishes, verifies, runTrain } = bench;
  try {
    const avant = git('rev-parse', 'HEAD');
    enqueueMerge({ branche: 'rouge', head: branch('rouge', [['cassee.txt', 'x\n']]) }, dir);
    assert.equal(await runTrain(), 0, bench.said.join('\n'));
    assert.equal(verifies.length, 1);
    assert.equal(git('rev-parse', 'HEAD'), avant, 'proto/ecrans n\'a pas bougé');
    assert.equal(publishes.length, 0, 'rien ne part');
    assert.deepEqual(readRefus(dir).map((r) => r.branche), ['rouge']);
    assert.equal(trainStatus(dir), undefined);
  } finally {
    cleanup(root);
  }
});
