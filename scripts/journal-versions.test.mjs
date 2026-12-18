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

test('CHANGELOG du dépôt : mêmes essais dans les deux langues, rangés du plus récent au plus ancien', () => {
  const fr = journal.parseChangelog(read('CHANGELOG.md'));
  const en = journal.parseChangelog(read('CHANGELOG.en.md'));
  const shape = (versions) => versions.map((v) => [v.version, v.notes.length, v.essais.map((e) => [e.version, e.date, e.notes.length])]);
  assert.deepEqual(shape(en), shape(fr));
  assert.ok(fr.some((v) => v.essais.length > 1), 'des essais sont rangés');
  for (const version of fr) {
    version.essais.forEach((essai, i) => {
      // Une finale mineure ou majeure publiée depuis une préversion (0.2.7-essai.158 -> 0.3.0) renomme sa section,
      // pas les titres des essais, qui gardent le numéro sous lequel ils ont réellement été publiés.
      const base = essai.version.split('-essai.')[0];
      assert.ok(essai.version.includes('-essai.') && update.compareAppVersions(base, version.version) <= 0, `${essai.version} sous « ## ${version.version} »`);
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
