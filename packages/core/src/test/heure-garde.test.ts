// Format de l'heure (Configuration de la borne > Format de l'heure) : toute heure affichée passe par
// formatTime ou formatDateTime (i18n.ts), qui posent le cycle choisi (12 h, 24 h ou selon la langue).
// Une heure formatée ailleurs (toLocaleTimeString, des options hour:, un Intl.DateTimeFormat à soi)
// ignorerait le réglage : avant lui, chaque écran formatait la sienne (relevé du 07/12/2026).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT, interfaceSources } from './i18n-scan';

/** Le formateur commun : seul endroit où une heure se formate. */
const FORMATTER = 'packages/core/src/i18n.ts';

const FORBIDDEN: readonly { re: RegExp; why: string }[] = [
  { re: /\btoLocaleTimeString\b/, why: 'toLocaleTimeString : formatTime' },
  { re: /\bhour\s*:\s*['"](?:numeric|2-digit)['"]/, why: 'options hour: formatTime ou formatDateTime' },
  { re: /\bhour12\b|\bhourCycle\b/, why: 'cycle de l’heure posé à la main : c’est le réglage qui le dit' },
  { re: /\bnew\s+Intl\.DateTimeFormat\s*\(/, why: 'Intl.DateTimeFormat à soi : formatDate, formatTime ou formatDateTime' },
];

test('format de l’heure : aucune heure formatée hors du formateur commun', () => {
  const problems: string[] = [];
  for (const file of interfaceSources()) {
    if (file === FORMATTER) continue;
    const lines = fs.readFileSync(path.join(REPO_ROOT, file), 'utf8').split(/\r?\n/);
    lines.forEach((line, i) => {
      for (const { re, why } of FORBIDDEN) if (re.test(line)) problems.push(`${file}:${i + 1} : ${why}\n    ${line.trim()}`);
    });
  }
  assert.deepEqual(problems, [], `\n${problems.join('\n')}\n`);
});
