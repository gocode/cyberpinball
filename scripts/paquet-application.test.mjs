// garde-depot : relit les sources de tout le dépôt ; passée à chaque vérification de branche, où qu'elle soit rangée (scripts/verifier.mjs)
// Garde-fou du paquet de l'application (scripts/paquet-application.mjs) : la préversion
// 0.1.13-essai.1 est partie sans son code, deux fabrications s'étant croisées dans le même dossier.
// Un paquet sans code est refusé avant GitHub, et une seconde fabrication attend la première.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { builtApart, forPublication, lockBuild, PUBLISHED_FILES, PUBLISHED_NATIVE, stageProblems, VITAL_FILES, windowsTar, zipProblems } from './paquet-application.mjs';

const windows = process.platform === 'win32' && fs.existsSync(windowsTar());

function fullStage(dir, files = VITAL_FILES) {
  for (const f of files) {
    const file = path.join(dir, ...f.split('/'));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '');
  }
}

test('paquet : un dossier complet passe ; sans dist\\ ni renderer\\ (essai.1), chaque manque est nommé', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-paquet-'));
  try {
    fullStage(dir);
    assert.deepEqual(stageProblems(dir), []);
    fs.rmSync(path.join(dir, 'dist'), { recursive: true });
    fs.rmSync(path.join(dir, 'renderer'), { recursive: true });
    assert.deepEqual(stageProblems(dir), ['dist/main.js', 'dist/preload.js', 'dist/maj-legere.js', 'dist/veilleur.js', 'renderer/frontend.html', 'renderer/screen.html']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('paquet : le zip relu avant l’envoi ; incomplet ou illisible, il est refusé', { skip: windows ? false : 'tar.exe de Windows absent' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-paquet-'));
  try {
    const stage = path.join(dir, 'app');
    fullStage(stage);
    const zip = path.join(dir, 'complet.zip');
    assert.equal(spawnSync(windowsTar(), ['-a', '-c', '-f', zip, '-C', stage, ...fs.readdirSync(stage)]).status, 0);
    assert.deepEqual(zipProblems(zip), []);
    // Comme l'essai.1 : tout sauf le code et l'interface.
    const partial = path.join(dir, 'incomplet.zip');
    const kept = fs.readdirSync(stage).filter((n) => n !== 'dist' && n !== 'renderer');
    assert.equal(spawnSync(windowsTar(), ['-a', '-c', '-f', partial, '-C', stage, ...kept]).status, 0);
    assert.ok(zipProblems(partial).includes('dist/main.js'));
    const broken = path.join(dir, 'casse.zip');
    fs.writeFileSync(broken, 'pas un zip');
    assert.match(zipProblems(broken)[0], /illisible|dist\/main\.js/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('publication : un paquet sans le VPX corrigé, ou sans un autre composant natif, est refusé (essais 109 à 113)', { skip: windows ? false : 'tar.exe de Windows absent' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-paquet-'));
  try {
    const stage = path.join(dir, 'app');
    fullStage(stage, PUBLISHED_FILES);
    assert.deepEqual(stageProblems(stage, PUBLISHED_FILES), []);
    const zip = (name) => {
      const file = path.join(dir, name);
      assert.equal(spawnSync(windowsTar(), ['-a', '-c', '-f', file, '-C', stage, ...fs.readdirSync(stage)]).status, 0);
      return file;
    };
    assert.deepEqual(zipProblems(zip('complet.zip'), windowsTar(), PUBLISHED_FILES), []);
    fs.rmSync(path.join(stage, 'natif', 'vpx-corrige'), { recursive: true });
    const vpx = PUBLISHED_NATIVE.filter((f) => f.startsWith('natif/vpx-corrige/'));
    assert.equal(vpx.length, 8);
    assert.deepEqual(stageProblems(stage, PUBLISHED_FILES), vpx);
    const without = zip('sans-vpx.zip');
    assert.deepEqual(zipProblems(without, windowsTar(), PUBLISHED_FILES), vpx);
    assert.deepEqual(zipProblems(without), [], 'une fabrication ordinaire, sans outils C++, reste possible');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('publication : fabriquer.mjs s’arrête si le VPX corrigé ne se construit pas, publier.mjs relit tout ce qui part', () => {
  const scripts = path.dirname(fileURLToPath(import.meta.url));
  const read = (name) => fs.readFileSync(path.join(scripts, name), 'utf8').replace(/\r\n/g, '\n');
  const fabriquer = read('fabriquer.mjs');
  const failure = /\} catch \(error\) \{\n    if \(forPublication\(\)\) \{\n[^\n]*VPX corrigé : pas construit[^\n]*\n      process\.exit\(1\);/;
  assert.match(fabriquer, failure);
  assert.match(fabriquer, /stageProblems\(stage, forPublication\(\) \? PUBLISHED_FILES : VITAL_FILES\)/);
  const publier = read('publier.mjs');
  assert.match(publier, /CYBERPINBALL_FABRICATION_PARENT: String\(process\.pid\)/);
  assert.match(publier, /zipProblems\(appPackage, windowsTar\(\), PUBLISHED_FILES\)/);
  const saved = process.env.CYBERPINBALL_FABRICATION_PARENT;
  try {
    delete process.env.CYBERPINBALL_FABRICATION_PARENT;
    assert.equal(forPublication(), false);
    process.env.CYBERPINBALL_FABRICATION_PARENT = '1234';
    assert.equal(forPublication(), true);
  } finally {
    if (saved === undefined) delete process.env.CYBERPINBALL_FABRICATION_PARENT;
    else process.env.CYBERPINBALL_FABRICATION_PARENT = saved;
  }
});

test('verrou de fabrication : la seconde est refusée tant que la première vit ; un verrou orphelin est repris', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-verrou-'));
  try {
    // Un processus vivant (celui des tests) tient le verrou : une autre fabrication est refusée.
    fs.writeFileSync(path.join(dir, '.fabrication.lock'), JSON.stringify({ pid: process.pid, since: 'maintenant' }));
    assert.throws(() => lockBuild(dir, 999_999), /une autre fabrication tourne/);
    // Fabrication lancée par publier.mjs, qui tient le verrou : acceptée.
    process.env.CYBERPINBALL_FABRICATION_PARENT = String(process.pid);
    try {
      assert.doesNotThrow(() => lockBuild(dir, 999_999));
    } finally {
      delete process.env.CYBERPINBALL_FABRICATION_PARENT;
    }
    // Un verrou laissé par un processus disparu : repris, puis libéré.
    fs.writeFileSync(path.join(dir, '.fabrication.lock'), JSON.stringify({ pid: 2_000_000_000, since: 'hier' }));
    const release = lockBuild(dir, process.pid);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, '.fabrication.lock'), 'utf8')).pid, process.pid);
    release();
    assert.ok(!fs.existsSync(path.join(dir, '.fabrication.lock')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/** Contenu de tous les fichiers d'un dossier, pour constater que rien n'a été écrit. */
function snapshot(dir) {
  const files = {};
  for (const entry of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) {
      const file = path.join(entry.parentPath, entry.name);
      files[path.relative(dir, file)] = fs.readFileSync(file, 'utf8');
    }
  }
  return files;
}

// Le 17/11/2026, une seconde publication lancée pendant la 0.1.14-essai.35 a lu les étiquettes de
// GitHub, pris le même numéro, rassemblé changements/ et fait son propre commit « Version
// 0.1.14-essai.35 » ; le verrou ne l'a arrêtée qu'à la fabrication. Le verrou est désormais la
// première chose que fait publier.mjs : essayé sur une copie des scripts, sans GitHub ni git.
test('publication : avec le verrou tenu par une autre, elle s’arrête avant toute écriture ; un verrou orphelin est repris et libéré à la fin', () => {
  const scripts = path.dirname(fileURLToPath(import.meta.url));
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-publier-'));
  try {
    fs.mkdirSync(path.join(root, 'scripts'));
    for (const name of fs.readdirSync(scripts).filter((n) => n.endsWith('.mjs'))) fs.copyFileSync(path.join(scripts, name), path.join(root, 'scripts', name));
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'essai', version: '0.1.14-essai.34', repository: { url: 'https://github.com/exemple/essai' } }));
    fs.writeFileSync(path.join(root, 'CHANGELOG.md'), '# Nouveautés\n');
    fs.mkdirSync(path.join(root, 'changements'));
    fs.writeFileSync(path.join(root, 'changements', 'branche.md'), '## Français\n\n- Un point.\n\n## English\n\n- A point.\n');
    const lock = path.join(root, 'release', '.fabrication.lock');
    fs.mkdirSync(path.dirname(lock));
    const env = { ...process.env };
    delete env.CYBERPINBALL_FABRICATION_PARENT;
    delete env.CYBERPINBALL_VERSION_ESSAI;
    const publish = () => spawnSync(process.execPath, [path.join(root, 'scripts', 'publier.mjs'), '--rapide', '--essai'], { cwd: root, env, encoding: 'utf8', timeout: 60_000, windowsHide: true });

    // Une publication en cours (le processus des tests, vivant) tient le verrou.
    fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, since: 'maintenant' }));
    const before = snapshot(root);
    const second = publish();
    assert.equal(second.status, 1, second.stdout + second.stderr);
    assert.match(second.stderr, new RegExp(`Publication arrêtée : une autre fabrication tourne dans ce dossier \\(processus ${process.pid}`));
    assert.doesNotMatch(second.stdout, /Compilation|Numéro de version/);
    assert.deepEqual(snapshot(root), before, 'rien n’est écrit : ni package.json, ni CHANGELOG, ni changements/, ni le verrou');

    // Verrou d'un processus disparu : repris, la publication commence (et échoue ici faute de
    // TypeScript dans la copie), et le verrou est libéré à sa sortie.
    fs.writeFileSync(lock, JSON.stringify({ pid: 2_000_000_000, since: 'hier' }));
    const after = publish();
    assert.notEqual(after.status, 0);
    assert.match(after.stdout, /Compilation TypeScript/);
    assert.ok(!fs.existsSync(lock), 'verrou libéré à la sortie');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// Le 19/11/2026, le serveur des morceaux du Juke-box (jukebox-media-worker.js, chargé par son nom)
// n'était pas fabriqué à part : main.js est un seul fichier regroupé, le script manquait à côté, le
// processus utilitaire plantait dans l'application installée. Tout script que app/src charge par son
// nom à côté de lui doit être fabriqué à part.
test('fabrication : chaque script chargé par son nom (path.join(__dirname, …)) est fabriqué à part', () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const src = path.join(here, '..', 'app', 'src');
  const named = new Set();
  for (const file of fs.readdirSync(src).filter((f) => f.endsWith('.ts'))) {
    for (const m of fs.readFileSync(path.join(src, file), 'utf8').matchAll(/path\.join\(__dirname, '([^'/\\]+\.js)'\)/g)) named.add(m[1]);
  }
  assert.ok(named.has('jukebox-media-worker.js') && named.has('veilleur.js'), 'la recherche trouve bien les scripts chargés par leur nom');
  // adblock-preload.js est copié tel quel depuis le paquet de Ghostery (fabriquer.mjs).
  assert.deepEqual([...named].filter((name) => !builtApart(name)).sort(), []);
});

// Lancé depuis Git Bash, 'tar.exe' désigne le GNU tar de Git : il lit "C:\..." comme une machine distante
// ("Cannot connect to C: resolve failed") et n'écrit pas de zip. La préversion de la série VPX 19 en est tombée.
test('paquet : aucun script ne lance le tar trouvé dans le PATH, seulement celui de Windows (windowsTar)', () => {
  const scripts = path.dirname(fileURLToPath(import.meta.url));
  const appel = /\b(spawn|spawnSync|execFile|execFileSync|exec|execSync|run)\(\s*['"\u0060]tar(\.exe)?['"\u0060 ]/;
  assert.ok(appel.test("run('tar.exe', ['-xf'])") && appel.test("spawnSync('tar', [])"), 'la recherche voit bien un appel nu');
  const fautifs = fs
    .readdirSync(scripts)
    .filter((f) => /\.(mjs|cjs|js)$/.test(f) && !/\.test\./.test(f))
    .filter((f) => appel.test(fs.readFileSync(path.join(scripts, f), 'utf8')));
  assert.deepEqual(fautifs, []);
});
