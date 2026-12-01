// Place d'une table dans la roue (app/src/table-index.ts). Invariant : la roue se règle sur la table
// jouée, même si la liste a été reconstruite depuis (relecture des scores à la fin d'une partie) ; une
// table introuvable laisse la roue où elle est, jamais sur la première (la relance par Start montrait le
// chargement et le backglass de la 24, 01/12/2026).

import assert from 'node:assert/strict';
import * as path from 'node:path';
import { test } from 'node:test';
import type { TableEntry } from '../index';
import { frontendSource } from './frontend-source';

const { tableIndexOf } = require(path.resolve(__dirname, '../../../../app/dist/table-index.js')) as {
  tableIndexOf(table: TableEntry | number, tables: readonly TableEntry[], current: number, log?: (line: string) => void): number;
};

const entry = (id: string, score = 0) => ({ id, score }) as unknown as TableEntry;

test('la même table, rebâtie après la partie, se retrouve par son identifiant', () => {
  const before = [entry('24'), entry('monster-bash'), entry('congo')];
  const played = before[1]!;
  const after = before.map((t) => (t.id === played.id ? { ...t, score: 1 } : t)) as TableEntry[];
  assert.equal(after.indexOf(played), -1, 'la carte de fin de partie garde l\'ancien objet');
  assert.equal(tableIndexOf(played, after, 0), 1);
});

test('une table introuvable laisse la roue où elle est et le dit au journal', () => {
  const list = [entry('24'), entry('monster-bash'), entry('congo')];
  const lines: string[] = [];
  assert.equal(tableIndexOf(entry('disparue'), list, 2, (l) => lines.push(l)), 2);
  assert.equal(lines.length, 1);
  assert.match(lines[0]!, /disparue/);
});

test('un numéro reste dans la liste, liste vide comprise', () => {
  const list = [entry('a'), entry('b')];
  assert.equal(tableIndexOf(1, list, 0), 1);
  assert.equal(tableIndexOf(9, list, 0), 1);
  assert.equal(tableIndexOf(-3, list, 0), 0);
  assert.equal(tableIndexOf(0, [], 0), 0);
});

test('pointAtTable passe par tableIndexOf, jamais par indexOf et un repli sur 0', () => {
  const src = frontendSource();
  const body = /function pointAtTable[\s\S]*?\n\}/.exec(src)?.[0] ?? '';
  assert.match(body, /tableIndexOf\(/);
  assert.doesNotMatch(body, /indexOf\(table\)/);
});
