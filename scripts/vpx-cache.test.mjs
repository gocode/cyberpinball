import { createHash } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { compileFromKnownState, filesFingerprint, matchingBuild, preparedSources, recipeFingerprint, saveBuild, verifiedArchive, wipe } from './vpx-cache.mjs';

test('VPX : seul un couple exécutable/PuP intact avec toutes ses entrées identiques est réutilisable', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-vpx-cache-'));
  try {
    const inputs = path.join(dir, 'sources');
    fs.mkdirSync(inputs);
    const source = path.join(inputs, 'table.cpp');
    fs.writeFileSync(source, 'source');
    const outputs = ['vpx.exe', 'pup.dll'].map((name) => path.join(dir, name));
    for (const file of outputs) fs.writeFileSync(file, 'compiled');
    const certificate = path.join(dir, 'build.json');
    const fingerprint = () => filesFingerprint([inputs]);
    assert.equal(matchingBuild(certificate, fingerprint(), outputs), false);
    saveBuild(certificate, fingerprint(), outputs, fs.writeFileSync);
    assert.equal(matchingBuild(certificate, fingerprint(), outputs), true);
    // Une modification de même taille ne se voit pas par la présence ou la taille du fichier.
    for (const file of outputs) {
      fs.writeFileSync(file, 'tampered');
      assert.equal(matchingBuild(certificate, fingerprint(), outputs), false);
      fs.writeFileSync(file, 'compiled');
    }
    fs.writeFileSync(source, 'change');
    assert.equal(matchingBuild(certificate, fingerprint(), outputs), false);
    fs.writeFileSync(source, 'source');
    fs.writeFileSync(path.join(inputs, 'added.h'), 'new dependency');
    assert.equal(matchingBuild(certificate, fingerprint(), outputs), false);
    fs.rmSync(path.join(inputs, 'added.h'));
    fs.rmSync(outputs[1]);
    assert.equal(matchingBuild(certificate, fingerprint(), outputs), false);
    fs.writeFileSync(certificate, '{');
    assert.equal(matchingBuild(certificate, fingerprint(), outputs), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('VPX : la construction d’un autre dossier (même série) laisse réutilisable celle d’ici (28/12/2026, 0.3.1-essai.96 rejouée)', () => inTemp((dir) => {
  // Le 28/12, la publication de la 0.3.1-essai.96 a passé 25 min 41 s sur le VPX corrigé (attente du verrou, puis
  // reconstruction de fichiers déjà bons) : d'autres dossiers venaient de construire dans le dossier de travail commun.
  // Leurs bibliothèques d'import, régénérées dans third-party\, et leurs binaires (jamais deux fois les mêmes octets)
  // avaient récrit le seul certificat de la série.
  const recette = path.join(dir, 'recette.mjs');
  fs.writeFileSync(recette, 'série 35');
  const src = path.join(dir, 'travail', 'src-35');
  fs.mkdirSync(path.join(src, 'third-party'), { recursive: true });
  fs.mkdirSync(path.join(src, 'src'));
  fs.writeFileSync(path.join(src, 'src', 'flasher.cpp'), 'corrigé');
  const inputs = () => recipeFingerprint([recette], [src]);
  const construire = (depot, octets) => {
    // Chaque construction remplit third-party\ de nouveau et livre dans le build\ de son propre dossier.
    fs.writeFileSync(path.join(src, 'third-party', 'pinmame64.lib'), octets);
    const exe = path.join(dir, depot, 'build', 'vpx-corrige', 'VPinballX_BGFX64.exe');
    fs.mkdirSync(path.dirname(exe), { recursive: true });
    fs.writeFileSync(exe, octets);
    const certificat = path.join(dir, depot, 'build', 'vpx-corrige.construit.json');
    saveBuild(certificat, inputs(), [exe], fs.writeFileSync);
    return { exe, certificat };
  };
  const principal = construire('principal', 'binaire du train');
  const essai = construire('essai', 'binaire de la version d’essai');
  assert.equal(matchingBuild(principal.certificat, inputs(), [principal.exe]), true, 'le train réutilise sa compilation, sans le verrou');
  assert.equal(matchingBuild(essai.certificat, inputs(), [essai.exe]), true);
  // L'ancien certificat commun (le dernier écrit) ne répondait plus aux fichiers du train.
  assert.equal(matchingBuild(essai.certificat, inputs(), [principal.exe]), false);
  // Une vraie modification des sources reste vue, et une source absente impose la construction.
  fs.writeFileSync(path.join(src, 'src', 'flasher.cpp'), 'autre correctif');
  assert.equal(matchingBuild(principal.certificat, inputs(), [principal.exe]), false);
  fs.writeFileSync(path.join(src, 'src', 'flasher.cpp'), 'corrigé');
  fs.writeFileSync(recette, 'série 35, recette changée');
  assert.equal(matchingBuild(principal.certificat, inputs(), [principal.exe]), false, 'recette changée : construction');
  fs.rmSync(src, { recursive: true });
  assert.throws(inputs, /ENOENT/);
}));

test('VPX : une DLL du compilateur modifiée invalide les entrées même si cl.exe reste identique', () => {
  const tools = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-vpx-tools-'));
  try {
    const driver = path.join(tools, 'cl.exe');
    const compiler = path.join(tools, 'c1xx.dll');
    fs.writeFileSync(driver, 'driver');
    fs.writeFileSync(compiler, 'version1');
    const before = filesFingerprint([tools]);
    fs.writeFileSync(compiler, 'version2');
    assert.equal(fs.readFileSync(driver, 'utf8'), 'driver');
    assert.notEqual(filesFingerprint([tools]), before);
  } finally {
    fs.rmSync(tools, { recursive: true, force: true });
  }
});

/** Une recette factice : des sources préparées, et une compilation qui échoue sur un objet d'une autre compilation. */
function recipe(dir) {
  const src = path.join(dir, 'src-28');
  const build = path.join(dir, 'vpx-build-28');
  const seen = { prepared: 0, compiled: 0, log: [] };
  const log = (line) => seen.log.push(line);
  const run = (key = 'serie-28') => {
    preparedSources({
      src, key, buildDir: build, label: 'VPX', log,
      prepare: () => {
        seen.prepared++;
        fs.rmSync(src, { recursive: true, force: true });
        fs.mkdirSync(path.join(src, 'parts'), { recursive: true });
        fs.writeFileSync(path.join(src, 'parts', 'flasher.cpp'), 'corrigé');
      },
    });
    // La recette remplit third-party\ après la préparation : ce n'est pas une modification des sources.
    fs.mkdirSync(path.join(src, 'third-party'), { recursive: true });
    fs.writeFileSync(path.join(src, 'third-party', 'SDL364.lib'), String(seen.compiled));
    compileFromKnownState(build, 'VPX', () => {
      seen.compiled++;
      fs.mkdirSync(path.join(build, 'obj'), { recursive: true });
      const obj = path.join(build, 'obj', 'flasher.obj');
      if (fs.existsSync(obj) && fs.readFileSync(obj, 'utf8') !== 'corrigé') throw new Error('C1382');
      fs.writeFileSync(obj, fs.readFileSync(path.join(src, 'parts', 'flasher.cpp')));
    }, log);
    return fs.readFileSync(path.join(build, 'obj', 'flasher.obj'), 'utf8');
  };
  return { src, build, seen, run };
}

function inTemp(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-vpx-recette-'));
  try {
    fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('VPX : rien de modifié, sources et dossier de compilation repris (le certificat n’est pas une modification)', () => inTemp((dir) => {
  const { build, seen, run } = recipe(dir);
  run();
  fs.writeFileSync(path.join(build, 'construit.json'), '{}');
  fs.writeFileSync(path.join(build, 'obj', 'repere.txt'), '');
  fs.rmSync(path.join(build, 'obj', 'repere.txt'));
  assert.equal(run(), 'corrigé');
  assert.deepEqual([seen.prepared, seen.compiled, seen.log], [1, 2, []]);
  run('serie-29');
  assert.equal(seen.prepared, 2, 'correctifs changés : sources préparées de nouveau');
}));

test('VPX : un essai à la main dans le dossier des publications ne casse plus la suivante (14/12/2026)', () => inTemp((dir) => {
  const { src, build, seen, run } = recipe(dir);
  run();
  // L'essai : flasher.cpp modifié, compilé par cmake --build, puis la source remise telle quelle (même contenu).
  const source = path.join(src, 'parts', 'flasher.cpp');
  fs.writeFileSync(source, 'essai à la main');
  fs.writeFileSync(path.join(build, 'obj', 'flasher.obj'), 'essai à la main');
  fs.writeFileSync(source, 'corrigé');
  assert.equal(run(), 'corrigé');
  assert.equal(seen.prepared, 1, 'sources intactes : gardées');
  assert.match(seen.log.join('\n'), /dossier de compilation modifié/);
  // La source restée modifiée : jamais livrée.
  fs.writeFileSync(source, 'oubliée là');
  assert.equal(run(), 'corrigé');
  assert.equal(seen.prepared, 2);
  assert.match(seen.log.join('\n'), /sources modifiées hors de la recette/);
}));

test('VPX : un dossier qui réapparaît après son effacement est refusé, et le dossier de travail n’est pas dans %LOCALAPPDATA%', () => inTemp((dir) => {
  const src = path.join(dir, 'src-28');
  fs.mkdirSync(src);
  assert.throws(() => wipe(src, { remove: () => {} }), /ne s'efface pas.*CYBERPINBALL_VPX_BUILD/);
  wipe(src);
  assert.equal(fs.existsSync(src), false);
  const recette = fs.readFileSync(new URL('./vpx-corrige.mjs', import.meta.url), 'utf8');
  assert.match(recette, /const work = process\.env\.CYBERPINBALL_VPX_BUILD \?\? path\.join\(os\.homedir\(\), '\.cpvpx'\);/);
  assert.doesNotMatch(recette, /process\.env\.(LOCAL)?APPDATA/);
}));

test('VPX : archive officielle retirée de sa page, la copie gardée puis la copie de secours prennent le relais, empreinte vérifiée', () => inTemp((dir) => {
  const sha256 = createHash('sha256').update('archive').digest('hex');
  const dest = path.join(dir, 'dl', 'vpx.zip');
  const asked = [];
  const options = (answers, locals = []) => ({
    dest, sha256, locals, urls: Object.keys(answers), log: () => {},
    download: (url, file) => {
      asked.push(url);
      if (answers[url] === undefined) throw new Error('404');
      fs.writeFileSync(file, answers[url]);
    },
  });
  assert.throws(() => verifiedArchive(options({ officielle: undefined, secours: 'autre chose' })), /nulle part \(officielle : 404 ; secours : empreinte inattendue\)/);
  assert.deepEqual(fs.readdirSync(path.dirname(dest)), [], 'rien de douteux ne reste');
  assert.equal(verifiedArchive(options({ officielle: undefined, secours: 'archive' })), dest);
  assert.equal(fs.readFileSync(dest, 'utf8'), 'archive');
  asked.length = 0;
  verifiedArchive(options({ officielle: undefined }));
  assert.deepEqual(asked, [], 'déjà là : rien à télécharger');
  fs.writeFileSync(dest, 'abîmée');
  const kept = path.join(dir, 'gardee.zip');
  fs.writeFileSync(kept, 'archive');
  verifiedArchive(options({ officielle: undefined }, [path.join(dir, 'absente.zip'), kept]));
  assert.deepEqual(asked, []);
  assert.equal(fs.readFileSync(dest, 'utf8'), 'archive');
}));

test('VPX : un repère d’avant cette vérification (clé seule) ne prouve rien, les sources sont refaites', () => inTemp((dir) => {
  const { src, seen, run } = recipe(dir);
  run();
  fs.writeFileSync(`${src}.txt`, 'serie-28');
  run();
  assert.equal(seen.prepared, 2);
}));

test('VPX : un échec dans un dossier repris est retenté de zéro ; un échec de zéro reste un échec, sans trace', () => inTemp((dir) => {
  const build = path.join(dir, 'vpx-build-28');
  const ok = () => {
    fs.mkdirSync(build, { recursive: true });
    fs.writeFileSync(path.join(build, 'vpx.obj'), 'bon');
  };
  compileFromKnownState(build, 'VPX', ok);
  let calls = 0;
  compileFromKnownState(build, 'VPX', () => {
    calls++;
    if (fs.existsSync(path.join(build, 'vpx.obj'))) throw new Error('compilateur mis à jour');
    ok();
  }, () => {});
  assert.equal(calls, 2);
  calls = 0;
  const broken = () => {
    calls++;
    ok();
    throw new Error('erreur de code');
  };
  assert.throws(() => compileFromKnownState(build, 'VPX', broken, () => {}), /erreur de code/);
  assert.equal(calls, 2);
  // Laissé inachevé : la fois suivante repart de zéro, et n'insiste pas.
  calls = 0;
  assert.throws(() => compileFromKnownState(build, 'VPX', broken, () => {}), /erreur de code/);
  assert.equal(calls, 1);
}));
