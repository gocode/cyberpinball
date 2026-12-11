// La vue du train (scripts/train-vue.mjs) : l'instantané lit ce que le train et les branches écrivent, sans rien écrire,
// et un fichier illisible n'empêche pas d'afficher le reste.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { instantane, texte, finDuJournal } from './train-vue.mjs';

const MIN = 60_000;
const NOW = Date.parse('2026-12-06T18:00:00Z');
const iso = (ms) => new Date(ms).toISOString();

function dossier(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'train-vue-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const ecrire = (dir, nom, valeur) => fs.writeFileSync(path.join(dir, nom), typeof valeur === 'string' ? valeur : JSON.stringify(valeur));

test('sans train ni file : arrêté, places libres, rien de prévu', (t) => {
  const dir = dossier(t);
  const i = instantane(dir, NOW);
  assert.equal(i.train.actif, false);
  assert.match(i.train.libelle, /Arrêté/);
  assert.ok(i.places.length >= 1 && i.places.every((p) => p.libre));
  assert.deepEqual(i.enFile, []);
  assert.equal(i.prochainLot, undefined);
  assert.doesNotThrow(() => texte(i));
});

test('train en route : phase, lot, fin prévue, place tenue, file et prochain lot estimé', (t) => {
  const dir = dossier(t);
  ecrire(dir, 'chef-publication.lock', { pid: process.pid, since: iso(NOW - 3600_000), etat: 'publication', phase: 'verification', maj: iso(NOW - 5 * MIN), finPrevue: iso(NOW + 10 * MIN), envoi: '0.2.6-essai.9', lot: ['b/un', 'b/deux'], candidat: 'abcd1234' });
  ecrire(dir, 'suite-1.lock', { pid: process.pid, since: iso(NOW - 5 * MIN), branche: 'train/candidat', finPrevue: iso(NOW + 10 * MIN) });
  ecrire(dir, 'a-fusionner.json', [
    { branche: 'b/un', head: '1111111111', date: iso(NOW - 20 * MIN), etat: 'en-file' },
    { branche: 'b/deux', head: '2222222222', date: iso(NOW - 15 * MIN), etat: 'en-file' },
    { branche: 'b/trois', head: '3333333333', date: iso(NOW - 2 * MIN), etat: 'en-file' },
    { branche: 'b/conflit', head: '4444444444', date: iso(NOW - 90 * MIN), etat: 'conflit', fichiers: ['app/src/frontend.ts'] },
  ]);
  ecrire(dir, 'train-etat.json', { etat: 'vert', sha: 'deadbeefcafe', date: iso(NOW - 30 * MIN) });
  ecrire(dir, 'file.json', [{ branche: 'b/quatre', pid: process.pid, etape: 'tests', finPrevue: iso(NOW + 4 * MIN), maj: iso(NOW) }]);
  ecrire(dir, 'train.txt', ['[17:55:00] un', '[17:56:00] deux', ''].join(String.fromCharCode(10)));

  const i = instantane(dir, NOW);
  assert.equal(i.train.actif, true);
  assert.equal(i.train.phase, 'verification');
  assert.match(i.train.libelle, /Porte rapide/);
  assert.deepEqual(i.train.lot, ['b/un', 'b/deux']);
  assert.equal(i.train.finPrevue, NOW + 10 * MIN);
  assert.equal(i.places[0].libre, false);
  assert.equal(i.places[0].branche, 'train/candidat');
  assert.equal(i.places[1].libre, true);
  assert.deepEqual(i.enFile.map((e) => [e.branche, e.dansLeLot]), [['b/un', true], ['b/deux', true], ['b/trois', false]]);
  assert.deepEqual(i.bloquees.map((b) => [b.branche, b.etat, b.fichiers]), [['b/conflit', 'conflit', ['app/src/frontend.ts']]]);
  assert.equal(i.annonces[0].libelle, 'Contrôles et tests en cours');
  assert.equal(i.etat.etat, 'vert');
  assert.equal(i.etat.sha, 'deadbeef');
  assert.equal(i.etat.bloque, false, 'vert : le train n\'est pas à l\'arrêt');
  assert.equal(i.etat.arret, undefined);
  assert.equal(i.etat.lente, undefined);
  // Le prochain lot ne contient que ce qui n'est pas dans le lot en cours, et commence à sa fin prévue.
  assert.deepEqual(i.prochainLot.branches, ['b/trois']);
  assert.equal(i.prochainLot.debutPrevu, NOW + 10 * MIN);
  assert.ok(i.prochainLot.finPrevue > i.prochainLot.debutPrevu && i.prochainLot.preversionPrevue >= i.prochainLot.finPrevue);
  assert.equal(i.prochainLot.estime, true);
  assert.deepEqual(i.journal, ['[17:55:00] un', '[17:56:00] deux']);
});

test('un train au repos : le prochain lot commence tout de suite', (t) => {
  const dir = dossier(t);
  ecrire(dir, 'chef-publication.lock', { pid: process.pid, since: iso(NOW - MIN), etat: 'attente', phase: 'attente', maj: iso(NOW - MIN) });
  ecrire(dir, 'a-fusionner.json', [{ branche: 'b/seule', head: '5555555555', date: iso(NOW), etat: 'en-file' }]);
  const i = instantane(dir, NOW);
  assert.equal(i.train.libelle, 'Au repos');
  assert.equal(i.prochainLot.debutPrevu, NOW);
});

test('un processus disparu n\'est pas un train actif ni une place tenue', (t) => {
  const dir = dossier(t);
  ecrire(dir, 'chef-publication.lock', { pid: 2 ** 22 + 12345, since: iso(NOW - MIN), phase: 'verification', maj: iso(NOW - MIN), finPrevue: iso(NOW + MIN) });
  ecrire(dir, 'suite-1.lock', { pid: 2 ** 22 + 12345, since: iso(NOW - MIN), branche: 'fantome' });
  const i = instantane(dir, NOW);
  assert.equal(i.train.actif, false);
  assert.equal(i.places[0].libre, true);
});

test('un fichier illisible n\'empêche pas d\'afficher le reste', (t) => {
  const dir = dossier(t);
  ecrire(dir, 'refus.json', '{ pas du json');
  ecrire(dir, 'durees.json', 'n\'importe quoi');
  ecrire(dir, 'a-fusionner.json', [{ branche: 'b/ok', head: '6666666666', date: iso(NOW), etat: 'en-file' }]);
  const i = instantane(dir, NOW);
  assert.deepEqual(i.refus, []);
  assert.deepEqual(i.enFile.map((e) => e.branche), ['b/ok']);
});

test('le journal : seulement la fin d\'un gros fichier', (t) => {
  const dir = dossier(t);
  const lignes = Array.from({ length: 20_000 }, (_, k) => `[00:00:00] ligne ${k}`);
  ecrire(dir, 'train.txt', lignes.join(String.fromCharCode(10)));
  const fin = finDuJournal(dir, 5);
  assert.equal(fin.length, 5);
  assert.equal(fin.at(-1), '[00:00:00] ligne 19999');
  assert.deepEqual(finDuJournal(path.join(dir, 'absent')), []);
});

test('suite lente due ou rouge : l\'instantané le dit, et la rouge de la suite lente ne bloque pas', (t) => {
  const dir = dossier(t);
  ecrire(dir, 'train-etat.json', { etat: 'rouge', sha: 'deadbeefcafe', echecs: ['x.test.mjs'], bloque: false, suspects: ['b/un'], date: iso(NOW - 30 * MIN) });
  ecrire(dir, 'train-lente.json', { sha: 'deadbeefcafe', depuis: iso(NOW - 20 * MIN), lots: 2 });
  const i = instantane(dir, NOW);
  assert.equal(i.etat.etat, 'rouge');
  assert.equal(i.etat.bloque, false);
  assert.deepEqual(i.etat.suspects, ['b/un']);
  assert.equal(i.etat.lente.lots, 2);
  assert.match(texte(i), /due sur 2 lot/);
});
