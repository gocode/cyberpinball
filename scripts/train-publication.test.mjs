// La publication par le train : préversion interrompue, version déjà en ligne, jamais un commit non vérifié.
// Test lent (il lance git).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { enqueueMerge, releaseEnLigne, unverifiedProblem } from './publication-groupee.mjs';
import { readJson, writeJson } from './coordination.mjs';
import { cleanup, makeRepo, trainBench, wait } from './train-banc.mjs';
import { LISTE_EN_RETARD, seulRetardDeListe } from './sortie-publier.mjs';

test('train : une préversion interrompue est relancée une seule fois ; le plan est recalculé après son envoi (04/12/2026)', async () => {
  // Rien d'autre à publier, puis une branche arrivée pendant l'envoi de la reprise.
  for (const arrivee of [false, true]) {
    let bench;
    bench = trainBench({
      envoi: async (n) => {
        if (n === 2 && arrivee) enqueueMerge({ branche: 'pendant', head: bench.pendant }, bench.dir);
        // Le train a le temps de refaire un tour avant la fin de l'envoi.
        if (n === 2) await wait(300);
        return n !== 1;
      },
    });
    const { root, git, branch, dir, publishes, said, runTrain } = bench;
    try {
      bench.pendant = branch('pendant', [['c.txt', 'c\n']]);
      enqueueMerge({ branche: 'a', head: branch('a', [['a1.txt', 'a\n']]) }, dir);
      assert.equal(await runTrain(), 1, 'envoi coupé');
      const retryFile = path.join(dir, 'publication-a-reprendre.json');
      assert.equal(readJson(retryFile).head, git('rev-parse', 'HEAD'));
      assert.equal(readJson(path.join(dir, 'train-etat.json')).publication, 'echec');
      const avant = said.length;
      assert.equal(await runTrain(), 0, said.join('\n'));
      assert.deepEqual(publishes.map((p) => p.args), [['--rapide', '--essai'], ['--rapide'], ...(arrivee ? [['--rapide', '--essai']] : [])], said.join('\n'));
      assert.equal(fs.existsSync(retryFile), false);
      assert.equal(readJson(path.join(dir, 'train-etat.json')).publication, undefined);
      assert.ok(!said.slice(avant).some((t) => /en échec/.test(t)), said.join(String.fromCharCode(10)));
    } finally {
      cleanup(root);
    }
  }
});

test('train : une préversion en ligne que seules les anciennes bornes ne voient pas encore ne l\'arrête pas ; un autre défaut d\'après publication, si (29/12/2026, 0.3.1-essai.100 rejoué)', async () => {
  // La 0.3.1-essai.100 publiée le même jour (UTC) que la .99 : GitHub la range derrière dans sa liste. Le train s'était
  // arrêté avec un lot vérifié en attente ; il le publie maintenant aussitôt (un autre jour, la liste se rattrape).
  for (const retard of [true, false]) {
    let bench;
    bench = trainBench({
      envoi: async (n) => {
        if (n !== 1) return true;
        enqueueMerge({ branche: 'pendant', head: bench.pendant }, bench.dir);
        await wait(300);
        const out = 'Publiée : https://github.com/exemple/projet/releases/tag/v0.0.1-essai.2\n\nPublication arrêtée : la release 0.0.1-essai.2 est publiée, mais …';
        return { code: retard ? LISTE_EN_RETARD : 1, out, enLigne: true };
      },
    });
    const { root, git, branch, dir, publishes, said, runTrain } = bench;
    try {
      bench.pendant = branch('pendant', [['c.txt', 'c\n']]);
      enqueueMerge({ branche: 'a', head: branch('a', [['a1.txt', 'a\n']]) }, dir);
      const code = await runTrain();
      const etat = readJson(path.join(dir, 'train-etat.json'), {});
      if (retard) {
        assert.equal(code, 0, said.join('\n'));
        assert.equal(publishes.length, 2, 'le lot arrivé pendant l\'envoi part aussitôt');
        assert.equal(etat.publication, undefined);
        assert.ok(said.some((t) => /^Avertissement : la 0\.0\.1-essai\.2 est en ligne/.test(t)), said.join('\n'));
        assert.ok(!said.some((t) => /contrôle des bornes a échoué|en échec/.test(t)), said.join('\n'));
      } else {
        assert.equal(code, 1, 'flux illisible ou autre défaut : le train s\'arrête comme avant');
        assert.equal(publishes.length, 1);
        assert.equal(etat.publication, 'echec');
        assert.equal(etat.publicationSha, publishes[0].frozen, 'npm run fusionner sait quel commit a échoué');
        assert.equal(etat.publicationVersion, '0.0.1-essai.2');
        assert.equal(etat.publicationEnLigne, true);
        assert.ok(said.some((t) => /contrôle des bornes a échoué/.test(t)), said.join('\n'));
        assert.equal(git('log', '-1', '--format=%s', etat.publicationSha), 'Version 0.0.1-essai.2');
      }
    } finally {
      cleanup(root);
    }
  }
});

