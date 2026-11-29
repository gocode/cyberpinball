// Catalogue anglais : onglet « Performances » de la Santé de la borne (performances.ts, app/src/performances.ts, health.ts)
// et phrase de l'assistant de premier lancement. Clé : le texte français tel qu'il est passé à t() ou tn().
export const messages: Record<string, string> = {
  // Marches à suivre des autres antivirus
  'Colle le chemin de VPX (bouton « Copier le chemin de VPX » ci-dessous), puis valide.': "Paste the VPX path (\"Copy the VPX path\" button below), then confirm.",
  'Relance une partie de la table : Cyber Pinball mesurera si les à-coups ont disparu.': 'Play the table again: Cyber Pinball will measure whether the stutters are gone.',
  'Ouvre McAfee, puis « Ma protection ».': "Open McAfee, then \"My Protection\".",
  'Choisis « Analyse en temps réel », puis « Fichiers exclus ».': "Choose \"Real-Time Scanning\", then \"Excluded Files\".",
  'Choisis « Ajouter un fichier ».': "Choose \"Add file\".",
  'Avast ou AVG': 'Avast or AVG',
  'Ouvre Avast (ou AVG), puis le bouton ☰ en haut à droite et « Paramètres ».': "Open Avast (or AVG), then the ☰ button at the top right and \"Settings\".",
  'Dans « Général », choisis « Exceptions ».': "In \"General\", choose \"Exceptions\".",
  'Choisis « Ajouter une exception ».': "Choose \"Add exception\".",
  'Ouvre Bitdefender, puis « Protection ».': "Open Bitdefender, then \"Protection\".",
  'Sous « Antivirus », choisis « Ouvrir », puis l’onglet « Paramètres ».': "Under \"Antivirus\", choose \"Open\", then the \"Settings\" tab.",
  'Choisis « Gérer les exceptions », puis « Ajouter une exception ».': "Choose \"Manage exceptions\", then \"Add an exception\".",
  'Ouvre Kaspersky, puis les paramètres (roue dentée).': 'Open Kaspersky, then the settings (gear icon).',
  'Choisis « Paramètres de sécurité », puis « Menaces et exclusions ».': "Choose \"Security settings\", then \"Threats and exclusions\".",
  'Choisis « Gérer les exclusions », puis « Ajouter ».': "Choose \"Manage exclusions\", then \"Add\".",
  'Ouvre ESET, puis « Configuration » et « Configuration avancée » (touche F5).': "Open ESET, then \"Setup\" and \"Advanced setup\" (F5 key).",
  'Choisis « Détection », puis « Exclusions de performance » et « Modifier ».': "Choose \"Detection engine\", then \"Performance exclusions\" and \"Edit\".",
  'Choisis « Ajouter ».': "Choose \"Add\".",
  'Ouvre Malwarebytes, puis « Paramètres ».': "Open Malwarebytes, then \"Settings\".",
  'Choisis « Liste d’autorisation », puis « Ajouter ».': "Choose \"Allow List\", then \"Add\".",
  'Choisis « Autoriser un fichier ou un dossier ».': "Choose \"Allow a file or folder\".",
  'Ouvre le tableau de bord de Sophos (en ligne pour Sophos Home), puis cette borne.': 'Open the Sophos dashboard (online for Sophos Home), then this cabinet.',
  'Choisis « Exceptions », puis « Ajouter une exception » pour un fichier.': "Choose \"Exceptions\", then \"Add exception\" for a file.",
  'un antivirus tiers': 'a third-party antivirus',
  'Ouvre ton antivirus et cherche « Exclusions » ou « Exceptions » dans ses réglages.': "Open your antivirus and look for \"Exclusions\" or \"Exceptions\" in its settings.",
  'Ajoute un fichier à exclure de l’analyse en temps réel.': 'Add a file to exclude from real-time scanning.',
  'Certaines tables peuvent ramer à cause de l’antivirus : Cyber Pinball le mesurera pendant tes parties et te proposera la solution dans Santé de la borne > Performances.':
    'Some tables may lag because of the antivirus: Cyber Pinball will measure it during your games and suggest the fix in Cabinet health > Performance.',
  'Les écrans de {name} changent d’une version à l’autre : cherche « exclusion » ou « exception ». Cyber Pinball ne change jamais les réglages d’un autre antivirus que celui de Windows.':
    "{name} screens change from one version to the next: look for \"exclusion\" or \"exception\". Cyber Pinball never changes the settings of any antivirus other than Windows's own.",

  // Lignes de l'onglet
  '{fps} images/s pour {target}': '{fps} fps out of {target}',
  '{measure} · l’antivirus de Windows analyse ce que compile son script': '{measure} · Windows antivirus scans what its script compiles',
  '{measure} · l’antivirus {name} analyse ce que compile son script': '{measure} · the {name} antivirus scans what its script compiles',
  '{measure} · un antivirus analyse ce que compile son script': '{measure} · an antivirus scans what its script compiles',
  'Marche à suivre pour {name}': 'Steps for {name}',
  'Marche à suivre pour ton antivirus': 'Steps for your antivirus',
  '{measure} · son script occupe VPX pendant les à-coups': '{measure} · its script keeps VPX busy during the stutters',
  '{measure} · le décodage d’une vidéo (PuP-Pack, DMD) bloque l’image': '{measure} · decoding a video (PuP-Pack, DMD) freezes the picture',
  '{measure} · le pilote de la carte graphique bloque l’image': '{measure} · the graphics driver freezes the picture',
  'Fiche technique : carte graphique': 'Tech sheet: graphics card',
  '{measure} · calée sur l’écran {display} à {hz} Hz': '{measure} · held back by display {display} at {hz} Hz',
  'Régler la fréquence de cet écran': 'Set this display’s refresh rate',
  '{measure} · cause non relevée pendant la partie': '{measure} · cause not recorded during the game',
  'Processeur et carte graphique bridés pendant les parties': 'Processor and graphics card throttled during games',
  'Passer en « Performances élevées »': "Switch to \"High performance\"",
  'Mode d’alimentation sans bridage': 'Power mode without throttling',
  'Voir le mode d’alimentation': 'See the power mode',
  'Voir les réglages d’affichage': 'See the display settings',
  'Tables qui ont ramé': 'Tables that lagged',
  'Carte graphique et mémoire': 'Graphics card and memory',
  'Aucune partie mesurée pour l’instant : après chaque partie, Cyber Pinball note si la table a ramé et pourquoi.':
    'No game measured yet: after each game, Cyber Pinball notes whether the table lagged and why.',
  'En cause : {causes}.': 'Cause: {causes}.',
  'l’antivirus de Windows': 'Windows antivirus',
  'un antivirus': 'an antivirus',
  'le script de la table': 'the table script',
  'le pilote de la carte graphique': 'the graphics driver',
  'un écran plus lent': 'a slower display',

  // Étapes des réglages de Windows
  'Dans les réglages de Windows qui s’ouvrent, va dans « Alimentation » (« Alimentation et batterie » sur un portable).':
    "In the Windows settings that open, go to \"Power\" (\"Power & battery\" on a laptop).",
  'À « Mode d’alimentation », choisis « Performances optimales ».': "Under \"Power mode\", choose \"Best performance\".",
  'Sur certains PC, le choix est dans « Paramètres d’alimentation supplémentaires » : coche « Performances élevées ».':
    "On some PCs, the choice is in \"Additional power settings\": select \"High performance\".",
  'Reviens dans Cyber Pinball : la Santé relira le mode au prochain relevé de la fiche technique.':
    'Come back to Cyber Pinball: Health will read the mode again at the next tech sheet reading.',
  'Dans les réglages de Windows qui s’ouvrent, choisis l’écran en haut de la page.': 'In the Windows settings that open, choose the display at the top of the page.',
  'À « Choisir une fréquence d’actualisation », prends la plus haute proposée.': "Under \"Choose a refresh rate\", pick the highest one offered.",
  'Garde les modifications quand Windows le demande.': 'Keep the changes when Windows asks.',
  'Relance une partie : Cyber Pinball mesurera la nouvelle cadence.': 'Play again: Cyber Pinball will measure the new frame rate.',

  // Décomptes
  '{n} à-coup': '{n} stutter',
  '{n} à-coups': '{n} stutters',
  'Aucune table n’a ramé à sa dernière partie ({n} table mesurée).': 'No table lagged in its last game ({n} table measured).',
  'Aucune table n’a ramé à sa dernière partie ({n} tables mesurées).': 'No table lagged in its last game ({n} tables measured).',
  '{n} table a ramé à sa dernière partie.': '{n} table lagged in its last game.',
  '{n} tables ont ramé à leur dernière partie.': '{n} tables lagged in their last game.',

  // Écrans de l'appli
  'Les réglages de Windows': 'Windows settings',
  'Le dossier de VPX': 'The VPX folder',
  'Le presse-papiers': 'The clipboard',
  'Copier le chemin de VPX': 'Copy the VPX path',
  'Chemin de VPX copié : colle-le dans {name}': 'VPX path copied: paste it into {name}',
  'Ouvrir le dossier de VPX': 'Open the VPX folder',
  'Retour aux performances': 'Back to performance',
  'Exclure VPX de {name}': 'Exclude VPX from {name}',
  '{name} analyse ce que compile le script de {table} pendant la partie : l’image s’arrête. Exclure VPX de son analyse supprime ces à-coups.':
    '{name} scans what the {table} script compiles during the game: the picture freezes. Excluding VPX from its scanning removes these stutters.',
  'Ce que tu feras': 'What you will do',
  'Ce qu’il faut exclure': 'What to exclude',
  'VPX n’est pas installé par Cyber Pinball : exclus le programme VPinballX que tu lances.': 'VPX was not installed by Cyber Pinball: exclude the VPinballX program you run.',
  'Flippers : choisir · Start : valider · Exit : revenir': 'Flippers: choose · Start: confirm · Exit: back',
  'Ouvrir le mode d’alimentation de Windows': 'Open the Windows power mode',
  'Ouvrir les réglages d’affichage de Windows': 'Open the Windows display settings',
  'Mode d’alimentation': 'Power mode',
  'Fréquence des écrans': 'Display refresh rate',
  'En mode économique, Windows bride le processeur et la carte graphique : les tables lourdes rament. Cyber Pinball ne change pas ce réglage lui-même : il ouvre la bonne page de Windows.':
    'In power saving mode, Windows throttles the processor and graphics card: heavy tables lag. Cyber Pinball does not change this setting itself: it opens the right Windows page.',
  'Un écran sous sa fréquence la plus haute peut caler toute la partie sur lui. Cyber Pinball ne change pas les réglages d’affichage lui-même : il ouvre la bonne page de Windows.':
    'A display below its highest refresh rate can hold the whole game back to its pace. Cyber Pinball does not change display settings itself: it opens the right Windows page.',
  'Vue d’ensemble': 'Overview',
  'Performances': 'Performance',
};
