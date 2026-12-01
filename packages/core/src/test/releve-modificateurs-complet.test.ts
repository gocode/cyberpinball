import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { NAVIGATION } from '../buttons';
import { keyboard, recorded, runWizard, skip } from './clavier-reel-outils';
import { removeTempDir } from './temp-dir';

/** Un Échap par bouton de l'interface relevé après les Réglages de VPX (tous facultatifs : Retour les passe). */
const passes = Array.from({ length: NAVIGATION.length - 1 - NAVIGATION.findIndex((b) => b.id === 'settings') }, () => 'Clavier:Escape');

// Suite de releve-modificateurs.test.ts, dans son propre fichier (26/11/2026) : node:test lance les fichiers en parallele
// mais chaque fichier est sequentiel ; les deux essais (52 s et 24 s) fixaient ensemble la duree du fichier.

test('assistant complet d’une PinOne : les MagnaSave mis sur l’aide-mémoire et les réglages gardent Ctrl dans le jeu', { skip, timeout: 290_000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-modificateurs-complet-'));
  try {
    const home = path.join(dir, 'home');
    const output = runWizard(
      home,
      [
        // Borne neuve : Échap (Exit) ouvre le relevé, l'interface d'abord.
        ...keyboard('Escape'),
        // Précédent, Suivant, Valider, Retour ; les MagnaSave pour l'aide-mémoire et les réglages ;
        // Retour (Échap) passe chaque bouton facultatif qui suit les Réglages de VPX (bureau Windows, mode nuit… :
        // le décompte suit NAVIGATION, un bouton de plus n'est plus à ajouter ici à la main).
        'Clavier:ShiftLeft', 'ShiftRight', 'Clavier:Digit1', 'Clavier:Escape', // les quatre essentiels : récapitulatif
        'click:#actions button:nth-child(4)', // « Tout modifier » : les autres boutons, un à un
        'Clavier:ShiftLeft', 'ShiftRight', 'Clavier:Digit1', 'Clavier:Escape', 'Clavier:ControlLeft', 'ControlRight', ...passes,
        // Récapitulatif : le curseur part sur l'aide-mémoire ; Suivant (Maj droite) le mène en cercle jusqu'à Valider
        // (quatre boutons facultatifs : aide-mémoire, réglages, bureau Windows, mode nuit), puis Valider (1) :
        // l'orientation (30/11/2026 : avant les boutons du jeu), puis les boutons du jeu proposés sur ceux de l'interface.
        'ShiftRight', 'ShiftRight', 'ShiftRight', 'ShiftRight', 'Clavier:Digit1',
        // (Valider est maintenant Digit1 : les quatre écrans, les flippers et la diagonale proposés.)
        'Clavier:Digit1', 'Clavier:Digit1', 'Clavier:Digit1', 'Clavier:Digit1', 'Clavier:Digit1', 'Clavier:Digit1',
        'click:.arrange-items li:last-child', // disposition terminée
        'Clavier:Digit1', // boutons du jeu validés : les boutons avancés suivent
        'Clavier:Digit1', // boutons avancés validés tels quels : le lanceur
        'CtrlQ',
      ],
      [],
    );
    assert.ok(output.includes(recorded('interface', 'help', 'ControlLeft')), output);
    assert.ok(output.includes(recorded('interface', 'settings', 'ControlRight')), output);
    // Les MagnaSave du jeu gardent leur touche : le même bouton physique sert au menu et en partie.
    assert.match(output, /Assistant : touches validées \(game\) : .*leftMagna=ControlLeft rightMagna=ControlRight /, output);
  } finally {
    removeTempDir(dir);
  }
});
