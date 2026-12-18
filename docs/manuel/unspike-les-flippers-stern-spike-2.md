[English](../manual/unspike-stern-spike-2-pinball-machines.md) · Français · [Sommaire du manuel](../manuel.md)

## UnSpike : les flippers Stern SPIKE 2

UnSpike est le programme qui fait jouer sur PC la machine d'un flipper Stern SPIKE 2 (JAWS, Guardians of the Galaxy…) avec ses boutons, son DMD, ses LED et ses scores.
C'est un essai : tout ne marche pas forcément en partie.
Cyber Pinball ne fournit ni le programme de Stern ni la carte SD de la table : il t'amène à la page de Stern et reconnaît le fichier reçu.

### Installer et jouer

Sur la fiche d'une table Stern compatible, « Jouer avec UnSpike (SPIKE 2) » (le nom du bouton, de la nouveauté et du parcours) installe UnSpike, te mène à la carte SD sur la page de Stern, puis ajoute à la roue une copie de la table ; ta table d'origine ne change pas.
UnSpike se voit, s'installe et se retire avec les émulateurs (Jeux > « Ajouter un émulateur »).
La page de Stern est expliquée avec ses propres noms (« JAWS Premium » ou « JAWS Limited Edition », pas « JAWS Pro »), au lieu du nom du fichier qu'elle ne montre pas.
Une carte d'une autre édition (JAWS Pro pour la table JAWS 50th Anniversary) est dite clairement, avec celle qu'il faut reprendre, et « Chercher à nouveau » répond toujours à l'écran.
Quand la carte SD reçue n'est pas celle de la table, le parcours nomme le fichier qui vient d'arriver dans Téléchargements, plus une ancienne carte d'une autre table restée là.
Les tables préparées pour UnSpike ou pour spike2-vpx sont reconnues : plus de fausse alerte de ROM PinMAME manquante.
Le diagnostic signale ce qui manque avant de jouer (moteur, inscription, image de la carte SD, `UnSpike.vbs`, VPX 64 bits), et un message le dit au lancement au lieu d'une boîte d'erreur cachée derrière les écrans.
La version « (UnSpike) » et la table d'origine ont des scores séparés.

### Mise en route de la machine Stern

La première partie d'un jeu demande la mise en route de la machine Stern : la langue, la partie gratuite (Free Play) et un volume conseillé ; une machine que tu avais déjà réglée n'est pas touchée.
Elle se fait à la fin de l'installation de la table, sur l'écran du parcours UnSpike, avec ce qui se passe et le temps écoulé ; elle ne tourne jamais pendant que tu es sur la roue, qui ne ralentit donc pas.
Annulée, coupée, ou pour une table installée avant, elle se fait hors partie quand Cyber Pinball est sur le menu et qu'aucune partie ne tourne, au début de ta première partie derrière l'écran de chargement, ou à la demande depuis le parcours.
Si tu lances une table pendant cette préparation, elle s'arrête proprement avant ta partie, ou ta partie la reprend si c'est le même jeu.
Ces réglages se changent aux flippers dans l'onglet « Machine » des réglages de la table, avec retour aux réglages de Stern.
« Volume de la table » et « Volume de la musique et des voix » agissent aussi sur le son du jeu Stern.
Le journal donne la durée de chaque étape du démarrage (VPX, rattachement du jeu Stern, lecture des contacts, boutons rendus) : utile pour signaler un chargement lent.

### Pendant la partie

La fenêtre du jeu Stern s'ouvre sur l'écran du DMD (à défaut le fronton, et sur une borne à un seul écran en petit, loin des flippers), sans le guide en anglais ; déplacée par toi, elle reste où tu l'as mise.
« Placer la fenêtre du jeu Stern » (fiche de la table ou Émulateurs) l'active si tu avais repris ton propre UnSpike.
L'écran de chargement reste animé, sur le plateau, jusqu'à ce que la machine accepte les boutons ; un Start appuyé avant est ignoré, et aucune bille ne part plus toute seule au démarrage.
Sur une borne sans bouton Lockbar réglé, le MagnaSave gauche fait l'action de la Lockbar, et l'aide de la partie le dit.
Tes bandes de LED réagissent au jeu de la machine (bobines, contacts, flippers) avec les effets de Cyber Pinball ; tes autres toys (contacteurs, moteurs) gardent ta configuration DOF, et le journal dit combien d'événements avaient un effet.
L'écran du DMD ne scintille plus : le relevé du score copie la fenêtre du jeu Stern sans lui envoyer de message de peinture, et saute l'image quand une autre fenêtre la recouvre.

### Les scores

Une table SPIKE 2 n'enregistre ses records que par le menu opérateur de la machine : le score de chaque partie n'y est pas.
Cyber Pinball lit donc le score sur l'image de l'écran du jeu (copie de la fenêtre en mémoire, reconnaissance de texte de Windows, rien d'affiché) et le range sur la fiche comme pour les autres tables.
La lecture se fait sur les seuls cadres de score en bas de l'écran (un cadre par joueur), découpés, agrandis et nettoyés (bordures, virgules et décor effacés) ; les écrans d'attente ne donnent rien.
Au moindre doute (plusieurs scores à l'écran, score qui baisse, lecture instable, plusieurs joueurs), aucun score n'est gardé et une ligne du journal le dit.
Un score entré au tableau des records de la machine (Grand Champion et 4 meilleurs) arrive aussi au tableau des scores de la fiche, avec ses initiales ; les records posés d'origine et les champions de mode ne comptent pas.
Pendant une partie, le journal note les fichiers de la machine qui changent (nom, taille, heure), sans rien y écrire, et garde une copie du contenu des petits fichiers du dossier `dump` dès qu'ils ne sont plus vides, pour trouver où la machine laisse le score.
Quelques images de diagnostic (celles que la reconnaissance a reçues, avec ce qu'elle a lu) sont gardées dans `tmp\unspike-dmd` des données.
