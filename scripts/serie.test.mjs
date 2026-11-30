// runSerie (controles.mjs) : une série qui échoue nomme ses fichiers en échec, sans refaire ; un diagnostic illisible
// dit le code et la fin de la sortie ; une série verte rend code 0. Test lent (il lance node --test).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { codeLisible, diagnosticIllisible, rerunAlone, runSerie } from './controles.mjs';

test('runSerie : verte ; en échec elle nomme le fichier fautif et ne refait pas la série', async () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-serie-'));
  // Lancé sous node --test, le node --test enfant se croirait sous-test du parent : ses échecs ne se verraient plus.
  const contexte = process.env.NODE_TEST_CONTEXT;
  delete process.env.NODE_TEST_CONTEXT;
  try {
    execFileSync('git', ['init', '-q', '-b', 'proto/ecrans'], { cwd, windowsHide: true });
    fs.mkdirSync(path.join(cwd, 'tmp'));
    const vert = path.join(cwd, 'vert.test.mjs');
    const rouge = path.join(cwd, 'rouge.test.mjs');
    fs.writeFileSync(vert, "import { test } from 'node:test';\ntest('vert', () => {});\n");
    fs.writeFileSync(rouge, "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('rouge', () => assert.equal(1, 2));\n");
    const ok = await runSerie({ cwd, files: [vert], log: path.join(cwd, 'tmp', 'vert.txt'), timeoutMs: 60_000 });
    assert.equal(ok.code, 0);
    assert.equal(ok.essais, 1);
    assert.equal(ok.illisible, undefined);
    const ko = await runSerie({ cwd, files: [vert, rouge], log: path.join(cwd, 'tmp', 'rouge.txt'), timeoutMs: 60_000 });
    assert.notEqual(ko.code, 0);
    assert.equal(ko.essais, 1, 'un échec identifié n\'est pas refait');
    assert.equal(ko.illisible, undefined);
    assert.deepEqual(ko.failing.map((f) => path.basename(f)), ['rouge.test.mjs']);
  } finally {
    if (contexte !== undefined) process.env.NODE_TEST_CONTEXT = contexte;
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('runSerie : un essai déclaré dans un module d’aide est rendu sous son fichier lancé, jamais « illisible » ni laissé de côté', async () => {
  // 30/11/2026 : disposition-ecrans-pages-banc.js. Seul en échec, la série était « illisible » (trois suites refaites,
  // train arrêté) ; à côté de debogage-chromium, ignoré, et la suite déclarée verte.
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-serie-aide-'));
  const contexte = process.env.NODE_TEST_CONTEXT;
  delete process.env.NODE_TEST_CONTEXT;
  try {
    execFileSync('git', ['init', '-q', '-b', 'proto/ecrans'], { cwd, windowsHide: true });
    fs.mkdirSync(path.join(cwd, 'tmp'));
    fs.writeFileSync(path.join(cwd, 'parcours-banc.mjs'), "import { test } from 'node:test';\nexport const parcours = (l) => test(`parcours ${l}`, () => { if (l === 'en') throw new Error('recouvert'); });\n");
    const fr = path.join(cwd, 'parcours.test.mjs');
    const en = path.join(cwd, 'parcours-en.test.mjs');
    const instable = path.join(cwd, 'instable.test.mjs');
    fs.writeFileSync(fr, "import { parcours } from './parcours-banc.mjs';\nparcours('fr');\n");
    fs.writeFileSync(en, "import { parcours } from './parcours-banc.mjs';\nparcours('en');\n");
    // Échoue dans la série, passe seul : l'instable du 30/11 (debogage-chromium).
    fs.writeFileSync(instable, "import { test } from 'node:test';\nimport * as fs from 'node:fs';\ntest('instable', () => { if (!fs.existsSync('tmp/deja')) { fs.writeFileSync('tmp/deja', ''); throw new Error('chargé'); } });\n");
    const seul = await runSerie({ cwd, files: [fr, en], log: path.join(cwd, 'tmp', 'aide.txt'), genre: 'lents', timeoutMs: 60_000 });
    assert.notEqual(seul.code, 0);
    assert.equal(seul.essais, 1, 'un échec rattaché n\'est pas refait');
    assert.equal(seul.illisible, undefined);
    assert.deepEqual(seul.failing.map((f) => path.basename(f)), ['parcours-en.test.mjs'], 'le fichier lancé, pas l\'autre importeur');
    const ensemble = await runSerie({ cwd, files: [fr, en, instable], log: path.join(cwd, 'tmp', 'aide-2.txt'), genre: 'lents', timeoutMs: 60_000 });
    assert.deepEqual(ensemble.failing.map((f) => path.basename(f)).sort(), ['instable.test.mjs', 'parcours-en.test.mjs']);
    // Relancés à part : l'instable passe, l'échec de l'aide tombe encore, avec son essai et son erreur.
    const { flaky, failures } = await rerunAlone(ensemble.failing, { cwd, prefix: 'aide-relance', say: () => {} });
    assert.deepEqual(flaky, ['instable.test.mjs']);
    assert.deepEqual(failures.map((f) => f.file), ['parcours-en.test.mjs']);
    assert.deepEqual(failures[0].details.map((d) => [d.name, d.error]), [['parcours en', 'recouvert']]);
  } finally {
    if (contexte !== undefined) process.env.NODE_TEST_CONTEXT = contexte;
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test('runSerie : un code de fin de Windows est donné en hexadécimal, avec son sens', () => {
  // 30/11/2026 09:44 : « code 1073807364 » puis « code 3221225794 », illisibles tels quels.
  assert.equal(codeLisible(1), '1');
  assert.equal(codeLisible(1073807364), '1073807364 (0x40010004 : processus arrêté de l’extérieur : console ou session fermée, arrêt forcé)');
  assert.match(codeLisible(3221225794), /^3221225794 \(0xC0000142 : démarrage impossible/);
  assert.match(diagnosticIllisible('', 3221225794), /^code 3221225794 \(0xC0000142/);
});

test('runSerie : un diagnostic illisible garde le code, le nombre de lignes et la fin de la sortie', () => {
  const out = `${Array.from({ length: 30 }, (_, i) => `ligne ${i + 1}`).join('\n')}\n`;
  const d = diagnosticIllisible(out, 1, 'tmp/x.txt');
  assert.match(d, /^code 1, 30 ligne\(s\) de sortie \(journal : tmp\/x\.txt\)/);
  assert.match(d, /ligne 30/);
  assert.match(d, /ligne 19/);
  assert.doesNotMatch(d, /ligne 18\b/, 'seulement les 12 dernières lignes');
});
