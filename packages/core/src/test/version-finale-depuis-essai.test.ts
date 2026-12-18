// Une version finale mineure ou majeure publiée depuis une préversion (0.2.7-essai.N) reprend sous son
// nouveau numéro les nouveautés des préversions : « ## 0.2.7 » devient « ## 0.3.0 » dans les deux
// CHANGELOG, les lignes de news.ts suivent, les manuels déjà relus le restent, et une publication
// relancée (numéro déjà posé) retrouve ses notes. Racine de test, jamais le dépôt réel.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { publishedNotes } from '../changelog';
import { REPO_ROOT } from './i18n-scan';

const VERSION = path.join(REPO_ROOT, 'scripts', 'version-suivante.mjs');
const MANUELS = path.join(REPO_ROOT, 'scripts', 'manuels-a-reviser.mjs');

const changelog = (fr: boolean) => `# ${fr ? 'Nouveautés' : 'News'}\n\n## 0.2.7\n\n### 0.2.7-essai.3 · 2026-12-02\n\n- ${fr ? 'Point trois' : 'Item three'}.\n\n### 0.2.7-essai.1 · 2026-12-01\n\n- ${fr ? 'Point un' : 'Item one'}.\n\n## 0.2.6\n\n- ${fr ? 'Ancien' : 'Old'}.\n`;
const NEWS = "export const NEWS = [\n  {\n    id: 'a',\n    version: '0.2.7',\n  },\n  {\n    id: 'b',\n    version: '0.2.6',\n  },\n];\n";

function fixture(version = '0.2.7-essai.3'): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'version-finale-'));
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ version }));
  fs.writeFileSync(path.join(root, 'CHANGELOG.md'), changelog(true));
  fs.writeFileSync(path.join(root, 'CHANGELOG.en.md'), changelog(false));
  fs.mkdirSync(path.join(root, 'changements'));
  fs.writeFileSync(path.join(root, 'changements', 'attente.md'), '## Français\n\n- Point en attente.\n\n## English\n\n- Pending item.\n');
  fs.mkdirSync(path.join(root, 'packages', 'core', 'src'), { recursive: true });
  fs.writeFileSync(path.join(root, 'packages', 'core', 'src', 'news.ts'), NEWS);
  fs.mkdirSync(path.join(root, 'scripts'));
  return root;
}

