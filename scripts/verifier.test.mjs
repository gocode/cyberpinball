// Boucle de test courte (scripts/verifier.mjs) : quels fichiers de test sont lents, lesquels
// suivent un fichier changé. Une erreur ici ferait sauter des tests en silence pendant le travail.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { EXTENSIONS_CODE, SOURCE_HELPERS, localImports, slowFiles, testsForChanges } from './verifier.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('verifier : un test est lent par lui-même ou par une aide du dossier des tests qu’il importe', () => {
  // Les mots qui rendent un test lent sont assemblés : écrits tels quels, ils rendraient lent ce test-ci.
  const spawn = 'spawn' + 'Sync';
  const modules = {
    'a.test': 'const x = require("./outils");',
    outils: 'const { run' + 'Electron } = require("./electron-run");',
    'electron-run': `const { ${spawn} } = require("node:child_process"); ${spawn}(electron, args);`,
    'b.test': 'const fixtures = require("./fixtures"); const core = require("../store");',
    fixtures: 'module.exports = {};',
    'c.test': 'const p = require.resolve(' + "'electron'" + ', { paths: [REPO] });',
    'boucle.test': 'require("./boucle-b");',
    'boucle-b': 'require("./boucle.test");',
  };
  const read = (name) => modules[name];
  const slow = slowFiles(['a.test.js', 'b.test.js', 'c.test.js', 'boucle.test.js'], read);
  assert.deepEqual([...slow].sort(), ['a.test.js', 'c.test.js']);
  assert.deepEqual([...slowFiles(['a.test.js'], read, { follow: false })], [], 'sans suivre : seul le texte du test compte');
  assert.deepEqual(localImports('require("./x"); import y from "./y.mjs"; require("../z")'), ['x', 'y']);
});

test('verifier : un test de scripts/ qui importe un banc partagé est lent, même s’il ne lance rien lui-même', () => {
  const banc = "import { trainBench } from './train" + "-banc.mjs';";
  const modules = { 'x.test': banc, 'y.test': "import { analyse } from './banc-casque.mjs';" };
  assert.deepEqual([...slowFiles(['x.test.mjs', 'y.test.mjs'], (name) => modules[name], { follow: false })], ['x.test.mjs']);
  // Sur les vrais fichiers : un test du train classé rapide passerait dans les contrôles express, où il dépasserait les délais.
  const dir = path.join(repo, 'scripts');
  const bancs = fs.readdirSync(dir).filter((f) => f.endsWith('.test.mjs') && /^import .* from '\.\/train-banc\.mjs';/m.test(fs.readFileSync(path.join(dir, f), 'utf8')));
  assert.ok(bancs.length >= 7, 'les tests du train sont répartis en plusieurs fichiers');
  const lents = slowFiles(bancs, (name) => fs.readFileSync(path.join(dir, `${name}.mjs`), 'utf8'), { follow: false });
  assert.deepEqual([...lents].sort(), [...bancs].sort());
});

test('verifier : les tests d’un fichier changé sont ceux qui l’importent, le citent ou portent son nom', () => {
  const sources = {
    'vbs.test.js': "import { cachedScript } from '../../../../app/src/vbs';",
    'puppack.test.js': "import { analysePack } from '../puppack';",
    'manuel.test.js': "const css = read('frontend.css');",
    'autre.test.js': "import { vbsLike } from '../vbsfoo';",
  };
  const tests = Object.keys(sources);
  const of = (name) => sources[name];
  assert.deepEqual(testsForChanges(['app/src/vbs.ts'], tests, of), ['vbs.test.js']);
  assert.deepEqual(testsForChanges(['packages/core/src/puppack.ts'], tests, of), ['puppack.test.js']);
  assert.deepEqual(testsForChanges(['app/renderer/frontend.css'], tests, of), ['manuel.test.js']);
  assert.deepEqual(testsForChanges(['packages/core/src/test/autre.test.ts'], tests, of), ['autre.test.js'], 'un test changé se lance lui-même');
  assert.deepEqual(testsForChanges(['docs/manuel.md'], tests, of), []);
});

