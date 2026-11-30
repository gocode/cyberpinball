import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';

// La marque « CYBER PINBALL » (screen.html, frontend.js, settings.js) habille PINBALL d'une classe courte :
// <span class="brand">CYBER <span class="pin">PINBALL</span></span>. Une règle qui reprend une de ces classes
// hors de la marque la déforme sur toutes les pages qui chargent la feuille : les cases de l'essai des boutons,
// nommées « .pin » (28/11/2026), donnaient à PINBALL un fond, une bordure et une marge ; l'en-tête de l'éditeur
// grandissait et PINBALL passait sous le panneau de la disposition des écrans (relevé par
// disposition-ecrans-pages, 30/11/2026). Une classe de la marque ne se style que sous « .brand ».
const RENDERER = path.join(__dirname, '..', '..', '..', '..', 'app', 'renderer');

/** Classes posées dans la marque de screen.html, hors « brand » elle-même. */
function classesDeLaMarque(): string[] {
  const html = fs.readFileSync(path.join(RENDERER, 'screen.html'), 'utf8');
  const marque = /<span class="brand">([\s\S]*?)<\/span>\s*<\/span>/.exec(html)?.[1];
  assert.ok(marque, 'marque introuvable dans screen.html');
  return [...new Set([...marque.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1]!.split(/\s+/)))].filter((c) => c && c !== 'brand');
}

/** Sélecteurs d'une feuille qui stylent une classe de la marque sans passer par « .brand ». */
export function fuitesDeLaMarque(css: string, classes: string[]): string[] {
  const sansCommentaires = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const fuites: string[] = [];
  for (const [, prelude] of sansCommentaires.matchAll(/([^{}]+)\{/g)) {
    for (const brut of prelude!.split(',')) {
      const selecteur = brut.trim();
      if (!selecteur || selecteur.startsWith('@')) continue;
      for (const c of classes) {
        const ici = new RegExp(`\\.${c}(?![\\w-])`).exec(selecteur);
        if (ici && !/\.brand(?![\w-])/.test(selecteur.slice(0, ici.index))) fuites.push(selecteur);
      }
    }
  }
  return fuites;
}

test('marque : une classe de PINBALL (.pin) ne se style que sous .brand, aucune autre case ne la reprend', () => {
  const classes = classesDeLaMarque();
  assert.deepEqual(classes, ['pin']);
  const trouvees: string[] = [];
  for (const file of fs.readdirSync(RENDERER).filter((f) => f.endsWith('.css'))) {
    for (const s of fuitesDeLaMarque(fs.readFileSync(path.join(RENDERER, file), 'utf8'), classes)) trouvees.push(`${file} : ${s}`);
  }
  assert.deepEqual(trouvees, [], 'renommer la classe de ces règles (ex. .pin-cell), ou la préfixer de .brand si elle vise la marque');
});

test('marque : le garde-fou relève la règle qui déformait PINBALL, pas celles de la marque ni les classes voisines', () => {
  const css = '.brand .pin { color: green; }\n.pin { padding: 1vmin; }\n.pin.tested,\n.pin-cell.last { color: red; }\n.pin-grid .pin-hold {}\n@container (max-aspect-ratio: 1 / 1) { .pin[data-act] { cursor: pointer; } }';
  assert.deepEqual(fuitesDeLaMarque(css, ['pin']), ['.pin', '.pin.tested', '.pin[data-act]']);
});
