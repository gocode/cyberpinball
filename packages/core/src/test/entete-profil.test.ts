// La barre du haut ne superpose rien (retour d'essai du 11/12/2026, mode Invité) : la carte du joueur rétrécit au lieu de
// recouvrir le titre, le mot du cadenas laisse la place à la carte, la pastille « Verrouillé » se pose sous le cadenas, et la
// carte de l'Invité mène à « Qui joue ? ». Règles de mise en page vérifiées sur les feuilles de style (pas de rendu ici).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

const read = (name: string) => fs.readFileSync(path.join(REPO_ROOT, 'app', 'renderer', name), 'utf8'); // lecture entière : feuille de style de l'application
const rule = (css: string, selector: string): string => {
  const at = css.lastIndexOf(`${selector} {`);
  assert.ok(at >= 0, `règle absente : ${selector}`);
  return css.slice(at, css.indexOf('}', at));
};

test('barre du haut : la carte du joueur rétrécit, le mot du cadenas lui laisse la place, la pastille se pose dessous', () => {
  const niveau = read('niveau.css');
  const front = read('frontend.css');
  assert.match(niveau, /\.player-card \{[^}]*flex:\s*0 1 auto[^}]*overflow:\s*hidden/, 'la carte rétrécit');
  assert.match(niveau, /\.player-card-level b \{[^}]*text-overflow:\s*ellipsis/);
  assert.match(front, /html:has\(\[data-player-card\]\) \.guest-lock-label\s*\{\s*display:\s*none/, 'avec une carte, le mot du cadenas disparaît');
  const pill = rule(front, '.guest-lock-pill');
  assert.match(pill, /top:\s*100%/, 'la pastille se pose sous le cadenas');
  assert.match(pill, /max-width/);
});

test('barre du haut : la carte de l\'Invité est cliquable vers « Qui joue ? »', () => {
  const js = read('niveau.js');
  assert.match(js, /player-card-who-link/);
  assert.match(js, /!p\.guest \|\| p\.who/);
  assert.match(read('niveau.css'), /\.player-card\.player-card-who-link/);
});
