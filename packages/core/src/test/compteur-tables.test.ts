// Compteur de la roue (« 3 / 42 », et la place dans le repère de la collection) : il ne compte que
// les tables, jamais les médaillons de tête (Juke-box, Applications, Communauté, Arène, Collections),
// qui ne sont pas des tables (demande du 03/12/2026). Les médaillons restent des entrées de la roue
// pour la faire tourner (medallionWheel), pas pour le compteur (medallionTableCounter).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import { medallionTableCounter, medallionWheel, type Medallion } from '../jukebox-screens';

const ALL: Medallion[] = ['jukebox', 'applications', 'games', 'community', 'arena', 'collections'];

test('compteur : le nombre de tables, quels que soient les médaillons montrés', () => {
  for (let shown = 0; shown <= ALL.length; shown++) {
    const leads = ALL.slice(0, shown);
    const c = medallionTableCounter({ tables: 42, at: 0, leads });
    assert.equal(c.count, 42, `${shown} médaillon(s) : 42 tables, pas ${42 + shown}`);
    assert.equal(c.position, 1, 'la première table est la 1re, médaillons ou non');
  }
});

test('compteur : la place de la table choisie parmi les tables seules', () => {
  assert.deepEqual(medallionTableCounter({ tables: 5, at: 2, leads: ALL }), { count: 5, position: 3 });
  assert.deepEqual(medallionTableCounter({ tables: 5, at: 4, leads: ALL }), { count: 5, position: 5 });
  // La roue, elle, compte toutes ses entrées pour tourner.
  assert.equal(medallionWheel({ tables: 5, at: 4, leads: ALL }).count, 11);
});

test('compteur : sur un médaillon, aucune table choisie (place 0, tiret à l’écran)', () => {
  for (const selected of ALL) {
    assert.deepEqual(medallionTableCounter({ tables: 5, at: 2, leads: ALL, selected }), { count: 5, position: 0 }, selected);
  }
  // Médaillon choisi mais masqué depuis : la table reprend sa place.
  assert.deepEqual(medallionTableCounter({ tables: 5, at: 2, leads: ['jukebox'], selected: 'arena' }), { count: 5, position: 3 });
});

test('compteur : collection vide', () => {
  assert.deepEqual(medallionTableCounter({ tables: 0, at: 0, leads: ALL }), { count: 0, position: 0 });
  assert.deepEqual(medallionTableCounter({ tables: 0, at: 0, leads: [] }), { count: 0, position: 0 });
});

test('front-end : la vue envoie le compteur des tables, pas celui des entrées de la roue', () => {
  const src = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.doesNotMatch(src, /\bcount:\s*ring\.count\b/, 'le compteur affiché compterait les médaillons');
  assert.doesNotMatch(src, /\bposition:\s*ring\.position\b/, 'la place affichée compterait les médaillons');
  assert.match(src, /medallionTableCounter\(/);
  const renderer = fs.readFileSync(path.join(REPO_ROOT, 'app', 'renderer', 'frontend.js'), 'utf8');
  assert.match(renderer, /function tablePlace\(/, 'place 0 (médaillon choisi) : un tiret, jamais « 0 »');
});
