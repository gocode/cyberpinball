// Catalogue anglais : réglages en partie (position du DMD, menu de VPX). Clé : le texte français tel qu'il est passé à t() ou tn().
export const messages: Record<string, string> = {
  // packages/core/src/cabinetvolume.ts (volume de la borne, au menu comme en partie)
  Volume: 'Volume',
  'Son coupé': 'Sound muted',
  '{up} ou {mute} pour le rétablir ({percent} %)': '{up} or {mute} to restore it ({percent}%)',
  '{up} pour le rétablir ({percent} %)': '{up} to restore it ({percent}%)',

  // packages/core/src/playfield-volume.ts, dmdplace.ts (Volume des bruits en partie)
  '{previous} / {next} : moins, plus (par 5 %) · {confirm} ou {exit} : fermer le réglage': '{previous} / {next}: lower, raise (5% steps) · {confirm} or {exit}: close the setting',
  'Volume des bruits enregistré pour cette table : il s’applique à la prochaine partie (aucune sortie du plateau dans la configuration).': 'Sound effects volume saved for this table: it applies to the next game (no playfield output in the configuration).',
  'Volume des bruits enregistré pour cette table : il s’applique à la prochaine partie (plateau et fronton jouent sur la même sortie).': 'Sound effects volume saved for this table: it applies to the next game (playfield and backglass play on the same output).',
  'Volume des bruits enregistré pour cette table : au-dessus du volume du lancement ({launch} %), il s’applique à la prochaine partie.': 'Sound effects volume saved for this table: above the launch volume ({launch}%), it applies to the next game (raised as far as it can go now).',
  'Volume des bruits enregistré pour cette table (partie simulée : rien à régler en direct).': 'Sound effects volume saved for this table (simulated game: nothing to adjust live).',
  'Volume de la musique et des voix enregistré pour cette table : il s’applique à la prochaine partie (aucune sortie du backglass dans la configuration).': 'Music and voices volume saved for this table: it applies to the next game (no backglass output in the configuration).',
  'Volume de la musique et des voix enregistré pour cette table : il s’applique à la prochaine partie (plateau et fronton jouent sur la même sortie).': 'Music and voices volume saved for this table: it applies to the next game (playfield and backglass play on the same output).',
  'Volume de la musique et des voix enregistré pour cette table : au-dessus du volume du lancement ({launch} %), il s’applique à la prochaine partie.': 'Music and voices volume saved for this table: above the launch volume ({launch}%), it applies to the next game (raised as far as it can go now).',
  'Volume de la musique et des voix enregistré pour cette table (partie simulée : rien à régler en direct).': 'Music and voices volume saved for this table (simulated game: nothing to adjust live).',
  'Volume de la musique et des voix : réglé en direct, enregistré pour cette table.': 'Music and voices volume: adjusted live, saved for this table.',
  'Volume de la musique et des voix : le .ini de la table n’a pas pu être écrit ({raison}).': 'Music and voices volume: the table .ini could not be written ({raison}).',
  'Volume des bruits : réglé en direct, enregistré pour cette table.': 'Sound effects volume: adjusted live, saved for this table.',
  'Volume des bruits : le .ini de la table n’a pas pu être écrit ({raison}).': 'Sound effects volume: the table .ini could not be written ({raison}).',

  // packages/core/src/output-volumes.ts, app/src/output-volumes.ts, dmdplace.ts (volume de chaque sortie, par table)
  '{pair} · {place}': '{pair} · {place}',
  Sortie: 'Output',
  'Sortie : {name}': 'Output: {name}',
  'Sortie « {name} » enregistrée pour cette table (partie simulée : rien à régler en direct).': '“{name}” output saved for this table (simulated game: nothing to adjust live).',
  'Sortie « {name} » enregistrée pour cette table, mais Windows n’a pas réglé les canaux ({raison}) : elle s’applique à la prochaine partie.': '“{name}” output saved for this table, but Windows did not set the channels ({raison}): it applies to the next game.',
  'Sortie « {name} » : réglée en direct, enregistrée pour cette table.': '“{name}” output: adjusted live, saved for this table.',
  'Sortie « {name} » enregistrée pour cette table : VPX ne joue pas encore sur cette sortie, elle s’applique dès qu’il y joue ou à la prochaine partie.': '“{name}” output saved for this table: VPX is not playing on this output yet, it applies as soon as it does or at the next game.',
  'Sortie « {name} » : le réglage n’a pas pu être enregistré ({raison}).': '“{name}” output: the setting could not be saved ({raison}).',
  'Pour savoir où sonne cette paire, refais le test des canaux dans l’assistant (étape « Son ») : la ligne prendra son nom.': 'To find out where this pair plays, run the channel test again in the setup assistant (“Sound” step): the line will take its name.',

  // packages/core/src/buttons.ts (aide-mémoire de la partie)
  'Position du DMD, menu de VPX': 'DMD position, VPX menu',

  // packages/core/src/dmdplace.ts
  Format: 'Format',
  DMD: 'DMD',
  'Enregistrer pour cette table': 'Save for this table',
  'Revenir à la position générale': 'Back to the general position',
  'Tous les réglages de VPX': 'All VPX settings',
  'Reprendre la partie': 'Resume the game',
  'Cette table suit de nouveau la position générale de la configuration « {name} ».': 'This table follows the general position of the “{name}” configuration again.',
  'Cette table n’a pas de position à elle : elle suit déjà la position générale.': 'This table has no position of its own: it already follows the general position.',
  'Un seul écran branché.': 'Only one screen connected.',
  'DMD masqué : affiche-le d’abord (ligne « DMD »).': 'DMD hidden: show it first (“DMD” line).',
  masqué: 'hidden',
  affiché: 'shown',
  'Abandonner les changements': 'Discard the changes',
  'Continuer le réglage': 'Keep adjusting',
  'DMD sur l’écran {n} : relâche pour l’y laisser.': 'DMD on screen {n}: release to leave it there.',
  '{previous} / {next} : choisir · {confirm} : valider · {exit} : continuer le réglage': '{previous} / {next}: choose · {confirm}: confirm · {exit}: keep adjusting',
  '{previous} / {next} : réduire ou agrandir (maintenir pour aller vite) · {confirm} : valider · {exit} : annuler': '{previous} / {next}: shrink or enlarge (hold to go faster) · {confirm}: confirm · {exit}: cancel',
  '{previous} / {next} : gauche, droite · {up} / {down} : haut, bas (maintenir pour aller vite) · {confirm} : valider · {exit} : annuler':
    '{previous} / {next}: left, right · {up} / {down}: up, down (hold to go faster) · {confirm}: confirm · {exit}: cancel',
  '{previous} / {next} : déplacer (maintenir pour aller vite) · {confirm} : valider · {exit} : annuler': '{previous} / {next}: move (hold to go faster) · {confirm}: confirm · {exit}: cancel',
  '{previous} / {next} : choisir une ligne · {confirm} : l’ouvrir · {exit} : reprendre la partie': '{previous} / {next}: choose a line · {confirm}: open it · {exit}: resume the game',
  'Réglages en partie': 'In-game settings',
  '{table} · configuration « {configuration} »': '{table} · “{configuration}” configuration',
  'Position du DMD · réglée pour cette table': 'DMD position · set for this table',
  'Position du DMD · position générale': 'DMD position · general position',
  'La position du DMD a changé sans être enregistrée.': 'The DMD position changed and hasn’t been saved.',
  'Souris : tire le DMD pour le déplacer, jusque sur un autre écran ; tire un coin pour le redimensionner ; Alt maintenu : sans aimantation.':
    'Mouse: drag the DMD to move it, even onto another screen; drag a corner to resize it; hold Alt: no snapping.',
  'DMD masqué · {width} × {height}': 'DMD hidden · {width} × {height}',
  'DMD · {width} × {height} en {x}, {y}': 'DMD · {width} × {height} at {x}, {y}',

  // app/src/in-game-menu.ts et app/renderer/in-game-menu.html
  'Cyber Pinball — Réglages en partie': 'Cyber Pinball — In-game settings',
  'VPX n’a pas ouvert de fenêtre pour le DMD dans cette partie (DMD éteint ou incrusté dans le plateau) : la place choisie se verra à la prochaine partie.':
    'VPX didn’t open a window for the DMD in this game (DMD off or embedded in the playfield): the chosen position will show in the next game.',
  'VPX n’a encore rien dessiné dans la fenêtre du DMD : la table ne lui envoie aucun DMD (réglage de la table pour le mode bureau, ou table sans DMD). La place choisie s’enregistre et servira dès que la table en enverra un.':
    'VPX hasn’t drawn anything in the DMD window yet: the table sends it no DMD (table set for desktop mode, or a table without a DMD). The chosen position is saved and will be used as soon as the table sends one.',
  'Aucune touche du clavier n’ouvre le menu de VPX : un bouton de la borne a pris F12.': 'No keyboard key opens the VPX menu: a cabinet button took F12.',
  'Enregistré pour cette table dans la configuration « {name} » : elle s’ouvrira ainsi à chaque partie.': 'Saved for this table in the “{name}” configuration: it will open like this in every game.',

  // packages/core/src/menudmd.ts, app/src/menu-dmd.ts (DMD sur la roue, fiche de la table)
  'DMD sur la roue': 'DMD on the wheel',
  'Revenir à la place automatique': 'Back to the automatic position',
  'Cette table reprend la place automatique du DMD sur la roue.': 'This table is back to the automatic DMD position on the wheel.',
  'Cette table suit déjà la place automatique.': 'This table already follows the automatic position.',
  'DMD masqué : affiche-le d’abord (ligne « DMD sur la roue »).': 'DMD hidden: show it first (“DMD on the wheel” line).',
  'DMD masqué sur la roue': 'DMD hidden on the wheel',
  'Enregistré pour cette table : la roue le montre dès maintenant.': 'Saved for this table: the wheel shows it right away.',
  'Rien à garder : c’est la place automatique, la table la suit.': 'Nothing to keep: this is the automatic position, the table follows it.',
  'Cette configuration de la borne n’a pas d’écran du DMD.': 'This cabinet configuration has no DMD screen.',
  'Réglé pour cette table': 'Set for this table',
  'Place automatique': 'Automatic position',
  'Réglages en partie (DMD, affichage…) : appuie sur les deux MagnaSave ensemble.': 'In-game settings (DMD, display…): press both MagnaSave buttons together.',
  'Réglages en partie (DMD, affichage…) : appuie sur {a} et {b} ensemble.': 'In-game settings (DMD, display…): press {a} and {b} together.',
  'Ce réglage ne vaut que pour la roue ; le DMD en partie se règle pendant la partie ({combo}).': 'This setting is for the wheel only; the in-game DMD is set during the game ({combo}).',
  'les deux MagnaSave': 'both MagnaSave buttons',
  'Crédit + Start': 'Credit + Start',
  'Dans le cadre de DMD dessiné sur le média FullDMD de la table.': 'Inside the DMD frame drawn on the table’s FullDMD media.',
  'Bande 4:1 centrée sur l’écran du DMD.': '4:1 strip centred on the DMD screen.',
  'Ne se voit pas maintenant': 'Not visible right now',
  'La place du DMD sur la roue a changé sans être enregistrée.': 'The DMD position on the wheel changed without being saved.',
  '{previous} / {next} : changer de format · {confirm} : valider · {exit} : annuler': '{previous} / {next}: change format · {confirm}: confirm · {exit}: cancel',
  'Ce que la roue montre sur l’écran du DMD pour cette table : les points affichés ou non, et leur place. L’écran du DMD le montre en direct.':
    'What the wheel shows on the DMD screen for this table: dots shown or not, and where. The DMD screen shows it live.',
  'Place automatique, affiché · le DMD en partie se règle à part': 'Automatic position, shown · the in-game DMD is set separately',
  'Masqué pour cette table': 'Hidden for this table',
  'Place réglée pour cette table': 'Position set for this table',
  '« DMD du front-end » est réglé sur « classique » : la roue montre le média DMD de la table, sans points (Menu système > Tables > « Son et mode attente »).':
    '“Menu DMD” is set to “classic”: the wheel shows the table’s DMD media, without dots (System menu > Tables > “Sound and attract mode”).',
  // packages/core/src/dmdplace.ts, app/src/in-game-menu.ts : Vision 3D en partie
  'Recentrer la vue 3D': 'Recenter the 3D view',
  'Intensité de la vue 3D': '3D view intensity',
  'Cette table (Stern Spike) a son propre DMD, que ce menu ne déplace pas pendant la partie : la place choisie s’y appliquera à la prochaine partie.': 'This table (Stern Spike) has its own DMD, which this menu does not move during the game: the place you pick will apply to it in the next game.',
  'Enregistré pour cette table dans la configuration « {name} ». Le DMD de cette table (Stern Spike) ne bouge pas pendant la partie : il prendra cette place à la prochaine partie.': 'Saved for this table in the “{name}” configuration. This table’s DMD (Stern Spike) does not move during the game: it will take this place in the next game.',
  'Intensité de la vue 3D : {v}. Bouge la tête pour juger ; Start pour la suivante.': '3D view intensity: {v}. Move your head to judge; Start for the next one.',
  'Vue 3D recentrée : ta position de jeu est remesurée pendant une seconde, reste en place.': '3D view recentered: your playing position is measured again for one second, stay in place.',
  'Le capteur de la Vision 3D ne répond pas : vois le journal de Cyber Pinball.': 'The 3D vision sensor is not responding: see the Cyber Pinball log.',
  'Vision 3D : aucune tête devant le capteur pour l’instant.': '3D vision: no head in front of the sensor yet.',
  'Vision 3D : le capteur démarre, réessaie dans un instant.': '3D vision: the sensor is starting, try again in a moment.',
};
