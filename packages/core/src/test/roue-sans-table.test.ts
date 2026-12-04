// La roue sans aucune table (04/12/2026) : l'écran « Aucune table » remplaçait la roue, et ses
// médaillons (Juke-box, Communauté, la pastille des Nouveautés…) étaient inaccessibles. Invariants :
// - sans table, le front-end arrive sur la roue (phase menu), jamais sur un écran à part ;
// - les médaillons restent atteignables, et « Ajouter une table » tient la place des tables ;
// - un seul endroit décide du retour à la roue (empty-wheel.ts) : aucun appelant ne choisit un écran
//   d'après le nombre de tables.

import assert from 'node:assert/strict';
import * as path from 'node:path';
import { test } from 'node:test';
import { GUEST_DOORS } from '../guestmode';
import { medallionTableCounter, medallionWheel, medallionWheelMove } from '../jukebox-screens';
import { frontendSource } from './frontend-source';
import { REPO_ROOT } from './i18n-scan';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const wheel = require(path.join(REPO_ROOT, 'app', 'dist', 'empty-wheel.js')) as {
  backToWheel(state: { phase: string; message?: unknown; index: number }): { phase: string; message?: unknown; index: number };
  wheelSlots(installed: number, shown: number): number;
  addTableNeighbor(offset: number): { offset: number; key: string; title: string; addTable: boolean };
  addTableCard(): { title: string; addTable: boolean };
  addTableFooter(keys: { confirm?: string; exit?: string }): [string, string?][];
};

test('sans table, le retour au front-end est la roue, sans message', () => {
  const state = wheel.backToWheel({ phase: 'message', message: { title: 'x', lines: [] }, index: 0 });
  assert.equal(state.phase, 'menu');
  assert.equal(state.message, undefined);
});

test('sans table, la roue porte une seule entrée d’ajout et ses médaillons', () => {
  assert.equal(wheel.wheelSlots(0, 0), 1);
  // Avec des tables, les places sont celles de la collection montrée, même vide.
  assert.equal(wheel.wheelSlots(12, 5), 5);
  assert.equal(wheel.wheelSlots(12, 0), 0);
  const ring = medallionWheel({ tables: wheel.wheelSlots(0, 0), at: 0, leads: ['jukebox', 'community'] });
  const places = JSON.stringify(ring);
  for (const lead of ['jukebox', 'community']) assert.ok(places.includes(lead), `médaillon ${lead} absent de la roue`);
  assert.equal(wheel.addTableNeighbor(0).title, wheel.addTableCard().title);
  // Le compteur ne compte que les tables.
  assert.equal(medallionTableCounter({ tables: 0, at: 0, leads: ['jukebox'] }).count, 0);
});

test('sans table, les flippers atteignent chaque médaillon et reviennent à l’entrée d’ajout', () => {
  const leads = ['jukebox', 'community'] as const;
  const seen = new Set<string>();
  let selected: (typeof leads)[number] | undefined;
  for (let i = 0; i < leads.length + 1; i++) {
    const target = medallionWheelMove({ tables: wheel.wheelSlots(0, 0), at: 0, leads: [...leads], selected }, 1);
    assert.ok(target);
    selected = 'table' in target ? undefined : (target.medallion as (typeof leads)[number]);
    seen.add(selected ?? 'ajout');
  }
  assert.deepEqual([...seen].sort(), ['ajout', 'community', 'jukebox']);
});

test('pied de l’entrée d’ajout : Start et Exit seulement quand le mode invité les laisse', () => {
  assert.equal(wheel.addTableFooter({ confirm: 'Enter', exit: 'Escape' }).length, 3);
  assert.equal(wheel.addTableFooter({}).length, 1);
  assert.equal(GUEST_DOORS['wheel.add-table'], false);
});

test('aucun écran n’est choisi d’après le nombre de tables : tout retour à la roue passe par backToWheel', () => {
  const source = frontendSource();
  assert.doesNotMatch(source, /\bnoTables\b/);
  assert.doesNotMatch(source, /tables\.length \? [^;\n]*phase: 'message'/);
  assert.doesNotMatch(source, /tables\.length \? 'menu'/);
  assert.match(source, /button === 'confirm' && onAddTable\(\)/);
});
