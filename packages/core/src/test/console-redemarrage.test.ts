// Redémarrer la console d'administration depuis elle-même (clic sur le voyant de statut).
//
// Invariants fixés ici :
// - le relancement repart du dépôt principal quand la console tourne dans un worktree (qui disparaîtra), garde
//   les arguments (--demo…) et l'onglet ouvert, et n'emporte ni --capture ni l'ancien onglet ;
// - la position gardée de la fenêtre n'est reprise que si elle tient encore sur un écran ;
// - main.cjs appelle bien app.relaunch avec cette commande puis app.exit(0), après avoir libéré le verrou
//   d'instance unique (sinon le nouveau processus se croit en double et quitte) ; le pont (preload) et la page
//   exposent le voyant cliquable avec ses deux actions.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

const DIR = path.join(REPO_ROOT, 'interne', 'gestion-retours');
const present = fs.existsSync(path.join(DIR, 'redemarrage.cjs'));
const skip = !present && 'démonstration interne absente';
const req = createRequire(__filename);
const lib = () => req(path.join(DIR, 'redemarrage.cjs')) as {
  commandeRelance: (o: Record<string, unknown>) => { execPath: string; args: string[]; cwd: string; racine: string };
  racineDeRelance: (root: string, existe?: (p: string) => boolean) => string;
  ongletDe: (args: string[]) => string | undefined;
  garderFenetre: (f: string, b: Record<string, number>, max: boolean) => void;
  fenetreGardee: (f: string, ecrans: Record<string, number>[]) => Record<string, unknown> | undefined;
};

test('le relancement repart du dépôt principal depuis un worktree, sinon d’où la console tourne', { skip }, () => {
  const { racineDeRelance } = lib();
  const tout = () => true;
  const worktree = path.join('D:', 'depot', '.claude', 'worktrees', 'ma-branche');
  assert.equal(racineDeRelance(worktree, tout), path.join('D:', 'depot'));
  assert.equal(racineDeRelance(path.join('D:', 'depot'), tout), path.join('D:', 'depot'));
  assert.equal(racineDeRelance(worktree, () => false), worktree, 'dépôt principal sans la console ou sans Electron : on reste');
});

test('la commande garde les arguments et l’onglet, sans --capture ni ancien onglet', { skip }, () => {
  const { commandeRelance } = lib();
  const racine = path.join('D:', 'depot');
  const c = commandeRelance({
    root: path.join(racine, '.claude', 'worktrees', 'x'),
    execPath: 'electron.exe',
    args: ['C:/vieux/main.cjs', '--demo', '--capture', 'tmp/cap', '--onglet=rapports'],
    onglet: 'train',
    existe: () => true,
  });
  assert.equal(c.execPath, 'electron.exe');
  assert.equal(c.cwd, racine);
  assert.deepEqual(c.args, [path.join(racine, 'interne', 'gestion-retours', 'main.cjs'), '--demo', '--onglet=train']);
});

test('l’onglet repris vient de l’argument, et seulement s’il existe', { skip }, () => {
  const { ongletDe } = lib();
  assert.equal(ongletDe(['--onglet=statistiques']), 'statistiques');
  assert.equal(ongletDe(['--onglet=../../x']), undefined);
  assert.equal(ongletDe([]), undefined);
});

test('la fenêtre gardée n’est reprise que si elle est encore visible', { skip }, () => {
  const { garderFenetre, fenetreGardee } = lib();
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'red-'));
  const fichier = path.join(dossier, 'fenetre.json');
  try {
    const ecrans = [{ x: 0, y: 0, width: 1920, height: 1040 }];
    assert.equal(fenetreGardee(fichier, ecrans), undefined, 'rien de gardé');
    garderFenetre(fichier, { x: 100, y: 80, width: 1360, height: 860 }, true);
    assert.deepEqual(fenetreGardee(fichier, ecrans), { x: 100, y: 80, width: 1360, height: 860, maximisee: true });
    assert.equal(fenetreGardee(fichier, [{ x: 0, y: 0, width: 800, height: 600 }, { x: -1920, y: 0, width: 1920, height: 1040 }].slice(0, 1).map((e) => ({ ...e, x: 5000 }))), undefined, 'l’écran a disparu');
    fs.writeFileSync(fichier, '{pas du json');
    assert.equal(fenetreGardee(fichier, ecrans), undefined, 'fichier abîmé');
  } finally {
    fs.rmSync(dossier, { recursive: true, force: true });
  }
});

test('main.cjs relance avec la commande puis quitte, après avoir libéré le verrou ; la page expose le voyant', { skip }, () => {
  const main = fs.readFileSync(path.join(DIR, 'main.cjs'), 'utf8');
  const bloc = main.slice(main.indexOf("handle('redemarrer'"));
  const relance = bloc.indexOf('app.relaunch({ execPath: commande.execPath, args: commande.args })');
  const verrou = bloc.indexOf('app.releaseSingleInstanceLock()');
  const sortie = bloc.indexOf('app.exit(0)');
  assert.ok(relance > 0 && verrou > relance && sortie > verrou, 'relaunch, puis libération du verrou, puis exit(0)');
  assert.match(bloc, /garderFenetre/, 'la fenêtre garde sa place');
  assert.match(fs.readFileSync(path.join(DIR, 'preload.cjs'), 'utf8'), /redemarrer: ask\('redemarrer'\)/);
  const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
  assert.match(html, /<button[^>]*id="service"/, 'le voyant est un bouton');
  assert.match(html, /id="panneau-service"/);
  const app = fs.readFileSync(path.join(DIR, 'app.js'), 'utf8');
  assert.match(app, /Redémarrer la console/);
  assert.match(app, /window\.retours\.redemarrer\(S\.vue\)/, 'l’onglet ouvert est transmis');
});
