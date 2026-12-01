// Boutons du jeu sur deux écrans (1/12/2026) : « Boutons du jeu » ne montre que les boutons
// ordinaires, « Boutons avancés » que les sept facultatifs d'actions de VPX. Une même capture sert aux deux
// (touches prises, essais, historique) : ce test fixe la répartition, la place des deux étapes dans l'assistant
// et dans la frise, et le garde-fou des touches communes.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { BUTTONS, GAME_KEYS } from '../buttons';
import { CAPTURE_PHASES, WIZARD_PHASES, WIZARD_STEPS } from '../wizardsteps';
import { REPO_ROOT } from './i18n-scan';

const rows = require(path.join(REPO_ROOT, 'app', 'dist', 'advanced-buttons.js')) as {
  buttonRows(items: readonly { advanced?: boolean }[], advanced?: boolean): { kind: 'item'; index: number }[];
};

test('chaque bouton du jeu est sur un seul des deux écrans : les ordinaires au premier, les sept avancés au second', () => {
  const items = GAME_KEYS.items;
  const first = rows.buttonRows(items).map((r) => r.index);
  const second = rows.buttonRows(items, true).map((r) => r.index);
  assert.equal(first.length + second.length, items.length, 'aucun bouton perdu ni montré deux fois');
  assert.deepEqual([...first, ...second].sort((a, b) => a - b), items.map((_, i) => i));
  assert.deepEqual(second.map((i) => items[i]!.id), ['credit2', 'credit3', 'credit4', 'lockbar', 'showRules', 'debug', 'nightMode']);
  assert.deepEqual(second.map((i) => items[i]!.id), BUTTONS.filter((b) => b.advanced).map((b) => b.id));
  // Les boutons de l'interface n'ont pas d'avancés : tous sont ordinaires.
  assert.deepEqual(rows.buttonRows([{}, {}, {}], true), []);
  assert.equal(rows.buttonRows([{}, {}, {}]).length, 3);
});

test('les deux écrans ont leur étape dans l’assistant, entre les boutons du jeu et le lanceur, et dans l’étape seule', () => {
  const at = (phase: string) => WIZARD_PHASES.indexOf(phase as (typeof WIZARD_PHASES)[number]);
  assert.ok(at('buttonsSummary') < at('advanced') && at('advanced') < at('advancedSummary') && at('advancedSummary') < at('plunger'));
  for (const phase of ['advanced', 'advancedSummary'] as const) assert.ok(CAPTURE_PHASES.includes(phase), `${phase} : une phase de relevé`);
  const step = WIZARD_STEPS.find((s) => s.id === 'boutons')!;
  assert.deepEqual(step.phases, ['buttons', 'buttonsSummary', 'advanced', 'advancedSummary'], 'refaire « Boutons » seul couvre les deux écrans');
});

test('la frise a une pastille « Boutons avancés » après « Boutons du jeu », sur ses deux phases', () => {
  const progress = require(path.join(REPO_ROOT, 'app', 'dist', 'wizard-progress.js')) as {
    progressView(phase: string, stepLabel: string | undefined): { label?: string; state: string }[] | undefined;
  };
  const game = progress.progressView('buttonsSummary', undefined)!;
  const advanced = progress.progressView('advancedSummary', undefined)!;
  assert.equal(game.length, 10);
  assert.equal(game.findIndex((i) => i.state === 'current'), 5);
  assert.equal(advanced.findIndex((i) => i.state === 'current'), 6);
  assert.equal(advanced.find((i) => i.state === 'current')!.label, 'Boutons avancés');
  assert.equal(progress.progressView('advanced', undefined)!.findIndex((i) => i.state === 'current'), 6);
});

test('une seule capture sert aux deux écrans : touches prises, essais et historique restent communs', () => {
  const wizard = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'wizard.ts'), 'utf8');
  const body = (name: string) => {
    const from = wizard.indexOf(`function ${name}(`);
    assert.ok(from >= 0, `${name} introuvable`);
    const rest = wizard.slice(from);
    return rest.slice(0, rest.search(/\r?\n\}\r?\n/));
  };
  // Passer d'un écran à l'autre ne recrée pas la capture : seul le drapeau change.
  assert.match(body('enterAdvanced'), /capture\.advanced = true/);
  assert.doesNotMatch(body('enterAdvanced'), /startCapture|newCapture/);
  assert.match(body('leaveAdvanced'), /capture\.advanced = false/);
  // « Valider » du premier écran ouvre le second ; celui-ci enregistre (ou passe au lanceur).
  assert.match(body('runButtonsAction'), /set === GAME_KEYS && !capture\.advanced\) enterAdvanced\(capture\)/);
});
