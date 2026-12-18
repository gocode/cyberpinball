[English](../manual/games.md) · Français · [Sommaire du manuel](../manuel.md)

## Jeux

### La rubrique

Le médaillon **Jeux** (bêta) de la roue montre une manette entourée d'un casse-briques.
Sa place et son affichage se règlent dans **Menu système > Tables > Roue > Médaillons de la roue**.
Valider ouvre la grille : les tuiles sur le fronton, la fiche du jeu sur le playfield.
Les flippers choisissent, Valider joue, Valider maintenu 1 s (ou un MagnaSave libre) ouvre les réglages du jeu, Retour ramène à la roue.
La dernière tuile est **Ajouter un jeu**.
[Diapason](#diapason), le jeu de rythme intégré, est en tête de liste.

### Catalogue de jeux

Cinq jeux gratuits sont proposés : Pixel Wheels, CaveExpress, Open Surge, Gunroar et Torus Trooper.
Chacun se télécharge chez son auteur (Cyber Pinball n'en héberge aucun), sa taille et son empreinte sont vérifiées avant l'installation, sans droits d'administrateur.
Retour laisse le téléchargement continuer en arrière-plan, Valider maintenu 1 s l'annule ; il figure dans le gestionnaire de téléchargements et peut reprendre.
Les jeux s'installent dans `<racine>\Jeux` et leurs sauvegardes sont conservées.
Un jeu marqué « À mettre à jour » demande à être mis à jour depuis le catalogue.
Six jeux de Feraswheel (itch.io) s'ajoutent au catalogue ; chacun choisit lui-même ses écrans, et les réglages sont posés avant son lancement.
Le catalogue propose aussi des émulateurs d'arcade (MAME) : le jeu se lance avec la manette de la borne, les boutons de Cyber Pinball (Exit maintenu ferme, un bouton met en pause) et l'orientation de l'écran du jeu ; un jeu qui exige un joystick le dit avant de partir (« Joystick requis »).
UnSpike (flippers Stern SPIKE 2) s'installe ici aussi : voir [UnSpike : les flippers Stern SPIKE 2](unspike-les-flippers-stern-spike-2.md).

### Ajouter un jeu déjà installé

**Jeu déjà installé** propose « Parcourir la borne… » (le fichier .exe, choisi à la borne ou au téléphone) ou les raccourcis trouvés sur le bureau.
Tu choisis son **Nom**, son image (« Choisir une image… », sinon l'icône du programme), son **Modèle de commandes** (Course, Plateforme, Tir ou Aucun (manette)) et son **Écran du jeu** (Fronton ou Playfield en portrait).
**Essayer maintenant** le lance, **Ajouter à la borne** le garde.
Le programme n'est ni copié ni désinstallé ; un jeu qui exige les droits d'administrateur est refusé.

### Les boutons

Avant un jeu qui a un modèle de commandes, l'écran « Avant de jouer » dit ce que fait chaque bouton.
**Changer les boutons** : choisis une action, puis appuie sur le bouton voulu (maintiens 1 s pour annuler) ; **Boutons conseillés** revient aux boutons proposés, **Modèle et touches** règle le détail bouton par bouton.
Les boutons de navigation de la borne (Précédent, Suivant, Valider, Retour tels que tu les as réglés) parcourent les menus du jeu, valident et reviennent en arrière.
Les autres actions prennent les boutons libres, Start seulement en dernier recours.
Le jeu reçoit des touches de clavier, sans pilote à installer.

### En jeu

Le jeu s'ouvre sur le fronton ou sur le playfield en portrait, et la musique du Juke-box se tait.
**Exit maintenu 1 s** ferme le jeu (de force après 6 s) et ramène à la roue.
Le front-end affiche les boutons, et le playfield s'assombrit après 30 s sans geste.
Le téléphone propose « Reprendre le jeu » et « Quitter ».
Un téléphone qui demande à se connecter reçoit sa réponse avec Valider (accepter) ou Retour ou Exit (refuser), même en jeu.
La protection des écrans sait qu'un jeu tourne et ne les remet pas en place au milieu.
Gunroar et Torus Trooper gardent leur image 4:3, centrée entre deux bandes noires ; Exit en appui bref les met en pause, et aucun bouton ne les ferme par accident.

### Réglages d'un jeu

Les réglages réunissent **Écran du jeu**, **Commandes**, **Manette de la borne** (Cachée au jeu ou Laissée au jeu), **Place dans la liste** (Valider, puis les flippers) et **Désinstaller** (les sauvegardes restent) ou **Retirer de la liste**.
Un jeu ajouté a aussi son nom, son image et « Changer le programme ».
Diapason n'a que sa place dans la liste et ne se retire pas.

### Diapason

Diapason est un jeu de rythme intégré, sans rien à installer : Valider l'ouvre sur le playfield, le fronton et le DMD, et la musique du Juke-box s'arrête.
Ses menus se parcourent avec les boutons de navigation du front-end ; Retour sur son accueil ramène à la roue.
Les boutons de chaque couloir se choisissent comme dans les autres jeux : dans ses réglages (rubrique Jeux, « Commandes ») ou à l'accueil (« Boutons »), choisis un couloir puis appuie sur le bouton qui doit le jouer ; un bouton déjà pris s'échange, et la piste affiche le nom du bouton choisi.
Un bouton de volume ou du mode nuit peut jouer un couloir ; pendant un morceau, il ne touche plus au son ni au mode nuit.
L'accueil propose **Jouer**, **Décalage du son et de l'image** et **Quitter**.

#### Les morceaux et le jeu

Les notes descendent les cordes tracées sur le playfield jusqu'aux boutons, pendant que le clip ou un visualiseur passe sur le fronton.
Tu joues sur un morceau livré et sur les morceaux du Juke-box présents sur la borne ; un morceau seulement en ligne est grisé avec « Télécharge-le d'abord ».
Chaque morceau est analysé une fois (tempo, temps, partitions des quatre niveaux), puis gardé.
Une note longue se tient jusqu'au bout de son ruban et rapporte des points tant qu'elle est tenue.
Les solos dorés des passages les plus intenses donnent un bonus s'ils sont joués sans faute.
Les frappes Pile et Juste, comme les solos réussis, remplissent la **Résonance** ; pleine, un coup de caisse (ou Lancer, quand le niveau ne s'en sert pas) déclenche l'**Envolée**, 10 secondes de points doublés.

#### Niveaux et rangs

| Niveau | Boutons |
| --- | --- |
| Éveil, Normal | 4 : les flippers et les MagnaSave |
| Difficile | 6 : avec Start et Lancer |
| Virtuose | 6, plus les coups de caisse |

Seul Éveil est ouvert au début.
Finir un morceau au rang Musicien (80 % ou plus) ou mieux ouvre le niveau suivant, annoncé sur l'écran de fin ; un niveau déjà joué reste ouvert.
Les rangs sont Virtuose, Soliste, Musicien, Apprenti et Auditeur.

#### Combos

Crescendo (×2) arrive à 10 notes réussies d'affilée, Fortissimo (×4) à 25, Apothéose (×8) à 50, chacun annoncé en grand sur la piste, le fronton et le DMD avec son jingle, pendant que les bords de la piste s'enflamment.
Toutes les 100 notes sans faute, c'est l'Ovation : le public se lève et acclame.
Un combo rompu vole en éclats (« Combo perdu, retour à ×1 »).
Les boutons de couloir de Diapason suivent ceux que tu as réglés pour les flippers, et le volume du jeu suit celui de la borne (mode nuit compris).

#### Pause et réglages

Exit met en pause (Reprendre, Recommencer, Quitter le morceau) ; Exit maintenu abandonne le morceau.
**Décalage du son et de l'image** règle le **Décalage du son** et le **Décalage de l'image** par pas de 5 ms, et les **Sons de frappe** (Activés ou Coupés).
