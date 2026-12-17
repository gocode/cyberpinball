// Catalogue des créateurs : les compléments d'une table qui change de version (creator-update-fit.ts).
// Pur : l'index et ce que le joueur a déjà sont inventés.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CatalogIndex, CatalogWork } from '../creator-catalog';
import { planUpdateFit } from '../creator-update-fit';
import type { FitSubject } from '../creator-fit';
import type { WorkSheet, WorkTarget } from '../creator-work';

const part = { sorte: 'b2s', nom: 'x.directb2s', taille: 10, sha256: 'a'.repeat(64), source: 'direct', adresse: 'https://example.com/x' };
const GAME = { id: 'g1', tableFiles: [{ id: 'v1', updatedAt: 1 }, { id: 'v2', updatedAt: 2 }] };

function work(id: string, titre: string, createur: string, tables: WorkTarget[], kind = 'b2s'): CatalogWork {
  const fiche = { titre, texte: '', version: '1', tables, parties: [{ ...part, sorte: kind }] } as unknown as WorkSheet;
  return { id, titre, createur, fiche };
}
const index = (oeuvres: CatalogWork[]): CatalogIndex => ({ numero: 1, ouvert: true, createurs: [{ id: 'c1', nom: 'Créateur un' }, { id: 'c2', nom: 'Créateur deux' }], oeuvres }) as unknown as CatalogIndex;
const NEW: FitSubject = { title: 'Table', vps: 'g1', vpsFile: 'v2', version: '2.0', game: GAME };

test('les compléments faits pour la nouvelle version passent avant ceux de tout le jeu', () => {
  const all = work('a', 'Fronton général', 'c1', [{ titre: 'Table', vps: 'g1' }]);
  const exact = work('b', 'Fronton 2.0', 'c1', [{ titre: 'Table', vps: 'g1', vpsVersion: 'v2', version: '2.0' }]);
  const plan = planUpdateFit(index([all, exact]), NEW, new Set());
  assert.deepEqual(plan.fresh.map((e) => e.work.id), ['b', 'a']);
  assert.equal(plan.stale.length, 0);
});

test('un complément installé pour l’ancienne version est signalé, avec son remplaçant du même créateur', () => {
  const old = work('o', 'Fronton 1.0', 'c1', [{ titre: 'Table', vps: 'g1', vpsVersion: 'v1', version: '1.0' }]);
  const next = work('n', 'Fronton 2.0', 'c1', [{ titre: 'Table', vps: 'g1', vpsVersion: 'v2', version: '2.0' }]);
  const other = work('x', 'Fronton d’un autre', 'c2', [{ titre: 'Table', vps: 'g1', vpsVersion: 'v2' }]);
  const plan = planUpdateFit(index([old, next, other]), NEW, new Set(['o']));
  assert.equal(plan.stale.length, 1);
  assert.equal(plan.stale[0]!.entry.work.id, 'o');
  assert.equal(plan.stale[0]!.replacement?.work.id, 'n');
  // Ce qui est déjà installé n'est jamais reproposé.
  assert.ok(!plan.fresh.some((e) => e.work.id === 'o'));
});

test('sans remplaçant, le signalement reste, sans rien inventer', () => {
  const old = work('o', 'Fronton 1.0', 'c1', [{ titre: 'Table', vps: 'g1', vpsVersion: 'v1' }]);
  const plan = planUpdateFit(index([old]), NEW, new Set(['o']));
  assert.equal(plan.stale.length, 1);
  assert.equal(plan.stale[0]!.replacement, undefined);
});

test('un complément installé qui va avec la nouvelle version n’est pas signalé', () => {
  const ok = work('k', 'Fronton 2.0', 'c1', [{ titre: 'Table', vps: 'g1', vpsVersion: 'v2' }]);
  const plan = planUpdateFit(index([ok]), NEW, new Set(['k']));
  assert.equal(plan.stale.length, 0);
  assert.equal(plan.fresh.length, 0);
});

test('trois propositions d’office, « Voir tout » pour le reste, jamais un autre jeu', () => {
  const many = Array.from({ length: 5 }, (_, i) => work(`w${i}`, `Création ${i}`, 'c1', [{ titre: 'Table', vps: 'g1' }]));
  const elsewhere = work('z', 'Autre jeu', 'c1', [{ titre: 'Autre', vps: 'g9' }]);
  const plan = planUpdateFit(index([...many, elsewhere]), NEW, new Set());
  assert.equal(plan.first.length, 3);
  assert.equal(plan.more, 2);
  assert.ok(!plan.fresh.some((e) => e.work.id === 'z'));
});

test('sans index, le plan est vide', () => {
  const plan = planUpdateFit(undefined, NEW, new Set());
  assert.deepEqual([plan.stale.length, plan.fresh.length, plan.more], [0, 0, 0]);
});
