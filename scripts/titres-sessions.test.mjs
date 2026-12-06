// Les titres de session par branche (scripts/titres-sessions.mjs) : rattachement par worktree, sinon par la branche notée
// dans la session ; la session la plus récente (non archivée) l'emporte ; un fichier illisible n'empêche rien.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { creerTitres, dossierSessions } from './titres-sessions.mjs';

const DEPOT = 'D:\\depot';
const NOW = Date.parse('2026-12-06T20:00:00Z');

function bac(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'titres-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'compte', 'org'), { recursive: true });
  const ecrire = (nom, valeur) => {
    const f = path.join(dir, 'compte', 'org', `local_${nom}.json`);
    fs.writeFileSync(f, typeof valeur === 'string' ? valeur : JSON.stringify(valeur));
    fs.utimesSync(f, new Date(NOW - 60_000), new Date(NOW - 60_000));
  };
  return { dir, ecrire };
}
const wt = (chemin, branche, principal = false) => ({ chemin, branche, principal });
const options = (dir, worktrees) => ({ depot: DEPOT, dirSessions: dir, worktrees: () => worktrees, maintenant: () => NOW, ttlMs: 0 });

test('une branche prend le titre de la session de son worktree, même renommée', (t) => {
  const { dir, ecrire } = bac(t);
  ecrire('a', { title: 'Règles en partie : tir par tir', cwd: 'D:\\depot\\.claude\\worktrees\\elated-khorana', branch: 'claude/elated-khorana', lastActivityAt: NOW - 1000 });
  const lire = creerTitres(options(dir, [wt('D:/depot', 'proto/ecrans'), wt('D:/depot/.claude/worktrees/elated-khorana', 'claude/regles-en-partie')]));
  assert.equal(lire()['claude/regles-en-partie'], 'Règles en partie : tir par tir');
});

test('le dossier principal ne donne pas de titre à sa branche ; une session sans worktree se rattache par sa branche notée', (t) => {
  const { dir, ecrire } = bac(t);
  ecrire('principal', { title: 'Une longue discussion', cwd: 'D:\\depot', lastActivityAt: NOW });
  ecrire('b', { title: 'Cadrage en partie', cwd: 'D:\\ailleurs', branch: 'claude/cadrage', lastActivityAt: NOW });
  // Le dossier principal est reconnu par la liste de git (premier), même quand la console tourne depuis un autre worktree.
  const titres = creerTitres({ ...options(dir, [wt('D:/depot', 'proto/ecrans', true)]), depot: 'D:\\depot\\.claude\\worktrees\\autre' })();
  assert.equal(titres['proto/ecrans'], undefined);
  assert.equal(titres['claude/cadrage'], 'Cadrage en partie');
});

test('plusieurs sessions dans un worktree : la plus récente, une archivée en dernier', (t) => {
  const { dir, ecrire } = bac(t);
  const cwd = 'D:\\depot\\.claude\\worktrees\\w';
  ecrire('vieille', { title: 'Ancien titre', cwd, lastActivityAt: NOW - 5000 });
  ecrire('neuve', { title: 'Titre actuel', cwd, lastActivityAt: NOW - 1000 });
  ecrire('archivee', { title: 'Archivée plus récente', cwd, lastActivityAt: NOW, isArchived: true });
  const lire = creerTitres(options(dir, [wt('D:/depot/.claude/worktrees/w', 'claude/w')]));
  assert.equal(lire()['claude/w'], 'Titre actuel');
});

test('fichier illisible, sans titre, trop ancien ou dossier absent : rien ne casse', (t) => {
  const { dir, ecrire } = bac(t);
  ecrire('casse', '{ pas du json');
  ecrire('sansTitre', { cwd: 'D:\\depot\\.claude\\worktrees\\x' });
  const vieux = path.join(dir, 'compte', 'org', 'local_vieux.json');
  fs.writeFileSync(vieux, JSON.stringify({ title: 'Trop vieux', cwd: 'D:\\depot\\.claude\\worktrees\\x', lastActivityAt: 1 }));
  fs.utimesSync(vieux, new Date(NOW - 90 * 24 * 3600_000), new Date(NOW - 90 * 24 * 3600_000));
  const worktrees = [wt('D:/depot/.claude/worktrees/x', 'claude/x')];
  assert.deepEqual(creerTitres(options(dir, worktrees))(), {});
  assert.deepEqual(creerTitres(options(path.join(dir, 'absent'), worktrees))(), {});
  assert.deepEqual(creerTitres({ depot: DEPOT, dirSessions: null, worktrees: () => { throw new Error('git absent'); } })(), {});
});

test('un fichier n\'est relu que s\'il a changé, la liste n\'est refaite qu\'après le délai', (t) => {
  const { dir, ecrire } = bac(t);
  const cwd = 'D:\\depot\\.claude\\worktrees\\w';
  ecrire('s', { title: 'Premier', cwd, lastActivityAt: NOW });
  let maintenant = NOW;
  let appels = 0;
  const lire = creerTitres({ depot: DEPOT, dirSessions: dir, ttlMs: 30_000, maintenant: () => maintenant, worktrees: () => (appels++, [wt('D:/depot/.claude/worktrees/w', 'claude/w')]) });
  assert.equal(lire()['claude/w'], 'Premier');
  ecrire('s', { title: 'Second titre', cwd, lastActivityAt: NOW });
  maintenant += 5_000;
  assert.equal(lire()['claude/w'], 'Premier', 'dans le délai : la lecture précédente');
  assert.equal(appels, 1);
  maintenant += 30_000;
  assert.equal(lire()['claude/w'], 'Second titre');
  assert.equal(appels, 2);
});

test('dossierSessions : l\'essai impose le dossier, sans donnée de l\'app il rend undefined', () => {
  assert.equal(dossierSessions({ CLAUDE_SESSIONS_DIR: 'X:/s' }), 'X:/s');
  assert.equal(dossierSessions({}), undefined);
  assert.equal(dossierSessions({ LOCALAPPDATA: path.join(os.tmpdir(), 'inexistant-' + process.pid) }), undefined);
});
