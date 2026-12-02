// Étape d'après version finale (scripts/apres-finale.mjs) : désignée hors du dépôt, elle ne tourne
// qu'après une version finale publiée, et son échec n'arrête jamais la publication.
import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';

const repo = path.resolve(__dirname, '..', '..', '..', '..');
const load = async () => (await import(pathToFileURL(path.join(repo, 'scripts', 'apres-finale.mjs')).href)) as {
  runAfterFinal(options: { version?: string; file?: string; timeout?: number; log?: (text: string) => void }): string;
};

function station(script?: string) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-apres-finale-'));
  const file = path.join(dir, 'apres-finale.json');
  const trace = path.join(dir, 'trace.txt');
  if (script !== undefined) {
    const target = path.join(dir, 'etape.cjs');
    fs.writeFileSync(target, `const trace = ${JSON.stringify(trace)};\n${script}\n`);
    fs.writeFileSync(file, String.fromCharCode(0xfeff) + JSON.stringify({ script: target }));
  }
  const lines: string[] = [];
  return { dir, file, trace, lines, log: (text: string) => void lines.push(text), clean: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

const NOTE = "require('fs').writeFileSync(trace, process.argv[2]);";

test('après une version finale, le script désigné reçoit la version', async () => {
  const { runAfterFinal } = await load();
  const s = station(NOTE);
  try {
    assert.equal(runAfterFinal({ version: '1.2.3', file: s.file, log: s.log }), 'faite');
    assert.equal(fs.readFileSync(s.trace, 'utf8'), '1.2.3');
  } finally {
    s.clean();
  }
});

test('une préversion ne déclenche rien, un poste sans fichier non plus', async () => {
  const { runAfterFinal } = await load();
  const s = station(NOTE);
  const none = station();
  try {
    assert.equal(runAfterFinal({ version: '1.2.3-essai.4', file: s.file, log: s.log }), 'ignorée');
    assert.equal(fs.existsSync(s.trace), false);
    assert.equal(runAfterFinal({ version: '1.2.3', file: none.file, log: none.log }), 'absente');
    assert.deepEqual(none.lines, []);
  } finally {
    s.clean();
    none.clean();
  }
});

test('un échec est signalé avec la commande pour relancer, sans lever d\'erreur', async () => {
  const { runAfterFinal } = await load();
  const broken = station('process.exit(3);');
  const endless = station('setInterval(() => {}, 1000);');
  const unreadable = station();
  fs.writeFileSync(unreadable.file, '{');
  const missing = station();
  fs.writeFileSync(missing.file, JSON.stringify({ script: path.join(missing.dir, 'absent.cjs') }));
  const all = [broken, endless, unreadable, missing];
  try {
    for (const s of all) {
      assert.equal(runAfterFinal({ version: '1.2.3', file: s.file, log: s.log, timeout: s === endless ? 1000 : 60000 }), 'échec');
      assert.match(s.lines.join('\n'), /node scripts\/apres-finale\.mjs 1\.2\.3/);
    }
  } finally {
    all.forEach((s) => s.clean());
  }
});

test('la publication lance cette étape après avoir publié une version finale seulement', () => {
  const source = fs.readFileSync(path.join(repo, 'scripts', 'publier.mjs'), 'utf8').replace(/\r/g, '');
  const published = source.indexOf('{ draft: false }');
  const final = source.indexOf('if (!prerelease) {\n    const problems = await directDownloadProblems', published);
  const call = source.indexOf('runAfterFinal({ version });');
  assert.ok(published > 0 && final > published && call > final);
  assert.equal(source.indexOf('\n  }\n', final) > call, true);
});
