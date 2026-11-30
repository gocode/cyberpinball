// Premier écran de l'assistant (30/11/2026, retour d'un joueur) : l'orientation vient en premier, mais
// elle se règle avec des boutons que rien n'a encore relevés. Un joueur dont les boutons ne répondent
// pas serait resté bloqué. Invariant : sur une borne neuve, le premier écran demande « Tes boutons
// répondent-ils ? » ; un bouton qui répond laisse l'orientation continuer, et sans réponse (ou sur le
// bouton « Mes boutons ne répondent pas ») les boutons se règlent d'abord, puis l'orientation.
//
// Tout se joue sans clavier ni souris : seulement des boutons physiques simulés (les touches des
// encodeurs, que l'autopilote appuie sans passer par un vrai clavier). Hors écran (clavier-reel-outils.ts).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { cabinetIn, GAME_BY_KEYBOARD, runWizard, skip } from './clavier-reel-outils';
import { removeTempDir } from './temp-dir';

/** Délai court : l'essai attend la fin de la question d'entrée, puis celle du premier écran des boutons. */
const COURT = { CYBERPINBALL_DELAI_BOUTONS_MS: '2500' };

/** Les étapes atteintes, geste après geste (« Autopilote : <geste> → <étape> »). */
function reached(output: string): { gesture: string; phase: string }[] {
  return [...output.matchAll(/^Autopilote : (\S+) → (\w+)/gm)].map((m) => ({ gesture: m[1]!, phase: m[2]! }));
}

function inSandbox(name: string, run: (home: string) => void): void {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `cyberpinball-${name}-`));
  try {
    run(path.join(dir, 'home'));
  } finally {
    removeTempDir(dir);
  }
}

test('borne neuve, un bouton répond : l’orientation continue, les boutons viennent ensuite', { skip, timeout: 290_000 }, () => {
  inSandbox('entree-repond', (home) => {
    // Flipper droit (écran suivant), flipper gauche (retour), puis Start trois fois : écran, bord des flippers, diagonale.
    const output = runWizard(home, ['ShiftRight', 'ShiftLeft', 'Enter', 'Enter', 'Enter', 'CtrlQ'], [], COURT);
    const steps = reached(output).map((s) => s.phase);
    const firstButtons = steps.indexOf('buttonsChoice');
    assert.ok(firstButtons > 0, `les boutons arrivent\n${steps.join(' → ')}`);
    for (const phase of ['orient', 'size']) assert.ok(steps.indexOf(phase) >= 0 && steps.indexOf(phase) < firstButtons, `${phase} avant les boutons\n${steps.join(' → ')}`);
  });
});

test('borne neuve, rien ne répond : sans aucun bouton ni clic, les boutons se règlent d’abord, puis l’orientation', { skip, timeout: 290_000 }, () => {
  inSandbox('entree-silence', (home) => {
    const output = runWizard(
      home,
      [
        'KeyP', // une touche qui ne fait rien (un bouton mal câblé) ne répond pas à la question
        'DelaiEntree', // la question d'entrée expire d'elle-même
        'FinDuDelai', // personne ne touche non plus au premier écran des boutons : touches des encodeurs gardées
        'Enter', // le playfield, redemandé maintenant que les boutons sont réglés
        'Enter', // bord des flippers
        'Enter', // diagonale
        'CtrlQ',
      ],
      [],
      COURT,
    );
    const steps = reached(output);
    const phases = steps.map((s) => s.phase);
    assert.deepEqual(phases.slice(0, 7), ['assign', 'assign', 'buttonsChoice', 'assign', 'orient', 'size', 'assign'], `enchaînement\n${steps.map((s) => `${s.gesture}→${s.phase}`).join(' ')}\n${output}`);
    assert.ok(output.includes('Assistant : « Quitter sans enregistrer ? » (assign)'), output);
    assert.doesNotMatch(output, /Assistant : relevé (game|interface)/, 'rien n’est relevé sans bouton');
  });
});

test('borne neuve, « Mes boutons ne répondent pas » : les boutons d’abord, au premier clic', { skip, timeout: 290_000 }, () => {
  inSandbox('entree-clic', (home) => {
    const output = runWizard(home, ['click:[data-act*=entryButtons]', 'CtrlQ'], [], COURT);
    const phases = reached(output).map((s) => s.phase);
    assert.deepEqual(phases.slice(0, 2), ['assign', 'buttonsChoice'], `enchaînement\n${phases.join(' → ')}\n${output}`);
  });
});

test('borne déjà réglée : pas de question d’entrée, l’orientation attend sans renvoyer aux boutons', { skip, timeout: 290_000 }, () => {
  inSandbox('entree-reglee', (home) => {
    cabinetIn(home, GAME_BY_KEYBOARD);
    // Plus que le délai (2,5 s) sans rien toucher : l'écran reste l'orientation.
    const output = runWizard(home, ['Attendre4', 'CtrlQ'], [], COURT);
    const phases = reached(output).map((s) => s.phase);
    assert.ok(!phases.includes('buttonsChoice'), `jamais renvoyée aux boutons\n${phases.join(' → ')}`);
    assert.ok(output.includes('Assistant : « Quitter sans enregistrer ? » (assign)'), output);
  });
});
