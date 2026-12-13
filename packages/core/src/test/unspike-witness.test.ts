// Témoin des fichiers d'une machine Stern (unspike-witness.ts), sur des dossiers fabriqués.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { createFileWitness } from '../index';

function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'temoin-'));
  const mem = path.join(root, 'mem');
  const dump = path.join(root, 'dump');
  fs.mkdirSync(mem);
  fs.mkdirSync(dump);
  const lines: string[] = [];
  const witness = createFileWitness({ dirs: [{ label: 'mémoire', dir: mem }, { label: 'dump', dir: dump, keep: true }], keepDir: path.join(root, 'garde'), log: (l) => lines.push(l) });
  return { root, mem, dump, lines, witness };
}

test('dit les fichiers créés et changés, garde le contenu non vide du dump', () => {
  const { root, mem, dump, lines, witness } = setup();
  fs.writeFileSync(path.join(mem, 'LKRAM'), 'x'.repeat(10));
  fs.writeFileSync(path.join(dump, 'scores_backup.txt'), '');
  witness.sample();
  fs.writeFileSync(path.join(dump, 'scores_backup.txt'), '1234567 AAA');
  witness.sample();
  witness.finish();
  assert.ok(lines.some((l) => l.includes('mémoire/LKRAM créé, 10 octets')));
  assert.ok(lines.some((l) => l.includes('dump/scores_backup.txt créé, 0 octets')));
  assert.ok(lines.some((l) => l.includes('dump/scores_backup.txt 0 → 11 octets')));
  assert.ok(lines.some((l) => l.includes('contenu de dump/scores_backup.txt gardé')));
  assert.equal(fs.readFileSync(path.join(root, 'garde', 'scores_backup.txt.11o'), 'utf8'), '1234567 AAA');
  assert.ok(lines.at(-1)!.includes('2 fichier(s) changé(s)'));
});

test('rien ne change : une ligne le dit, rien n\'est copié', () => {
  const { root, mem, lines } = setup();
  fs.writeFileSync(path.join(mem, 'a'), 'abc');
  const first = createFileWitness({ dirs: [{ label: 'mémoire', dir: mem }], keepDir: path.join(root, 'garde'), log: (l) => lines.push(l) });
  first.sample();
  first.finish();
  assert.equal(lines.filter((l) => l.includes('aucun fichier changé')).length, 1);
  assert.ok(!fs.existsSync(path.join(root, 'garde')));
});

test('un fichier supprimé est dit ; un dossier absent ne plante pas', () => {
  const { dump, lines, witness } = setup();
  fs.writeFileSync(path.join(dump, 'b'), 'b');
  witness.sample();
  fs.rmSync(path.join(dump, 'b'));
  witness.sample();
  assert.ok(lines.some((l) => l.includes('dump/b supprimé')));
  const gone = createFileWitness({ dirs: [{ label: 'x', dir: path.join(dump, 'nope') }], keepDir: dump, log: () => undefined });
  assert.doesNotThrow(() => gone.finish());
});