test('publication : seul le retard de la liste des anciennes bornes sort avec son code à part, posé par publier.mjs', () => {
  const liste = 'les bornes installées avant le 28/11/2026, qui ne lisent que les 10 premières releases…';
  assert.equal(seulRetardDeListe([liste], liste), true);
  assert.equal(seulRetardDeListe(['son flux n\'est pas lisible par les bornes (HTTP 500)', liste], liste), false, 'un vrai défaut avec lui : échec');
  assert.equal(seulRetardDeListe(['au bout d\'une minute, les bornes lisent encore la version 0.0.1'], undefined), false);
  assert.equal(seulRetardDeListe([], undefined), false);
  assert.notEqual(LISTE_EN_RETARD, 0);
  assert.notEqual(LISTE_EN_RETARD, 1);
  const source = fs.readFileSync(new URL('./publier.mjs', import.meta.url), 'utf8');
  assert.match(source, /if \(seulRetardDeListe\(unseen, listeEnRetard\)\) \{[\s\S]{0,400}process\.exit\(LISTE_EN_RETARD\);/);
});

test('train : la fin de l\'envoi se lit au verrou aussitôt (envoiFini), sans attendre le bilan du lot suivant (28/12/2026, 00 h 24 rejoué)', async () => {
  let fini = false;
  const bench = trainBench({ envoi: async () => { await wait(80); fini = true; return true; } });
  const { root, branch, dir, said, runTrain } = bench;
  const lock = path.join(dir, 'chef-publication.lock');
  let pendantLaLente;
  // La suite lente passe pendant l'envoi : elle relit le verrou une fois l'envoi fini, train encore au travail.
  const verify = async (options) => {
    if (options.lents !== false) {
      for (let i = 0; i < 200 && !fini; i++) await wait(10);
      await wait(20);
      pendantLaLente = readJson(lock, {});
    }
    return { ok: true, failures: [], flaky: [] };
  };
  try {
    enqueueMerge({ branche: 'a', head: branch('a', [['a1.txt', 'a\n']]) }, dir);
    assert.equal(await runTrain({ deps: { verify } }), 0, said.join('\n'));
    assert.equal(pendantLaLente?.pid, process.pid, 'verrou lu pendant que le train tient encore la main');
    assert.equal(pendantLaLente.envoi, undefined, 'l\'envoi fini n\'est plus dit ouvert');
    assert.equal(pendantLaLente.envoiFini?.version, '0.0.1-essai.2');
    assert.equal(pendantLaLente.envoiFini?.ok, true);
    assert.ok(said.some((t) => /Envoi fini : la 0\.0\.1-essai\.2 est en ligne/.test(t)), said.join('\n'));
  } finally {
    cleanup(root);
  }
});

test('train : une reprise notée pour une version déjà en ligne n\'est jamais relancée, et l\'état resté faux est réparé', async () => {
  // GitHub lisible : constaté avant le plan, rien n'est lancé. Illisible : publier.mjs répond « existe déjà », sans faux échec.
  for (const illisible of [false, true]) {
    const bench = trainBench({ illisible });
    const { root, git, commit, dir, publishes, enLigne, said, runTrain } = bench;
    try {
      commit('CHANGELOG.md', '## 0.0.1-essai.9\n', 'Version 0.0.1-essai.9');
      enLigne.add('0.0.1-essai.9');
      const head = git('rev-parse', 'HEAD');
      const retryFile = path.join(dir, 'publication-a-reprendre.json');
      writeJson(retryFile, { head, leger: false });
      writeJson(path.join(dir, 'train-etat.json'), { etat: 'vert', sha: head, publication: 'echec', date: new Date().toISOString() });
      assert.equal(await runTrain(), 0, said.join('\n'));
      assert.equal(publishes.length, illisible ? 1 : 0);
      assert.equal(fs.existsSync(retryFile), false);
      assert.equal(readJson(path.join(dir, 'train-etat.json')).publication, undefined);
      assert.ok(said.some((t) => /déjà en ligne/.test(t)), said.join('\n'));
      assert.ok(!said.some((t) => /en échec/.test(t)), said.join('\n'));
    } finally {
      cleanup(root);
    }
  }
});

test('train : « en ligne » se lit sur GitHub par l\'étiquette ; réseau coupé ou dépôt inconnu : on ne sait pas', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-train-'));
  try {
    assert.equal(await releaseEnLigne('1.0.0', root, { fetch: async () => assert.fail('aucun appel sans dépôt') }), undefined);
    writeJson(path.join(root, 'package.json'), { repository: { url: 'https://github.com/exemple/projet.git' } });
    const urls = [];
    const repond = (status) => ({ fetch: async (url) => (urls.push(url), { status }), token: undefined });
    assert.equal(await releaseEnLigne('1.0.0-essai.2', root, repond(200)), true);
    assert.equal(await releaseEnLigne('1.0.0', root, repond(404)), false);
    assert.equal(await releaseEnLigne('1.0.0', root, repond(502)), undefined);
    assert.equal(await releaseEnLigne('1.0.0', root, { fetch: async () => { throw new Error('réseau'); } }), undefined);
    assert.equal(urls[0], 'https://api.github.com/repos/exemple/projet/releases/tags/v1.0.0-essai.2');
  } finally {
    cleanup(root);
  }
});

