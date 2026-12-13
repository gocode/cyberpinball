// Variables d'environnement de VPX (app/src/vpx-env.ts) : du 12 au 13/12/2026 (essai.63 à essai.81), celles du score du
// DMD remplaçaient celles de l'écoute des évènements. Toute table sans ROM au score réglé sur le DMD jouait sans DOF,
// sans LED et sans un mot dans le journal. Invariant : une partie garde les variables de toutes ses sources.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { DOF_TAP_ENV } from '../dof-evenements';
import { REPO_ROOT } from './i18n-scan';

const { vpxEnvironment } = require(path.join(REPO_ROOT, 'app', 'dist', 'vpx-env.js')) as { vpxEnvironment(...sources: (Record<string, string> | undefined)[]): Record<string, string> | undefined };

const source = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8').replace(/\r\n/g, '\n');

test("Variables de VPX : l'écoute des évènements survit au score du DMD et à la salle", () => {
  const room = { CYBERPINBALL_SALLE: '1' };
  const score = { CYBERPINBALL_SCORE: '0,278,1000,722' };
  const tap = { [DOF_TAP_ENV]: 'D:\\Borne\\ecoute.txt' };
  assert.deepEqual(vpxEnvironment(room, score, tap), { ...room, ...score, ...tap });
  assert.deepEqual(vpxEnvironment(undefined, {}, tap), tap);
  assert.deepEqual(vpxEnvironment(undefined, score, undefined), score);
  assert.equal(vpxEnvironment(undefined, {}, undefined), undefined, 'aucune source : VPX garde son environnement');
});

test('Variables de VPX : deux valeurs pour une même variable se disent dans le journal', (t) => {
  const warn = t.mock.method(console, 'warn', () => undefined);
  assert.deepEqual(vpxEnvironment({ A: '1' }, { A: '1' }), { A: '1' });
  assert.equal(warn.mock.callCount(), 0);
  assert.deepEqual(vpxEnvironment({ A: '1' }, { A: '2' }), { A: '2' });
  assert.equal(warn.mock.callCount(), 1);
});

test('Lancement de VPX : un seul « env », réuni par vpxEnvironment avec les trois sources', () => {
  const merged = source.match(/const gameEnv = vpxEnvironment\(([^;]*)\);/)?.[1] ?? '';
  for (const part of ['roomEnv', 'dmdScoreEnv', 'ledTap?.env']) assert.ok(merged.includes(part), `${part} absent des variables de VPX`);
  // Un second { env: … } étalé dans l'appel remplacerait le premier en entier, sans erreur de compilation.
  const call = source.match(/: launchVpx\(\{[^\n]*/)?.[0] ?? '';
  assert.ok(call, 'appel de launchVpx introuvable');
  assert.deepEqual(call.match(/\.\.\.\w+/g), ['...vpxEnv'], 'launchVpx : une seule source étalée, vpxEnv');
  assert.doesNotMatch(call, /\benv:/);
  assert.equal(source.match(/\benv: (?:gameEnv|ledTap|roomEnv|dmdScoreEnv)\b/g)?.length, 1);
});