const version = (root: string, ...args: string[]) => spawnSync(process.execPath, [VERSION, ...args, '--racine', root], { encoding: 'utf8' });
const manuels = (root: string, ...args: string[]) => spawnSync(process.execPath, [MANUELS, '--racine', root, ...args], { encoding: 'utf8' });
const read = (root: string, file: string) => fs.readFileSync(path.join(root, file), 'utf8');
const titles = (text: string) => text.split('\n').filter((l) => /^##+ /.test(l));

test('version finale depuis une préversion : le correctif garde la section de la préversion', () => {
  const root = fixture();
  try {
    assert.equal(version(root, 'correctif').status, 0);
    const fr = read(root, 'CHANGELOG.md');
    assert.deepEqual(titles(fr).slice(0, 3), ['## 0.2.7', '### 0.2.7-essai.3 · 2026-12-02', '### 0.2.7-essai.1 · 2026-12-01']);
    assert.match(fr, /Point en attente/);
    assert.equal(read(root, 'packages/core/src/news.ts'), NEWS);
    assert.equal(JSON.parse(read(root, 'package.json')).version, '0.2.7');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

for (const [kind, final] of [['mineure', '0.3.0'], ['majeure', '1.0.0']] as const) {
  test(`version finale depuis une préversion : ${kind} renomme la section avec les nouveautés de toutes les préversions`, () => {
    const root = fixture();
    try {
      const out = version(root, kind);
      assert.equal(out.status, 0, out.stderr);
      for (const [name, fr] of [['CHANGELOG.md', true], ['CHANGELOG.en.md', false]] as const) {
        const text = read(root, name);
        assert.deepEqual(titles(text), [`## ${final}`, '### 0.2.7-essai.3 · 2026-12-02', '### 0.2.7-essai.1 · 2026-12-01', '## 0.2.6']);
        assert.doesNotMatch(text, /^## 0\.2\.7\s*$/m);
        const notes = publishedNotes(text, final);
        assert.equal(notes.length, 3, 'les points des deux préversions et celui en attente');
        assert.ok(notes.some((n) => n.includes(fr ? 'Point un' : 'Item one')));
        assert.ok(notes.some((n) => n.includes(fr ? 'Point en attente' : 'Pending item')));
      }
      const news = read(root, 'packages/core/src/news.ts');
      assert.match(news, new RegExp(`version: '${final.replace(/\./g, '\\.')}'`));
      assert.match(news, /version: '0\.2\.6'/, 'une ancienne version reste à sa place');
      assert.doesNotMatch(news, /version: '0\.2\.7'/);
      assert.equal(fs.existsSync(path.join(root, 'changements', 'attente.md')), false);
      assert.equal(JSON.parse(read(root, 'package.json')).version, final);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
}

test('version finale depuis une préversion : les manuels relus pour la 0.2.7 le restent sous la 0.3.0', () => {
  const root = fixture();
  try {
    fs.rmSync(path.join(root, 'changements', 'attente.md'));
    assert.equal(manuels(root, '--fait').status, 0);
    assert.equal(manuels(root, '--verifier').status, 0);
    assert.equal(JSON.parse(read(root, 'scripts/manuels-revises.json')).section, '0.2.7');
    assert.equal(version(root, 'mineure').status, 0);
    assert.equal(JSON.parse(read(root, 'scripts/manuels-revises.json')).section, '0.3.0');
    assert.equal(manuels(root, '--verifier').status, 0, 'les empreintes sont inchangées');
    // Une nouveauté arrivée depuis la relecture reste à relire.
    fs.writeFileSync(path.join(root, 'changements', 'autre.md'), '## Français\n\n- Nouveau point.\n\n## English\n\n- New item.\n');
    assert.equal(manuels(root, '--verifier').status, 1);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('version finale depuis une préversion : relancée sans --suivante, la publication retrouve ses notes', () => {
  const root = fixture();
  try {
    assert.equal(version(root, 'mineure').status, 0);
    // Numéro déjà posé dans package.json : la relance ne renomme plus rien et lit « ## 0.3.0 ».
    const again = version(root, '--verifier');
    assert.equal(again.status, 0, again.stderr);
    assert.match(again.stdout, /0\.3\.0 : 3 nouveauté/);
    // Reprise avec --suivante mineure alors que « ## 0.3.0 » existe déjà et que « ## 0.2.7 » n'existe plus : rien à renommer.
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ version: '0.2.7-essai.3' }));
    assert.equal(version(root, 'mineure').status, 0);
    assert.equal(titles(read(root, 'CHANGELOG.md')).filter((t) => t === '## 0.3.0').length, 1);
    // Les deux sections à la fois : refus net, rien n'est mélangé.
    fs.writeFileSync(path.join(root, 'CHANGELOG.md'), `${read(root, 'CHANGELOG.md')}\n## 0.2.7\n\n- Intrus.\n`);
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ version: '0.2.7-essai.3' }));
    const refus = version(root, 'mineure');
    assert.equal(refus.status, 1);
    assert.match(refus.stderr, /## 0\.3\.0/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('publication : le renommage se fait avant la pose du numéro, news.ts et le relevé des manuels partent dans le commit', () => {
  const publier = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'publier.mjs'), 'utf8');
  assert.match(publier, /sectionToRename\(latest, next\)[\s\S]*renameVersionNotes\(renameFrom, next\)[\s\S]*applyVersion\(next\)/);
  assert.match(publier, /versionFiles = \[[^\]]*NEWS_FILE, REVISED_FILE/);
});
