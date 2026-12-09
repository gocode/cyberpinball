import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';

// Une fenêtre posée au-dessus de tout (setAlwaysOnTop « screen-saver ») est celle que le joueur
// regarde : elle doit toujours être dessinée. L'occlusion native de Chromium la croit parfois
// recouverte (fenêtre d'un autre logiciel, calque qu'elle prend pour opaque) et cesse de la peindre :
// sur la borne d'un joueur (09/12/2026), la fenêtre « Récupérer » avait le focus et sa page dans
// Alt+Tab, mais le fronton restait noir, seul le pointeur y paraissait. Le frein d'arrière-plan levé
// (backgroundThrottling: false), elle se dessine quoi qu'en pense l'occlusion (draw-under.ts).
const SOURCES = path.join(__dirname, '..', '..', '..', '..', 'app', 'src');

test('toute fenêtre au-dessus de tout que le joueur utilise reste dessinée', () => {
  const offenders = fs
    .readdirSync(SOURCES)
    .filter((f) => f.endsWith('.ts'))
    .filter((file) => {
      const text = fs.readFileSync(path.join(SOURCES, file), 'utf8');
      if (!/setAlwaysOnTop\(true, 'screen-saver'\)/.test(text)) return false;
      // Un calque que la souris traverse ne montre rien d'utile s'il n'est pas dessiné un instant.
      if (/setIgnoreMouseEvents\(true\)/.test(text)) return false;
      return !/backgroundThrottling: false/.test(text);
    });
  assert.deepEqual(offenders, [], 'ajouter backgroundThrottling: false aux webPreferences de la fenêtre (et de ses vues)');
});

test('la fenêtre « Récupérer » et la page du site ne sont jamais freinées, et sa place est relevée', () => {
  const text = fs.readFileSync(path.join(SOURCES, 'acquire-window.ts'), 'utf8');
  const unthrottled = text.match(/backgroundThrottling: false/g) ?? [];
  assert.ok(unthrottled.length >= 2, 'le bandeau (fenêtre) et la page du site (WebContentsView) : backgroundThrottling: false');
  assert.match(text, /checkPlacement\(win, view/, 'la place de la fenêtre est notée au journal, et recalée au besoin');
  assert.match(text, /return place\?\.label;/, 'show() rend le nom de l’écran, que le menu annonce');
});
