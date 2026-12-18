[English](../manual/setup-wizard-and-configuration-menu.md) · Français · [Sommaire du manuel](../manuel.md)

## Assistant et menu de configuration

L'assistant (`app/src/wizard.ts`, écrans `app/renderer/screen.*`) enchaîne au premier démarrage, ou par « Assistant complet », dans un ordre pensé pour que tu puisses te déplacer avant de choisir quoi que ce soit : **boutons de l'interface** (de quoi te déplacer et valider), **écrans et rôles** (playfield, backglass, DMD, topper), **orientation et taille du playfield** (bord des flippers, retournement de l'écran dans Windows si VPX en a besoin, diagonale), **son** (sorties audio, test des haut-parleurs ; il connaît l'écran du backglass), **boutons du jeu** puis **boutons avancés** (Crédit 2 à 4, Fire, règles, debug, mode nuit), **lanceur analogique** (plunger à capteur, accéléromètre), **nudge et tilt** (balancier de la borne ou balancier simulé par VPX), **disposition des écrans** (zones), puis le récapitulatif et l'écriture de `cabinet.json` et de `VPinballX.ini`.
Une fois l'orientation choisie, toutes les étapes suivantes (boutons du jeu, lanceur, tilt…) s'affichent dans cette orientation sur chaque écran, même sur une borne neuve où rien n'était encore enregistré.
La liste des étapes, ce que chacune décide et ses clés sont dans [packages/core/src/wizardsteps.ts](../../packages/core/src/wizardsteps.ts) (`WIZARD_PHASES`, `WIZARD_STEPS`), testés dans [wizardsteps.test.ts](../../packages/core/src/test/wizardsteps.test.ts).

**Retour** : le bouton Retour de la borne pilote toutes les étapes, sans clavier ni souris, et recule d'une étape dans cet ordre (du premier écran aux boutons de l'interface, de l'orientation au dernier écran affecté, du son à l'orientation, des boutons du jeu au son ou, sans sortie audio à régler, à l'orientation, de la disposition au tilt).
Il ne quitte plus l'assistant sans confirmation ; le maintenir 2 secondes reste le geste pour sortir, avec confirmation (voir plus bas).
« Recommencer » et « Aucun écran » se choisissent dans la liste (Suivant, puis Valider) ou d'un clic.
Les consignes disent le vrai nom de tes boutons (Précédent, Suivant, Valider, Retour), jamais « bouton 7 » : le nom seul pour un bouton de joystick, le nom et la touche pour un clavier.

**Étapes facultatives** : le lanceur analogique, le nudge et tilt, la disposition et le son proposent « Passer cette étape (je la ferai plus tard) ».
Chacune dit à quoi elle sert, ce qui se passe si on la passe et où la refaire (Menu système > Ma borne > Configuration de la borne) ; les étapes obligatoires disent pourquoi elles ne se passent pas.

**Action en cours** : quand tu valides une action qui prend du temps (enregistrer la configuration, ouvrir le front-end, sauvegarder les données de la borne…), un petit anneau tourne sur la ligne validée, ou une pastille discrète apparaît en bas à droite.
Une deuxième validation est ignorée tant que l'action n'est pas finie, et tu peux continuer à naviguer.

**Frise des étapes** : en haut de chaque écran, entre la marque et « Quitter sans enregistrer », une pastille numérotée par étape de l'assistant complet (boutons de l'interface, écrans, orientation, son, boutons du jeu, boutons avancés, lanceur, nudge et tilt, disposition, récapitulatif) ([app/src/wizard-progress.ts](../../app/src/wizard-progress.ts)).
Les étapes faites et à venir ne montrent que leur numéro ; celle en cours, en vert, porte son nom et où l'on en est : « Boutons de l'interface · Bouton 1 sur 4 », « Boutons de l'interface · Bouton facultatif 2 sur 4 », « Écrans · Rôle 2 sur 4 », « Son · Sortie 1 sur 3 », « Son · Haut-parleurs 1 sur 3 ».
Une étape refaite seule n'a qu'une pastille, à son nom ; l'écran de fin n'en a pas.

