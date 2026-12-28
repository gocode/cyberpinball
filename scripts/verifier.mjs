// Boucle de test courte, pendant le travail : seulement les tests utiles, sans l'audit de publication.
//   npm run verifier                       -> compile, puis tous les tests rapides (sans Electron ni Chromium)
//   npm run verifier -- puppack vbs        -> compile, puis les fichiers de test dont le nom contient un des motifs
//   npm run verifier -- --modifies         -> les tests qui importent ou citent un fichier changé depuis proto/ecrans
//   npm run verifier -- --base main --modifies -> idem, par rapport à une autre branche
//   npm run verifier -- --nom "garde-fou"  -> filtre aussi les tests par leur nom (--test-name-pattern)
//   npm run verifier -- --sans-build ...   -> sans recompiler
//   npm run test:electron                  -> seulement les tests lents : Electron, Chromium, processus lancés
//   npm test (verifier --tout)             -> tous les tests, rapides et lents
// Les fichiers lancés en même temps sont pris aux jetons du poste, partagés par tous les worktrees (jetons-tests.mjs).
//
// La suite complète reste `npm test`, une fois avant chaque préversion ; l'audit de publication
// (scripts/audit-publication.mjs) reste lancé par `npm run avant-fusion`, `npm run envoyer` et
// `npm run publier`. Mesure du 17/11/2026 : `npm test` durait environ 15 minutes et sessions le
// lançaient à chaque petite modification.
//
// Un fichier de test est « lent » s'il lance Electron, Chromium ou un autre processus, lui-même ou
// par un module d'aide du dossier des tests qu'il importe (clavier-reel-outils, electron-run…). Un
// test de scripts/ ne compte que par son propre texte (il importe le script testé, qui lance git ou tsc), ou par le
// banc partagé `…-banc.mjs` qu'il importe.
// Garde-fou : scripts/verifier.test.mjs.

import { execFileSync, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NODE_TEST_ARGS, argumentsDeTests, ensureElectron } from './tests-node.mjs';
import { preparerDependances } from './dependances.mjs';
import { jetonsMax, nomSuite, prendreJetons, prioriteBasse } from './jetons-tests.mjs';

delete process.env.PSModulePath; // hérité de PowerShell 7, il prive Windows PowerShell 5.1 de Get-FileHash (powershell-propre.test.ts)

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEST_DIR = path.join(repo, 'packages', 'core', 'dist', 'test');
const SRC_TEST_DIR = path.join(repo, 'packages', 'core', 'src', 'test');
const SCRIPTS = path.join(repo, 'scripts');

/**
 * Ce qui fait d'un module de test un test lent : lancer Electron, Chromium ou un autre processus, ou importer un banc
 * partagé (`./…-banc.mjs`, par exemple scripts/train-banc.mjs), qui les lance pour lui.
 */
