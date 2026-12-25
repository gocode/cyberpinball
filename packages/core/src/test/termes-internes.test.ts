// Garde des termes d'outils internes dans les textes publics (scripts/termes-internes.mjs, lancé par
// scripts/audit-publication.mjs et par la publication). La vraie liste est dans interne/termes-internes.txt
// (jamais publié) : ce test, publié, n'en nomme aucun terme ; il éprouve le mécanisme avec une liste
// fictive, puis la vraie liste (ses exemples, et les textes publics du dépôt) quand elle est présente.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT } from './i18n-scan';

interface Found { line: number; what: string; excerpt: string }
interface List { terms: RegExp[]; examples: { kind: string; value: string }[] }
interface Termes {
  TERMS_FILE: string;
  internalTermList(file?: string): List;
  internalTerms(text: string, list?: List): Found[];
  termExamplesProblems(list?: List): string[];
  isPublicNote(file: string): boolean;
  isPublicManual(file: string): boolean;
  publicNoteTerms(file: string, text: string, list?: List): Found[];
  releaseNoteProblems(value: unknown, list?: List): string[];
}
const load = async () => (await import(pathToFileURL(path.join(REPO_ROOT, 'scripts', 'termes-internes.mjs')).href)) as Termes;

function listFile(text: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-termes-'));
  const file = path.join(dir, 'termes.txt');
  fs.writeFileSync(file, text);
  return file;
}

const FICTIVE = `# liste fictive
terme: \\boutil-zorg\\b
terme-casse: \\bZORBLAX\\b
terme: ^- Zut\\b
notes: \\bseul-aux-notes\\b
refuse: Le Outil-Zorg tourne.
accepte: Le zorblax est un mot courant.
`;

test('la liste se lit : termes, exemples, casse et lignes illisibles', async () => {
  const { internalTermList } = await load();
  const list = internalTermList(listFile(FICTIVE));
  assert.equal(list.terms.length, 4);
  assert.equal(list.examples.length, 2);
  assert.throws(() => internalTermList(listFile('n importe quoi')), /illisible/);
  assert.throws(() => internalTermList(listFile('truc: x')), /inconnue/);
  assert.deepEqual(internalTermList(path.join(os.tmpdir(), 'cp-termes-absent', 'rien.txt')), { terms: [], examples: [] });
});

test('un terme interne est refusé avec sa ligne, le mot courant passe', async () => {
  const { internalTermList, internalTerms, termExamplesProblems } = await load();
  const list = internalTermList(listFile(FICTIVE));
  const found = internalTerms('- ok\n- Le Outil-Zorg tourne\n- ZORBLAX ici\n- zorblax ici\n- Zut alors', list);
  assert.deepEqual(found.map((f) => [f.line, f.excerpt]), [[2, 'Outil-Zorg'], [3, 'ZORBLAX'], [5, '- Zut']]);
  assert.deepEqual(termExamplesProblems(list), []);
  const bad = internalTermList(listFile('terme: abc\nrefuse: rien à voir\naccepte: abc'));
  assert.equal(termExamplesProblems(bad).length, 2);
});

test('seuls les textes de notes publiques sont contrôlés, sans le préambule des CHANGELOG', async () => {
  const { internalTermList, isPublicNote, publicNoteTerms } = await load();
  for (const f of ['CHANGELOG.md', 'CHANGELOG.en.md', 'changements/ma-branche.md', 'packages/core/src/news.ts']) assert.ok(isPublicNote(f), f);
  for (const f of ['changements/LISEZMOI.md', 'README.md', 'docs/manuel.md', 'interne/termes-internes.txt']) assert.ok(!isPublicNote(f), f);
  const list = internalTermList(listFile(FICTIVE));
  const log = 'Le préambule parle d\'outil-zorg.\n\n## 1.0.0\n- un outil-zorg ici\n';
  assert.deepEqual(publicNoteTerms('CHANGELOG.md', log, list).map((f) => f.line), [4]);
  assert.deepEqual(publicNoteTerms('changements/x.md', log, list).map((f) => f.line), [1, 4]);
});

test('les notes de version (français, anglais, flux précédent) sont toutes contrôlées', async () => {
  const { internalTermList, releaseNoteProblems } = await load();
  const list = internalTermList(listFile(FICTIVE));
  assert.deepEqual(releaseNoteProblems({ notes: ['propre'], notesEn: ['clean'], history: [{ version: '1', notes: ['rien'] }] }, list), []);
  const problems = releaseNoteProblems({ notes: ['propre'], notesEn: ['via outil-zorg'], history: [{ version: '1', notes: ['- Zut'] }] }, list);
  assert.equal(problems.length, 2);
  assert.match(problems[0] ?? "", /outil-zorg/);
});

test('la vraie liste : ses exemples tiennent, et les textes publics du dépôt n\'en contiennent aucun terme', async (t) => {
  const { TERMS_FILE, internalTermList, termExamplesProblems, publicNoteTerms, isPublicNote, isPublicManual } = await load();
  if (!fs.existsSync(TERMS_FILE)) return t.skip('interne/termes-internes.txt absent (dépôt public) : rien à contrôler');
  const list = internalTermList();
  assert.ok(list.terms.length > 10 && list.examples.some((e) => e.kind === 'refuse') && list.examples.some((e) => e.kind === 'accepte'));
  assert.deepEqual(termExamplesProblems(list), []);
  const files = ['CHANGELOG.md', 'CHANGELOG.en.md', 'packages/core/src/news.ts', 'docs/manuel.md', 'docs/manual.md'];
  for (const d of ['docs/manuel', 'docs/manual']) for (const f of fs.readdirSync(path.join(REPO_ROOT, d))) if (isPublicManual(`${d}/${f}`)) files.push(`${d}/${f}`);
  const dir = path.join(REPO_ROOT, 'changements');
  if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) if (isPublicNote(`changements/${f}`)) files.push(`changements/${f}`);
  const problems: string[] = [];
  for (const f of files) {
    const text = fs.readFileSync(path.join(REPO_ROOT, f), 'utf8');
    for (const p of publicNoteTerms(f, text, list)) problems.push(`${f}:${p.line} (${p.excerpt})`);
  }
  assert.deepEqual(problems, []);
});

test('les manuels publiés sont contrôlés, sans les termes réservés aux notes', async () => {
  const { internalTermList, isPublicManual, publicNoteTerms } = await load();
  for (const f of ['docs/manuel.md', 'docs/manual.md', 'docs/manuel/demarrer.md', 'docs/manual/getting-started.md']) assert.ok(isPublicManual(f), f);
  for (const f of ['docs/manuel/images/x.png', 'docs/features.md', 'README.md', 'docs/manuel/a/b.md']) assert.ok(!isPublicManual(f), f);
  const list = internalTermList(listFile(FICTIVE));
  const text = 'Un outil-zorg et un seul-aux-notes.';
  assert.deepEqual(publicNoteTerms('docs/manuel/x.md', text, list).map((f) => f.excerpt), ['outil-zorg']);
  assert.deepEqual(publicNoteTerms('changements/x.md', text, list).map((f) => f.excerpt), ['outil-zorg', 'seul-aux-notes']);
});