**Au clavier et à la souris** : chaque étape a ses commandes à l'écran, cliquables, avec sous chacune les touches qui font la même chose ([app/src/wizard-controls.ts](../../app/src/wizard-controls.ts)) : « Revenir » (Retour arrière), les deux choix des flippers (et des flèches), l'action qui fait avancer, en évidence (Start ou Entrée), et la réponse d'Exit (Échap) quand l'étape en a une.
Par exemple « ◀ Tourner », « Tourner ▶ » et « Valider » au bord des flippers ; « − Moins », « Plus + » et « Valider » à la diagonale ; « ◀ Écran précédent », « Écran suivant ▶ », « Valider » (ou « Ouvrir l'éditeur ») et « Aucun écran » pour chaque rôle ; « Dans le fronton », « Sur le plateau », « Les deux » et « Aucun » pour chaque sortie du son ; « Plateau, près de vous », « Plateau, côté fronton », « Dans le fronton » et « Rien entendu » au test des haut-parleurs ; « Enregistrer » et « Recommencer » au récapitulatif ; « Continuer vers les tables » à la fin.
Au récapitulatif et à la confirmation d'une orientation d'écran, Précédent et Suivant choisissent un bouton d'action du bas de l'écran (Revenir, Enregistrer, Recommencer ; Garder cette orientation, Revenir à l'orientation d'origine) et Valider presse celui qui est choisi.
« Recommencer » se choisit donc aux flippers, plus seulement à la souris ; sans toucher au curseur, Valider fait ce qu'il faisait.
Les étapes « Lanceur » et « Nudge et tilt » ont « Revenir » en plus de leurs propres lignes, cliquables elles aussi.
Un clic passe par le même traitement que l'appui du bouton de la borne, sous un code qu'aucun clavier ni joystick ne peut envoyer : il fait exactement la même chose.
Toute la première configuration se fait ainsi depuis un PC, en bureau à distance compris ; seul le relevé des boutons demande d'appuyer sur les vrais boutons de la borne.

**Menu système (Exit, Tab ou ⚙) > « Ma borne » > « Configuration de la borne »** regroupe tout ce qui règle la borne, en six lignes : « Boutons », « Écrans », « Son de la borne », « Langue / Language », « Configurations de la borne » et « Assistant complet ».
« Boutons » et « Écrans » s'ouvrent sur leurs étapes, et leur « Retour » ramène à la configuration ; une étape qui attend l'utilisateur met sa pastille rouge sur sa ligne.
Chaque étape s'y refait seule et revient à l'écran des tables, enregistrée ou non :

| Entrée | Option | Ce qui est refait | Clés de `VPinballX.ini` écrites |
| --- | --- | --- | --- |
| Boutons > Boutons du jeu | `--boutons` | relevé des boutons du jeu, puis des boutons avancés | `[Input]` |
| Boutons > Boutons de l'interface | `--interface` | relevé des boutons qui pilotent Cyber Pinball et essai | aucune |
| Boutons > Essai et noms des boutons | | une case par entrée de la carte (elle s'allume à chaque appui et compte les appuis) ; nom de chaque bouton (voir [Boutons de la borne](boutons-de-la-borne.md#boutons-de-la-borne)) ; hors de l'assistant d'installation | aucune |
| Boutons > Lanceur analogique | `--lanceur` | détection du lanceur à capteur, sens, zone morte, vitesse, accéléromètre, essai | `[Input]` des capteurs |
| Boutons > Nudge et tilt | `--tilt` | balancier de la borne ou balancier simulé par VPX, angle du contact, accéléromètre et force du nudge, essai au nudge | `[Player] SimulatedPlumb`, `PlumbThresholdAngle`, `[Input] Mapping.Nudge0.X` et `.Y` |
| Boutons > Rétablir les boutons d'avant | | seulement après une remise aux touches par défaut : le relevé remplacé, remis | `[Input]` |
| Boutons > Touches par défaut des encodeurs | | après confirmation, les deux jeux de boutons aux touches des encodeurs, sans assistant ; grisée sur une borne aux boutons de joystick (voir [Boutons de la borne](boutons-de-la-borne.md#boutons-de-la-borne)) | `[Input]` |
| Écrans > Écrans et rôles | `--ecrans` | l'écran de chaque rôle ; bord des flippers et diagonale seulement si le playfield change d'écran | fenêtres de VPX et cadrage |
| Écrans > Orientation et taille du playfield | `--playfield` | bord des flippers, retournement de l'écran, diagonale | fenêtres de VPX et cadrage |
| Écrans > Disposition des écrans | `--disposition` | zone de chaque rôle sur son écran | fenêtres de VPX et cadrage |
| Écrans > Écran du DMD | | FullDMD ou DMD seul, sur une borne qui a un écran de DMD (aussi dans Ma borne > DMD et LED) | |
| Son de la borne | `--son` | sorties du fronton et du plateau, test des haut-parleurs | `SoundDevice`, `SoundDeviceBG`, `Sound3D` |
| Langue / Language | | la langue de l'interface (voir [Langue de l'interface](langue-de-l-interface.md#langue-de-linterface)) | |
| Configurations de la borne | | choix, renommage, corbeille, nouvelle configuration | |
| Assistant complet | | toutes les étapes à la suite | toutes les clés gérées |

Une étape seule part du modèle enregistré (rôles, écrans, bord des flippers), ne change que ses champs de `cabinet.json` (`stepCabinet`) et n'écrit que ses clés de `VPinballX.ini` (option `only` de la synchronisation), même changées à la main ; les autres restent telles quelles jusqu'à la synchronisation suivante du front-end.
Le récapitulatif ne montre que ces clés ; Exit y recommence l'étape, Retour arrière revient à la dernière question.
Fenêtres et cadrage : `[Player] Playfield*`, `[Backglass]`, `[ScoreView]`, `[Topper]`, `BGSet`, `ScreenWidth`, `ScreenHeight`, `CabinetAutofitMode`.

**Quitter sans enregistrer, à toute étape** (éditeur de disposition, compte à rebours du retournement et récapitulatif compris) : la question « Quitter sans enregistrer ? » s'ouvre par

- le bouton **« Quitter sans enregistrer »**, toujours affiché en haut à droite de chaque écran (cliquable aussi dans l'éditeur de disposition).
  **Il dit dessous le geste qui marche à cette étape** (`quitGestures`) : « Exit (Échap) maintenu 2 s », « Toute touche maintenue 3 s » pendant le relevé ; jusqu'à la 0.1.11-essai.43, ce geste n'était écrit que dans le sous-menu « Configuration de la borne », et personne ne le connaissait ;
- **Ctrl+Q** d'un clavier ; Ctrl+Q de nouveau répond oui ;
- **Échap ou Exit maintenu 2 s** (le bouton affiche « Maintenu : quitter sans enregistrer ? dans 1 s ») ;
- **pendant le relevé des boutons, n'importe quelle touche maintenue 3 s**, qui n'est pas relevée.
  À ce moment, on ne sait pas encore quelle touche est Exit : c'est le seul geste qui marche avec n'importe quel encodeur.
  Pour qu'il ne gêne pas le relevé, un bouton est relevé **au relâchement** : un appui sur un bouton de borne dure bien moins d'une seconde, la différence ne se voit pas, et une touche tenue n'est jamais relevée (rien à défaire).
  Hors du relevé, seuls Échap et Exit maintenus ouvrent la question : les flippers maintenus gardent leur effet (accélérer un réglage de l'éditeur) ;
- **Exit (ou Retour arrière) à la première question** d'une étape, quand il n'y a rien avant : le playfield de l'assistant complet, le bord des flippers de l'orientation seule, la première sortie du son seul, l'éditeur de la disposition seule.

La question dit ce qui serait perdu (« Boutons : Flipper gauche sur A », « DMD : … », « Flippers à gauche de l'image », « Son… », « Écran du playfield : remis dans son orientation d'origine », ou « Rien n'a été changé ») et où l'on va.
Qui veut quitter est souvent bloqué : en bas de la question, discret, un petit QR code mène aux tutoriels vidéo pas à pas (« Bloqué ? Les tutoriels vidéo, pas à pas », avec leur adresse courte), à viser au téléphone le temps de répondre (voir « Nous suivre » dans [Retours et propositions](retours-et-propositions.md#retours-et-propositions)).
**Start (ou Entrée) : oui** · **Exit, Échap ou Retour arrière : non** · le même geste encore (une touche maintenue de nouveau) : oui · sans réponse en 20 s, l'assistant reprend.
Pendant le relevé, le Start et l'Exit déjà relevés répondent aussi.
Oui : rien n'est écrit, ni `cabinet.json` ni `VPinballX.ini` ; une orientation d'écran non confirmée est remise ; retour à l'écran des tables, ou, au premier démarrage sans modèle (le front-end ne peut pas s'ouvrir), fermeture de Cyber Pinball annoncée à l'écran (« l'assistant reprendra au prochain démarrage »).
Un test fixe l'invariant : la question passe avant toute étape dans `handleKey`, la souris avant toute autre action, chaque état envoyé aux écrans porte le bouton, et rien n'est écrit hors des deux fonctions d'enregistrement.

**« Placer librement… »** : à l'étape des écrans, après les écrans entiers et les emplacements tout faits (bas du backglass en 4:1 ou 16:9, incrustation dans le playfield), le backglass, le DMD et le topper proposent « Placer librement… ».
Start ouvre l'éditeur de disposition sur ce rôle, posé sur son écran enregistré (sinon un écran libre, sinon celui du backglass), le curseur sur la ligne « Zone » ; « Revenir à l'assistant » garde la place choisie et passe au rôle suivant, Exit revient à la question telle qu'elle était.

**Type du DMD : jamais deviné d'après la forme.**
Le type choisi (DMD seul ou FullDMD) n'est plus jamais recalculé d'après la forme de la zone : un DMD placé librement en 1280x481 sur un écran 1280x720 restait DMD jusqu'à 480 lignes puis basculait en FullDMD ; il reste un DMD, quelle que soit la taille donnée à sa zone dans l'assistant ou dans Disposition des écrans.
Un DMD placé librement dans une partie d'écran, sans que son type soit connu, fait demander « FullDMD ou DMD seul ? » pour cette place.
Dans Configuration de la borne > Écran du DMD, « C'est un DMD seul » garde la zone placée à la main au lieu de la remplacer par une bande 4:1 ; une zone seule sur un écran large, sans type choisi, est signalée « À vérifier » quelle que soit sa forme.


Un écran auquel tu ne donnes aucun rôle peut rester à Windows : le bureau, tes fenêtres et la barre des tâches y restent, même pendant une partie.
L'assistant te pose la question quand un écran reste sans rôle, et le choix se change à tout moment, sans refaire l'assistant ni relancer : Menu système > Ma borne > Configuration de la borne > Écrans > « Écrans sans rôle ».
Sans choix de ta part, ces écrans restent noirs.
« Écrans et rôles » demande la diagonale du playfield quand sa taille est inconnue, même sans changer d'écran (certaines télés annoncent une fausse taille) ; l'avertissement « taille de l'écran inconnue » donne le chemin exact du menu où la saisir.
Le message « Bureau Windows tourné par Cyber Pinball » ne revient plus après un passage dans l'assistant : l'orientation de jeu choisie est conservée et l'orientation de Windows ne change plus.
