// Premier écran d'une borne neuve : Start ou Entrée valident (voir clavier-reel-outils.ts).
// Les cas sont répartis sur plusieurs fichiers pour que node --test les lance en parallèle.
import { firstScreenTests } from './clavier-reel-outils';

firstScreenTests([
  [['Clavier:Enter'], 'assign', 'Entrée garde les touches, l’orientation suit'],
  [['Clavier:Digit1'], 'assign', 'Start garde les touches, l’orientation suit'],
]);
