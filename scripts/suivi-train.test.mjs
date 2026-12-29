// Le train ne laisse plus un blocage sans lecteur (27/11/2026) : une note changements/*.md supprimée par une publication
// et retouchée par la branche se résout seule ; les branches bloquées sont dites ; la commande de fin de branche attend
// le vrai résultat au lieu de rendre « en file ».

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ajoutsDesDeuxCotes, nouveauxPoints, resoudreConflitsSimples, resoudreNotesSupprimees } from './conflit-notes.mjs';
import { bloqueesStatus, enqueueMerge, mergeQueued, readMergeQueue } from './publication-groupee.mjs';
import { confier, dejaDansBase, premierePreversion, preversionEnLigne } from './fusionner.mjs';
import { writeJson } from './coordination.mjs';

const NOTE = '## Français\n\n- Point un.\n- Point deux.\n\n## English\n\n- Point one.\n- Point two.\n';

function makeRepo() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-suivi-'));
  const main = path.join(root, 'depot');
  fs.mkdirSync(main);
  const git = (...args) => execFileSync('git', args, { cwd: main, encoding: 'utf8', windowsHide: true }).trim();
  git('init', '-q', '-b', 'proto/ecrans');
  git('config', 'user.name', 'Essai');
  git('config', 'user.email', 'essai@example.com');
  git('config', 'core.hooksPath', path.join(root, 'crochets'));
  git('config', 'core.autocrlf', 'false');
  const commit = (file, text, message) => {
    fs.mkdirSync(path.dirname(path.join(main, file)), { recursive: true });
    fs.writeFileSync(path.join(main, file), text);
    git('add', file);
    git('commit', '-q', '-m', message);
    return git('rev-parse', 'HEAD');
  };
  return { root, main, git, commit };
}

/** Une branche qui retouche sa note, pendant que proto/ecrans la supprime (publication). Rend le dépôt et la tête de la branche. */
function noteRetouchee() {
  const repo = makeRepo();
  const { git, commit, main } = repo;
  commit('a.txt', '1\n', 'départ');
  commit('changements/ma-fonction.md', NOTE, 'note de la fonction');
  git('checkout', '-q', '-b', 'claude/ma-fonction');
  const head = commit('changements/ma-fonction.md', `${NOTE}\n- Point trois, ajouté après.\n`, 'la fonction évolue');
  git('checkout', '-q', 'proto/ecrans');
  git('rm', '-q', 'changements/ma-fonction.md');
  git('commit', '-q', '-m', 'Version 0.0.1 (la note part dans le CHANGELOG)');
  return { ...repo, head, main };
}

