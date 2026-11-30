// fichiersEnEchec (sortie-tests.mjs) : tout essai en échec revient à un fichier de test lancé, ou est rendu comme non
// rattaché ; jamais laissé de côté. Cas du 30/11/2026 : deux essais déclarés dans disposition-ecrans-pages-banc.js
// (module d'aide des fichiers fr et en) ; la sortie TAP ne les situe que dans l'aide. Seuls, la série était dite
// « illisible » et refaite trois fois (train arrêté) ; à côté d'un autre échec, ils étaient ignorés et la suite
// déclarée verte (0.2.5-essai.36 publiée avec eux).
import assert from 'node:assert/strict';
import * as path from 'node:path';
import { test } from 'node:test';
import { fichiersEnEchec } from './sortie-tests.mjs';

const cwd = path.resolve('/depot');
const dist = (f) => path.join(cwd, 'packages', 'core', 'dist', 'test', f);
const loc = (f, l = 189) => `'${dist(f).replace(/\\/g, '\\\\')}:${l}:26'`;

const echec = (n, nom, fichier, erreur = 'caché en partie : span.pin « PINBALL »') =>
  `# Subtest: ${nom}\nnot ok ${n} - ${nom}\n  ---\n  duration_ms: 59959.99\n  type: 'test'\n  location: ${loc(fichier)}\n  failureType: 'testCodeFailure'\n  error: |-\n    ${erreur}\n  code: 'ERR_ASSERTION'\n  ...\n`;
const reussite = (n, nom) => `# Subtest: ${nom}\nok ${n} - ${nom}\n  ---\n  duration_ms: 3.1\n  type: 'test'\n  ...\n`;
const fin = (pass, fail) => `1..${pass + fail}\n# tests ${pass + fail}\n# pass ${pass}\n# fail ${fail}\n`;

const banc = 'disposition-ecrans-pages-banc.js';
const files = [dist('disposition-ecrans-pages.test.js'), dist('disposition-ecrans-pages-en.test.js'), dist('debogage-chromium.test.js'), dist('decor.test.js')];
const sources = {
  'disposition-ecrans-pages.test.js': `"use strict";\nconst disposition_ecrans_pages_banc_js_1 = require("./${banc}");\n(0, disposition_ecrans_pages_banc_js_1.parcours)('fr');\n`,
  'disposition-ecrans-pages-en.test.js': `"use strict";\nconst b = require("./${banc}");\nb.parcours('en');\n`,
  'debogage-chromium.test.js': '"use strict";\nrequire("node:test");\n',
  // Un autre module au nom voisin ne compte pas.
  'decor.test.js': 'require("./disposition-ecrans-pages-banc-2.js");\n',
};
const lire = (f) => sources[path.basename(f)] ?? '';

test('échecs : un essai déclaré dans un module d’aide revient aux fichiers de test qui l’importent (sortie TAP seule)', () => {
  // 30/11/2026 10:49 : seuls les essais de l'aide échouent ; avant, aucun fichier, série « illisible ».
  const out = `TAP version 13\n${reussite(1, 'a')}${echec(75, 'disposition des écrans (en)', banc)}${echec(76, 'disposition des écrans (fr)', banc)}${fin(1, 2)}`;
  const { fichiers, nonRattaches } = fichiersEnEchec({ out, files, cwd, lire });
  assert.deepEqual(fichiers.map((f) => path.basename(f)).sort(), ['disposition-ecrans-pages-en.test.js', 'disposition-ecrans-pages.test.js']);
  assert.deepEqual(nonRattaches, []);
});

test('échecs : à côté d’un échec ordinaire, ceux de l’aide ne sont plus laissés de côté', () => {
  // 30/11/2026 11:28 : debogage-chromium seul relancé, repassé seul, suite déclarée verte.
  const out = `TAP version 13\n${echec(58, 'mode débogage', 'debogage-chromium.test.js', '0 !== 1')}${echec(75, 'disposition des écrans (en)', banc)}${fin(0, 2)}`;
  const { fichiers } = fichiersEnEchec({ out, files, cwd, lire });
  assert.deepEqual(fichiers.map((f) => path.basename(f)).sort(), ['debogage-chromium.test.js', 'disposition-ecrans-pages-en.test.js', 'disposition-ecrans-pages.test.js']);
});

test('échecs : le reporter range l’échec sous le fichier lancé, sans soupçonner l’autre importeur', () => {
  const out = `TAP version 13\n${echec(75, 'disposition des écrans (en)', banc)}${fin(0, 1)}`;
  const echecs = { 'packages/core/dist/test/disposition-ecrans-pages-en.test.js': [{ test: 'disposition des écrans (en)', erreur: 'caché en partie' }] };
  const { fichiers, nonRattaches } = fichiersEnEchec({ out, echecs, files, cwd, lire });
  assert.deepEqual(fichiers, [dist('disposition-ecrans-pages-en.test.js')]);
  assert.deepEqual(nonRattaches, []);
});

test('échecs : un échec d’aide qu’aucun fichier lancé n’importe est rendu, jamais perdu', () => {
  const out = `TAP version 13\n${echec(3, 'parcours orphelin', 'aide-orpheline.js', 'boum')}${echec(4, 'mode débogage', 'debogage-chromium.test.js', '0 !== 1')}${fin(0, 2)}`;
  const { fichiers, nonRattaches } = fichiersEnEchec({ out, files, cwd, lire });
  assert.deepEqual(fichiers.map((f) => path.basename(f)), ['debogage-chromium.test.js']);
  assert.equal(nonRattaches.length, 1);
  assert.equal(nonRattaches[0].module, 'aide-orpheline.js');
  assert.equal(nonRattaches[0].test, 'parcours orphelin');
  assert.match(nonRattaches[0].erreur, /boum/);
  // Reporter sans « test:summary » (autre version de node) : l'échec reste sous l'aide, puis il est rattaché ou rendu.
  const parReporter = fichiersEnEchec({ out: '', echecs: { 'packages/core/dist/test/aide-orpheline.js': [{ test: 'parcours orphelin' }] }, files, cwd, lire });
  assert.deepEqual(parReporter.fichiers, []);
  assert.equal(parReporter.nonRattaches[0].module, 'aide-orpheline.js');
});