export const SLOW = /from\s+['"]\.\/[\w-]+-banc\.mjs['"]|runElectron|require\.resolve\(['"]electron['"]|require\(['"]electron['"]\)|\bspawnSync\b|\bspawn\(|\bexecFileSync\b|\bexecSync\b|\bexecFile\(|\bfork\(/;

/** Modules locaux (même dossier) importés par un module compilé ou un script. */
export function localImports(text) {
  const found = new Set();
  for (const m of text.matchAll(/(?:require\(|from\s+|import\()\s*['"]\.\/([^'"]+)['"]/g)) found.add(m[1].replace(/\.(js|mjs|cjs)$/, ''));
  return [...found];
}

/**
 * Lents parmi `files` (noms de fichiers d'un même dossier) : un module est lent s'il correspond à
 * SLOW, ou s'il importe (de proche en proche, dans ce dossier) un module lent.
 * `read(name)` rend le texte du module `name` (sans extension), ou undefined s'il n'existe pas.
 */
export function slowFiles(files, read, { follow = true } = {}) {
  const memo = new Map();
  const isSlow = (name, seen) => {
    if (memo.has(name)) return memo.get(name);
    if (seen.has(name)) return false;
    seen.add(name);
    const text = read(name);
    const slow = text !== undefined && (SLOW.test(text) || (follow && localImports(text).some((dep) => isSlow(dep, seen))));
    memo.set(name, slow);
    return slow;
  };
  return new Set(files.filter((file) => isSlow(file.replace(/\.(js|mjs|cjs)$/, ''), new Set())));
}

/**
 * Gardes qui relisent tout un dossier sans en citer les fichiers : lancées quand un fichier qu'elles
 * relisent change. Une démonstration ou un test qui écrit une doublure à la main, ou un hôte de
 * l'application qui gagne un membre, se voient ainsi dès `--modifies`, pas seulement à avant-fusion.
 */
export const FOLDER_GUARDS = [
  { when: /^(interne\/demos\/|app\/src\/)/, test: 'demonstrations' },
  { when: /^(interne\/demos\/|packages\/core\/src\/test\/|app\/src\/doublures\/)/, test: 'doublures' },
];

/**
 * Aides de test qui rendent le texte de sources de l'application : le test qui importe l'aide relit ces fichiers par
 * motif sans les citer. Le 11/12/2026, pare-feu-maj et table-surprise-catalog, que leur branche avait rendus rouges en
 * changeant une ligne de frontend.ts, n'ont été vus que par la suite lente, après la publication.
 * Liste tenue égale aux fichiers que l'aide lit par scripts/verifier.test.mjs.
 */
export const SOURCE_HELPERS = [{ helper: 'frontend-source', files: ['frontend.ts', 'library.ts', 'vision3d-menu.ts', 'vr-frontend.ts'] }];

/**
 * Marqueur d'une garde du dépôt : un test qui relit les sources de tout le dépôt (écritures atomiques, lectures
 * bornées, fenêtres cachées…) sans en citer les fichiers. Une ligne « // garde-depot : … » en tête du fichier
 * (ou de sa source .ts) la fait passer à CHAQUE vérification de branche, où qu'elle soit rangée : un test est
 * « lent » dès qu'il contient `spawnSync` même dans une expression régulière, et les gardes rangées avec les tests
 * lents n'étaient lancées que si la branche touchait un fichier qu'elles citent. Le 26/11/2026, trois branches
 * ont ainsi atteint le train avec une garde (lecture-bornee, offscreen) rouge, et le train s'est arrêté.
 * Règle fixée par scripts/verifier.test.mjs.
 */
export const GARDE_MARQUEUR = /^\/\/ garde-depot\b/m;

/**
 * Gardes lourdes connues : relisent les sources mais durent plus d'une demi-minute (Electron, Chromium) ; le
 * train les passe, pas chaque branche. Une nouvelle garde qui relit le dépôt doit choisir : marqueur, ou cette liste.
 */
export const GARDES_LOURDES = ['focus-hors-ecran.test.js', 'icons.test.js', 'saisie-robuste.test.js', 'telecommande.test.js'];

/** Un chemin construit depuis le dépôt vers un dossier de sources : `path.join(REPO_ROOT, 'app', 'src')`. */
const DOSSIER_SOURCES = String.raw`path\.join\(\s*(?:REPO_ROOT|REPO|repo|here|__dirname)\b[^()\n]*?['"/](?:src|renderer|scripts)(?![\w.-])[^()\n]*\)`;

/**
 * Ce test lent relit-il les sources du dépôt (liste git, dossier des sources) ? Heuristique pour la règle des gardes.
 * Le dossier peut être lu en direct, ou rangé d'abord dans une variable (ou une liste parcourue) : le 12/12/2026,
 * registre-emprunt, qui relit app/src par `const dir = …; readdirSync(dir)`, échappait à la règle ; sans marqueur, il
 * n'a pas été lancé sur la branche qui ajoutait un homonyme de windowsRegistry, et le train s'est arrêté.
 */
export function relitLeDepot(source) {
  const text = source ?? '';
  if (/['"]ls-files['"]|readdirSync\(\s*(?:APP_SRC|SOURCES|RENDERER|path\.join\(REPO)/.test(text)) return true;
  // Le relevé des textes de tout le dépôt (i18n-scan) : une branche qui ajoute un texte codé en dur ne cite pas ce test
  // (25/12/2026 : deux lots du train rouges sur i18n, que la vérification de la branche n'avait pas passé).
  if (/\bscanAll\(/.test(text)) return true;
  if (new RegExp(String.raw`readdirSync\(\s*` + DOSSIER_SOURCES).test(text)) return true;
  const noms = [];
  for (const m of text.matchAll(new RegExp(String.raw`(?:const|let)\s+(\w+)\s*=\s*` + DOSSIER_SOURCES + String.raw`\s*;`, 'g'))) noms.push(m[1]);
  // Listes de dossiers, nommées ou écrites dans la boucle : c'est la variable de boucle qui est lue.
  const listes = [...text.matchAll(new RegExp(String.raw`(?:const|let)\s+(\w+)\s*=\s*\[\s*` + DOSSIER_SOURCES, 'g'))].map((m) => m[1]);
  for (const m of text.matchAll(new RegExp(String.raw`for\s*\(\s*(?:const|let)\s+(\w+)\s+of\s+(?:(\w+)\)|\[\s*` + DOSSIER_SOURCES + ')', 'g'))) {
    if (m[2] === undefined || listes.includes(m[2])) noms.push(m[1]);
  }
  return noms.some((n) => new RegExp(String.raw`readdirSync\(\s*` + n + String.raw`\s*[,)]`).test(text));
}

/** Lecture d'un dossier (ou de la liste git), quel qu'en soit l'argument. */
const LIT_UN_DOSSIER = /\breaddir(?:Sync)?\s*\(|\bopendir(?:Sync)?\s*\(|['"]ls-files['"]|\bglob(?:Sync)?\s*\(/;

/** Un dossier de sources du dépôt écrit en clair : 'app/src', 'packages/core/src', 'scripts', ou path.join(…, 'app', 'src'). */
const DOSSIER_DU_DEPOT = new RegExp(
  [
    String.raw`['"\x60](?:app\/(?:src|renderer)|packages\/[\w-]+(?:\/src)?|scripts|interne|docs)\/?['"\x60]`,
    String.raw`['"]app['"]\s*,\s*['"](?:src|renderer)['"]`,
    String.raw`['"]packages['"]\s*,\s*['"][\w-]+['"]\s*,\s*['"]src['"]`,
  ].join('|'),
);

/**
 * Règle plus large que relitLeDepot, réservée aux tests rapides (quelques secondes de plus par branche) : le test lit
 * un dossier et nomme en clair un dossier de sources du dépôt, quel que soit le chemin entre les deux (liste parcourue
 * par une fonction récursive, variable de dépôt maison). Le 27/12/2026, lecture-bornee-garde, qui parcourt ainsi
 * 'app/src' et 'packages/core/src', n'a pas tourné sur la branche qui ajoutait une lecture non bornée, et la porte du
 * train est tombée sur tout le lot ; ecritures-atomiques, copie-sure et jonctions échappaient de même. Les tests lents
 * gardent la règle étroite : ceux que celle-ci ajouterait ne font qu'importer un script (banc, outil interne).
 */
export function litUnDossierDuDepot(source) {
  const text = source ?? '';
  return LIT_UN_DOSSIER.test(text) && DOSSIER_DU_DEPOT.test(text);
}

/**
 * Extensions de code : retirées du nom d'un fichier changé, puis acceptées dans ce qu'un test cite. Une seule liste pour
 * les deux : le 28/12/2026, `.cjs` n'était que retiré, un voies.cjs modifié ne sélectionnait pas le test qui le cite,
 * et la suite lente du train est tombée.
 */
export const EXTENSIONS_CODE = ['ts', 'tsx', 'js', 'mjs', 'cjs'];
const EXT = EXTENSIONS_CODE.join('|');

/** Les fichiers de test qui importent ou citent un des fichiers changés (noms de base, sans extension). */
export function testsForChanges(changed, tests, sourceOf) {
  const bases = new Set();
  const direct = new Set();
  for (const file of changed) {
    const base = path.basename(file).replace(new RegExp(`\\.(test\\.)?(${EXT})$`), '');
    if (/\.test\.(ts|mjs)$/.test(file)) direct.add(base);
    else bases.add(base);
    for (const { helper, files } of SOURCE_HELPERS) if (files.some((f) => file.replace(/\\/g, '/').endsWith(`app/src/${f}`))) bases.add(helper);
    for (const guard of FOLDER_GUARDS) if (guard.when.test(file.replace(/\\/g, '/'))) direct.add(guard.test);
  }
  return tests.filter((test) => {
    const base = test.replace(/\.test\.(js|mjs)$/, '');
    if (direct.has(base)) return true;
    const text = sourceOf(test) ?? '';
    for (const b of bases) {
      const escaped = b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`['"/]${escaped}(\\.(${EXT}))?['"]|\\b${escaped}\\.(${EXT}|css|html)\\b`).test(text)) return true;
    }
    return false;
  });
}

/** Fichiers changés par la branche depuis `base`, commités ou non (chemins relatifs). */
export function changedFiles(root = repo, base = 'proto/ecrans') {
  const diff = execFileSync('git', ['diff', '--name-only', `${base}...HEAD`], { cwd: root, encoding: 'utf8' });
  const status = execFileSync('git', ['status', '--porcelain', '-uall'], { cwd: root, encoding: 'utf8' });
  return [...diff.split('\n'), ...status.split('\n').map((l) => l.slice(3))].map((l) => l.trim()).filter(Boolean);
}

/** Parmi `tests` (de collectTests), ceux qui importent ou citent un des fichiers `changed`. */
export function touchedTests(changed, tests, all = tests) {
  const names = new Set(testsForChanges(changed, tests.map((t) => t.name), (name) => all.find((t) => t.name === name)?.source()));
  return tests.filter((t) => names.has(t.name));
}

/**
 * Parmi `tests`, ceux que passe la vérification d'une branche : les gardes du dépôt (// garde-depot), touchées ou non,
 * et ceux qui importent ou citent un fichier changé. Rapides comme lents : tous les tests rapides passent une fois par
 * lot, à la porte du train, et la suite lente complète une fois par préversion (scripts/publication-groupee.mjs).
 * `relecteurs` (tests rapides) : aussi ceux qui relisent le dépôt sans le marqueur (relitLeDepot, litUnDossierDuDepot),
 * environ quatre-vingts vérifications transversales (vocabulaire, couleurs, sorties, écritures…) qu'aucun fichier changé
 * ne nomme. Les lents qui relisent le dépôt sans marqueur sont les gardes lourdes, laissées au train.
 */
export function testsDeBranche(changed, tests, all = tests, { relecteurs = false } = {}) {
  const touched = new Set(touchedTests(changed, tests, all).map((t) => t.name));
  const relit = (t) => {
    const source = t.source();
    return relitLeDepot(source) || litUnDossierDuDepot(source);
  };
  return tests.filter((t) => t.garde || touched.has(t.name) || (relecteurs && relit(t)));
}

/** Dépendances installées ou réglages de compilation : un tel changement touche tous les tests, sans qu'aucun ne le cite. */
const TOUT_LE_DEPOT = /^(?:(?:app|packages\/[^/]+)\/)?(?:package-lock\.json|tsconfig[^/]*\.json)$/;

/** La branche change-t-elle un fichier qui touche tous les tests (elle passe alors tous les tests rapides) ? */
export const toucheTout = (changed) => changed.some((f) => TOUT_LE_DEPOT.test(f.replace(/\\/g, '/')));

function parseArgs(argv) {
  const opts = { patterns: [], electron: false, modifies: false, build: true, base: 'proto/ecrans', name: undefined };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--electron') opts.electron = true;
    else if (a === '--tout') opts.tout = true;
    else if (a === '--modifies') opts.modifies = true;
    else if (a === '--sans-build') opts.build = false;
    else if (a === '--base') opts.base = argv[++i];
    else if (a === '--nom') opts.name = argv[++i];
    else opts.patterns.push(a.toLowerCase());
  }
  return opts;
}

function readIfExists(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return undefined;
  }
}

/**
 * Tous les fichiers de test (compilés et scripts), chacun marqué lent ou rapide. Sert aussi aux
 * contrôles express (tous les rapides) et à avant-fusion (les lents) : scripts/controles.mjs.
 */
export function collectTests(root = repo) {
  const testDir = path.join(root, 'packages', 'core', 'dist', 'test');
  const srcTestDir = path.join(root, 'packages', 'core', 'src', 'test');
  const scriptsDir = path.join(root, 'scripts');
  const core = fs.readdirSync(testDir).filter((f) => f.endsWith('.test.js'));
  const scripts = fs.readdirSync(scriptsDir).filter((f) => f.endsWith('.test.mjs'));
  const slowCore = slowFiles(core, (name) => readIfExists(path.join(testDir, `${name}.js`)));
  // Les tests des scripts importent les scripts eux-mêmes (qui lancent git, tsc…) : seul le test compte.
  const slowScripts = slowFiles(scripts, (name) => readIfExists(path.join(scriptsDir, `${name}.mjs`)), { follow: false });
  const entry = (name, file, slow, source) => ({ name, file, slow, garde: GARDE_MARQUEUR.test(source() ?? ''), source });
  return [
    ...core.map((f) => entry(f, path.join(testDir, f), slowCore.has(f), () => readIfExists(path.join(srcTestDir, f.replace(/\.js$/, '.ts'))))),
    ...scripts.map((f) => entry(f, path.join(scriptsDir, f), slowScripts.has(f), () => readIfExists(path.join(scriptsDir, f)))),
  ];
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  // Priorité basse pour la compilation et les tests (hérités par ce que ce processus lance) : l'interface et les autres
  // sessions restent fluides (jetons-tests.mjs).
  prioriteBasse();
  // Worktree neuf : dépendances liées à la réserve partagée, jamais un npm ci de plus (dependances.mjs).
  await preparerDependances(repo);
  if (opts.build) {
    const run = spawnSync('npm run build', { cwd: repo, stdio: 'inherit', shell: true });
    if (run.status !== 0) process.exit(run.status ?? 1);
  }
  const all = collectTests();
  let chosen;
  if (opts.tout) chosen = all;
  else if (opts.electron) chosen = all.filter((t) => t.slow && (!opts.patterns.length || opts.patterns.some((p) => t.name.toLowerCase().includes(p))));
  else if (opts.patterns.length) chosen = all.filter((t) => opts.patterns.some((p) => t.name.toLowerCase().includes(p)));
  else chosen = all.filter((t) => !t.slow);
  if (opts.modifies) {
    const base = opts.patterns.length || opts.electron ? chosen : all;
    chosen = touchedTests(changedFiles(repo, opts.base), base, all);
  }
  if (!chosen.length) {
    console.log('Aucun fichier de test ne correspond.');
    return;
  }
  const slow = chosen.filter((t) => t.slow).length;
  console.log(`${chosen.length} fichier(s) de test${slow ? `, dont ${slow} lent(s) (Electron, Chromium ou processus)` : ''}.`);
  if (slow) ensureElectron(repo);
  // Jetons du poste : autant de fichiers en même temps que de jetons obtenus, partagés avec les suites des autres worktrees
  // (jetons-tests.mjs). Le message dit quand la série attend ou tourne avec moins de processus.
  const voulu = Math.min(chosen.length, jetonsMax());
  const jetons = await prendreJetons({ cwd: repo, voulu, min: Math.ceil(voulu / 3), quoi: nomSuite(repo, 'verifier'), say: console.log });
  const args = [...NODE_TEST_ARGS, `--test-concurrency=${jetons.n}`, ...(opts.name ? ['--test-name-pattern', opts.name] : []), ...argumentsDeTests(chosen.map((t) => t.file), repo)];
  // Repères du canal des scripts de VPX (canal-vbs.ts) à part : les essais n'écrasent pas ceux d'une vraie partie en cours.
  const canal = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-canal-essais-'));
  const run = spawnSync(process.execPath, args, { cwd: repo, stdio: 'inherit', env: { ...process.env, CYBERPINBALL_CANAL_DIR: canal } });
  fs.rmSync(canal, { recursive: true, force: true });
  jetons.rendre();
  process.exit(run.status ?? 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
