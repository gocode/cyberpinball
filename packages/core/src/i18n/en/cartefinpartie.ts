// Catalogue anglais : carte de fin de partie par-dessus VPX (packages/core/src/cartefinpartie.ts, app/src/carte-fin-partie.ts).
// Clé : le texte français tel qu'il est passé à t() ou tn().
export const messages: Record<string, string> = {
  'Partie finie': 'Game over',
  'Ton record !': 'Your best!',
  'Continuer': 'Continue',
  'Défier un joueur': 'Challenge a player',
  'Monde': 'World',
  '{place}+': '{place}+',
  'au-delà du {place}': 'beyond {place}',
  '{place} sur {n}': '{place} of {n}',
  'Flipper gauche': 'Left flipper',
  'Flipper droit': 'Right flipper',
  'Cyber Pinball — Fin de partie': 'Cyber Pinball — Game over',
  'Mode invité : pas de classement': 'Guest mode: no ranking',
  // Une partie qui ne compte pas (app/src/partie-comptee.ts), aussi sur la carte de la ligue
  'Partie à plusieurs : chaque score compte pour son joueur': 'Multiplayer game: each score counts for its player',
};
