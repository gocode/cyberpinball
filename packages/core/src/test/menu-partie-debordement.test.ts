// Menu des réglages en partie (les deux MagnaSave) sur un écran du plateau bas en paysage : le menu complet
// (place du DMD, deux volumes, jusqu'à six sorties SSF, vue 3D, cadrage, « Reprendre la partie ») dépasse la
// hauteur de l'écran. Mesuré le 01/12/2026 à 1920x1080 : 19 lignes, ~1430 px voulus pour ~950 px disponibles ;
// le panneau rognait 5 à 6 lignes (sorties, cadrage, « Reprendre la partie ») sans rien pour défiler, et la
// ligne choisie sortait de l'écran quand on descendait.
//
// Le rendu réel se mesure avec interne\demos\mesure-menu-partie.ps1 (Electron hors écran, six tailles et
// sens d'écran, chaque ligne choisie tour à tour). Ce test fixe ce qui doit rester vrai dans la page :
// le panneau est une colonne dont seule la liste des lignes défile (l'en-tête et le pied restent en place),
// un filet sur son bord signale la part cachée (jamais de fondu : defilement.test.ts), et la ligne choisie
// est ramenée dans la vue par CyberScroll après chaque rendu, y compris à l'image suivante, quand la mise
// en page a fini de bouger.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import { withoutInternal } from './interne';

const read = (name: string): string => fs.readFileSync(path.join(REPO_ROOT, 'app', 'renderer', name), 'utf8');
const css = read('in-game-menu.css').replace(/\/\*[\s\S]*?\*\//g, '');
const js = read('in-game-menu.js');

/** Déclarations d'un bloc CSS dont le sélecteur est exactement `selector`. */
function block(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\>]/g, '\\$&');
  const match = new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(css);
  assert.ok(match, `bloc CSS introuvable : ${selector}`);
  return match[1] ?? '';
}

test('le panneau des réglages en partie est une colonne bornée par la hauteur de l\'écran', () => {
  const panel = block('.panel');
  assert.match(panel, /max-height:\s*100%/);
  assert.match(panel, /display:\s*flex/);
  assert.match(panel, /flex-direction:\s*column/);
});

test('seule la liste des lignes défile : elle peut rétrécir, le reste du panneau ne bouge pas', () => {
  assert.match(block('.panel > *'), /flex:\s*none/);
  const sections = block('.panel > .sections');
  assert.match(sections, /flex:\s*0 1 auto/);
  assert.match(sections, /min-height:\s*0/);
  assert.match(sections, /overflow-x:\s*hidden/);
});

test('les lignes cachées en haut ou en bas se voient à un filet du bord de la liste (jamais un fondu)', () => {
  assert.match(block('.panel > .sections'), /border-block:[^;]*transparent/);
  assert.match(block('.sections.more-above'), /border-top-color:\s*var\(--line-strong\)/);
  assert.match(block('.sections.more-below'), /border-bottom-color:\s*var\(--line-strong\)/);
  assert.doesNotMatch(css, /mask-image/);
  assert.match(js, /classList\.toggle\('more-above'/);
  assert.match(js, /classList\.toggle\('more-below'/);
});

test('la ligne choisie est ramenée dans la vue par CyberScroll, après la mise en place du panneau', () => {
  // Le défilement ne se pose qu'à un endroit (scroll-keeper.js, défilement.test.ts) : chargé avant la page.
  const html = read('in-game-menu.html');
  assert.ok(html.indexOf('scroll-keeper.js') >= 0 && html.indexOf('scroll-keeper.js') < html.indexOf('in-game-menu.js'));
  assert.match(js, /CyberScroll\.keeper\(\[\['\.row\.selected', 'nearest'\]\]\)/);
  assert.match(js, /menuScroll\.capture\(sectionsBox\);/);
  // Après placePanel : avant elle, la mise en page change encore et le défilement tombe trop court.
  assert.match(js, /placePanel\(s\);(?:\s*\/\/[^\n]*)*\s*menuScroll\.settle\(sectionsBox, p\.title\);/);
  // Puis recalé à l'image suivante, quand la mise en page a fini de bouger.
  assert.match(js, /requestAnimationFrame\(\(\) => \{\s*menuScroll\.settle\(sectionsBox, p\.title\);/);
  // La liste défile pour CyberScroll (overflow auto), sans barre ; la ligne amenée garde de l'air.
  assert.match(block('.panel > .sections'), /overflow-y:\s*auto/);
  assert.match(block('.row'), /scroll-margin-block:/);
});

test('la mesure hors écran du menu complet existe et échoue au premier problème', { skip: withoutInternal() }, () => {
  const measure = fs.readFileSync(path.join(REPO_ROOT, 'interne', 'demos', 'mesure-menu-partie.cjs'), 'utf8');
  assert.match(measure, /if \(bad\) return app\.exit\(1\)/);
  assert.match(measure, /le panneau déborde/);
  assert.match(measure, /ligne choisie invisible/);
});
