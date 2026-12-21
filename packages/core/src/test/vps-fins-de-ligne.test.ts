// garde-depot : relit les sources de tout le dépôt ; passée à chaque vérification de branche, où qu'elle soit rangée (scripts/verifier.mjs)
// Services du VPS (packages/service-telephone/vps-* et catalogue-vps) : copiés tels quels sur un serveur Debian,
// leurs fichiers doivent être en LF. Un script shell en CRLF échoue ("set: Illegal option -"). Le 21/12/2026,
// `git archive` a livré vps-quotas en CRLF faute de règle dans .gitattributes. Ce test attrape tout dossier futur non couvert.

import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as path from 'node:path';

const RACINE = path.resolve(__dirname, '..', '..', '..', '..');
const git = (...args: string[]): Buffer => execFileSync('git', args, { cwd: RACINE, maxBuffer: 64 * 1024 * 1024 });

function fichiersVps(): string[] {
  const liste = git('ls-files', '-z', '--', 'packages/service-telephone/vps-*', 'packages/service-telephone/catalogue-vps')
    .toString('utf8')
    .split('\0')
    .filter(Boolean);
  return liste.filter((f) => /^packages\/service-telephone\/(vps-[^/]+|catalogue-vps)\//.test(f));
}

test('les fichiers des services du VPS ont l\'attribut eol=lf', () => {
  const fichiers = fichiersVps();
  assert.ok(fichiers.length > 20, 'les fichiers des services du VPS sont trouvés');
  const sortie = git('check-attr', '-z', 'eol', '--', ...fichiers).toString('utf8').split('\0').filter(Boolean);
  const sans: string[] = [];
  for (let i = 0; i + 2 < sortie.length + 1; i += 3) {
    if (sortie[i + 2] !== 'lf') sans.push(String(sortie[i]));
  }
  assert.deepEqual(sans, [], 'ajouter la règle "text eol=lf" dans .gitattributes pour ces fichiers');
});

test('les fichiers des services du VPS sont en LF dans l\'index', () => {
  const crlf = fichiersVps().filter((f) => git('show', ':' + f).includes('\r\n'));
  assert.deepEqual(crlf, [], 'fins de ligne CRLF dans l\'index : git add --renormalize');
});
