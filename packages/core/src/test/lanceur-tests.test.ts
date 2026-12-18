// garde-depot : relit les sources de tout le dépôt ; passée à chaque vérification de branche, où qu'elle soit rangée (scripts/verifier.mjs)
// La console des tests ne se mêle pas aux résultats sérialisés de node --test (21/11/2026) : un
// console.log du code testé, arrivé dans le même morceau qu'un résultat sous charge, faisait échouer
// le fichier entier sur « Unable to deserialize cloned data » (dedicated-menu). Chaque lancement de
// node --test charge scripts/console-sur-stderr.mjs, qui envoie la console sur la sortie d'erreur.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import { DEMOS, withoutInternal } from './interne';

const preload = path.join(REPO_ROOT, 'scripts', 'console-sur-stderr.mjs');

test('lancements de node --test : tous par NODE_TEST_ARGS, qui charge console-sur-stderr.mjs', () => {
  const scripts = path.join(REPO_ROOT, 'scripts');
  const direct: string[] = [];
  for (const f of fs.readdirSync(scripts).filter((n) => n.endsWith('.mjs') && !n.endsWith('.test.mjs'))) {
    const text = fs.readFileSync(path.join(scripts, f), 'utf8');
    if (/\[\s*'--test'/.test(text)) direct.push(f);
  }
  assert.deepEqual(direct, [], 'un lancement de node --test sans NODE_TEST_ARGS');
  assert.match(fs.readFileSync(path.join(scripts, 'tests-node.mjs'), 'utf8'), /'--import', pathToFileURL\(path\.join\(here, 'console-sur-stderr\.mjs'\)\)\.href, '--test'/);
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
  for (const [name, line] of Object.entries(pkg.scripts)) {
    if (/node --test\b|node [^&]*--test /.test(line)) assert.match(line, /node --import \.\/scripts\/console-sur-stderr\.mjs --test /, name);
  }
});

test('tests lents : Electron installé avant, par vérifier comme par avant-fusion (jamais téléchargé par les tests en parallèle)', () => {
  const scripts = path.join(REPO_ROOT, 'scripts');
  const shared = fs.readFileSync(path.join(scripts, 'tests-node.mjs'), 'utf8');
  assert.match(shared, /export function ensureElectron\(cwd, say = console\.log\)/);
  assert.match(fs.readFileSync(path.join(scripts, 'verifier.mjs'), 'utf8'), /if \(slow\) ensureElectron\(repo\);[\s\S]*spawnSync\(process\.execPath, args/, 'vérifier (et les tests touchés de fusionner) : avant de lancer');
  assert.match(fs.readFileSync(path.join(scripts, 'avant-fusion.mjs'), 'utf8'), /ensureElectron\(cwd, say\);[\s\S]*runSerie\(\{ cwd, files: chosen/);
  // Une seule installation, partagée : plus de copie locale.
  for (const f of fs.readdirSync(scripts).filter((n) => n.endsWith('.mjs') && n !== 'tests-node.mjs')) {
    assert.doesNotMatch(fs.readFileSync(path.join(scripts, f), 'utf8'), /function ensureElectron/, f);
  }
});

test('bancs lancés par les tests : toute capture passe par capture() (nouvel essai sur « UnknownVizError »)', { skip: withoutInternal() }, () => {
  const demos = DEMOS;
  const tests = path.join(REPO_ROOT, 'packages', 'core', 'src', 'test');
  const used = new Set<string>();
  for (const f of fs.readdirSync(tests).filter((n) => n.endsWith('.ts'))) {
    for (const m of fs.readFileSync(path.join(tests, f), 'utf8').matchAll(/DEMOS, '([\w-]+\.cjs)'/g)) used.add(m[1]!);
  }
  assert.ok(used.size > 0, 'des bancs lancés par les tests');
  const bare = [...used].filter((f) => fs.existsSync(path.join(demos, f)) && /\.capturePage\(/.test(fs.readFileSync(path.join(demos, f), 'utf8')));
  assert.deepEqual(bare, [], 'capture directe, sans nouvel essai');
});

// Le 18/12/2026, 699 chemins de test complets ont dépassé la ligne de commande de Windows (spawn
// ENAMETOOLONG) : plus aucune fusion ne passait. Les fichiers partent regroupés en motifs à accolades.
type ArgumentsDeTests = (files: string[], cwd: string) => string[];
const testsNode = () => import(pathToFileURL(path.join(REPO_ROOT, 'scripts', 'tests-node.mjs')).href) as Promise<{ argumentsDeTests: ArgumentsDeTests; LIGNE_DE_COMMANDE_MAX: number; NODE_TEST_ARGS: string[] }>;

test('fichiers de test en arguments : un motif à accolades par dossier, que node --test développe', async () => {
  const { argumentsDeTests, NODE_TEST_ARGS } = await testsNode();
  fs.mkdirSync(path.join(REPO_ROOT, 'tmp'), { recursive: true });
  const dir = fs.mkdtempSync(path.join(REPO_ROOT, 'tmp', 'motifs-'));
  try {
    const sub = path.join(dir, 'a', 'b');
    fs.mkdirSync(sub, { recursive: true });
    for (const n of ['un', 'deux.trois']) fs.writeFileSync(path.join(sub, `${n}.test.js`), `require('node:test').test('${n}', () => {});\n`);
    fs.writeFileSync(path.join(dir, 'seul.test.js'), "require('node:test').test('seul', () => {});\n");
    const files = [path.join(sub, 'un.test.js'), path.join(sub, 'deux.trois.test.js'), path.join(dir, 'seul.test.js'), path.join(sub, 'un.test.js')];
    const args = argumentsDeTests(files, dir);
    assert.deepEqual(args, ['a/b/{un,deux.trois}.test.js', 'seul.test.js']);
    assert.deepEqual(argumentsDeTests([path.join(dir, 'drôle (1).test.js')], dir), ['drôle (1).test.js'], 'caractère de motif : tel quel');
    // Sans NODE_TEST_CONTEXT : sinon ce node --test imbriqué rend ses résultats au lanceur parent, pas sur sa sortie.
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const run = spawnSync(process.execPath, [...NODE_TEST_ARGS, '--test-reporter=tap', ...args], { cwd: dir, encoding: 'utf8', windowsHide: true, env });
    assert.equal(run.status, 0, run.stdout + run.stderr);
    assert.match(run.stdout, /# tests 3\b/, 'les trois fichiers, chacun une fois');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('fichiers de test en arguments : tous les tests du dépôt tiennent largement sur une ligne de commande de Windows', async () => {
  const { argumentsDeTests, LIGNE_DE_COMMANDE_MAX } = await testsNode();
  const dist = path.join(REPO_ROOT, 'packages', 'core', 'dist', 'test');
  const files = fs.readdirSync(path.join(REPO_ROOT, 'packages', 'core', 'src', 'test')).filter((n) => n.endsWith('.test.ts')).map((n) => path.join(dist, n.replace(/\.ts$/, '.js')));
  const longueur = argumentsDeTests(files, REPO_ROOT).join(' ').length;
  // Marge pour l'exécutable, les options et la croissance : une alerte bien avant la panne.
  assert.ok(longueur < LIGNE_DE_COMMANDE_MAX / 2, `${files.length} fichiers : ${longueur} caractères`);
  const scripts = path.join(REPO_ROOT, 'scripts');
  for (const f of ['controles.mjs', 'verifier.mjs']) {
    assert.doesNotMatch(fs.readFileSync(path.join(scripts, f), 'utf8'), /NODE_TEST_ARGS[^\n]*\.map\(\(?\w+\)? => path\.relative\(/, `${f} : chemins complets en arguments`);
  }
});

test('console-sur-stderr.mjs : console.log, info et debug partent sur la sortie d’erreur, la sortie standard reste aux résultats', () => {
  const run = spawnSync(process.execPath, ['--import', pathToFileURL(preload).href, '-e', "console.log('un'); console.info('deux'); console.debug('trois é')"], { encoding: 'utf8', windowsHide: true });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stdout, '');
  assert.equal(run.stderr, 'un\ndeux\ntrois é\n');
});