test('train : le commit envoyé doit être le commit vérifié ou son seul commit de version', () => {
  const { root, main, git, commit } = makeRepo();
  try {
    commit('package.json', '{\n  "name": "essai",\n  "version": "0.0.1",\n  "description": "a"\n}\n', 'paquet');
    const verified = git('rev-parse', 'HEAD');
    assert.equal(unverifiedProblem(main, verified, verified), undefined, 'reprise : le commit vérifié lui-même');
    commit('package.json', '{\n  "name": "essai",\n  "version": "0.0.2",\n  "description": "a"\n}\n', 'Version 0.0.2');
    const version = commit('CHANGELOG.md', '## 0.0.2\n', 'notes');
    // Deux commits au-dessus : pas l'enfant direct.
    assert.match(unverifiedProblem(main, verified, version), /n'est pas le commit vérifié/);
    git('reset', '-q', '--hard', verified);
    fs.writeFileSync(path.join(main, 'package.json'), '{\n  "name": "essai",\n  "version": "0.0.2",\n  "description": "a"\n}\n');
    fs.writeFileSync(path.join(main, 'CHANGELOG.md'), '## 0.0.2\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'Version 0.0.2');
    assert.equal(unverifiedProblem(main, verified, git('rev-parse', 'HEAD')), undefined, 'numéro et CHANGELOG seulement');
    git('reset', '-q', '--hard', verified);
    fs.writeFileSync(path.join(main, 'package.json'), '{\n  "name": "essai",\n  "version": "0.0.2",\n  "description": "b"\n}\n');
    git('commit', '-q', '-am', 'Version 0.0.2');
    assert.match(unverifiedProblem(main, verified, git('rev-parse', 'HEAD')), /n'est pas le commit vérifié/, 'autre chose que le numéro');
    git('reset', '-q', '--hard', verified);
    assert.match(unverifiedProblem(main, verified, commit('a.txt', 'source changée\n', 'Version 0.0.2')), /n'est pas le commit vérifié/);
  } finally {
    cleanup(root);
  }
});
