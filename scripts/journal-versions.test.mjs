// Journal des versions : chaque préversion d'essai a son titre « ### <version>-essai.<n> · <jour> »
// dans la section de sa version, posé à la publication ; la borne les lit un par un, dans le journal
// livré avec elle comme dans le flux de mise à jour.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { changelogSections } from './traductions.mjs';
import { foldFragments, fragmentText } from './version-suivante.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const journal = require('../packages/core/dist/changelog.js');
const update = require('../packages/core/dist/update.js');
const read = (rel) => fs.readFileSync(path.join(repo, rel), 'utf8');

function temp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-journal-versions-'));
  const write = (rel, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
  };
  return { dir, write, read: (rel) => fs.readFileSync(path.join(dir, rel), 'utf8'), done: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

const empty = (title) => `# ${title}\r\n\r\nIntroduction.\r\n\r\n## 0.1.0\r\n\r\n- Ancien.\r\n`;

test('publication : chaque essai sous son titre, le plus récent d’abord, la version finale en tête de section', () => {
  const r = temp();
  try {
    r.write('CHANGELOG.md', empty('Nouveautés'));
    r.write('CHANGELOG.en.md', empty('What’s new'));
    const publish = (version, name, day) => {
      r.write(`changements/${name}.md`, fragmentText([`Point ${name}.`], [`Item ${name}.`]));
      foldFragments(version, r.dir, day);
    };
    publish('0.2.0-essai.1', 'a', '2026-01-01');
    publish('0.2.0-essai.2', 'b', '2026-01-02');
    // Numéro repris après une publication interrompue : même titre, points en tête.
    publish('0.2.0-essai.2', 'c', '2026-01-03');
    // Préversion sans nouveauté : aucun titre vide.
    foldFragments('0.2.0-essai.3', r.dir, '2026-01-04');
    const body = (text) => text.slice(text.indexOf('## 0.2.0'));
    assert.equal(
      body(r.read('CHANGELOG.md')),
      ['## 0.2.0', '', '### 0.2.0-essai.2 · 2026-01-02', '', '- Point c.', '- Point b.', '', '### 0.2.0-essai.1 · 2026-01-01', '', '- Point a.', '', '## 0.1.0', '', '- Ancien.', ''].join('\r\n'),
    );
    publish('0.2.0', 'final', '2026-01-05');
    assert.match(r.read('CHANGELOG.en.md'), /## 0\.2\.0\r\n\r\n- Item final\.\r\n\r\n### 0\.2\.0-essai\.2 /);
    const [version] = journal.parseChangelog(r.read('CHANGELOG.md'));
    assert.deepEqual(version, {
      version: '0.2.0',
      notes: ['Point final.'],
      essais: [
        { version: '0.2.0-essai.2', date: '2026-01-02', notes: ['Point c.', 'Point b.'] },
        { version: '0.2.0-essai.1', date: '2026-01-01', notes: ['Point a.'] },
      ],
    });
    assert.equal(journal.changelogCount(version), 4);
  } finally {
    r.done();
  }
});

const FR = ['## 0.2.0', '', '### 0.2.0-essai.10 · 2026-01-10', '', '- Dix.', '', '### 0.2.0-essai.2 · 2026-01-02', '', '- Deux.', '', '### 0.2.0-essai.1 · 2026-01-01', '', '- Un.', '', '## 0.1.0', '', '- Ancien.', ''].join('\n');
const EN = FR.replace('Dix.', 'Ten.').replace('Deux.', 'Two.').replace('Un.', 'One.').replace('Ancien.', 'Old.');

test('flux de mise à jour : un essai annonce ses points, et la borne qui en a sauté les voit un par un', () => {
  assert.deepEqual(journal.publishedNotes(FR, '0.2.0-essai.10'), ['Dix.']);
  assert.deepEqual(journal.publishedNotes(FR, '0.2.0-essai.11'), [], 'sans nouveauté à lui : rien');
  assert.deepEqual(journal.publishedNotes(FR, '0.2.0'), ['Dix.', 'Deux.', 'Un.'], 'la version finale : tout');
  assert.deepEqual(journal.publishedNotes('## 0.3.0\n\n- Sans titre d’essai.\n', '0.3.0-essai.1'), ['Sans titre d’essai.']);
  const history = journal.publishedHistory(FR, EN, '0.2.0-essai.10');
  assert.deepEqual(history.map((h) => h.version), ['0.2.0-essai.2', '0.2.0-essai.1', '0.1.0']);
  const manifest = { version: '0.2.0-essai.10', notes: ['Dix.'], notesByLanguage: { en: ['Ten.'] }, history };
  assert.deepEqual(update.missedReleases(manifest, '0.2.0-essai.1', 'en'), [
    { version: '0.2.0-essai.10', notes: ['Ten.'] },
    { version: '0.2.0-essai.2', notes: ['Two.'] },
  ]);
  assert.deepEqual(journal.publishedHistory(FR, EN, '0.2.0').map((h) => h.version), ['0.1.0'], 'une version finale ne répète pas ses essais');
  const many = Array.from({ length: 30 }, (_, i) => `## 0.0.${30 - i}\n\n- Point ${30 - i}.\n`).join('\n');
  assert.equal(journal.publishedHistory(many, many, '0.1.0').length, journal.FEED_HISTORY);
});

// Un essai porte le numéro du correctif suivant (0.2.7-essai.N) tant que le type de la finale n'est pas
// connu ; une finale mineure ou majeure (0.3.0) les rassemble : la base de l'essai est donc au-dessus
// de la finale précédente du journal et en dessous de la section qui le range, pas forcément la même.
function assertEssaiUnder(essai, section, previous) {
  const base = essai.replace(/-.*$/, '');
  assert.ok(essai.includes('-essai.'), `${essai} : un titre d'essai`);
  assert.ok(update.compareAppVersions(base, section) <= 0, `${essai} sous « ## ${section} » : base au-dessus de la section`);
  if (previous) assert.ok(update.compareAppVersions(base, previous) > 0, `${essai} sous « ## ${section} » : base au-dessus de « ## ${previous} »`);
}

const MINEURE_FR = ['## 0.3.0', '', '- De la finale.', '', '### 0.2.7-essai.2 · 2026-02-02', '', '- Deux.', '', '### 0.2.7-essai.1 · 2026-02-01', '', '- Un.', '', '## 0.2.6', '', '- Ancien.', ''].join('\n');
const MINEURE_EN = MINEURE_FR.replace('De la finale.', 'Final.').replace('Deux.', 'Two.').replace('Un.', 'One.').replace('Ancien.', 'Old.');

test('finale mineure : des essais 0.2.7 rangés sous « ## 0.3.0 » restent lisibles par le flux, la borne et l’écran du journal', () => {
  const [section, previous] = journal.parseChangelog(MINEURE_FR);
  for (const e of section.essais) assertEssaiUnder(e.version, section.version, previous.version);
  assert.throws(() => assertEssaiUnder('0.2.6-essai.1', '0.3.0', '0.2.6'), 'sous la finale précédente : refusé');
  assert.throws(() => assertEssaiUnder('0.3.1-essai.1', '0.3.0', '0.2.6'), 'au-dessus de sa section : refusé');
  // La section qui porte une version : son titre, son essai, sa finale.
  const sections = journal.parseChangelog(MINEURE_FR);
  assert.equal(journal.sectionOf(sections, '0.2.7-essai.2')?.version, '0.3.0');
  assert.equal(journal.sectionOf(sections, '0.3.0')?.version, '0.3.0');
  assert.equal(journal.sectionOf(sections, '0.3.0-essai.9')?.version, '0.3.0');
  assert.equal(journal.sectionOf(sections, '0.2.6')?.version, '0.2.6');
  assert.equal(journal.sectionOf(sections, '0.2.7-essai.9'), undefined);
  // Notes annoncées : l'essai ses points, la finale tout, sans répéter les essais dans l'historique.
  assert.deepEqual(journal.publishedNotes(MINEURE_FR, '0.2.7-essai.2'), ['Deux.']);
  assert.deepEqual(journal.publishedNotes(MINEURE_FR, '0.2.7-essai.1'), ['Un.']);
  assert.deepEqual(journal.publishedNotes(MINEURE_FR, '0.3.0'), ['De la finale.', 'Deux.', 'Un.']);
  assert.deepEqual(journal.publishedHistory(MINEURE_FR, MINEURE_EN, '0.3.0').map((h) => h.version), ['0.2.6'], 'une finale ne répète pas ses essais');
  // Un essai de la section publié alors qu'elle porte déjà son nom de finale : ses frères plus anciens suivent.
  const history = journal.publishedHistory(MINEURE_FR, MINEURE_EN, '0.2.7-essai.2');
  assert.deepEqual(history.map((h) => h.version), ['0.2.7-essai.1', '0.2.6']);
  assert.deepEqual(history[0].notesByLanguage, { en: ['One.'] });
  // Une borne en 0.2.7-essai.1 qui passe en 0.3.0 voit les points de la finale, essais compris.
  const final = { version: '0.3.0', notes: journal.publishedNotes(MINEURE_FR, '0.3.0'), history: journal.publishedHistory(MINEURE_FR, MINEURE_EN, '0.3.0') };
  assert.deepEqual(update.missedReleases(final, '0.2.7-essai.1', 'fr'), [{ version: '0.3.0', notes: ['De la finale.', 'Deux.', 'Un.'] }]);
  assert.deepEqual(update.missedReleases(final, '0.2.6', 'fr').map((r) => r.version), ['0.3.0']);
  // Le nombre d'essais manqués avant la finale : ceux du flux d'un essai plus récent.
  const essai = { version: '0.2.7-essai.2', notes: ['Deux.'], history };
  assert.deepEqual(update.missedReleases(essai, '0.2.6', 'fr').map((r) => r.version), ['0.2.7-essai.2', '0.2.7-essai.1']);
});

test('CHANGELOG du dépôt : mêmes essais dans les deux langues, rangés du plus récent au plus ancien', () => {
  const fr = journal.parseChangelog(read('CHANGELOG.md'));
  const en = journal.parseChangelog(read('CHANGELOG.en.md'));
  const shape = (versions) => versions.map((v) => [v.version, v.notes.length, v.essais.map((e) => [e.version, e.date, e.notes.length])]);
  assert.deepEqual(shape(en), shape(fr));
  assert.ok(fr.some((v) => v.essais.length > 1), 'des essais sont rangés');
  for (const version of fr) {
    version.essais.forEach((essai, i) => {
      assertEssaiUnder(essai.version, version.version, fr[fr.indexOf(version) + 1]?.version);
      assert.match(essai.date ?? '', /^\d{4}-\d{2}-\d{2}$/, `${essai.version} : jour`);
      if (i) assert.ok(update.compareAppVersions(version.essais[i - 1].version, essai.version) > 0, `${essai.version} : après un essai plus récent`);
    });
  }
  // Un « ### » mal écrit ferait passer ses points sous l'essai précédent.
  for (const name of ['CHANGELOG.md', 'CHANGELOG.en.md']) {
    const titles = read(name).split(/\r?\n/).filter((l) => l.startsWith('###'));
    for (const title of titles) assert.match(title, /^### \d+\.\d+\.\d+-essai\.\d+ · \d{4}-\d{2}-\d{2}$/, name);
    const total = [...changelogSections(read(name)).values()].flat().length;
    assert.equal(journal.parseChangelog(read(name)).reduce((n, v) => n + journal.changelogCount(v), 0), total, `${name} : tous les points sont lus`);
  }
});

test('journal livré avec l’application : copié dans le paquet, lu à côté du code ou à la racine des sources', () => {
  assert.match(read('scripts/fabriquer.mjs'), /\['CHANGELOG\.md', 'CHANGELOG\.en\.md'\]\) fs\.copyFileSync\(path\.join\(repo, name\), path\.join\(stage, name\)\)/);
  assert.ok(journal.readChangelog(path.join(repo, 'app'), 'fr').length, 'depuis les sources');
  const r = temp();
  try {
    r.write('app/CHANGELOG.md', FR);
    assert.equal(journal.readChangelog(path.join(r.dir, 'app'), 'fr')[0].version, '0.2.0');
    assert.equal(journal.readChangelog(path.join(r.dir, 'app'), 'en')[0].essais[0].notes[0], 'Dix.', 'sans fichier anglais : le français');
    r.write('app/CHANGELOG.en.md', EN);
    assert.equal(journal.readChangelog(path.join(r.dir, 'app'), 'en')[0].essais[0].notes[0], 'Ten.');
    assert.deepEqual(journal.readChangelog(path.join(r.dir, 'vide', 'app'), 'fr'), []);
  } finally {
    r.done();
  }
});

test('écran « Journal des versions » : la version installée sous le curseur, ses essais un par un, retour', () => {
  const { createVersionJournal } = require('../app/dist/version-journal.js');
  const r = temp();
  try {
    r.write('CHANGELOG.md', `## 0.3.0\n\n- Après.\n\n${FR}`);
    let screen;
    let returned = 0;
    const host = { version: '0.2.0-essai.2', appDir: r.dir, library: { openCustom: (build, at) => (screen = { built: build(), at }) }, back: () => returned++ };
    createVersionJournal(host).open();
    assert.equal(screen.at, 1);
    assert.deepEqual(screen.built.sections[0].rows.map((row) => row.icon), ['history', 'check', 'history']);
    assert.match(screen.built.sections[0].rows[1].detail, /^Installée · 3 versions d’essai · 3 changements$/);
    screen.built.actions[1].run();
    assert.deepEqual(screen.built.sections.map((s) => s.rows.map((row) => row.text)), [['Dix.'], ['Deux.'], ['Un.']]);
    assert.match(screen.built.sections[0].title, /^0\.2\.0-essai\.10 · /);
    assert.match(screen.built.sections[1].title, /^0\.2\.0-essai\.2 · .* · installée$/);
    screen.built.back();
    assert.equal(screen.at, 1, 'retour sur la version quittée');
    screen.built.back();
    assert.equal(returned, 1);
  } finally {
    r.done();
  }
});

test('écran « Journal des versions » : un essai 0.2.7 rangé sous « ## 0.3.0 » est la version installée', () => {
  const { createVersionJournal } = require('../app/dist/version-journal.js');
  const r = temp();
  try {
    r.write('CHANGELOG.md', MINEURE_FR);
    let screen;
    const host = { version: '0.2.7-essai.1', appDir: r.dir, library: { openCustom: (build, at) => (screen = { built: build(), at }) }, back: () => {} };
    createVersionJournal(host).open();
    assert.equal(screen.at, 0, 'le curseur sur « 0.3.0 », qui range l\u2019essai installé');
    assert.deepEqual(screen.built.sections[0].rows.map((row) => row.icon), ['check', 'history']);
    assert.match(screen.built.sections[0].rows[0].detail, /^Installée · /);
    screen.built.actions[0].run();
    assert.ok(screen.built.sections.some((sec) => /^0\.2\.7-essai\.1 · .* · installée$/.test(sec.title)), 'l\u2019essai installé est repéré');
  } finally {
    r.done();
  }
});
