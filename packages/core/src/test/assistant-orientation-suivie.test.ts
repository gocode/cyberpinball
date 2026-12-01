import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { playfieldViewRotation, type FlipperEdge } from '../model';

// Capture d'un joueur (1/12/2026) : à « Boutons du jeu », l'assistant s'affichait en paysage alors que
// l'orientation du playfield était définie plus tôt. Les vues des boutons, du lanceur, du tilt et de l'essai
// prenaient leur rotation dans le modèle enregistré, vide au premier lancement : 0° partout.
// Invariant : une fois le playfield désigné et son bord choisi dans la session, toutes les étapes suivantes
// dessinent l'écran du playfield droit pour le joueur ; le modèle enregistré ne sert qu'aux étapes seules.

const NO_SAVED = { playfieldIndex: -1, edge: undefined };

test('premier lancement : le bord choisi dans la session tourne l\'écran du playfield, jamais les autres', () => {
  const edges: [FlipperEdge, number][] = [['bottom', 0], ['left', 90], ['top', 180], ['right', 270]];
  for (const [edge, degrees] of edges) {
    for (let index = 0; index < 3; index++) {
      const rotation = playfieldViewRotation(index, { playfieldIndex: 1, edge }, NO_SAVED);
      assert.equal(rotation, index === 1 ? degrees : 0, `écran ${index}, bord ${edge}`);
    }
  }
});

test('la session prime sur le modèle enregistré (écran ou bord changé pendant l\'assistant)', () => {
  const saved = { playfieldIndex: 0, edge: 'right' as FlipperEdge };
  assert.equal(playfieldViewRotation(2, { playfieldIndex: 2, edge: 'left' }, saved), 90);
  assert.equal(playfieldViewRotation(0, { playfieldIndex: 2, edge: 'left' }, saved), 0);
});

test('étape seule (aucun écran désigné dans la session) : le modèle enregistré fait foi, sinon le bord du bas', () => {
  assert.equal(playfieldViewRotation(1, { playfieldIndex: undefined, edge: 'bottom' }, { playfieldIndex: 1, edge: 'left' }), 90);
  assert.equal(playfieldViewRotation(1, { playfieldIndex: undefined, edge: 'bottom' }, { playfieldIndex: 1, edge: undefined }), 0);
  assert.equal(playfieldViewRotation(0, { playfieldIndex: undefined, edge: 'bottom' }, { playfieldIndex: 1, edge: 'left' }), 0);
});

test('wizard.ts : toute rotation d\'une vue passe par viewRotation (jamais le modèle enregistré seul)', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', '..', '..', 'app', 'src', 'wizard.ts'), 'utf8');
  const bypass = source.split(/\r?\n/).filter((line) => /previousPlayfieldIndex\(\)\s*\?/.test(line) || /edgeRotation\(previousEdge\(\)/.test(line));
  assert.deepEqual(bypass, [], 'une vue calcule sa rotation d\'après le modèle enregistré : utiliser viewRotation(index)');
});
