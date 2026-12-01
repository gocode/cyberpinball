// Premier écran d'une borne neuve : ce qui suit le choix (voir clavier-reel-outils.ts). Les cas
// sont répartis sur plusieurs fichiers pour que node --test les lance en parallèle.
import { firstScreenTests, ORIENTATION } from './clavier-reel-outils';

firstScreenTests([
  // Touches gardées, orientation (sans sortie audio, le son est sauté), puis le jeu validé sur les touches des
  // encodeurs : le balancier de tilt (T) en fait partie, l'étape « Tilt » suit.
  [['Clavier:Enter', ...ORIENTATION, 'Clavier:Digit1'], 'advancedSummary', 'orientation puis jeu validé sur les encodeurs, les boutons avancés suivent'],
  [['Clavier:Enter', ...ORIENTATION, 'Clavier:Digit1', 'Clavier:Digit1'], 'tilt', 'les boutons avancés validés, l’étape « Tilt » suit'],
  [['ShiftRight', 'Clavier:Digit1'], 'navigation', 'modifier ouvre le relevé de l’interface'],
  [['Clavier:Escape', 'Clavier:Backspace'], 'buttonsChoice', 'Retour arrière au premier bouton revient au premier écran'],
]);
