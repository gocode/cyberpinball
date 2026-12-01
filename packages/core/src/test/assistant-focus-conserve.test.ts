// Boutons du jeu : le curseur reste sur le bouton qu'on vient de refaire, et « Valider » suffit (1/12/2026).
// Essai sur la borne : après avoir changé la touche d'un bouton, le curseur retournait aux actions du bas ; pour
// corriger le bouton suivant, il fallait refaire tout le chemin, bouton par bouton. De plus « Valider » restait grisé
// tant que les touches changées n'avaient pas été pressées. Invariants : un écran du récapitulatif qui se redessine
// garde le curseur sur la ligne refaite (boutons du jeu et boutons avancés, au clavier comme à la souris), et
// « Valider » enregistre sans essai ni confirmation.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import type { CabinetButtons } from '../model';
import { loadCabinet } from '../store';
import { cabinetIn, keyboard, recorded, repeat, REPO, runWizard, skip } from './clavier-reel-outils';
import { removeTempDir } from './temp-dir';

const body = (source: string, name: string) => {
  const at = source.indexOf(`function ${name}(`);
  assert.ok(at >= 0, `${name} introuvable`);
  const rest = source.slice(at);
  return rest.slice(0, rest.search(/\r?\n\}\r?\n/));
};
const wizard = fs.readFileSync(path.join(REPO, 'app', 'src', 'wizard.ts'), 'utf8');

test('le récapitulatif garde le curseur sur le bouton refait, pour tous les jeux de boutons, et « Valider » ne demande aucun essai', () => {
  // Une seule règle pour les boutons du jeu, les avancés et ceux de l'interface : un bouton refait seul garde le curseur.
  const enter = body(wizard, 'enterButtonsSummary');
  assert.match(enter, /if \(!keep \|\| !order\.includes\(capture\.action\)\) capture\.action = order\[0\]!;/);
  assert.doesNotMatch(enter, /GAME_KEYS/, 'pas d’exception pour les boutons du jeu');
  // Refaire un bouton place le curseur sur sa ligne, par la souris comme par Entrée.
  assert.match(body(wizard, 'redoButton'), /capture\.action = SUMMARY_ACTIONS\.length \+ position/);
  // Plus d'essai obligatoire : ni raison grisée « Faire », ni refus « Essaie d’abord ».
  assert.doesNotMatch(wizard, /untriedKeys|Essaie d’abord|Faire : \{buttons\}|capture\.reference/);
  assert.match(body(wizard, 'runButtonsAction'), /if \(problems\.length\) capture\.notice[^\n]*\n\s*else if \(set === GAME_KEYS && !capture\.advanced\) enterAdvanced\(capture\);/);
});

test('au récapitulatif, refaire un bouton plusieurs fois de suite ne ramène jamais le curseur au bas de l’écran ; Valider enregistre aussitôt', { skip, timeout: 290_000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-focus-'));
  try {
    const home = path.join(dir, 'home');
    const before: CabinetButtons = { leftFlipper: 'ShiftLeft', rightFlipper: 'ShiftRight', start: 'Enter', exit: 'Escape', credit: 'Digit1', plunger: 'ArrowDown', extraBall: 'KeyX' };
    cabinetIn(home, before);
    const output = runWizard(
      home,
      [
        // Crédit (cinq actions, puis quatre boutons) : Entrée le refait, trois fois de suite sans bouger le curseur.
        ...keyboard(...repeat('ArrowRight', 9), 'Enter', 'Digit5', 'Enter', 'Digit4', 'Enter', 'Digit6'),
        // Le lanceur, au clic sur sa ligne, puis Entrée le refait encore : le curseur est resté sur lui.
        'click:.buttons-list li:nth-child(6)',
        ...keyboard('KeyW', 'Enter', 'KeyL'),
        // « Valider » du premier écran : aucun essai demandé, les boutons avancés s'ouvrent.
        'click:#actions button:nth-child(1)',
        // Boutons avancés : Crédit 2 au clic, puis Entrée le refait sans que le curseur ait bougé.
        'click:.buttons-list li:first-child',
        ...keyboard('KeyU', 'Enter', 'KeyI'),
        // « Valider » enregistre l'étape seule.
        'click:#actions button:nth-child(1)',
      ],
      ['--boutons'],
    );
    for (const [id, code] of [
      ['credit', 'Digit5'],
      ['credit', 'Digit4'],
      ['credit', 'Digit6'],
      ['plunger', 'KeyW'],
      ['plunger', 'KeyL'],
      ['credit2', 'KeyU'],
      ['credit2', 'KeyI'],
    ])
      assert.ok(output.includes(recorded('game', id!, code!)), `${id} sur ${code}\n---\n${output}`);
    assert.doesNotMatch(output, /Essaie d’abord|Impossible de valider/, output);
    const buttons = loadCabinet(home)!.buttons!;
    assert.equal(buttons.credit, 'Digit6', output);
    assert.equal(buttons.plunger, 'KeyL');
    assert.equal(buttons.credit2, 'KeyI');
  } finally {
    removeTempDir(dir);
  }
});
