// Liste de contenu écrasée par les actions (16/12/2026, « Publier une création » en borne) : avec
// `grid-template-rows: minmax(0, 1fr) auto`, la grille donne d'abord aux actions toute leur hauteur,
// puis à la liste ce qui reste ; douze actions ne lui laissaient que quelques pixels, et le choix y
// était caché. La règle : la liste et les actions partagent la hauteur (minmax(0, auto) puis
// minmax(0, max-content)), chacune la part de l'autre au plus ; ce qui reste va à la liste.
// Le rendu réel est vérifié par liste-ecrasee-chromium.test.ts.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { APP } from './menu-renderer';

test('feuille de style : aucune liste de l’écran ne laisse aux actions toute la hauteur', () => {
  const css = fs.readFileSync(path.join(APP, 'renderer', 'library.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const starved: string[] = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = m[1]!.trim().replace(/\s+/g, ' ');
    if (!/\.lib-body\b/.test(selector)) continue;
    const rows = /grid-template-rows\s*:\s*([^;]+)/.exec(m[2]!)?.[1]?.trim();
    // Une piste flexible suivie d'une piste « auto » : celle-ci passe d'abord, à toute sa hauteur.
    if (rows && /\dfr\)?\s+(auto|max-content)\b/.test(rows)) starved.push(`${selector} { grid-template-rows: ${rows} }`);
  }
  assert.deepEqual(starved, [], 'Écrire « minmax(0, auto) minmax(0, max-content) » avec align-content: stretch');
});
