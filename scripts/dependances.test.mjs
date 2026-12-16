// Dépendances des worktrees par une réserve partagée en liens physiques (dependances.mjs, 15/12/2026) : empreinte du
// lockfile, conformité d'une installation, copie en liens sans suivre de jonction, une seule installation par lockfile,
// et aucun autre script qui relance npm ci.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MARQUE, cloner, conforme, empreinte, installer, liensTemoin, reserveDe, reservePrete, supprimerSansSuivre } from './dependances.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

const lock = (version = '1.0.0', paquets = { 'node_modules/typescript': { version: '5.0.0', integrity: 'sha512-ts' } }) => ({
  name: 'essai',
  version,
  lockfileVersion: 3,
  packages: {
    '': { name: 'essai', version },
    'packages/core': { name: '@essai/core', version },
    'node_modules/@essai/core': { resolved: 'packages/core', link: true },
    ...paquets,
  },
});

function dossierTemp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'dependances-'));
}

/** Une installation factice : les paquets du lockfile, chacun avec son package.json, et le lockfile caché de npm. */
function installerFaux(root, l) {
  const nm = path.join(root, 'node_modules');
  for (const [cle, v] of Object.entries(l.packages)) {
    if (!cle.startsWith('node_modules/') || v.link || v.optional) continue;
    fs.mkdirSync(path.join(root, cle), { recursive: true });
    fs.writeFileSync(path.join(root, cle, 'package.json'), JSON.stringify({ version: v.version }));
  }
  fs.mkdirSync(nm, { recursive: true });
  fs.writeFileSync(path.join(nm, '.package-lock.json'), JSON.stringify({ packages: Object.fromEntries(Object.entries(l.packages).filter(([k, v]) => k.startsWith('node_modules/') && !v.optional)) }));
}

test('dependances : l\'empreinte suit les paquets, jamais le numéro de version du projet ni les espaces de travail', () => {
  assert.equal(empreinte(lock('1.0.0')), empreinte(lock('1.0.1')), 'une préversion ne change pas les dépendances');
  assert.notEqual(empreinte(lock()), empreinte(lock('1.0.0', { 'node_modules/typescript': { version: '5.0.1', integrity: 'sha512-ts2' } })));
});

test('dependances : une installation est conforme sans les paquets facultatifs d\'une autre plateforme, jamais avec une version différente', () => {
  const root = dossierTemp();
  try {
    const l = lock('1.0.0', { 'node_modules/typescript': { version: '5.0.0' }, 'node_modules/@esbuild/linux-x64': { version: '0.1.0', optional: true } });
    installerFaux(root, l);
    const nm = path.join(root, 'node_modules');
    assert.equal(conforme(nm, l), true);
    assert.equal(conforme(nm, lock('1.0.0', { 'node_modules/typescript': { version: '5.0.1' } })), false, 'version différente');
    assert.equal(conforme(nm, lock('1.0.0', { 'node_modules/typescript': { version: '5.0.0' }, 'node_modules/koffi': { version: '2.0.0' } })), false, 'paquet manquant');
    assert.equal(conforme(nm, lock('1.0.0', {})), false, 'paquet en trop');
  } finally {
    supprimerSansSuivre(root);
  }
});