test('notes : seuls les points nouveaux de la branche restent, sous leur titre de langue', () => {
  const base = NOTE;
  const modifiee = NOTE.replace('- Point deux.', '- Point deux, corrigé.').concat('- Point trois.\n');
  const texte = nouveauxPoints(base, modifiee);
  assert.match(texte, /## Français\n\n- Point deux, corrigé\./);
  assert.match(texte, /## English\n\n- Point trois\./);
  assert.doesNotMatch(texte, /Point un/);
  assert.equal(nouveauxPoints(base, base), '');
});

test('notes : au train, une note supprimée par une publication et retouchée par la branche ne fait plus de conflit', () => {
  const { root, main, git, head } = noteRetouchee();
  try {
    const said = [];
    const { merged, conflicts } = mergeQueued(main, [{ branche: 'claude/ma-fonction', head }], (t) => said.push(t));
    assert.deepEqual(conflicts, [], said.join('\n'));
    assert.equal(merged.length, 1);
    assert.equal(fs.existsSync(path.join(main, 'changements', 'ma-fonction.md')), false, 'la note déjà publiée n\'est pas rejouée');
    const suite = fs.readFileSync(path.join(main, 'changements', 'ma-fonction-suite.md'), 'utf8');
    assert.match(suite, /Point trois, ajouté après/);
    assert.equal(git('status', '--porcelain'), '', 'fusion terminée, arbre propre');
    assert.ok(said.some((t) => /Conflit résolu seul/.test(t)));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('notes : côté session, l\'intégration de proto/ecrans dans la branche se résout de même', () => {
  const { root, main, git } = noteRetouchee();
  try {
    git('checkout', '-q', 'claude/ma-fonction');
    assert.throws(() => git('merge', '--no-edit', 'proto/ecrans'));
    const r = resoudreNotesSupprimees(main);
    assert.equal(r.resolu, true);
    assert.deepEqual(r.notes, ['changements/ma-fonction-suite.md']);
    assert.equal(git('status', '--porcelain'), '');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('notes : un conflit sur autre chose qu\'une note n\'est jamais touché', () => {
  const { root, main, git, commit } = makeRepo();
  try {
    commit('a.txt', '1\n', 'départ');
    git('checkout', '-q', '-b', 'b');
    commit('a.txt', '2\n', 'branche');
    git('checkout', '-q', 'proto/ecrans');
    commit('a.txt', '3\n', 'base');
    assert.throws(() => git('merge', '--no-edit', 'b'));
    assert.equal(resoudreNotesSupprimees(main).resolu, false);
    assert.match(git('status', '--porcelain'), /UU a\.txt/, 'le conflit reste entier pour la session');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

const FICHE = '# Fiche\n\n### Premier problème\n- Symptôme : un.\n- Correctif : un.\n';
const section = (titre) => `\n### ${titre}\n- Symptôme : ${titre}.\n- Correctif : ${titre}.\n`;

test('fiches : deux sections ajoutées au même endroit sont gardées toutes deux, séparées, la nôtre d\'abord', () => {
  const texte = ajoutsDesDeuxCotes(FICHE, FICHE + section('Nôtre'), FICHE + section('Leur'));
  assert.equal(texte, FICHE + section('Nôtre') + section('Leur'));
  const sansLigneVide = ajoutsDesDeuxCotes(FICHE, `${FICHE}### Nôtre\n- a.\n`, `${FICHE}### Leur\n- b.\n`);
  assert.equal(sansLigneVide, `${FICHE}### Nôtre\n- a.\n\n### Leur\n- b.\n`, 'deux titres jamais collés');
});

test('fiches : un bloc qui retouche une ligne de la base n\'est jamais fusionné par ajouts', () => {
  assert.equal(ajoutsDesDeuxCotes(FICHE, FICHE.replace('Correctif : un.', 'Correctif : un, revu.'), FICHE.replace('Correctif : un.', 'Correctif : autre.')), null);
  assert.equal(ajoutsDesDeuxCotes(FICHE, FICHE.replace('- Correctif : un.\n', '') + section('Nôtre'), FICHE + section('Leur')), null, 'une ligne retirée d\'un côté, à côté de l\'ajout de l\'autre');
});

/** proto/ecrans et une branche qui complètent chacun la même fiche, en fin de fichier (11 h 33). */
function ficheCompletee({ codeAussi = false } = {}) {
  const repo = makeRepo();
  const { git, commit } = repo;
  commit('a.txt', '1\n', 'code de départ');
  commit('fiches/console.md', FICHE, 'départ');
  git('checkout', '-q', '-b', 'claude/correctif');
  if (codeAussi) commit('a.txt', 'branche\n', 'code de la branche');
  const head = commit('fiches/console.md', FICHE + section('Celui de la branche'), 'correctif et sa fiche');
  git('checkout', '-q', 'proto/ecrans');
  if (codeAussi) commit('a.txt', 'base\n', 'code de la base');
  commit('fiches/console.md', FICHE + section('Celui déjà fusionné'), 'autre correctif fusionné');
  return { ...repo, head };
}

test('fiches : au train, une fiche complétée par la branche et par proto/ecrans ne fait plus de conflit (11 h 33 rejoué)', () => {
  const { root, main, git, head } = ficheCompletee();
  try {
    const said = [];
    const { merged, conflicts } = mergeQueued(main, [{ branche: 'claude/correctif', head }], (t) => said.push(t));
    assert.deepEqual(conflicts, [], said.join('\n'));
    assert.equal(merged.length, 1);
    assert.equal(fs.readFileSync(path.join(main, 'fiches', 'console.md'), 'utf8'), FICHE + section('Celui déjà fusionné') + section('Celui de la branche'));
    assert.equal(git('status', '--porcelain'), '', 'fusion terminée, arbre propre');
    assert.ok(said.some((t) => /Conflit résolu seul : fiches\/console\.md complété des deux côtés/.test(t)), said.join('\n'));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('fiches : côté session, l\'intégration de proto/ecrans se résout de même', () => {
  const { root, main, git } = ficheCompletee();
  try {
    git('checkout', '-q', 'claude/correctif');
    assert.throws(() => git('merge', '--no-edit', 'proto/ecrans'));
    assert.equal(resoudreConflitsSimples(main).resolu, true);
    assert.equal(git('status', '--porcelain'), '');
    assert.match(fs.readFileSync(path.join(main, 'fiches', 'console.md'), 'utf8'), /Celui de la branche[\s\S]*Celui déjà fusionné/, 'la branche d\'abord, de son côté');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('fiches : un conflit de code à côté de la fiche, rien n\'est touché : la session tranche le tout', () => {
  const { root, main, git } = ficheCompletee({ codeAussi: true });
  try {
    assert.throws(() => git('merge', '--no-edit', 'claude/correctif'));
    assert.equal(resoudreConflitsSimples(main).resolu, false);
    const etat = git('status', '--porcelain');
    assert.match(etat, /UU a\.txt/);
    assert.match(etat, /UU fiches\/console\.md/, 'la fiche reste en conflit elle aussi');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('bloquées : une branche en conflit depuis plus d\'une heure est dite, pas une récente', () => {
  const { root, main } = makeRepo();
  try {
    const dir = path.join(main, '.git', 'coordination');
    fs.mkdirSync(dir, { recursive: true });
    const maintenant = Date.parse('2026-11-27T15:00:00Z');
    writeJson(path.join(dir, 'a-fusionner.json'), [
      { branche: 'vieille', head: 'a'.repeat(40), date: '2026-11-26T23:50:00Z', etat: 'conflit', fichiers: ['changements/x.md'] },
      { branche: 'recente', head: 'b'.repeat(40), date: '2026-11-27T14:40:00Z', etat: 'conflit', fichiers: ['a.txt'] },
      { branche: 'en-file', head: 'c'.repeat(40), date: '2026-11-26T23:50:00Z', etat: 'en-file' },
    ]);
    const texte = bloqueesStatus(dir, { now: maintenant });
    assert.match(texte, /vieille/);
    assert.match(texte, /changements\/x\.md/);
    assert.doesNotMatch(texte, /recente|en-file/);
    assert.equal(bloqueesStatus(dir, { now: Date.parse('2026-11-26T23:55:00Z') }), undefined);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('suivi : la commande attend en file puis rend le vrai résultat (conflit lu, branche fusionnée et publiée, publication en échec)', async () => {
  const { root, main, git, commit } = makeRepo();
  try {
    commit('a.txt', '1\n', 'départ');
    const dir = path.join(main, '.git', 'coordination');
    fs.mkdirSync(dir, { recursive: true });
    const queue = path.join(dir, 'a-fusionner.json');
    const lock = path.join(dir, 'chef-publication.lock');
    const head = git('rev-parse', 'HEAD');
    const occupe = () => writeJson(lock, { pid: process.pid, since: new Date().toISOString(), branche: 'train', etat: 'publication', phase: 'verification', finPrevue: new Date(Date.now() + 60_000).toISOString() });
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const options = (said) => ({ dir, main, branche: 'x', head, say: (t) => said.push(t), pas: 20, wait: 0, suivi: 5_000 });

    // 1. En file, puis conflit : le résultat arrive à la session, code 1.
    occupe();
    enqueueMerge({ branche: 'x', head }, dir);
    let said = [];
    let fin = confier(options(said));
    await wait(150);
    assert.ok(said.some((t) => /^En file/.test(t)), 'dit qu\'elle est en file et qu\'elle attend');
    writeJson(queue, readMergeQueue(dir).map((e) => ({ ...e, etat: 'conflit', fichiers: ['a.txt'] })));
    assert.equal(await fin, 1);
    assert.ok(said.some((t) => /Conflit avec ce qui vient d'arriver/.test(t)));

    // 2. En file, fusionnée, puis publiée (le train rend son verrou) : code 0, après l'attente de la publication.
    // Le train se relance d'abord (outillage changé, 26/12/2026 à 01 h 38) : sans verrou ni préversion, la commande attend.
    enqueueMerge({ branche: 'x', head }, dir);
    said = [];
    fin = confier(options(said));
    await wait(100);
    writeJson(queue, []);
    await wait(100);
    assert.equal(said.some((t) => /^Fusionnée/.test(t)), true);
    fs.rmSync(lock, { force: true });
    let rendu;
    fin.then((code) => (rendu = code));
    await wait(150);
    assert.equal(rendu, undefined, 'train relancé, lot pas encore publié : la commande attend');
    occupe();
    await wait(60);
    commit('CHANGELOG.md', '## 0.0.1-essai.1\n', 'Version 0.0.1-essai.1');
    fs.rmSync(lock, { force: true });
    assert.equal(await fin, 0);
    assert.ok(said.some((t) => /est publiée/.test(t)), said.join('\n'));
    assert.ok(!said.some((t) => /aucune préversion/.test(t)), said.join('\n'));

    // 2 bis. Fusionnée, train parti sans publier : dit honnêtement qu'aucune préversion ne la contient.
    const seul = commit('b.txt', '2\n', 'fusion d\'une autre branche');
    said = [];
    assert.equal(await confier({ ...options(said), head: seul, sansTrainMax: 100 }), 0);
    assert.ok(said.some((t) => /aucune préversion ne la contient encore/.test(t)), said.join('\n'));
    assert.ok(!said.some((t) => /est publiée/.test(t)), said.join('\n'));

    // 3. Fusionnée, mais la publication échoue : code 1, dit clairement.
    const troisieme = commit('c.txt', '3\n', 'fusion d\'une troisième branche');
    occupe();
    said = [];
    fin = confier({ ...options(said), head: troisieme });
    await wait(100);
    writeJson(path.join(dir, 'train-etat.json'), { etat: 'vert', sha: head, publication: 'echec', date: new Date().toISOString() });
    fs.rmSync(lock, { force: true });
    assert.equal(await fin, 1);
    assert.ok(said.some((t) => /publication de la préversion a ÉCHOUÉ/.test(t)), said.join('\n'));

    // 4. La publication d'un lot d'avant échoue juste après la fusion (29/12/2026, 0.3.1-essai.100 rejoué) : elle ne
    // contient pas la branche, la commande n'y lit pas son échec et attend la préversion du lot suivant.
    const etatTrain = path.join(dir, 'train-etat.json');
    const quatrieme = commit('d.txt', '4\n', 'fusion d\'une quatrième branche');
    occupe();
    said = [];
    fin = confier({ ...options(said), head: quatrieme, sansTrainMax: 100 });
    await wait(100);
    writeJson(etatTrain, { etat: 'vert', sha: head, publication: 'echec', publicationSha: troisieme, publicationVersion: '0.0.1-essai.2', publicationEnLigne: true, date: new Date().toISOString() });
    fs.rmSync(lock, { force: true });
    assert.equal(await fin, 0, said.join('\n'));
    assert.ok(!said.some((t) => /ÉCHOUÉ|contrôle d'après publication/.test(t)), said.join('\n'));
    assert.ok(said.some((t) => /aucune préversion ne la contient encore/.test(t)), said.join('\n'));

    // 5. Celle qui la contient est en ligne, mais un contrôle d'après publication tombe : dit tel quel, sans relance à faire.
    occupe();
    said = [];
    fin = confier({ ...options(said), head: quatrieme });
    await wait(100);
    writeJson(etatTrain, { etat: 'vert', sha: head, publication: 'echec', publicationSha: quatrieme, publicationVersion: '0.0.1-essai.3', publicationEnLigne: true, date: new Date().toISOString() });
    fs.rmSync(lock, { force: true });
    assert.equal(await fin, 1);
    assert.ok(said.some((t) => /^La 0\.0\.1-essai\.3, qui contient x, est en ligne, mais un contrôle d'après publication a échoué/.test(t)), said.join('\n'));
    assert.ok(!said.some((t) => /publication-groupee/.test(t)), said.join('\n'));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('suivi : la préversion de la branche en ligne, la commande rend la main sans attendre que le train enchaîne ses lots (28/12/2026, 00 h 24 rejoué)', async () => {
  const { root, main, commit } = makeRepo();
  try {
    commit('a.txt', '1\n', 'départ');
    const dir = path.join(main, '.git', 'coordination');
    fs.mkdirSync(dir, { recursive: true });
    const lock = path.join(dir, 'chef-publication.lock');
    const verrou = (extra) => writeJson(lock, { pid: process.pid, since: new Date().toISOString(), branche: 'train', etat: 'publication', maj: new Date().toISOString(), ...extra });
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const head = commit('x.txt', 'x\n', 'Merge branch x');

    // Les cas lus du verrou : envoi ouvert, fabrication de sa version, envoi fini en échec, train d'avant ce correctif.
    assert.equal(premierePreversion(head, main), undefined);
    assert.equal(preversionEnLigne(head, main, { phase: 'verification' }), false, 'aucune préversion ne la contient');
    commit('b.txt', '2\n', 'Merge branch y');
    commit('CHANGELOG.md', '## 0.0.1-essai.3\n', 'Version 0.0.1-essai.3');
    assert.equal(premierePreversion(head, main), '0.0.1-essai.3');
    assert.equal(preversionEnLigne(head, main, undefined), false, 'sans train, le suivi d\'avant décide');
    assert.equal(preversionEnLigne(head, main, { phase: 'fabrication' }), false, 'commit « Version » posé, envoi pas encore lancé');
    assert.equal(preversionEnLigne(head, main, { phase: 'attente', envoi: '0.0.1-essai.3' }), false, 'son envoi est ouvert (ou un train d\'avant ce correctif)');
    assert.equal(preversionEnLigne(head, main, { phase: 'verification', envoiFini: { version: '0.0.1-essai.3', ok: false } }), false, 'son envoi a échoué');
    assert.equal(preversionEnLigne(head, main, { phase: 'verification', envoiFini: { version: '0.0.1-essai.3', ok: true } }), true);
    assert.equal(preversionEnLigne(head, main, { phase: 'lente' }), true, 'suite lente après son envoi');
    commit('c.txt', '3\n', 'Merge branch z');
    commit('CHANGELOG.md', '## 0.0.1-essai.4\n', 'Version 0.0.1-essai.4');
    assert.equal(premierePreversion(head, main), '0.0.1-essai.3', 'la première qui la contient, pas la dernière');
    assert.equal(preversionEnLigne(head, main, { phase: 'fabrication' }), true, 'le lot suivant se fabrique : la sienne est déjà en ligne');
    assert.equal(preversionEnLigne(head, main, { phase: 'attente', envoi: '0.0.1-essai.4' }), true, 'l\'envoi suivant ne la retient pas');

    // De bout en bout : la commande attend son envoi, puis rend 0 pendant que le train vérifie le lot suivant.
    verrou({ phase: 'attente', envoi: '0.0.1-essai.3' });
    const said = [];
    const fin = confier({ dir, main, branche: 'x', head, say: (t) => said.push(t), pas: 20, wait: 0, suivi: 5_000 });
    let rendu;
    fin.then((code) => (rendu = code));
    await wait(150);
    assert.equal(rendu, undefined, 'envoi encore ouvert : la commande attend');
    verrou({ phase: 'verification', lot: ['autre'], envoiFini: { version: '0.0.1-essai.3', ok: true, fin: new Date().toISOString() } });
    assert.equal(await fin, 0);
    assert.ok(said.some((t) => /0\.0\.1-essai\.3, qui contient cette branche, est en ligne/.test(t)), said.join('\n'));
    assert.ok(fs.existsSync(lock), 'le train tourne encore');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('suivi : train à l\'arrêt, la commande reste en file sans échouer ni relancer le train, dit pourquoi et quand il reprend ; réparation abandonnée : rend la main (11/12/2026)', async () => {
  const { root, main, git, commit } = makeRepo();
  try {
    commit('a.txt', '1\n', 'départ');
    const dir = path.join(main, '.git', 'coordination');
    fs.mkdirSync(dir, { recursive: true });
    const queue = path.join(dir, 'a-fusionner.json');
    const lock = path.join(dir, 'chef-publication.lock');
    const head = git('rev-parse', 'HEAD');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const now = Date.now();
    const rouge = { etat: 'rouge', sha: head, echecs: ['lente.test.mjs'], bloque: true, origine: 'lente', date: new Date(now).toISOString() };
    const rep = { mode: 'auto', etat: 'en-cours', id: 'reparation-abcdef12', branche: 'claude/reparation-abcdef12', echecs: ['lente.test.mjs'], pid: process.pid, debut: new Date(now).toISOString(), limite: new Date(now + 2 * 3600_000).toISOString() };
    writeJson(path.join(dir, 'train-etat.json'), rouge);
    writeJson(path.join(dir, 'reparation.json'), rep);
    // Aucun train ne tourne (pas de verrou) : hors arrêt, la commande le lancerait ; à l'arrêt, jamais.
    enqueueMerge({ branche: 'x', head: 'f'.repeat(40) }, dir);
    let said = [];
    // Le temps d'arrêt (400 ms) ne compte pas dans le suivi (300 ms) : après la reprise, la commande attend encore.
    let fin = confier({ dir, main, branche: 'x', head: 'f'.repeat(40), say: (t) => said.push(t), pas: 20, wait: 0, suivi: 300 });
    await wait(400);
    assert.equal(said.length, 1, said.join('\n'));
    assert.match(said[0], /En file, mais le train est à l'arrêt/);
    assert.match(said[0], /ARRÊT DU TRAIN : la suite lente complète est rouge/);
    assert.match(said[0], /Réparation automatique en cours \(claude\/reparation-abcdef12/);
    assert.match(said[0], /reprise estimée vers \d\d:\d\d/);
    assert.equal(fs.existsSync(lock), false, 'le train n\'est pas relancé');
    assert.equal(readMergeQueue(dir)[0].etat, 'en-file');
    // Le vert revient : la branche repart (le train tourne : verrou), fusionnée puis publiée.
    writeJson(lock, { pid: process.pid, since: new Date().toISOString(), branche: 'train', etat: 'publication', phase: 'verification', finPrevue: new Date(Date.now() + 60_000).toISOString() });
    writeJson(path.join(dir, 'train-etat.json'), { etat: 'vert', sha: head, date: new Date().toISOString() });
    await wait(100);
    assert.ok(said.some((t) => /Arrêt du train levé : la branche repart/.test(t)), said.join('\n'));
    assert.equal(said.some((t) => /j'arrête d'attendre/.test(t)), false, said.join('\n'));
    writeJson(queue, []);
    fs.rmSync(lock, { force: true });
    // Le commit (inventé) n'est pas dans proto/ecrans : la commande le dit ; seule compte ici la sortie de l'attente.
    assert.equal(await fin, 1);
    assert.match(said.at(-1), /plus dans la file/);

    // Réparation abandonnée : la commande le dit et rend la main (code 0), la branche reste en file.
    writeJson(path.join(dir, 'train-etat.json'), rouge);
    writeJson(path.join(dir, 'reparation.json'), { ...rep, etat: 'echec', raison: 'délai de 2 h dépassé' });
    enqueueMerge({ branche: 'x', head: 'f'.repeat(40) }, dir);
    said = [];
    assert.equal(await confier({ dir, main, branche: 'x', head: 'f'.repeat(40), say: (t) => said.push(t), pas: 20 }), 0);
    assert.match(said.join('\n'), /a ÉCHOUÉ \(délai de 2 h dépassé\)/);
    assert.match(said.join('\n'), /le train la fusionnera seul à la levée de l'arrêt/);
    assert.equal(readMergeQueue(dir)[0].etat, 'en-file');

    // Arrêt trop long : au plafond, la commande rend la main (code 0), sans relancer le train.
    writeJson(path.join(dir, 'reparation.json'), rep);
    said = [];
    fin = confier({ dir, main, branche: 'x', head: 'f'.repeat(40), say: (t) => said.push(t), pas: 20, arretMax: 100 });
    assert.equal(await fin, 0);
    assert.match(said.at(-1), /je rends la main/);
    assert.equal(fs.existsSync(lock), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('fusionner : une branche déjà dans proto/ecrans n’a rien à vérifier, ni au départ ni pendant son attente (28/12/2026)', () => {
  const { root, main, git, commit } = makeRepo();
  try {
    commit('a.txt', '1\n', 'départ');
    git('checkout', '-q', '-b', 'claude/doublon');
    commit('b.txt', '2\n', 'le travail');
    assert.equal(dejaDansBase(main), undefined, 'un commit à elle, pas encore fusionné : à vérifier');
    // Un autre fusionner de la branche l'a fait fusionner pendant que celui-ci attendait une place.
    git('checkout', '-q', 'proto/ecrans');
    git('merge', '-q', '--no-ff', '--no-edit', 'claude/doublon');
    commit('c.txt', '3\n', 'un autre lot');
    git('checkout', '-q', 'claude/doublon');
    assert.match(dejaDansBase(main) ?? '', /^Rien à vérifier : proto\/ecrans contient déjà tout le travail de cette branche \([0-9a-f]+ le travail\)\.$/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
