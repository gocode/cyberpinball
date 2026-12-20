// Règles du contrôle de publication (scripts/audit-publication.mjs), testées par npm test :
// ce qui est interne, ce qui est public, et ce qu'un fichier publié n'a pas le droit de citer.
// Le 06/11/2026, des scripts rangés dans docs/ étaient partis sur GitHub sans que rien ne les
// arrête : tout fichier hors des emplacements publics déclarés est désormais refusé.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { auditText, checkExamples, internalImports, internalMentions, internalPatterns, internalPlaces, internalReferences, isPrivate, isPublic, outsideReferences, unplacedFiles, workTraces } from './audit-publication.mjs';

test('trois dossiers internes et les tests des outils internes, sans exception par nom de fichier ; la communication n\'est pas suivie', () => {
  for (const f of ['interne/demos/demo-x.ps1', 'interne/tests-manuels/tests-manuels.md', 'docs/recherche/medias.md', 'docs/Design/maquette.html', 'packages/core/src/test/interne-outil.test.ts']) assert.equal(isPrivate(f), true, f);
  for (const f of ['docs/manuel.md', 'docs/images/fr/launch.webp', 'app/src/frontend.ts', 'README.md', 'docs/design-system/README.md', 'packages/core/src/test/retours-service.test.ts', 'packages/core/src/interne-x.ts', 'packages/core/src/test/sous/interne-x.test.ts']) assert.equal(isPrivate(f), false, f);
  // hors-depot/ (et l'ancien video/) ne sont jamais suivis : ni internes, ni publics.
  for (const f of ['hors-depot/forum/message.md', 'video/clips/rendu.ps1']) assert.equal(isPrivate(f) || isPublic(f), false, f);
});

test('un fichier hors des emplacements publics et des dossiers internes est refusé', () => {
  const tracked = ['app/src/a.ts', 'packages/core/src/b.ts', 'scripts/c.mjs', 'docs/manual.md', 'docs/images/en/x.webp', 'lanceur.cmd', 'interne/demos/demo-a.ps1', 'video/x.txt', 'hors-depot/forum/a.md',
    'docs/demo-oubli.ps1', 'outils/rendu.mjs', 'docs/notes.md', 'notes.txt', 'app/brief-ecran.md', 'docs/design-system/critique-codex.md'];
  assert.deepEqual(unplacedFiles(tracked), ['video/x.txt', 'hors-depot/forum/a.md', 'docs/demo-oubli.ps1', 'outils/rendu.mjs', 'docs/notes.md', 'notes.txt', 'app/brief-ecran.md', 'docs/design-system/critique-codex.md']);
  assert.equal(isPublic('docs/fonctionnalites.md'), true);
  // Guide des contributeurs, à la racine.
  assert.equal(isPublic('CONTRIBUTING.md'), true);
  assert.equal(isPublic('docs/ecrans/pc-dev.json'), false);
  // Manuel découpé (une rubrique par fichier) et nouveautés en attente : publics, sans sous-dossier.
  for (const f of ['docs/manuel/son.md', 'docs/manual/sound.md', 'changements/ma-branche.md']) assert.equal(isPublic(f), true, f);
  for (const f of ['docs/manuel/notes/brouillon.md', 'changements/x/y.md', 'changements/notes.txt']) assert.equal(isPublic(f), false, f);
  // Nommées d'après leur branche, elles ne sont pas des notes de travail échangées avec les outils.
  assert.deepEqual(unplacedFiles(['changements/reponses-propositions.md', 'changements/brief-ecran.md', 'changements/critique-roue.md', 'changements/consigne-son.md']), []);
});

test('un fichier publié ne cite aucun document interne, quel que soit le séparateur', () => {
  const places = internalPlaces(['interne/demos/demo-x.ps1', 'docs/recherche/medias.md', 'docs/recherche/maquettes/a.cjs', 'interne/motifs-internes.txt']);
  assert.deepEqual(places.sort(), ['docs/recherche', 'interne/demos', 'interne/motifs-internes.txt']);
  const cited = (file, text) => internalReferences(file, text, places).map((f) => f.excerpt);
  assert.deepEqual(cited('app/src/a.ts', '// Démonstration : interne\\demos\\demo-x.ps1'), ['interne\\demos']);
  assert.deepEqual(cited('packages/core/src/b.ts', '// Conception : docs/recherche/medias.md, § 5.'), ['docs/recherche']);
  assert.deepEqual(cited('docs/manual.md', 'Notes in `docs\\recherche`.'), ['docs\\recherche']);
  assert.deepEqual(cited('docs/manuel.md', 'Voir [la démo](../interne/demos/demo-x.ps1).'), ['../interne/demos', '../interne/demos/demo-x.ps1']);
  // Ce qui ressemble sans l'être : un type MIME, un dossier public, un nom plus long.
  assert.deepEqual(cited('app/src/a.ts', "const type = 'video/mp4'; // video/clips-de-rendu, docs/recherche-de-tables"), []);
  // Les tests qui relisent les démonstrations (et s'en passent sans elles) peuvent les nommer.
  assert.deepEqual(cited('packages/core/src/test/a.test.ts', "path.join(REPO, 'interne', 'demos') // interne/demos"), []);
});