test('dependances : la copie se fait en liens physiques, sans suivre ni reproduire une jonction, le lockfile caché copié', async () => {
  const root = dossierTemp();
  try {
    const src = path.join(root, 'src');
    const dehors = path.join(root, 'dehors');
    fs.mkdirSync(path.join(src, 'typescript'), { recursive: true });
    fs.mkdirSync(path.join(src, '.cache'), { recursive: true });
    fs.mkdirSync(dehors);
    fs.writeFileSync(path.join(dehors, 'garde.txt'), 'intact');
    fs.writeFileSync(path.join(src, 'typescript', 'package.json'), '{}');
    fs.writeFileSync(path.join(src, '.package-lock.json'), '{}');
    fs.writeFileSync(path.join(src, MARQUE), '{}');
    fs.symlinkSync(dehors, path.join(src, 'espace'), 'junction');
    const dst = path.join(root, 'dst');
    const bilan = await cloner(src, dst);
    assert.equal(fs.statSync(path.join(dst, 'typescript', 'package.json')).nlink, 2, 'lien physique');
    assert.equal(fs.statSync(path.join(dst, '.package-lock.json')).nlink, 1, 'npm réécrit ce fichier sur place : copie');
    assert.equal(fs.existsSync(path.join(dst, MARQUE)), false);
    assert.equal(fs.existsSync(path.join(dst, '.cache')), false);
    assert.equal(fs.existsSync(path.join(dst, 'espace')), false, 'jonction jamais reproduite');
    assert.deepEqual(bilan.liensIgnores, ['espace']);
    // Supprimer la source (jonction comprise) laisse la copie et la cible de la jonction intactes.
    supprimerSansSuivre(src);
    assert.equal(fs.readFileSync(path.join(dehors, 'garde.txt'), 'utf8'), 'intact');
    assert.equal(fs.existsSync(path.join(dst, 'typescript', 'package.json')), true);
  } finally {
    supprimerSansSuivre(root);
  }
});

test('dependances : un seul npm ci par lockfile, les worktrees suivants sont liés à la réserve', async () => {
  const root = dossierTemp();
  try {
    const main = path.join(root, 'principal');
    const commun = path.join(main, '.git');
    fs.mkdirSync(commun, { recursive: true });
    const l = lock();
    const wt = (nom) => {
      const d = path.join(main, '.claude', 'worktrees', nom);
      fs.mkdirSync(d, { recursive: true });
      fs.writeFileSync(path.join(d, 'package-lock.json'), JSON.stringify(l));
      return d;
    };
    let ci = 0;
    const deps = { commun, liens: () => [], npmCi: async ({ cwd }) => (ci++, installerFaux(cwd, l), 0) };
    const say = () => {};
    const a = wt('a');
    const b = wt('b');

    assert.equal((await installer(a, { say, deps })).action, 'npm-ci');
    assert.equal(ci, 1);
    assert.equal(reservePrete(reserveDe(commun, empreinte(l))), true, 'réserve amorcée par le premier');

    assert.equal((await installer(b, { say, deps })).action, 'liee');
    assert.equal(ci, 1, 'aucune réinstallation');
    assert.ok(liensTemoin(path.join(b, 'node_modules')) > 1, 'fichiers partagés');
    assert.equal((await installer(b, { say, deps })).action, 'a-jour');

    // Supprimer un worktree n'abîme ni la réserve ni les autres.
    supprimerSansSuivre(a);
    assert.equal(fs.existsSync(path.join(reserveDe(commun, empreinte(l)), 'node_modules', 'typescript', 'package.json')), true);
    assert.equal(fs.existsSync(path.join(b, 'node_modules', 'typescript', 'package.json')), true);

    await assert.rejects(installer(main, { say, deps }), /Dossier principal réservé/);
  } finally {
    supprimerSansSuivre(root);
  }
});

test('dependances : aucun autre script ne lance npm ci (réserve partagée par npm run dependances)', () => {
  // Le candidat du train garde sa propre installation, refaite seulement quand son lockfile change.
  const PERMIS = new Set(['dependances.mjs', 'publication-groupee.mjs']);
  const lanceNpmCi = /['"`]ci['"`]\s*,\s*['"`]--|['"`]npm(\.cmd)? ci\b/;
  const fautifs = fs.readdirSync(here)
    .filter((f) => /\.(mjs|cjs|js|ps1)$/.test(f) && !f.endsWith('.test.mjs') && !PERMIS.has(f))
    .filter((f) => lanceNpmCi.test(fs.readFileSync(path.join(here, f), 'utf8')));
  assert.deepEqual(fautifs, [], 'Installer les dépendances par installer() de dependances.mjs : réserve partagée, npm ci une fois par lockfile.');
});