test('verifier : un test qui relit frontend.ts par l’aide frontend-source est touché quand frontend.ts change', () => {
  const sources = {
    'pare-feu-maj.test.js': 'const frontend_source_1 = require("./frontend-source"); const front = frontend_source_1.frontendSource();',
    'autre.test.js': 'const x = require("./fixtures");',
  };
  const tests = Object.keys(sources);
  const of = (name) => sources[name];
  assert.deepEqual(testsForChanges(['app/src/frontend.ts'], tests, of), ['pare-feu-maj.test.js']);
  assert.deepEqual(testsForChanges(['app/src/vr-frontend.ts'], tests, of), ['pare-feu-maj.test.js']);
  assert.deepEqual(testsForChanges(['app/src/store.ts'], tests, of), []);
  // La liste suit l'aide : un nouveau bloc sorti de frontend.ts s'y inscrit aussi.
  for (const { helper, files } of SOURCE_HELPERS) {
    const text = fs.readFileSync(path.join(repo, 'packages', 'core', 'src', 'test', `${helper}.ts`), 'utf8');
    const lus = [...new Set([...text.matchAll(/'([\w-]+\.ts)'/g)].map((m) => m[1]))].sort();
    assert.deepEqual([...files].sort(), lus, `SOURCE_HELPERS (scripts/verifier.mjs) : les fichiers que lit ${helper}.ts`);
  }
});

test('verifier : un fichier changé touche le test qui le cite, quelle que soit son extension', () => {
  for (const ext of EXTENSIONS_CODE) {
    for (const cite of [`path.join(dossier, 'claude', 'voies.${ext}')`, `require('./claude/voies.${ext}')`, `lit claude/voies.${ext} en entier`]) {
      assert.deepEqual(testsForChanges([`app/src/claude/voies.${ext}`], ['gel.test.js'], () => cite), ['gel.test.js'], cite);
    }
  }
});

test('verifier : une démonstration, un test ou un hôte changés lancent les gardes des doublures', () => {
  const tests = ['demonstrations.test.js', 'doublures.test.js', 'vbs.test.js'];
  const of = () => '';
  assert.deepEqual(testsForChanges(['interne/demos/demo-sante.cjs'], tests, of), ['demonstrations.test.js', 'doublures.test.js']);
  assert.deepEqual(testsForChanges(['packages/core/src/test/vbs.test.ts'], tests, of), ['doublures.test.js', 'vbs.test.js']);
  assert.deepEqual(testsForChanges(['app/src/feedback-service.ts'], tests, of), ['demonstrations.test.js']);
  assert.deepEqual(testsForChanges(['app/src/doublures/feedback.ts'], tests, of), ['demonstrations.test.js', 'doublures.test.js']);
});

