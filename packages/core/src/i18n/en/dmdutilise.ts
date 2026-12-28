// Catalogue anglais : fiche « quel DMD utilise cette table » (packages/core/src/dmd-utilise.ts).
// Clé : le texte français tel qu'il est passé à t().
export const messages: Record<string, string> = {
  // Profils [DMD]
  'Legacy': 'Legacy',
  'plasma néon orange': 'orange neon plasma',
  'LED rouge': 'red LED',
  'LED verte': 'green LED',
  'LED jaune': 'yellow LED',
  'plasma neutre': 'neutral plasma',
  'LED neutre': 'neutral LED',
  // Profils [Alpha]
  'plasma néon': 'neon plasma',
  'VFD bleu': 'blue VFD',
  'VFD vert': 'green VFD',
  // Constats
  'Le DMD de VPX est coupé : {file} contient ScoreViewOutput = 0, et ce n’est pas Cyber Pinball qui l’y a mis.':
    'The VPX DMD is turned off: {file} contains ScoreViewOutput = 0, and Cyber Pinball did not put it there.',
  'Retirer ScoreViewOutput de {file}': 'Remove ScoreViewOutput from {file}',
  'La fenêtre du DMD de VPX est placée hors de tes écrans ({file} : x {x}, y {y}, {w} × {h}) : tu ne peux pas la voir.':
    'The VPX DMD window is placed outside your screens ({file}: x {x}, y {y}, {w} × {h}): you cannot see it.',
  'Retirer la place de la fenêtre de {file}': 'Remove the window position from {file}',
  'Le .ini de la table règle lui-même {keys} dans [ScoreView] : Cyber Pinball ne l’a pas écrit, et cela passe avant la place choisie pour le DMD dans les réglages.':
    'The table’s .ini sets {keys} in [ScoreView] itself: Cyber Pinball did not write it, and it takes priority over the position chosen for the DMD in the settings.',
  'Retirer {keys} du .ini de la table': 'Remove {keys} from the table’s .ini',
  'Les points du DMD ({where}) sont presque invisibles : {key} vaut {value} dans {file}.':
    'The DMD dots ({where}) are almost invisible: {key} is {value} in {file}.',
  'Retirer {key} de {file}': 'Remove {key} from {file}',
  'La fenêtre DMD de PinMAME ({rom}) est enregistrée hors de tes écrans (x {x}, y {y}) : elle s’ouvre là où tu ne la vois pas.':
    'The PinMAME DMD window ({rom}) is saved outside your screens (x {x}, y {y}): it opens where you cannot see it.',
  'Ramener la fenêtre DMD de {rom} dans le coin du bureau': 'Bring the {rom} DMD window back to the corner of the desktop',
  'PinMAME garde sa propre fenêtre DMD ({rom}) en plus de celle de VPX : le DMD peut se voir deux fois. À confirmer en partie.':
    'PinMAME keeps its own DMD window ({rom}) on top of VPX’s: the DMD may show twice. To be confirmed in a real game.',
  'Fermer la fenêtre DMD de PinMAME pour {rom}': 'Close the PinMAME DMD window for {rom}',
  '{file} demande au B2S de cacher son DMD (B2SHideB2SDMD) : celui du fronton ne s’affiche pas.':
    '{file} asks B2S to hide its DMD (B2SHideB2SDMD): the backglass one is not shown.',
  'Retirer B2SHideB2SDMD de {file}': 'Remove B2SHideB2SDMD from {file}',
  '{file} demande au B2S de laisser le DMD de PinMAME visible (B2SHideDMD = false) : il peut se voir en double, avec celui de VPX.':
    '{file} asks B2S to leave the PinMAME DMD visible (B2SHideDMD = false): it may show twice, along with VPX’s.',
  'Retirer B2SHideDMD de {file}': 'Remove B2SHideDMD from {file}',
  'B2STableSettings.xml demande {tag} = {value} pour {element} ; le plugin B2S de VPX ne lit pas ce fichier, seul un B2S Server classique le suit.':
    'B2STableSettings.xml asks for {tag} = {value} for {element}; VPX’s B2S plugin does not read this file, only a classic B2S Server follows it.',
  'Mettre {tag} à {value} dans B2STableSettings.xml': 'Set {tag} to {value} in B2STableSettings.xml',
  'La table garde son DMD dans le décor du bureau ({options}) : il ne s’affiche pas sur ton écran de DMD.':
    'The table keeps its DMD in the desktop scenery ({options}): it does not show on your DMD screen.',
  'Régler {options}': 'Set {options}',
  // Réparations (dmd-reparation.ts)
  'Cette réparation ne vise pas un réglage connu : rien n’est écrit.': 'This repair does not target a known setting: nothing is written.',
  '{file} a changé depuis l’analyse : refais l’analyse de la table avant de réparer.': '{file} has changed since the analysis: analyse the table again before repairing.',
  'Déjà en ordre : rien à changer.': 'Already in order: nothing to change.',
  'Écriture impossible ({detail}) : tout est remis comme avant.': 'Cannot write ({detail}): everything is put back as it was.',
  'Réparé : {label}.': 'Repaired: {label}.',
  'Écrit, mais la relecture ne donne pas ce qui était attendu : {label}.': 'Written, but reading it back does not give what was expected: {label}.',
};