// 20/12/2026 : les tests des outils internes partaient sur GitHub avec le reste de packages/core/src/test/.
test('un test interne : son chemin est un document interne, et aucun fichier publié ne le charge', () => {
  const places = internalPlaces(['packages/core/src/test/interne-outil.test.ts', 'interne/demos/a.ps1']);
  assert.deepEqual(places.sort(), ['interne/demos', 'packages/core/src/test/interne-outil.test.ts']);
  assert.deepEqual(internalReferences('docs/manual.md', 'See `packages/core/src/test/interne-outil.test.ts`.', places).map((f) => f.excerpt), ['packages/core/src/test/interne-outil.test.ts']);
  const loads = (file, text) => internalImports(file, text).length;
  assert.equal(loads('packages/core/src/test/a.test.ts', "import { aide } from './interne-outil.test';"), 1);
  assert.equal(loads('packages/core/src/test/a.test.ts', "const m = require('./interne-aide');"), 1);
  assert.equal(loads('app/src/a.ts', "const m = await import('../../packages/core/src/test/interne-aide.js');"), 1);
  assert.equal(loads('packages/core/src/test/a.test.ts', "import { internalModule } from './modules-internes';"), 0);
  assert.equal(loads('docs/manual.md', "from './interne-outil'"), 0);
});

test('un fichier publié ne mène pas dans hors-depot/ ; le contrôle, la construction et pin2color le peuvent', () => {
  const refused = (file, text) => outsideReferences(file, text).length > 0;
  assert.equal(refused('packages/service-telephone/a.mjs', '// Voir hors-depot/notes/a.md.'), true);
  assert.equal(refused('packages/core/src/test/a.test.ts', "const rel = path.join('hors-depot', 'notes', 'x.mjs');"), true);
  assert.equal(refused('app/src/a.ts', '// hors-depot\\pac\\x.zip'), true);
  // Le dossier nommé sans rien dedans, et un mot plus long, passent.
  assert.equal(refused('app/src/a.ts', '// la communication vit dans hors-depot/, jamais suivi'), false);
  assert.equal(refused('app/src/a.ts', "const x = 'hors-depots-anciens';"), false);
  for (const f of ['scripts/audit-publication.mjs', 'scripts/audit-publication.test.mjs', 'scripts/pin2color.mjs', 'scripts/publication-figee.mjs', 'packages/core/src/test/publication-figee.test.ts'])
    assert.equal(refused(f, "path.join(principal, 'hors-depot', 'pac', 'x.zip')"), false, f);
});

test('motifs internes : « texte-casse: » tient compte de la casse, « texte: » non', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-motifs-'));
  const file = path.join(dir, 'motifs.txt');
  fs.writeFileSync(file, 'texte-casse: \\bNomPropre\\b\ntexte: \\bmot-secret\\b\nrefuse-texte: le NomPropre\naccepte-texte: un nompropre\nrefuse-texte: un MOT-SECRET\n');
  try {
    const patterns = internalPatterns(file);
    assert.deepEqual(checkExamples(patterns), []);
    assert.equal(internalMentions('le NomPropre ici', patterns).length, 1);
    assert.equal(internalMentions('le nompropre ici', patterns).length, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// La garde de publication du poste refuse ces lignes à l'envoi : l'audit les voit dès les contrôles (16/12/2026,
// « const SECRET = '…' » dans un test avait bloqué la publication après la fabrication).
test('un secret écrit en clair est refusé comme par la garde ; une valeur qui se dit factice passe', () => {
  const refused = (line) => auditText(line, [], { emails: false }).some((f) => f.what.startsWith('secret en clair'));
  // Lignes composées à l'exécution : écrites telles quelles ici, la garde refuserait d'envoyer ce test.
  const line = (key, sep, value, quote = "'") => `${key}${sep}${quote}${value}${quote}`;
  for (const l of [line('const SECRET', ' = ', 'secret-essai-inventé'), line('api_key', ': ', 'a1b2c3d4e5f6g7h8', '"'), line('client_secret', '=', 'Zq8vR2mLx0Pw'), line('ACCESS_TOKEN', ' = ', 'k3j4h5g6f7d8', '`')])
    assert.equal(refused(l), true, l);
  for (const l of [line('const SECRET', ' = ', 'secret-de-test-inventé'), line('apiKey', ': ', 'example-key-123'), line('secret', ' = ', '${process.env.SECRET}', '"'), line('secret', ' = ', 'court'), 'token = getToken()'])
    assert.equal(refused(l), false, l);
});

test('aucune trace des revues de conception dans un fichier publié', () => {
  assert.equal(workTraces('app/renderer/frontend.css', ' * Douze pixels entre deux pastilles (revue de Codex, 29/10/2026).').length, 1);
  assert.equal(workTraces('docs/manual.md', 'Phone page (mock-up reviewed by Codex on 06/11/2026).').length, 1);
  assert.deepEqual(workTraces('app/src/a.ts', '// Douze pixels entre deux pastilles. Le codec vidéo, les codecs.'), []);
  assert.deepEqual(workTraces('scripts/audit-publication.mjs', 'const WORK_TRACE = /Codex/;'), []);
});

// Un fichier neuf, pas encore ajouté à git, part au prochain commit : l'audit le lit déjà (13/11/2026 : un renvoi
// vers interne/ dans un fichier neuf du rendu n'avait été vu qu'à la publication). Les fichiers ignorés, non.
test('les fichiers neufs non ignorés sont contrôlés avant leur premier commit', () => {
  const source = fs.readFileSync(new URL('./audit-publication.mjs', import.meta.url), 'utf8');
  assert.match(source, /\['ls-files', '-z', '--others', '--exclude-standard'\]/);
  assert.match(source, /const files = \[\.\.\.tracked, \.\.\.untracked\.filter\(\(f\) => !tracked\.includes\(f\)\)\]\.filter\(\(f\) => !isPrivate\(f\)\);/);
});