test('verifier : la suite rapide et test:electron se partagent tous les tests, les fichiers Electron du dépôt sont lents', () => {
  const dist = path.join(repo, 'packages', 'core', 'dist', 'test');
  if (!fs.existsSync(dist)) return;
  const files = fs.readdirSync(dist).filter((f) => f.endsWith('.test.js'));
  const slow = slowFiles(files, (name) => {
    try {
      return fs.readFileSync(path.join(dist, `${name}.js`), 'utf8');
    } catch {
      return undefined;
    }
  });
  for (const known of ['clavier-reel.test.js', 'clavier-premier-ecran-valider.test.js', 'disposition-ecrans.test.js', 'disposition-ecrans-pages.test.js'])
    if (files.includes(known)) assert.ok(slow.has(known), `${known} : lent`);
  for (const quick of ['coexistence.test.js', 'buttons.test.js']) if (files.includes(quick)) assert.ok(!slow.has(quick), `${quick} : rapide`);
  const pkg = JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8'));
  assert.match(pkg.scripts.verifier, /scripts\/verifier\.mjs/);
  assert.match(pkg.scripts['test:electron'], /scripts\/verifier\.mjs --electron/);
  // L'audit de publication reste avant chaque fusion : avant-fusion et fusionner passent par les contrôles express.
  assert.match(pkg.scripts['avant-fusion'], /scripts\/avant-fusion\.mjs/);
  assert.match(pkg.scripts.fusionner, /scripts\/fusionner\.mjs/);
  const read = (f) => fs.readFileSync(path.join(repo, 'scripts', f), 'utf8');
  assert.match(read('controles.mjs'), /audit-publication\.mjs/, 'l’audit de publication est dans les contrôles express');
  assert.match(read('controles.mjs'), /traductions\.mjs/, 'les traductions aussi');
  assert.match(read('avant-fusion.mjs'), /runControles\(/, 'avant-fusion commence par les contrôles express');
  assert.match(read('fusionner.mjs'), /runControles\(|runAvantFusion\(/, 'fusionner vérifie avant de fusionner');
  // Train de fusion (23/11/2026, porte rapide le 07/12/2026) : la porte rapide avant la publication, la suite lente
  // complète sur proto/ecrans après elle (une fois pour plusieurs lots) ; la version finale exige la suite lente verte.
  const train = read('publication-groupee.mjs');
  // Arbre déjà certifié (25/11/2026) : sans tests rapides, mais toujours compilation et tests lents.
  // Le comportement est fixé dans scripts/train.test.mjs (jamais de publication d'un commit non vérifié).
  assert.match(train, /deps\.verify \?\? \(async \(options\) => \(await import\('\.\/avant-fusion\.mjs'\)\)\.runAvantFusion\(options\)\)/, 'la vérification du train est runAvantFusion');
  assert.match(train, /await verify\(\{ cwd: main, say, complete: true, train: true, testsRapides: !certified, lents: false, garde: placeTrain \}\)[\s\S]*publish\(main, args/, 'la porte rapide avant la publication');
  assert.match(train, /if \(!result\.ok\) \{[\s\S]*return 1;/, 'suite rouge : pas de préversion');
  // 26/11/2026 : proto/ecrans n'avance que sur un lot vert, vérifié dans le candidat, jamais l'inverse.
  assert.match(train, /await verify\(\{ cwd: cand, say, complete: true, train: true, testsRapides: !certified, lents: false, garde: placeTrain \}\)[\s\S]*if \(result\.ok\) \{[\s\S]*await advance\(/,'la porte rapide sur le candidat avant d\'avancer proto/ecrans');
  assert.match(train, /const advance = async[\s\S]*gitRun\(\['merge', '--ff-only', candSha\], main\)[\s\S]*writeTrainState/, 'proto/ecrans n\'avance qu\'en avance rapide sur le candidat vert');
  assert.doesNotMatch(train, /gitRun\(\['merge', '--no-ff'[^\n]*\], main\)/, 'aucune fusion directe dans le dossier principal');
});

test('gardes du dépôt : les tests qui relisent tout le dépôt passent à chaque vérification de branche (marqueur), ou sont gardes lourdes du train', async () => {
  const { collectTests, GARDES_LOURDES, relitLeDepot } = await import('./verifier.mjs');
  const { slowTestsFor } = await import('./avant-fusion.mjs');
  if (!fs.existsSync(path.join(repo, 'packages', 'core', 'dist', 'test'))) return;
  const all = collectTests(repo);
  const byName = new Map(all.map((x) => [x.name, x]));
  // Chaque garde marquée est choisie même quand la branche ne touche rien : où qu'elle soit rangée (lente ou rapide).
  const choisis = new Set(slowTestsFor(all, { complete: false, changed: [] }).map((x) => x.name));
  for (const g of all.filter((x) => x.garde && x.slow)) assert.ok(choisis.has(g.name), `${g.name} : garde marquée, passée à chaque vérification de branche`);
  // Les gardes qui ont fait tomber le train le 26/11/2026 (marquées, jamais retirées sans décision).
  for (const name of ['lecture-bornee', 'offscreen', 'docs-texte', 'power', 'powershell-propre', 'demarrage-bloquant', 'lanceur-tests', 'plancher-textes', 'registre-emprunt', 'reseau-sockets']) {
    const g = byName.get(`${name}.test.js`);
    assert.ok(g?.garde, `${name}.test.ts : le marqueur « // garde-depot » en tête de fichier`);
  }
  // Une nouvelle garde lente qui relit le dépôt doit choisir : marqueur (légère), ou liste des gardes lourdes (le train).
  for (const x of all.filter((t) => t.slow && !t.garde)) {
    if (relitLeDepot(x.source())) assert.ok(GARDES_LOURDES.includes(x.name), `${x.name} relit les sources du dépôt : ajoute « // garde-depot » en tête (si elle est rapide) ou son nom à GARDES_LOURDES (scripts/verifier.mjs)`);
  }
  for (const lourde of GARDES_LOURDES) assert.ok(byName.has(lourde), `${lourde} : garde lourde qui n'existe plus, à retirer de GARDES_LOURDES`);
});

test('gardes du dépôt : un dossier de sources lu par une variable ou une liste est reconnu', async () => {
  const { relitLeDepot } = await import('./verifier.mjs');
  // Les formes écrites sans les nommer d'un bloc, pour que ce fichier ne se reconnaisse pas lui-même.
  const lit = 'readdir' + 'Sync';
  const src = "path.join(REPO_ROOT, 'app', 'src')";
  assert.ok(relitLeDepot(`const dir = ${src};\nfs.${lit}(dir).filter(Boolean);`));
  assert.ok(relitLeDepot(`fs.${lit}(path.join(here, '..', 'app', 'renderer'))`));
  assert.ok(relitLeDepot(`const dirs = [${src}];\nfor (const d of dirs) fs.${lit}(d);`));
  assert.ok(relitLeDepot(`for (const d of [${src}]) fs.${lit}(d, { recursive: true });`));
  assert.ok(!relitLeDepot(`const dir = fs.mkdtempSync('x');\nfs.${lit}(dir);`), 'dossier temporaire');
  assert.ok(!relitLeDepot(`const main = path.join(REPO_ROOT, 'app', 'src', 'main.ts');\nfs.${lit}(tmp);`), 'un fichier cité, pas un dossier relu');
  // Le relevé des textes de tout le dépôt (25/12/2026 : deux lots rouges sur i18n, jamais passée par la branche).
  assert.ok(relitLeDepot(`import { scan${'All'} } from './i18n-scan';\ndescribeReport(scan${'All'}());`));
});

test('gardes du dépôt : un test rapide qui parcourt un dossier de sources nommé en clair passe à chaque branche (27/12/2026)', async () => {
  const { collectTests, litUnDossierDuDepot, testsDeBranche } = await import('./verifier.mjs');
  const lit = 'readdir' + 'Sync';
  // La forme de lecture-bornee-garde : une liste de dossiers en clair, parcourue par une fonction récursive.
  assert.ok(litUnDossierDuDepot(`function sources(d) { return fs.${lit}(d); }\nfor (const dir of ['app/src', 'packages/core/src']) sources(path.join(REPO, dir));`));
  assert.ok(litUnDossierDuDepot(`fs.${lit}(path.join(root, 'app', 'renderer'))`));
  assert.ok(litUnDossierDuDepot(`const d = path.join(base, 'packages', 'core', 'src');\nfor (const f of fs.${lit}(d, { recursive: true })) lire(f);`));
  assert.ok(!litUnDossierDuDepot(`fs.${lit}(fs.mkdtempSync('x'))`), 'dossier temporaire');
  assert.ok(!litUnDossierDuDepot(`import x from '../../scripts/outil.mjs';`), 'un script importé, aucun dossier lu');
  if (!fs.existsSync(path.join(repo, 'packages', 'core', 'dist', 'test'))) return;
  // Les gardes rapides qui échappaient à la vérification des branches : choisies même quand la branche ne touche rien.
  const all = collectTests(repo);
  const rapides = all.filter((t) => !t.slow);
  const choisis = new Set(testsDeBranche(['scripts/rien.mjs'], rapides, all, { relecteurs: true }).map((t) => t.name));
  for (const name of ['lecture-bornee-garde', 'ecritures-atomiques', 'copie-sure', 'jonctions']) {
    const t = all.find((x) => x.name === `${name}.test.js`);
    assert.ok(t, `${name}.test.js existe encore`);
    if (t.slow) continue;
    assert.ok(choisis.has(t.name), `${name}.test.js relit les sources du dépôt : choisi à chaque vérification de branche`);
  }
});

test('vérification de branche : seulement les tests lents que la branche touche ; la suite complète, tous', async () => {
  const { slowTestsFor } = await import('./avant-fusion.mjs');
  const t = (name, slow, source = '') => ({ name, slow, source: () => source });
  const all = [
    t('roue.test.js', true, "import '../../../app/dist/library.js'"),
    t('assistant.test.js', true, "import { wizard } from './wizard'"),
    t('rapide.test.js', false, "import '../library'"),
  ];
  assert.deepEqual(slowTestsFor(all, { complete: true }).map((x) => x.name), ['roue.test.js', 'assistant.test.js']);
  assert.deepEqual(slowTestsFor(all, { complete: false, changed: ['app/src/library.ts'] }).map((x) => x.name), ['roue.test.js']);
  assert.deepEqual(slowTestsFor(all, { complete: false, changed: ['app/src/nouvelle-fonction.ts'] }), []);
});

test('vérification de branche : tests rapides ciblés (touchés ou gardes) ; tous passent à la porte du train', async () => {
  const { testsDeBranche } = await import('./verifier.mjs');
  const t = (name, { garde = false, source = '' } = {}) => ({ name, slow: false, garde, source: () => source });
  const all = [
    t('puppack.test.js', { source: "import { lirePup } from '../puppack.js'" }),
    t('traductions.test.js', { garde: true }),
    t('roue.test.js', { source: "import '../../../app/dist/library.js'" }),
  ];
  assert.deepEqual(testsDeBranche(['packages/core/src/puppack.ts'], all).map((x) => x.name), ['puppack.test.js', 'traductions.test.js']);
  assert.deepEqual(testsDeBranche(['scripts/rien.mjs'], all).map((x) => x.name), ['traductions.test.js'], 'les gardes passent toujours');
  // Tests rapides : ceux qui relisent le dépôt sans marqueur passent aussi (vocabulaire, couleurs…).
  const lit = 'readdir' + 'Sync';
  const relecteur = t('vocabulaire.test.js', { source: `fs.${lit}(path.join(REPO_ROOT, 'app', 'renderer'))` });
  assert.deepEqual(testsDeBranche(['scripts/rien.mjs'], [...all, relecteur], undefined, { relecteurs: true }).map((x) => x.name), ['traductions.test.js', 'vocabulaire.test.js']);
  assert.deepEqual(testsDeBranche(['scripts/rien.mjs'], [...all, relecteur]).map((x) => x.name), ['traductions.test.js'], 'tests lents : les relecteurs sans marqueur sont les gardes lourdes du train');
  // Dépendances ou compilation changées : aucun test ne les cite, tous sont touchés.
  const { toucheTout } = await import('./verifier.mjs');
  assert.equal(toucheTout(['package-lock.json']), true);
  assert.equal(toucheTout(['packages/core/tsconfig.json']), true);
  assert.equal(toucheTout(['app\\tsconfig.build.json']), true);
  assert.equal(toucheTout(['package.json', 'app/src/library.ts']), false, 'un script npm de plus ne touche pas tout');
  // La branche passe ses tests ciblés ; la porte du train (runAvantFusion avec train) les passe tous.
  const source = fs.readFileSync(path.join(repo, 'scripts', 'avant-fusion.mjs'), 'utf8');
  assert.match(source, /const changed = complete \|\| train \? undefined : changedFiles\(cwd, BASE\);/);
  assert.match(source, /runControles\(\{ cwd, say, tests: testsRapides, cibles: changed \}\)/);
  assert.match(source, /commit: verifie\.head, base: verifie\.base, niveau: NIVEAU_CIBLE/, 'certificat ciblé : la porte ne s’en sert pas pour sauter les tests rapides, même celle d’un train lancé avant (pas de `head`)');
  const fusionner = fs.readFileSync(path.join(repo, 'scripts', 'fusionner.mjs'), 'utf8');
  assert.match(fusionner, /\(cert\.head \?\? cert\.commit\) === head/, 'fusionner reconnaît le commit d’une vérification ciblée');
});
