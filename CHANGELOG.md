[English](CHANGELOG.en.md) · Français

# Nouveautés de Cyber Pinball

Une section par version, `## <version>` puis une ligne `- ` par point : `npm run publier` en tire
les nouveautés du flux de mise à jour, affichées sur la borne avant l'installation, et de la
release GitHub. Des phrases courtes, pour l'utilisateur de la borne. Chaque section a sa
traduction, point par point, dans [CHANGELOG.en.md](CHANGELOG.en.md) (vérifié par `npm test`) ;
le flux de mise à jour et la release GitHub reprennent les deux langues (la borne affiche celle de
son interface).

Dans une section, chaque version d'essai a son titre `### <version>-essai.<n> · <jour>`, la plus
récente d'abord, posé par la publication. La borne les montre une par une (Mise à jour de Cyber
Pinball, « Journal des versions »).

## 0.3.1

### 0.3.1-essai.110 · 2026-12-31

- Les volumes du son d'une table (table, musique, bruits, ROM, PuP-Pack, sorties) suivent maintenant l'oreille : 0 % est un vrai silence, 50 % s'entend environ moitié moins fort, et 200 % du PuP-Pack ou de la ROM environ deux fois plus fort (quatre fois l'amplitude, contre deux avant). Ce que tu avais déjà réglé garde son volume : seul le pourcentage affiché change (un PuP-Pack à 50 % s'affiche 71 %).
- Un PuP-Pack ou une ROM au-dessus de 141 %, la limite de VPX, garde son volume d'une partie à l'autre, et un volume bas des bruits ou de la musique n'est plus arrondi au lancement suivant quand le plateau et le fronton ont chacun leur sortie.
- Le journal de VPX dit maintenant quelles sources de son jouent dans une partie (PuP-Pack, ROM, AltSound, autres) et à quel niveau : un son qu'un réglage ne baisse pas se retrouve dans le rapport.
- La ligne « Amplification de la ROM » du réglage du son ne disparaît plus après la première ouverture, pour une table dont le script est dans un fichier .vbs et illisible dans le .vpx.

### 0.3.1-essai.107 · 2026-12-31

- VPX corrigé, série 36 : les tables DCS de 1994 et après (Medieval Madness, Cirqus Voltaire…) ne grésillent plus sur les sons très forts, comme la destruction du château. L'accélération du son reprend désormais la saturation de la carte son d'origine (correctif de PinMAME).

### 0.3.1-essai.103 · 2026-12-29

- UnSpike (SPIKE 2) : la fenêtre du jeu Stern que tu déplaces sur un autre écran que le DMD (le fronton, par exemple) y reste aux parties suivantes ; elle n'est plus remise sur l'écran du DMD à chaque partie.
- UnSpike (SPIKE 2) : "Position du DMD", au menu des deux MagnaSave, déplace maintenant la fenêtre du jeu Stern pendant la partie. Enregistrée, sa place est reprise pour cette table à chaque partie. Posée sur le plateau en plein écran, elle est réduite au centre pour ne pas cacher la table.
- UnSpike (SPIKE 2) : le score de la partie se lit aussi quand la fenêtre du jeu Stern est sur l'écran principal de Windows ; des fenêtres invisibles de Windows ("Démarrer", "Rechercher") la faisaient passer pour recouverte.

### 0.3.1-essai.102 · 2026-12-29

- Tables Gottlieb System 3 : les crédits sont de nouveau pris. Une machine neuve sans mémoire gardait tous ses réglages à zéro, monnayeur compris : tes pièces tombaient et "CREDITS 0" ne bougeait pas. Cyber Pinball charge maintenant les réglages d'usine avant la première partie, et répare de lui-même les tables déjà touchées. Tu n'as rien à faire.
- Musique des ROM Gottlieb System 3 : elle avait été enregistrée sans pouvoir lancer de partie. Elle est refaite une fois, avec la musique du jeu.

### 0.3.1-essai.101 · 2026-12-29

- ROM incomplète : quand le zip d'une ROM n'a pas un fichier que PinMAME cherche (par exemple `acd_170hc.bin`) et que VPX plante ensuite, l'écran d'échec, le journal et le diagnostic disent "ROM incomplète : <fichier> manque dans <rom>.zip, remplace-le par un zip complet de cette révision", au lieu d'accuser le PuP-Pack.
- 3D stéréo : un `VPinballX.ini` ou un .ini de table qui a `Stereo3D` allumé n'affiche plus la table en deux bandeaux. Sans lunettes 3D choisies, Cyber Pinball met la 3D stéréo à 0 pour la partie, sans modifier les fichiers, et le diagnostic signale ce réglage.

### 0.3.1-essai.100 · 2026-12-29

- Quand Windows perd la carte graphique pendant une partie, l'écran d'arrêt le dit en clair et propose quoi essayer, au lieu d'un simple code d'erreur.
- Le conseil de mise à jour du pilote graphique tient compte de toutes tes cartes : avec une GeForce GTX 750, 900 ou 10, il indique la série NVIDIA 580, la dernière qui les gère.
- Cyber Pup : l'écran de chargement reste jusqu'à ce que les écrans du PuP-Pack soient ouverts. Le plateau ne montre plus quelques secondes la table à moitié allumée avant les vidéos du pack (Masters of the Universe).
- Cyber Pup : la sortie du plateau des bruits mécaniques du pack est trouvée au démarrage, plus au premier son, qui retenait la table une vingtaine de millisecondes.
- Le journal de la borne compare désormais chaque partie à la dernière partie de la même table sous l'autre VPX (10.9 d'essai ou 10.8.1) : au niveau, ou en retrait avec les écarts (images par seconde, images en retard, à-coups). Le pilote NVIDIA est aussi reconnu quand VPX 10.9 l'attend pendant un à-coup.

### 0.3.1-essai.99 · 2026-12-29

- Table dont le score n'est dessiné que par son PuP-Pack (Die Hard Trilogy) : quand le pack manque, la fiche de la table dit qu'il n'y aura pas non plus de score, et plus seulement pas de vidéos.
- Deux écrans du même nom : la fenêtre du DMD que VPX avait ouverte, réduite, sur le plus petit reprend sa taille en revenant sur l'écran du DMD.
- DOF : une table originale dont le script évoque PinMAME sans nommer de ROM retrouve ses effets (contacteurs, LED) au lieu de rester muette.
- Médias des jeux : le demi-tour du plateau et de la vidéo de chargement devient une rotation de 0, 90, 180 ou 270° (un quart de tour de plus à chaque appui, aperçu tourné comme le front-end l'affichera). Il remet droit un écran de chargement dessiné de côté dans un fichier en portrait, comme ceux de PinUP Popper. L'ancien réglage « demi-tour » est relu comme 180°.

### 0.3.1-essai.98 · 2026-12-28

- Reprise d'une installation : si tu avais donné à une table une autre ROM que celle de son script, par un alias de VPinMAME, la table arrive avec cette ROM, même quand les deux sont présentes. Ses records, ses réglages, ses couleurs et ses sons sont ceux de la ROM que tu jouais.
- Le plan de reprise signale une table à laquelle l'installation et le script ne donnent pas la même ROM.
- Nouveau dans Gérer la table : ROM de la table. Choisis n'importe quelle ROM de ta bibliothèque, et la table la charge à la place de celle de son script ; tu reviens à la ROM du script quand tu veux.
- Le diagnostic ne propose plus de retirer un alias de ROM repris de ton installation ou choisi par toi.

### 0.3.1-essai.97 · 2026-12-28

- Table UnSpike : si Cyber Pinball est coupé pendant la préparation de la copie, la copie inachevée n'apparaît plus dans la roue.

### 0.3.1-essai.96 · 2026-12-28

- Les réglages d'un PuP-Pack se gardent par mode de jeu (VR, écrans) : seuls les petits fichiers de réglage sont mis de côté, jamais les vidéos, et ceux du mode de la partie sont remis tout seuls au lancement. Le premier réglage d'un mode est pris tel quel ; ce que tu règles dans un mode ne change que ce mode.
- Dans « Options du PuP-Pack », tu vois et tu changes l'option retenue pour la VR et celle pour les écrans.
- Dans un groupe de versions, une version peut devenir celle de la VR : une partie dans le casque lance celle-là, sans choix on garde la version de la roue.
- Sur la fiche, « Autres façons de jouer » passe de la VR aux écrans et retour, sans descendre dans le Menu système.
- Un dossier PupVideos en lien (jonction vers PupVideos_2D et PupVideos_VR) est maintenant vu par le diagnostic et par les options du PuP-Pack ; installer une option n'écrit que dans la copie visée et ne casse pas le lien. « Reprendre mes copies VR et écrans » garde les réglages de chaque copie sans rien toucher à tes dossiers.

### 0.3.1-essai.95 · 2026-12-28

- Table surprise : quand le tirage tombe sur une table Pinball FX ou Pinball M, le choix du nombre de joueurs (1 joueur, 2, 3 ou 4) s'ouvre avant le lancement. Retour le ferme et rend la main sans lancer de table ni refaire de tirage. Merci à lechable472-cloud pour l'idée, le code et l'essai sur sa borne.
- Table surprise : Pinball M peut désormais sortir au tirage quand son jeu est installé. Exclusions, collection, mode invité et contrôle parental valent pour toutes les tables, et la table est revérifiée juste avant le lancement.

### 0.3.1-essai.94 · 2026-12-28

- DMD réel : avec la version d'essai de VPX 10.9, le front-end affiche de nouveau son image sur le DMD, et VPX lui envoie celle des parties.
- Santé : un PIN2DMD que VPX 10.9 sait piloter seul n'est plus signalé comme un problème.

### 0.3.1-essai.93 · 2026-12-28

- Une partie jouée jusqu'au bout compte toujours, avec son score, même si VPX s'arrête mal en se fermant. Elle était perdue jusque-là. Quand VPX se ferme juste avec un code 1 ou -1, l'écran d'échec ne s'affiche plus.
- Une table très longue à charger n'est plus coupée au bout de 90 secondes : tant que VPX avance, Cyber Pinball attend, jusqu'à 5 minutes.
- Quand Windows refuse un lancement de VPX, Cyber Pinball réessaie une fois. Si le refus persiste, un message l'explique et tu reviens à l'écran des tables.
- Le rapport d'un plantage de Cyber Pinball indique maintenant quel composant est tombé, ce qui permet d'en chercher la cause.

### 0.3.1-essai.92 · 2026-12-28

- « La table rame » ne s'affiche plus quand la table tient en moyenne la cadence visée, et les relevés déjà enregistrés à tort sont corrigés.
- Un backglass introuvable à cause d'une espace dans son nom est signalé et renommé d'un appui.
- Le diagnostic signale la vue bureau (BGSet = 0) qui laisse le fronton éteint, et la corrige quand elle vient du .ini de la table.
- Si Xpadder, JoyToKey ou AntiMicroX est ouvert, tu es prévenu avant la partie : chaque appui de la borne peut arriver deux fois.
- L'avis DOF des tables sans ROM n'annonce plus des LED éteintes quand Cyber Pinball les pilote.

### 0.3.1-essai.89 · 2026-12-28

- Tables à afficheurs à segments : ton record personnel ne garde plus un faux score déjà retiré de ton journal (par exemple 2 000 000 sur Canasta 86). Au premier démarrage, il reprend ton meilleur score encore enregistré, même si ta borne avait déjà fait le premier nettoyage.
- Sur ces mêmes tables, un nombre que la table montre au repos sur plusieurs afficheurs n'est plus pris pour une partie, même quand un autre afficheur reste à zéro.
- Effets LED en partie : l'animation du début de partie pouvait faire tomber une image des LED et envoyer un rapport d'erreur ; ce n'est plus le cas.
- Écrans : un écran qui s'éteint ou se rallume pendant que Cyber Pinball lit la liste des écrans ne provoque plus d'erreur.
- Son : le volume de la table et celui de chaque sortie se règlent de nouveau en direct pendant la partie ; depuis l'essai 49, ils n'étaient pris en compte qu'à la partie suivante.
- Casque VR et lecture du score des tables UnSpike : un programme d'aide qui s'arrête tout seul ne provoque plus d'erreur.
- Médias des sites et musiques des tables : un dossier temporaire encore tenu par Windows (antivirus) ne fait plus échouer le téléchargement ou l'enregistrement.
- Réglages : une lecture que Windows refuse un court instant est refaite au lieu de provoquer une erreur.

### 0.3.1-essai.84 · 2026-12-28

- DOFLinx (Pinball FX, Midnight, FX3) : un DOF 32 bits présent dans Windows ne provoque plus l'erreur .NET "Impossible de charger le fichier ou l'assembly DirectOutput.dll". Cyber Pinball lance DOFLinx avec sa propre copie de DOF, sans toucher à la tienne ni à VPX.
- Quand DOFLinx n'a aucune copie utilisable, il n'est pas lancé : l'écran DOFLinx et la santé de la borne disent quel fichier pose problème.
- DMD réel et Pinball FX : quand le jeu ou DMD Extensions n'est pas réglé pour allumer ton PIN2DMD, ZeDMD ou Pixelcade, la Santé et l'écran « DMD réel » le signalent, avec la marche à suivre.
- DMD réel et Pinball FX3 : l'écran « DMD réel » rappelle, sans alerte, que ce jeu a besoin de DMD Extensions à côté, que Cyber Pinball ne lance pas.

### 0.3.1-essai.83 · 2026-12-28

- DudesCab en mode MX : une grande image de LED envoyée lentement mais régulièrement n'est plus coupée au bout de 800 ms, ce qui éteignait les animations du front-end. Au lancement d'une partie, l'envoi en cours se termine et les LED s'éteignent avant que la carte soit rendue à DOF. Si la carte ne répond vraiment plus, le journal dit où l'envoi s'est arrêté. Merci à lechable472-cloud pour cette contribution (PR 38).
- Un didacticiel montre les gestes cachés, boutons dessinés à l'appui. Sur la roue, les deux MagnaSave ensemble ouvrent les réglages de la roue ; en partie, le même geste ouvre ceux de la table (position du DMD, volumes, règles), et la partie attend pendant l'explication. « Plus tard » le fait revenir la fois suivante, « Ne plus afficher » (Retour ou Exit maintenu une seconde) le retire, et faire le geste suffit à le terminer. Une borne sans MagnaSave voit Crédit et Start.
- « Revoir les didacticiels », dans Aide et infos > Commandes et didacticiels, montre de nouveau ces gestes.

### 0.3.1-essai.82 · 2026-12-27

- Les collections que Cyber Pinball fait seul (Favoris, Récentes, Jamais jouées, Avec mes amis en ligne, types de jeu, fabricants, décennies) se masquent une à une, par famille ou toutes à la fois : Menu système > Tables > Collections > « Collections automatiques… ». Toutes les tables et tes collections restent. Demandé par DjcydNico.
- Une collection personnelle peut contenir des sous-collections : « Nouvelle sous-collection… » ou « Ranger dans une collection… » dans « Gérer mes collections… ». Elle montre alors ses tables et celles de ses sous-collections, qui la suivent dans la liste et sur la roue. Demandé par DjcydNico.

### 0.3.1-essai.81 · 2026-12-27

- VPX d'essai 10.9.0-7482 : Cyber Pinball installe maintenant le build Windows classique de VPX (Legacy_BGFX) à la place du build "standalone", dont le VBScript de remplacement ne sait pas créer UnSpike.Controller ni WScript.Shell. Les anciennes constructions de la 10.9.0-7328 (le standalone, et le build Legacy retenu à tort par l'antivirus de Windows) sont remplacées tout seul au démarrage de Cyber Pinball, hors partie (le téléchargement est vérifié avant de toucher à l'ancien ; en cas d'échec, l'ancien reste en place et une ligne le dit au journal). Tes réglages et tes tables ne sont pas touchés. Si l'archive de cette version est retirée ou retenue par l'antivirus, la version voisine de la série prend sa place (le choix d'essai la suit) et la raison est écrite au journal.

### 0.3.1-essai.80 · 2026-12-27

- Tables Stern (UnSpike, VPMU) : quand Windows lit mal les derniers chiffres du score à l'écran ("3 350 eee") ou les oublie, Cyber Pinball ne garde plus un score tronqué. Il attend une lecture sûre, et le journal le dit.

### 0.3.1-essai.78 · 2026-12-27

- Avec VPX 10.9, « Cadrage de cette table » et « Tous les réglages de VPX » ouvrent bien le menu de VPX en partie. Avant, le menu de Cyber Pinball se fermait sans que celui de VPX s'ouvre. Les touches que Cyber Pinball appuie pour VPX partent maintenant comme celles d'un vrai clavier. Le journal dit si la touche est partie, ou pourquoi elle ne l'est pas.

### 0.3.1-essai.77 · 2026-12-27

- Les faux scores des tables à afficheurs à segments (le même nombre chez chaque joueur, par exemple 2 000 000 sur Canasta 86) sont retirés de ton journal des scores au premier démarrage, une copie de l'ancien fichier étant gardée à côté.
- Les classements refusent désormais les faux scores connus de ce type, même relayés par une borne pas encore à jour.

### 0.3.1-essai.72 · 2026-12-27

- VPMU : Cyber Pinball trouve le plugin là où Visual Pinball 10.9 le charge, y compris dans `%APPDATA%\VPinballX\10.9` où l'installateur de VPMU le range, et quel que soit le nom de son dossier. Une table VPMU n'est plus refusée pour un plugin pourtant installé.
- VPMU : si le plugin ou ses scripts sont mal rangés (dossier décompressé un niveau trop bas, DLL copiée sans son plugin.cfg, script hors des dossiers lus par VPX), le message dit où ils ont été trouvés et où les mettre.

### 0.3.1-essai.65 · 2026-12-26

- Tables dont le score se lit sur les afficheurs à segments (Canasta 86 et semblables) : un même nombre affiché sur tous les afficheurs des joueurs (2000000 sur les quatre) n'est plus pris pour un score. Il ne va plus au tableau des scores, ni à l'XP, ni aux classements, et le journal garde les segments bruts pour caler le relevé. Le tableau des scores indique maintenant "afficheurs" comme source de ces parties, et non plus "rom".

### 0.3.1-essai.64 · 2026-12-26

- DMD réel : avec "ZeDMD : oui", une carte de LED (Wemos D1 à puce CH340…) dont le port est dans le Cabinet.xml de DOF n'apparaît plus comme un second ZeDMD et n'est plus donnée à VPX. L'écran dit que ce port est celui d'un contrôleur de DOF et que ton ZeDMD est sur un autre port.
- LED : les animations de la borne n'ouvrent plus jamais le port d'un ZeDMD (un ZeDMD à USB natif, ou un port où il a répondu à la dernière partie) : la poignée de main des LED le faisait taire ("handshake response error" le lendemain). Le port proposé par défaut pour les bandes évite aussi ce port, et la liste des ports série signale ton ZeDMD.

### 0.3.1-essai.63 · 2026-12-26

- Pinball FX sur une borne FullDMD : « Gérer la table… » > « DMD du jeu en partie » choisit, table par table, la bande 4:1 centrée (par défaut) ou toute la zone du DMD, pour les afficheurs couleur plein format des tables récentes de Zen (Knight Rider…). Le choix est posé avant chaque lancement ; il ne vaut que pour la fenêtre DMD du jeu (pas pour le DMD à points classiques de dmdext), et le journal dit si un fichier de réglage est illisible.
- VPX d'essai 10.9 : avant la partie, Cyber Pinball reprend aussi au format de la 10.9 les noms d'écran de l'INI propre à la table (celui créé pour la 10.9 à partir de l'INI de la table en 10.8.1). Une table déjà réglée sous la 10.8.1 n'ouvre plus son DMD ni son fronton derrière la table, sur l'écran du plateau.
- Si une fenêtre de VPX (fronton, DMD, topper) s'ouvre quand même sur un autre écran que le sien, le journal le dit pendant la partie, avec la fenêtre, l'écran où elle est et la raison probable.

### 0.3.1-essai.62 · 2026-12-25

- Avec la dernière version de VPX d'essai (10.9, révision 7468), la partie démarre de nouveau : Cyber Pinball reconnaît sa fenêtre de jeu, retire l'écran de chargement et ne ferme plus VPX après 90 s. Si une fenêtre de jeu n'est pas reconnue, le message d'échec dit quelles fenêtres de VPX étaient visibles.
- La page VPMU (Menu système > Ma borne > Émulateurs) dit ce qu'il y a réellement sur ta borne : prêt, ou ce qui manque dans le VPX d'essai (le plugin, spike2.vbs, cgc.vbs). L'entrée « Émulateurs » porte une pastille quand VPMU est incomplet.

### 0.3.1-essai.60 · 2026-12-25

- DMD réel (PIN2DMD, ZeDMD, Pixelcade) resté muet pendant les parties de Pinball FX, FX3, Midnight et Future Pinball : le serveur du DMD gardait l'afficheur pendant que le jeu essayait de l'ouvrir lui-même. Il le lâche maintenant avant le lancement de ces jeux, comme pour VPX, et le reprend à la fin de la partie, même après un échec ou un arrêt pendant le chargement.
- Couper le son de Windows pendant que Cyber Pinball tourne n'est plus annulé quand tu le quittes.
- LED : une matrice répartie sur des sorties de longueurs différentes (par exemple un Back Panel de 1792 LED sur des sorties de 512, 512, 512 et 256) est reconnue comme DOF la lit. Tes animations de LED au repos démarrent même si ton Cabinet.xml ne partage pas les LED à parts égales, et la répartition est gardée telle quelle à l'enregistrement.
- Correctif : le Diagnostic d'une table ne dit plus "Aucun problème détecté" quand le journal montre un script de table périmé refait avant une partie récente ou des erreurs de script (y compris "en boucle") ; ces lignes s'affichent et partent dans le rapport aux développeurs. Une réparation faite avant la partie qui laisse son constat en place est maintenant signalée au journal.

### 0.3.1-essai.59 · 2026-12-25

- Postes à écrans secondaires de même nom mais de définitions différentes (fronton 1920 × 1080 et DMD 1360 × 768) : quand VPX ouvre le fronton sur le mauvais écran, sa fenêtre est maintenant ramenée sur le bon écran et prend la taille de cet écran. Le fronton ne s'affiche plus petit, entouré de morceaux décalés.

### 0.3.1-essai.58 · 2026-12-25

- VPX 10.9 d'essai : les fenêtres du fronton, du DMD et du topper s'ouvrent sur leur écran, même quand la partie prend le VPX d'essai pour une table alors que Cyber Pinball a démarré avec la 10.8.1 (le VPinballX.ini de la 10.9 recevait les noms d'écran de la 10.8.1, sans leur position).
- Le VPinballX.ini d'essai ne reprend plus de la 10.8.1 ses écrans ni l'activation de ses plugins ; ceux déjà abîmés sont réparés une fois, et Cyber Pinball réécrit les écrans au format de la 10.9 avant la partie.
- VPX 10.9 : sur une table dont le .directb2s a une image FullDMD à cadre (Attack from Mars, SpongeBob...), le DMD s'affiche de nouveau dans la découpe du cadre au lieu de rester noir. Le plugin B2S de 10.9 n'incruste plus les points dans cette image ; Cyber Pinball la masque et pose le DMD dans le cadre du média FullDMD de la table, comme pour une table sans .directb2s.
- Le journal de partie dit "découpe du DMD vide" quand l'image FullDMD du .directb2s est montrée sans DMD (choix enregistré dans les éléments affichés).
- PuP-Pack sous VPX : en pause, le bruit de la bille qui roule d'un PuP-Pack s'arrête avec la partie et repart à la reprise, au lieu de rouler sans fin. VPX corrigé prévient maintenant les plugins quand la partie est mise en pause ou reprise (série 35). Les tables Future Pinball dont le PuP-Pack est joué par Cyber Pup (Masters of the Universe) n'en profitent pas encore : à venir.
- Journal des parties Future Pinball avec Cyber Pup : la ligne "Cyber Pup … prêt" (écrans, son) s'écrit enfin, et les appels que Cyber Pup ne sait pas encore traiter y apparaissent comme prévu. Un événement de Cyber Pup mal formé ne peut plus provoquer d'erreur dans l'application : le journal le dit et la partie continue.

### 0.3.1-essai.53 · 2026-12-23

- Après l'envoi d'un rapport (technique, message à l'équipe, rapport d'une table ou d'un plantage), l'écran de confirmation affiche ton numéro de borne, le même que dans la fiche technique, avec de quoi le donner si tu nous écris sur Facebook, YouTube ou le forum : l'équipe te retrouve ainsi tout de suite.
- Tables VPX : en pause, les sons de la table se figent avec la partie et reprennent là où ils étaient. Une bille qui roulait au moment de la pause ne s'entend plus sans fin (VPX corrigé, série 34).
- Tables plus sombres qu'avec ton ancien front-end ou VPX seul : Cyber Pinball reprend maintenant une fois les réglages de lumière de ton VPX habituel (niveau de lumière imposé à toutes les tables et jour/nuit, jour/nuit automatique, exposition et tonemapper communs, exposition d'un écran HDR), seulement là où tu n'as rien réglé dans Cyber Pinball. Tes réglages de VPX ailleurs ne sont jamais modifiés, et ce que tu changes ensuite dans Réglages de VPX > Essentiels reste à toi.

### 0.3.1-essai.51 · 2026-12-23

- Cyber Pup : les PuP-Packs des tables Future Pinball se jouent sans PinUP Player, ou quand celui de ta borne est trop ancien pour la table (fini la boîte "Pinup Player version is incorrect" de Masters of the Universe). Cyber Pinball le lance avec la table : vidéos et musique du pack sur tes écrans (fronton, DMD, topper), bruits mécaniques du pack (flippers, bille) au plateau quand ton son y est séparé, sans ralentir la bille. Si PinUP Player est installé et convient, c'est toujours lui qui joue le pack.
- PuP-Packs : le bruit de la bille qui roule suit de nouveau la bille. Il ne part plus tout seul pendant plusieurs secondes quand la bille ralentit ou s'arrête.
- Son de Future Pinball : quand Windows recrée la sortie du plateau sous un autre nom (écran HDMI rallumé, pilote mis à jour), les bruits mécaniques la retrouvent au lieu de partir au fronton.
- Grille du fronton : les LED prennent les couleurs de la table et, à l'écran des tables, jouent l'effet du monde de la table (pluie au Circuit, scintillements dans l'Espace, éclairs dans la Tempête…). Sur une table Stern jouée avec UnSpike, l'image du jeu reste au centre, le panneau tout autour, sans rectangle noir.
- Listes qui débordent : aux flippers, tu peux maintenant remonter tout en haut, et descendre tout en bas. Quand il n'y a plus rien à choisir au-dessus (les cartes d'activité au-dessus du premier message d'une conversation, par exemple), le flipper fait défiler la liste d'une page, le choix restant où il est ; une fois en haut, il reprend son parcours comme avant. De même entre deux éléments séparés par un long contenu : la liste défile d'abord, pour ne rien sauter. Un flipper tenu fait défiler jusqu'au bout.
- Profils Enfant : le profil principal peut maintenant permettre à un Enfant d'éteindre la borne (Communauté > Profils de la borne > le profil Enfant > Restrictions > "Éteindre la borne"). Fermé par défaut, réglé enfant par enfant. L'Enfant n'a que l'arrêt, après une confirmation : jamais quitter Cyber Pinball, ni le bureau, ni redémarrer. Il y accède par Retour depuis la roue, puis Retour dans "Qui joue ?". Merci à lechable472-cloud pour la suggestion.
- DMD réel : une valeur de [Plugin.DMDUtil] de VPinballX.ini qui empêche VPX de joindre le serveur du DMD (DMDServer à 0, adresse ou port changés, PIN2DMD à 1) est maintenant signalée avec sa conséquence (DMD noir, ou VPX qui plantera) au journal, dans la Santé de la borne, dans l'écran DMD réel et dans l'écran des modifications à la main, avec le bouton "Remettre les réglages de VPX pour le DMD". Une adresse du serveur du DMD impossible n'est jamais gardée : elle fait planter VPX.
- DMD réel : quand une table à DMD se joue sans qu'aucun client VPX ne se connecte au serveur du DMD, le journal le dit après la partie, et la Santé montre un point "DMD réel" jusqu'à la prochaine partie qui y arrive.
- Quand VPX s'arrête sur "A buggy plugin has put VPX in an invalid state" après une connexion au serveur du DMD vers une adresse impossible, le message d'échec en donne la cause.

### 0.3.1-essai.50 · 2026-12-23

- Dude's Cab : les commandes envoyées par le chemin PWM et MX de DOF tiennent désormais dans les 64 octets d'un rapport HID, au lieu de 65 qui pouvaient tronquer la commande (VPX corrigé, série 32 ; correctif repris de libdof #116). Merci à lechable472-cloud, qui l'a trouvé sur sa carte.
- Matrice LED de la Dude's Cab : chaque table peut avoir sa propre animation MX. Dans les médias du jeu, "Animation MX" importe un GIF animé ou un PNG, l'affiche en aperçu, le remplace ou le retire de la table. Le menu des animations des LED règle la vitesse, la boucle, le fondu et le retour à l'ambiance. Les variantes d'une table réutilisent un média de la bibliothèque locale, et médias et associations suivent la sauvegarde des réglages. Sans média, rien ne change. Merci à lechable472-cloud pour cette contribution.

### 0.3.1-essai.49 · 2026-12-23

- Nouveau Mixeur des sorties (Réglages > Médias, son et attente) : une barre verticale par sortie audio de la borne (fronton, plateau, et chaque paire de haut-parleurs d'une carte multicanal dont le pilote règle les canaux), comme les potentiomètres d'une table de mixage. Chaque barre règle en direct le volume de Windows de la sortie ; on les règle aux flippers (mode réglage, maintenir pour aller vite) ou à la souris (glisser, cliquer, molette).
- Cyber Pinball pose ces volumes à son ouverture et rend ceux de Windows à sa fermeture (« Quitter », fermeture, bascule vers le bureau) ; après un arrêt brutal, les volumes d'origine restent notés et sont rendus à la sortie normale suivante. Les boutons Volume et le mode nuit agissent sur toutes les sorties ensemble en gardant les écarts, et un volume changé dans Windows pendant que Cyber Pinball tourne n'est pas contredit.
- Chaque barre a son bouton « Écouter » (trois bips sur la seule sortie, l'écran montre l'attente), et un « Test en direct » joue une démonstration mixte, bruits mécaniques sur le plateau, musique, voix et habillage PuP sur le fronton (sons de synthèse), pendant que tu bouges les barres.

### 0.3.1-essai.47 · 2026-12-22

- Retours et propositions : les propositions réalisées ou pas retenues ne s'affichent plus par défaut, pour voter sur ce qui reste à faire. Une ligne au bas de la liste (« Voir les 3 propositions réalisées ou pas retenues ») les montre, et les cache de nouveau ; les comptes des onglets suivent.
- Les statistiques anonymes ajoutent l'écran du plateau, avec l'option "Matériel" (activée par défaut, à couper dans les statistiques) : sa fréquence actuelle, la fréquence maximale que Windows propose et celle que l'écran annonce (chacune en tranche : 60 Hz ou moins, 75 à 118, 120 à 143, 144 à 239, 240 ou plus), sa définition en classe (1080, 1440, 2160 ou autre), sa connexion (HDMI, DisplayPort ou autre) et le code de trois lettres du fabricant de l'écran (comme GSM ou DEL). Jamais le nom du modèle, le numéro de série ni une valeur exacte : seulement des valeurs d'une liste fermée. Option coupée : rien de tout cela ne part.
- Cet ajout ne part qu'une fois le service des statistiques prêt à le recevoir : tant qu'il ne l'a pas annoncé, ta borne envoie exactement ce qu'elle envoyait avant, et aucun envoi n'est refusé. L'annonce du premier lancement et le détail de l'option "Matériel" disent maintenant que l'écran du plateau fait partie de ce qui part.
- Une partie faite avec le VPX d'essai 10.9 compte désormais partout comme avec le VPX de Cyber Pinball : classements national et mondial, ligue, défis et tables du jour. Les tables VPMU, qui ne tournent qu'en 10.9, comptent aussi.
- Dans l'onglet Ligue, une table n'est plus dite "Prête" si ta partie ne comptera pas (mode invité, par exemple) : la carte te dit pourquoi.
- Quand la ligue écarte un score (autre version de la table, mauvais nombre de billes, semaine close, pas inscrit), le journal dit pourquoi.

### 0.3.1-essai.46 · 2026-12-22

- Future Pinball : sur une borne avec une sortie pour le plateau et une pour le fronton (cartes différentes, ou haut-parleur d'un écran), la musique et les voix du jeu sortent maintenant sur le fronton et les bruits mécaniques (flippers, bumpers, bille, solénoïdes) sur le plateau, comme sous Visual Pinball X. Cyber Pinball pose pour cela, à chaque partie, un petit intermédiaire devant le moteur de son du jeu et le retire à la fin ; au moindre souci, le jeu retrouve sa sortie unique d'avant, et le journal de la partie dit ce qui s'est passé ("Son : …"). Si tu as choisi toi-même la sortie des jeux, ou si ton plateau est en SSF, rien ne change. La musique d'un PuP-Pack et PinMAME suivent toujours la sortie par défaut de Windows.

### 0.3.1-essai.45 · 2026-12-22

- Nouveautés : VPMU, les machines Stern SPIKE 2 dans Visual Pinball X 10.9, y est présenté (bêta), avec son illustration ; "Essayer" mène à Ma borne > Émulateurs > VPMU.

### 0.3.1-essai.42 · 2026-12-21

- Tables Stern SPIKE 2 converties pour VPMU (Visual Pinball X 10.9) : elles se lancent depuis la roue, la machine est réglée d'avance (langue, Free Play, volume d'usine), le DOF, l'écran LCD en plein FullDMD et les scores fonctionnent.
- Le son d'une table VPMU se règle avec les autres sources de la table.
- Une table UnSpike ou VPMU ne démarre plus sur un Visual Pinball X qui n'a pas son moteur : un message dit lequel choisir, au lieu d'un chargement qui ne finit jamais.
- Guardians of the Galaxy (VPMU) : la bille ne reste plus bloquée dans la bouche de Groot. Les contacts mal numérotés par la conversion sont corrigés d'après la ROM avant chaque partie, pour toutes les tables VPMU.

### 0.3.1-essai.41 · 2026-12-21

- Table Stern (UnSpike) : la vidéo de chargement reste devant du Start jusqu'aux boutons, sans plus laisser voir la table un instant, que tu joues sous VPX 10.8 ou 10.9.

### 0.3.1-essai.40 · 2026-12-21

- Menu système > Ma borne : l'entrée "VPX" devient "Émulateurs", avec une page par émulateur : VPX (réglages, pré-réglages, cadrage, autres versions, VPX d'essai), UnSpike (version, source, installation, mise à jour, retrait) et VPMU (le plugin de VPX 10.9 pour les machines Stern SPIKE 2). Le chemin des réglages de VPX est désormais Menu système > Ma borne > Émulateurs > VPX.
- UnSpike n'est plus rangé dans Jeux > "Ajouter un émulateur" à côté de MAME, ni dans "Ajouter une table" : sa page, avec le bouton "Mettre à jour UnSpike" et sa pastille rouge, est dans Menu système > Ma borne > Émulateurs > UnSpike. Le parcours d'une table reste le même (fiche, "Jouer avec UnSpike").
- Au démarrage, la pastille de mise à jour d'UnSpike ne bloque plus le front-end : elle se calcule après l'affichage et se garde en mémoire.

### 0.3.1-essai.39 · 2026-12-21

- Interne (outillage des services serveur) : tous les fichiers des dossiers vps-* et catalogue-vps restent en fins de ligne LF à l'extraction, y compris pour un futur service, et un test le vérifie (un script d'installation en CRLF échouait sur le serveur).

### 0.3.1-essai.37 · 2026-12-21

- UnSpike : une carte SD plus récente que ce que connaît UnSpike (Godzilla 1.17.0 de Stern, par exemple) n'est plus refusée comme "mauvaise carte" ni proposée à l'effacement : elle est gardée, et Cyber Pinball propose de mettre UnSpike à jour. Les cartes connues viennent désormais de l'UnSpike installé, plusieurs versions par jeu.
- UnSpike : un seul DOF par partie. Avant chaque partie, Cyber Pinball éteint l'option "Cabinet toys (DOF)" d'UnSpike 1.2 et plus (celle de Cyber Pinball reste le DOF de la partie), pour que les deux ne s'ouvrent pas sur le même contrôleur.
- UnSpike : une pastille rouge signale une mise à jour d'UnSpike utile, sur les chemins qui y mènent : la case "Ajouter un émulateur" de la grille Jeux, ou la roue dentée, Tables, Ajouter une table, la ligne "UnSpike : mise à jour disponible", puis le bouton "Mettre à jour UnSpike". Tant que la version proposée est une bêta, elle n'apparaît que si tu as une carte SD plus récente que ton UnSpike ; avec une version finale, elle apparaît pour tout UnSpike installé par Cyber Pinball et plus ancien, et s'éteint une fois à jour. Ton propre UnSpike n'a jamais cette pastille.

### 0.3.1-essai.34 · 2026-12-21

- Ligue : la comparaison de version se fait par fichier VPS reconnu, plus par empreinte exacte seule. Une table installée depuis le fichier VPS que la ligue a retenu (le plus installé sur les bornes) est la bonne version, même si son .vpx ou son script diffère d'un octet ; ses scores comptent sous la version de la ligue. La carte annonce le nom de la version à installer, et Valider installe ce fichier précis au lieu d'ouvrir la fiche du jeu.

### 0.3.1-essai.33 · 2026-12-21

- Grille du fronton (idée d'un joueur) : sur une borne à deux écrans, le noir de part et d'autre du DMD, au bas du fronton, devient le panneau des haut-parleurs d'un vrai flipper, dans le front-end comme en partie. Forme (ronds deux voies, ovales, rectangles, ouïes ou panneau seul), grille (métal perforé, toile, nid d'abeille), matière du panneau (brossé vertical ou horizontal, carbone, laqué lisse, uni) et sa couleur (naturelle, couleurs de la table ou une teinte sombre), LED derrière la grille (anneau, matrice ou aucune) et placement du backglass (au-dessus aux proportions d'origine, au-dessus étiré, plein écran derrière le panneau, ou plein écran avec les haut-parleurs posés dessus) se règlent dans Menu système › Ma borne › DMD et LED › Grille du fronton. Hors du plein écran choisi, elle ne se pose jamais sur un média, et ne paraît que s'il y a la place. En partie, un fronton B2S garde la place réglée dans B2S.
- Service de présence du serveur : la sauvegarde de nuit crée elle-même son dossier ; sur une installation neuve, la première sauvegarde échouait.
- Roue des tables : un flipper maintenu accélère sans sauter aucune table. La première seconde, la roue avance à 10 tables par seconde pour viser ; ensuite elle monte jusqu'à 30 tables par seconde au clavier et au joystick (14 au téléphone et aux manettes du casque), chaque table passant au centre. Une grande collection se traverse deux fois plus vite qu'avant. Une petite collection (moins de 40 tables) garde 10 tables par seconde. Les logos passent à intervalles réguliers et le claquement de la roue sonne à chaque table, plus bref et plus discret à mesure qu'elle accélère : on entend la vitesse monter.

### 0.3.1-essai.31 · 2026-12-21

- Service du téléphone : l'adresse stable des téléphones et le ménage des images passent dans la base D1 du service, qui n'écrit plus dans KV : le quota quotidien du compte Cloudflare (1 000 écritures) ne peut plus bloquer la télécommande, même avec des centaines de bornes.
- Roue des tables : un flipper maintenu accélère sans sauter aucune table. La première seconde, la roue avance à 10 tables par seconde pour viser ; ensuite elle monte jusqu'à 25 tables par seconde au clavier et au joystick (14 au téléphone et aux manettes du casque), chaque table passant au centre. Une grande collection se traverse deux fois plus vite qu'avant. Une petite collection (moins de 40 tables) garde 10 tables par seconde.

### 0.3.1-essai.30 · 2026-12-21

- Future Pinball : une table qui s'affichait réduite au centre du playfield (noir sur le côté) remplit de nouveau l'écran. Cause : BAM avait remis à zéro la caméra du réglage de la table ; Cyber Pinball la rétablit au lancement d'après celle que BAM donne par défaut (une sauvegarde est posée à côté, une vue réglée par le joueur n'est jamais touchée) et le dit au journal.
- Les statistiques de présence (« en ligne maintenant ») partent d'abord vers le serveur de Cyber Pinball, puis vers le service habituel si le premier ne répond pas : une panne d'un côté ne coupe plus rien et le quota gratuit du service n'est plus un mur pour les nouvelles bornes. Rien ne change dans ce qui est envoyé.
- Cause du blocage complet vu à la borne pendant le chargement d'une table UnSpike : Cyber Pinball attendait, sans limite, qu'une fenêtre de VPX lise ses messages (reprise du premier plan, réaffichage). Il sonde maintenant d'abord la fenêtre (100 ms) et renonce si elle ne répond pas ; masquer ou réafficher une fenêtre ne l'attend plus.

### 0.3.1-essai.29 · 2026-12-21

- VPX 10.9 : quand la sortie d'une partie traîne (fenêtre figée, musique du PuP-Pack qui continue), Cyber Pinball coupe le son de VPX et ramène la roue au premier plan après 1 s, puis ferme VPX après 4 s de silence de son journal, au lieu d'attendre 15 à 20 s.

### 0.3.1-essai.28 · 2026-12-20

- Avec VPX 10.9, tu vois l'écran de chargement de Cyber Pinball sur le playfield jusqu'à ce que la table soit dessinée, au lieu de celui de VPX (logo bleu étoilé, barre "PREPARING"), dès le premier instant de la partie.
- L'écran de chargement ne saccade plus quand VPX se prépare : son animation et sa musique continuent sans arrêt (VPX n'accélère qu'une fois la table à l'écran).
- Télécommande du téléphone : la vérification « même réseau ? » du QR ne fait plus rien écrire au service de t.cyberpinball.com. La borne demande au plus tous les quarts d'heure un jeton de son réseau, que la page du téléphone compare. Le 20/12/2026, l'ancienne vérification, renouvelée toutes les 30 secondes, avait épuisé le quota quotidien du service et coupé pour la journée l'adresse stable des téléphones gardés.

### 0.3.1-essai.27 · 2026-12-20

- Future Pinball et les jeux Pinball FX (FX, FX3, Midnight), qui n'ont aucun choix de sortie audio, choisissent maintenant seuls la sortie de leur son d'après ta configuration (stéréo, SSF, exciters, ampli HDMI) : le plateau quand les bruits mécaniques y sont attendus, le fronton quand le plateau ne reçoit rien d'un jeu stéréo ou n'est que le haut-parleur d'un écran. Le journal de chaque lancement dit la sortie choisie et pourquoi.
- Nouvelle question à la fin de l'étape « Son » de l'assistant quand le fronton et le plateau sont deux sorties : « Son des jeux sans choix de sortie : automatique, plateau ou fronton ». Tout le son du jeu sort par la sortie choisie (un jeu n'en a qu'une pour la musique et les bruits) ; le récapitulatif le rappelle.
- Future Pinball : le score de ta partie est maintenant relevé, comme celui d'une table VPX. Il entre dans le tableau des scores de la table, les classements, les défis, l'XP et les badges. Cyber Pinball le lit dans la mémoire que la table écrit à la fermeture du jeu : les tables de la famille PinEvent V2 / FizX (Masters of the Universe, Attack From Mars, Retroflair, Sonic 2…) le donnent, avec les initiales quand tu les as entrées au tableau d'honneur de la table.
- Une partie à plusieurs sur une table Future Pinball garde le score de chaque joueur dans le tableau de la table, sans rien publier en ligne.
- Une table Future Pinball qui ne donne pas son score (pas de mémoire écrite, ou sans score connu) le dit au journal avec la raison, et la fiche de la table l'indique.
- Les scores d'une table Future Pinball se classent à part de ceux de la même table sous VPX : « Par jeu » les montre sous deux entrées (la seconde porte « Future Pinball »), et le classement affiché sur la fiche d'une table Future Pinball ne compte que les joueurs Future Pinball.
- Après une partie de Future Pinball, la carte de fin de partie paraît comme après une partie VPX (ton score, le classement, le défi), et le tableau des scores de la fiche s'ouvre. La mention « scores non lus par Cyber Pinball » a disparu, et une partie Future Pinball n'est plus refusée aux classements comme une partie jouée avec le VPX d'essai.

### 0.3.1-essai.25 · 2026-12-20

- Future Pinball (table PinEvent V2, borne à fronton et à écran DMD) : pendant que le jeu charge la table, Cyber Pinball ne découpe plus son backbox. Tu vois à la place les écrans de Cyber Pinball sur le fronton et sur l'écran DMD (ni le logo de Future Pinball, ni son backbox entier réuni avant la découpe), au lieu d'un morceau rogné du logo et d'un écran noir. La découpe démarre quand la table est vraiment en jeu : Cyber Pinball le sait parce que la fenêtre du jeu, qui ne répond plus pendant tout le chargement, répond de nouveau (et, pour une table qui charge en quelques secondes sans jamais se bloquer, 12 secondes après l'ouverture du jeu). Le journal le dit.
- Future Pinball : pendant le chargement de la table, le playfield n'est plus noir : tu vois l'écran de chargement de Cyber Pinball (l'image de chargement de la table, sinon le repli) jusqu'à ce que la table soit en jeu, puis le jeu prend les écrans.
- Future Pinball : le translite occupe maintenant tout l'écran du fronton, étiré, au lieu d'être ajusté avec des bandes noires.
- Chargement d'une partie (Future Pinball comme VPX) : l'écran de chargement parle toujours de la table lancée, même si la roue était ailleurs ou si le choix du joueur attendait encore. Le playfield montre sa carte de chargement (image de chargement de la table, sinon le repli) et le fronton le backglass de cette table, au lieu de la roue vide et du visuel par défaut.
- Future Pinball : Cyber Pinball ne se ferme plus tout seul au lancement d'une partie qui suit une partie Future Pinball au backbox découpé. Les écrans du fronton et du DMD rendent leur premier plan à la fin de la partie, et le nettoyage du lancement ne ferme plus jamais une fenêtre principale.

### 0.3.1-essai.24 · 2026-12-20

- Le plugin B2S Pro (fronton au format .B2SPro, posé dans le dossier plugins\b2spro de VPX 10.9) est enfin pris en compte : activé dans le VPinballX.ini par défaut de VPX, il remplace B2S en partie (jamais les deux ensemble), avec la même priorité d'affichage du fronton.
- Un plugin activé dans le VPinballX.ini par défaut de VPX mais pas dans celui de Cyber Pinball, le seul que VPX lit en partie, est maintenant signalé avec la marche à suivre.
- Contrôle parental : les tables d'une collection protégée restent fermées après un changement de joueur. Avant, une collection personnelle protégée par le profil principal n'existait plus chez un autre profil : ses tables réapparaissaient dans "Toutes les tables" d'un profil Enfant (permission large, par exemple tout un moteur) ou d'un Adulte secondaire. La borne garde maintenant les tables protégées avec son réglage, quel que soit le profil qui joue ; retirer une table de la collection protégée la libère partout. Une table protégée l'emporte sur toute permission d'un Enfant, dans la roue, la recherche, la table surprise et depuis le téléphone.

### 0.3.1-essai.22 · 2026-12-20

- VPX 10.9 : l'assistant de démarrage de VPX ne couvre plus la table à la première partie, et le message des zones tactiles n'apparaît plus sur un playfield tactile. Cyber Pinball règle déjà les écrans que l'assistant demandait.

### 0.3.1-essai.21 · 2026-12-20

- VPX 10.9 : les LED des tables originales marchent de nouveau. Cyber Pinball lisait le fichier d'écoute des effets dans une variable d'environnement que VPX 10.9 ne sait pas lire : aucune LED ne s'allumait (constaté sur The Matrix). Il passe maintenant par un fichier repère, qui marche avec VPX 10.8 comme avec VPX 10.9, et reste sans effet hors d'une partie lancée par Cyber Pinball. Tes anciennes retouches de scripts sont refaites à ta prochaine partie.
- VPX 10.9 : la boîte de débogage "ajouter une bille" (touche Extra Ball) ne s'ouvre plus en partie sur les tables à ROM, comme avec VPX 10.8, et les bobines de la ROM allument de nouveau les effets LED.
- VPX 10.9 : les effets LED suivent la partie en direct. VPX 10.9 garde verrouillé tout fichier qu'un script tient ouvert, et Cyber Pinball ne recevait les effets qu'à la fermeture de la table. L'écoute ouvre maintenant son fichier, y écrit et le referme à chaque effet.

### 0.3.1-essai.20 · 2026-12-20

- Table UnSpike : l'écran de chargement ne reste plus jamais sans sortie. Si la machine Stern n'a pas démarré après 60 s (elle met 31 à 40 s en VPX 10.8.1), l'écran se lève, le journal dit "machine Stern jamais démarrée" et un message invite à appuyer sur Exit pour quitter la table. Exit de la borne ferme la partie dès le chargement, même quand VPX ne lit pas les boutons.
- Quand deux fenêtres se disputent le premier plan (VPX 10.9 et son ScoreView), Cyber Pinball cesse de les remettre derrière ou devant pendant 10 s au lieu d'entretenir la dispute, et le dit. Un blocage complet du programme pendant une partie est maintenant écrit au journal par un fil à part, avec sa durée.
- Choisir le VPX d'essai pour une table UnSpike passe par un avertissement (la machine Stern ne démarre pas en 10.9 bêta, la borne peut rester bloquée) ; le VPX de Cyber Pinball y est proposé en premier, et le choix reste possible.
- Le détail sous "Jouer" et la ligne "Jouée avec" annoncent maintenant le VPX réellement lancé pour la table (son choix, la règle UnSpike, sinon le mode de la borne), plus la version du mode global.

### 0.3.1-essai.19 · 2026-12-19

- Télécommande du téléphone : quand le QR est affiché depuis plus d'une minute et demie sans qu'aucun téléphone n'arrive, la borne le dit : le bloc du QR (Menu système > Ma borne > Télécommande du téléphone, et la fenêtre "Récupérer") passe en "Toujours rien ?" et rappelle l'essentiel : même Wi-Fi que la borne, ni 4G ni Wi-Fi invité, l'option qui isole les appareils désactivée sur la box.
- Télécommande du téléphone : le journal de la borne dit enfin pourquoi un téléphone n'arrive pas : une ligne par adresse et par cause (autre réseau, autre nom d'hôte, mauvais port, page servie mais téléphone jamais lié, requête refusée), sans répétition, au lieu du silence. Les cartes réseau vues au démarrage y figurent aussi.
- Télécommande du téléphone : le QR n'utilise plus l'adresse d'une carte réseau virtuelle (VirtualBox, VMware, Hyper-V, WSL, Docker, VPN) ni une adresse locale de liaison, et reconnaît les adresses IPv4 écrites en IPv6 : sur un poste avec une clé Wi-Fi et une carte virtuelle, le QR pointait vers une adresse que le téléphone ne pouvait pas joindre.
- Télécommande du téléphone : le QR mène d'abord à une page de cyberpinball.com qui compare l'adresse Internet publique de ton téléphone à celle de la borne. Même adresse : tu arrives aussitôt sur la borne, comme avant. Adresse différente : la page te dit "Tu n'es pas sur le même réseau que la borne : passe sur son Wi-Fi", avec "Réessayer" et "Essayer quand même". La clé du QR, l'adresse locale de la borne et son port restent dans la partie de l'adresse après le "#", que ton navigateur n'envoie jamais : le service ne les voit pas.
- Confidentialité : pour cette page, la borne déclare au service son adresse Internet publique seulement pendant qu'un QR est affiché (signée, au plus toutes les 30 secondes) ; le service la lit dans la connexion, n'en garde que le réseau (l'adresse IPv4, ou le préfixe /64 d'une IPv6) et une date pendant 90 secondes, sans journal, puis l'oublie. Il ne garde ni l'adresse de ton téléphone, ni la clé du QR, ni l'adresse locale de la borne.
- Télécommande du téléphone : sans Internet à la borne, avec un service lent (plus de 2 secondes) ou en panne, ou si "Couper l'adresse stable par Internet" est coché, le QR reste l'adresse directe d'avant ; si le service tarde, la page renvoie ton téléphone vers la borne au bout d'un instant. Limite : le Wi-Fi invité d'une box sort souvent par la même adresse publique, la page ne le distingue pas (l'aide "Toujours rien ?" de la borne en parle) ; un téléphone sans accès à Internet ne charge pas la page du QR.
- Le VPX se choisit table par table : sur la fiche de la table (Gérer la table, "Jouée avec") et dans le plan d'installation, "VPX 10.8.1 de Cyber Pinball", "VPX d'essai 10.9 (bêta)" ou "Comme la borne", dès que le VPX d'essai est installé. Chaque partie se lance avec la version choisie (réglages, mémoire des ROM prêtée, scores non publiés pour l'essai), et les tables sans choix gardent le mode d'essai de la borne.
- Les tables UnSpike (machine Stern SPIKE 2) sans choix restent en VPX 10.8.1 quand le mode d'essai de la borne est actif : la 10.9 bêta ne démarre pas encore leur machine (Guardians). Un choix de la table l'emporte, et le journal le dit.

### 0.3.1-essai.18 · 2026-12-19

- Les rapports envoyés aux développeurs distinguent désormais ce que tu as écrit toi-même du texte ajouté par le jeu.
- Le service relit les rapports des joueurs par différence (seulement ce qui est arrivé depuis la dernière lecture), pour que l'équipe voie les nouveaux retours plus vite.

### 0.3.1-essai.17 · 2026-12-19

- Future Pinball : pendant la partie, la fenêtre de fronton du jeu est posée sur tout l'écran du fronton de la borne, au lieu de rester petite au milieu de l'écran du DMD. Les fenêtres du jeu sont décrites au journal pour établir la cause si le jeu la remet ailleurs.
- Future Pinball : le DMD du jeu est recopié sur l'écran DMD aussi avec l'installation gérée par Cyber Pinball. DMD Extensions (dmdext, licence GPL-2.0) est téléchargé chez son auteur avant la première partie sur une borne qui a un écran DMD ; Cyber Pinball pose son DmdDevice.ini et le fichier OpenGL32.dll du jeu sans rien écraser, et dit au journal quand le DMD ne peut pas être recopié.
- Future Pinball avec BAM : sur une borne à fronton ou à écran DMD, le logo "Future Pinball" et le cadre du DMD de la table (en double sur le playfield) sont cachés (réglages "Hide FP logo" et "Hide overlays" de BAM, écrits une seule fois dans son fichier Reality.dat, avec une sauvegarde, sans jamais le créer ni le toucher s'il n'a pas la forme attendue).
- Future Pinball avec un PuP-Pack : les fenêtres de PinUP Player (PinUpPlayer.exe) sont posées sur leur écran et passées devant le fronton du jeu ; le DMD du jeu n'est plus recopié (copie noire) quand le PuP-Pack de la table dessine le DMD ; une erreur de démarrage ("game" lu avant son lancement) est corrigée.
- Future Pinball avec BAM : sur une borne à fronton sans PuP-Pack au fronton, le fronton du jeu remplit son écran (mode "Full width" de BAM écrit une seule fois dans le cfg de la table, avec sauvegarde, sans jamais écraser un mode choisi).
- Future Pinball avec un PuP-Pack qui exige PinUP Player 2.0 (pilote PinUPDisplayX2.exe) sur une borne qui n'a que la 1.5 : le pack ne peut pas tourner, il n'est plus compté comme dessinant le fronton ou le DMD ; la partie se joue comme sans PuP-Pack (fronton plein écran, DMD recopié) et la fiche de la table le dit. L'écran du DMD que le jeu ne remplit pas reste noir pendant la partie, sans le titre de la roue.
- Future Pinball (table PinEvent V2, borne à fronton et à écran DMD, sans PuP-Pack qui dessine) : le jeu montre tout son backbox (mode "Backglass" de BAM, réglé une fois avec sauvegarde, jamais par-dessus un mode choisi) et Cyber Pinball en répartit les zones sur les deux écrans, en direct : le translite sur le fronton, le panneau (vidéo et DMD) sur l'écran du DMD, sans recopie par dmdext et sans que la fenêtre du jeu soit déplacée ni réduite. Les écrans de la roue ne passent plus par-dessus.

### 0.3.1-essai.15 · 2026-12-19

- VPX d'essai : le VPX 10.9 d'essai passe à la version 10.9.0-7328. Les auteurs de VPX avaient retiré les fichiers de la 7267 : l'adresse ne répondait plus. Si tu as déjà la 7267, elle reste installée et marche toujours ; la 7328 se télécharge depuis le menu des VPX d'essai.
- Téléchargements : un composant tiré de GitHub peut maintenant se retrouver tout seul. Si son adresse ne répond plus et que la copie de secours manque aussi, Cyber Pinball cherche la version la plus récente de la même série chez les auteurs, et ne l'installe que si son empreinte est publiée et vérifiée. Si GitHub limite les recherches, le message te dit à quelle heure réessayer.
- VPX d'essai : quand c'est une version voisine qui s'installe à la place de celle que tu avais demandée, un écran te le dit avec les deux numéros de version.

### 0.3.1-essai.14 · 2026-12-19

- Réglages rapides de la roue : sur l'écran des tables, les deux MagnaSave appuyés ensemble un court instant (Crédit et Start sur une borne sans MagnaSave) ouvrent un panneau par-dessus la roue. Présentation, scores, ordre des tables, logos animés, couleur de chaque table, Valider sur la roue, table au démarrage et médaillons s'y règlent aux flippers et à Valider, et la roue change aussitôt. Retour ou le même geste le referme. Un MagnaSave appuyé seul garde son effet habituel.
- Le panneau règle aussi, sous "Son", le son des vidéos du front-end, le volume de la musique et celui du lancement, par pas de 10 %, sans toucher au son de Windows. Les vidéos et la musique s'entendent aussitôt sur la roue ; le volume du lancement fait entendre un court extrait du son de lancement de la table choisie. Sur une borne dont les MagnaSave servent de Valider et Retour, Valider sur un volume passe en réglage, et les flippers le baissent ou le montent.

### 0.3.1-essai.13 · 2026-12-19

- Scores : les tables à ROM dont la mémoire ne donne pas le score (Old Coney Island, Fox Lady, Paragon, Flash Gordon, Buck Rogers, Sinbad…) se relèvent maintenant sur les afficheurs à segments de PinMAME, comme tu les vois sur le backglass. Ce relevé ne sert qu'en dernier recours : une table dont la carte mémoire ou le script donne déjà le score ne change pas. VPX corrigé passe à la série 31 (page /api/segs de son inspector, en lecture seule) ; avec l'ancien VPX, rien ne change.
- Fiche de la table : quand aucun relevé ne peut lire son score, la fiche et son tableau des scores disent "Le score de cette table ne peut pas encore être relevé" au lieu de rester vides sans explication.

### 0.3.1-essai.12 · 2026-12-19

- Récupérer : les cases "Je ne suis pas un robot" (reCAPTCHA, hCaptcha) ne sont plus touchées par le bloqueur de publicités ni par nos injections, comme la vérification de Cloudflare. C'est toi qui coches la case, rien ne la coche à ta place.
- Récupérer : si une case "Je ne suis pas un robot" reste plus de 30 secondes, ou revient sur trois pages, un bandeau te propose "Ouvrir dans mon navigateur" et "Surveiller Téléchargements" ; il disparaît quand la case passe.
- Récupérer : un site qui demande un CAPTCHA est noté dans le journal d'erreurs, pour qu'un rapport montre tout de suite où ça bloque.

### 0.3.1-essai.11 · 2026-12-19

- VPX d'essai (10.9) : tes scores sont de nouveau relevés en fin de partie. Sur les tables à ROM, Cyber Pinball relisait la mémoire du mauvais VPX. Sur les tables sans ROM, il cherchait les records là où VPX 10.9 ne les range plus.

### 0.3.1-essai.10 · 2026-12-19

- Future Pinball : à la fin de chaque partie, le journal donne le bilan de charge (le jeu et son fil le plus chargé, la carte graphique, Cyber Pinball, l'écran du playfield et son VerticalSync) et signale seulement ce que la mesure démontre : un menu qui travaille pendant la partie, un fil du jeu plein ou une carte saturée. Utile quand tu trouves la bille moins fluide, pour savoir d'où vient la charge avant de toucher aux réglages.
- Future Pinball, Pinball FX et Pinball FX3 : les flippers répondent plus vite sur une borne. Les boutons du joystick sont maintenant rejoués en touches par un fil à part, qui lit les boutons toutes les ~1 ms au lieu des 10 ms demandées au processus principal (Windows les faisait tomber à 15 ms pendant une partie, fenêtre du front-end masquée) : l'appui part au jeu en 1 ms environ, contre 7 ms en moyenne et jusqu'à 15 ms avant.
- Le journal de chaque partie donne maintenant le délai mesuré du relais des boutons : écart entre deux lectures et temps de la touche envoyée après la lecture, en médiane et au 99e centile.
- Si le fil du relais ne démarre pas ou s'arrête en route, le relais du processus principal reprend, comme avant, sans bouton coincé ; le journal le dit.

### 0.3.1-essai.9 · 2026-12-19

- Future Pinball : sur la fiche d'une table, "Parties du jeu" n'est plus grisé. Tu y ajoutes (archive ou dossier), remplaces, désactives ou retires le PuP-Pack d'une table PinEvent V2 (Masters of the Universe, Retroflair…), comme pour une table VPX. Le nom du pack est lu dans le script de la table, et l'écran dit ce que la table demande (nom, version) et ce qui est rangé.
- Future Pinball : au lancement, le PuP-Pack de la table est mis à la disposition de PinUP Player sans rien effacer. Un dossier de même nom d'une autre version est mis de côté (".avant-cyberpinball"), et ta propre jonction n'est jamais touchée. PinUP Player reste facultatif : sans lui, la table se joue, sans les vidéos du pack.
- Future Pinball : le PuP-Pack d'une table PinEvent V2 se cherche depuis "Parties du jeu" comme pour VPX : ta table est reconnue dans la base VPS même quand un homonyme existe en VPX, et la fiche de la table (où le PuP-Pack est l'un des fichiers) t'est proposée.

### 0.3.1-essai.8 · 2026-12-19

- Future Pinball : les toys et les LED de la borne marchent enfin en partie. Au premier lancement d'une table, si ta borne a ses réglages "LED et retours (DOF)", Cyber Pinball installe le DOF officiel (une fois, environ 11 Mo, vérifié) et le branche sur tes réglages ; un DOF que tu as installé toi-même et qui marche n'est pas touché.
- Future Pinball : pendant la partie, les LED du menu laissent le port à DOF, puis reprennent après ; avant, Cyber Pinball le gardait et DOF ne pouvait pas l'ouvrir ("COM3 est déjà utilisé").
- Future Pinball : si une table n'allume rien, le journal dit pourquoi (objet DOF muet, table qui n'appelle pas DOF, nom de configuration inconnu de tes réglages DOF...).

### 0.3.1-essai.7 · 2026-12-19

- Son de la borne : sur une carte son réglée en 7.1, le surround de VPX coupait les sons que beaucoup de tables jouent sans place (bumpers, cibles, slingshots). Le test des haut-parleurs reconnaît maintenant une borne SSF même quand la paire du fronton a été entendue côté fronton, et la santé de la borne signale un mixage qui coupe ces sons, avec la marche à suivre.

### 0.3.1-essai.6 · 2026-12-19

- Scores de la table sur la roue : par défaut, ils s'affichent maintenant en bande, une seule ligne compacte au-dessus de la roue. La fenêtre en tuiles et le tableau complet restent au choix dans les réglages de la roue.

### 0.3.1-essai.5 · 2026-12-18

- FullDMD : les cadres de DMD déjà mémorisés par une ancienne version de Cyber Pinball sont refaits au prochain affichage. Sans cela, une table dont le média avait été analysé avant la correction (Masters of the Universe) gardait le cadre faux : les points débordaient encore sur l'illustration. Désormais, chaque amélioration de la recherche du cadre invalide d'elle-même les cadres mémorisés.

### 0.3.1-essai.4 · 2026-12-18

- Un jeu qui exige les droits d'administrateur (Pinball FX3, FX, Midnight, Future Pinball, VPX) n'est plus pris pour un problème de Steam : le message dit que le jeu demande ces droits, que Cyber Pinball ne les demande jamais, et quoi décocher (Propriétés > Compatibilité) ou où installer le jeu. Le réglage est même signalé dès que tu choisis le dossier du jeu.
- Pour un dossier de Pinball FX3 choisi à la main, Cyber Pinball n'écrit plus de frontons dans le dossier du jeu pendant les parties, et un refus d'écriture de Windows (Program Files) n'est plus réessayé à chaque démarrage.
- L'écran "Première ouverture de Pinball FX3 sur ce PC" n'apparaît plus pour un dossier choisi à la main : ses réglages peuvent être rangés ailleurs, "jamais ouvert" y était affirmé à tort.
- Pinball FX3 en mode borne : si le jeu n'ouvre aucune fenêtre de DMD, le journal liste maintenant ses fenêtres (titre, taille, position, rôle) 15 s après l'ouverture du playfield, pour comprendre pourquoi le DMD manque.

### 0.3.1-essai.3 · 2026-12-18

- Tables de Future Pinball et de Pinball FX : "DMD sur la roue" (fiche > Gérer la table…) ne reste plus grisé avec "Tables VPX seulement". Le DMD que la roue montre est celui de Cyber Pinball, dessiné pour toute table : tu peux l'afficher, le masquer ou le placer pour ces tables comme pour une table VPX.
- FullDMD de la table : le cadre du DMD dessiné sur le média est mieux repéré. Un trait d'illustration à peine franc (le socle d'un logo, les bras d'un personnage) ne passe plus devant le vrai cadre : sur la roue, les points tombent dans le cadre au lieu de déborder sur l'illustration (Masters of the Universe).

### 0.3.1-essai.1 · 2026-12-18

- Mise à jour légère sûre : Cyber Pinball ne reste plus impossible à lancer après une mise à jour ratée. Les fichiers de l'application ne sont jamais réécrits en place : ils sont remplacés par des renommages, l'ancienne version est gardée à côté jusqu'à la preuve que la nouvelle démarre, et un état intermédiaire est réparé au démarrage suivant.
- Après la mise à jour, Cyber Pinball vérifie que la nouvelle version démarre vraiment : sinon, il remet tout seul l'ancienne version et la relance.
- Une mise à jour automatique ratée est mémorisée : elle ne recommence plus à chaque démarrage, mais après 6 h, puis 24 h, puis 72 h si elle échoue encore. La mise à jour à la main reste toujours possible.
- Pendant une mise à jour automatique, un écran dit que Cyber Pinball redémarre tout seul ; si tu relances Cyber Pinball pendant ce temps, il attend la fin de la mise en place au lieu de la gêner.
- Le compte rendu de la dernière mise à jour légère est joint au rapport technique et recopié dans le journal, pour comprendre un échec.

## 0.3.0

- Développement : une version finale mineure ou majeure publiée depuis une préversion reprend sous son nouveau numéro les nouveautés des préversions (section du CHANGELOG, lignes de news.ts, relevé des manuels).

### 0.2.7-essai.158 · 2026-12-18

- Reprise d'une installation (PinUP Popper) : avec beaucoup de tables d'un coup, des tables arrivaient sans leur ROM quand plusieurs partageaient la même ROM et que leur script ne la nommait pas. Chaque table reçoit maintenant la ROM que son installation d'origine lui donne ; le plan avertit si une ROM n'arrive pas, et le diagnostic la vérifie ensuite. Pour les tables déjà reprises sans ROM, rejouer "Ajouter" sur l'installation les répare.

### 0.2.7-essai.156 · 2026-12-18

- Catalogue des créateurs : quand tu publies une création, chaque fichier a deux modes au choix, "Lien de téléchargement direct (recommandé)" ou "Par ma page uniquement (expérience utilisateur dégradée)". En mode page, tu donnes l'adresse de ta page ; la borne relève toujours la taille et l'empreinte du fichier sur ton PC.

### 0.2.7-essai.155 · 2026-12-18

- La recherche du Menu système trouve maintenant les réglages de la borne rangés dans des sous-écrans : Mode nuit, Mode attente, volumes, ouverture au démarrage, sorties du Juke-box (volume, retard, profil), DOF, sauvegardes, configurations, écran du DMD, Configuration de la borne.
- Tu tapes le nom d'un réglage et la recherche t'y amène directement.
- Développement : les suites de tests lancées en même temps se partagent un plafond de processus pour tout le poste (10 sur 16 cœurs), tournent en priorité basse, et disent quand elles attendent ou réduisent leur concurrence. `npm test` passe par le même plafond.
- Tables SPIKE 2 (UnSpike) : l'écran du DMD ne scintille plus pendant la partie. Le relevé du score ne copie plus la fenêtre du jeu Stern qu'en lisant l'écran, sans lui envoyer de message de peinture, et saute l'image quand une autre fenêtre la recouvre.

### 0.2.7-essai.154 · 2026-12-18

- La recherche du Menu système trouve maintenant les réglages de la communauté et du profil rangés dans des sous-écrans : confidentialité, protection du compte, messagerie, salons, amis, classements, niveau et badges.
- Catalogue des créateurs : quand tu publies une création, chaque fichier a deux modes au choix, « Lien de téléchargement direct » (le joueur installe en un geste) ou « Par ma page uniquement » (le joueur passe par ta page : visites, dons, compte chez toi). En mode page, tu donnes l'adresse de ta page ; la borne relève toujours la taille et l'empreinte du fichier sur ton PC.
- Côté joueur, un fichier « par la page du créateur » propose « Ouvrir la page du créateur » (jamais pendant une partie) et dit quel fichier télécharger ; dès qu'il arrive dans Téléchargements, il est vérifié (taille et empreinte) puis installé. Un fichier qui n'est pas le bon est refusé en clair.
- Le plan d'ajout, « Va avec » et les compléments d'une mise à jour signalent les fichiers « Par la page du créateur » sans les installer d'office. Le service refuse une partie sans taille, sans empreinte ou sans adresse https.

### 0.2.7-essai.152 · 2026-12-18

- Recherche du Menu système : la Fiche technique et la Santé de la borne sont désormais explorées, tu y retrouves leurs lignes en cherchant. Les écrans de tables, du catalogue, des téléchargements et des créateurs déclarent qu'ils n'ont rien à indexer (un écran par table, par fichier ou par créateur).

### 0.2.7-essai.151 · 2026-12-18

- Recherche du Menu système : elle relève maintenant les réglages directement sur les écrans, au lieu d'une liste tenue à la main. « score » trouve « Scores de la table » (Roue), et chaque choix de ses sous-écrans se trouve aussi, avec sa valeur du moment.

### 0.2.7-essai.149 · 2026-12-18

- Catalogue des créateurs : la galerie d'une création accepte des images animées (GIF ou WebP animé, 1 Mo, 1280 px de côté, 150 images et 15 secondes au plus, trois au plus) hébergées par Cyber Pinball comme les autres images de présentation ; la carte garde une image fixe marquée d'un repère de lecture.
- Catalogue des créateurs : une création peut montrer jusqu'à trois courtes vidéos d'aperçu (MP4 ou WebM, 12 Mo et 20 secondes au plus) qui restent chez le créateur : il donne le lien direct en https, la borne en relève la taille, l'empreinte et la durée au dépôt, puis la lit en boucle, sans le son, seulement quand elle est à l'écran et jamais pendant une partie.
- Catalogue des créateurs : une vidéo n'est gardée sur le PC qu'après vérification de son empreinte ; tant qu'elle n'est pas lue, ou si elle échoue, l'image fixe de la galerie reste affichée. Les bornes d'avant ignorent ces ajouts et gardent la galerie d'images fixes.

### 0.2.7-essai.148 · 2026-12-17

- Catalogue des créateurs : tu peux modifier une création déjà déposée depuis Mon espace créateur (« Mes créations », « Modifier cette création »), même pendant le contrôle ; une création publiée reste en ligne, telle quelle, jusqu'à ce que l'équipe ait contrôlé ta modification.
- Catalogue des créateurs : l'équipe peut corriger une création (titre, description, catégorie, langues, tables visées, liens, galerie, fichiers) ; tu vois seulement dans Mon espace créateur que l'équipe l'a modifiée, rien n'est public.
- Fiches de règles : les tables d'usine n'attendent plus un site qui refuse les robots. L'atelier lit seulement quelques sites autorisés (liste blanche, robots.txt respecté, aucune requête interdite) et ne garde que les faits confirmés par au moins deux sources indépendantes.
- Fiches de règles : pour une table sans aucune autre source, la fiche est écrite d'après la connaissance de deux modèles, en ne gardant que les faits sur lesquels ils concordent ; elle porte alors la mention "À confirmer".
- Fiches de règles : une ligne discrète sous la fiche dit d'où viennent les faits (table, sources publiques recoupées, ou à confirmer).
- Fiches de règles : deux nouvelles actions dans le livret, "Signaler une erreur dans la fiche" et "Compléter la fiche" ; ton message part sans aucune donnée personnelle et sert à réécrire la fiche, qui est ensuite remise à jour sur toutes les bornes.

### 0.2.7-essai.147 · 2026-12-17

- Catalogue des créateurs : quand une table a une mise à jour, son écran de mise à jour propose « Compléments pour cette version » : les créations faites pour la nouvelle version d'abord (PuP-Packs, médias, sons, couleurs, fichiers d'un pack), trois d'office puis « Voir tout ». Les compléments que tu as déjà et qui ne vont plus avec la nouvelle version sont signalés, avec leur remplaçant du même créateur s'il existe. Rien ne s'installe tout seul, et rien n'est lu pendant une partie.

### 0.2.7-essai.146 · 2026-12-17

- Mode invité : le profil principal choisit si l'invité peut éteindre la borne, la redémarrer ou quitter Cyber Pinball (écran « Mode invité », rubrique « Ce que l'invité peut faire »). Par défaut, éteindre et redémarrer sont permis, car ils ramènent au même mode invité et évitent de couper le courant ; quitter est refusé, car il mène au bureau Windows, où tout est ouvert.
- En mode invité, Retour depuis « Qui joue ? » (ou depuis l'écran des tables quand les profils sont éteints) ouvre « Éteindre ou quitter », avec seulement ce que le profil principal a permis. Chaque sortie est revérifiée au moment d'agir.

### 0.2.7-essai.145 · 2026-12-17

- Scores des amis pendant la partie : nouveau choix « Masqués ». Rien ne s'affiche pendant la partie, ni la bande ni les scores sur le DMD ; les scores de chacun arrivent à la fin, avec les résultats.

### 0.2.7-essai.144 · 2026-12-17

- Catalogue des créateurs (avant-première, PC invités) : un créateur peut maintenant publier un pack, une seule création qui réunit beaucoup de fichiers du même genre (300 roues, un fichier par table, par exemple). "Publier un pack…" lit le dossier ou l'archive sur ton PC (nom, taille, empreinte, sans rien envoyer) et trouve seule, d'après le nom de chaque fichier, les tables qui lui vont ; un fichier peut aller avec plusieurs tables. Les correspondances sûres passent sans geste ; tu ne regardes que les cas douteux ou sans table, pour choisir leurs tables ou les écarter. Jusqu'à 1000 fichiers par pack.
- Un seul lien pour tout le pack : tu donnes l'adresse en ligne de ton dossier, le lien de chaque fichier en est déduit (espaces, accents et parenthèses compris), et la borne en contrôle quelques-uns (présence et taille) avant d'envoyer au contrôle. Si les liens ne se déduisent pas (Google Drive…), importe une liste "nom ; lien" en CSV ou en texte. Seuls le résumé du pack et les jeux qu'il couvre sont dans la fiche signée ; la liste des fichiers est lue à la demande et vérifiée contre la fiche.
- Installer un pack ne télécharge que les fichiers des tables que tu as : chaque fichier est vérifié (taille, empreinte) puis rangé pour chaque table qui va avec, sous le nom qu'elle attend. Quand tu ajoutes une table plus tard, "Va avec cette table" et le plan d'ajout te proposent le pack s'il a un fichier pour elle.
- Recherche dans le Catalogue : "Rechercher…" cherche dans les titres, les descriptions, les créateurs, les tables et les noms de fichiers des créations, et dans les noms de fichiers de tous les packs. Chercher "Medieval Madness" trouve le pack qui contient "Medieval Madness (Williams 1997).png", avec les fichiers trouvés. Hors ligne, la recherche locale répond seule.

### 0.2.7-essai.143 · 2026-12-17

- Publier une création : dès qu'une image est dans la galerie, tes fichiers ne demandent plus leur propre aperçu (ni sur leur ligne, ni dans les actions, ni à l'envoi) ; la fiche est lue sans aperçu par fichier. Le service n'est pas touché : il ne lisait que la forme de la fiche

### 0.2.7-essai.142 · 2026-12-17

- Catalogue des créateurs (avant-première, PC invités) : le plan d'ajout d'une table propose maintenant les créations du Catalogue qui vont avec (fronton, PuP-Pack, couleurs, sons, point de vue…), la même version de la table d'abord, puis les versions plus récentes. Trois propositions d'office, puis "Voir tout".
- Parties du jeu : chaque partie (fronton, PuP-Pack, couleurs…) commence par les créations du Catalogue faites pour ta table, avant ce que trouvent les sites. Une création faite pour un autre jeu n'apparaît que dans "Voir tout", en dernier, avec l'avertissement que l'écran risque de ne pas suivre la partie.
- Fiche d'une table : "Va avec cette table" montre toutes les créations du Catalogue qui lui conviennent, classées par "Va avec ta version", "Autres versions de la table" et "Autres jeux".
- Fiche d'une création : "Ajouter à une de mes tables…" te laisse choisir la table qui la reçoit (celles qui conviennent d'abord, tes tables d'autres jeux ensuite), puis "Installer" la range pour cette table, avec le téléchargement chez le créateur, la vérification de l'empreinte et la reconnaissance des fichiers déjà reçus ou installés.

### 0.2.7-essai.141 · 2026-12-17

- Catalogue des créateurs : l'ouverture à tous est prête. Dès qu'elle est actionnée par l'équipe (cinq créations publiées au moins), tout PC lit le Catalogue et y installe des créations sans clé d'invitation ; déposer une création reste réservé aux invités.
- Catalogue des créateurs : un créateur peut donner un lien de soutien (https, facultatif) depuis l'accueil de son compte ; il s'affiche dans les crédits, à côté de son nom, quand l'équipe publie le sommaire.
- Catalogue des créateurs : l'équipe peut retirer une création publiée sans motif ni message ; elle disparaît du Catalogue, et son créateur la voit simplement retirée.

### 0.2.7-essai.140 · 2026-12-17

- Publier une création : un fichier image (png, jpg, webp...) est son propre aperçu, plus rien à lui demander ; les autres fichiers demandent le lien d'une image qui les montre, sur leur ligne ("+ Lien d'une image d'aperçu") et dans les actions. Chaque avertissement nomme le fichier en cause et le geste réel avec son libellé exact, "Retirer le dernier lien" dit quel lien de page il retire, et les images de la galerie (hébergées par Cyber Pinball) se distinguent des aperçus des fichiers (qui restent chez toi).

### 0.2.7-essai.139 · 2026-12-16

- La ligue (Arène › Ligue) a sa ligne dans les Nouveautés.
- Ligue : sur les Williams WPC dont la carte ne détaille pas le réglage, le 3 billes lu est pris en compte pour la ligue seulement.

### 0.2.7-essai.138 · 2026-12-16

- Catalogue des créateurs : l'avant-première montre en tête les catégories, par groupe (Tables, Frontons, Médias du front-end, Compléments) avec le nombre de créations de chacune. Un appui sur un groupe liste ses catégories (Logo, Playfield, DMD, PuP-Pack, AltSound...), un appui sur une catégorie n'affiche plus que ses créations, et un appui sur la catégorie retenue la retire.
- Catalogue des créateurs : la langue (français, anglais, allemand, espagnol, italien, portugais, néerlandais) se coche dans les propriétés d'une création, plusieurs si besoin, et se filtre dans "Filtrer...".
- Publier une création : le geste s'appelle partout "Lien de téléchargement direct". Dès qu'un fichier est ajouté, l'étape suivante te le demande (le fichier doit déjà être en ligne : ta page VPUniverse, une release GitHub, Google Drive ou Dropbox), tu peux la passer, et la ligne du fichier affiche alors "+ Lien de téléchargement direct". L'avertissement à l'envoi nomme ce geste, et un lien qui mène à une page plutôt qu'au fichier est signalé. Le lien du fichier se place juste avant le "Lien de la page de présentation", les deux se distinguent à leur libellé et à leur aide, et l'écran rappelle que Cyber Pinball n'héberge que les images de présentation de la galerie : tes fichiers restent chez toi.
- Classements : quand le nombre de billes d'une table n'est pas relevé, le journal dit pourquoi (WPC à 3 billes lues sans carte détaillée, carte sans réglages, pas de .nv, carte absente…) au lieu de "billes inconnues" seul.
- En borne, une liste placée au-dessus d'une longue liste d'actions (Publier une création, médias, téléchargements…) garde sa part de la hauteur : l'élément choisi ne disparaît plus sous le bandeau de la liste.
- Un élément choisi plus haut que sa liste s'y montre par son haut, juste sous le bord du cadre.
- Un écran du front-end resté noir ou figé après un plantage du moteur graphique de Cyber Pinball (souvent juste après une partie) se remet tout seul : il est rechargé, sans redémarrer le PC. Seul l'écran en panne est touché, jamais pendant l'ouverture ni pendant une partie.
- Le DMD ne reste plus noir après ce plantage pendant l'écran d'accueil : PRESS START se redessine aussitôt.
- Catalogue des créateurs : le registre étant passé sur le serveur de Cyber Pinball, le service de ce serveur sait maintenant servir la galerie d'images des créations, qui reste dans son espace de stockage à part. Rien ne change pour toi.
- Le service garde l'espace de stockage des images fermé tant qu'il n'a pas ses accès dédiés : sans eux, la galerie reste indisponible et le reste du Catalogue fonctionne comme avant. Un ménage horaire efface les images devenues inutiles.
- Améliorations internes des statistiques.

### 0.2.7-essai.136 · 2026-12-16

- Les fiches de règles : ta borne relève d'elle-même, au repos et en silence, les tables qui n'ont pas encore de fiche (texte de règles rangé dans la table, nom des éléments, extraits bornés de son script) et les envoie pour que la fiche puisse s'écrire. Jamais pendant une partie, jamais de chemin, de nom ni d'image. Réglage activé par défaut, à couper dans les statistiques.
- Atelier des fiches : les extraits du script servent de matière (réécrits avec nos mots, rien d'inventé), donc des tables sortent de "Impossible pour l'instant".
- Service des demandes : compteurs anonymes des envois automatiques (à déployer avec sa migration, elle d'abord).
- Catalogue des créateurs (avant-première) : la page "La communauté" des crédits liste les créateurs qui ont au moins une création publiée dans le Catalogue, avec leur lien de soutien s'ils l'ont activé : Valider sur leur ligne affiche son QR code, et le don va directement au créateur. Sur une borne qui n'est pas invitée, rien ne change.
- Catalogue des créateurs : un test garde le vocabulaire des textes du Catalogue en français et en anglais. On y dit "participer", "relayer", "publié par", jamais "partager" (le partage reste celui de tes amis).
- Catalogue des créateurs : chaque création peut avoir une galerie de dix images au plus, hébergée par Cyber Pinball (jamais chez toi, jamais avec tes fichiers). Facultative mais fortement recommandée : le Catalogue le dit clairement au dépôt, sans jamais bloquer.
- Au dépôt, la rubrique « Galerie » te laisse choisir une ou plusieurs images JPEG ou PNG, les remettre dans l'ordre, choisir l'image principale ou en retirer. Chaque image est réduite sur ton PC avant l'envoi (1600 px au plus, une miniature en plus, orientation appliquée, EXIF et position GPS retirés, poids plafonné).
- Dans l'avant-première, la miniature principale illustre la création dans la liste, et la fiche se parcourt aux flippers, image par image. Les aperçus déjà liés aux fichiers restent affichés après la galerie.
- Une création réunit un ou plusieurs fichiers (douze au plus) : « Ajouter un fichier… » est maintenant une action visible du dépôt, avec cette explication.
- Côté service, chaque image est relue avant d'être gardée (vrai type, dimensions, poids, aucune métadonnée) et limitée par compte. Tant que la création n'est pas validée, seul son créateur la voit ; refusée ou retirée, ses images sont effacées, et un ménage horaire retire les images orphelines.
- Améliorations internes.
- Catalogue des créateurs : quand tu prends un fichier sur la page de son auteur, Cyber Pinball le reconnaît tout seul dès qu'il arrive dans ton dossier Téléchargements (taille, puis empreinte) et reprend l'installation sans que tu aies à le choisir. Le dossier n'est surveillé que pendant une installation en attente, jamais en partie ; « Choisir le fichier téléchargé » reste là en secours.
- Catalogue des créateurs : la fiche d'une création reconnaît ce que tu as déjà installé, à l'identique (table, fronton, point de vue, médias) et affiche « Déjà installé » (ou « Version différente installée » quand le nom correspond mais pas le fichier). Une installation ne retélécharge pas un fichier identique, et les gros fichiers ne sont relus que s'ils ont changé.
- Sélecteur de fichiers et liste des Récents : une petite vignette à côté du nom de chaque fichier, comme la vue Détails de l'Explorateur Windows. La petite image d'une image ou d'un GIF, la première image d'une vidéo, sinon l'icône du type de fichier (table, vidéo, archive…). Les vidéos que Windows ne lit pas telles quelles (f4v, flv, avi, mkv…) reçoivent leur vignette en tâche de fond, par ffmpeg s'il est installé, gardée dans le cache de Cyber Pinball et jamais écrite à côté de tes fichiers. Un format inconnu, un fichier trop lourd, vide ou disparu garde son icône, jamais un cadre vide.

### 0.2.7-essai.133 · 2026-12-16

- La bille n'a plus de reflet tronqué : Cyber Pinball coupe le flou de mouvement de la bille dans VPX (« Disable Motion Blur »), sur toutes les bornes et dans tous les modes de qualité, tant que tu n'as rien choisi toi-même.
- Réglages de VPX : un groupe « Bille » dans l'onglet Essentiels (flou de mouvement, bille toujours ronde, éclairage de la bille, traînée et son intensité), décrit dans ta langue.

### 0.2.7-essai.132 · 2026-12-16

- Backboard à matrice de LED : quand ta borne en a une (une bande décrite sur plusieurs colonnes et plusieurs lignes), la roue y affiche le logo de la table choisie, réduit à la taille de la matrice (32 × 8, 32 × 16, 96 × 16…), contraste relevé et fond noir éteint, avec un fondu d'une table à l'autre. Sans logo lisible à cette taille, le titre de la table défile en petites lettres. Quand plus personne ne touche à la borne, l'ambiance revient. Réglage : « Logo de la table sur la backboard » dans « Animations des LED » (visible seulement avec une matrice). En partie, rien ne change : le port appartient à DOF.
- Les ambiances des LED sont en vraie 2D sur une matrice : respiration qui part du centre, dégradé en diagonale, vague en anneaux, braises qui montent, étincelles par pixel. Une bande simple garde exactement son rendu.

### 0.2.7-essai.131 · 2026-12-16

- Importer beaucoup de tables ne s'arrête plus sur chaque question (jeu VPS, option d'un PuP-Pack, version d'une table déjà installée) : au-delà de 3 questions ou de 3 tables, le plan n'offre plus d'action par table (changer le jeu, le VPX, l'option du PuP-Pack), "Installer" prend le choix proposé, et "Tables à confirmer" (dans "Ajouter une table") les reprend ensuite, une par une ou toutes à la fois, sans rien réimporter.
- Sélecteur de fichiers et fiche d'un fichier de Récents : l'aperçu du fichier sous le curseur s'affiche à côté de la liste, aux flippers, à la souris comme au clavier. Une image, un GIF animé ou une vidéo muette en boucle ; les vidéos que Windows ne lit pas telles quelles (f4v, flv, avi, mkv…) sont relues par ffmpeg s'il est installé, en un court extrait gardé dans le cache de Cyber Pinball, jamais écrit à côté de tes fichiers. Un format sans aperçu, un fichier trop lourd, vide ou disparu montre une icône et une phrase, jamais un cadre vide ni une erreur.
- Sélecteur de fichiers : le contenu d'un dossier est lu sans bloquer le menu. Ouvrir un dossier d'une clé USB, d'un disque réseau ou d'un disque en veille ne fige plus les flippers : l'écran affiche "Lecture du dossier…" puis se remplit, et changer de dossier abandonne la lecture en cours.

### 0.2.7-essai.130 · 2026-12-16

- Catalogue des créateurs : chaque fichier d'une création se range dans une catégorie précise, choisie par groupe puis par catégorie : Tables (VPX, Future Pinball), Frontons (directB2S, image de fronton), Médias du front-end (un par type : wheel, playfield, backglass, DMD, topper, audio...) et Compléments (PuP-Pack, AltSound, couleurs du DMD, POV, configuration DOF, musiques). Cyber Pinball propose la catégorie d'après le fichier ; tes brouillons d'avant restent valides.
- Catalogue des créateurs : tu coches les propriétés de ta création (simulateur, version de VPX, usage borne, bureau, VR ou écran seul, 2 ou 3 écrans, DMD, nature originale, recréation ou mod avec son auteur d'origine). Ce que Cyber Pinball lit dans tes fichiers (version de VPX, format et définition d'un média) est déjà rempli.
- Catalogue des créateurs : "Filtrer..." dans l'avant-première montre seulement les créations qui répondent à tes critères : catégorie, simulateur, usage, écrans, format des médias, nature, jeu de la base VPS.
- Catalogue des créateurs : les tables compatibles se cherchent dans toute la base VPS, aux flippers comme au clavier, même celles que tu n'as pas sur ce PC, avec au besoin la version précise de la table (auteur et version). À l'installation, Cyber Pinball retrouve ta table par son jeu VPS, y range les médias sous le nom qu'elle attend, ou te dit quelle table installer d'abord.
- Catalogue des créateurs : l'adresse de téléchargement d'un fichier se donne à sa ligne ("Donner l'adresse de ce fichier..."), l'alerte nomme les fichiers qui n'en ont pas, "Ajouter un lien de page..." précise qu'un lien n'est pas l'adresse d'un fichier, et un lien qui porte le nom d'un fichier de la liste t'est proposé comme son adresse.

### 0.2.7-essai.128 · 2026-12-16

- Roue : le médaillon du Catalogue se place par défaut juste après le Juke-box (à sa gauche) ; une borne qui avait gardé l'ancien ordre par défaut le voit passer, un ordre rangé par le joueur n'est jamais touché.

### 0.2.7-essai.127 · 2026-12-15

- Le registre du Catalogue des créateurs peut tourner sur son propre serveur : les bornes y sont renvoyées sans rien changer pour toi, et si le serveur ne répond pas, la borne garde le dernier catalogue signé qu'elle a lu.

### 0.2.7-essai.126 · 2026-12-15

- Statistiques en direct : le détail à la minute, par heure et le relevé du réseau peuvent désormais être archivés sur le serveur de Cyber Pinball sans limite de durée ; le service ne les efface qu'une fois archivés, avec un plafond de 7 jours si l'archivage est en panne (aucun effet pour les joueurs).

### 0.2.7-essai.125 · 2026-12-15

- Reprise d'une installation : sur un disque sans liens physiques (exFAT, FAT32, dossier réseau), Cyber Pinball ne promet plus des liens NTFS. L'annonce avant analyse et le plan d'ajout disent que ce disque ne permet pas les liens, la place à écrire est comptée en entier, et le conseil d'installer Cyber Pinball sur l'autre disque n'est plus donné quand il ne servirait à rien.
- Roue : le médaillon du Catalogue des créateurs (l'échoppe, avec ses trois étagères de tables, de disques et d'images qui défilent) apparaît sur les PC invités à l'avant-première ; Valider l'ouvre, avec « Mon espace créateur » pour déposer et suivre. Il se règle, se place et se masque dans « Médaillons de la roue ».

### 0.2.7-essai.124 · 2026-12-15


### 0.2.7-essai.123 · 2026-12-15

- La fiche d'une table est plus courte : les autres façons de jouer (à plusieurs, une autre version, avec un ami, partie en direct, défi) sont réunies dans "Autres façons de jouer…", et le favori rejoint tes collections dans "Favoris et collections…".
- Sur la fiche, "Jouer" dit ce qui va se lancer : la version de la table, celle de VPX et le pré-réglage.
- Les crédits sont maintenant la dernière page du livret "Prospectus, règles et crédits".
- "Gérer la table" est rangé en quatre familles : contenu de la table, au lancement, sur la roue, entretien.
- En mode invité, les crédits d'une table s'ouvrent : l'entrée était affichée mais répondait "Verrouillé".

### 0.2.7-essai.121 · 2026-12-15

- Tables Stern SPIKE 2 (UnSpike) : la mise en route de la machine Stern (langue, Free Play, volume) se fait maintenant à la fin de l'installation de la table, sur l'écran du parcours UnSpike, avec ce qui se passe et le temps écoulé. Elle ne tourne plus jamais pendant que tu es sur la roue, qui ne ralentit donc pas. Annulée, coupée ou pour une table installée avant cette version, elle se fait au début de ta première partie, derrière l'écran de chargement, ou à la demande depuis le parcours.

### 0.2.7-essai.120 · 2026-12-15

- Communauté : l'onglet "Mon profil" propose "Mon espace créateur" aux comptes de créateur du Catalogue, pour déposer et suivre ses créations.

### 0.2.7-essai.119 · 2026-12-15

- Catalogue des créateurs : un créateur dont le compte a été créé sur ce PC retrouve sa place pour publier même si la borne n'en avait pas gardé la trace ; le service dit quel PC dépose, et la borne le relit à l'ouverture du Catalogue.

### 0.2.7-essai.118 · 2026-12-15

- Tables Stern SPIKE 2 (UnSpike) : la première partie d'un jeu démarre bien plus vite. La mise en route de la machine Stern (langue, Free Play, volume), qui ajoutait 30 à 50 s à cette première partie, se fait maintenant hors partie, quand Cyber Pinball est sur le menu et qu'aucune partie ne tourne. Si tu lances une table pendant cette préparation, elle s'arrête proprement avant ta partie, ou ta partie la reprend si c'est le même jeu.
- Le journal donne la durée de chaque étape du démarrage d'une table UnSpike (VPX, rattachement du jeu Stern, lecture des contacts, boutons rendus) : utile pour signaler un chargement lent.

### 0.2.7-essai.117 · 2026-12-15

- Nouvelle vue « Récents », en tête de l'écran Téléchargements : tout ce que tu as téléchargé, du plus récent au plus ancien, où qu'il ait été rangé (téléchargements de Cyber Pinball, fichiers rangés à leur place dans une table, Téléchargements de Windows des 30 derniers jours). Un fichier déplacé ou effacé disparaît simplement de la liste.
- Chaque fichier de Récents dit où il en est : installé, en attente, ou installation à reprendre, avec le geste pour la reprendre ou l'ajouter à un jeu.
- Le sélecteur de fichiers s'ouvre sur « Récents », filtré selon ce que tu cherches.

### 0.2.7-essai.116 · 2026-12-15

- UnSpike : quand la carte SD reçue n'est pas celle de la table, le parcours nomme le fichier qui vient d'arriver dans Téléchargements, plus une ancienne carte d'une autre table restée là. Il redisait jusqu'ici le même fichier à chaque recherche.
- La note de la 0.2.7-essai.114 parlait des versions d'essai 109 à 112 : la 113 était elle aussi partie sans le VPX corrigé. Sur ces versions, un lanceur analogique pouvait de nouveau lancer la bille sans force sur certaines tables ; la 114 et les suivantes remettent tout en place.

### 0.2.7-essai.115 · 2026-12-15

- Catalogue des créateurs : un créateur invité publie une première création depuis son PC (Nouveautés › Le Catalogue des créateurs, « Publier une création… »). Les fichiers restent chez lui : seules leur adresse, leur taille et leur empreinte partent, et « Mes créations » dit si elle est à contrôler, publiée ou refusée avec son motif. Il peut la retirer.
- Catalogue des créateurs : un PC invité voit les créations publiées dans « Voir le Catalogue en avant-première » et les installe, chaque fichier vérifié avant d’être rangé. Quand le site du créateur veut qu’on passe par sa page, elle s’ouvre dans le navigateur.
- Catalogue des créateurs : les images d'aperçu s'affichent dans la liste des créations, sur leur fiche et en grand.
- Catalogue des créateurs : une création porte jusqu’à quatre liens (vidéo, forum, page de l’auteur) et ses tables compatibles, huit au plus ; la fiche dit lesquelles sont sur ce PC.
- Catalogue des créateurs : les PC invités réagissent à une création et la commentent, l’auteur répond, masque sur sa création, et chacun peut signaler à l’équipe.

### 0.2.7-essai.114 · 2026-12-15

- Un fichier vidéo de PuP-Pack endommagé n'affiche plus aucun message à la fin de la partie : le lecteur le saute seul, la table se joue comme d'habitude et la trace reste dans le journal de la borne.
- "Récupérer" ne reste plus bloqué sur la vérification de Cloudflare ("Un instant…", case "Vérifie que tu es humain") de VPForums et de VPUniverse : le navigateur intégré se présente désormais tel qu'il est, et la case passe après ton clic, souvent toute seule.
- Si la vérification revient quand même sans fin (3 fois, ou plus de 30 secondes), le bandeau le dit et te propose "Ouvrir dans mon navigateur" : télécharge le fichier là-bas, et "Surveiller Téléchargements" le retrouve. Le constat est noté au journal pour les rapports.
- La ligue arrive dans l'Arène : une saison d'essai de 4 semaines, avec 3 tables par semaine et la même version pour tous. L'onglet reste grisé jusqu'à l'ouverture de la première saison.
- Chaque semaine : 1 point par joueur battu plus 1 point pour avoir joué, et tes 2 meilleures tables comptent.
- Une table de la semaine qui te manque s'installe depuis sa fiche, et les inscrits votent pour l'une des tables suivantes.
- Les versions d'essai 0.2.7-essai.109 à 112 étaient parties sans le VPX corrigé de Cyber Pinball : les parties tournaient avec le VPX officiel, et des défauts déjà corrigés revenaient (erreurs de script sur certaines tables, vidéos des PuP-Packs saccadées). Il est de retour, reposé tout seul au démarrage, et une version ne peut plus partir sans lui.
- Sur les tables qui recopient une vidéo de leur PuP-Pack sur le plateau ou le fronton (Back to the Future), cette vidéo ne bouge plus par à-coups et ne se dédouble plus : la copie n'était redessinée qu'au rythme du script de la table (25 fois par seconde) alors que le jeu tourne à 120 images par seconde. Elle est maintenant redessinée à chaque image, en reprenant l'image que montre le fronton : les vidéos du fronton ne saccadent plus par moments derrière le cadre.
- Score en direct de près de 480 ROM de plus : les tables Bally, Stern et Gottlieb anciennes (mémoire de 4 bits) et les Data East récentes (Star Wars, Lethal Weapon 3…), dont le score était refusé, sont maintenant relevées à chaque partie que tu joues seul.
- Roue des tables : la table centrée montre ses scores, un instant après l'arrêt de la roue. Une fenêtre en tuiles au-dessus de la roue (par défaut) donne ton record avec ta place dans le monde, le record de la borne (tous les profils, avec son joueur) et le record du monde (avec son nom et son drapeau), puis ta place dans le monde, ton pays et chez tes amis, et le joueur à battre avec l'écart. Au bureau, les tuiles s'empilent dans le cadre du plateau.
- Réglage Menu système › Tables › Roue › "Scores de la table" : Fenêtre (défaut), Complet (les trois records, puis le score à battre pour gagner une place dans le monde, dans ton pays et sur la borne, avec ce qu'il te manque), Bande (une seule ligne compacte au-dessus de la roue) ou Masqués.
- Rien n'apparaît pendant un défilement rapide, au chargement d'une table ni sur un écran de chargement ; les scores ne prennent aucun bouton des flippers. Une table jamais jouée affiche "Pas encore joué" et ce qu'il faut pour entrer au classement ; hors ligne, le record du monde reste visible, grisé, avec "Hors ligne".

### 0.2.7-essai.113 · 2026-12-14

- Importer beaucoup de tables ne s'arrête plus sur chaque question (jeu VPS, option d'un PuP-Pack, version d'une table déjà installée) : au-delà de 3 questions, "Installer" prend le choix proposé, et "Tables à confirmer" (dans "Ajouter une table") les reprend ensuite, une par une ou toutes à la fois, sans rien réimporter.
- Le plan d'un grand import ne détaille plus toutes les tables : il en montre 12 et annonce combien d'autres suivent.
- Après un import de plus de 3 tables, tu choisis : vérifier chaque table avant sa première partie (les réparations qui ne demandent rien sont appliquées, et la partie ne s'arrête que si une question bloque), ou vérifier maintenant, table par table.

### 0.2.7-essai.112 · 2026-12-14

- Partie à plusieurs sur la borne : le score de chaque joueur part maintenant au classement en ligne, sous son propre profil. Plus besoin de changer de profil. Les scores partent quand tu quittes le bilan ("Retour à la roue" ou "Revanche"), pour te laisser le temps de corriger les joueurs.
- Ce qui ne part pas : le score d'un invité, celui d'un profil Enfant, et celui d'un profil jamais mis en ligne.
- Jouer à plusieurs : un profil Enfant qui n'a pas le droit de jouer la table reste affiché dans le choix des joueurs, avec la raison, au lieu de disparaître.
- "Qui a joué ?" ne demande plus s'il faut enregistrer les scores : ils sont toujours gardés. Choisis les joueurs, puis "Voir le bilan". Pour ne donner un score à personne, mets sa place sur "Invité".

### 0.2.7-essai.111 · 2026-12-14

- "Reprendre l'import" et les opérations longues disent maintenant pourquoi elles se sont arrêtées en français et avec quoi faire, au lieu du texte anglais de Windows : "Le disque D: est plein : libère de la place, puis réessaie." (disque plein, accès refusé, fichier utilisé par un autre programme, fichier disparu, disque qui répond mal, changement de disque impossible).
- Un code d'erreur que Cyber Pinball ne connaît pas garde son texte d'origine, précédé de "Erreur du système (code)". Le journal de l'import garde toujours le texte brut pour le diagnostic.

### 0.2.7-essai.110 · 2026-12-14

- Reprendre des tables d'une autre installation : l'annonce de la place disque tient sa promesse, mesurée sur 1 500 tables avec des PuP-Packs de plusieurs milliers de fichiers (9 à 12 s sans limite, jusqu'à 33 s à disque froid). Elle s'affiche au bout de 3 secondes, marquée "Estimation en cours", d'après des tables prises sur toute la liste ; la mesure continue en fond sans bloquer l'écran, puis le chiffre complet la remplace. Cocher une table de plus ne relit plus aucun dossier.
- Un import de tables coupé puis repris ne perd plus rien : après la copie, le cadrage d'origine, les réparations des PuP-Packs, la version du menu d'origine, les médias de VPinMediaDB et les collections des listes de Popper sont refaits pour les tables reprises, comme dans un import sans coupure.
- Ces étapes sont notées sur le disque une à une : une coupure au milieu, puis "Reprendre l'import", refait seulement ce qui manque. Si la copie était finie mais pas ses étapes, "Reprendre l'import" est proposé quand même, avec le nombre de tables concernées.
- "Abandonner l'import" efface aussi la trace de ces étapes ; ce qui est installé reste.

### 0.2.7-essai.108 · 2026-12-14

- Nouveau pré-réglage de VPX « Léger », plus fluide que Performance, pour une carte graphique qui sature (playfield 4K, tables lourdes) : l'image est calculée à 75 % puis agrandie et les textures sont limitées à 2048 pixels, ce qui réduit beaucoup la mémoire vidéo. Un peu moins net. Menu système > Ma borne > VPX > Pré-réglages. En quittant Léger, ta propre limite de textures revient.
- Le mode Auto peut maintenant descendre jusqu'à Léger quand la carte graphique sature encore en Performance, et remonter dès que la marge revient. Il ne démarre jamais en Léger.
- Quand une table rame parce que la carte graphique est saturée, le diagnostic le dit, avec sa charge, et te propose un pré-réglage plus léger.
- Chaque table peut avoir son propre pré-réglage de VPX : Auto, Léger, Performance, Équilibré, Qualité, Ultra ou Personnalisé, sinon elle reste « Comme la borne ». Le choix se fait sur la fiche de la table, dans le menu en partie (pour la partie suivante) ou dans Menu système > Ma borne > VPX > Pré-réglages > Par table. Les autres tables gardent le pré-réglage de la borne.
- Le réglage de la borne n'est jamais modifié pour une table : la partie se joue avec une copie des réglages de VPX, et ce que tu changes dans VPX pendant la partie est ensuite repris par la borne.
- En mode Auto, chaque table apprend son propre niveau : une table lourde descend seule sans rendre les autres moins belles, et la borne suit le niveau de la plupart des tables. Une table réglée sur un mode fixe n'est jamais mesurée.
- Quand une table rame parce que la carte graphique est saturée, le diagnostic propose un bouton qui passe cette table seule en mode plus léger.

### 0.2.7-essai.107 · 2026-12-14

- Le chargement d'une table ne se fige plus au bout de quelques secondes sur les machines concernées : la vidéo et la musique du chargement s'arrêtaient de 3 à 7 secondes quand VPX ouvrait ses fenêtres, parce que le décodeur vidéo de la carte graphique (pilote ancien : constaté sur une borne au pilote NVIDIA de 2020) ralentissait alors à une dizaine d'images par seconde. Cyber Pinball constate l'arrêt (un lecteur figé alors que son fichier est déjà en mémoire), le note sur cette machine seulement et démarre ensuite en décodage logiciel, sans ce défaut : seul le premier chargement qui fige reste visible. Le journal le dit ("Vidéo : décodage logiciel"), et la variable CYBERPINBALL_DECODAGE_MATERIEL=1 rétablit le décodeur de la carte ; une nouvelle version de Chromium le réessaie d'elle-même. Les machines qui n'ont jamais figé ne changent pas. Le journal dit aussi, pour chaque écran, les arrêts du chargement et les lecteurs figés.
- Un fichier vidéo ou son endommagé dans un PuP-Pack ne fige plus l'écran de la table pour toute la partie (Back to the Future : 704 Ko de zéros dans BackToGlass01.mp4, qui laissait le fond de l'écran fixe une partie sur quatre). VPX abandonne le fichier illisible avec une seule ligne au journal ("Damaged media file") au lieu d'une ligne par paquet, ne le rejoue plus et laisse jouer les autres. Après la partie, Cyber Pinball nomme le fichier abîmé au joueur (dans Back to the Future, ce fichier est abîmé dans le pack distribué lui-même : un nouveau téléchargement ne le répare pas forcément).

### 0.2.7-essai.106 · 2026-12-14

- Le bouton Mode nuit de l'interface ne peut plus être un bouton du jeu (Exit, Start…) : le mode nuit marche aussi en partie, et un même bouton faisait les deux (par exemple, chaque sortie de partie allumait ou éteignait le mode nuit). L'assistant refuse ce doublon ; un bouton du jeu relevé sur cette touche la reprend, et l'assistant le dit. Une borne déjà réglée ainsi n'en tient plus compte : relève le mode nuit sur un autre bouton.

### 0.2.7-essai.105 · 2026-12-14

- Importer tout le dossier Tables d'une autre installation ne range plus des dizaines de jeux sous le nom d'un seul : le fronton d'une table ne fait plus reconnaître les autres comme ce jeu-là.
- Un dossier où un ancien import a mélangé plusieurs jeux est signalé par le diagnostic, qui rend son dossier à chacun en une seule réparation ; en attendant, la roue garde un médaillon par jeu.
- L'installation des tables ajoutées se fait table par table, avec un journal écrit sur le disque après chaque étape : une coupure (disque plein, fermeture, plantage, veille) ne laisse plus de table à moitié installée.
- Au lancement suivant, et dans "Ajouter une table", "Reprendre l'import" repart exactement là où la copie s'était arrêtée : ce qui est fini n'est pas refait, la table interrompue est terminée sans doublon. "Abandonner l'import" garde ce qui est installé.
- La progression indique la table en cours ("table 12 sur 480") et la taille déjà traitée.
- Les fichiers sont copiés sous un nom provisoire puis renommés : aucun fichier tronqué n'apparaît sous son vrai nom. Ton installation d'origine n'est jamais modifiée.
- Le diagnostic des tables repère et supprime les fichiers provisoires restés d'une copie interrompue.
- UnSpike : la page de Stern est expliquée avec ses propres noms (« JAWS Premium » ou « JAWS Limited Edition », pas « JAWS Pro ») au lieu du nom du fichier, qu'elle ne montre pas.
- UnSpike : une carte d'une autre édition (JAWS Pro pour la table JAWS 50th Anniversary) est dite clairement, avec celle qu'il faut reprendre ; « Chercher à nouveau » répond toujours à l'écran.

### 0.2.7-essai.104 · 2026-12-14

- Tables sans ROM (tables originales et tables refaites en script) : le score de chaque partie est relevé pendant le jeu dans les variables du script de la table, comme pour une table à ROM. Chaque partie compte, même sans entrer au tableau d'honneur, et une partie quittée en cours garde son dernier score. Il faut le VPX corrigé de la série 27 ; une table dont le script est illisible essaie les noms les plus courants, et une table VPinSPA n'est pas concernée.
- VPX corrigé, série 27 : VPX lit pendant la partie les variables globales du script que Cyber Pinball lui demande, sans exécuter aucune fonction de la table, et écrit leurs valeurs dans un fichier relu par Cyber Pinball.

### 0.2.7-essai.103 · 2026-12-14

- Médias en partie : un seul jeu de règles décide ce que montre chaque écran (fronton, DMD, topper), d'après ce que la table apporte (PuP-Pack, .directb2s, score, médias). Le score ne s'affiche plus deux fois, un écran n'est plus laissé noir quand la table a de quoi le remplir, et tes choix (PuP-Pack seul, score seul, DMD masqué) sont toujours respectés.
- Les versions d'un même jeu rangées dans le même dossier ne forment plus qu'un médaillon sur la roue, avec l'habillage de la version par défaut (le plus grand numéro de version, ou celle que tu choisis) ; deux jeux homonymes d'un même dossier restent séparés, et scores, favoris, statistiques, collections et défis restent par version.
- Fiche > « Version » : lance une autre version du jeu, ou la fait devenir celle de la roue ; le choix est gardé dans le .info du dossier.
- Médias du jeu : quand le dossier tient plusieurs versions, chaque média s'enregistre pour toutes les versions ou pour cette version seulement, sans toucher aux médias des autres ; la carte dit s'il est commun ou propre à la version.

### 0.2.7-essai.102 · 2026-12-14

- Reprendre des tables d'une autre installation : dès que tu coches des tables, avant toute analyse, Cyber Pinball dit ce que l'import fera du disque. Même disque : liens physiques NTFS, presque aucune place en plus. Autre disque : les fichiers seront dupliqués, avec la taille estimée, la place libre avant et après (par exemple "C: passera d'environ 820 Go libres à 340 Go") et le moyen d'éviter la copie. L'estimation se fait en quelques secondes, même pour 1 500 tables ; le plan d'ajout garde le calcul exact et dit aussi la place libre après l'import.

### 0.2.7-essai.101 · 2026-12-14

- UnSpike : le score de la partie se lit maintenant sur les seuls cadres de score en bas de l'écran (un cadre par joueur), découpés, agrandis et nettoyés (bordures, virgules et décor effacés), au lieu de l'image entière : sur une vraie partie de Guardians of the Galaxy, les scores 1 220 et 9 803 710 sont lus, les écrans d'attente ne donnent rien, et à plusieurs joueurs aucun score n'est pris.

### 0.2.7-essai.100 · 2026-12-13

- Tables UnSpike (flippers Stern SPIKE 2) : le score de chaque partie est lu sur l'image de l'écran du jeu (copie de la fenêtre en mémoire, reconnaissance de texte de Windows, rien d'affiché) et rangé sur la fiche de la table comme pour les autres tables. Au moindre doute (plusieurs scores à l'écran, score qui baisse, lecture instable), aucun score n'est gardé et une ligne du journal le dit.
- Lecture du score de l'écran : quelques images de diagnostic (celles que la reconnaissance a reçues, avec ce qu'elle a lu) sont gardées dans le dossier tmp\unspike-dmd des données, pour ajuster la lecture sur la vraie police des jeux SPIKE 2.

### 0.2.7-essai.99 · 2026-12-13

- Ajout de tables : l'analyse d'un gros import (des centaines de tables reprises d'une autre installation) est beaucoup plus rapide. Le script de chaque table est lu directement dans le .vpx, sans lancer VPX ni copier la table quand elle vient d'un autre disque ; VPX ne sert plus qu'aux rares scripts protégés. L'écran indique l'avancement (« 12/480 »).
- Menu système : un champ « Rechercher dans les paramètres… » en tête, au-dessus de « Tables », avec sa loupe et un filet dessous ; il s'allume en vert quand tu le choisis. « Rechercher » reste aussi dans Aide et infos.
- Le Menu système s'ouvre toujours sur « Tables », jamais sur le champ de recherche ni sur la dernière entrée choisie.
- Contrôle parental : le PIN du profil principal peut maintenant être supprimé (Paramètres du contrôle parental > Supprimer le code PIN). Sans PIN, « Qui joue ? » ouvre le profil principal sans rien demander. Si un profil Enfant existe, l'écran de confirmation te prévient qu'il pourra passer sur le profil principal.

### 0.2.7-essai.98 · 2026-12-13

- Une table UnSpike (flipper Stern SPIKE 2) enregistre ses records seulement quand on passe par le menu opérateur de la machine : le score de chaque partie n'y est pas. Pendant une partie, Cyber Pinball note désormais au journal les fichiers de la machine qui changent (nom, taille, heure), sans rien y écrire, et garde une copie du contenu des petits fichiers du dossier "dump" dès qu'ils ne sont plus vides. Cela sert à trouver où la machine laisse le score ; aucun score n'est encore tiré de ces fichiers.
- Le petit DMD à points ne revient plus en double sur le FullDMD d'un .directb2s qui affiche déjà le score (Back to the Future) : quand le .ini de la table a été remplacé (à l'import par exemple), la ligne qui coupe l'incrustation est remise avant chaque partie.
- « Oui » choisi pour « DMD dans le cadre du FullDMD » dans les réglages d'une table reste écrit dans son .ini, même égal au réglage général : ton choix n'est plus confondu avec une ligne perdue.

### 0.2.7-essai.97 · 2026-12-13

- Fluidité : la roue ne relit plus les fichiers de l'installation de VPX à chaque carte. Sur une grosse bibliothèque, le défilement rapide ne fige plus l'appli aussi longtemps (pire arrêt relevé hors écran : 12 s avant, environ 5 s).

### 0.2.7-essai.96 · 2026-12-13

- Jouer à plusieurs : à la fin de la partie, le tableau de fin offre la revanche sans quitter la table. Une fois les initiales validées, Valider (le bouton de l'interface réglé par le joueur) lance la revanche et Retour sort, et le tableau nomme chaque bouton. La revanche réinscrit les mêmes joueurs toute seule, sans relancer VPX, le perdant commence, et Start reste condamné. Chaque partie garde son ordre : scores, XP et face-à-face vont au bon profil, sans compter une partie deux fois. Sans inscription automatique suivie au relevé, rien n'est offert et le bilan reste comme avant.

### 0.2.7-essai.95 · 2026-12-13

- Fluidité : le démarrage et la roue sur une grosse bibliothèque (1 400 tables) ne se figent plus plusieurs secondes. L'inventaire des tables ne teste plus l'existence de chaque fichier `.info` un par un, la liste des dossiers de médias n'est plus recalculée à chaque image affichée, et le fichier des profils n'est plus interrogé des centaines de fois par seconde.
- Fluidité : le contrôle des médias que tu partages avec tes amis est gardé d'un lancement à l'autre : l'appli ne rouvre plus chaque image et chaque vidéo de ta bibliothèque à chaque démarrage, seulement celles qui ont changé.

### 0.2.7-essai.94 · 2026-12-13

- Les animations vidéo d'un PuP-Pack affichées à la fois sur le backglass et sur le plateau (Back to the Future) ne reviennent plus en arrière : VPX ne mettait à jour qu'une des deux copies de l'image, l'autre rejouait d'anciennes images en boucle.

### 0.2.7-essai.93 · 2026-12-13

- Fluidité : l'ouverture des classements (monde, pays, amis) ne fige plus l'appli. Sur une grosse bibliothèque (1 369 tables, 3 470 scores relevés sur une vraie borne), le calcul passait de plus de 20 secondes cumulées à une fraction de seconde, et les arrêts de plusieurs secondes de la roue et du menu disparaissent.
- Fluidité : les profils, les dimensions des images et les tables d'un ami ne sont plus relus sur le disque à chaque carte de la roue ou à chaque ouverture de fiche ; ils sont relus seulement quand le fichier change.

### 0.2.7-essai.92 · 2026-12-13

- Jouer à plusieurs : pendant la partie, le bouton Start du joueur n'atteint plus la table, pour qu'aucun joueur imprévu ne s'invite. Il revient après la dernière bille, pour valider les initiales, et si l'inscription automatique n'aboutit pas. Si Cyber Pinball ne peut pas relayer le bouton (manette inconnue de la borne) ou lire la table, Start reste actif et le journal le dit.
- Jouer à plusieurs : le message d'inscription annonce le nombre de joueurs réellement relevé sur la table, plus seulement le nombre choisi.
- Table Stern : l'écran de chargement reste animé jusqu'à ce que le jeu soit prêt, au lieu d'une image figée.
- Tables SPIKE 2 jouées avec UnSpike : un score entré au tableau des records de la machine (Grand Champion et 4 meilleurs) arrive maintenant au tableau des scores de la fiche, avec ses initiales. Les records posés d'origine et les champions de mode ne comptent pas.
- La version « (UnSpike) » et la table d'origine ont des scores séparés.
- Le FullDMD du fond (.directb2s) revient quand il a ses propres afficheurs du score, comme le panneau « Destination Time » de Back to the Future : depuis les dernières préversions, le PuP-Pack le recouvrait. Les tables déjà touchées se réparent toutes seules au lancement.
- Le choix entre ce FullDMD, le PuP-Pack, ou le PuP-Pack avec le score se fait pendant la partie, dans les réglages du DMD, aussi sur les tables dont la ROM lance le PuP-Pack.

### 0.2.7-essai.91 · 2026-12-13

- UnSpike / SPIKE 2 : tes bandes de LED réagissent maintenant au jeu de la machine Stern (bobines, contacts, flippers) avec les effets de Cyber Pinball. Tes autres toys (contacteurs, moteurs) gardent ta config DOF, et le journal dit combien d'événements avaient un effet.

### 0.2.7-essai.90 · 2026-12-13

- Le score s'affiche de nouveau sur le DMD des tables dont le PuP-Pack est lancé par la ROM (Back to the Future) : depuis les dernières préversions, le pack recouvrait le score. Le pack et le score sont dessinés ensemble, et la ligne de réglage revient dans le menu en partie.
- Pendant une partie, si une fenêtre du front-end passe devant le fronton, le DMD ou le topper de VPX, elle repasse derrière toute seule, et le journal le signale.

### 0.2.7-essai.89 · 2026-12-13

- Scores de l'Arène : "Classement des joueurs" et "Toutes les tables" passent au-dessus de tes tables, pour y accéder directement.
- "Toutes les tables" ne montre plus que les tables qui ont un score, avec ta place en colonne, le premier de chacune et le nombre de joueurs.

### 0.2.7-essai.88 · 2026-12-13

- Jouer à plusieurs : Cyber Pinball inscrit lui-même les joueurs choisis au départ de la table (crédit puis Start) ; ils se relaient ensuite bille par bille. Sur une table dont le nombre de joueurs n'est pas lisible, appuie une fois sur Start : les autres sont ajoutés.

### 0.2.7-essai.87 · 2026-12-13

- Jouer à plusieurs : pendant la bille, le fronton montre qui joue, sa bille, son score et ce qu'il reste à rattraper, et le dit quand on passe en tête.
- Jouer à plusieurs : entre deux billes, un grand tableau annonce à qui le tour ; avant le début, « Appuie sur Start » tant qu'un joueur choisi n'est pas entré.
- Jouer à plusieurs : à la dernière bille, le score qu'il faut pour gagner ; à la fin, le face-à-face sur la table et la revanche, le perdant commençant.
- Jouer à plusieurs : le DMD reprend l'essentiel quelques secondes quand il montre l'écran de score.

### 0.2.7-essai.86 · 2026-12-13

- Les Nouveautés gardent toutes leurs entrées : au-delà de 24, une page suivante montre les plus anciennes, et "Les pré-réglages de VPX" revient dans la liste.
- Jouer à plusieurs : le bouton Valider de l'interface confirme le joueur choisi, et Retour referme, même quand ces boutons ne sont ni Start ni Exit.

### 0.2.7-essai.85 · 2026-12-13

- Arène, onglet Scores : tes tables s'affichent directement, en colonnes, la place la plus facile à prendre d'abord. La table visée montre les deux joueurs devant toi, les deux derrière et l'écart exact à combler.
- Valider sur une table ouvre son classement autour de toi : les flippers montent et descendent rang par rang, ta ligne reste visible, et Valider propose de jouer, de défier un joueur ou de changer de vue.
- Le classement affiché réunit les versions d'un même jeu ("autre version" les signale) et un filtre revient à la tienne. XP, badges et défis se comptent toujours sur la version exacte.

### 0.2.7-essai.84 · 2026-12-13

- Installation de VPX réparée : les auteurs de VPX ont retiré de leur page la 10.8.1-5436 et la bêta 10.9.0-7267, et l'installation s'arrêtait sur « Téléchargement impossible (HTTP 404) ». Cyber Pinball garde maintenant une copie inchangée de chaque VPX qu'il installe et la prend quand l'adresse officielle ne répond plus ; l'empreinte du fichier est toujours vérifiée. Merci au joueur qui l'a signalé (issue 26).

### 0.2.7-essai.83 · 2026-12-13

- Tables Stern SPIKE 2 (UnSpike, essai) : à la première partie, Cyber Pinball passe lui-même la mise en route de la machine Stern, hors de ta vue. Il pose ta langue, la partie gratuite (Free Play) et un volume conseillé. Une machine que tu avais déjà réglée n'est pas touchée.
- Ces réglages se changent aux flippers dans l'onglet « Machine » des réglages de la table, avec retour aux réglages de Stern.
- « Volume de la table » et « Volume de la musique et des voix » agissent aussi sur le son du jeu Stern.
- Au lancement d’une table Stern, l’écran de chargement reste sur le plateau jusqu’à ce que la machine accepte les boutons. Un Start appuyé avant est ignoré.
- Plus de bille qui part toute seule au démarrage de la machine Stern.
- Bouton d'action des tables Stern : ta borne n'a pas de bouton Lockbar réglé ? C'est le MagnaSave gauche qui le fait, et l'aide de la partie le dit. Avec un bouton Lockbar, rien ne change.

### 0.2.7-essai.82 · 2026-12-13

- Jouer à plusieurs sur la même borne : sur la fiche d'une table VPX, « Jouer à plusieurs » réunit deux à quatre profils ou invités ; chaque score et son XP vont au bon profil.
- Après une partie à plusieurs, « Qui a joué ? » demande à qui va chaque score s'ils n'ont pas été choisis, et le bilan permet de corriger les joueurs ou de prendre sa revanche.
- Les toys et les LED remarchent sur les tables sans ROM quand le score s'affiche sur l'écran du DMD : depuis l'essai 63, Cyber Pinball ne recevait plus les effets DOF de ces tables, et plus rien ne bougeait ni ne s'allumait en dehors des boutons.
- DOFLinx avec **Pinball FX3** : le jeu est maintenant suivi aussi sous son nouveau nom, "Pinball FX Classic" ; sans cela, aucune LED ne s'allumait. Rien à refaire : la configuration se corrige à la prochaine partie.
- DOFLinx avec **Pinball FX** : quand DOFLinx est coupé dans les réglages du jeu, l'écran "DOFLinx" le dit, et "Activer pour Pinball FX" le rallume. Plus besoin de passer par les réglages du jeu.
- DOFLinx n'est plus lancé pour un jeu que tu n'as pas activé sur son écran.

### 0.2.7-essai.81 · 2026-12-13

- Le backglass affiche de nouveau les scores des tables sans ROM (Aztec et la plupart des tables électromécaniques) : il gardait ses rouleaux à zéro. Les afficheurs à segments de ces tables s'allument aussi.

### 0.2.7-essai.80 · 2026-12-12

- En bêta : la Vision 3D accepte la Kinect pour Xbox One (et Kinect pour Windows v2), avec son adaptateur PC et un port USB 3. Cyber Pinball propose d'installer le pilote de Microsoft depuis l'écran Vision 3D. Pas encore essayée sur un vrai capteur : vos retours sont les bienvenus.

### 0.2.7-essai.79 · 2026-12-12

- Borne dédiée : sur un Windows en français (et dans toute autre langue que l'anglais), ton deuxième compte administrateur est maintenant reconnu. "Remplacer le bureau pour ce compte" restait bloqué, avec "Aucun autre compte administrateur", même quand ce compte existait.
- Si tu refuses une autorisation de Windows, Cyber Pinball le comprend quelle que soit la langue de Windows, au lieu d'afficher parfois une erreur.

### 0.2.7-essai.78 · 2026-12-12

- UnSpike (essai) : la nouveauté, le bouton de la fiche et le parcours parlent maintenant d'UnSpike et de SPIKE 2 ("Jouer avec UnSpike (SPIKE 2)").
- UnSpike (essai) : la fenêtre du jeu Stern s'ouvre sur l'écran du DMD (à défaut le fronton, et sur une borne à un seul écran en petit, loin des flippers), sans le guide en anglais. Déplacée par toi, elle reste où tu l'as mise. Si tu avais repris ton propre UnSpike, le bouton "Placer la fenêtre du jeu Stern" l'active (fiche de la table ou Émulateurs).
- Pendant le chargement, les points du DMD ne recouvrent plus un média FullDMD sans emplacement de DMD : ils paraissent exactement quand la roue les montre.
- La roue ne se vide plus et ne se fige plus quand tu gardes le bouton appuyé pour filer vers une table : les logos des tables suivantes se chargent d'avance, dans le sens où tu vas.
- Les logos animés, souvent très lourds, défilent avec leur première image et s'animent quand la roue s'arrête. Cette image se prépare une seule fois par logo, en arrière-plan.
- La lecture des scripts des tables pour les amis et les classements ne bloque plus l'écran, et son résultat est gardé d'un lancement à l'autre.
- Si le front-end se fige plusieurs fois de suite hors partie, le journal dit maintenant ce qui l'occupait.

### 0.2.7-essai.77 · 2026-12-12

- Navigateur intégré qui devient noir une seconde après son ouverture : Cyber Pinball ne pose plus rien sur la page tant qu'aucun téléphone ne la pilote. Si l'écran est noir pendant que tu pilotes au téléphone, il le détecte, met un petit pointeur à la place du grand calque et l'écrit dans le rapport.

### 0.2.7-essai.76 · 2026-12-12

- Applications : au bureau et sur un playfield en paysage, la grille ne passe plus par-dessus les commandes ; le QR du téléphone, inutile avec une souris et un clavier, n'y est plus affiché. Au-delà de huit cases, elle se range par pages : les flippers passent de l'une à l'autre, un clic sur les points aussi.
- Applications : un thème "Flipper virtuel" sous "Ajouter" propose VP Spreadsheet (le répertoire des tables), DOF Config Tool et World of Virtual Pinball (WoVP).
- Applications, en anglais : une application ouverte n'est plus annoncée "Downloading".

### 0.2.7-essai.75 · 2026-12-12

- DOFLinx s'installe depuis Cyber Pinball, pour que les LED, les solénoïdes et les moteurs de la borne servent aussi avec Pinball FX, Pinball FX Midnight et Pinball FX3 : Menu système > Ma borne > DMD et LED > "LED et retours (DOF)" > "DOFLinx : LED et retours de Pinball FX…", ou depuis l'écran des tables de ces jeux. Il est pris chez ses auteurs (environ 51 Mo, vérifiés par empreinte) et réglé tout seul avec la configuration de "LED et retours (DOF)", relue avant chaque partie. L'entrée apparaît si la borne a un contrôleur reconnu ou une configuration DOF.
- Sur le même écran, "Activer pour Pinball FX" ou "pour Pinball FX Midnight" copie le seul fichier que DOFLinx demande dans le dossier du jeu, et "Désactiver" le retire. Reste un réglage à faire une fois dans le jeu : Réglages > Cabinet, DOFLinx activé. "Mettre DOFLinx à jour" sert quand une mise à jour du jeu éteint les LED. Un DOFLinx que tu as installé toi-même n'est jamais modifié.
- DOFLinx et les bandes de LED : Cyber Pinball lui rend le port des LED avant de le lancer, et ne le reprend qu'une fois DOFLinx fermé. Le menu gardait ce port, et DOFLinx ne pouvait pas allumer les bandes.

### 0.2.7-essai.74 · 2026-12-12

- Écrans supplémentaires : un écran auquel tu ne donnes aucun rôle peut maintenant rester à Windows. Le bureau, tes fenêtres et la barre des tâches y restent, même pendant une partie. L'assistant te pose la question quand un écran reste sans rôle.
- Le choix se change à tout moment, sans refaire l'assistant ni relancer : Menu système, Ma borne, Configuration de la borne, Écrans, « Écrans sans rôle ». Sans choix de ta part, ces écrans restent noirs, comme avant.

### 0.2.7-essai.73 · 2026-12-12

- Diapason : choisis le bouton de chaque couloir, comme dans les autres jeux. Dans ses réglages (rubrique Jeux, « Commandes ») ou à l’accueil du jeu (« Boutons »), choisis un couloir puis appuie sur le bouton qui doit le jouer. Un bouton déjà pris s’échange, et la piste affiche le nom du bouton choisi.
- Diapason : un bouton de volume ou du mode nuit peut jouer un couloir ; pendant un morceau, il ne touche plus au son ni au mode nuit.
- « Score du DMD avec le PuP-Pack » (réglages en partie, « Réglages du DMD ») s'applique tout de suite : PuP-Pack et score, PuP-Pack seul, score seul ou automatique, le FullDMD change sous tes yeux, sans relancer la table. La place et la taille du score dans le PuP-Pack, son masquage et « Revenir au cadre du PuP-Pack » se voient eux aussi pendant la partie.
- Essai : sur la fiche d'une table Stern compatible, "Jouer avec le vrai programme Stern" installe UnSpike, te mène à la carte SD sur la page de Stern, puis ajoute à la roue une copie de la table. Ta table d'origine ne change pas. Tout ne marche pas forcément en partie.
- UnSpike se voit, s'installe et se retire avec les émulateurs (Jeux › Ajouter un émulateur).

### 0.2.7-essai.72 · 2026-12-12

- « Écrans et rôles » demande maintenant la diagonale du playfield quand sa taille est inconnue, même sans changer d'écran : certaines télés annoncent une fausse taille, et l'avertissement revenait à chaque synchronisation.
- L'avertissement « taille de l'écran inconnue » donne le chemin exact du menu où saisir la diagonale.
- Pinball FX3 : les boutons de la borne fonctionnent quand le jeu ouvre une seconde fenêtre de la même taille que la sienne. Cyber Pinball la choisissait à tort et retenait tous tes appuis.

### 0.2.7-essai.71 · 2026-12-12

- UnSpike (essai) : le moteur qui installera le programme Stern, rangera la carte et préparera une copie de la table est en place. Rien de nouveau à l'écran pour l'instant.

### 0.2.7-essai.70 · 2026-12-12

- Le score s'affiche enfin par-dessus le PuP-Pack des tables livrées avec leur pack coupé et que Cyber Pinball a rallumé (The Big Lebowski, par exemple). Ces tables passaient pour des tables sans pack : pas de score en jeu, et le réglage « PuP-Pack et score » manquait dans la page DMD du menu en partie. Il y est maintenant : automatique, les deux ensemble, le pack seul ou le score seul.
- Le score posé par-dessus un PuP-Pack tombe à la bonne hauteur : dans le cadre que le pack lui réserve. Il était dessiné en miroir, en haut quand le cadre est en bas.

### 0.2.7-essai.69 · 2026-12-12

- Nouveautés : l'image du Catalogue des créateurs montre une vraie fiche de table, avec son plateau, son fronton et son créateur.
- Jeux d'arcade : MAME reçoit enfin les boutons du pincab envoyés par Cyber Pinball. Crédit, départ, joystick et tirs répondent, et le bouton du monnayeur met un crédit.
- Jeux d'arcade : tu peux jouer à la manette, sans rien régler. Back met un crédit, Start démarre, le stick et la croix dirigent. Une deuxième manette est le joueur 2, et une manette allumée en cours de partie est reconnue.
- Jeux d'arcade : "Changer les boutons" règle aussi les boutons de la manette. Choisis l'action, puis appuie sur le bouton de ton choix. Tu peux ensuite donner les mêmes boutons à tous tes jeux d'arcade.
- Jeux d'arcade : le bouton de pause met vraiment MAME en pause, et un bouton de ton pincab ne déclenche plus une autre commande de MAME.
- Nouveautés : l'image de "Chacun son profil sur la borne" montre des joueurs avec de vrais portraits (une photo, un personnage de manga, un personnage 3D, tous inventés) au lieu d'initiales.

### 0.2.7-essai.68 · 2026-12-12

- Les tables préparées pour UnSpike (programme d’une machine Stern SPIKE 2) ou pour spike2-vpx sont reconnues : plus de fausse alerte de ROM PinMAME manquante.
- Pour UnSpike, le diagnostic signale ce qui manque avant de jouer (moteur, inscription, image de la carte SD, UnSpike.vbs, VPX 64 bits), et un message le dit au lancement au lieu d’une boîte d’erreur cachée derrière les écrans.

### 0.2.7-essai.67 · 2026-12-12

- Catalogue des créateurs : une clé d'accès perdue se remplace avec un code de récupération, depuis la borne ou le téléphone.
- Quand le téléphone et les codes sont perdus, l'équipe peut rendre le compte : une clé de récupération à usage unique se saisit sur la borne.
- "Supprimer mon compte" efface aussi le compte de créateur du Catalogue et libère son nom.

### 0.2.7-essai.66 · 2026-12-12

- Les statistiques anonymes sont complétées.

### 0.2.7-essai.65 · 2026-12-12

- Chacun son profil sur la borne : à plusieurs, chaque joueur garde ses scores, ses favoris et son niveau. Ajoute un adulte ou un enfant dans Menu système > Communauté > Profils de la borne, et "Qui joue ?" s'affiche au démarrage.
- Rien à refaire après la mise à jour : tes réglages, tes scores, ton niveau, tes favoris, ton compte en ligne, tes amis et ton contrôle parental sont déjà dans le profil principal. Tant que tu n'ajoutes personne, pas de "Qui joue ?", et ta carte de joueur comme tes scores restent ceux d'avant.
- Pour changer de joueur : la carte en haut de l'écran, "Changer de profil" en tête de Communauté, ou "Changer de joueur" dans "Quitter ou éteindre". Le tableau des scores montre alors "La famille", les joueurs de la borne entre eux.
- Un profil adulte peut avoir son code PIN. Pour un profil Enfant, tu choisis les tables, le réseau et le reste ; il n'a pas de PIN et n'ouvre pas les réglages de la borne.
- Un profil ajouté peut avoir sa propre identité en ligne : ses amis, ses messages, son niveau et ses classements, à part des tiens. Il prend le nom et le portrait du profil. Tant que tu ne le mets pas en ligne, il ne se connecte à rien. Un seul profil de la borne est en ligne à la fois.
- Le profil principal garde la main : lui seul crée un profil, en supprime un ou change son type. Il décide si un profil peut se mettre en ligne, changer de nom et de portrait, ou choisir son PIN. S'il le permet, les autres peuvent ajouter un profil, toujours de type Enfant.
- "Mode invité" a changé de place : Menu système > Communauté > Profils de la borne. On en sort maintenant aussi par "Qui joue ?", en choisissant un profil ; si un code PIN protège la borne, il est demandé pour reprendre le profil principal.
- Un code PIN refusé dit toujours pourquoi : code faux, trop d'essais (avec les secondes qui restent) ou vérification déjà en cours.

### 0.2.7-essai.64 · 2026-12-12


### 0.2.7-essai.63 · 2026-12-12

- Un PuP-Pack qui dessine tout le FullDMD (vidéo pleine, rectangle noir en bas pour le score) ne cache plus le score de la table : le pack occupe toute la zone du DMD et le score est dessiné par-dessus, dans son rectangle (la place du score que tu as réglée pour la table, sinon le cadre trouvé dans l'image du pack, sinon une bande 4:1 centrée). Il faut le plugin CyberPinballDmd de cette version ; avec un ancien plugin, rien ne change.
- Nouveau réglage par table dans "Réglages du DMD" en partie, visible seulement quand le PuP-Pack de la table dessine dans la fenêtre du DMD : "Score du DMD avec le PuP-Pack" (Automatique, PuP-Pack et score, PuP-Pack seul, Score seul). Automatique choisit "PuP-Pack et score" sur un FullDMD quand la table dessine un DMD et que le pack n'écrit pas le score lui-même, sinon tout reste comme avant. Une ligne Priority.PUP écrite dans le .ini par toi est toujours respectée en Automatique. Le réglage s'applique à la partie suivante.
- Une place du DMD enregistrée avant l'installation d'un PuP-Pack ne réduit plus le pack dans le rectangle du score : en "PuP-Pack et score", la fenêtre garde toute la zone, et "Position du DMD" dans le menu en partie règle la place du score, gardée à part.

### 0.2.7-essai.62 · 2026-12-12

- Catalogue des créateurs, avant-première : le compte de créateur se crée avec le téléphone, sans clavier ni souris sur la borne. La borne affiche un QR code, le téléphone crée la clé d'accès et garde les codes de récupération, le même nombre s'affiche des deux côtés et la borne valide. Windows Hello reste proposé en second choix.
- Les statistiques anonymes sollicitent beaucoup moins le service en ligne pour l'économiser : la borne signale sa présence moins souvent.
- Le matériel anonyme qui accompagne les statistiques est complété ; il reste coupable d'un geste avec l'option "Matériel", et le détail de l'option dit toujours ce qui part.

### 0.2.7-essai.61 · 2026-12-12

- Pare-feu de Windows : si tu as deux copies de Cyber Pinball sur le même poste (une installée et une d'essai, par exemple), la réparation automatique autorisée depuis l'une n'efface plus l'accès au réseau de l'autre. Windows redemandait cet accès à chaque démarrage, même après « Autoriser ».
- « Mes amis » et « Depuis un ami » : quand le pare-feu bloque le réseau des bornes, « Autoriser dans le pare-feu de Windows » est sur l'écran même. Un ami hors ligne y est dit « Injoignable » (borne éteinte, ou bloquée), au lieu d'accuser toujours le pare-feu.
- Santé de la borne : le pare-feu de Windows a sa ligne, juste après l'exclusion de Defender. Elle dit si Cyber Pinball est autorisé et si la réparation automatique est en place, et mène à l'autorisation.

### 0.2.7-essai.60 · 2026-12-12


### 0.2.7-essai.59 · 2026-12-12

- Le navigateur intégré (« Récupérer ») qui reste tout noir se répare seul : quand le relevé de peinture trouve la fenêtre noire (compositeur arrêté, bandeau noir ou bureau noir, jamais une simple page sombre), la fenêtre essaie l'une après l'autre d'autres présentations (fenêtre posée sur l'écran sans plein écran, puis sans premier plan absolu, puis fenêtre recréée), remesure après chacune et retient celle qui rend l'image pour les ouvertures suivantes.
- Nouveau réglage « Affichage compatible » (Ajouter une table > Comptes des sites) : la fenêtre « Récupérer » se pose sur l'écran sans plein écran ni premier plan absolu. C'est le chemin à prendre quand l'écran reste noir alors que le relevé ne voit rien d'anormal.
- Le journal donne, sur la même ligne que la lecture de la peinture, la présentation utilisée et le pilote graphique ; il dit aussi quelle présentation a rendu l'image, ou qu'aucune ne l'a fait.
- Le texte de la lecture « ok » ne prétend plus que le défaut serait après Windows : le relevé ne voit pas la sortie directe de la carte graphique, il renvoie au réglage « Affichage compatible ».

### 0.2.7-essai.58 · 2026-12-12

- Catalogue des créateurs, avant-première : un créateur invité saisit sa clé d'invitation depuis « Le Catalogue des créateurs » (Nouveautés › Essayer), au clavier à l'écran, en la collant ou depuis son téléphone.
- L'invité voit le Catalogue avant son ouverture et crée son compte de créateur avec Windows Hello (visage, empreinte ou code PIN), sans mot de passe ; dix codes de récupération lui sont donnés une seule fois.

### 0.2.7-essai.56 · 2026-12-11

- Navigateur intégré (« Récupérer ») : à l'ouverture, le journal note maintenant ce que Chromium a réellement peint (bandeau et page, séparément), si le compositeur tourne, et ce que Windows montre à cet endroit de l'écran, avec un verdict. Un écran resté noir se diagnostique ainsi sans rien demander au joueur.
- Le journal relève aussi, une fois, le moteur d'affichage (versions d'Electron et de Chromium, commutateurs actifs, écrans) et l'état de l'accélération graphique.
- Fiche technique et rapport : surcouches et logiciels de capture reconnus (RivaTuner, NVIDIA, Discord, Steam, OBS…), bibliothèques d'un antivirus ou d'une surcouche accrochées à Cyber Pinball, HDR par écran, optimisations pour les jeux fenêtrés, carte graphique choisie pour Cyber Pinball, réglages de compatibilité, protection contre les exploits, moteur d'affichage. Windows n'est toujours pas interrogé sur la liste des antivirus.

### 0.2.7-essai.55 · 2026-12-11

- Fronton B2S noir sur les tables qui recréent le serveur (Wizard of Oz, Original 2018) : quand VPX écrit « multiple B2S server are created » dans son journal, le diagnostic fait jouer à VPX une copie du script où chaque `Set Controller = CreateObject("B2S.Server")` rend le serveur déjà créé par controller.vbs, au lieu d'en ouvrir un second. La table n'est pas modifiée.
- Appels au fronton B2S par le nom d'une lampe (`Controller.B2SSetData "L1_0", 0`) : la procédure de conversion de Cyber Pinball passait ce nom par référence, et le plugin B2S de VPX, qui ne reconnaît un texte que reçu par valeur, le prenait pour un entier et refusait l'appel (« Type mismatch » à chaque lampe). Le nom passe maintenant par valeur.
- Pinball FX et Pinball FX Midnight : tu peux choisir toi-même le dossier du jeu (Menu système > Tables > Ajouter une table > Tables de Pinball FX ou de Pinball FX Midnight > Choisir le dossier du jeu…), comme pour Pinball FX3. Le dossier est vérifié et, s'il ne convient pas, la raison est dite ; il passe avant Steam, et les parties se lancent alors par l'exécutable du jeu, sans Steam. Aucune copie n'est refusée : seul le dossier que Steam a installé lui-même reste lancé par Steam. "Oublier ce dossier" revient au jeu de Steam ou d'Epic.
- DOFLinx avec Pinball FX, Pinball FX Midnight et Pinball FX3 : s'il est installé (C:\DOFLinx) et ne tourne pas déjà, Cyber Pinball le lance avant la partie et le ferme après. L'écran des tables du jeu dit ce qui manque à sa configuration pour Pinball FX et Midnight (la ligne du jeu dans DOFLinx.INI, DOFLinxTrigger.dll à côté du jeu), sans rien modifier. Pour Pinball FX3, DOFLinx ne documente pas ses réglages : ils ne sont pas vérifiés.
- Compte : "Supprimer mon compte" efface aussi les copies de secours de ce compte, et le compte neuf commence au niveau 0, sans niveau de départ calculé d'après les parties déjà jouées sur la borne.
- Mode invité : dans le coin du haut, la pastille "Verrouillé" se pose sous le cadenas et ne recouvre plus le titre ; le mot "Invité" n'y est plus écrit deux fois.
- PuP-Pack jamais chargé quand le script de la table lance son pack avec un nom vide (`cPuPPack = ""`, puis `B2SInit "", cPuPPack`, comme The Big Lebowski Pinball) : le diagnostic reconnaît ce nom laissé à remplir. S'il n'y a qu'un seul pack utilisable à côté de la table, Cyber Pinball le nomme d'office dans le .vbs de la table avant la partie, sans toucher aux autres `x = ""` du script ni aux réparations déjà posées (interrupteur `usePUP`) ; s'il y en a plusieurs, un constat les liste sans choisir ; sans pack, aucune alerte.

### 0.2.7-essai.54 · 2026-12-11

- Essais hors écran plus fiables : le relais vers le bureau caché ne charge plus toute l'application avant de se relancer, et la sortie n'attend plus l'arrêt gracieux de Chromium (aucun changement pour les joueurs).
- Vidéos du DMD : le diagnostic n'annonce plus qu'une vidéo sera réduite que si Cyber Pinball sait vraiment la lire (H.264 dans un mp4, m4v ou mov, jugé sur le contenu du fichier et non sur son extension). Les wmv, avi, webm, mkv et les mp4 d'un autre codec sont dits « restent telles quelles », avec la marche à suivre : les réencoder à 128 × 32 en gardant le même nom, la même extension et la même durée.

### 0.2.7-essai.53 · 2026-12-11

- Annonces différées : toute annonce ou tout écran qui s'ouvre seul après un délai (statistiques d'usage, écran du pare-feu après une mise à jour) passe par une seule porte, qui l'attend au repos de la roue (8 s sans entrée), jamais en pleine saisie ; en essai sans opérateur (autopilote) elle est coupée, sauf demandée. Une garde-test refuse tout contournement. Le jeu réel ne change pas.
- Fiabilité des essais : le test de Root Access a plus de marge de temps sur une machine très chargée.
- Vidéos du DMD en wmv, avi, mkv, flv ou mpg : le constat « Vidéos du DMD trop grandes » propose maintenant un bouton « Réparer ces vidéos (télécharge ffmpeg, environ 79 Mo) ». Après ta confirmation, Cyber Pinball télécharge ffmpeg une seule fois (compilation LGPL, vérifiée par somme SHA-256, rangée dans son dossier de données), ramène ces vidéos à 128 × 32 sous le même nom, et met les originaux à sa corbeille. Rien ne se télécharge jamais au lancement d'une partie ; une fois ffmpeg là, ces formats sont réduits avant la partie comme les mp4.
- PuP-Packs : le diagnostic repère un fond plein écran (underlay, backglass) listé après l'écran des vidéos dans `screens.pup`, que le plugin PUP dessine alors devant elles (The Addams Family, Stargate), et remonte sa ligne au-dessus, aussi dans la copie de chaque option. Un overlay à fenêtres transparentes reste devant, et dans le doute le cas n'est que signalé.

### 0.2.7-essai.52 · 2026-12-11

- Import des ROM : une ROM clone (xsandosa, tz_94h, jd_l1, hook_501…) arrive désormais avec sa parente, et la parente de sa parente, tirées de VPinMAME ou de la bibliothèque et liées dans chaque table qui en a besoin. Sans elles, PinMAME refusait de démarrer la table. Si la parente est introuvable, l'import et la reprise le disent.
- Diagnostic : nouveau constat « ROM clone sans sa parente », réparé en liant la parente de la bibliothèque (avant, il disait « ROM OK »).
- Reprise d'une installation : un alias de VPMAlias.txt (Predator, WaynesWorld…) n'est plus perdu quand une autre table partageait déjà la ROM, et chaque alias ou archive de ROM écartés sont expliqués dans le plan d'import.
- Pare-feu de Windows : l'autorisation se juge sur le réseau réellement utilisé. Quand Windows pose lui-même sa règle « Autoriser l'accès » sur un seul profil (Public le plus souvent), Cyber Pinball ne la juge plus « partielle » si c'est le profil de ton réseau actif ; le domaine n'est plus exigé sur un PC hors domaine, et une règle bloquante ne compte que sur les profils qu'elle couvre. La télécommande du téléphone démarre alors sans autre réglage.
- La télécommande relit le pare-feu à chaque essai d'écoute (une règle ajoutée à la main dans Windows se voit sans relancer Cyber Pinball), dit l'état réel et le profil (« autorisé que sur le réseau public, ton réseau est privé ») et propose « Autoriser dans le pare-feu de Windows » depuis son écran, puis réessaie aussitôt. Quand l'autorisation échoue, le message nomme la vraie cause : l'application ou VPX, jugés séparément.

### 0.2.7-essai.51 · 2026-12-11

- Les aperçus du cadrage s'arrêtent quand tu quittes l'écran ou lances une partie, et ne laissent plus PinUP Player ouvert (musiques en fond, avis "Ouvert pendant la partie").
- PuP-Pack prévu pour le FullDMD (écran 5 de `screens.pup` : Aerosmith option « FullDMD and Original B2S », Elvira) : il s'affiche de nouveau dans la zone DMD de la borne. La réparation du diagnostic « garder le DMD de la table devant le PuP-Pack » écrivait `Priority.PUP = 0` dans le `.ini` de la table et éteignait le pack ; elle ne s'applique plus quand la borne a un FullDMD et que le pack dessine sur l'écran 5, ni quand le DMD de jeu de la table est masqué (alphanumérique, score sur le .directb2s). Une ligne déjà posée par cette réparation est retirée seule, avant la partie ; une ligne écrite par le joueur n'est jamais touchée. Un DMD masqué n'est plus rangé hors écran quand un pack y dessine.
- PuP-Pack FullDMD (issue 22, suite) : vérifié dans le plugin PUP corrigé, un écran 5 éteint (`Off`) dont des enfants sont posés sur `"5,x,y,w,h"` est quand même dessiné dans la zone DMD (le mode du parent n'y compte pas), et le diagnostic ne demande ni `Priority.B2S = 0` ni `Priority.ScoreView = 0` : sans la ligne `Priority.PUP = 0`, le pack (100) passe devant le .directb2s (50) et la petite vue du score (10). Tests ajoutés pour fixer ces deux invariants ; aucun changement de comportement.
- Pare-feu de Windows : si Windows te demande l'accès au réseau à chaque démarrage (aucune règle pour cette copie de Cyber Pinball), l'écran "Pare-feu de Windows" s'ouvre de lui-même et propose l'autorisation, une seule fois ; ensuite, Cyber Pinball garde sa règle.
- Deux copies de Cyber Pinball sur le même PC (dossier déplacé, copie d'essai) gardent chacune leur règle du pare-feu : autoriser l'une ne retire plus celle de l'autre, et la réparation automatique les repose toutes.

### 0.2.7-essai.50 · 2026-12-11

- Statistiques d'usage : l'annonce unique attend que la roue soit au repos (phase "menu" et aucune entrée depuis 8 s) au lieu de s'afficher 20 s après le départ par-dessus une navigation ou une combinaison de flips. Les profils d'essai partent avec l'annonce déjà vue, ce qui répare `root-access-menu` et `parental-electron` (phase "message" au lieu de "menu" depuis les statistiques anonymes).
- Import : le nom du PuP-Pack lu dans le script est celui en vigueur à l'appel de B2SInit (la dernière affectation de la variable avant l'appel), plus le premier du script. Iron Maiden (VPW) charge IM_LOTB et Blood Machines "bloodmach", et non plus "pup-pack_name" ni "BloodMachines".
- Import : un nom d'exemple du modèle de script ("pup-pack_name") ne sert plus jamais de dossier de destination, et un dossier de PuP-Pack sans aucun fichier n'est ni copié ni créé : l'import avertit et choisit le dossier qui a des fichiers parmi ceux que le script nomme.
- Diagnostic : les dossiers vides de pupvideos laissés par un import précédent sont signalés, avec une réparation qui les met à la corbeille (les packs pleins ne sont pas touchés).

### 0.2.7-essai.49 · 2026-12-11

- Fiabilité des essais : en essai sans opérateur (autopilote), l'annonce minutée des statistiques d'usage ne s'affiche plus ; sur une machine lente, elle tombait en pleine suite de touches et faisait échouer le test de Root Access. Le jeu réel ne change pas.
- Fiabilité de la publication : un test déjà connu comme instable n'est plus désigné comme la faute d'une branche ; le rapport dit "instable connu, probablement sans lien".

### 0.2.7-essai.48 · 2026-12-11


### 0.2.7-essai.47 · 2026-12-11

- Réglages > DMD : nouvelle ligne « Couleur des points éteints », écrite pour les sept styles de DMD à la fois. VPX met un gris (404040) qui dessine une grille claire sur les DMD en couleur ; 141414 la fait disparaître.
- Tables dont le .directb2s dessine déjà le score sur son fond (jeux alphanumériques ou électromécaniques) : le DMD est maintenant masqué par défaut pour la table, une seule fois, au lieu d'afficher le score en double. Une place déjà réglée n'est jamais remplacée, et le DMD se réaffiche dans le menu en partie.

### 0.2.7-essai.46 · 2026-12-11

- Mises à jour des tables : après un import depuis PinUP Popper ou VPin Studio, la version que ton menu avait notée (GAMEVER) est reprise et passe avant celle écrite dans le .vpx, que les auteurs oublient de changer : fini les fausses mises à jour en rafale. Le jeu VPS noté par le menu (WEBGameID ou CUSTOM3) relie aussi la table à la base VPS.
- Nouvelle entrée « J'ai cette version » (fiche de la table et écran de mise à jour) et « Tout marquer à jour » (liste « Mises à jour des tables », avec confirmation) : la table sort de la liste jusqu'à une version VPS plus récente.

### 0.2.7-essai.45 · 2026-12-11

- Les listes de lecture de PinUP Popper deviennent des collections : en reprenant des tables depuis Popper, « Créer aussi les collections de ses listes » (oui par défaut) crée, après l'installation, une collection par liste dont une table est reprise, sous le même nom, avec les tables de la liste déjà dans la borne dans l'ordre de Popper ; une collection du même nom est complétée, jamais écrasée.
- Pour les tables déjà dans la borne : Menu système > Tables > Collections > « Reprendre les listes de Popper… » relit les listes de l'installation de Popper trouvée sur le PC (ou d'un dossier choisi), crée les collections d'un coup ou liste par liste, et dit les tables de chaque liste introuvables dans la borne.

### 0.2.7-essai.44 · 2026-12-11

- Statistiques d'usage : les rubriques, les menus et les fonctions utilisées partent aussi avec le direct. Le jour en cours n'attend donc plus le lot du lendemain. Toujours sans identifiant, et les options "Tables jouées" et "Fonctions utilisées" restent coupables.
- Statistiques d'usage : une relance que l'OS se fait lui-même (changement de langue, assistant, retour du bureau) n'est plus comptée comme un lancement de plus.

### 0.2.7-essai.43 · 2026-12-10

- Nudge et tilt : si l'accéléromètre de ta carte est sur les axes RX/RY au lieu de X/Y (c'est le cas de certains Pinscape), le test des coups le trouve tout seul : tape à gauche, à droite puis de face, et l'assistant règle les bons axes, leur sens et la force. Plus besoin de corriger `Mapping.Nudge0` à la main dans VPinballX.ini. L'axe du lanceur n'est jamais pris, et l'écran te dit sur quels axes l'accéléromètre a été trouvé.

### 0.2.7-essai.42 · 2026-12-10

- Statistiques d'usage : une partie de moins de 30 secondes n'est plus comptée comme jouée (ni partie, ni joueur, ni table), pour ne plus gonfler les chiffres avec des lancements ratés.

### 0.2.7-essai.41 · 2026-12-10

- Statistiques d'usage : seule l'appli installée (ou lancée avec un relais explicite) envoie des signaux ; une borne lancée depuis les sources ou en essai n'envoie plus rien.

### 0.2.7-essai.40 · 2026-12-10

- Archives de créateurs : chaque élément est reconnu à son contenu, où qu'il soit rangé. Un dossier qui n'est pas lui-même un élément est ouvert, jamais pris d'un bloc : dans un "Pack VR", "Options" donne la variante deux écrans du PuP-Pack et le backglass décoratif rangé dedans, et le vrai PuP-Pack, dans "Tables/pupvideos", est installé.
- Deux PuP-Packs pour une même table : le plus complet est gardé, l'autre est mis de côté avec la raison.
- "Contenu de l'archive" : la destination que tu choisis s'applique toujours. Sinon, la ligne dit pourquoi et quoi choisir à la place, au lieu de revenir en silence sur "Ignorer".
- Ce qui reste sans place connue et les choix contraires à la proposition sont notés au journal, pour apprendre les rangements de chaque créateur.

### 0.2.7-essai.39 · 2026-12-10

- Statistiques d'usage : les chiffres de base partent maintenant peu après le lancement, puis toutes les 3 minutes tant que Cyber Pinball tourne, au lieu d'un lot par jour. Ils servent à voir en direct combien de bornes sont connectées, de quels pays, et ce qui s'est passé depuis minuit. Toujours sans identifiant : un simple signal "une borne est en ligne" que le service additionne par minute et par pays, sans rien garder qui relie deux signaux à une même borne. L'option "Tables jouées et durées" reste coupable : coupée, aucune table ne part.

### 0.2.7-essai.38 · 2026-12-10

- Jeux de Feraswheel : le jeu active lui-même les écrans de la borne (playfield, fronton, DMD). Cyber Pinball ne lui impose plus d'écran ni de rotation et ne déplace plus sa fenêtre ; il reçoit la taille du playfield. Leur fiche indique "Le jeu choisit ses écrans" et le réglage "Écran du jeu" n'y figure plus.

### 0.2.7-essai.37 · 2026-12-10

- Nouveautés : une ligne présente les six jeux de Feraswheel ajoutés à la roue, avec son aperçu et un bouton "Essayer" qui ouvre Jeux. "Un échange avec l'équipe" sort de la liste pour la garder à 24.

### 0.2.7-essai.35 · 2026-12-10

- Statistiques d'usage anonymes : Cyber Pinball compte désormais, sans te nommer et sans aucun identifiant (ni numéro d'installation, ni nom de profil, ni nom de PC, ni chemin), comment les bornes servent, pour savoir quoi améliorer. Toujours envoyé et non désactivable : un envoi par jour au plus, avec la date, le nombre de lancements, le nombre de parties, le nombre de profils actifs ce jour-là, les rubriques et menus ouverts (comptés), la version de Cyber Pinball et, pour une installation neuve, la semaine d'installation. Le pays est déduit par le service ; ton adresse IP n'est pas gardée.
- Quatre options, actives par défaut, que tu peux couper une à une : les tables jouées et leur durée, les mises à jour et les plantages de VPX, le matériel (nombre d'écrans, borne ou bureau, casque, carte graphique, version de Windows) et les fonctions utilisées. Une option coupée n'est plus comptée ni envoyée, et ce qu'elle avait déjà compté est effacé.
- Où les couper : Menu système, Ma borne, Santé et sauvegardes, Statistiques d'usage. Les bornes qui existaient déjà voient une annonce une seule fois à l'écran ; une nouvelle installation la lit dans le résumé de l'assistant.
- Sans connexion, ou si le service refuse l'envoi, rien n'est affiché : les jours attendent dans un petit fichier local (45 jours au plus) et partent plus tard.

### 0.2.7-essai.34 · 2026-12-10

- Archives "tout-en-un" des créateurs (table, PuP-Pack, plusieurs backglasses, musique, dossier UltraDMD, options d'écrans livrés ensemble) : le PuP-Pack est enfin installé à la bonne place. Avant, toute l'archive pouvait finir dans le dossier du pack, et la table retombait sur UltraDMD sans PuP.
- Nouvel écran "Contenu de l'archive" : dès qu'une archive contient plusieurs éléments (depuis Téléchargements, "Parties du jeu" ou le catalogue), tu vois chaque élément avec son aperçu et la place choisie pour lui. Start change la place (PuP-Pack, fronton, wheel, DMD, FullDMD, topper, plateau, musique, sons alternatifs, couleurs, ROM, POV, dossier UltraDMD ou FlexDMD, ou Ignorer), puis "Valider" installe tout d'un coup.
- Plusieurs backglasses dans une archive : le décoratif est pris quand le PuP-Pack affiche les scores sur un FullDMD que ta borne a, sinon le principal ; tu peux changer ce choix.
- Images en vrac sans nom parlant : leur forme dit où elles vont (carrée ou détourée : wheel, environ 4:1 : DMD, 4:3 ou 16:9 : fronton). Une table identique à celle déjà installée est proposée en "Ignorer".
- Les options d'écrans livrées à part (un dossier avec seulement un screens.pup) deviennent des options du PuP-Pack, choisies selon ta borne.
- Le diagnostic répare les PuP-Packs déjà installés de travers : il remonte le pack à sa place après avoir repris ce qui manquait à côté de la table (backglass, musique, dossier UltraDMD), sans rien écraser.

### 0.2.7-essai.33 · 2026-12-10

- Jeux : six jeux de Feraswheel entrent au catalogue, jouables aux boutons de la borne : VP Precision Driving, VP Fallin Ballin, VP Stack Tower, VP Bakers Drop, VP Flappy Bird et Shifting Lanes. Ils sont gratuits ; Cyber Pinball ne les héberge pas : il les télécharge depuis la page de leur auteur sur itch.io (sans compte), vérifie leur empreinte, et affiche son nom et le lien de sa page sur chaque fiche.

### 0.2.7-essai.32 · 2026-12-10

- Règles en partie : la première page du guide du jeu ne reste plus vierge sur les tables qui ont une vidéo du plateau (Retour vers le futur, par exemple).

### 0.2.7-essai.31 · 2026-12-10

- Profils : le PIN du profil principal ne se crée, ne se change et ne se retire que depuis le profil principal. Un profil Adulte entre toujours dans les réglages ordinaires (avec le rappel "non protégée" tant qu'aucun PIN n'existe), mais la section du PIN lui dit de passer sur le profil principal pour le choisir.
- Profils : "Maître" devient "Principal" partout à l'écran ("PIN du profil principal", rôle "Principal").
- Profils : tant que tu n'as pas choisi ton profil ("Qui joue ?" ou "Changer de joueur"), aucun écran ne montre de table (plateau, fond, DMD, topper) : tu vois seulement le logo Cyber Pinball. Rien de ta bibliothèque n'est lu avant ton choix.

### 0.2.7-essai.30 · 2026-12-10

- PinUP Player resté ouvert sans rien pour s'en servir (après une partie lancée hors de Cyber Pinball, par exemple) est fermé avant chaque partie : l'avis « Ouvert pendant la partie : PinUP Player » ne revient plus à chaque table jusqu'au redémarrage. Il reste ouvert, et l'avis le dit, quand PinUP Popper, un VPX ou Future Pinball s'en sert.
- Sur une table FullDMD dont le PuP-Pack a un vrai FullDMD de jeu (comme Stranger Things 4 LPE : vidéo plein cadre et progression des aventures), ce FullDMD occupe maintenant tout l'écran : l'habillage de Cyber Pinball ne l'enferme plus dans une petite bande par-dessus le média FullDMD de la table. Le cas est détecté même quand le pack laisse son écran 5 éteint, dès que le script de la table le déclare, et le diagnostic dit pourquoi la table n'est pas habillée. La place du DMD que l'habillage avait déjà écrite est rendue ; celle que tu as réglée toi-même est gardée.
- Un VPX dont la fenêtre de jeu existe ne reste plus derrière l'écran de chargement : si "Visual Pinball Player" appartient à un autre processus VPX né depuis le lancement (VPX qui se relance), Cyber Pinball la suit au lieu d'attendre 90 s.
- Quand la fenêtre de jeu n'apparaît pas, l'échec dit ce qui a été vu à la place : une fenêtre de jeu chez un autre processus, ou un PinUP Player déjà ouvert avant la partie (jamais fermé par Cyber Pinball).
- Profils : tant que le maître n'a choisi aucun PIN, la borne n'est plus verrouillée : un profil Adulte entre dans les réglages de la borne et la gestion des profils sans rien demander, avec un rappel "Aucun PIN du maître : la borne n'est pas protégée". Avant, la demande de PIN refusait toute saisie et renvoyait vers le maître : une impasse. Dès qu'un PIN existe, l'Adulte doit le donner comme avant. L'Enfant et l'Invité restent refusés.
- Jeux : un second bouton "Ajouter un émulateur" ouvre un catalogue d'émulateurs. MAME y est installé depuis sa source officielle (GitHub de mamedev), vérifié par son empreinte, dans le dossier de données et sans droits d'administrateur ; si ton poste a déjà un MAME (Popper, LaunchBox…), tu peux le reprendre.
- Les jeux d'arcade viennent d'un dossier à toi (reconnus par MAME : nom, année, fabricant, orientation, commandes) ou du navigateur intégré, comme les tables ; la page des jeux libres de mamedev.org est proposée, et tu peux ouvrir l'adresse que tu veux. Cyber Pinball ne fournit aucun jeu.
- L'orientation du jeu choisit l'écran (vertical : playfield ; horizontal : fronton), réglable jeu par jeu. Les boutons de la borne (flippers, MagnaSave, Start, Lancer, Crédit, Exit) deviennent les touches du jeu ; un jeu qui exige un joystick l'indique ("Joystick requis") et reste lançable. Exit maintenu quitte MAME et ramène la roue.
- L'image de chaque jeu est un cliché pris par MAME lui-même, sinon un dessin du modèle. Une nouveauté "Les jeux d'arcade sur la borne" l'annonce dans Nouveautés.
- Jeux : cinq jeux de Feraswheel entrent au catalogue, jouables aux boutons de la borne : VP Precision Driving, VP Fallin Ballin, VP Stack Tower, VP Bakers Drop et Shifting Lanes. Ils sont gratuits ; Cyber Pinball ne les héberge pas : il les télécharge depuis la page de leur auteur sur itch.io (sans compte), vérifie leur empreinte, et affiche son nom et le lien de sa page sur chaque fiche.
- Jeux : les réglages de ces jeux sont posés avant chaque lancement (touches des flippers, MagnaSave et Start, écran choisi par Cyber Pinball, crédits) : plus d'écran de réglage au premier lancement. Exit maintenu une seconde les ferme. "Avant de jouer" te prévient que Windows peut afficher son écran de protection au premier lancement et ce qu'il faut y choisir.
- Jeux : si itch.io change sa page de téléchargement, tu obtiens un message clair au lieu d'un plantage, et rien n'est installé.
- « Signaler un problème » explique comment joindre des captures des écrans : depuis le menu en partie, ou depuis le téléphone (« Connecter un téléphone » s'il n'y en a pas).
- Un rapport ou une idée quitté sans être envoyé reste gardé deux heures : « Reprendre ton rapport » ou « Reprendre ton idée » dans Retours et propositions, avec « Effacer ce brouillon ».
- Le menu en partie propose « Capturer les écrans pour un rapport » : playfield, fronton, DMD et topper, joints au prochain rapport, sans téléphone.
- En sortant d'une table où des écrans ont été capturés, un rappel propose de reprendre le rapport ou de le faire plus tard ; le rapport indique la table où les captures ont été prises.
- Au téléphone, les captures disent qu'elles rejoindront le rapport en cours, et le bouton devient « Reprendre ton rapport ».

### 0.2.7-essai.29 · 2026-12-10

- Les animations de l'apron et des autres flashers qui recopient un écran PuP (comme dans Big Trouble ou Back to the Future) s'affichent maintenant pendant ta partie : avant, elles restaient blanches avec le plugin PuP de VPX. Ça marche aussi pour les écrans que le pack laisse éteints, et sans PinUP Player.

### 0.2.7-essai.28 · 2026-12-10

- Profils : un profil Adulte peut de nouveau ouvrir le Menu système (Tab, Échap) et les médaillons de la roue qui ne sont pas des tables (Communauté, Juke-box, Jeux, Applications, Arène, Collections). Ils étaient refusés à tout profil autre que le maître, sans message. Un Enfant et l'Invité gardent leurs portes fermées.

### 0.2.7-essai.27 · 2026-12-10

- Téléphone : nouvelle entrée « Captures pour un rapport » dans le menu ⋮. D'un appui, la borne capture tous ses écrans (playfield, fronton, DMD, topper), au menu comme en partie ; tu peux aussi joindre une photo prise au téléphone. Les vignettes s'affichent au téléphone, chacune se retire par ✕, et les captures sont jointes d'elles-mêmes au prochain rapport « Signaler un problème » (gardées 2 heures en mémoire).

### 0.2.7-essai.26 · 2026-12-09

- Fond FullDMD animé en partie : une table qui n'envoie aucun DMD (sans ROM ni FlexDMD, comme Dark Princess) laissait la bande du DMD vide, une grille de points éteints. Après quelques secondes sans image de VPX, la bande montre le DMD de Cyber Pinball (titre, records) ; elle revient au DMD de VPX dès que la table en dessine un.
- Chargement d'une table : le DMD se place là où tu l'as réglé sur la roue pour cette table, au lieu de revenir à la place automatique.

### 0.2.7-essai.25 · 2026-12-09

- FullDMD : une image ou une vidéo FullDMD rangée sous le libellé « DMD » (Agentic, par exemple) est maintenant reconnue à sa forme. Elle n'est plus remplacée par le fond animé de Cyber Pinball, ni sur la roue ni en partie, et son emplacement de DMD est de nouveau trouvé : les points s'y posent au menu, et le DMD de la table s'y place en partie.

### 0.2.7-essai.24 · 2026-12-09

- Le DMD de dmdext (fenêtre « Virtual DMD ») s'ouvre sur l'écran DMD de la borne avec tout VPX, y compris les copies gérées de VPX 10.6 et 10.7 : la place héritée de DmdDevice.ini (ancienne disposition des écrans de PinUP Popper) l'envoyait sur le fronton. Seule la fenêtre bouge, pendant la partie : aucun fichier ni registre n'est modifié, un DMD déjà sur l'écran DMD ne bouge pas, et le cadre FullDMD de la table est respecté.
- Avec un VPX classique (10.6, 10.7), les deux MagnaSave ouvrent maintenant les réglages en partie : la position du DMD de dmdext se règle en direct et s'enregistre pour la table (elle l'emporte ensuite sur le placement automatique). Le son, les règles, la Vision 3D et le menu de VPX n'y sont pas, et le menu le dit.
- DMD sur la roue : quand le média FullDMD d'une table n'a pas d'emplacement prévu pour un DMD (une illustration pleine page, par exemple), les points du DMD ne s'affichent plus dessus : le média se voit seul. Les tables dont le média a un cadre de DMD gardent les points dedans. Pour les afficher quand même, ou les placer toi-même : fiche de la table > « Gérer la table… » > « DMD sur la roue ».
- Le message "Bureau Windows tourné par Cyber Pinball" ne revient plus après un passage dans l'assistant : l'orientation de jeu que tu as choisie en répondant est conservée, et l'orientation de Windows (donc celle de Pinball FX3) ne change plus.
- Un patch de PuP-Pack (traduction, vidéos refaites) déposé sur une table s'installe enfin dans son pack : le dossier qui porte le nom du pack, ou qui en a les sous-dossiers, se fond dans `pupvideos\<pack>` avec son arborescence, et les vidéos remplacées vont à la corbeille. Avant, ses vidéos partaient à plat à la racine de la table et le pack restait dans sa langue d'origine.
- Un fichier rangé dans un sous-dossier, sans table ni place connue pour lui, n'est plus jamais versé à plat dans le dossier d'une table : il n'est pas importé, et le plan le dit en une ligne par dossier.
- PuP-Pack demandé sous un nom que rien ne porte (le nom d'exemple d'un modèle de script, "pup-pack_name", laissé par l'auteur) : si un pack du dossier a toutes les playlists que le script joue, Cyber Pinball le charge d'office à la place, par le .vbs qu'il écrit à côté de la table (Stranger Things - SE 2.0). Aucun dossier de pack n'est déplacé ni renommé : l'autre table du dossier garde son pack. Plusieurs packs complets ou un seul partiel : constat avec la liste, sans choix à la place du joueur. Un pack coupé (usePUP = False) ou désactivé n'est pas rallumé.
- Rapport de partie des jeux de Zen : quand tes boutons ne vont pas au jeu, le journal dit quelle fenêtre les a pris.

### 0.2.7-essai.23 · 2026-12-09

- FullDMD : le fond généré par Cyber Pinball reste pendant la partie. Le DMD de VPX se pose dans sa bande de points, au milieu de l'écran, à la place d'un fond noir.
- FullDMD : en partie, le fond réagit à la table : flippers, slingshots, bumpers, cibles, spinners, rampes, kickers, lancement de la bille, extra-bille, flashers, jackpot, multiball, perte de bille, éclairage général et tilt, chacun de son côté de la table.
- FullDMD : ton propre média FullDMD n'est jamais remplacé en partie sans ton choix ; le réglage "Fond du FullDMD" (Menu système > Ma borne > DMD et LED) décide, comme dans le menu.
- La bille ne se reflète plus elle-même : sur une borne en recadrage automatique, le bas de la bille montrait parfois un reflet marqué coupé net à l'horizontale, partout sur la table (X-Files par exemple). Ce reflet était la bille elle-même, lue dans l'image précédente là où elle cache le playfield. Le VPX corrigé (série 23) efface ce reflet en fondu sur la silhouette de la bille ; le reste du reflet du playfield dans la bille, et le reflet de la bille sur le playfield, ne changent pas. Rien à régler.

### 0.2.7-essai.22 · 2026-12-09

- Profil Enfant (essai, multiprofil) : les rubriques et médaillons fermés restent visibles, grisés, avec un cadenas ; en valider un explique pourquoi et ce qui reste ouvert, avec "Ouvrir avec le PIN du maître".
- Profil Enfant : le réglage "Réseau" est respecté (amis seulement, ou complet) ; "aucun" coupe tout. Le Juke-box, YouTube et Edge ouvrent le même écran d'explication.
- Profil Enfant : le contrôle parental peut masquer des tables par profil, et la carte du joueur montre le nom et l'avatar du profil au lieu d'"Invité".
- Mode invité : le cadenas du coin n'empiète plus sur la carte du joueur.

### 0.2.7-essai.21 · 2026-12-09

- Fond du FullDMD : sur un écran FullDMD, une table sans vidéo ni image FullDMD reçoit un fond animé dans ses couleurs, autour des points du DMD du front-end, au lieu du noir. Le décor suit le thème de la table : espace, tempête, abysses, vitesse, scène, lumières, western, sortilège, ou circuit pour les autres. Le logo et le nom de la table s'affichent dans la plus grande marge, le décor naît des points à chaque nouvelle table et la bille part au lancement. Les points du DMD restent immobiles et lisibles. Menu système > Ma borne > DMD et LED > "Fond du FullDMD" : tables sans média FullDMD (par défaut), toutes les tables (le fond remplace aussi ton média FullDMD), ou aucun. Ton média FullDMD n'est jamais remplacé sans ce choix.

### 0.2.7-essai.19 · 2026-12-09

- PuP-Packs joués par ton propre VPX (qui lance PinUP Player) : quand le réglage des écrans de PinUP, hérité de PinUP Popper, ne correspond plus à la disposition de tes écrans (fronton du PuP-Pack affiché sur le DMD et l'inverse), Cyber Pinball reporte ses fenêtres sur le bon écran pendant la partie, à la même place relative. Si ce réglage est déjà cohérent, rien ne bouge, et aucun fichier de PinUP n'est modifié.

### 0.2.7-essai.18 · 2026-12-09

- Connexion aux sites (VPUniverse, VPForums…) : la fenêtre de connexion ne reste plus noire sur certaines bornes. Elle est maintenant toujours dessinée, même quand Windows la croit cachée par une autre fenêtre.
- Le front-end dit sur quel écran la fenêtre de connexion s'est ouverte (par exemple le fronton quand le playfield est tourné).
- Le jeu de rythme reste aussi dessiné dans ce cas.

### 0.2.7-essai.17 · 2026-12-09

- Profils (essai, réservé à l'interrupteur caché) : un profil Enfant a ses restrictions, choisies par le maître dans "Profils et contrôle parental" > "Restrictions" : les tables permises (une à une ou par collection), le réseau (aucun, amis seulement ou complet), le Juke-box, YouTube dans le Juke-box, les applications et le délai du PIN.
- Une table hors de la liste permise n'apparaît nulle part pour l'Enfant : ni dans la roue, ni dans la recherche, ni dans les images et vidéos.
- Quand l'Enfant ouvre une rubrique fermée, l'écran dit pourquoi, ce qui reste ouvert, et propose "Ouvrir avec le PIN du maître" pour cette fois seulement ; tout se referme au changement de joueur ou après l'inactivité. Le Menu système reste toujours fermé, un Enfant n'a jamais de PIN et ne publie aucun score en ligne.
- Le mode invité garde exactement ses limites d'avant ; les droits du profil passent désormais tous par la même porte de contrôle.

### 0.2.7-essai.16 · 2026-12-09

- DMD du front-end : le média FullDMD de la table reste toujours visible autour des points, même quand il n'a pas de cadre de DMD dessiné (une illustration pleine page, par exemple). Avant, un aplat noir le cachait entièrement sur la roue et pendant le chargement ; le noir ne reste plus que sous les points.

### 0.2.7-essai.15 · 2026-12-09

- Profils (interrupteur caché, pour les essais) : chaque profil a un rôle. Le Maître, unique, détient le PIN ; les Adultes jouent et règlent leur propre expérience ; les Enfants jouent avec les limites du mode invité. Tes profils existants sont repris sans rien faire : le principal devient Maître, les autres Adultes.
- Les réglages de la borne (écrans, commandes, VPX, démarrage, ajout de tables) et la gestion des profils ne s'ouvrent qu'au Maître, ou à un Adulte qui donne le PIN du maître. Le PIN donné ne vaut que jusqu'au changement de joueur.
- Le PIN du maître est celui du contrôle parental : un seul PIN à retenir, avec les mêmes essais limités.
- Le mode invité devient un profil Invité : ses limites sont exactement celles d'aujourd'hui.
- Le PIN du contrôle parental s'affiche à la bonne taille sur un plateau 4K, au lieu d'une colonne étroite.
- Le tableau des scores affiche « La famille » plus vite (la liste des profils n'est plus relue à chaque table).

### 0.2.7-essai.14 · 2026-12-09

- Le rapport de la borne joint aussi le réglage de la dernière table jouée et les volumes que Cyber Pinball garde pour elle : un souci de son (table trop forte, réglage sans effet) se comprend sans te demander d'autres fichiers.

### 0.2.7-essai.13 · 2026-12-09

- Lanceur : la vitesse du lancer n'est plus branchée d'office sur l'axe RZ de la carte. Avec un firmware ancien, elle donnait un tir mou. Elle n'est proposée que si un tir mesuré donne une vitesse cohérente avec la course du lanceur ; sinon l'étape l'explique, et la position du lanceur suffit.
- Lanceur : la jauge du dernier tir montre la force que VPX utilise vraiment (la vitesse de la carte quand elle est branchée, sinon celle qui se déduit de la position).
- Nudge : l'étape « Nudge et tilt » fait faire trois coups à la caisse (côté gauche, côté droit, de face) et en déduit le sens des axes, avec l'inversion et l'échange des axes quand la carte est tournée. Seul un coup de face vers l'avant est retenu par VPX 10.8.1.
- Nudge : la force se règle sur tes propres coups, nettement au-dessus du plancher de VPX, au lieu d'un gain fixe calibré pour une seule carte.
- Nudge : une bille simulée avec le même calcul que VPX roule à côté du pendule, pour voir tout de suite l'effet de ton réglage.
- Nudge : les textes distinguent la force du nudge (ce que fait la caisse) et le seuil du tilt (quand la partie s'arrête).
- Cartes : la DudesCab et toute carte à six axes sont reconnues comme cartes d'accéléromètre et de lanceur, sans liste de modèles à jour.

### 0.2.7-essai.12 · 2026-12-08

- Préparation interne des écrans des profils de joueurs ("Qui joue ?", PIN, gestion, scores de la famille) : rien ne change pour l'instant.

### 0.2.7-essai.11 · 2026-12-08

- VPX d'essai (bêta) : la reprise de tes réglages se propose au moment où tu choisis la bêta, et plus par un bouton à part. La première fois, elle part d'une copie sans rien demander.

### 0.2.7-essai.10 · 2026-12-08

- VPX d'essai (bêta) : dans Menu système > Ma borne > VPX, tu peux maintenant essayer la bêta officielle de VPX 10.9.0, si tu le veux. Le VPX de Cyber Pinball reste celui par défaut et tu y reviens quand tu veux.
- La bêta se télécharge directement depuis Cyber Pinball (environ 120 Mo), avec ses réglages de VPX à part ; les scores faits avec elle ne sont pas publiés. Dis-nous ce que tu constates.
- La bêta garde ses propres réglages de table et ses propres scores locaux : revenir au VPX de Cyber Pinball les retrouve comme avant. Un bouton recopie tes réglages vers la bêta.
- Avec la bêta, l'image du menu n'est pas encore disponible sur un DMD réel ; VPX continue de le piloter en partie.

### 0.2.7-essai.9 · 2026-12-08

- Préparation interne des profils de joueurs : rien ne change pour l'instant.

### 0.2.7-essai.8 · 2026-12-08

- Nouveau réglage « Format de l’heure » (Menu système > Ma borne > Configuration de la borne, juste après la langue) : tu choisis l’heure sur 12 h (2:05 pm), sur 24 h (14:05) ou en automatique, selon la langue de l’interface. Il vaut tout de suite pour toutes les heures affichées : messages, parties, salons, groupes, classements, sauvegardes, téléchargements, horaire de la borne et horloge du DMD.
- En revenant d’un écran de la Configuration de la borne (Mode nuit, Langue, Configurations de la borne), la sélection retombe sur la bonne ligne.

### 0.2.7-essai.7 · 2026-12-08

- Mon compte : "Supprimer mon compte" efface aussi ton niveau et ton XP, que le compte neuf reprenait jusqu'ici.

### 0.2.7-essai.5 · 2026-12-08

- Préparation interne des profils de joueurs : rien de visible, rien ne change.

### 0.2.7-essai.4 · 2026-12-08

- Mon compte : ton niveau et ton XP font bien partie de la copie de secours et du coffre, et les retrouvent quand tu reprends ton compte. Un niveau laissé de côté par une ancienne reprise est récupéré au démarrage.
- Sauvegardes : les images d'avatar, annoncées mais jamais copiées, le sont désormais.

### 0.2.7-essai.2 · 2026-12-08

- Fiches de règles dans ta langue : la fiche s'affiche dans la langue de l'interface quand elle existe, sinon dans une autre langue, qui est alors indiquée sous le titre (par exemple "en anglais"). Une fiche pas encore relue le dit aussi sous le titre.
- Quand une table n'a pas encore de fiche dans ta langue, le bouton devient "Demander la fiche dans ta langue".

## 0.2.6

### 0.2.6-essai.76 · 2026-12-07

- Retours et propositions : sous chaque proposition, un fil de réponses. L'équipe et les joueurs y écrivent à la suite ; "Répondre" sur la fiche publie ton message tout de suite, visible de tous.
- Retours et propositions : la liste montre le nombre de réponses de chaque proposition.

### 0.2.6-essai.75 · 2026-12-07

- Parties plus fluides sur les tables dont le PuP-Pack passe des vidéos sur le backglass ou le DMD, même quand ces écrans tournent moins vite que le playfield (par exemple 60 Hz à côté de 120 Hz) : le VPX corrigé (série 22) envoie chaque image de vidéo à la carte graphique après l'affichage du playfield, au lieu de la faire passer devant. Sur Terrifier, avec son PuP-Pack et un playfield 4K à 120 Hz, la partie passe d'environ 100 à près de 119 images par seconde, et les images en retard d'environ 20 % à 1 % en général. Les vidéos ont une image de décalage (8 ms), sans saut ni retour en arrière ; Back to the Future et Twilight Zone restent à 119 images par seconde. Rien à régler : tes écrans restent tous allumés.

### 0.2.6-essai.74 · 2026-12-07

- Guide du jeu : sur Retour vers le futur, les rampes 1 et 6 sont enfin sur le plateau, y compris avec les versions de la table qui n'ont pas leurs déclencheurs (le trou Database de Terminator 2 Chrome Edition aussi).
- Un guide ou une fiche en français ne montre plus jamais de plateau auquel il manque un numéro cité : si un coup ne peut pas être placé sur ta table, le guide se lit en texte, chaque numéro remplacé par le nom du coup.

### 0.2.6-essai.73 · 2026-12-07

- Mode nuit : les LED restent baissées ou éteintes pendant les parties. Le niveau des effets en partie pouvait les remonter à leur luminosité de jour.

### 0.2.6-essai.72 · 2026-12-07

- La bille ne s'ovalise plus à l'écran, quel que soit le cadrage des tables : Cyber Pinball allume le réglage "Unstretch Ball" de VPX, sauf si tu l'as réglé toi-même, et le coupe dans le casque VR.

### 0.2.6-essai.70 · 2026-12-07

- Quand plusieurs versions d'une table sont dans le même dossier, "Modifier les informations" ne change plus que la version choisie : chacune peut avoir son titre.
- Sur la roue, deux tables du même nom affichent leur version à côté du fabricant et de l'année.

### 0.2.6-essai.69 · 2026-12-07

- Réglages en partie : quand la partie n'affiche aucun DMD, son cadre et son aperçu ne se montrent plus que sur la page "DMD", avec leur explication.

### 0.2.6-essai.68 · 2026-12-07

- Guide du jeu : les numéros cités dans le texte d'une page (par exemple « les rampes ① ⑥ ») sont maintenant nommés dans une ligne sous le texte, où que soit leur pastille sur le plateau.

### 0.2.6-essai.67 · 2026-12-07


### 0.2.6-essai.66 · 2026-12-07

- Les tables jouées avec VPX 10.7 ou 10.6 ne dérangent plus une autre installation de Visual Pinball sur ton PC : Cyber Pinball n'emprunte les réglages son et écran communs de VPX 10 que le temps de la partie, puis les rend tels qu'il les a trouvés, même après un arrêt brutal (rattrapage au démarrage suivant).
- Si les bruits mécaniques de tes tables d'un autre front-end avaient disparu depuis la version du 29 novembre, rechoisis une fois tes sorties son dans les préférences audio de ce VPX : ce qui a déjà été modifié ne peut pas être deviné.

### 0.2.6-essai.65 · 2026-12-06

- Borne lancée au démarrage de Windows : un écran qui se présente après Cyber Pinball ne laisse plus « Écrans à revoir » à l'écran. Au démarrage, les écrans ont jusqu'à 30 s pour se présenter (journal : « Écran attendu », « Écran apparu après N s ») ; si l'écran arrive plus tard, le blocage se lève seul et le menu revient, sans rien écrire dans le VPinballX.ini ni changer la configuration tant que l'écran manque.
- La demande de fiche en français est maintenant offerte pour toute table sans fiche publiée, même sans texte de règles, et aussi pour une table qui a déjà son guide (Retour vers le futur) : la feuille anglaise trouvée, Pinball Primer comprise, accompagne la demande pour être traduite.

### 0.2.6-essai.64 · 2026-12-06

- Règles en partie, tir par tir : sur une page du guide, le lanceur regarde les tirs un à un (dans l'ordre où on les joue). Le tir choisi s'allume sur le plateau, les autres s'effacent, et sa fiche (rôle, conseils, mentions ailleurs dans le guide) remplace le texte de la page. Après le dernier tir, le lanceur passe à la page suivante ; un MagnaSave ramène à la page entière.
- Au téléphone, une ligne « Tir suivant » s'ajoute au menu des règles.

### 0.2.6-essai.63 · 2026-12-06


### 0.2.6-essai.62 · 2026-12-06

- Sur une borne dont les deux MagnaSave sont Valider et Retour, les aides n'annoncent plus ni MagnaSave ni F6 (inutile sur un pincab) : les bandeaux des écrans (onglets, liste, réglages) ne gardent que les flippers, Valider et Retour, et les repères "Revenir à la liste" et "Faire défiler le texte" parlent des flippers.

### 0.2.6-essai.61 · 2026-12-06

- Les règles de la table en pleine partie : le bouton « Afficher les règles » (boutons avancés), une nouvelle ligne « Règles du jeu » dans le menu en partie, ou le bouton Crédit maintenu une seconde (un crédit est ajouté à la table au passage). La partie se met en pause le temps de la lecture.
- Le bouton « Afficher les règles » ouvre désormais ces règles à la place de la page de VPX, qu'il garde dans le casque VR. Une nouvelle pression referme.
- Pendant la lecture, les flippers posent les règles sur le plateau ou sur le backglass (le choix est retenu), les MagnaSave tournent les pages (le lanceur sur une borne sans MagnaSave), Start ou Exit reprennent la partie. Pas encore dans le casque VR.

### 0.2.6-essai.60 · 2026-12-06

- Réglages en partie : "Cadrage de cette table" ouvre maintenant directement la page "Point Of View" de VPX (dans le casque, ses réglages de VR), au lieu du menu de VPX où il fallait encore la choisir. "Tous les réglages de VPX" garde son menu. Cela demande le VPX corrigé de Cyber Pinball (série 21) ; avec un VPX officiel, la ligne ouvre le menu de VPX comme avant.
- VPX corrigé (série 21) : nouvelle action "ShowPOV" (touche F24 d'office, réglable dans [Input] Mapping.ShowPOV) qui ouvre la page "Point Of View" de VPX, comme "ShowRules" ouvre ses règles.

### 0.2.6-essai.59 · 2026-12-06

- Les tables dont le script presse des contacts de la ROM dès le démarrage (Stargate : message "SWITCH SHORT RETURN 5" qui tourne en boucle sur le DMD) attendent maintenant la fin du démarrage de la ROM, sans toucher à la table.
- Une table qui s'affichait toute petite au milieu de l'écran (Stargate, reprise de PinUP Popper) est remise à la bonne taille : sa vue de borne enregistrée dans le fichier de la table avait un champ de vision de 90 ° (une vue de borne en a 15 à 50), que VPX 10.8.1 applique en cadrage manuel. Elle passe au cadrage de la borne avant la partie, et une table reprise d'une autre installation n'en reprend plus ce cadrage.
- Quand PinMAME ne démarre pas la ROM d'une table (zip absent ou incomplet : VPX reste ouvert sur une table muette, sans DMD), Cyber Pinball relit le journal de VPX pendant la partie et te le dit tout de suite, par-dessus la table, avec le fichier qui manque ; à la sortie, l'écran de la table donne le correctif. Avant, le problème n'apparaissait qu'à la sortie ou au prochain Diagnostic.
- Guide du jeu : le plateau sous les numéros montre maintenant la table avec ses rampes, ses bumpers et ses figurines, tiré de la vidéo "Plateau" de ses médias et calé sur le dessin du plateau. Quelques secondes à la première ouverture ; sans vidéo, ou si elle ne se cale pas, le dessin à plat reste affiché.

### 0.2.6-essai.58 · 2026-12-06

- LED du front-end : des bandes décrites par un Cabinet.xml écrit à la main (toutes à la même sortie DOF faute de correspondance avec les toys) s'allument de nouveau dans les animations ; la sortie DOF ne sert qu'à écrire Cabinet.xml.
- Menu des animations des LED : quand des bandes sont décrites mais refusées, il dit pourquoi au lieu de "aucune bande décrite".
- Menu en cours de partie : la liste se range en sous-menus. "Réglages du DMD" (position, taille, format, enregistrement) et "Réglages du son" (tous les volumes) ont chacun leur page ; "Retour" (ou Exit) revient à la liste principale sur la ligne qui l'avait ouverte.
- Menu en cours de partie : nouveau sous-menu "Mode débogage" pour afficher, cacher ou changer l'écran des mesures sans quitter la partie (désactivé, compact ou détaillé).
- Miroir du téléphone : la page reste toujours verrouillée en portrait ; un fronton en 16:9 est tourné d'un quart de tour et agrandi au maximum de la place : on pivote le téléphone pour le lire, la page ne bouge pas (elle ne passe plus en paysage). Le verrou est libéré au retour au pavé.
- Mises à jour des tables : une fois la liste "Mises à jour des tables" ouverte, ou l'écran de mise à jour d'une table, les pastilles rouges de ces mises à jour s'éteignent partout (engrenage, "Tables", liste, "Toutes les tables", fiche, menu en partie), même sans rien installer. Les mises à jour restent listées, et seule une version plus récente chez VPS rallume la pastille. Le bouton "Ignorer cette version", devenu inutile, disparaît.
- Son : quand Windows renomme une sortie audio (par exemple "Haut-parleurs (Realtek)" devient "Haut-parleurs (2- Realtek)"), le son du front-end et le test des haut-parleurs la retrouvent au lieu de partir sur la sortie par défaut.
- Journal : un essai des haut-parleurs resté muet en écrit maintenant la cause (sortie introuvable, canaux ouverts, sorties vues par Chromium).
- Le diagnostic ne se contente plus d'une autre ROM que celle que le script de la table joue : quand le script choisit sa ROM (Twilight Zone en propose trois : tz_94ch, tz_94h, tz_92), c'est celle-là qui doit être présente, sinon la ROM est signalée absente avant la partie.

### 0.2.6-essai.57 · 2026-12-06

- Les aides ne promettent plus un MagnaSave qui n'agit pas : sur une borne dont les deux MagnaSave sont Valider et Retour (étape "Boutons de l'interface"), les bandeaux et repères des écrans (onglets des joueurs, des classements et des tables du jour, liste et actions, texte à faire défiler, réglages) annoncent F6 au lieu de MagnaSave, et la fiche d'une table n'annonce plus "MagnaSave sur la roue" pour les favoris. Les flippers, Valider et Retour suffisent toujours à changer d'onglet.

### 0.2.6-essai.56 · 2026-12-06

- Demande de fiche en français : elle part de Valider, présent sur toutes les bornes. Là où les MagnaSave servent à Valider et Retour, la page annonçait un MagnaSave qui ne demandait rien. L’écran « Ce qui part » dit comment envoyer.
- Avant chaque partie, un écran montre ce que fait chaque bouton de la borne dans le jeu. "Changer les boutons" : tu choisis une action, puis tu appuies sur le bouton qui doit la faire.
- Torus Trooper et Gunroar gardent leur format 4:3, centrés entre deux bandes noires : le haut du décor et ton vaisseau ne sont plus coupés.
- Dans ces deux jeux, plus aucun bouton ne les ferme par accident : Exit en appui bref met en pause, Exit maintenu 1 s quitte.
- Ces deux jeux sont "À mettre à jour" : Cyber Pinball télécharge avec eux une version récente de la bibliothèque SDL, qui doit éviter qu'une carte de boutons sans pilote (Pinscape) soit lue en double.
- Pendant un jeu, la protection des écrans sait qu'une partie est en cours et ne les remet plus en place au milieu.
- « Mise à jour de Cyber Pinball » a un « Journal des versions » : les nouveautés de chaque version, lisibles sans connexion.
- Les notes des préversions d'essai sont rangées numéro par numéro, avec leur date, dans le journal comme dans les versions que ta borne a sautées.
- La copie des fichiers à l'installation de tables ne fige plus le front-end : elle se fait à part, même pour des gigaoctets.
- Nouveau réglage par table "Amplification de la ROM" (0 à 200 %) : le son joué par la ROM de la machine, ou par son AltSound, se monte ou se baisse en direct dans le menu des deux MagnaSave, et reste enregistré pour la table. Il ne touche pas au "Volume de la ROM" gardé dans la mémoire de la machine. Au-dessus de 100 %, le son peut saturer.

### 0.2.6-essai.55 · 2026-12-06

- Réglages de la machine, table par table : dans « Réglages de cette table », le nouvel onglet « Machine » montre les réglages de la ROM utiles au joueur (billes par partie, avertissements avant tilt, extra balls, replay, langue, jeu gratuit, puis les réglages propres au jeu), avec leur valeur et leur valeur d'usine, sans passer par le menu de service. Disponible pour les tables Williams WPC et Stern SAM dont la ROM est assez documentée ; sinon, l'onglet dit pourquoi.
- Le fichier de la ROM n'est jamais modifié : les réglages vivent dans sa mémoire. Avant ta première modification, Cyber Pinball en garde une copie ; tu peux revenir à cette origine ou aux valeurs d'usine, et tes records restent.
- « Billes par partie » prévient : un nombre différent de 3 retire les scores du classement en direct des parties entre amis jouées à 3 billes.
- Pour les Williams WPC moins documentées, l'onglet propose quelques réglages courants (billes, avertissements avant tilt, extra balls), sans valeur d'usine ; le replay et la langue aussi pour Medieval Madness, Monster Bash, The Addams Family et Twilight Zone (versions de ROM essayées). Leurs parties jouées à un autre nombre que 3 billes sont classées à part.

### 0.2.6-essai.54 · 2026-12-05

- Règles d'une table sans fiche en français : « Demander la fiche en français » (MagnaSave, F6 ou la souris, dans « Prospectus et règles »). Un écran dit ce qui part avant l'envoi : le jeu, la version de la table, son texte de règles et la position des éléments du plateau ; ni donnée personnelle, ni image, ni fichier de table.
- Les fiches en français publiées par l'équipe se téléchargent seules et s'affichent en tête des Règles, avec les tirs numérotés sur le plateau quand la table le permet, en texte sinon ; une fiche pas encore relue le dit.
- Ajouter beaucoup de tables d'un coup (reprise d'une autre installation) ne fige plus le front-end pendant plusieurs minutes : le plan d'installation se calcule à part, et les flippers continuent de répondre.
- Ce calcul est aussi nettement plus rapide sur un gros import : chaque dossier n'est plus relu une fois par ROM.
- L'écran "Plan d'installation" ne relit plus le disque à chaque touche.
- Le "Volume du PuP-Pack" se règle maintenant en direct : avec les deux MagnaSave ensemble, le son du PuP-Pack change pendant la partie, de 0 à 200 %, et reste enregistré pour la table.

### 0.2.6-essai.53 · 2026-12-05

- Les frontons fabriqués par Cyber Pinball (logo sur plateau, tables Pinball FX sans vrai fronton) s’affichent de nouveau.
- Listes à onglets sur le plateau de la borne ("Joueurs", santé de l'installation…) : la liste défile de nouveau avec la sélection, qui ne disparaît plus sous le bas du cadre.
- Plateau tourné, à la souris ou au doigt : le recadrage d'un avatar et le clic sur la barre d'un morceau suivent le bon sens.
- Mises à jour des tables (bêta) : une pastille signale les tables dont une nouvelle version est sortie chez VPS, de l'engrenage à "Tables" puis à la nouvelle entrée "Mises à jour des tables", qui les liste toutes. Chaque table est reconnue une fois (provenance notée à l'installation, ou auteur et version écrits dans la table), puis comparée à la base VPS déjà gardée, sans requête par table : la base n'est relue qu'au plus deux fois par jour, et téléchargée seulement si elle a changé.
- Mises à jour des tables : la pastille se voit aussi sur chaque table de "Toutes les tables" et sur sa fiche, et une ligne "Mise à jour disponible" apparaît en tête du menu en partie ; choisie, elle ouvre l'écran de mise à jour de la table à la fin de la partie. Rien n'est téléchargé sans toi : "Récupérer la nouvelle version", "Ignorer cette version" (la suivante sera signalée) ou "Ce n'est pas ma version" pour corriger la version reconnue.
- Menu système : "Trouver les médias manquants" et "Bibliothèque de ROM" passent dans la sous-rubrique "Tables > Médias et ROM", pour garder "Tables" à huit lignes.
- Contrôle parental activé : le schéma des objectifs du guide du jeu affiche de nouveau l’image du plateau.
- Même correction pour les images de la table dans les propositions de « Médias du jeu » (plateau, fronton, DMD) et pour la vignette vidéo des règles.

### 0.2.6-essai.52 · 2026-12-05

- Diagnostic : une table originale sans ROM ne réclame plus de "ROM absente" parce que son script recopie la bibliothèque générique des contrôleurs sans jamais charger PinMAME.

### 0.2.6-essai.51 · 2026-12-05

- LED adressables éteintes en partie : un "ZeDMD = 1" resté dans les réglages de VPX faisait chercher un écran DMD sur le port de la carte des LED. Cyber Pinball le coupe désormais tout seul quand ce port est celui de tes LED.
- LED du front-end éteintes : le journal dit pourquoi (bandes non pilotables, animations coupées) ou ce qui est envoyé à la carte.
- Rapport de borne : le Cabinet.xml de DOF y est joint.

### 0.2.6-essai.50 · 2026-12-05

- La musique de fond qu'une table joue avec son propre lecteur (une bande originale à ajouter soi-même, par exemple) est maintenant reconnue : elle est copiée depuis ton ancienne installation de Visual Pinball à l'import ou avant la partie, et le Diagnostic la signale quand elle manque.
- Une table qui a son propre dossier de musique ne passe plus pour complète quand sa musique est restée dans celui de VPX : elle est reprise de là.

### 0.2.6-essai.49 · 2026-12-05

- Dans les listes (Joueurs en ligne, menus, réglages, menu en partie), la ligne choisie reste au milieu de la zone visible quand tu les parcours : tu vois ce qui précède et ce qui suit.

### 0.2.6-essai.48 · 2026-12-05

- Chaque table a un "Volume de la table" (menu des deux MagnaSave et réglages de la table) : il multiplie tous les sons de la table sans toucher aux autres réglages, en direct.
- "Volume des bruits" et "Volume de la musique et des voix" montent jusqu'à 200 % : monter l'un baisse l'autre, le plus fort reste au maximum.
- Les tables à PuP-Pack ont un "Volume du PuP-Pack" de 0 à 200 %, appliqué à la partie suivante (au-dessus de 100 %, le son peut saturer).

### 0.2.6-essai.47 · 2026-12-05

- Deux jeux de même titre mais d'un autre fabricant ou d'une autre époque ("Time Machine" de Data East et de Zaccaria) ne sont plus réunis dans le même dossier à l'import : chacun a ses images, son fronton et ses réglages.
- Quand tu ajoutes une autre version d'un jeu déjà installé, tu choisis "Garder les deux" (elle a son propre dossier et sa place sur la roue) ou "Mettre à jour" (elle remplace une version installée).
- Deux jeux déjà mélangés dans un dossier sont signalés par le diagnostic, qui donne à l'autre jeu son propre dossier en un clic.
- Dans "Fichiers de la table", un .vpx qui partage son dossier peut recevoir le sien : "Lui donner son dossier".
- "Déjà installée" et l'import des médias ne confondent plus deux jeux homonymes.

### 0.2.6-essai.46 · 2026-12-05

- Tu choisis l'ordre des médaillons de la roue (Juke-box, Applications, Jeux, Communauté, Arène, Collections) : Menu système > Tables > Roue > « Médaillons de la roue ». Valider prend un médaillon, les flippers le déplacent, Valider le pose.
- Le même écran remplace les six lignes « affiché / masqué » : descends un médaillon sous le dernier pour le masquer, remonte-le pour le remettre.

### 0.2.6-essai.45 · 2026-12-05

- Écran FullDMD : quand le backglass d'une table affiche déjà lui-même le score et les messages du jeu (Back to the Future, par exemple), le DMD de VPX ne les redessine plus par-dessus. Cyber Pinball le règle avant la partie, pour cette table seulement ; si tu remets "DMD dans le cadre du FullDMD" sur Oui pour elle, ton choix est gardé.

### 0.2.6-essai.44 · 2026-12-05

- Score aberrant (des milliards de milliards de points) publié après un simple lancement de table : une mémoire de ROM jamais écrite n'est plus prise pour un score. Rien n'est plus relevé, publié ni compté pour tes niveaux à partir d'elle, et la valeur déjà gardée disparaît de ton classement.

### 0.2.6-essai.43 · 2026-12-05

- VPX corrigé, série 20 : sur les tables WPC95 dont le script lit les sorties 37 à 40 de la ROM, ces sorties arrivent de nouveau à la table. Sur Medieval Madness, le pont-levis s’abaisse sur le plateau, pas seulement au DMD, et le château peut être détruit.

### 0.2.6-essai.41 · 2026-12-05

- Réglages en partie : quand tes flippers sont sur la manette mais qu'une MagnaSave est restée sur une touche du clavier (borne sans ces boutons), Crédit + Start les ouvre aussi. Les aides à l'écran nomment la combinaison de ta borne.
- Cadrage : certains téléviseurs, des LG notamment, annoncent une taille de 160 × 90 cm quel que soit le modèle. Cyber Pinball ne la prend plus pour la vraie, et retire de VPX la taille qu'il avait écrite d'après elle.
- Cadrage : une table dont le cadrage de ton ancienne installation avait été écarté est réexaminée quand la vue de la borne change (écran tourné, passage en mode borne).
- Santé de la borne : un lecteur sans carte ni disque ne déclenche plus l'alerte de disque presque plein.
- VPX : un plantage dont le rapport n'a pas fini de s'écrire est annoncé comme un plantage, et non plus comme un blocage en quittant la table.
- Lanceur analogique : un relâchement franc lance désormais la bille avec la force du tirage, sans devoir accompagner la tige, sur les cartes qui n'envoient que la position (VPX de Cyber Pinball, série 19).

### 0.2.6-essai.40 · 2026-12-05

- Une table qui a plusieurs versions dans le même dossier garde un VPX par version : choisir un autre VPX dans « Gérer la table… », « Jouée avec », ne change plus celui des autres versions. Une version qui avait pris le choix d'une autre se remet sur le VPX voulu dans sa propre fiche.
- Tu peux supprimer plusieurs tables d'un coup (Menu système › Tables › Toutes les tables › Supprimer plusieurs tables…) : coche-les, trie-les par place prise, vérifie la liste, puis confirme. Elles partent dans la corbeille de Cyber Pinball, et une table tenue par un autre programme reste cochée sans empêcher les autres de partir.
- Supprimer une version d'une table n'emporte plus les fichiers d'une autre version dont le nom commence pareil (« Foo.vpx » et « Foo.v2.vpx »).

### 0.2.6-essai.39 · 2026-12-05

- Playfield tourné en portrait dans Windows (90° ou 270°) : sa taille est lue après rotation. La table Pinball FX n'est plus reposée en paysage à cheval sur les autres écrans, la fenêtre du playfield couvre tout son écran et le cadrage de VPX est calculé pour la bonne image. Une borne déjà configurée avec la mauvaise taille est remise à l'endroit toute seule.
- Pinball FX3 : l'orientation à saisir dans le jeu tient compte d'un Windows tourné après la configuration de la borne (elle pouvait mettre la table en travers).

### 0.2.6-essai.38 · 2026-12-05

- Position du DMD pendant une partie : le fond du FullDMD reste affiché au lieu de passer au noir, tu peux placer le DMD d'après lui.
- DMD sur la roue : pendant le réglage, le média du FullDMD se voit autour des points dès l'ouverture.
- Jeux : dans chaque jeu, les boutons de navigation de la borne (Précédent, Suivant, Valider, Retour), tels que tu les as réglés, parcourent ses menus, valident et reviennent en arrière ; ses autres actions prennent les boutons libres, Start seulement faute de mieux. Un téléphone qui attend se répond avec Valider ou Retour, même en jeu.
- Jeux : chaque jeu du catalogue, et Diapason, a sa vraie image dans la grille, le catalogue et la fiche.
- Jeux : X-Moto, injouable avec les boutons de la borne, sort du catalogue ; son installation faite par Cyber Pinball est retirée, avec son téléchargement.
- Jeux : nouveau dessin du médaillon, une manette dans le rond, entourée d’un casse-briques.

### 0.2.6-essai.37 · 2026-12-05

- Jeux : Diapason ouvre la liste, devant les autres jeux. Tu peux toujours le déplacer.
- Aides à l'écran : les menus, fiches et messages disent "Valider" et "Retour" là où ils disaient "Start" et "Exit". Ce sont les boutons réglés pour l'interface de ta borne qui agissent, par exemple tes MagnaSave. "Start" et "Exit" ne nomment plus que les boutons du jeu, en partie ou dans un jeu lancé depuis la rubrique Jeux.
- Télécommande du téléphone : ses boutons "Valider" et "Retour" sont traduits.
- Pied de la roue : "Menu système" ne passe plus sur deux lignes. Au bureau sur un écran 5:4, le repère des MagnaSave cède sa place pour que tout reste dans l'écran.

### 0.2.6-essai.36 · 2026-12-05

- Diapason : les combos se voient et s'entendent. Les bords de la piste prennent feu à mesure que le combo monte. Chaque palier s'annonce en grand, sur la piste, le fronton et le DMD : Crescendo (×2 à 10 frappes), Fortissimo (×4 à 25), Apothéose (×8 à 50). À 100 frappes sans faute, c'est l'Ovation, et la foule se lève et acclame.
- Diapason : un combo cassé se brise en éclats (« Combo perdu, retour à ×1 »), et chaque palier a son jingle. Tous les sons sont synthétisés par le jeu. Les sons de frappe se coupent dans les réglages.
- Diapason : deux nouvelles façons de jouer. Les notes tenues se gardent enfoncées jusqu'au bout du ruban et rapportent des points tant qu'on tient. Les solos dorés, dans les passages les plus intenses, paient un bonus s'ils sont joués sans faute.
- Diapason : les niveaux se débloquent un par un. Seul Éveil est ouvert au début ; finir un morceau au rang Musicien ou mieux ouvre le niveau suivant, que l'écran de fin annonce.
- Diapason : sur une borne aux noms de boutons longs (« Bouton 5 du joystick »), les onglets des niveaux ne se collent plus les uns aux autres et la barre d'aide du bas passe à la ligne au lieu de sortir de l'écran.

### 0.2.6-essai.35 · 2026-12-05

- DudesCab en mode MX : ses LED adressables suivent maintenant le front-end, lues sur la carte sans rien décrire ; l'USB est rendu à DOF avant la partie. Merci à lechable472-cloud pour cette contribution.
- Jeux : Diapason, le jeu de rythme de Cyber Pinball, est dans la grille sans rien à installer. Valider l'ouvre sur le playfield, le fronton et le DMD ; la musique du Juke-box s'arrête ; le quitter depuis son accueil ramène à la roue. Il se déplace dans la liste, mais ne se retire pas.
- Jeux : les écrans disent « Valider » là où ils disaient « Start », et le catalogue n'annonce « MagnaSave » que si un MagnaSave de la borne est libre.

### 0.2.6-essai.34 · 2026-12-05

- "Parties du jeu" : la ligne "Couleurs du DMD (altcolor)" s'appelle "Colorisation du DMD", et son écran dit les formats acceptés (Serum, PIN2DMD .pal et .vni, ou .pac).
- Recherche d'une colorisation : les résultats en .pac sont reconnus, la recherche sur le web ne demande plus seulement du Serum, et chaque proposition de la base des tables indique son format (Serum ou Pin2DMD).

### 0.2.6-essai.32 · 2026-12-05

- Nouveau : une entrée "Jeux" dans la roue (bêta) pour lancer depuis la borne autre chose que des flippers. Les jeux s'ouvrent au fronton, ou au playfield en portrait au choix, et Exit maintenu 1 s les ferme pour revenir à la roue.
- Jeux : un catalogue de six jeux gratuits (Pixel Wheels, CaveExpress, Open Surge, X-Moto, Gunroar, Torus Trooper), téléchargés chez leur auteur, vérifiés avant installation et installés sans droits d'administrateur. Cyber Pinball n'en héberge aucun.
- Jeux : "Ajouter un jeu" prend aussi un jeu déjà installé sur la borne (son programme .exe, depuis la borne ou ton téléphone), avec son nom, son image et son écran.
- Jeux : chaque jeu a ses commandes, qui traduisent les boutons de la borne en touches du jeu, sans aucun pilote à installer.

### 0.2.6-essai.31 · 2026-12-04

- Juke-box : Exit jusqu'à la roue ne coupe plus le morceau en cours. La version précédente l'annonçait, mais la musique s'arrêtait encore au retour à la roue : elle continue maintenant, en pause si tu l'avais mise en pause, jusqu'au lancement d'une partie. Le bandeau des commandes dit « Roue · la musique continue », ou « Roue » quand rien ne joue.

### 0.2.6-essai.30 · 2026-12-04

- DMD en couleur avec les fichiers .pac (PIN2DMD) : pose le .pac dans le dossier vni de la table, sous le nom de sa ROM, et le DMD passe en couleur. Un fichier seul sous un autre nom est renommé avant la partie, et la santé de la table signale s'il manque le Visual C++ 2013 de Microsoft sur ton PC.

### 0.2.6-essai.29 · 2026-12-04

- Diapason, prototype d'un jeu de rythme sur les morceaux du Juke-box présents sur la borne : des volumes de lumière descendent des cordes du playfield jusqu'aux boutons (flippers et MagnaSave, puis Start, Lancer et nudge aux niveaux durs), avec le clip ou un visualiseur au fronton et un habillage du DMD. Chaque morceau s'analyse une fois sur la borne (tempo, temps, partitions de quatre niveaux), puis sa partition reste en mémoire. Décalage du son et de l'image réglable. Pas encore dans le menu : il s'ouvre au lancement avec --rythme.

### 0.2.6-essai.28 · 2026-12-04

- Juke-box : sur l'écran de gestion de tes playlists, la mention "JUKE-BOX" en haut à droite disparaît ; la carte du joueur et les pastilles gardent la même place que sur les autres écrans, sans plus rien recouvrir.
- Juke-box : la musique continue quand tu quittes le lecteur. Tu reviens à la roue, tu choisis une table, tu ouvres le Menu système ou une fiche : le morceau en cours joue toujours, et les suivants s'enchaînent. Seul le lancement d'une partie l'arrête. Rouvrir le Juke-box depuis la roue reprend le lecteur là où il en est, sans couper le morceau.
- Pendant ce temps, l'écran des tables retrouve ses médias, son DMD et ses boutons ; la musique et le son des vidéos du menu se taisent pour ne pas se mélanger au Juke-box.
- En borne, la gestion du Juke-box ne met plus la musique en pause : elle continue, comme au bureau.
- Au téléphone, pause, suivant, précédent et avance commandent le morceau sans changer d'écran ; Quitter arrête la musique.
- Sans aucune table, le front-end arrive sur la roue : ses médaillons (Juke-box, Communauté, Nouveautés…) sont accessibles, et une entrée « Ajouter une table » tient la place des tables. Start ouvre l'ajout.
- Dans la roue, une table sans image de roue (nom ou initiale) et l'entrée d'ajout ont désormais un vrai médaillon, au même anneau chromé que les médaillons Juke-box et Communauté.

### 0.2.6-essai.27 · 2026-12-04

- Télécommande : le mot de passe tapé au téléphone reste masqué aussi dans les fenêtres d'Edge (connexion à Google du Juke-box, Applications), avec l'œil pour l'afficher.

### 0.2.6-essai.26 · 2026-12-04

- Juke-box : « Chercher sur YouTube » cherche désormais dans le Juke-box lui-même. Tape quelques mots (clavier à l’écran, vrai clavier ou téléphone) : les morceaux et les playlists trouvés s’affichent avec leur miniature, tu peux écouter un morceau avant de le prendre, et Start ouvre l’import. Avec ton compte YouTube connecté, la recherche se fait avec lui ; sans compte, elle marche aussi.
- Compte YouTube : une fois connecté, on ne te redemande plus de te connecter. Dans « Récupérer », le bandeau rappelle que ta connexion sert aux recherches du Juke-box et que tu navigues là sans compte.
- Compte YouTube : quand Microsoft Edge ne peut pas être relu, la connexion est dite « pas vérifiée » au lieu de « pas connecté », et Cyber Pinball réessaie.

### 0.2.6-essai.25 · 2026-12-04

- Sur une borne sans souris, le pointeur déplacé avec ton téléphone (connexion à YouTube dans Edge, applications, fenêtre "Récupérer") reste visible : Cyber Pinball dessine le sien quand Windows ne montre pas le curseur.
- Juke-box : ajouter un morceau ou une vidéo seule est direct. Il va dans "Mes morceaux", créée au premier ajout (tu peux la renommer), ou dans la playlist ouverte si tu l'ajoutes depuis elle. Plus besoin de choisir ou de nommer une playlist.
- Juke-box : un lien qui montre une vidéo dans une playlist te demande "Ce morceau seul" ou "Toute la playlist", au lieu d'importer la playlist d'office. Le lien d'un Mix YouTube prend directement le morceau.
- Juke-box : l'écran d'import parle de morceaux, de vidéos et de playlists, et le clavier à l'écran commence par l'adresse d'une vidéo.

### 0.2.6-essai.24 · 2026-12-04

- Télécommande : un mot de passe tapé au téléphone (compte Cyber Pinball, page web) est masqué par des points ; un œil à côté du champ l'affiche en clair le temps de le vérifier.

### 0.2.6-essai.23 · 2026-12-04

- Téléphone : le volume de la borne se règle en glissant le doigt sur la barre, ou en la touchant à l'endroit voulu ; les boutons Volume − et Volume + disparaissent, Muet reste.

### 0.2.6-essai.22 · 2026-12-03

- Le compteur de la roue ne compte plus que les tables : les médaillons Juke-box, Applications, Communauté, Arène et Collections n'y sont plus ajoutés. Sur un médaillon, la place s'affiche « – ».

### 0.2.6-essai.21 · 2026-12-03

- Crédit : le bouton « Crédit » insère de nouveau la pièce que toutes les tables acceptent (la touche 5 de VPX). Depuis la 0.2.5-essai.44, le bouton principal envoyait le deuxième monnayeur de VPX : certaines tables refusaient la pièce, d'autres donnaient 4, 2 ou 1 1/4 crédit. Les bornes déjà réglées sont reprises toutes seules, sans rien refaire. Les autres monnayeurs s'appellent désormais « Monnayeur 2, 3, 4 » (boutons avancés).

### 0.2.6-essai.20 · 2026-12-03

- Si les boutons répondent encore en retard par moments au lancement, le journal dit maintenant quel code occupait Cyber Pinball à chaque blocage de la première minute.

### 0.2.6-essai.19 · 2026-12-03

- Couleurs du DMD : la Santé dit désormais que les .pac sont des colorisations chiffrées par PIN2DMD, et ce qu'il faut déposer pour une colorisation ne propose plus les .pac, que VPX ne lit pas.

### 0.2.6-essai.18 · 2026-12-03

- Fermeture : avec le mode débogage activé, sa fenêtre pouvait revenir pendant que Cyber Pinball se fermait et retenir la sortie une quinzaine de secondes, mise à jour légère comprise. Elle ne revient plus.
- Journal : le mode débogage ne fait plus noter à chaque démarrage une fausse alerte "variables d'essai".
- Diagnostic des tables : plus rapide, les anciennes installations de Visual Pinball ne sont cherchées sur tes disques que s'il manque vraiment une musique ou un dossier du DMD.

### 0.2.6-essai.17 · 2026-12-02

- Les boutons répondent sans à-coups pendant les premières dizaines de secondes après le lancement : la vérification des tables de la Santé de la borne se fait désormais en arrière-plan, à part de ce qui reçoit les touches. C'est surtout au premier lancement après l'allumage que la différence se sent.
- Journal : un arrêt qui retarde les boutons dit désormais quelle tâche tournait à ce moment-là.

### 0.2.6-essai.16 · 2026-12-02

- La vidéo que tu mets au fronton s'entend maintenant sur la roue, quand le jeu n'a pas de fichier de musique ou que la musique des jeux est coupée. Elle passe avant la musique tirée de la ROM et le son de la vidéo du plateau. Il faut une vidéo MP4 avec une piste audio ; son volume est "Son des vidéos du front-end".

### 0.2.6-essai.15 · 2026-12-02

- PuP-Packs : les vidéos prévues pour ton FullDMD (Pulp Fiction, Retour vers le futur, La Quatrième Dimension) n'apparaissent plus décalées sur le fronton. La position d'un écran désigne maintenant le vrai écran de la borne, comme avec PinUP Player.
- Si une vidéo est prévue pour un écran que ta borne n'a pas, elle ne s'affiche nulle part : elle ne vient plus recouvrir un autre écran.
- Son SSF : une paire de haut-parleurs que ta carte son déclare sur la façade du PC n'est plus ignorée. Les exciters qui y sont branchés sont proposés et testés.
- Son SSF : la vérification rapide fait maintenant sonner toutes les paires de la carte, même celles où aucun câble n'est détecté, et te demande où tu les entends.

### 0.2.6-essai.13 · 2026-12-02

- Santé de la borne : en remontant le bilan aux flippers, tu atteins maintenant les onglets (Vue d'ensemble, Performances) au lieu de repartir tout en bas ; en descendant, tu passes aux actions.
- Les onglets restent accrochés en haut de l'écran pendant que la liste défile (Santé de la borne, Joueurs en ligne…) : un onglet choisi est toujours visible.
- Un écran à onglets dont la liste est vide affiche quand même ses onglets.
- Son du plateau en avant-arrière : quand les bruits du plateau passent par les deux haut-parleurs de l'écran du playfield couché, l'un de ton côté et l'autre côté fronton, ils suivent la bille du bas vers le haut. L'assistant « Son de la borne » joue un son sur un seul haut-parleur et demande d'où il vient ; le réglage existe aussi dans le menu de VPX en partie et dans Réglages › Essentiels › Haut-parleurs du plateau (tables VPX seulement, stéréo dans le casque VR).

### 0.2.6-essai.12 · 2026-12-02

- Choisir un fichier : un emplacement "Documents" mène droit à ton dossier Documents, même quand Windows le range dans OneDrive.
- Choisir un fichier : les anciens raccourcis cachés de Windows ("Documents and Settings", "Mes documents"...), qui répondaient toujours "Windows refuse l'accès à ce dossier", n'apparaissent plus.

### 0.2.6-essai.11 · 2026-12-02

- Sur les tables à ROM, la boîte de débogage de VPX "ajouter une bille" ("Click YES to Add a ball to the Trough") ne s'ouvre plus pendant une partie, même si tu presses Extra Ball (la touche B, que VPX lui réserve même sans bouton, ou un bouton voisin des flippers) : elle n'interrompt plus ta partie.
- Le journal indique désormais, pour une table à ROM, quand Extra Ball a été pressé en partie et sur quelle liaison, pour retrouver le bouton en cause.

### 0.2.6-essai.10 · 2026-12-02

- Borne réglée avant le changement des monnayeurs : chaque touche revient sur la pièce de VPX qu'elle envoyait. Ton ancienne touche "Crédit" est maintenant rangée sous "1/2 crédit" (boutons avancés), et les tables qui n'acceptaient plus ta pièce la reprennent. Rien à régler de ton côté.
- Les boutons de monnayeur se nomment par ce qu'ils paient : "1 crédit" et "1/2 crédit" (selon le tarif de la table), puis "Monnayeur 3" et "Monnayeur 4".
- Casque VR : sur une borne reprise, le bouton "Crédit" des manettes envoie de nouveau la même pièce qu'avant.
- Future Pinball et jeux Zen avec des boutons de joystick : chacun de tes monnayeurs insère une pièce, quel que soit le bouton sous lequel il est relevé.

### 0.2.6-essai.9 · 2026-12-02

- Une ROM qui ne démarre pas est maintenant signalée, au retour de la partie et dans le diagnostic de la table : tu vois quelle ROM, quels fichiers manquent dans son zip et quoi faire.
- Les messages d'erreur de script de VPX ne s'affichent plus avec des accents cassés ("propriÃ©tÃ©" redevient "propriété"), à l'écran comme dans le journal.
- Disposition des écrans : quand un écran configuré n'est pas branché, les flèches ne provoquent plus d'erreur. L'éditeur nomme l'écran absent et dit quoi faire (le rebrancher ou en choisir un autre), et sa zone enregistrée est gardée.
- Orientation et taille du playfield : si son écran n'est pas branché, le réglage le dit et propose de quitter sans rien changer.

### 0.2.6-essai.8 · 2026-12-02

- Tables qui proposent plusieurs ROM (Twilight Zone, par exemple) : Cyber Pinball prépare désormais la ROM que la table choisit, et la première partie ne s'arrête plus sur « FACTORY SETTINGS RESTORED ».

### 0.2.6-essai.7 · 2026-12-02

- VPX corrigé, série 16 : les fondus de tes toys ne durent plus le double de ce que prévoit la table. La bibliothèque DOF avançait deux fois la minuterie de chaque fondu.
- VPX corrigé, série 16 : les avertissements et les erreurs de la bibliothèque DOF arrivent maintenant dans le journal de VPX, donc dans tes rapports. Avant, ils étaient tous perdus.

### 0.2.6-essai.6 · 2026-12-02

- Réglages en partie : quand le DMD touche un bord de l'écran (la bande DMD d'un fronton, par exemple), les coins que tu tires à la souris restent entiers à l'écran, et la taille affichée d'un petit DMD posé dans un coin aussi.
- Réglages en partie : avec un grand DMD sur l'écran du plateau, le menu se raccourcit à côté de lui au lieu de le cacher ; ses lignes défilent.
- Disposition des écrans : les coins des zones qui touchent un bord restent entiers à l'écran.

### 0.2.6-essai.5 · 2026-12-02

- Réglages en partie (les deux boutons MagnaSave) sur un écran du plateau en paysage : quand le menu complet est plus haut que l'écran (volumes, sorties SSF, vue 3D, cadrage), la liste des lignes défile au lieu d'être rognée. La ligne choisie reste toujours visible, de la première à "Reprendre la partie", et un filet sur le bord de la liste signale les lignes cachées en haut ou en bas.

### 0.2.6-essai.4 · 2026-12-02

- Relancer une table avec Start juste après la partie montre maintenant le chargement et le backglass de cette table, et non plus ceux de la première table de la roue.

### 0.2.6-essai.3 · 2026-12-01

- Menu des réglages en partie : les deux lignes de volume de VPX disent enfin ce qu'elles règlent. "Volume du plateau" devient "Volume des bruits" (flippers, bille, bumpers) et "Volume du backglass" devient "Volume de la musique et des voix", pour ne plus les confondre avec les lignes "Sortie" (une par paire de haut-parleurs). Les réglages de la table portent les mêmes noms.

### 0.2.6-essai.2 · 2026-12-01

- Exclusion de VPX de l'analyse de Defender : elle est maintenant toujours atteignable, sans attendre qu'une partie ait été ralentie. Dès que VPX est installé, Santé de la borne (vue d'ensemble et onglet "Performances") montre la ligne "VPX n'est pas exclu de l'analyse de Defender", qui ouvre l'écran pour poser ou retirer l'exclusion. Tant que rien n'est mesuré, la ligne est neutre : aucune pastille.

### 0.2.6-essai.1 · 2026-12-01

- DMD réel : le PinDMD v3 devient le quatrième afficheur pris en charge, après le ZeDMD, le PIN2DMD et le Pixelcade. Cyber Pinball le pilote lui-même, dans le serveur du DMD, en partie comme dans les menus, car le module DMD de VPX ne le connaît pas. Cette fonction est livrée sans test sur un vrai PinDMD v3 : seul le format des trames, repris de libdmdutil, est vérifié. Si tu en as un, essaie-la et dis-nous si ça marche.
- Le PinDMD v3 n'a pas d'identifiant USB connu : il n'est donc jamais reconnu tout seul. Dans "Réglages, DMD réel", mets "PinDMD3" sur "Oui" ; le serveur du DMD cherche alors la carte sur les ports série (un essai toutes les 10 secondes) et le journal dit pourquoi aucun port ne répond. Ferme Popper et dmdext avant, un seul programme à la fois peut ouvrir la carte.

## 0.2.5

### 0.2.5-essai.60 · 2026-12-01

- Assistant, étape "Nudge et tilt" : le point qui suit tes secousses bouge maintenant quel que soit le mode du tilt (avant, il ne bougeait qu'avec le "Balancier simulé par VPX", et rien n'expliquait pourquoi). Seul le contact dépend du mode : le vrai balancier de la borne allume l'anneau, ou le balancier simulé. Les explications de chaque mode sont réécrites en clair, sans jargon.

### 0.2.5-essai.59 · 2026-12-01

- Assistant, boutons du jeu, boutons avancés et boutons de l'interface : après avoir refait la touche d'un bouton, le curseur reste sur ce bouton au lieu de revenir aux actions du bas. Tu peux corriger plusieurs boutons de suite sans refaire à chaque fois le chemin jusqu'au suivant.
- Assistant, boutons du jeu : "Valider" suffit. Il n'est plus grisé tant que les touches changées n'ont pas été pressées sur la borne ("Faire : … ○") et ne demande plus d'essai ; seules deux touches identiques le bloquent, avec leur raison dessous. Les boutons pressés restent cochés ✓ dans la liste, à titre d'information.

### 0.2.5-essai.58 · 2026-12-01

- Assistant : une fois l'orientation du playfield choisie, toutes les étapes suivantes (boutons du jeu, lanceur, tilt…) s'affichent dans cette orientation sur chaque écran, même sur une borne neuve où rien n'était encore enregistré. Avant, l'écran restait en paysage à l'étape « Boutons du jeu ».
- Assistant : les boutons du jeu se relèvent sur deux écrans, "Boutons du jeu" puis "Boutons avancés" (Crédit 2 à 4, Fire, règles, debug, mode nuit), chacun avec sa pastille dans la frise des étapes. Les vingt et un boutons du premier tiennent entiers à l'écran, en tuiles (le nom au-dessus, la touche dessous), sans cadre qui défile ni ligne rognée, en paysage comme en portrait, en 1080p comme en 4K. Les deux écrans partagent leurs touches, et "Précédent" revient de l'un à l'autre.
- Assistant, relevé des boutons du jeu et de l'interface : en paysage, le nom du bouton et la consigne tiennent sur une seule ligne ("Lanceur : appuie sur le bouton"), le nom en grand et en couleur, la consigne à côté en plus petit ; en portrait, le nom passe au-dessus et la consigne dessous, sans rien rogner. Rien ne bouge d'un état à l'autre, et un nom long réduit la ligne au lieu de la casser.
- Boutons : la "petite pièce" devient "Crédit 2" (comme VPX numérote ses monnayeurs), avec Crédit, Crédit 3 et Crédit 4. Les touches et les réglages déjà enregistrés ne changent pas, seuls les noms affichés, l'aide et les manuels changent.

### 0.2.5-essai.57 · 2026-12-01

- Assistant, étape "Son" : la liste des sorties audio est relue en entrant dans l'étape, puis toutes les 2 secondes tant que tu choisis une configuration ou que tu écoutes les tests. Un écran réveillé après le démarrage de l'assistant (HDMI, USB-C du DMD) apporte sa sortie, qui reçoit son test à son tour : tu ne retombes plus sur 2 tests quand la borne en a 4.
- Assistant, étape "Son" : deux écrans de même modèle ont deux sorties de même nom ; chacune joue maintenant sa propre sortie dans Windows, au lieu que les deux tests sonnent au même endroit.

### 0.2.5-essai.56 · 2026-12-01

- Assistant, étape « Boutons de l'interface » : la liste ne défile plus et ne coupe plus de lignes. Les huit boutons sont en deux blocs lisibles (les quatre essentiels, puis les autres), chaque tuile avec le nom au-dessus et la touche dessous, bien alignés même avec « Bouton 8 du joystick » ; les commandes sont de même largeur, trois par rangée ; l'aide tient en une seule ligne.

### 0.2.5-essai.55 · 2026-12-01

- Au récapitulatif de l'assistant et à la confirmation d'une orientation d'écran, Précédent et Suivant choisissent un bouton d'action du bas de l'écran (Revenir, Enregistrer, Recommencer ; Garder cette orientation, Revenir à l'orientation d'origine) et Valider presse celui qui est choisi. « Recommencer », qui ne se faisait qu'à la souris, se choisit maintenant aux flippers. Sans toucher au curseur, Valider fait ce qu'il faisait.

### 0.2.5-essai.54 · 2026-12-01

- Étape « Boutons de l'interface » en deux temps : tu relèves d'abord les quatre boutons essentiels (Précédent, Suivant, Valider, Retour), qui pilotent aussitôt la suite ; ils restent seuls en lumière pendant ce temps, le reste de la liste est grisé et détaché par un intertitre. Ensuite, c'est l'inverse : les quatre essentiels sont grisés, et les autres boutons (aide-mémoire, réglages, bureau Windows, mode nuit) se relèvent depuis le récapitulatif, à ton rythme.
- Au récapitulatif des boutons de l'interface, Précédent et Suivant font circuler le curseur d'un bouton à l'autre puis jusqu'aux boutons d'action du bas (Valider, Précédent, Touches par défaut, Tout modifier, Annuler la dernière touche), puis reviennent au début ; Valider les valide sans essayer chaque bouton. Circuler ne change jamais l'affectation des quatre boutons. La souris reste utilisable partout.
- Le bouton facultatif « Quitter sans enregistrer » disparaît des boutons de l'interface : Retour maintenu 2 secondes, Ctrl+Q ou le bouton en haut à droite de l'écran font déjà la même chose. Une configuration qui le contenait est lue sans erreur, il est simplement ignoré.

### 0.2.5-essai.53 · 2026-12-01

- Table surprise n'est plus en bêta.

### 0.2.5-essai.52 · 2026-12-01

- Assistant de premier démarrage : le bouton Retour de la borne pilote maintenant toutes les étapes, sans clavier ni souris. Il recule d'une étape (il ne quitte plus l'assistant sans confirmation) ; le maintenir 2 secondes reste le geste pour sortir, avec confirmation. « Recommencer » et « Aucun écran » se choisissent dans la liste (Suivant, puis Valider) ou d'un clic.
- Les consignes de l'assistant disent le vrai nom de tes boutons, Précédent, Suivant, Valider et Retour, au lieu de « bouton 7 » ou de « Flippers / Start / Exit » : le nom seul pour un bouton de joystick, le nom et la touche pour un clavier. Même chose dans l'étape du lanceur, du tilt et de l'essai des boutons.
- Étape « Boutons de l'interface » en deux temps : tu relèves d'abord les quatre boutons essentiels (Précédent, Suivant, Valider, Retour), qui pilotent aussitôt la suite ; les autres boutons (aide-mémoire, réglages, bureau Windows, mode nuit, quitter) se relèvent ensuite depuis le récapitulatif, à ton rythme, avec les quatre boutons seuls.

### 0.2.5-essai.50 · 2026-12-01

- Assistant de premier démarrage : nouvel ordre, pensé pour que le joueur puisse naviguer avant de choisir quoi que ce soit. D'abord les boutons de l'interface (de quoi se déplacer et valider), puis l'affectation des écrans (playfield, backglass, DMD, topper), puis l'orientation du playfield, puis le réglage du son, puis les boutons du jeu, et ensuite seulement le lanceur, le nudge et le tilt, la disposition et le récapitulatif. Le réglage du son connaît désormais l'écran du backglass.
- Retour arrière : chaque retour ramène à l'étape précédente de cet ordre (du premier écran aux boutons de l'interface, de l'orientation au dernier écran affecté, du son à l'orientation, des boutons du jeu au son ou, sans sortie audio à régler, à l'orientation, de la disposition au tilt) ; la frise des étapes suit le nouvel ordre.

### 0.2.5-essai.49 · 2026-11-30

- Assistant de premier démarrage : nouvel ordre, pensé pour que le joueur puisse naviguer avant de choisir quoi que ce soit. D'abord les boutons de l'interface (de quoi se déplacer et valider), puis l'orientation des écrans, puis le réglage du son, puis les boutons du jeu, et ensuite seulement le lanceur, le nudge et le tilt, les autres écrans, la disposition et le récapitulatif.
- L'écran d'entrée « Tes boutons répondent-ils ? » est retiré : le premier écran redevient « Vos boutons sont-ils déjà les bons ? », qui sert maintenant de point de départ à toute l'assistance.
- Retour arrière : des boutons du jeu on revient au son (ou, s'il n'y a aucune sortie audio à régler, à l'orientation), et du son à l'orientation ; la frise des étapes suit le nouvel ordre.

### 0.2.5-essai.48 · 2026-11-30

- Lanceur analogique : l'essai de l'assistant relève la position du lanceur à chaque sondage de la manette (toutes les 10 ms) et non plus toutes les 30 ms. Un lâcher aussitôt tiré ne tenait que quelques millisecondes à plein recul et la jauge l'ignorait (tiré à fond, elle indiquait 34 à 60 %).
- Le journal garde les relevés qui précèdent chaque tir (instant et position), pour voir ce que le lanceur envoie vraiment quand la force paraît faible.

### 0.2.5-essai.47 · 2026-11-30

- Assistant de premier démarrage, borne neuve : le premier écran (orientation) demande d'abord "Tes boutons répondent-ils ?". Un flipper, Start ou Exit qui répond laisse l'orientation continuer.
- Si rien ne répond au bout de 20 s, ou sur "Mes boutons ne répondent pas : les régler d'abord", l'assistant relève d'abord les boutons, puis revient à l'orientation : plus personne n'est bloqué sans clavier ni souris.
- Une borne déjà réglée n'a pas cette question : ses boutons sont connus.

### 0.2.5-essai.46 · 2026-11-30

- Volume de chaque sortie audio, par table : dans le menu des deux MagnaSave, une ligne "Sortie" par sortie configurée à l'étape "Son" de l'assistant (fronton, plateau, et chaque paire de haut-parleurs de la carte du plateau en SSF : avant, arrière, côté), réglée aux flippers par pas de 5 %, appliquée en direct et retrouvée à la partie suivante de cette table. Le volume de Windows (mode nuit) et le volume général de VPX ne sont pas touchés, et les niveaux d'avant sont rendus à la fin de la partie.
- L'assistant retient où chaque paire de haut-parleurs a été entendue au test des canaux : la ligne de la paire porte ce nom ("Arrière · plateau, côté fronton"). Une borne configurée avant cette version garde des noms génériques ("Avant", "Arrière") avec l'indication de refaire le test des canaux pour les nommer.

### 0.2.5-essai.45 · 2026-11-30

- Mode invité : à l'activation, un rappel de dix secondes dit comment en sortir ("Pour sortir : flippers + MagnaSave tenus 3 secondes"), à côté du cadenas. Avant, la combinaison n'était écrite que sur l'écran d'entrée du menu système, que l'invité ne peut plus ouvrir.

### 0.2.5-essai.43 · 2026-11-30

- Assistant de premier démarrage : l'orientation vient en premier (écran du playfield, bord des flippers, diagonale), avant les boutons ; les autres écrans suivent après le tilt.
- Chaque étape facultative (lanceur analogique, nudge et tilt, disposition, son) propose "Passer cette étape (je la ferai plus tard)", dit à quoi elle sert, ce qui se passe si on la passe, et où la refaire (Menu système > Ma borne > Configuration de la borne) ; les étapes obligatoires affichent pourquoi elles ne se passent pas.
- Étape Son : l'arrière et les côtés (exciters) sonnent en trois coups graves à gauche puis trois plus aigus à droite, qu'on peut compter même sur un petit transducteur ; les bips restent pour le fronton.
- Choix du son : l'option SSF dit ce qu'elle fait (des exciters font vibrer la caisse avec les bruits du jeu), et la stéréo dit qu'elle est sans exciters.

### 0.2.5-essai.42 · 2026-11-30

- Boutons de la borne : le bouton "Crédit" affiché d'office envoie maintenant le crédit plein (Crédit 2 de VPX) ; la "Petite pièce" (Crédit 1 de VPX, qui ne paie souvent qu'un demi-crédit) passe dans les boutons avancés. Ton "Crédit" déjà relevé garde sa touche et, avec elle, paie désormais une partie là où une seule pièce suffit.
- Les aides le disent : selon le tarif de la table, une pièce peut ne pas suffire à lancer une partie. Insère-en alors une deuxième.
- Son du menu au retour d'une partie : un son de la roue qui refuse un instant sa sortie est réessayé au lieu de rester sur la sortie par défaut de Windows, et les sons de l'interface s'ouvrent directement sur la sortie du menu. Le journal note ces refus, ce qui joue dans chaque fenêtre et le chemin du son dans Chromium, pour trouver la cause des 5 secondes de son sur le mauvais écran.

### 0.2.5-essai.41 · 2026-11-30

- Assistant : les consignes du bas ne passent plus sous les boutons d'action. Sur "Boutons du jeu" et au récapitulatif, la liste des boutons prend la place qui reste et défile (la ligne en cours reste visible) ; le récapitulatif passe sur deux colonnes s'il est encore trop haut. Plus rien ne se recouvre, quels que soient la définition et le format de l'écran.

### 0.2.5-essai.40 · 2026-11-30

- De retour sur la roue après une partie, le son du menu ne passe plus par une autre sortie et les écrans ne se rechargent plus : Cyber Pinball attend que Windows accepte de nouveau la sortie du menu avant d'y remettre le son, puis rend la sortie par défaut d'avant la partie.

### 0.2.5-essai.39 · 2026-11-30

- Pinball FX, Pinball FX3, Pinball FX Midnight et Future Pinball : quand tu appuies sur Exit en partie, une ligne par-dessus le jeu te dit comment revenir à Cyber Pinball ("maintiens Exit 2 s"). Avant, elle n'apparaissait que sur l'écran de chargement : en cherchant la sortie en pleine partie, rien ne l'indiquait.

### 0.2.5-essai.38 · 2026-11-30

- Assistant : la marque "CYBER PINBALL" en haut des écrans de l'assistant retrouve son allure. Les cases de l'essai des boutons lui avaient pris son style (fond, bordure, marge) ; l'en-tête grandissait et, pendant la disposition des écrans, PINBALL passait sous le panneau.
- Coulisses : un test qui échoue dans un module partagé par plusieurs fichiers de test est maintenant reproché au bon fichier. Avant, la livraison le prenait pour une sortie illisible et refaisait toute la suite trois fois pour rien ; et s'il échouait en même temps qu'un autre test, il passait inaperçu.

### 0.2.5-essai.37 · 2026-11-30

- De retour sur la roue après une partie, quand le son n'est pas sur la sortie configurée, Cyber Pinball redémarre son son dès qu'il s'en aperçoit, en 5 secondes environ au lieu de plus d'une minute : les réparations qui passaient avant n'y arrivaient pas.

### 0.2.5-essai.36 · 2026-11-30

- De retour sur la roue après certaines parties (Ghostbusters, par exemple), le son restait parfois sur une autre sortie que celle configurée, même après la réparation. La réparation insiste maintenant plus longtemps quand la sortie tarde à se libérer après la fermeture du jeu, tout le son de Cyber Pinball (Juke-box compris) quitte la sortie pendant ce temps, et si rien n'y fait, Cyber Pinball redémarre son propre son : les écrans de la roue se rechargent un instant et tout le son repart sur la sortie configurée.

### 0.2.5-essai.35 · 2026-11-30

- VPX corrigé, série 15 : VPX ne plante plus quand tu mets PinMAME en pause avec F1 ou quand un écran DMD apparaît en cours de partie (plugin DMDUtil), ni dans le son des tables DCS comme Attack from Mars, Revenge from Mars, Tales of the Arabian Nights ou Monster Bash (PinMAME).
- Le diagnostic reconnaît ces deux plantages : l'écran dit leur cause, que ta table n'y est pour rien, et quelle série du VPX corrigé les règle ; le rapport de plantage de VPX nomme maintenant le module de chaque adresse, et le module noté par Windows est joint au rapport même à côté de ce crash.txt.

### 0.2.5-essai.34 · 2026-11-30

- Pendant tes premières parties, une ligne par-dessus la table te rappelle que les deux MagnaSave ensemble ouvrent les réglages en partie (position du DMD, affichage). Elle suit tes vrais boutons (Crédit et Start si ta borne n'a pas de MagnaSave), ne s'affiche que sur trois parties au plus, et ne revient plus dès que tu as ouvert ces réglages une fois.
- Sur la fiche de la table, "Régler l'affichage en partie" rappelle aussi le geste.

### 0.2.5-essai.33 · 2026-11-30

- Après certaines parties (par exemple une table fermée de force parce que VPX restait bloqué à l'arrêt de son PuP-Pack), le son de la roue ne sortait plus par les bonnes enceintes jusqu'au redémarrage de Cyber Pinball. Cyber Pinball vérifie maintenant où joue le son de la roue après chaque partie et, s'il est parti sur une autre sortie, le remet tout seul sur la bonne en quelques secondes.

### 0.2.5-essai.32 · 2026-11-30

- Une table dont les sons remasterisés (AltSound) font planter VPX au lancement ne ferme plus le jeu sans message : avant chaque partie, Cyber Pinball repère le pack que le plugin AltSound de VPX ne sait pas lire (type inconnu dans g-sound.csv, fichier posé dans music ou sfx, dossier de son sans son numéro) et le met de côté sous le nom « <rom> (off) ». La table se joue avec les sons de la ROM, et le diagnostic dit quelle ligne ou quel fichier corriger.
- Quand une partie échoue, le rapport joint aussi le journal du plugin AltSound écrit pendant ce lancement.
- Assistant : à l'étape Son, un nom de périphérique long ("Haut-parleurs (Realtek High Definition Audio), 7.1") ne passe plus sur le texte du dessous, et le schéma de la borne n'a plus de libellés qui se touchent. L'écran des boutons garde sa consigne lisible sous la liste des touches.

### 0.2.5-essai.31 · 2026-11-30

- Bêta : l'écran DMD d'un PuP-Pack (les vidéos du DMD, par exemple celles du pack uefa_cl23) passe de nouveau sur le DMD réel, PIN2DMD ou ZeDMD. Le plugin CyberPinballDmd redessine l'écran du pack à la taille du DMD réel (128 x 32, 192 x 64 ou 256 x 64) et l'envoie au serveur du DMD, qui lui laisse l'afficheur tant qu'il envoie, puis le rend à l'image de la table environ une seconde après. Prouvé sans matériel (rendu, arbitrage, vrai serveur avec une carte PIN2DMD simulée) ; couleurs, délai et cadence restent à confirmer sur une borne équipée.
- Menu système > Ma borne > DMD et LED > DMD réel : nouveau réglage "Écran DMD du PuP-Pack" (Automatique, Toujours, Jamais). Automatique : actif dès qu'un DMD réel est allumé et que le serveur du DMD tient l'afficheur ("Image du front-end : oui" le démarre, un PIN2DMD le démarre d'office).
- La fiche d'une table dit que l'écran DMD de son pack est "montré sur le DMD réel (bêta)" quand la fonction est active.
- LED adressables : une matrice faite de plusieurs dalles, une par sortie du Teensy ou du Wemos D1 (une backboard 96 × 16 en trois dalles 32 × 16, par exemple), se décrit maintenant comme une seule bande. Le nouveau réglage « Sorties couvertes » de la bande la répartit à parts égales sur des sorties voisines, et DOF la pilote comme un seul toy. Avant, toutes ses LED allaient sur la première sortie et seule la première dalle s'allumait.
- Un Cabinet.xml repris d'un ancien DOF garde ses matrices réparties sur plusieurs sorties, et les effets du front-end les allument en entier.
- Le menu de VPX en partie (« Tous les réglages de VPX ») se règle avec les mêmes boutons que le front-end : les flippers passent d'une ligne à l'autre (maintenus, ils défilent), Start valide (ouvre une page, coche une option, ou ouvre une valeur, qui passe en ambre : les flippers la règlent et Start la garde), Exit annule la valeur ouverte, sinon revient à la page précédente, puis ferme le menu. Les MagnaSave règlent toujours directement, Crédit annule les changements et Lancer remet la valeur par défaut. L'aide affichée pendant le réglage de l'affichage suit ces boutons.

### 0.2.5-essai.29 · 2026-11-29

- Diagnostic : une image du DMD rangée dans le fichier de la table, dans un format que le DMD de VPX ne lit pas (webp), n'est plus annoncée comme un fichier absent à aller chercher dans une ancienne installation. Le diagnostic dit qu'elle est illisible et qu'il n'y a rien à chercher.
- Diagnostic : un dossier pupvideos vide n'est plus pris pour un PuP-Pack. Si la table attend un pack, le diagnostic dit que son dossier est vide et qu'il faut l'ajouter, au lieu de « pack sans screens.pup, écrans restés éteints ». Si elle n'en attend pas, il n'en dit rien.

### 0.2.5-essai.28 · 2026-11-29

- Quand tu valides une action qui prend du temps (enregistrer la configuration, ouvrir le front-end, sauvegarder les données de la borne…), l'écran le montre : un petit anneau tourne sur la ligne validée, ou une pastille discrète apparaît en bas à droite. Tu n'as plus besoin de rappuyer en croyant l'écran figé ; une deuxième validation est ignorée tant que l'action n'est pas finie, et tu peux continuer à naviguer.
- Le diagnostic ne signale plus « Journal de VPX : pack sans screens.pup » pour une table à ROM qui n'a pas de PuP-Pack : le plugin PUP de VPX écrit ce message même quand le dossier du pack n'existe pas.
- Le navigateur intégré ne fait plus planter l'application quand une page ne charge pas (pas de réseau, adresse introuvable) ou quand tu le fermes pendant un chargement : l'échec est seulement noté au journal.
- La fiche d'une table dit où son PuP-Pack dessine ("dessine sur : le DMD", "rien sur le fronton : il garde sa B2S ou son image"), au lieu d'un simple "actif".
- Avec un DMD réel (PIN2DMD, ZeDMD) allumé, la fiche prévient qu'un pack qui dessine sur l'écran DMD n'est pas envoyé au DMD réel : celui-ci montre l'image de la table.

### 0.2.5-essai.27 · 2026-11-29

- Au lancement, tes boutons répondent tout de suite : quand Windows refuse le premier plan à Cyber Pinball (ouverture de session, relance par le bouton Start), les appuis des boutons de la borne étaient jetés pendant plusieurs secondes. Si le bureau ou la barre des tâches est au premier plan, l'appui va au front-end, qui reprend le premier plan ; si une autre application l'a (VPX, un navigateur), rien ne lui est pris.
- Au démarrage, Cyber Pinball insiste pour prendre le premier plan (jusqu'à 30 s, seulement tant que le bureau le tient), et le journal dit au bout de combien de temps le clavier, les boutons et le premier plan sont arrivés, ou qu'ils ne sont jamais arrivés.
- Le journal note tout arrêt du processus principal de plus d'une demi-seconde, avec la phase en cours, pour repérer ce qui fige les touches.

### 0.2.5-essai.26 · 2026-11-29

- Essai et noms des boutons : un appui essaie le bouton, le garder appuyé 2 s ouvre son menu (nom prêt, repère et place, nom écrit). Start gardé 4 s enregistre et quitte, Exit gardé 4 s quitte sans enregistrer ; une jauge sur la case montre le maintien.
- Son : chaque question est une simple liste de réponses. Les flippers passent d'une réponse à l'autre, Start valide celle qui est cerclée, Exit revient en arrière ; plus de boutons affichés qui semblaient se choisir et ne le pouvaient pas. Chaque liste finit par "← Revenir", et un clic sur une réponse la choisit.

### 0.2.5-essai.25 · 2026-11-29

- Son des tables VPX : la musique et les sons de la ROM (VPinMAME, VPinSPA des tables Stern Spike, B2S), qui n'ont pas de choix de sortie, ne sortent plus par l'écran du DMD ou par un autre écran quand c'est la sortie par défaut de Windows : pendant la partie, Cyber Pinball pose les enceintes du fronton de l'étape « Son » comme sortie par défaut, puis rend l'ancienne à la fin (jamais dans le casque VR).
- Musique de fond des tables : quand la musique d'une table est restée dans le dossier Music de ton ancien Visual Pinball, Cyber Pinball la reprend tout seul dans le dossier « music » de la table, avant la partie (ou juste après si le script compose son nom), sans rien remplacer. Plus besoin de passer par le Diagnostic.
- Son avec la copie de VPX 10.7 ou 10.6 installée par Cyber Pinball : ces versions désignent leurs sorties du son par un numéro que Windows décale quand on branche, débranche ou renomme un écran ; la musique pouvait alors sortir de l'écran du DMD. Avant chaque partie, Cyber Pinball recale ces numéros sur les sorties de l'étape « Son ». Un VPX que tu as installé toi-même garde ses réglages.

### 0.2.5-essai.24 · 2026-11-29

- Relance par Start : Cyber Pinball rouvert par un appui long sur Start démarre toujours normalement, à l'accueil ; un veilleur lancé pendant un essai pouvait le rouvrir directement sur une table puis le refermer.
- Relance par Start : elle ne s'arrête plus quand Windows redonne le numéro du veilleur à un autre processus de Cyber Pinball ; le veilleur et l'application sont reconnus à leur ligne de commande.

### 0.2.5-essai.23 · 2026-11-29

- Tables Stern Spike (VPinSPA) : le DMD garde la taille choisie, même quand un ancien réglage « taille double » de la ROM l'agrandissait deux fois et le faisait déborder de son écran.
- Tables Stern Spike (VPinSPA) : un seul DMD à l'écran, à la place choisie ; le DMD de VPX et le DMD virtuel de dmdext, qui le doublaient (parfois sur le fronton), sont rangés hors des écrans.
- Les musiques de l'ancienne installation (dossier Music) suivent la copie : les tables qui en jouent ont de nouveau leur musique de fond.
- Pendant la partie, la fenêtre de jeu reprend le premier plan quand un PuP-Pack, le DMD ou le fronton le lui prend : crédits, Start et flippers répondent toujours.
- En fin de partie, le PuP-Pack lancé par la table est fermé : il ne reste plus sur le FullDMD après la partie.

### 0.2.5-essai.22 · 2026-11-29

- Pinball FX : en mode borne, le fronton du jeu prend tout l'écran du fronton. Windows réduisait sa fenêtre à la zone de travail de l'écran : il restait une marge en bas, où l'on voyait le fronton de Cyber Pinball, et des bandes noires sur les côtés.
- Après une partie de Pinball FX, de Pinball FX3, de Pinball FX Midnight ou de Future Pinball, la roue joue de nouveau sur sa sortie audio (les enceintes du fronton) au lieu de la sortie par défaut de Windows. Le son du menu suit la sortie par défaut pendant la partie quand c'est la même, puis retrouve sa sortie ; le journal dit sur quelle sortie joue le menu, et vérifie après chaque partie où Cyber Pinball joue vraiment.

### 0.2.5-essai.21 · 2026-11-29

- Une table déjà adaptée par une version précédente sous l'ancien nom de pack est refaite toute seule avant la partie, avec le bon pack ; le journal le note.

### 0.2.5-essai.20 · 2026-11-29

- Pinball FX : nouvelle entrée "Frontons des tables : récupérer le pack" dans l'écran des tables de Pinball FX. La page du pack de médias de LaunchBox s'ouvre dans Edge, sur le fronton : tu te connectes et tu le télécharges toi-même. À la fermeture d'Edge, Cyber Pinball reprend le zip dans Téléchargements (ou "Importer le pack téléchargé...") et range le fronton de chaque table qui n'en a pas, sans rien remplacer.
- Pinball FX : une table qui n'a aucun fronton en reçoit un fabriqué, son logo sur son plateau flouté et assombri, pour que la fenêtre du fronton du jeu ne reste plus vide en mode borne. Un vrai fronton trouvé plus tard prend sa place, jusque dans le dossier du mode borne du jeu.
- Quand le script d'une table donne à B2S un nom différent de celui du jeu (Ghostbusters LE, par exemple), Cyber Pinball prend maintenant le PuP-Pack qui porte ce nom, le pack complet, à l'import comme au lancement. Le diagnostic te prévient aussi quand un autre dossier du pack est plus gros que celui qui est joué.
- Les tables écrites pour VPX 10.8.0 qui changent le numéro d'une bille marchent de nouveau avec le VPX de Cyber Pinball (série de correctifs 13). AC/DC LUCI Premium VR s'arrêtait au démarrage : sa cloche restait figée et chaque bille remplissait l'écran d'erreurs « ColBall ».

### 0.2.5-essai.18 · 2026-11-29

- Une table jouée avec un VPX 10.7 ou 10.6 d'une autre installation se joue maintenant avec une copie de cette série, installée et gérée par Cyber Pinball (dans le dossier des émulateurs), avec la même architecture (32 ou 64 bits) que l'ancien VPX. Plus jamais le VPX d'une autre installation.
- La copie est installée avec la table ("Jouée avec VPX 10.7.4" dans le plan d'installation). Ses scripts sont complétés avec ceux de l'ancienne installation, et son registre de VPX n'est complété que là où il manque une valeur : tes réglages ne sont jamais écrasés.
- Les entrées 10.7 et 10.6 que tu avais déjà ajoutées, et les tables qui les avaient choisies, passent une seule fois sur la copie gérée, avec les records et options de leur VPReg.stg.
- Le diagnostic des tables te dit quand VPinMAME ou B2S Server n'est pas inscrit dans Windows pour l'architecture de la copie.
- **Tables Stern Spike : plus de partie figée au chargement ni de son qui reste.** Après une partie de Ghostbusters (et des autres tables Stern Spike), le contrôleur VPinSPA pouvait rester actif en arrière-plan : il continuait à jouer la table, son compris, une fois revenu au menu, et la partie suivante restait bloquée sur l'écran de chargement jusqu'au message « La fenêtre de jeu n'est pas apparue après 90 s ». Cyber Pinball arrête maintenant ce contrôleur à la fin de chaque partie, et avant chaque lancement s'il en reste un. Rien à régler de ton côté.

### 0.2.5-essai.17 · 2026-11-29

- Nudge : l'étape "Tilt" de l'assistant s'appelle maintenant "Nudge et tilt", et le mot "nudge" remplace "tremblement" et "secousse" partout (boutons, accéléromètre, essai). La recherche du menu système le trouve aussi.
- Nudge et tilt : une consigne dit quoi faire ("Tape sur la borne : le point doit bouger"), et quoi régler si ça ne va pas ("Augmente la force du nudge"). La force du nudge passe en première ligne, le tilt vient après.
- Après une fermeture forcée de VPX (bloqué à l'arrêt du PuP-Pack, figé dans le casque ou resté sans réponse à l'arrêt), Cyber Pinball vérifie dans Windows si un son est resté coincé (un flux audio actif dont le programme a disparu, ou une sortie audible sans programme qui y joue) et le dit au journal, avec comment le couper : redémarrer le service "Audio Windows". La fin de partie n'attend que quelques secondes de plus, et seulement dans ce cas.
- Tu peux régler en partie, table par table, le volume du plateau (flippers, bille, bumpers) et celui du backglass (musique et voix) : appuie sur les deux MagnaSave ensemble, choisis "Volume du plateau" ou "Volume du backglass" dans le menu des réglages en partie, puis les flippers règlent par pas de 5 % ; Start ou Exit referme la ligne et la partie reprend comme d'habitude.
- Chaque niveau est mémorisé dans le .ini de la table jouée, jamais dans le réglage général de VPX : régler une table ne change aucune autre table. C'est la même valeur que "Volume du plateau" et "Volume du backglass" dans les réglages de la table : tu la retrouves à la partie suivante et dans l'écran des réglages.
- Le réglage s'entend tout de suite quand la sortie concernée (plateau ou backglass) est à elle seule dans ta configuration audio et que tu baisses sous le volume du lancement (il règle le curseur de VPX dans le mélangeur de Windows, comme PinVol, sans toucher au volume de Windows). Sinon la ligne te dit qu'il s'applique à la prochaine partie : VPX ne relit pas ces réglages en cours de partie.

### 0.2.5-essai.15 · 2026-11-29

- Quitter une partie dont le PuP-Pack est lourd (Back to the Future) est plus rapide quand VPX se fige à l'arrêt du PuP-Pack : si le journal de VPX reste muet 3 secondes après "PUP Manager stop", Cyber Pinball ferme VPX tout de suite, au lieu d'attendre 10 secondes. Une sortie normale n'est jamais coupée, et la durée d'attente est notée dans le message de fin de partie.
- Santé de la borne : nouvel onglet "Performances". Il montre les tables qui ont ramé à leur dernière partie et la cause mesurée pendant la partie : l'antivirus de Windows ou un autre antivirus (cité par son nom), le script de la table, le décodage d'une vidéo, le pilote de la carte graphique ou un écran plus lent. On y trouve aussi l'exclusion Defender, le mode d'alimentation, la fréquence des écrans, la carte graphique et la mémoire.
- Chaque ligne de l'onglet mène à sa solution. Pour Defender, Cyber Pinball pose l'exclusion lui-même. Pour un autre antivirus, il affiche la marche à suivre et le chemin de VPX à copier, seulement pour celui que la mesure désigne. Pour le mode d'alimentation ou la fréquence d'un écran, il ouvre la bonne page de Windows avec les étapes. Pour la table, c'est son diagnostic.
- Premier lancement : une phrase prévient que certaines tables peuvent ramer à cause de l'antivirus et que Cyber Pinball le mesurera. Aucune exclusion n'est posée à l'installation.
- Tu peux régler le volume du plateau (flippers, bille, bumpers) pendant la partie, table par table : appuie sur les deux MagnaSave ensemble, choisis "Volume du plateau" dans le menu des réglages en partie, puis les flippers règlent par pas de 5 % ; Start ou Exit referme la ligne et la partie reprend comme d'habitude.
- Le niveau est mémorisé dans le .ini de la table, la même valeur que "Volume du plateau" dans les réglages de la table : tu le retrouves à la partie suivante et dans l'écran des réglages.
- Le réglage s'entend tout de suite quand le plateau a sa propre sortie audio dans ta configuration et que tu baisses sous le volume du lancement (il règle le curseur de VPX dans le mélangeur de Windows, comme PinVol, sans toucher au volume de Windows). Sinon la ligne te dit qu'il s'applique à la prochaine partie : VPX ne relit pas ce réglage en cours de partie.

### 0.2.5-essai.14 · 2026-11-29

- Tables reprises de PinUP Popper (ou d'une autre installation) et jouées un temps avec son VPX : au premier démarrage, Cyber Pinball reprend une seule fois les records et les options restés là-bas (mémoire de la ROM, valeurs enregistrées par la table) quand ils sont plus récents que les siens. Ton ancienne sauvegarde est gardée à côté, en ".avant-reprise".

### 0.2.5-essai.13 · 2026-11-29

- Quand l'antivirus de Windows (Defender) ralentit une table, Cyber Pinball le constate d'après la mesure de la partie (au moins 3 à-coups, plus de la moitié dans l'analyse de Defender) : "L'antivirus de Windows ralentit cette table", sur la fiche de la table et dans Santé. Cyber Pinball n'interroge jamais Windows sur les antivirus installés.
- Au retour sur la roue après une partie touchée (jamais pendant la partie), Cyber Pinball propose d'exclure VPX de l'analyse de Defender : Oui, Plus tard (la proposition revient après 3 parties touchées) ou Ne plus proposer. L'exclusion se pose en une seule autorisation de Windows, sur le chemin complet de VPX, après avoir dit ce qu'elle change : Defender n'analyse plus les scripts des tables.
- La partie suivante confirme que l'exclusion marche, ou le dit et propose de la retirer. Un changement de version de VPX remplace l'ancienne exclusion en une autorisation. "Retirer l'exclusion" est dans Santé, et le désinstalleur la retire. Avec un autre antivirus, la fiche explique sans rien poser.

### 0.2.5-essai.12 · 2026-11-29

- Une table reprise d'une autre installation (PinUP Popper…) qui y était jouée avec un VPX 10.8.0 se joue désormais avec le VPX 10.8.1 de Cyber Pinball, avec toutes ses fonctions : il lit les mêmes tables. Avec le VPX 10.8.0 de l'autre installation, certaines tables quittaient dès l'appui sur Start.
- Tes tables déjà installées avec un autre VPX 10.8.x repassent d'elles-mêmes sur celui de Cyber Pinball au démarrage, et ce VPX quitte "Autres versions de VPX". Un VPX d'une autre série (10.7, 10.6…) reste proposé.
- Une partie jouée avec un autre VPX dit dans le journal ce qui l'a finie (Exit, arrêt, échec, code de sortie de VPX) : utile si tu envoies un rapport.

### 0.2.5-essai.11 · 2026-11-29

- Tables qui rament sous Windows Defender (Hellboy, Daredevil) : davantage de textes que le script compile pendant la partie sont maintenant compilés une seule fois (ExecuteGlobal d'une variable, y compris dans une Class, Execute d'un texte ou d'une expression simple, Eval d'un nom d'élément bâti). Le script de la table n'est jamais modifié, seulement sa copie.
- Une partie dont les à-coups viennent de l'antivirus note désormais au journal les compilations de texte qui restent dans le script joué, avec leur forme et leur ligne : un cas de test précis par rapport.
- Les tables Stern Spike (Ghostbusters LE…) respectent enfin la position du DMD : leur fenêtre DMD est placée avant chaque partie, d'après la place que tu as enregistrée pour la table (ou, sinon, celle de la zone DMD de ta configuration) ; DMD masqué, elle est rangée hors des écrans.

### 0.2.5-essai.10 · 2026-11-29

- Quitter Cyber Pinball ne peut plus rester bloqué : si le processus principal ne répond plus à la fermeture (cas vu sur la borne après une partie de Ghostbusters LE, Windows signalait « Application Hang »), un garde-fou indépendant le tue au bout de 25 secondes. Si cela arrive, les barres des tâches et l'orientation de tes écrans sont rendues au démarrage suivant, comme après un plantage.
- Les fenêtres dont le rendu s'arrête pendant la sortie ne sont plus rechargées en boucle : elles meurent avec l'application.
- Le journal (`journal.txt`) note chaque étape de la sortie, début et fin avec sa durée (arrêt des services du menu, orientation des écrans, barres des tâches) : si cela se reproduit, la dernière ligne « début » sans « fin » désigne ce qui bloque.

### 0.2.5-essai.9 · 2026-11-28

- Les vidéos du PuP-Pack déclenchées par le DMD fonctionnent maintenant sur les tables Stern Spike qui tournent avec VPinSPA (Ghostbusters LE, par exemple) : le diagnostic te propose "Reconnaître les images du DMD" comme pour les tables FlexDMD, et quand ce n'est pas possible, il te dit précisément pourquoi.

### 0.2.5-essai.8 · 2026-11-28

- Pinball FX, Pinball FX3, Pinball FX Midnight et Future Pinball jouent maintenant sur les enceintes de l'étape "Son" de la borne (le plateau, sinon le fronton ; le haut-parleur d'un écran de la borne ne passe qu'après de vraies enceintes). Ces jeux n'ont aucun choix de sortie : ils jouent sur la sortie par défaut de Windows, qui pouvait être un casque ou un écran, d'où un son qui ne sortait pas par les bonnes enceintes. Cyber Pinball pose la sortie de l'étape "Son" comme sortie par défaut le temps de la partie, puis rend celle d'avant.

### 0.2.5-essai.6 · 2026-11-28

- Darkest Dungeon (Original 2023) démarre de nouveau : son script lit la racine du PuP-Pack dès le chargement de la table, et le VPX corrigé (série 12) ne répondait rien tant qu'aucun jeu n'était fixé, si bien que le script s'arrêtait et que la partie se perdait en erreurs "Objet requis". Le plugin PuP répond maintenant, comme PinUP Player, avec le dossier pupvideos de la table.
- Le diagnostic des tables prévient quand le script d'une table cherche, dès son chargement, un fichier du PuP-Pack absent du dossier pupvideos de la table.
- Tu peux donner un nom à chaque bouton, à la souris comme aux boutons de la borne : un nom prêt ("Flipper gauche", "MagnaSave droit", "Fire (barre de verrouillage)"…), un repère et une place ("Bouton rouge devant", "Bouton n° 2 dessous"), ou le nom que tu écris toi-même (clavier de l'ordinateur, ou clavier affiché à l'écran que tu pilotes avec les flippers et Start).

### 0.2.5-essai.5 · 2026-11-28

- Contrôle parental facultatif (Menu système > Ma borne > Contrôle parental) : tu choisis un code PIN à quatre chiffres, puis tu protèges des collections entières ou des tables une par une. La protection est désactivée au départ.
- Une collection protégée couvre toutes ses tables, aussi dans Toutes, Favoris, Récentes ou une autre collection ; la protection d'une table suit son dossier quand tu remplaces son fichier de jeu.
- Le code se saisit sur la borne : les flippers font défiler le chiffre de 0 à 9, Start valide un chiffre, Exit annule. Après cinq erreurs, il faut attendre une minute entre les essais, même après un redémarrage. Le code n'est jamais stocké en clair (empreinte scrypt avec un sel aléatoire).
- Un code correct ouvre la table ou la collection demandée jusqu'à un changement de collection, un verrouillage manuel, le mode Invité, un redémarrage ou le délai d'inactivité choisi (2, 5, 15 ou 30 minutes). Une partie en cours n'est jamais interrompue par un reverrouillage.
- Les tables protégées n'apparaissent pas dans la Table surprise ni dans le défilement au repos ; leurs médias et leur chargement laissent place aux visuels de la borne tant qu'elles sont verrouillées. Tu peux aussi les masquer complètement de la roue.
- Le mode Invité garde ses restrictions et ne peut pas ouvrir les éléments protégés. Le téléphone continue de piloter les éléments ordinaires, mais pas les éléments protégés ni le menu du contrôle parental, qui se règle seulement sur la borne.
- Code perdu ou fichier illisible : ferme Cyber Pinball, garde une copie de `controle-parental.json` (dossier des données), retire-le, relance, choisis un nouveau code et remets tes protections. La protection ne s'applique qu'aux accès depuis Cyber Pinball : limite aussi l'accès à Windows, à Steam et aux autres front-ends.
- Merci à lechable472-cloud pour cette fonction.
- DOF : un Pinscape (KL25Z) n'est plus signalé à tort comme "sans directoutputconfig58.ini". Son numéro Pinscape se règle sur la carte (51 à 66), sans rapport avec son identifiant USB : le directoutputconfig8.ini (LedWiz 8) ou un 51 à 66 du configtool lui convient.
- Pinball FX, Pinball FX3, Pinball FX Midnight et Future Pinball jouent maintenant sur les enceintes de l'étape "Son" de la borne (le plateau, sinon le fronton). Ces jeux n'ont aucun choix de sortie : ils jouent sur la sortie par défaut de Windows, qui pouvait être un casque ou un écran, d'où un son qui ne sortait pas par les bonnes enceintes. Cyber Pinball pose la sortie de l'étape "Son" comme sortie par défaut le temps de la partie, puis rend celle d'avant.
- Sécurités : rien n'est changé si la sortie voulue est absente (écran éteint, carte débranchée) ou déjà la bonne ; l'ancienne sortie n'est pas rendue si tu en as changé pendant la partie ; si Cyber Pinball s'arrête en pleine partie, elle est rendue au démarrage suivant. Le journal dit chaque cas ("Son : …").
- Parties plus fluides quand le backglass, le ScoreView ou le topper sont sur un écran plus lent que le playfield (par exemple 60 Hz à côté de 120 Hz) : le VPX corrigé (série 11) donne trois tampons d'image à ces fenêtres au lieu de deux, et la carte graphique n'attend plus que l'écran lent ait affiché l'image précédente. Sur Back to the Future avec son PuP-Pack, en pré-réglage Qualité, les images en retard passent de 9 % à 1 % et la partie tient la fréquence de l'écran au lieu de descendre vers 100 images par seconde. Qualité d'image et vidéos inchangées.

### 0.2.5-essai.4 · 2026-11-28

- Nouvelle option « Essai et noms des boutons » (menu Système, Configuration de la borne) : chaque entrée de ta carte (boutons, croix, clavier d'un encodeur) a sa case, qui s'allume à chaque appui et compte les appuis. Un bouton qui reste éteint trahit un problème de câblage ou de carte.
- Tu peux donner un nom à chaque bouton, à la souris comme aux boutons de la borne : un nom prêt ("Flipper gauche", "MagnaSave droit", "Fire (barre de verrouillage)"…) ou un repère et une place ("Bouton rouge devant", "Bouton n° 2 dessous").
- Ces noms remplacent "Bouton 7" partout où Cyber Pinball cite un bouton : réglages, explications, indications et aide-mémoire. Cette option reste à part : elle n'est pas dans l'assistant d'installation, et elle ne touche pas à VPinballX.ini.
- Journal : un appui sur un bouton de volume de la borne qui ne règle rien (aucune sortie audio lisible, son de Windows illisible) laisse maintenant une ligne qui dit pourquoi, au lieu de rester muet.
- Journal : au retour d'une partie Pinball FX, Pinball FX3, Pinball FX Midnight ou Future Pinball, une ligne donne le nombre d'appuis de boutons lus pendant la partie, par bouton, dont ceux du volume, pour savoir si les boutons de la borne arrivent bien pendant ces jeux.
- Réglages de VPX, onglet Avancé : les réglages qui portent le même nom ne se répètent plus sans distinction. Les sept profils du DMD s'affichent "Profil 1 · Dot Tint" … "Profil 7 · Dot Tint", et de même les jeux de réglages d'anaglyphe, les vues Desktop / FSS / Cab et les tailles plein écran.

### 0.2.5-essai.3 · 2026-11-28

- Mode débogage détaillé : la rubrique Système dit le pré-réglage de qualité de VPX en vigueur (Auto avec le mode du moment, Performance, Équilibré, Qualité, Ultra ou Personnalisé), comme dans Menu système > Ma borne > VPX > Pré-réglages. Le mode compact et la bande restent inchangés.

### 0.2.5-essai.2 · 2026-11-28

- Fluidité en partie sur une machine chargée, ordonnancement CPU : Cyber Pinball passe VPX en priorité « au-dessus de la normale » (ABOVE_NORMAL_PRIORITY_CLASS) pendant la partie. Quand d'autres programmes prennent du processeur en fond (mises à jour, navigateur, autre front-end resté ouvert), le thread de rendu de VPX ne perd plus ses tranches de temps et tient le budget d'une image (8,3 ms à 120 Hz) quand la bille roule. Mesuré à 120 Hz avec un PuP-Pack et 12 threads occupés en fond : les chutes à 90 i/s passent de 75 % du temps de jeu à 0 %. La priorité haute n'est pas utilisée, pour ne jamais passer devant les pilotes et les services de Windows ; aucun réglage de Windows ni de VPX n'est modifié.
- VPX corrigé, série 10 (relevés de fluidité) : chaque seconde de partie, le journal de VPX dit ce que coûtent les vidéos du PuP-Pack, le fil logique (script, physique, plugins, attente) et le fil de rendu (temps de la carte graphique, attente de l'écran), avec à part les images arrivées en retard. Sur Back to the Future à 120 Hz, ces relevés montrent que les chutes viennent d'images que la carte graphique met plus de 8,3 ms à dessiner, et non du processeur ni du PuP-Pack (envoi des vidéos : 2 % du temps du fil de rendu). Diagnostic seulement : ni le rendu ni les vidéos ne changent.

### 0.2.5-essai.1 · 2026-11-28

- Applications : Netflix, Prime Video, Disney+, YouTube, Twitch et Spotify s'affichent avec leur vraie icône, nette en grand et livrée avec le logiciel : plus rien n'est cherché en ligne pour elles, elles s'affichent aussi sans connexion.

## 0.2.4

- Pinball FX Midnight et la Table surprise ont été développés par Emeric (lechable472-cloud) : merci à lui. Les Nouveautés le disent.
- Pinball FX Midnight : on peut parcourir son menu pause avec les flippers. En partie, les flippers restent Maj, sans flèche en plus (elles changeaient la vue de la table et, dans les menus, faisaient changer d'onglet à chaque coup). Dès que tu ouvres le menu avec Exit ou Pause, le flipper gauche monte et le flipper droit descend ; Start ou le lanceur valident, et Exit ou Pause le referment.

### 0.2.4-essai.103 · 2026-11-28

- Nouveautés : Pinball FX Midnight est signalé en bêta.

### 0.2.4-essai.102 · 2026-11-28

- Quitter une table dont VPX reste bloqué à la fermeture (écran figé, son de la bille en boucle) ne demande plus de redémarrer la borne : si VPX ne se ferme pas dans les 10 secondes qui suivent la fin de la partie, Cyber Pinball le ferme, relève la partie et te ramène à l'écran des tables, avec une note qui explique ce qui s'est passé.
- Quand VPX s'est figé en arrêtant le PuP-Pack, la note te propose de jouer la table sans son PuP-Pack.

### 0.2.4-essai.101 · 2026-11-28

- Mise à jour : la borne trouve toujours la version la plus récente publiée, quel que soit l'ordre de la liste de GitHub. Le 27/11/2026, la 0.2.4-essai.100 était rangée par GitHub après la essai.74 et aucune borne ne la voyait. La borne lit maintenant la liste des étiquettes de versions, plus légère (environ 28 Ko au lieu de 437 Ko), et ne garde la liste des publications qu'en secours. Le relais de Cyber Pinball transmet aussi les étiquettes ; le canal d'essai privé suit la même règle.
- Publication : quand les bornes ne voient pas la nouvelle version, la publication échoue au lieu d'un simple avertissement. Le contrôle couvre aussi les bornes installées avant cette correction, qui ne lisent que les dix premières publications de la liste.

### 0.2.4-essai.100 · 2026-11-28

- PuP-Packs : VPX ne s'arrête plus au démarrage d'un PuP-Pack dont une image de capture du DMD porte un numéro trop grand. The Avengers (Pro) se fermait ainsi dès la première image du DMD. Le plugin PuP de VPX corrigé ("patched Cyber Pinball 9") ignore ces images et lit les autres. S'il ne peut rien lire, le pack joue sans ses déclencheurs DMD.
- Arrêt de VPX : quand VPX s'arrête juste après le démarrage du PuP-Pack, Cyber Pinball le dit et propose de rejouer la table sans son PuP-Pack (Start), qu'il range alors à part. "Réactiver le PuP-Pack", dans "Parties du jeu", le remet tel quel.
- Rapports : quand VPX s'arrête sans laisser de rapport de plantage, le rapport joint l'événement de Windows qui nomme le module fautif (par exemple le plugin PuP), et l'écran d'arrêt le cite.

### 0.2.4-essai.99 · 2026-11-27

- Applications : un liseré fin, de la couleur de l'application, court en haut de l'écran tant qu'une page charge. Tu vois ainsi si ton clic a lancé une page ou s'il n'a rien fait.
- Le liseré s'éteint dès que la page est chargée, ignore les publicités et lecteurs intégrés, et ne s'allume pas pour un chargement très court.
- Pour le savoir, Edge ouvre un tube de débogage réservé à Cyber Pinball (aucun port, rien n'écoute sur ta machine), seulement pour les applications ; la connexion à Google reste sans débogage.
- Pinball FX Midnight : avant chaque partie, Cyber Pinball place comme pour Pinball FX les fenêtres du DMD et du fronton (Mods\Cabinet\Settings.ini, une fois « Cabinet Mode » activé dans le jeu), pose la fenêtre du jeu sur l'écran du playfield et applique la rotation de la borne.

### 0.2.4-essai.98 · 2026-11-27

- Propositions de médias : l'écran s'ouvre tout de suite. Les aperçus de VPinMediaDB (« Aperçu en route… »), les résultats de VPForums et de VPUniverse et le poids des fichiers arrivent ensuite et remplissent l'écran à mesure, au lieu de tout attendre avant de l'ouvrir. Une connexion lente, ou l'attente imposée par VPUniverse, ne bloque plus le choix d'un fronton ou d'un plateau.
- Les aperçus se reçoivent six à la fois au lieu d'un par un (sur une connexion lente, les attentes de chaque requête s'additionnaient), et un aperçu déjà demandé n'est pas téléchargé deux fois.
- Pinball FX3 : quand le playfield s'ouvre en mode fenêtré (barre de titre, boutons réduire et agrandir, cadre), Cyber Pinball retire la bordure et cale la fenêtre sur l'écran du playfield. Un playfield déjà sans bordure n'est pas touché.
- Pinball FX3 : le DMD n'est plus centré au milieu de l'écran du FullDMD : quand la table a un média FullDMD avec un cadre (le même repérage que pour VPX), Cyber Pinball pose le DMD dans ce cadre.
- Pinball FX, Future Pinball et les applications : l'écran de chargement dit maintenant comment revenir à Cyber Pinball ("Pour revenir à Cyber Pinball : maintiens Exit 2 s"), en une pastille au bas de l'écran. Une application ouverte affiche la même indication, 10 secondes, sur sa fenêtre (1 s d'appui).

### 0.2.4-essai.97 · 2026-11-27

- Applications : Edge ne propose plus jamais de traduire la page (plus de bulle « Traduire cette page ? » qui gênait l'usage à la borne) ; la traduction est coupée à chaque ouverture, aussi dans la connexion du Juke-box.

### 0.2.4-essai.96 · 2026-11-27

- Cadrage : Cyber Pinball ne propose plus d'office de changer le cadrage d'une table. Celui qu'elle a déjà (repris de PinUP Popper ou d'une autre installation, vue réglée pour elle, POV) n'est plus remis en cause par « Ce qu'il manque pour jouer », et aucun autre cadrage ni POV de la communauté n'y est mis en avant. Pour en changer, « Point de vue » dans la fiche montre chaque cadrage sur la table et garde le précédent.
- Diagnostic d'une table : « Tout réparer » ne touche plus jamais au cadrage, et un constat de cadrage mène à « Point de vue » au lieu d'une correction d'un appui. Seule une table vraiment de travers sur ta borne (sens vérifié) se propose encore d'être remise dans le bon sens.

### 0.2.4-essai.95 · 2026-11-27

- Tables reprises de PinUP Popper : le VPX qui jouait chaque table est maintenant bien retrouvé (dossier et script de lancement de son émulateur, 10.7 ou 10.8). Sans lui, le cadrage de Popper n'était repris pour aucune table connue de Popper, ni à l'ajout ni au rattrapage.
- Les tables reprises de Popper que le rattrapage précédent avait laissées de côté retrouvent une fois leur cadrage de Popper, sauf si tu en as choisi un dans Cyber Pinball. Le cadrage d'avant reste dans l'historique : « Point de vue » > « Rétablir le cadrage précédent » le remet.

### 0.2.4-essai.94 · 2026-11-27

- Nouveautés : une ligne présente Pinball FX Midnight (un autre jeu de Zen Studios que Pinball FX) ; "Essayer" ouvre l'écran "Tables de Pinball FX Midnight".

### 0.2.4-essai.93 · 2026-11-27

- Diagnostic : quand une table joue sans sa musique ou sans son dossier UltraDMD, Cyber Pinball les cherche tout seul dans ton ancien Visual Pinball (dossiers « Music » et « Tables ») et propose de les copier chez la table d'un geste, sans rien remplacer. S'il ne les trouve pas, « Choisir le dossier… » les copie depuis l'endroit que tu désignes, et le texte dit précisément le nom attendu et d'où il vient.
- Ajout d'une table : un dossier qui rassemble des jeux différents (le dossier Tables d'une ancienne installation, par exemple) donne une table par jeu. Avant, tous ses .vpx finissaient dans un seul dossier de table, sous le titre de l'un d'eux.

### 0.2.4-essai.92 · 2026-11-27

- LED : avec les effets de Cyber Pinball, une table à ROM anime enfin tes bandes sur tout ce qui se passe en jeu (éjections, knocker, flashers, rampes, bille servie, lanceur automatique), lu dans les bobines de la ROM. Avant, seuls les flippers s'allumaient.
- LED : les sons de la table (slingshots, bumpers, cibles…) comptent toujours, même quand son script n'appelle DOF que pour les flippers ; un même événement donné par deux sources ne joue qu'une fois.
- Miroir de la fenêtre au téléphone (Applications, connexion YouTube) : le défilement au doigt est plus réactif. L'image du résultat arrive tout de suite après un appui ou un glissement et reste rapide le temps de l'élan, au lieu d'attendre le rythme de repos : tu vois ce que ton geste a fait sans avoir à le refaire.
- Miroir : le doigt posé sur la fenêtre est levé juste après son dernier déplacement, pas dans la même milliseconde, pour que la page garde l'élan du glissement.

### 0.2.4-essai.91 · 2026-11-27

- Pinball FX sur une borne : pendant la partie, l'écran du fronton montre le fronton de la table, affiché par le jeu lui-même, comme pour les autres jeux. Cyber Pinball lui donne l'image de fronton de la table (Table_<numéro>.png) et allume sa fenêtre du fronton sur ton écran du fronton. Une table sans image de fronton garde celui de Cyber Pinball, jamais un chemin de fichier.
- Pinball FX et Pinball FX Midnight : au choix du nombre de joueurs, ton bouton Valider valide aussi, et ton bouton Retour revient à la fiche, comme Start et Exit. Sur une borne où Valider et Retour sont d'autres boutons (les MagnaSave, par exemple), seul Start validait.

### 0.2.4-essai.90 · 2026-11-27

- Tables reprises de PinUP Popper, PinballY ou d'un dossier de VPX : leur cadrage d'origine est maintenant gardé, quel que soit le chemin de l'ajout (dossier, archive, glisser-déposer), pas seulement depuis l'écran de reprise d'une installation.
- Les tables reprises avant cette version retrouvent une fois le cadrage qu'elles avaient dans leur installation d'origine, sauf si tu en as choisi un dans Cyber Pinball. Le cadrage d'avant reste dans l'historique : « Point de vue » > « Rétablir le cadrage précédent » le remet.
- Un réglage fait en partie dans le menu de VPX est désormais gardé dans l'historique du cadrage, et n'est plus jamais remplacé.

### 0.2.4-essai.88 · 2026-11-27

- Pinball FX : sur une borne à plusieurs écrans, la fenêtre du jeu est maintenant posée sur l'écran du playfield, à sa taille, pendant la partie. Le jeu ignore l'écran et la taille écrits dans ses réglages et s'ouvrait toujours sur l'écran principal.

### 0.2.4-essai.87 · 2026-11-27

- Télécommande, miroir de l'application : correction du balayage qui ne faisait rien (ni Facebook ni TikTok) : le téléphone annonçait la fin du geste à chaque message, le doigt injecté sur la borne était donc levé aussitôt et Edge n'y voyait qu'un appui. Le geste est maintenant continu du premier au dernier déplacement. La molette de repli se referme aussi après un silence du téléphone.
- Journal de la borne : chaque balayage reçu de la télécommande laisse une ligne (au doigt ou à la molette, point de départ, taille de la fenêtre, nombre de messages, pixels parcourus, refus de Windows). Pas de ligne = le téléphone n'a rien envoyé.

### 0.2.4-essai.86 · 2026-11-27

- Pinball FX3 en mode borne : Cyber Pinball place maintenant lui-même les fenêtres du DMD et du fronton sur les écrans de ces rôles, une fois la partie lancée. Avant, elles s'ouvraient où les réglages du jeu les avaient mises (DMD décentré, fronton décalé de 101 px et rogné en bas, relevé sur un PinCab). Rien à faire : si le jeu remet une fenêtre ailleurs malgré quatre essais, le journal le signale et Cyber Pinball la laisse. L'activation du mode borne et l'orientation restent à régler dans le jeu (ses réglages sont chiffrés).
- Pinball FX3, première ouverture sur ce PC : le message dit maintenant quelle orientation saisir dans le jeu, d'après le côté des flippers de ta borne, et que le DMD et le fronton seront replacés par Cyber Pinball.
- Les couleurs du DMD et des LED qui suivent la table affichée ont plus de peps : le bleu, le rouge, le violet et le rose ne sortent plus en pastel (la clarté s'adapte à la teinte pour garder une couleur franche). Les couleurs déjà mesurées sont recalculées une fois, en tâche de fond.
- La couleur du DMD et des LED suit plus vite le changement de jeu sur la roue : les couleurs de toute la collection sont mesurées d'avance, en tâche de fond et seulement au repos (jamais pendant une partie), en partant du jeu affiché ; elles sont gardées sur le disque, donc déjà connues au démarrage suivant.
- En défilement rapide, une table dont la couleur est connue la montre après un très court arrêt au lieu de l'attente complète.

### 0.2.4-essai.85 · 2026-11-27

- LED : une table originale dont le script n'appelle jamais DOF (Agentic) allume maintenant les bandes aussi pour ses slingshots, bumpers, cibles, soucoupes et récompenses, d'après les sons qu'elle joue, et plus seulement pour les flippers et le lanceur.

### 0.2.4-essai.84 · 2026-11-27

- Pinball FX Midnight (anciennement Pinball M) est pris en charge sur Steam : Cyber Pinball retrouve l'installation, y compris dans une bibliothèque Steam secondaire, et lance ses tables depuis la roue. Menu système > Tables > Ajouter une table > "Tables de Pinball FX Midnight" propose quelques tables connues et "Ajouter par numéro de table" accepte les autres ; Steam gère l'accès aux tables. Les écrans et le DMD se règlent dans le menu "Cabinet Support" du jeu.
- Pinball FX et Pinball FX Midnight : après Jouer sur la fiche d'une table, choisis 1 à 4 joueurs avec les flippers et Start (Exit revient à la fiche). Pinball FX garde aussi l'entraînement, le mode Pro des tables Williams et Bally et ses quatre défis dans "Autres modes". Le téléphone, Table surprise et les lancements directs restent en un joueur.
- Mode invité : une collection verrouillée décide seule des tables visibles et jouables, même vide ; une collection introuvable ne montre aucune table.
- Télécommande, miroir de l'application : un balayage du doigt vers le haut ou vers le bas fait maintenant défiler une vidéo TikTok (et les autres sites en affichage mobile). La borne envoie à Edge un vrai geste tactile (injection tactile Windows) au lieu d'une simple molette de souris ; si Windows la refuse, la molette reste en repli, et les pages ordinaires défilent comme avant.
- Télécommande, miroir de l'application : pincer à deux doigts agrandit l'image sur l'écran du téléphone (loupe, sans toucher au zoom d'Edge sur la borne), centrée entre les doigts. Un doigt déplace le cadre agrandi, un double appui ou le bouton rond ramène au cadrage normal, et les appuis restent exacts sous la loupe.
- Télécommande, miroir de l'application : le zoom de la page d'Edge sur la borne n'est plus sur le pincement (il est celui de la loupe) mais sur deux boutons A+ et A− en haut à gauche de l'image, un pas par appui.

### 0.2.4-essai.83 · 2026-11-27

- LED : une table originale dont le script n'appelle jamais DOF (Agentic) restait noire en partie, même quand la config DOF de la borne avait une ligne à son nom : elle passe maintenant aux effets de Cyber Pinball, avec les boutons de la borne.
- LED : les effets de Cyber Pinball sans DOF jouent une animation de départ à l'ouverture de la partie, sans attendre un bouton ou un événement de la table.

### 0.2.4-essai.82 · 2026-11-27


### 0.2.4-essai.81 · 2026-11-27

- Moins d'arrêts de la partie quand l'antivirus analyse le script d'une table : les minuteries décrites par un texte (Guardians of the Galaxy, Game of Thrones…) sont compilées une seule fois, et celles écrites telles quelles dans la table le sont d'un seul coup au chargement, au lieu d'une analyse à chaque échéance.
- Même chose pour les commandes qu'une table range dans un texte avant de les exécuter (`Execute qCmd` de Guardians of the Galaxy, à chaque scène) : le diagnostic les repère ("Script qui arrête la partie à chaque commande exécutée") et la copie du script que joue VPX les compile une fois. La table n'est jamais modifiée, et un texte qui dépend de la procédure qui l'exécute reste exécuté comme avant.
- Un script adapté par une version précédente de Cyber Pinball est refait d'office avant la partie avec les correctifs d'aujourd'hui, au lieu d'être pris pour un script venu d'ailleurs.
- Quand la partie s'arrête par à-coups, le journal dit aussi si le script de la table faisait analyser du texte par l'antivirus à ce moment-là (amsi.dll et vbscript.dll relevés sur la pile).
- Applications : le zoom de 200 % par défaut ne s'applique plus qu'au playfield, où le texte était trop petit ; le fronton reste à 100 %. Le réglage "Zoom de la page" de chaque application (100 à 300 %) garde la main sur les deux écrans.
- Télécommande, miroir : un pincement à deux doigts sur l'image du navigateur zoome la page, sur le playfield comme sur le fronton (écarter agrandit, rapprocher rapetisse). Le zoom se retient par site dans le profil d'Edge de Cyber Pinball.

### 0.2.4-essai.80 · 2026-11-27

- Télécommande : le volume règle aussi le son d'Edge et des applications ouvertes à la borne. Il ne réglait que les sorties choisies à l'étape "Son" (fronton, plateau) ; Edge joue sur la sortie par défaut de Windows, qui peut être une autre, d'où une barre de son et un Muet sans effet. Le volume suit maintenant, du même écart, la sortie par défaut et toute sortie où un programme joue.
- Télécommande : la réglette du volume dit pourquoi le son ne bouge pas (Windows ne répond pas, aucune sortie audio, ou réglage non pris par une sortie) au lieu de rester muette.

### 0.2.4-essai.79 · 2026-11-27

- Nouveautés : la recherche dans le Menu système et les animations des LED ont chacune une illustration schématique, lisible dans la vignette de la chronologie (celle de la recherche était rognée en bande vide).
- Télécommande, navigateur de la borne : le pavé tactile rappelle, sous ses consignes, qu'on peut passer au miroir (icône écran de la barre du bas) ; le rappel n'apparaît que lorsque le miroir est possible.

### 0.2.4-essai.78 · 2026-11-27

- Applications : le navigateur de la borne (Edge) ouvre désormais chaque site à 200 % de zoom, pour que les textes se lisent sur le grand écran du playfield. Nouveau réglage « Zoom de la page » dans les réglages de chaque application (Start maintenu 1 s sur sa tuile) : Start passe de 100 % à 300 % par pas (100, 125, 150, 175, 200, 250, 300) ; le choix se retient pour l'application. Le miroir du téléphone n'est pas touché.

### 0.2.4-essai.77 · 2026-11-27

- Télécommande, navigateur de la borne : le choix Pavé / Miroir redevient évident, avec deux boutons-icônes côte à côte dans la barre du bas (un pavé tactile, un écran) ; celui du mode montré est vert, et un appui sur le pavé en revient toujours.

### 0.2.4-essai.76 · 2026-11-27

- Un bouton de manette lié à Extra Ball (ou la touche F12) n'arrête plus la partie : il ouvrait l'aide de débogage des tables à ROM de `core.vbs` ("Click YES to Add a ball to the Trough…"), que Cyber Pinball traitait comme une erreur fatale. Elle est maintenant fermée par Annuler, sans effet sur la table, et une ligne du journal t'explique ce qui s'est passé. Les autres questions des tables restent fatales, et Cyber Pinball ne répond jamais Oui ni Non à ta place.

### 0.2.4-essai.75 · 2026-11-27

- Télécommande, navigateur de la borne : la barre du bas n'a plus que des icônes (Retour, Avancer, Clavier, Plus, Fermer), plus basses, avec leur nom en infobulle et pour les lecteurs d'écran.
- Télécommande : la bascule Pavé / Miroir devient un bouton-icône de la barre du bas, vert quand le miroir est montré ; la ligne qui lui était réservée disparaît.
- Télécommande : en-tête sur une seule ligne, marges et écarts réduits, zones sûres de l'écran respectées à gauche et à droite aussi ; le pavé gagne environ 50 pixels de hauteur et le miroir environ 115.
- Télécommande : un bouton dans l'en-tête masque les barres pour donner tout l'écran au pavé ou au miroir, et une poignée au bas de l'écran les ramène.

### 0.2.4-essai.74 · 2026-11-27

- Quand une partie saccade parce que l'antivirus analyse le code compilé par le script de la table, le journal et le rapport le disent maintenant aussi pour McAfee (mc-sec-plugin-x64.dll, mfe*), Avast et AVG, Bitdefender, Kaspersky, ESET, Malwarebytes et Sophos, et pour tout autre antivirus qui se déclare comme fournisseur AMSI, avec son nom. Avant, seul Defender était reconnu : un à-coup causé par un autre antivirus restait sans explication.
- Nouveau réglage « Sortie audio en VR » (Menu système > Ma borne > Réalité virtuelle et vision 3D) : tu choisis où sort le son quand tu joues dans le casque. Automatique (comme avant : la sortie audio du casque si Windows en connaît une, sinon la borne), La borne (le son reste toujours sur la sortie de ta configuration), ou n'importe quelle sortie audio de Windows. Cela règle aussi le cas d'un casque, comme un Pimax, dont le périphérique audio n'est pas reconnu : choisis-le dans la liste.
- Quand aucune sortie de casque n'est reconnue, le journal liste maintenant les sorties audio de Windows vues.
- Ajout d'une table avec un PuP-Pack à options : l'installation s'arrête toujours sur « Quelle option du PuP-Pack ? ». L'option qui correspond à tes écrans est présélectionnée, mais tu dois la confirmer au lieu de la laisser passer sans la voir.
- Les médias absents d'un PuP-Pack ne s'affichent plus comme des problèmes quand le pack joue par ailleurs : quelques médias manquants restent une information « À savoir », hors des problèmes à régler. L'avertissement n'arrive que si au moins la moitié des déclencheurs du pack n'ont pas leur média, ou si la musique est vide. Une playlist vide et les fichiers qu'elle devait contenir ne sont plus signalés deux fois, et les lignes de séparation que certains auteurs glissent dans leurs déclencheurs (« ***MULTIBALL*** ») ne sont plus prises pour des médias absents.
- La page de release GitHub n'est plus refusée quand les nouveautés cumulées d'une version dépassent la limite de GitHub : elle garde les plus récentes et renvoie vers le CHANGELOG complet pour les plus anciennes.
- Android : le conseil « Ajouter à l'écran d'accueil » précise que la télécommande passe en plein écran au premier toucher (Chrome n'ouvre pas en vraie application une page HTTP du réseau local, mais le plein écran la débarrasse de la barre d'adresse).
- Le verrou d'orientation du miroir est repris dès que le plein écran est accordé, y compris quand tu le rends depuis le menu ⋮ : la page ne se retourne plus quand tu pivotes le téléphone.
- iPhone : le conseil « Ajouter à l'écran d'accueil » rappelle l'option « Ouvrir comme app web » d'iOS 26, sans laquelle le raccourci rouvre Safari avec ses barres. Le raccourci qui suit la borne s'ouvre lui aussi sans barres.
- Écrans à encoche : en paysage, la page et la feuille d'actions s'écartent de l'encoche et des coins arrondis.
- Applications : l'affichage mobile suit l'écran quand tu n'as rien choisi : oui sur le playfield (écran vertical), non sur le fronton (écran large). Netflix, au fronton, ne propose plus d'installer son application. Ton choix dans les réglages de l'application reste prioritaire, dans un sens comme dans l'autre.
- Applications : en ouvrant les réglages d'une application par un Start tenu une seconde, la ligne Écran ne bascule plus toute seule ; les réglages attendent que tu lâches Start.
- Applications : l'icône d'une application dont le site n'a qu'un petit logo (Netflix) ne change plus de taille à chaque case parcourue, et la borne ne la cherche plus sur Internet qu'une fois par semaine (une fois par jour pour un site sans icône), au lieu de chaque démarrage.
- Le diagnostic des PuP-Packs signale les médias qu'un pack nomme mais qui manquent : fichiers cités dans les déclencheurs ou, en toutes lettres, dans le script de la table, et dossiers de playlist déclarés par le script (playlistadd) absents ou vides. Une information regroupée par pack, sans correction automatique : en jeu, le plugin saute simplement le média (un blanc, sans plantage). Rien n'est signalé quand le doute existe (nom construit par le script, ligne commentée, lecture au hasard, nom accentué, options inactives).
- Retours et propositions : un nouvel état "En préversion" dit qu'une idée est faite et que tu peux déjà l'essayer dans la préversion, avant la version finale ; il a sa pastille (une fiole, en contour vert).
- DMD réel : si "ZeDMD : oui" est choisi mais que le ZeDMD ne répond toujours pas à VPX, la borne le dit maintenant (écran DMD réel, Santé, rapport) et nomme la cause fréquente, un firmware ancien (4.x) que VPX ne comprend plus, au lieu de ne rien signaler.
- DMD réel : quand un port série ne répond pas comme un ZeDMD, le message ajoute que le firmware est peut-être trop ancien et dit quoi faire (mettre à jour le firmware, puis choisir "ZeDMD : oui").

### 0.2.4-essai.73 · 2026-11-27

- Miroir du téléphone : plus aucun texte en miroir (ni aide des gestes, ni message d'attente : un simple point qui pulse avant la première image). La page se verrouille dans le sens de la fenêtre montrée : paysage pour le fronton (on pivote le téléphone pour le lire), portrait pour une fenêtre en portrait ; le verrou est libéré au retour au pavé. Là où le navigateur refuse le verrou (Android hors plein écran, iPhone), l'image est tournée d'un quart de tour dans la page en portrait, et droite dans la page en paysage.
- Applications : nouvelle option « Affichage mobile » (Oui par défaut) dans les réglages de chaque application et sur sa fiche. En Oui, Edge s'ouvre avec l'en-tête de navigateur d'un téléphone Android et le site rend sa version mobile ; en Non, le site s'affiche comme sur un ordinateur (utile si un site refuse la version mobile).

### 0.2.4-essai.72 · 2026-11-27

- Root Access : la musique de fond et les bruitages suivent les volumes réglés dans la roue (musique, sons de l'interface) et sont nettement plus forts qu'avant.

### 0.2.4-essai.71 · 2026-11-27

- PuP-Packs : le plugin PuP de VPX corrigé (« patched Cyber Pinball 8 ») reprend celui de la version de développement de VPX. Les vidéos d'un écran PuP qui n'est pas affiché (DMD, topper) se terminent maintenant à l'heure, la file d'attente avance, la musique de fond démarre, et les sons du pack ne se superposent plus. Le plugin des versions publiées de VPX gardait ces vidéos figées : la suite du pack ne venait jamais.
- PuP-Packs : comme dans PinUP Player, une table qui redéclare une playlist depuis son script en change maintenant l'ordre et le temps de repos. Sur Stranger Things 4, les annonces et les sons d'une même playlist étaient sautés pendant 30 secondes.

### 0.2.4-essai.70 · 2026-11-26

- Root Access : une bille perdue poursuit sa chute dans l'étage du dessous, avec la même vitesse, au lieu de repasser par le lanceur ; le fronton et le DMD montrent bien l'affichage du jeu même quand le Juke-box était sélectionné dans la roue ; la musique de fond est un peu plus forte.

### 0.2.4-essai.69 · 2026-11-26

- Miroir du téléphone : le texte d'aide disparaît dès la première image (ou au premier appui). Une fenêtre en paysage (le fronton) s'affiche tournée d'un quart de tour pour remplir la place du pavé : on penche le téléphone pour la lire, la page reste en portrait (verrou d'orientation demandé quand le navigateur l'autorise).
- Pavé tactile sur une application d'Edge : la borne suit toujours la plus grande fenêtre d'Edge (et non une bulle d'Edge qui coinçait le pointeur dans un petit rectangle en haut de l'écran), et le journal note le rectangle sur lequel agit le pavé.

### 0.2.4-essai.68 · 2026-11-26

- PuP-Packs : un nom suivi ou précédé d'une espace dans un fichier .pup (playlist, vidéo, mode d'écran, déclencheur) est maintenant corrigé avant la partie. PinUP Popper ignorait ces espaces, le plugin PUP de VPX non : la vidéo ou le déclencheur ne jouait jamais.
- L'aperçu sonore d'une carte de l'écran des tables s'arrête quand une partie démarre, au lieu de continuer par-dessus la musique de la table.

### 0.2.4-essai.67 · 2026-11-26

- Le secret caché dans la roue a maintenant son propre affichage : le fronton et le DMD ne montrent plus les médias de la table, ses LED suivent la partie comme sur une table de flipper, une musique de fond discrète l'accompagne, et une bille perdue redescend d'un étage au lieu de tout arrêter.

### 0.2.4-essai.66 · 2026-11-26

- Applications sur le playfield (TikTok en portrait) : le pavé tactile du téléphone couvre maintenant tout l'écran, et non plus une bande du haut. Windows rend encore les dimensions d'avant juste après avoir tourné l'écran : Edge était posé en paysage sur un écran devenu portrait. Le rectangle est désormais recalculé, et le journal signale une fenêtre mal placée.

### 0.2.4-essai.65 · 2026-11-26

- Coulisses : une correction écartée de la livraison parce qu'elle faisait tomber un test est reprise toute seule dès que le reste a changé et que ses tests repassent ; après quelques essais, elle reste signalée jusqu'à ce qu'on la corrige.

### 0.2.4-essai.64 · 2026-11-26

- Télécommande du téléphone : un bouton "Pavé" / "Miroir" pour les fenêtres Edge (rubrique Applications, connexion YouTube du Juke-box). En "Miroir", tu vois sur ton téléphone le site affiché à l'écran de la borne : touche une image pour cliquer, glisse pour défiler, appui long pour le clic droit. Le pavé tactile reste le réglage de départ. Les vidéos protégées (Netflix, Prime Video, Disney+) restent noires dans le miroir.

### 0.2.4-essai.63 · 2026-11-26

- Coulisses : les préversions partent plus régulièrement. Chaque lot de corrections est d'abord essayé à part, et la version de travail n'avance que si tous les tests passent. Si une correction fait tomber un test, elle est écartée avec sa cause et les autres partent sans elle.
- Coulisses : un test qui se lance sur une sortie illisible est refait au lieu de bloquer la livraison, et les tests qui relisent tout le code sont passés à chaque vérification.

### 0.2.4-essai.62 · 2026-11-26

- Applications : une application ouverte sur le playfield s'affiche maintenant à l'endroit pour toi, même quand l'image du playfield est couchée : Windows tourne l'écran le temps de l'application, puis le remet dans son orientation à sa fermeture (bouton, Edge fermé ou Cyber Pinball quitté).

### 0.2.4-essai.61 · 2026-11-26

- VR : les casques Pimax (runtime Pimax OpenXR) démarrent maintenant. Si le runtime refuse quelque chose, l'erreur est écrite dans le journal du casque au lieu d'une relance silencieuse en boucle toutes les 2 secondes.
- Si le compagnon du casque s'arrête juste après son lancement sans que tu aies porté le casque, Cyber Pinball attend de plus en plus longtemps avant de réessayer (jusqu'à 5 minutes).

### 0.2.4-essai.60 · 2026-11-26

- Applications : quand un site n'a qu'un petit favicon, son image de partage (og:image) sert d'icône ; les applications déjà en pastille la cherchent à la prochaine ouverture de la grille.
- Effet LED des flippers (tables dont la config DOF est pauvre) : la barre ne s'arrête plus net. Pleine à la base, aux couleurs de la table, elle se fond vers les LED éteintes par des points de plus en plus espacés, avant la moitié de la bande. Ce fondu se voit même quand les LED sont réglées très bas en partie, ce qu'un dégradé de luminosité ne permet pas.
- À chaque coup de flipper, un petit tir se détache de la barre et file lentement vers le fond du plateau. Plusieurs coups d'affilée font plusieurs tirs à la suite.
- Un secret se cache désormais dans la roue des tables. Il se joue avec les vrais boutons de ta borne, flippers et lanceur compris, même analogique. À toi de le trouver.

### 0.2.4-essai.59 · 2026-11-26

- Applications : chaque site a son icône dans la grille, même quand il n'offre qu'un petit favicon (Netflix, Twitch, un groupe Facebook) ou que sa page d'accueil est lourde (YouTube). Un favicon trop petit pour remplir sa tuile s'y pose en pastille, net, sur la couleur du site ; les applications restées en initiales récupèrent leur icône à la prochaine ouverture de la grille.
- Applications : les flippers marchent comme dans le Juke-box. Appuyé, un flipper passe à l'élément cliquable précédent ou suivant, qu'Edge encadre en faisant défiler la page jusqu'à lui ; tenu, il recule ou avance dans la vidéo, de plus en plus vite. Les MagnaSave vont à gauche et à droite.
- Fin de partie : tu reviens directement sur la roue, sur la table que tu viens de jouer. Le bilan (score, record, XP, place au classement) s'affiche dans une fenêtre en plus, au lieu d'un écran plein qui bloquait la suite. La roue reste entière et visible : sur la borne, la fenêtre se place au-dessus de la roue ; au bureau, dans le cadre du plateau, à côté de la roue.
- La fenêtre s'en va au premier geste : un flipper pour passer à la table suivante, Exit pour la fermer, ou Start pour rejouer tout de suite la même table. Une fois fermée, elle ne revient plus, même si tu reviens sur la table juste après.
- Défier un joueur reste possible depuis la carte de fin de partie du jeu, et les messages depuis la messagerie.

### 0.2.4-essai.58 · 2026-11-26

- "Effets LED de Cyber Pinball" (Gérer la table) marche maintenant vraiment : pendant la partie, tes bandes de LED jouent les effets de Cyber Pinball (dégradés, comète au lancer, couleurs de la table), comme pour une table sans DOF, au lieu de rester sur le DOF. Ça vaut aussi pour une table à ROM. Les autres toys (bobines, contacteurs, moteurs) restent sur le DOF, et tout revient exactement comme avant à la fin de la partie ou quand tu coupes l'option.

### 0.2.4-essai.57 · 2026-11-26

- Nouveau médaillon Applications dans la roue, juste après le Juke-box : Netflix, YouTube, Twitch, Spotify, tes chaînes, ta radio ou un logiciel de ta maison (Plex, Home Assistant…) s'ouvrent en plein écran sur le fronton ou sur le playfield, dans Microsoft Edge. La connexion à ton compte se fait à la première ouverture et reste sur la borne.
- Start sur le médaillon ouvre la grille, au fronton ; le playfield montre la fiche de l'application choisie, les commandes et le QR du téléphone. Sans fronton, la grille prend la place de la fiche. Les flippers choisissent, Start ouvre, Start tenu 1 s ou un MagnaSave ouvre les réglages de l'application, Exit revient à la roue.
- Pendant l'application, les boutons de la borne la pilotent (flippers, MagnaSave, Start, lanceur) et Exit tenu 1 s la ferme ; le téléphone sert de croix, de pavé tactile et de clavier pour te connecter ou chercher un titre. L'écran du front-end s'assombrit après 30 secondes sans geste.
- Ajouter une application : un catalogue rangé par thèmes, ou une adresse tapée au téléphone ou au clavier ; le nom, la couleur et l'icône sont relevés sur le site. Chaque application se règle : écran, nom, adresse, icône reprise du site, retrait.
- Le médaillon se masque dans les réglages de la roue ; tes applications restent enregistrées.
- Juke-box : la fenêtre d'Edge pour se connecter à YouTube s'ouvre en plein écran, sans barre de titre.
- Effet LED des flippers (tables dont la config DOF est pauvre) : la barre ne s'arrête plus net au milieu de la bande. Vive à la base, aux couleurs de la table, sa tête s'estompe en fondu continu jusqu'à s'éteindre avant la moitié. Le coup monte en un éclair, puis la lumière redescend doucement.
- LED du Juke-box : la barre monte et descend vraiment avec le rythme, même sur un morceau fort et saturé : le niveau se règle tout seul sur quelques secondes, bande de fréquences par bande, au lieu d'un gain fixe ; la retombée est douce, la crête se détache, et les aigus font vivre le haut de la bande.
- LED du Juke-box : un dégradé de couleurs comme celui du DMD le long de la bande (couleurs de la pochette, sinon arc-en-ciel) au lieu d'une seule teinte.
- Téléphone : un bouton haut-parleur dans la barre du haut règle le son de la borne, au menu, pendant une partie, au Juke-box comme dans les applications ouvertes sur la borne. Il ouvre une réglette avec le niveau du moment : Volume -, Volume + (garde le doigt appuyé pour aller plus vite) et Muet, comme les boutons de volume de la borne, dont la pastille s'affiche sur le plateau à chaque appui. Le bouton Retour de ton Android replie la réglette.
- Les touches volume de ton téléphone règlent toujours son propre son : une page web ne peut pas les capter, d'où ces boutons à l'écran.

### 0.2.4-essai.56 · 2026-11-26

- Effets LED ajoutés par Cyber Pinball (tables dont la config DOF est pauvre) : chaque type d'événement a maintenant son effet. À l'envoi d'une bille, une comète monte toute la bande, avec un éclair blanc au départ et des étincelles en haut ; elle part bien au moment où la bille quitte le lanceur, tir manuel compris. Bille perdue : la comète redescend. Jackpot, multibille et extra-bille : éclair blanc, vagues de couleurs et pluie d'étincelles. Bumpers, slingshots et éjecteurs : éclair à cœur blanc. Cibles, couloirs et spinners : petites vagues scintillantes.
- Couleurs en dégradé : chaque effet mêle la couleur de la table et sa teinte voisine (jaune et orange, vert et vert-jaune, bleu et cyan), pour plus de profondeur.
- Effet des flippers enfin visible : la petite barre du bas de la bande est maintenant en couleur pleine, avec un dégradé. Elle était trop sombre pour se voir sur une bande à faible luminosité. Elle reste petite et ne dépasse jamais la moitié de la bande.
- LED : pendant le Juke-box, les bandes de LED adressables suivent la musique : les graves montent depuis le bas de la bande (dans le sens réel de la bande, quel que soit le câblage), les médiums éclairent le milieu, les aigus le haut, aux couleurs de la pochette du morceau (vert Cyber Pinball à défaut). Sans son, elles reprennent l'ambiance ; la luminosité maximale réglée n'est jamais dépassée, et dès qu'une partie se prépare le port est rendu à DOF.
- LED : un réglage "Juke-box : les LED suivent la musique" (activé par défaut) dans "Animations des LED" l'active ou le coupe ; les bandes gardent alors l'ambiance habituelle.
- Mode nuit : ses réglages se trouvent dans Menu système > Ma borne > "Configuration de la borne" > "Mode nuit" (ligne après le son).
- Mode nuit : le voile noir des écrans s'applique aussi dans la roue et les menus (il ne se posait qu'en mode attente), jamais pendant une partie.
- Mode nuit : un bouton de l'interface, facultatif, l'active ou le retire d'un appui, au front-end comme en partie ; il se relève à l'étape "Boutons de l'interface", en plus du bouton avancé des boutons du jeu.
- Boutons : les icônes sont inversées, la manette pour "Boutons du jeu" et le bouton d'arcade pour "Boutons de l'interface".
- Nouvelle option par table, dans "Gérer la table" : "Effets LED de Cyber Pinball". Activée, tes bandes de LED suivent les effets de Cyber Pinball au lieu de la config DOF de la table (utile quand une config communautaire allume tout d'une seule couleur). Les autres toys (bobines, contacteurs, lampes) gardent leur config. Le choix prend effet à la partie suivante et se désactive à tout moment, pour revenir exactement à l'état d'avant.
- Table surprise : dans Gérer la table, le réglage s'appelle maintenant « Table surprise » et dit ce qu'il fait : « Peut sortir » ou « Ne sort jamais », au lieu de « Dans le tirage : oui / non ».

### 0.2.4-essai.55 · 2026-11-26

- Effets LED ajoutés par Cyber Pinball (tables dont la config DOF est pauvre) : plus aucun clignotement sans fin. Chaque effet s'arrête seul en moins d'une seconde, même si l'événement reste allumé. Avant, The Matrix clignotait en permanence au repos, et Space Cadet ou City Hunter tant qu'un flipper restait levé. L'éclairage général et les moteurs n'allument plus les bandes : au repos, elles restent calmes.
- Effet des flippers sur les bandes de LED : très léger. Une petite barre aux couleurs de la table part du bas de la bande et monte un peu, sans jamais dépasser la moitié de la bande.
- LED : l'intensité des effets en partie s'applique aussi aux tables à ROM et aux tables originales dont DOF pilote les bandes. Réglée à 10 %, les bandes restent à peine visibles, quelle que soit la config DOF de la table.

### 0.2.4-essai.54 · 2026-11-26

- Crédit 1 devient facultatif : une borne n'a besoin que d'un monnayeur, Crédit 1 ou Crédit 2 à 4 (boutons avancés). Sans touche, Crédit 1 n'est plus actif dans VPX, et le menu de VPX en partie, l'aide et "Annuler les changements" suivent le premier monnayeur relevé.
- Boutons : "Annuler la dernière touche" au récapitulatif et pendant le relevé, aux flippers comme à la souris. Chaque touche relevée, passée ou remise par défaut s'annule une à une, la touche prise à un autre bouton lui est rendue, et l'écran dit ce qui a été défait, sans quitter l'étape.
- Ouverture de l'assistant depuis le menu : l'écran dit tout de suite "Ouverture de l'assistant…" au lieu de rester inchangé pendant que l'assistant démarre ; la durée de l'ouverture est écrite dans le journal, avec un avertissement au-delà de 4 s.
- Table surprise : toute collection, personnelle ou automatique (Favoris, Pinball FX, un fabricant, une décennie…), peut être écartée du tirage dans « Toutes les tables » : Menu système > Tables > Collections > Exclure du tirage…, puis Start sur la collection. Dans la liste des collections, une collection écartée affiche « hors tirage ». Tirer dans la collection elle-même reste possible.

### 0.2.4-essai.53 · 2026-11-26

- Table surprise : toutes les tables jouables de la collection affichée entrent maintenant dans le tirage, sans rien confirmer table par table ; une mise à jour de la table ou de VPX ne la retire plus.
- Pour écarter une table : sa fiche, Gérer la table > Dans le tirage : non. Pour écarter toute une collection personnelle du tirage dans « Toutes les tables » : Menu système > Tables > Collections > Gérer mes collections > la collection > Exclure du tirage de Toutes les tables. Tirer dans cette collection elle-même reste possible.
- Les tables de Pinball FX entrent dans le tirage quelle que soit la boutique du jeu (Steam, Epic…), et celles de Pinball FX3 aussi, comme avec Start.
- Mode invité : le tirage se fait dans la collection imposée, moins les tables exclues.
- La roue ne bouge plus pendant le geste : tant que les deux flippers sont tenus, leurs répétitions sont ignorées.

### 0.2.4-essai.52 · 2026-11-26

- Mode nuit : un bouton facultatif le bascule d'un appui, au front-end comme pendant une partie. Il se relève avec les autres boutons, dans la section repliée "Boutons avancés" du récapitulatif (Menu système > Ma borne > "Configuration de la borne" > Boutons) ; vide par défaut.
- Mode nuit : une entrée directe dans le Menu système > Ma borne > "Mode nuit" ouvre ses réglages (écrans, son, LED, toys, horaire), sans passer par "Son et mode attente".

### 0.2.4-essai.51 · 2026-11-26

- Effets LED : les tables sans ROM qui ont leur propre Sub DOF dans le script (Stranger Things, par exemple) allument désormais les LED. Avant, leurs appels DOF ne passaient pas par controller.vbs et restaient sans effet. Le .vbs de Cyber Pinball branche l'écoute dans la Sub DOF de la table, sans déplacer aucune ligne. Le journal de la partie indique si les appels DOF du script n'atteignent aucune écoute.
- Effets LED des tables originales qui ont une config DOF : Cyber Pinball compte les appels DOF que le script de la table envoie vraiment. Si la config suit moins de la moitié de ces appels sur les bandes de LED (autre version du script, effets réservés aux jouets), elle est complétée sur toutes les bandes : les événements les plus fréquents prennent les couleurs de la table, les plus rares des couleurs variées. Les effets de la config d'origine restent tels quels. Constaté sur JP's Space Cadet (aucun effet), The Matrix et City Hunter (effets faibles et sur une seule bande).
- Après chaque partie dont le score est connu, l'écran de fin s'ouvre, même pour un premier score, une partie quittée en cours ou une partie sans record : ton score, ta place au classement et le prochain joueur à battre. Sur une table sans classement en ligne (table originale), l'écran montre le tableau des scores de la table, avec ta partie en évidence.
- Le journal dit pourquoi une table n'est pas relevée en direct : pas de carte mémoire pour sa ROM (table originale), carte pas encore téléchargée, ou inspector de VPX absent.
- Future Pinball : Cyber Pinball ne te demande plus d'installer PinUP Player ni PinUP Popper. Les tables "PinEvent" se jouent avec le DMD et les sons de Future Pinball, sans rien à installer de plus.
- LED : l'animation d'ouverture suit celle de l'écran : un faisceau vert part du bas du plateau, côté flippers, monte jusqu'au milieu, puis explose en une onde verte qui s'étend vers le haut et le bas.
- LED : les effets qui montent (ouverture, balayages de la roue, effets des tables) partent bien du bas, quel que soit le bout de la bande câblé en premier : le sens vient de la disposition déclarée de chaque bande.
- Relevé des à-coups (vision 3D) : le fil qui note où était VPX pendant un à-coup passe en priorité maximale ; sur une machine chargée, il était lui-même retardé et manquait le moment à relever.
- Relevé des à-coups : la recherche des fils de VPX (lente sur une machine chargée) se fait sur un fil à part ; faite par le fil du relevé, elle l'aveuglait, et un à-coup qui commençait pendant la recherche n'était pas relevé du tout. Le banc du relevé attend la première recherche avant de provoquer ses arrêts.
- Assistant de premier lancement : les essais automatiques attendent que l'écran ait affiché chaque étape avant d'appuyer sur un bouton, et le délai des boutons se règle pour les essais ; un essai ne dépend plus de la vitesse de la machine. Les touches et boutons rejoués par ces essais sont relâchés aussitôt après l'appui ; sur une machine chargée, le relâchement arrivait plusieurs secondes plus tard et l'appui comptait comme un maintien, qui ouvrait « Quitter sans enregistrer ? ». Avant de conclure à un maintien, l'assistant relit l'état des joysticks : un bouton relâché pendant que l'ordinateur était occupé n'est plus pris pour un bouton tenu.
- Navigateur intégré : une page qui demande l'appareil photo ou le micro est refusée sur-le-champ, et le refus est noté au journal ; elle attendait la réponse plus de 30 s sur une machine chargée, le temps que Chromium démarre ses services de périphériques.
- Télécommande du téléphone : une entrée touchée au moment où un détail de l'écran change (une progression, une note) fait bien ce qu'elle annonce ; la borne l'ignorait, l'écran ayant changé de version entre-temps. Un toucher sur un écran vraiment changé reste ignoré.
- Les contrôles : six fichiers de tests qui tombaient parfois sur une machine chargée (couleur de la table, cadence, clavier réel, mise à jour, saisie robuste, télécommande) passent maintenant 20 fois de suite (sous charge, sauf la télécommande, éprouvée sur une machine ordinaire) ; le faux téléphone des essais répond aux ping de la borne comme un vrai, et la couleur de la table se teste sur une horloge simulée.

### 0.2.4-essai.50 · 2026-11-26

- LED : la luminosité maximale des animations (menus, roue, ouverture) et l'intensité des effets en partie des tables sans ROM se règlent de 10 en 10, de 0 % (éteintes) à 100 % ; chaque choix se voit aussitôt sur les bandes.
- LED : les pourcentages suivent maintenant la luminosité perçue : 50 % paraît moitié moins fort que 100 %, 10 % est la quasi-extinction, et la couleur tient jusqu'en bas sans paliers. Un réglage déjà fait garde la même lumière (30 % devient 60 %, par exemple).

### 0.2.4-essai.49 · 2026-11-26

- Table surprise (bêta, contribution de lechable472-cloud) : dans la roue, maintiens les deux flippers 1,5 seconde pour tirer au hasard une table de la collection active, avec une loterie de logos sur le plateau ; la partie part quand tu relâches les deux flippers. Exit ou un MagnaSave annule.
- Seules les tables que tu as autorisées entrent dans le tirage : fiche de la table, Gérer la table > Table surprise. Le mode invité ne tire que les tables marquées adaptées à la famille.
- Pendant une partie, les boutons du joystick ne vont plus au front-end : il ne reprend plus le premier plan à VPX.

### 0.2.4-essai.48 · 2026-11-26

- LED : une table n'est plus traitée comme une table à ROM parce que son script appelle VPinMAME ; il faut le nom de sa ROM et son fichier sur la borne. Les tables originales qui recopient ce code sans ROM (Stranger Things, par exemple) retrouvent leurs effets sans ROM au lieu de LED éteintes.
- LED : pendant la partie, Cyber Pinball vérifie dans le journal de VPX que PinMAME a vraiment démarré. Sinon, la partie passe aux effets sans ROM ; à l'inverse, une table qui lance PinMAME rend les LED à DOF. Le constat est retenu pour la table jusqu'à ce que son fichier change.
- LED (tables originales relayées à DOF : The Matrix, City Hunter, JP's Space Cadet…) : les impulsions DOF du script, qui sont presque tous leurs effets, arrivent enfin à DOF. Elles étaient perdues, d'où des LED presque muettes.
- LED : si le relais DOF d'une table originale ne démarre pas ou s'arrête en cours de partie, les effets sans ROM prennent le relais (s'ils sont activés).
- Journal : bilan de chaque partie relayée à DOF (événements reçus, dont impulsions), et changement de mode LED en cours de partie.

### 0.2.4-essai.47 · 2026-11-26

- Relevé des scores en direct : au lancement d'une partie, certaines tables affichent encore un instant le score de la partie d'avant. Ce score n'est plus compté comme une partie quittée : plus de doublon au tableau de la borne ni aux classements. Les doublons déjà gardés par les préversions précédentes sont retirés.

### 0.2.4-essai.46 · 2026-11-26

- Les vérifications automatiques lentes avant chaque préversion vont plus vite : le plus long essai (le parcours des écrans de la borne chargée, jusqu'à 167 s) est découpé en quatre parties qui tournent en même temps (une cinquantaine de secondes chacune), les mêmes écrans sont toujours visités et chronométrés. La borne d'essai qu'il construit n'est plus effacée par une autre vérification lancée en même temps, ce qui le rallongeait à tort.
- Les essais de la disposition des écrans (une langue par fichier), du relevé des touches Maj et Ctrl (un essai par fichier) et des parties enchaînées en réseau (compte à rebours et renvois raccourcis pour l'essai seulement, jamais sur la borne) ne se font plus attendre les uns les autres.
- Chaque vérification lente écrit maintenant la durée de chaque fichier d'essai, et avertit de tout fichier de plus de 90 s, qui retarde seul toute la suite ; une règle de test le fixe.
- Lunettes NVIDIA 3D Vision : la lecture du pilote au lancement ne fige plus Cyber Pinball pendant environ 5 s avant ses premières fenêtres ; elle se fait pendant le démarrage, et la 3D stéréoscopique reste coupée avant que le front-end ne s'affiche.
- Lunettes NVIDIA 3D Vision : la Santé de la borne et le lancement d'une partie en relief ne figent plus le front-end quelques secondes pour relire le pilote.
- Un second lancement de Cyber Pinball, déjà ouvert, ne coupe plus la 3D stéréoscopique d'une partie en relief en cours.
- Le journal signale tout appel qui bloquerait encore le démarrage avant les premières fenêtres.

### 0.2.4-essai.45 · 2026-11-26

- Plus de VPX figé quelques secondes en pleine partie quand Windows réaffiche sans cesse la barre des tâches (Copilot, menu Démarrer ou une notification au premier plan) : Cyber Pinball ne la remasque plus en rafale, il la laisse un moment, et le journal dit quel programme avait le premier plan. Ces rafales faisaient aussi sortir le fronton du plein écran, comme si les écrans étaient redétectés.

### 0.2.4-essai.44 · 2026-11-25

- Après une mise à jour légère, Cyber Pinball restait figé environ une minute à chaque lancement : l'ancienne version, encore tenue par le veilleur de la relance par Start, était retirée en bloquant tout le front-end. Elle se retire maintenant sans rien bloquer, le veilleur resté sur l'ancienne version est arrêté puis relancé depuis la nouvelle, et il n'est plus relancé pendant une mise à jour.
- Un lancement retardé ne provoque plus l'erreur « app.getSystemLocale() can only be called after app is ready » dans le journal.
- Les tests d'installation ne souffrent plus d'un dossier temporaire encombré : chaque processus de test a son dossier à lui, vidé à la sortie, au lieu de laisser des centaines de milliers de dossiers dans le dossier temporaire de Windows.
- Les contrôles mesurent la durée de chaque fichier de tests rapides (`tmp/durees-tests-rapides.json`) et avertissent, avec son nom et sa durée, de tout fichier de plus de 60 s, qui fixerait à lui seul la durée de la suite.

### 0.2.4-essai.43 · 2026-11-25

- Les préversions sortent plus vite : un code déjà vérifié n'est plus testé deux fois, il n'est compilé qu'une fois par publication, et les changements suivants sont préparés pendant l'envoi de la préversion en cours. Tu reçois donc les correctifs plus tôt, avec les mêmes contrôles qu'avant.

### 0.2.4-essai.42 · 2026-11-25

- LED (tables à ROM) : une table jamais lue passait pour une table sans ROM ; la partie prenait alors le port des LED pour les effets sans ROM, et DOF ne pouvait plus l'ouvrir (aucun effet de la ROM, bumpers non détectés). Le script de la table est maintenant lu une fois dans le fichier de la table, sans lancer VPX ; une table PinMAME reste une table à ROM même quand le nom de sa ROM n'est pas trouvé.
- LED (tables sans ROM) : les bandes sont éteintes entre deux événements ; plus de lueur de fond permanente, et un flipper tenu ne garde plus le bas allumé.
- LED (tables sans ROM) : la luminosité des effets en partie ne dépasse plus la luminosité maximale réglée pour les animations LED.
- LED : les couleurs des bandes mêlent les couleurs dominantes du fronton et du plateau (jusqu'à quatre) ; la roue ne sert plus qu'en dernier recours. La couleur de la table au menu suit le même ordre : fronton, plateau, puis roue.
- Journal : le mode LED de chaque partie (DOF de VPX avec sa ROM, ou effets sans ROM avec leurs couleurs et leur luminosité), et en fin de partie sans ROM, le bilan des événements reçus et la part du temps où les bandes étaient allumées.

### 0.2.4-essai.41 · 2026-11-25

- Carte de fin de partie : à la fin d'une partie solo sur une table dont le score se lit en direct, une carte s'affiche par-dessus le plateau, sans quitter VPX ni lui prendre la main. Elle montre ton score (et "Ton record !" quand tu bats ton meilleur), le top 3 de ton pays, ta place en 4e ligne si tu n'y es pas, puis ta place au monde.
- Flip gauche : défier un joueur sur cette table. Flip droit : continuer, la carte se ferme et tu reviens au jeu. La carte attend que tu aies fini d'entrer tes initiales, et elle se ferme d'elle-même si tu relances une partie.
- Sans classement (mode invité, partage désactivé, VPX d'essai…), la carte donne ton score et dit pourquoi le classement manque.

### 0.2.4-essai.40 · 2026-11-25

- LED (tables à ROM) : une ROM dont la configuration DOF n'anime presque rien sur les bandes reçoit des effets de repli qui réagissent au jeu (bobines, contacts, lampes de la ROM : flippers, slingshots, bumpers, flashers…), écrits à part dans la configuration DOF. Seuls les effets qui réagissent comptent : une configuration qui n'allume les bandes qu'en continu (éclairage général) est complétée ; une configuration riche n'est jamais touchée.
- LED (tables sans ROM) : le rôle de chaque événement est lu dans le script de la table (flipper, slingshot, bumper, lanceur, bille perdue, cible, rampe, spinner, jackpot, multibille, extra-ball, tilt, début et fin de partie…), et chacun a son effet : à chaque flip, un balayage qui part du bas vers le haut du côté du flipper ; au lancer de la bille, une comète qui monte le couloir ; bille perdue en rouge ; grands moments avec les effets de la nouvelle bibliothèque.
- LED (tables sans ROM) : ce qui arrive souvent (flips, slingshots, bumpers, lancer, cibles) reste dans les couleurs de la table, les mêmes que la roue et le DMD ; les couleurs contrastées sont réservées aux moments rares (jackpot, extra-ball, multibille, tilt, début et fin de partie).
- LED (tables sans ROM) : les boutons de la borne (flippers, lanceur, start) et le lanceur analogique déclenchent aussi leur effet.
- Future Pinball sur une borne sans clavier : en partie, appuie sur les deux boutons MagnaSave ensemble, le menu de BAM s'ouvre et tu règles la vue de la table avec les boutons de la borne. Les flippers changent la valeur, les MagnaSave choisissent la ligne, Start valide, Exit ferme le menu (la partie continue).
- BAM enregistre lui-même la vue de la table et la relit au lancement suivant. La touche d'ouverture est lue dans le fichier bam.cfg de BAM (Menu) ; sans réglage lisible, c'est celle du manuel. Menu fermé, tes boutons se comportent comme avant.
- Concerne les boutons de joystick (Pinscape, encodeur en mode manette) : une borne dont les MagnaSave sont au clavier garde le menu de BAM à son clavier. L'aide s'affiche en tête de l'écran des tables de Future Pinball.
- LED : à la roue, les animations prennent les couleurs de la table (la dominante, puis les suivantes), dans tous les styles.
- LED : nouveau style « Florilège », par défaut : aux menus et au repos, les effets s'enchaînent (comètes, faisceaux, vagues, étincelles, arcs-en-ciel…) aux couleurs de la table, un autre à chaque changement d'écran. Un style déjà choisi reste le tien.
- LED : à l'ouverture de Cyber Pinball, les bandes jouent leur propre animation, calée sur celle des écrans et aux couleurs de la marque (mise sous tension, bille qui monte, éclair à l'ignition, balayage, reflet), puis se fondent dans l'ambiance des menus.
- Mode nuit : pour jouer sans déranger, la borne baisse d'un coup ce que tu choisis, ligne par ligne : voile noir sur les écrans du front-end, son (un pourcentage du volume de Windows, 0 % pour le muet), luminosité ou extinction des LED, toys coupés (solénoïdes, shaker…). Réglages dans Menu système > Tables > « Son et mode attente » > Mode nuit ; le volume d'avant revient à la désactivation, sauf une sortie que tu as réglée aux boutons entre-temps.
- Le mode nuit s'active depuis les réglages ou, au choix, la nuit de l'horaire de la borne (lien facultatif) ; éteint pendant la nuit, l'horaire ne le rallume pas avant la nuit suivante.
- Pendant une partie, les toys et les LED suivent aussi, par une variante du Cabinet.xml posée le temps de la partie (journal de restauration : un plantage se répare au démarrage suivant). Seulement si la configuration DOF est celle écrite par Cyber Pinball ; une configuration faite à la main n'est jamais touchée, et l'écran de réglages dit pourquoi l'option est sans effet.

### 0.2.4-essai.39 · 2026-11-25

- Boutons avancés : dans l'étape "Boutons" (assistant et réglages des boutons de la borne), une section repliée en bas de la liste te laisse affecter Crédit 2, 3 et 4 (autres monnayeurs), Fire (la barre de verrouillage), Afficher les règles et le Mode debug (statistiques d'affichage de VPX). Tous sont facultatifs et vides par défaut ; l'assistant ne te les demande pas un par un.
- Bureau Windows : l'écran du relevé dit maintenant que le même bouton de joystick ramène Cyber Pinball, et qu'au clavier il faut Ctrl+Maj+D ou la barre des tâches.
- Scores : le score de chaque partie est relevé pendant que tu joues, plus seulement à la fermeture de VPX. Une session de table à plusieurs parties garde chacune d'elles au tableau des scores, avec son heure.
- Scores : une partie quittée en cours (à la 2e bille, par exemple) garde son dernier score et compte comme les autres : tableau des scores de la borne, classements, défis et niveau. Elle n'est plus écartée parce qu'elle n'est pas finie.
- Le relevé passe par l'inspector de VPX, comme les parties entre amis, sans copier ni modifier ta table ; il demande la règle du pare-feu de VPX (Menu système > Communauté > Réglages de la communauté > Partage et réseau). Sans elle, le score se relève comme avant, à la fermeture de VPX.

### 0.2.4-essai.38 · 2026-11-25

- LED : une bibliothèque d'effets bien plus riche prépare les prochaines animations (33 effets en boucle dans 12 familles : respiration, vagues, dégradés, comètes à traîne, faisceaux qui montent ou descendent, paquets de lumière qui se croisent, scintillement, étincelles, arcs-en-ciel lents, feu, aurore, chenillards ; et 11 effets ponctuels pour les événements de jeu).
- LED : la couleur de chaque table est maintenant mesurée en plusieurs couleurs dominantes de son visuel (jusqu'à quatre), et une table toute verte garde ses LED vertes ; la première mesure de chaque table est refaite une fois.

### 0.2.4-essai.36 · 2026-11-25

- Lunettes NVIDIA 3D Vision : une partie lancée en relief qui se joue à plat le dit à l'écran, par-dessus la partie, avec la raison ("3D Fix Manager bloque la 3D : ferme-le" quand il est ouvert). Cyber Pinball retente d'activer la 3D à chaque partie : fermer 3D Fix Manager suffit, sans relancer Cyber Pinball.
- DOF fonctionne maintenant sur les tables originales (sans ROM) que ta config DOF connaît, comme Space Cadet, Stranger Things, Matrix ou City Hunter. Le plugin DOF de VPX 10.8 ne démarre qu'avec une ROM, si bien que ces tables restaient éteintes alors que la config avait leur ligne. Cyber Pinball lance désormais la libdof de VPX à part pendant la partie, avec le nom B2S de la table, et lui passe les événements du script : tous les effets du configtool, sur tout ton matériel (Pinscape, LedWiz, bandes de LED…). Activé par défaut, l'interrupteur « DOF des tables originales » de « LED et retours (DOF) » le coupe. Les tables à ROM ne changent pas.
- Future Pinball : au lancement d'une partie, le journal dit sur quelle sortie son le jeu joue (Future Pinball n'a pas de choix de sortie : il suit la sortie par défaut de Windows), son niveau, et si elle est coupée ou à 0 %. Quand l'étape "Son" de la borne vise une autre sortie, le journal le dit aussi.
- Future Pinball : reprendre une installation existante reprend maintenant aussi les vues de BAM (la caméra réglée de chaque table). Une vue que BAM avait créée par défaut et que personne n'avait réglée est remplacée en gardant l'ancienne à côté ; une vue que tu avais enregistrée n'est jamais écrasée. Au lancement, le journal dit quelle vue sera lue et signale celles d'une ancienne installation qui n'ont pas été reprises.
- Future Pinball : avant la partie, Cyber Pinball lit les bibliothèques (.fpl) que la table cite et repère celles qui manquent dans le jeu (par exemple les sons de Ghostbusters, livrés dans une seconde archive). Une bibliothèque que l'ancienne installation avait encore est remise sans rien écraser ; sinon le journal le dit, nomme l'archive reçue qui la contient peut-être et rappelle d'utiliser "Ajouter une table" dessus.
- Future Pinball : le journal dit aussi comment la table sera cadrée (résolution et mode du jeu, rotation de la table, mode arcade et caméra, écran du playfield et côté des flippers) et signale ce qui ne va pas ensemble : résolution qui ne remplit pas l'écran, jeu en fenêtre, mode arcade coupé, table en hauteur non tournée sur un écran en largeur. Rien n'est modifié.
- Lanceur analogique : l'essai de l'assistant n'affiche plus la force du rebond du ressort à la place de celle du lâcher (tiré à fond, il indiquait 20 à 30 %). Le journal note chaque tir et chaque rebond écarté.
- Animations des LED hors partie : dans les menus et à la roue des tables, tes bandes de LED adressables montrent une ambiance douce (respiration, dégradé lent, scintillement, vague ou braises), aux couleurs de la table choisie (teinte déjà mesurée) ou à une couleur fixe. Chaque changement de table lance un balayage dans le sens du défilement, l'ouverture d'une fiche une pulsation.
- Elles se taisent dès qu'une partie se prépare (le port est rendu à DOF, comme avant) et reviennent après. Rien ne tourne sans bande décrite, avec les animations éteintes, ni sur une carte qui porte ses bandes ; 25 images par seconde au plus.
- Réglages dans Menu système › Ma borne › DMD et LED › LED et retours (DOF) › Animations des LED : allumer ou éteindre, style (5), luminosité maximale (40 % au départ, jamais dépassée), vitesse, couleurs de la table ou couleur fixe, extinction après inactivité (30 minutes au départ). L'essai des bandes garde la main sur les animations.
- LED pendant une partie sur une table sans ROM : nouvel interrupteur « Effets LED des tables sans ROM » dans « LED et retours (DOF) », coupé par défaut, avec une intensité réglable (30, 50, 70 ou 100 %). Activé, il allume la bande de gauche ou de droite quand on tient un flipper et fait un éclair orange sur un coup de slingshot, même pour une table sans ROM ni entrée dans la config DOF. Pour cela, Cyber Pinball ajoute une courte écoute à `scripts/controller.vbs` de VPX (une copie d'origine est gardée à côté, `controller.vbs.cyberpinball-avant`). L'écoute ne fait rien en dehors des parties lancées par Cyber Pinball, ne peut pas faire échouer le script, et les tables à ROM gardent DOF comme avant. Les bandes sont éteintes et le port rendu à la fin de la partie.
- LED et retours (DOF) : chaque bande de LED adressables se teste maintenant depuis l'écran de configuration ("Tester cette bande"), sans lancer de table. Rouge, vert, bleu, blanc, chenillard (sens et longueur), début et fin de bande, ordre des couleurs, câblage de la matrice, luminosité, règle pour compter les LED, arc-en-ciel et "Tout éteindre". "Si tu vois…" trouve l'ordre des couleurs (GRB, RGB…) d'après ce que tu vois, et l'applique. Teensy, Wemos D1 (port série) et Art-Net / WLED (réseau) sont pilotés directement ; DudesCab et Pinscape Pico se décrivent dans l'outil de leur carte et seul DOF les pilote.
- Le port série des LED est rendu à DOF dès qu'une partie se prépare (toute table, tout jeu) : les LED s'éteignent, le port est fermé et ne se rouvre qu'au retour. Un port pris par un autre programme, absent, ou une carte qui ne répond pas donne un message qui dit quoi faire.

### 0.2.4-essai.35 · 2026-11-25

- Lunettes NVIDIA 3D Vision : Cyber Pinball ne reste plus figé sur la première image de l'ouverture quand la 3D du pilote NVIDIA est activée (Panneau NVIDIA ou "Enable 3D" de 3D Fix Manager). Il la coupe au lancement, avant d'ouvrir ses fenêtres, et la rallume pour chaque partie en relief. Si un programme la remet aussitôt, c'est noté dans le journal des incidents avec la marche à suivre.

### 0.2.4-essai.34 · 2026-11-25

- Lunettes NVIDIA 3D Vision : un playfield en 4K n'est plus déclaré hors de portée de l'émetteur ; seul un mode sous 100 Hz est signalé, avec la marche à suivre.

### 0.2.4-essai.33 · 2026-11-25

- Écran du DMD : le type choisi (DMD seul ou FullDMD) n'est plus jamais recalculé d'après la forme de la zone. Un DMD placé librement en 1280x481 sur un écran 1280x720 restait DMD jusqu'à 480 lignes puis basculait en FullDMD : il reste un DMD, quelle que soit la taille donnée à sa zone dans l'assistant ou dans Disposition des écrans.
- Assistant : un DMD placé librement dans une partie d'écran, sans que son type soit connu, fait demander « FullDMD ou DMD seul ? » pour cette place, au lieu de le deviner au pixel près.
- Configuration de la borne > Écran du DMD : « C'est un DMD seul » garde la zone placée à la main au lieu de la remplacer par une bande 4:1 ; une zone seule sur un écran large, sans type choisi, est signalée « À vérifier » quelle que soit sa forme.

### 0.2.4-essai.32 · 2026-11-25

- Lunettes NVIDIA 3D Vision : l'écran du playfield est retrouvé par son nom, comme VPX 10.8.1 le cherche ; un playfield réglé sur un écran nommé n'est plus marqué "Pas vérifié". Un émetteur branché dont le pilote ne démarre pas est signalé, avec la marche à suivre.

### 0.2.4-essai.31 · 2026-11-25

- Lunettes NVIDIA 3D Vision (bêta) : Cyber Pinball active lui-même la 3D stéréoscopique du pilote avant chaque partie en relief et la coupe après ; il n'est plus nécessaire de la cocher dans le Panneau NVIDIA.
- Toute autre partie (à plat, dans le casque, avec un autre VPX) se lance la 3D du pilote coupée : active, elle faisait disparaître des éléments des tables.
- L'état de la 3D est relu à neuf à chaque vérification : Cyber Pinball ne croit plus la 3D coupée quand elle a été activée après son démarrage.
- Quand 3D Fix Manager, ouvert, empêche Cyber Pinball d'activer la 3D (bouton « Enable 3D »), l'écran Lunettes 3D le dit et explique quoi faire.
- Un playfield dont le mode dépasse ce que l'émetteur 3D Vision sait synchroniser (environ 2560x1440 à 120 Hz, et 100 Hz au moins) est signalé, au lieu d'une 3D qui ne démarre jamais.

### 0.2.4-essai.30 · 2026-11-24

- Lunettes actives NVIDIA 3D Vision (bêta) : dans Menu système > Ma borne > Réalité virtuelle et vision 3D > Lunettes 3D, le choix "Lunettes" passe des lunettes à filtres colorés aux lunettes actives. Chaque œil voit la table à la pleine définition, le fronton et le DMD restent à plat. Il faut une carte GeForce, le pilote NVIDIA 452.06 au plus avec la 3D activée, l'émetteur, et le playfield en écran principal.
- L'écran vérifie chacun de ces points (pilote et version, 3D activée, émetteur branché, écran principal, version de VPX) et donne la marche à suivre pour ce qui manque ; la santé de la borne le signale aussi. Tant qu'il manque quelque chose, les parties se jouent à plat ; ce qui n'a pas pu être vérifié est signalé, et la partie tente la 3D quand même. Après chaque partie, l'écran dit si la 3D s'est bien activée.
- VPX corrigé, série 7 : le mode direct de NVIDIA 3D Vision (Direct3D 11, plein écran exclusif sur le playfield, chaque œil présenté au pilote). En cas d'échec, la partie continue avec les deux vues côte à côte, et le journal de VPX dit pourquoi.
- Plus de fausse alerte « PinUP Popper est ouvert » après une table Future Pinball « PinEvent » : le lecteur des PuP-Packs (PinUP Player) qu'elle lance n'est plus pris pour Popper, et il se ferme avec la partie.
- Tables de Future Pinball : une ligne « PuP-Packs » explique que les tables « PinEvent » jouent leurs vidéos (fronton, DMD, topper) par PinUP Player, installé avec PinUP Popper, sans que Popper ait besoin d'être ouvert. Elle dit s'il est présent sur le PC et où ranger les PuP-Packs ; l'installation de Future Pinball et l'ajout d'une table PinEvent le rappellent quand il manque.

### 0.2.4-essai.29 · 2026-11-24

- Nouvelle case « Mise à jour automatique au lancement » dans Menu système > Aide et infos > Mise à jour de Cyber Pinball, cochée par défaut : au démarrage, une version plus récente se télécharge et s'installe d'elle-même (jamais pendant une partie, et pas de nouvel essai si la précédente n'a pas abouti). « Annuler » pendant le téléchargement la remet à plus tard ; décocher la case revient à la simple pastille rouge.

### 0.2.4-essai.28 · 2026-11-24

- Aperçus du Point de vue : ce que VPX rend en noir pur autour de la table (bandes, marges) est peint d'un motif rayé bleuté, pour voir où commencent réellement les bords de la table ; le liseré clair autour de la carte est gardé. Les aperçus sont rendus une fois de plus avec ce fond.
- Aperçus du Point de vue : choisir un cadrage ne relance plus VPX pour les autres cartes. Sous un cadrage automatique, la vue laissée dans le .ini (vue personnalisée gardée, POV repris) ne compte plus dans la clé du cache, puisque VPX la recalcule.
- Point de vue : nouveau préréglage d'essai (bêta), "Œil bas, table élargie", pour une table seule : les caractéristiques d'une vue réglée à la main sur une borne (œil plus bas, vitre abaissée pour voir le fond de la caisse, table agrandie en largeur et un peu en hauteur, remontée). C'est un point de départ à ajuster dans le menu de VPX ; l'aperçu montre le résultat sur la table.

### 0.2.4-essai.27 · 2026-11-24

- Communauté : sur les cartes des joueurs à découvrir, le pseudo n'est plus écrasé et son niveau ne passe plus sur les boutons ; "Voir le profil" et "Ajouter en ami" ont leur propre rangée sous le texte.
- Le "+25 XP" des boutons reste lisible à la borne (taille du bouton).

### 0.2.4-essai.26 · 2026-11-24

- Point de vue d'une table : le cadrage "au plus près des coins" existe maintenant en deux variantes, "écran incliné" (le fond du plateau est un peu tronqué pour garder les coins de la table dans ceux de l'écran) et "écran à plat", chacune avec son aperçu rendu par VPX ; l'œil est celui réglé à la main sur Monster Bash (maximum du curseur de VPX), l'ancien réglage dépassait la plage que VPX sait régler.
- Les aperçus du Point de vue ne sont plus rendus de nouveau quand on choisit une configuration : leur clé de cache suit le cadrage réellement appliqué, pas le texte du .ini.
- Les aperçus du Point de vue ont un liseré clair autour de l'image, pour voir où commencent les bords de la table dans un rendu très sombre.

### 0.2.4-essai.25 · 2026-11-24

- Menu de VPX en partie : les boutons suivent enfin la navigation de Cyber Pinball. Les flippers changent de ligne (gauche : précédente, droit : suivante) ; les MagnaSave règlent, valident ou annulent (gauche : diminuer ou annuler, droit : augmenter ou valider). Avant, c'était l'inverse : les flippers validaient et sortaient, les MagnaSave changeaient de ligne.
- Sur une borne sans MagnaSave, les flippers gardent le réglage (VPX n'a alors aucun autre bouton pour augmenter ou valider).
- Le rappel du réglage de l'affichage en partie (« Changer de ligne », « Régler, valider ou annuler ») montre les bons boutons ; les touches de VPX se réécrivent d'elles-mêmes au prochain lancement.

### 0.2.4-essai.24 · 2026-11-24

- Mise à jour légère corrigée : quand Cyber Pinball avait été relancé par un appui long sur Start, la mise à jour fermait l'application sans rien installer ni la relancer, et laissait les écrans à l'envers. L'arrêt du veilleur de la relance par Start ne touche plus à l'application qui le demande, ni à l'installeur et au déploiement.
- Au démarrage, une mise à jour interrompue de cette façon est signalée dans le journal (« Mise à jour interrompue »), et les écrans retrouvent leur orientation d'origine.

### 0.2.4-essai.23 · 2026-11-24

- Future Pinball : avant de télécharger, Cyber Pinball vérifie qu'il reste 300 Mo sur son disque et le dit clairement sinon. Si l'extraction échoue sur ton PC (antivirus, droits, disque), un écran "Installer à la main" te guide : ouvrir l'installateur de l'auteur déjà téléchargé et vérifié, lire et accepter son contrat, puis "J'ai fini : vérifier" retrouve Future Pinball où que tu l'aies installé.
- Rechercher dans le Menu système : tapez une lettre (clavier à l'écran, vrai clavier ou téléphone), les réglages, rubriques et mots-clés qui correspondent s'affichent à chaque lettre ; un résultat ouvre son écran, le curseur posé sur le réglage. Aussi dans Aide et infos › Rechercher.
- Le bouton de retour d'un écran ouvert après une saisie au clavier à l'écran mène à l'écran d'avant la saisie, plus au clavier.

### 0.2.4-essai.22 · 2026-11-24

- Point de vue d'une table : « Chercher un POV en ligne… » à côté de « Importer un POV… ». Il ouvre la même recherche que pour les autres parties du jeu : les POV que connaît la base des tables, ceux de VPUniverse et de VPForums, ceux déjà dans Téléchargements, et « Chercher sur le web… » pour le reste. Le POV choisi est rangé avec la table. Une source qui n'a rien pour ce jeu le dit (« VPForums : rien trouvé pour Point de vue (POV) ») au lieu de laisser croire qu'elle n'a pas été interrogée. Le choix d'un fichier sur ton disque dur reste proposé.

### 0.2.4-essai.21 · 2026-11-24

- Future Pinball : l'installation depuis Cyber Pinball ne passait pas (l'installateur de l'auteur s'arrête sur sa page de licence, même en mode silencieux). Il n'est plus lancé : Cyber Pinball télécharge le fichier chez l'auteur de BAM, vérifie son empreinte, te montre en entier les deux contrats (celui de Future Pinball et celui de BAM) et n'extrait les fichiers qu'après ton accord, gardé à côté du jeu. L'extraction se fait par innoextract, un petit outil libre téléchargé lui aussi à la demande, sans demande d'administrateur ; les fichiers sont posés sans modification, et tes tables, bibliothèques, musiques et scripts déjà présents ne sont jamais écrasés.
- Future Pinball : cette installation n'a ni désinstalleur, ni raccourcis, ni association des fichiers .fpt : Cyber Pinball lance lui-même les tables, et supprimer le dossier de Future Pinball dans Cyber Pinball suffit à tout retirer. L'écran de demande le dit avant le téléchargement.

### 0.2.4-essai.20 · 2026-11-24

- Choix du cadrage d'une table : pendant que VPX prépare l'aperçu, la vignette affiche "VPX génère le rendu…" avec un loader animé, au lieu d'un simple "Rendu par VPX…" qu'on prenait pour un titre. Les autres "Aperçu en route…" (images de jeu, propositions de médias) ont le même loader.
- Point de vue d'une table : la vue que tu as réglée dans le menu de VPX est gardée quand un style, un POV importé ou le cadrage d'origine la remplace, et reste proposée sous "Ma vue personnalisée" pour y revenir sans la perdre.
- Cadrage des tables : les trois formats sont renommés pour dire ce qu'ils font : "Plein cadre, bas rogné", "Table entière, bandes" et "Plein cadre, table élargie".
- Point de vue d'une table (bêta) : un essai "Plein cadre, au plus près des coins" rapproche les coins du plateau de ceux de l'écran (étirement jusqu'à 50 % et œil relevé). Il n'est proposé que pour la table seule, jamais pour la borne, et le résultat dépend de la table : compare les aperçus. L'œil relevé est retiré dès qu'un autre cadrage reprend la table.

### 0.2.4-essai.19 · 2026-11-24

- Mode débogage : "Bureau Windows" (Ctrl+Maj+D) fonctionne de nouveau quand le mode débogage est allumé ; sa fenêtre se retire au bureau au lieu de ramener aussitôt le front-end.

### 0.2.4-essai.18 · 2026-11-24

- Future Pinball : le playfield et le fronton reviennent sur les bons écrans de la borne. Le jeu retient le nom Windows de l'écran (« \\.\DISPLAY2 »), que Windows renumérote parfois : le playfield pouvait s'ouvrir sur l'écran du DMD, les écrans se réarrangeaient (fronton de travers un instant) et le playfield gardait une image fixe pendant la partie. Cyber Pinball règle maintenant ces deux écrans d'après ta borne avant chaque partie.
- Future Pinball : Cyber Pinball peut maintenant le télécharger et l'installer pour toi, avec BAM, dans son propre dossier. Menu système > Tables > Ajouter une table > "Tables de Future Pinball" > "Installer Future Pinball et BAM…" : l'écran dit ce qui est téléchargé, d'où et où, vérifie l'empreinte du fichier, puis l'installe sans fenêtre (Windows demande ton autorisation). Rien n'est livré avec Cyber Pinball : les auteurs ne parlent pas de redistribution, tu télécharges donc chez eux, avec ton accord.
- Future Pinball : si le jeu est déjà installé ailleurs (C:\vPinball\FuturePinball, C:\Games…), il reste détecté et utilisé tel quel, sans rien déplacer. L'écran "Tables de Future Pinball" et l'ajout d'une table disent quel dossier est utilisé et pourquoi. Tu peux aussi reprendre les tables, bibliothèques, musiques et scripts de l'ancienne installation dans celle de Cyber Pinball : la liste, la taille et la destination sont affichées avant la copie, rien n'est écrasé, l'ancienne installation reste intacte.

### 0.2.4-essai.17 · 2026-11-24

- Mode débogage allumé : Cyber Pinball ne s'arrête plus au démarrage sur "A JavaScript error occurred in the main process" ; sa première mesure attend la fin du démarrage, et une mesure en échec est notée au journal sans interrompre le front-end.

### 0.2.4-essai.16 · 2026-11-23

- Défis : l'onglet de l'Arène a enfin son bouton "Lancer un défi" : il ouvre le choix de la table, puis du joueur, au lieu d'expliquer un chemin dans les fiches ; sans partie jouée, il est grisé avec sa raison.
- Partage coupé : "Régler le partage" s'ouvre sur place depuis l'onglet Défis, la Communauté et mon profil, plus de long chemin à suivre dans les réglages.
- Joueurs à découvrir : chaque suggestion propose "Voir le profil" avant "Ajouter en ami" ; le bouton du profil s'appelle aussi "Ajouter en ami".
- Mon profil dit la vérité sur son état : "Partage désactivé", "Profil public désactivé" ou "Profil public en cours de préparation", trois situations qui ne se confondent plus.
- Profil d'un joueur dont l'activité est masquée : l'en-tête le dit, l'onglet Badges n'affiche plus un faux "Aucun encore", et Start sur la carte la réaffiche d'un geste.
- Un niveau trop élevé pour l'ancienneté connue s'affiche "Niveau en cours de vérification" au lieu de "Niveau ?".
- Start sur la publication d'un autre joueur annonce "Tu aimes cette publication" ou "Tu n'aimes plus cette publication", et la note du titre dit ce que fait Start.
- Les tables du jour ouvertes depuis l'Arène proposent "Retour : Arène" (et non "Retour : Classements").
- "À proximité" devient "Sur mon réseau local" (filtre des joueurs et rubrique de "Trouver un joueur").
- "Instantanée" devient "Parties en direct" partout (menus, fiches, notes) ; les libellés génériques d'une partie entre amis s'appellent "Partie entre amis", pour ne plus les confondre avec une partie en direct.
- Toute l'interface tutoie le joueur : plus aucun "vous", "votre", "vos", "veuillez" ni impératif au pluriel dans les textes des écrans, du téléphone et des messages ; un test garde cette règle.

### 0.2.4-essai.15 · 2026-11-23

- Cadrage des tables et Point de vue : les images des cadrages s'affichent. Elles étaient rendues par VPX, mais le front-end refusait de les montrer (cartes vides).
- Corrigé : seul à une table, quitter la table en cours de partie ne fait plus passer pour un score final ce que la ROM avait au moment de l'arrêt. Le score n'est lu qu'à la fermeture de VPX (la ROM n'écrit sa mémoire qu'à ce moment) : si elle dit que la partie n'était pas finie, le score est gardé sur ta borne, marqué "partie quittée" dans le tableau des scores de la table, mais il n'est ni publié aux classements, ni compté dans un défi, ni retenu comme record du niveau.
- Une partie qui va jusqu'au bout, ou dont le score entre au tableau d'honneur de la table, compte comme avant. Quand la carte de la ROM ne dit pas si la partie est finie (certaines machines), la partie compte aussi comme avant.

### 0.2.4-essai.14 · 2026-11-23

- Nouveau : le mode débogage (Menu système > Ma borne > Santé et sauvegardes > Mode débogage). Il affiche en direct, dans un coin de l'écran de ton choix (le backglass par défaut, sinon le DMD, sinon le playfield), les mesures de tous tes écrans : cadence de chaque fenêtre du front-end, cadence de VPX en partie sur la dernière minute, à-coups et leur cause probable, temps de chargement des médias et étapes du lancement, processeur, mémoire, carte graphique. Une ligne compacte ou un panneau détaillé, sur le DMD une bande lisible de loin.
- Le mode débogage ne gêne pas la partie : la fenêtre est transparente, ne prend jamais le focus ni les clics, n'apparaît pas dans les enregistrements et ne s'ouvre jamais dans le casque ; sur le playfield, le panneau est réduit pour ne pas cacher la table. Éteint, rien ne tourne.
- Les mesures des 10 dernières minutes peuvent rejoindre le rapport technique (fichier debogage.json, sans chemin ni nom de compte) : "Joindre aux rapports" dans le même écran.
- Le plugin du DMD de VPX sait dire sa cadence chaque seconde ; il ne le fait que si Cyber Pinball le lui demande, à la prochaine fabrication du plugin.

### 0.2.4-essai.13 · 2026-11-23

- VPX corrigé "patched Cyber Pinball 6" : sur une borne à cartes DudesCab, VPX ne plante plus en se fermant (0xC0000005) pendant le déchargement de DOF. La bibliothèque DOF de VPX 10.8.1 arrêtait la carte une seconde fois après sa vraie fermeture ; Cyber Pinball pose désormais avant chaque partie une bibliothèque DOF (`plugins/dof/dof64.dll`) reconstruite avec les correctifs publiés depuis par ses auteurs. Le plugin DOF de VPX et ta configuration ne changent pas.
- Si VPX plante encore ainsi en se fermant, l'écran d'échec le dit clairement : la partie s'est jouée, rien n'est à réparer dans la table, c'est un défaut connu de la bibliothèque DOF de VPX 10.8.1, corrigé à partir de la série 6 du VPX de Cyber Pinball.

### 0.2.4-essai.12 · 2026-11-23

- Cadrage des tables (bêta) : Menu système › Ma borne › VPX › Cadrage des tables. Sur une borne, une table ne remplit pas un écran 16:9 sans compromis : tu choisis entre « Plein écran, apron rogné » (par défaut), « Table entière » et « Plein écran, table élargie », chacun montré sur ta propre table, rendue par VPX sans rien afficher sur la borne.
- Point de vue d'une table : chaque cadrage y est montré sur une image de la table, un autre style peut être choisi pour elle seule, et « Rétablir le cadrage précédent » revient en arrière. Une table reprise avant cette version retrouve le cadrage de son installation d'origine si celle-ci est encore sur le disque.
- Le parcours d'une table propose « Choisir le cadrage » et, quand la base VPS en connaît, un POV de la communauté.
- En partie, les réglages des MagnaSave ont une ligne « Cadrage de cette table », qui ouvre la page « Point of View » du menu de VPX : le cadrage s'y retouche en direct et s'enregistre pour la table.

### 0.2.4-essai.11 · 2026-11-23

- Profil, Communauté et Arène : dans la barre d'onglets, Exit ne quitte plus l'écran d'un coup. Il te rend la main sur le contenu de l'onglet affiché, et un second Exit quitte l'écran. Depuis le contenu, la barre d'onglets se rejoint aux flippers, à sa place sous l'en-tête.
- Dans la barre d'onglets, Tab et Maj+Tab au clavier changent d'onglet comme les flippers : l'onglet allumé est toujours celui que tu vois, jamais un onglet survolé sans son contenu.

### 0.2.4-essai.10 · 2026-11-23

- Réalité virtuelle activée mais casque débranché ou retiré : Cyber Pinball ne cherche plus le casque pendant une partie sur les écrans. Ces essais, toutes les 15 secondes, faisaient sauter des images à VPX sur toutes les tables (environ 115 images/s au lieu de 120, avec des saccades régulières).

### 0.2.4-essai.9 · 2026-11-23

- Tables reprises d'une autre installation (PinUP Popper, PinballY, dossier de VPX) : elles gardent exactement le cadrage qu'elles avaient. Cyber Pinball lit les réglages du VPX qui les jouait (son VPinballX.ini, ou le registre pour un VPX d'avant 10.8) et fige pour chacune son mode (Manuel, Ajuster, Remplir), les mesures de l'écran et la vue qu'il lisait, sans jamais toucher à l'installation d'origine. Un POV posé à côté de la table, que l'ancien VPX ignorait, n'est plus appliqué d'office. Fiche > Gérer la table… > Point de vue l'affiche (« Cadrage de l'installation d'origine ») et permet de passer au cadrage de la borne.

### 0.2.4-essai.8 · 2026-11-23

- Un fichier temporaire encore ouvert ne bloque plus l’annulation ni la fin d’un ajout de table. Le nettoyage réessaie en arrière-plan ; s’il reste impossible, les fichiers temporaires sont conservés et la navigation continue.

### 0.2.4-essai.7 · 2026-11-23

- La mesure des couleurs ne cumule plus les vidéos des tables quittées : une seule mesure reste active et les sujets remplacés sont abandonnés. Un média momentanément illisible attend avant d’être réessayé.
- Les lecteurs cachés utilisés pour mesurer une vidéo libèrent leur décodeur après une réussite, une erreur ou un délai dépassé. Une recherche d’image qui ne répond plus est interrompue et une page de conversion dont le rendu est tombé est recréée au prochain usage.
- Après une déconnexion du service de décodage graphique, le front-end réessaie une fois la vidéo. Cet incident ne marque plus le fichier comme abîmé dans le diagnostic ; les anciennes erreurs de ce type sont ignorées.
- La télécommande retire ses écouteurs quand elle quitte le navigateur intégré : les ouvertures successives n’accumulent plus les notifications de chargement.

### 0.2.4-essai.6 · 2026-11-23

- VPX corrigé, série 5 : l’import automatique d’un ancien fichier de cadrage POV ne plante plus lors du lancement direct d’une table. Les champs numériques anciens vides ou illisibles sont ignorés sans interrompre le chargement ; le cadrage et les réglages valides sont conservés.

### 0.2.4-essai.5 · 2026-11-23

- Une vérification verte reste reconnue après l'intégration de la branche commune quand seuls les numéros de ligne du travail ont bougé.

### 0.2.4-essai.4 · 2026-11-23

- La fiche technique cite toutes les cartes graphiques dans son résumé et nomme la carte concernée par chaque alerte de pilote, sans déduire laquelle est utilisée par la partie.
- Le diagnostic indique les scripts complémentaires que VPX n’a pas pu charger avant les erreurs de variables ou d’objets qui en découlent, uniquement pour la dernière partie de la table concernée.

### 0.2.4-essai.3 · 2026-11-23

- Les gâchettes analogiques des manettes peuvent être relevées comme boutons de l’interface et du jeu, avec leur axe et leur sens reconnus par SDL et transmis à VPX. Les capteurs analogiques des pincabs ne deviennent pas des boutons.
- Sur un seul écran, l’assistant continue jusqu’au choix du DMD incrusté dans le playfield même si aucun écran n’est disponible pour le backglass.

### 0.2.4-essai.2 · 2026-11-23

- VPX 10.8.0 : lancement sans fenêtre de l’éditeur et sortie avec le bouton Quitter de la borne, même si ce VPX utilise d’autres boutons.
- VPX 10.8.0 : reprise du POV fourni quand des valeurs de vue partielles le masquaient, dans un fichier distinct ; une vue déjà réglée reste prioritaire. Le diagnostic lit le journal dans le dossier de cette version.
- Diagnostic : les petits volumes presque vides ne sont plus signalés comme presque pleins ; les marges de fréquence de l’EDID ne déclenchent plus un conseil de changement de câble.

### 0.2.4-essai.1 · 2026-11-22

- Les composants ActiveX .NET historiques des scripts de table utilisent désormais le moteur .NET présent sur Windows, même sans .NET 3.5. Cela évite notamment l’arrêt de l’initialisation des musiques puis les erreurs UltraDMD en cascade, sans modifier les tables.
- Le diagnostic affiche la première erreur de script et le nombre d’erreurs de la dernière partie de la table. Il ne confond pas les tables et retire ce constat après une nouvelle partie sans erreur.

## 0.2.3

- Nouveautés : huit actualités pour la 0.2.3, avec le point de vue de chaque table et le VPX corrigé de Cyber Pinball, leurs aperçus et leurs accès directs.
- Profil, onglet Badges : catalogue complet, badges obtenus et à obtenir, récompense en XP pour chacun ; sur mon profil, progression actuelle et objectif restant.
- Fabrication : VPX et son plugin PuP sont réutilisés quand leurs empreintes et celles des sources, correctifs, dépendances et outils de compilation correspondent à la dernière compilation réussie.

### 0.2.3-essai.52 · 2026-11-22

- Profil : toutes les informations restent accessibles aux flippers, même sans action associée. Mon activité ouvre aussi la liste vide des « J’aime » ; les tables du moment retrouvent la roue même quand seul leur titre est partagé.

### 0.2.3-essai.51 · 2026-11-22

- Profil : la barre d’onglets reçoit le focus à l’ouverture, comme dans l’Arène et la Communauté. Les flippers affichent immédiatement chaque section ; Start entre dans son contenu et Exit revient aux onglets.

### 0.2.3-essai.50 · 2026-11-22

- Communauté : les connectés apparaissent en premier dans Joueurs ; la bande de découverte porte un intitulé adapté.
- Arène : accès aux classements des scores en tête, et badges de position par pays et dans le monde sur les tables récentes.
- VPX : le préréglage actif est marqué par une coche et un badge contrasté.

### 0.2.3-essai.49 · 2026-11-22

- Dans Menu système > Ma borne > VPX > Pré-réglages, choisissez Auto, Performance, Équilibré, Qualité, Ultra ou Personnalisé. Les bornes existantes conservent leurs réglages en Personnalisé après la mise à jour ; aucun pré-réglage ne s'applique sans votre choix.
- Auto démarre prudemment selon la carte graphique et le playfield, puis ajuste la qualité entre les parties selon le temps de rendu réellement mesuré. Les profils VR, les réglages propres à une table et les configurations de borne gardent leur indépendance.
- Personnalisé reste toujours accessible et retrouve les réglages conservés avant le choix d'un pré-réglage. Un réglage graphique changé à la main désactive aussi l'adaptation automatique.
- VPX 10.8.1-5436 patched Cyber Pinball 4 relève le temps de rendu GPU dans son journal pour alimenter cette adaptation ; les correctifs précédents sont conservés.

### 0.2.3-essai.48 · 2026-11-22

- Arène : les flippers changent d’onglet dès l’ouverture. Dans l’Arène et la Communauté, chaque onglet répond au clic sur toute sa surface, même pendant un rafraîchissement.

### 0.2.3-essai.47 · 2026-11-22

- Le profil d'un joueur est refait comme celui d'un réseau social, dans l'esprit de la Communauté à onglets : en tête, sa pastille en grand (anneau de son niveau, anneau vert quand il est en ligne), son drapeau, son nom et son niveau, ce qu'il fait en ce moment et ses chiffres (amis, records, badges, groupes, tables en commun).
- Les actions de votre relation sont en tête du profil, la principale d'abord et choisie à l'ouverture : Inviter à jouer, Écrire et Sa bibliothèque pour un ami ; Ajouter (+25 XP), Accepter ou Refuser, Annuler la demande pour un autre joueur ; Lui souhaiter la bienvenue pour un nouveau venu. Une action indisponible reste visible, grisée, avec sa raison (« Hors ligne », « Entre amis seulement »).
- Quatre onglets, MagnaSave passe de l'un à l'autre : Activité (ses records, badges et parties, chacun avec son pouce ; ses tables de la semaine ; son niveau et ses badges les plus rares), Records (ses scores publiés, d'abord sur vos tables, avec ce qu'il vous reste à rattraper ; Start met la roue sur la table), Badges (tous les siens, par rareté) et À propos (pays, amitié, bibliothèque, identifiant, personnes invitées, groupes publics, puis Masquer son activité, Retirer de mes amis et Bloquer).
- Mon profil est le même écran : ce que voient les autres joueurs, avec Modifier mon profil, Confidentialité et Mon compte en tête ; Start sur une de mes publications montre qui l'a aimée.

### 0.2.3-essai.46 · 2026-11-22

- Une préversion interrompue peut être relancée par la publication groupée sans changer de numéro.
- Communauté et Arène : les onglets du haut restent cliquables à la souris depuis tout état de navigation, sans devoir appuyer sur Exit.

### 0.2.3-essai.45 · 2026-11-22

- Défis entre joueurs : défiez un ami ou un joueur classé sur la version exacte d'une table, avec votre meilleur score ou celui de la partie que vous venez de jouer ; il a 48 h, essais illimités, et chacun peut encore monter son score. À l'échéance, le plus haut score gagne 40 XP, puis « Revanche » d'un geste. Le défié peut refuser.
- Les défis passent sans serveur, de borne en borne, signés par chaque joueur : ils arrivent même si vos deux bornes ne sont jamais allumées en même temps. Seuls comptent les scores relevés par Cyber Pinball ; un joueur bloqué ou exclu des salons ne peut pas vous défier.
- Dans l'Arène, l'onglet « Défis » s'ouvre (à jouer, envoyés, résultats récents), la carte « Défi de … » arrive dans « À jouer maintenant », et le tableau à points de l'affiche annonce un défi qui expire bientôt. « Défier » s'active sur « Votre place est prise » et au retour de partie, et la fiche d'une table propose « Jouer ensemble… › Défier un joueur… ».
- Notifications : défi reçu, « Nina a battu votre score : à vous », plus que 6 h, résultat, refus ; une seule ligne par défi dans l'Activité récente. Une version de table que vous n'avez pas reste visible, grisée, avec « Récupérer cette version » chez un ami qui l'a. Rien de tout cela en jeu local.

### 0.2.3-essai.44 · 2026-11-22

- Communauté : les joueurs suggérés et les demandes d'ami montrent les tables que vous avez en commun, en médaillons superposés (vos favorites d'abord), puis « +2 tables en commun » s'il y en a d'autres.
- Communauté : l'onglet Joueurs montre les connectés du moment, et « Tous les connectés » ouvre la liste complète.
- Communauté : les amis en commun s'affichent sur les joueurs suggérés et sur les demandes d'ami reçues, en pastilles superposées, et rapprochent en tête des suggestions. Vous choisissez qui voit vos amis (Mon profil › Confidentialité › Ce que voient les autres) : publics (par défaut), vos amis seulement, ou privés.

### 0.2.3-essai.43 · 2026-11-22

- Arène : un onglet Scores mène directement aux tableaux des scores. On y trouve les tables jouées récemment, avec le premier de chacune et votre place ; Start ouvre le tableau d'une table. Dessous, toutes les tables (recherche, portée, période) et le classement des joueurs.
- Arène : hors de l'Accueil, chaque onglet se parcourt comme une liste. Les flippers vont d'une ligne à l'autre et Start la valide, sans bloc où entrer ; l'Accueil garde ses blocs pour ses résumés et ses accès rapides.
- Arène et Communauté : dans un onglet, Exit remet le curseur sur la barre d'onglets, sur l'onglet ouvert ; un second Exit revient à la roue. Le bandeau d'aide le dit.
- Arène : l'onglet Défis prend l'icône des flippers croisés, et le trophée passe aux Scores.

### 0.2.3-essai.42 · 2026-11-22

- Lunettes 3D : la roue est en relief elle aussi. Ses médaillons sortent de l'écran (le choisi devant ses voisins), avec le bandeau, le cartouche, le compteur, le bandeau d'aide, la marque et la roue dentée ; le fond de la table et, au bureau, les cadres chromés restent à plat. Réglage « Roue en relief » dans Menu système > Ma borne > Réalité virtuelle et vision 3D > Lunettes 3D, activé d'office avec les lunettes.

### 0.2.3-essai.41 · 2026-11-22

- Point de vue (bêta) : la fiche d'une table, dans « Gérer la table… », dit ce qui la cadre et laisse choisir : le cadrage de la borne (le même pour toutes les tables), le POV fourni avec la table, ou « Importer un POV… » (un .pov, ou le .ini d'un POV pour VPX 10.8, depuis Téléchargements, une clé USB ou un disque). Le POV importé est rangé avec la table et appliqué à elle seule ; un POV qui la mettrait de travers sur la borne est refusé, avec la raison.

### 0.2.3-essai.40 · 2026-11-22

- Arène : le classement mondial des joueurs est sur l'Accueil, juste sous la carte du moment. On y voit les trois premiers et votre place, et un Start ouvre le classement complet (Exit revient à l'Arène). Vos places au monde et dans votre pays ouvrent aussi directement leur classement.
- Niveaux : une partie que vous ouvrez et que d'autres rejoignent rapporte 25 XP, une fois par groupe de joueurs. Rejouer avec les mêmes ne rapporte plus rien ; un groupe différent (un joueur de plus, de moins, ou d'autres) rapporte de nouveau.

### 0.2.3-essai.39 · 2026-11-22

- Arène et Communauté : les entrées du bas des sections (ouvrir une partie, toutes les parties, tous les classements, mes badges, tout voir…) s'affichent comme dans les autres menus, en lignes d'actions sans encart ; le curseur y arrive aux flippers et Start valide.

### 0.2.3-essai.38 · 2026-11-21

- VPX corrigé « patched Cyber Pinball 3 » : le plugin PuP ne fige plus la partie quand une table affiche une grande image animée (GIF plein écran du PuP-Pack). Il décodait l'image en bloquant le rendu, 200 à 300 ms à chaque affichage (saccades de The Matrix) ; le décodage se fait désormais à côté, sans arrêter la partie.

### 0.2.3-essai.37 · 2026-11-21

- Cadrage des tables (bêta) : sur un écran 16:9, une table est 17 à 29 % trop étroite, et le cadrage « Ajuster la table » de VPX comblait la largeur par un zoom qui pouvait couper le fond du plateau (sur Attack from Mars, la soucoupe sortait de l'écran). Avec le VPX corrigé de Cyber Pinball (patched Cyber Pinball 2), la table est agrandie tant que le fond du plateau reste à l'écran : ce sont le bas décoratif, sous les flippers, et le vide au-dessus de la table qui sortent de l'écran, et le reste de la largeur est comblé par un léger étirement (15 % au plus). Réglages « Garder le haut de la table » et « Étirement maximal en largeur » dans Réglages de VPX > Vue de la table et cadrage, aussi dans le menu de VPX en partie, avec la hauteur et le recul des yeux pour la perspective.
- Fichiers POV (bêta) : le point de vue préparé par la communauté pour une table (.pov, ou « <table> POV.ini ») est maintenant appliqué à cette table seule, si les flippers restent de votre côté sur la borne ; un POV fait pour un autre écran est écarté. Quand un cadrage a déjà été choisi pour la table, le POV est proposé dans le diagnostic.
- Diagnostic : une table passée en cadrage manuel dans le menu de VPX sans vue réglée n'est plus présentée comme « Cadrage réglé pour cette table » ; une réparation lui rend le cadrage de la borne.

### 0.2.3-essai.36 · 2026-11-21

- Communauté : l'écran s'ouvre le curseur dans la barre d'onglets ; les flippers passent d'un onglet à l'autre et montrent son contenu tout de suite, Start y entre, Exit remonte à la barre.
- L'accueil de la Communauté récapitule chaque onglet (Messages, Joueurs, Groupes, Salons, Profil) : Start sur un récapitulatif ouvre l'onglet sur la même bande, Exit y ramène.
- Les joueurs en ligne s'affichent en cartouches plus larges, deux par rangée : le pseudo tient sur une ligne, « Ajouter » ne bouge plus au passage du curseur, et « Tous les joueurs » ouvre la liste complète.

### 0.2.3-essai.35 · 2026-11-21

- Lunettes 3D (bêta) : les tables se jouent en relief avec de simples lunettes à filtres colorés (rouge / cyan, vert / magenta ou ambre / bleu), dans Menu système > Ma borne > Réalité virtuelle et vision 3D > Lunettes 3D. Elles se cumulent avec la Vision 3D : le relief suit alors aussi la tête.
- Calibrage des lunettes aux boutons de la borne, devant l'écran du plateau : six réglages, un œil fermé à chaque fois, pour moins d'images fantômes et des couleurs plus justes. Profondeur et couleurs se règlent au même endroit.
- Le relief passe par une copie des réglages de la table, donnée à VPX pour la partie : ni le VPinballX.ini de la borne ni le fichier de la table ne sont modifiés. L'anticrénelage SMAA, que VPX n'applique pas en relief, est remplacé par FXAA qualité pour la partie.

### 0.2.3-essai.34 · 2026-11-21

- Nouveautés : la ligne du Menu système compte maintenant ses neuf rubriques, Arène comprise.

### 0.2.3-essai.32 · 2026-11-21

- Nouveautés : chaque nouveauté a maintenant son image, un écran de la fonction ou une illustration, en français et en anglais (douze en étaient privées : l'Arène, les tables du jour, les échanges avec l'équipe, le Menu système, le son, Future Pinball, Pinball FX, la reprise sans duplication, les autres versions de VPX, DOF, les crédits, la vision 3D).
- Plan d'installation d'une autre installation : il dit maintenant que les gros fichiers sont liés et les autres copiés, au lieu d'annoncer que tout est copié.
- Anglais : les textes qui citent un écran ou un bouton le citent sous son nom anglais (sauvegardes, DOF, amis, DMD, manettes du casque), au lieu du nom français.

### 0.2.3-essai.30 · 2026-11-21

- Place prise : quand un joueur passe devant vous au classement du jour (ou de tout temps) sur une version de table que vous avez jouée, une notification le dit (« Léa vous a dépassé sur Attack from Mars »), une fois par table et par jour au plus, et reste dans l'Activité récente ; « Reprendre ma place » lance directement la table.
- Arène : la place qu'on vient de vous prendre devient la carte en tête de l'accueil (« Reprendre ma place », « Lui écrire » entre amis, « Défier » grisé tant que les défis n'existent pas) et la première page du tableau de l'affiche.
- Retour de partie : après une partie qui apporte du neuf (record battu, joueur dépassé), un écran montre le score et le record, les XP gagnés sur la barre du niveau avec leur détail, le joueur dépassé, la place gagnée et le prochain à battre, puis « Rejouer », « Un mot à … » (phrases préparées, entre amis) et « Retour aux tables » ; l'animation des badges et du niveau vient ensuite.

### 0.2.3-essai.29 · 2026-11-21

- La Communauté passe à l'écran à onglets de l'Arène : Accueil, Messages, Joueurs, Groupes, Salons et Profil, avec la même navigation par blocs (les flippers vont de bloc en bloc, Start y entre, Exit en ressort, MagnaSave change d'onglet).
- L'accueil de la Communauté mène par ce qui vous attend : la conversation où l'on vous a écrit, avec la bulle du dernier message et trois réponses toutes prêtes à envoyer d'un appui.
- « En ligne » montre vos amis avec l'anneau de leur présence et ce qu'ils font ; quand peu de monde est là, des joueurs proches de vous (tables en commun, même pays, niveau proche, nouveaux venus) sont suggérés, à ajouter d'un appui (+25 XP par nouvel ami).
- Le salon de votre pays se lit en direct sur l'accueil, avec ses phrases toutes prêtes ; « Ça bouge » propose de saluer un nouveau venu ou de féliciter l'exploit d'un ami.
- Chaque joueur montre son niveau (« Niv. 18 ») et l'anneau de son palier.
- « Faites découvrir Cyber Pinball » : un QR code de la page de téléchargement, sur l'accueil au bureau et dans l'onglet Joueurs en borne.
- Nouvelle affiche du médaillon Communauté : le message qui vous attend, vos amis en ligne, le salon de votre pays qui défile, vos groupes et les demandes d'ami. Le niveau et les places sont désormais sur l'affiche de l'Arène.
- « Mes amis » et « Joueurs en ligne » ne font plus qu'une entrée, « Joueurs » (Menu système > Communauté > Joueurs) : l'onglet Amis vient en premier, les demandes reçues en tête.

### 0.2.3-essai.27 · 2026-11-21

- Après la mise à jour qui l'apporte, le VPX corrigé est posé dès le démarrage de Cyber Pinball : la fiche technique affiche tout de suite « patched Cyber Pinball 1 », et la Santé de la borne ne garde plus l'alerte sur la fréquence du fronton.

### 0.2.3-essai.26 · 2026-11-21

- Recherche d'une table : vider le champ « Chercher un titre » puis valider efface la recherche, comme annoncé ; avant, elle restait jusqu'au redémarrage de Cyber Pinball. « Effacer les filtres » retire aussi le titre cherché.
- Toutes les saisies : un champ vidé puis validé est pris en compte (sujet d'un salon retiré, ZeDMD en wifi coupé, adresse Art-Net sur tout le réseau, correction du Juke-box rendue à l'information d'origine, recherche des Classements effacée). Exit annule toujours.

### 0.2.3-essai.25 · 2026-11-21

- Nouveau médaillon « Arène » dans la roue, entre la Communauté et les Collections : tout ce qui se joue contre les autres. Son médaillon vivant montre une coupe et des confettis ; il se masque dans Menu système › Tables › Roue (« Arène dans la roue »).
- Au focus, l'affiche de l'Arène montre votre niveau et ce qu'une partie peut encore rapporter, puis un tableau des records en points de DMD dont les pages tournent toutes les six secondes, la plus pressante d'abord (partie ouverte, place à reprendre, votre classement, vos records), et qui joue en ce moment.
- Start ouvre l'écran de l'Arène : la bande « Votre niveau », des onglets à icônes que les MagnaSave font défiler, et des cartes choisies aux flippers. En tête, l'action la plus pressante (une place qu'on vient de vous prendre, une partie instantanée qui vous attend), puis les parties ouvertes sur vos tables et ce que rapporte chaque action en XP. L'onglet Du jour ouvre les tables du jour ; les onglets Défis et Ligue arrivent dans une prochaine version.
- Menu système : nouvelle rubrique Arène, avec Parties instantanées, Classements et Progression (Mon niveau, Mes badges, Historique des parties), qui quittent la Communauté. « Jouer en local » retire aussi l'Arène.

### 0.2.3-essai.24 · 2026-11-21

- Couleurs du DMD (Serum, PIN2DMD) : une colorisation déposée seule est rangée sous le nom de la ROM que joue la table, avec les noms de fichiers que VPX lit (`<rom>.cRZ`, `pin2dmd.pal` et `pin2dmd.vni`). Avant, un `pin2dmd.pal` finissait dans `vni\pin2dmd` et le DMD restait sans couleur. Il n'y a rien à cocher : la fenêtre F1 de VPinMAME n'existe pas avec le VPX de Cyber Pinball, la couleur s'applique d'elle-même.
- Les couleurs déjà mal rangées sont remises au bon nom d'office avant la prochaine partie. Le diagnostic des tables signale aussi une colorisation faite pour une autre révision de la ROM (à essayer d'un clic) et les fichiers que VPX ne lit jamais (`.pac`, `.cROM`).

### 0.2.3-essai.23 · 2026-11-21

- À-coups en partie : le rapport de la borne dit désormais aussi où était le fil du rendu de VPX pendant chaque arrêt (pilote de la carte graphique, vidéo, chargement de textures…), et plus seulement la boucle de jeu, qui ne fait alors qu'attendre ce fil.
- Une partie qui rame à cause d'arrêts (antivirus, script) n'est plus prise à tort pour une partie bridée par la fréquence d'un écran.

### 0.2.3-essai.22 · 2026-11-21

- Tables du jour (Communauté › Classements) : les tables les plus jouées aujourd'hui dans le monde, votre pays ou entre amis, le record du jour avec l'avatar et le niveau de son auteur, votre place et votre écart au joueur juste devant vous ; Start lance la table. Peu de parties aujourd'hui : c'est la semaine qui s'affiche, jamais un tableau vide. Une autre version que la vôtre reste visible, grisée, avec « Récupérer cette version » chez un ami qui l'a.
- Vos parties du jour et de la semaine, par version exacte de table, partent avec votre carte publique signée (plafonnées ; « ? » quand elles sont invraisemblables).
- Fiche d'une table : « Sur cette table » montre l'objectif (le joueur juste au-dessus de vous), le record du jour, l'ami qui y joue en ce moment et vos amis de la semaine ; une table que personne n'a jouée en ligne dit que votre prochain score sera le premier. Votre record et votre groupe passent dans les statistiques ; les fichiers restent dans « Gérer la table… ».
- Fiche d'une table : une partie instantanée ouverte sur votre version passe avant « Jouer », qui annonce l'objectif ; « Jouer ensemble… » regroupe « Jouer avec un ami » et « Partie instantanée » (« Défier un joueur » viendra ensuite).
- Lancement d'une table : la carte « Objectif » sur l'écran de chargement de Cyber Pinball et dans l'encart du bureau, jamais par-dessus une vidéo ou une image de chargement que vous avez choisie, et sans son ajouté.

### 0.2.3-essai.21 · 2026-11-21

- Tables à ROM : la première partie ne s'arrête plus sur l'écran « réglages d'usine rétablis » (FACTORY SETTINGS RESTORED), où les pièces sonnaient sans donner de crédit et où il fallait quitter puis relancer. Sans mémoire, une ROM démarre comme une machine dont la pile est morte et attend le bouton de la porte du monnayeur. Cyber Pinball fait désormais lui-même cette première mise en route, sans écran ni son : en tâche de fond dès qu'une table à ROM n'a pas encore de mémoire (une table qu'on vient d'installer), et pendant le chargement de la partie si elle manque encore. Une mémoire déjà là n'est jamais remplacée.
- Chargement : quand cette mise en route a lieu avant une partie, l'écran de chargement le dit tout de suite ; Exit l'arrête comme il arrête le chargement.
- Volume de la ROM : la mémoire étant là dès la première partie, le volume conseillé est posé dès celle-ci, au lieu de la suivante.
- Musique de la ROM : une ROM livrée sans ses ROM de son (Attack from Mars afm_113b seule, sans son jeu parent) ne fait plus tomber l'enregistreur ; sans son à enregistrer, elle est simplement notée sans musique.

### 0.2.3-essai.19 · 2026-11-21

- Catalogue : un PuP-Pack, un fronton ou une ROM que la base VPS annonce « avec la table » n'est plus cru sur parole. Tant que la table n'est pas arrivée, « Ce qu'il faut » dit qu'il sera vérifié à sa réception ; si l'archive reçue ne le contient pas, il redevient à récupérer, à part. La Galaxy Edition de JP's Space Cadet, annoncée avec son PuP-Pack, arrivait sans lui : il était dit fourni, jamais récupéré, et la table, dont tout l'afficheur est ce pack, paraissait figée.
- Installation rapide : ce que la table reçue révèle (un PuP-Pack annoncé avec elle et absent de son archive) entre dans l'installation et se récupère à la suite, au lieu d'être découvert en jouant.
- « Ce qu'il manque pour jouer » propose les fichiers du PuP-Pack à part d'une table installée annoncée avec son pack ; la liste restait vide.
- Fenêtre « Récupérer » : un fichier est rangé pour l'élément dont la page était ouverte quand il a commencé, même si la fenêtre se ferme ou change de page avant la fin de son enregistrement. Un PuP-Pack de 1,2 Go venu de mega.nz restait « gardé de côté » et devait être retéléchargé.

### 0.2.3-essai.18 · 2026-11-21

- Réseau des bornes : au démarrage et après un changement de réseau, la recherche des autres bornes se refait toutes les quelques secondes pendant deux minutes. Une recherche ratée ne laisse plus deux bornes démarrées ensemble sans se voir pendant trois minutes.

### 0.2.3-essai.17 · 2026-11-21

- Diagnostic d'une table : deux appuis sur Start n'envoient plus de rapport aux développeurs par mégarde. Quand la table n'a aucun problème, Start mène à la table suivante ou à la fiche, et un rapport ne part qu'avec une description de ce qui ne va pas.
- Dans tout le front-end, une action qui envoie quelque chose (rapport, demande d'ami, publication des scores, partage de la bibliothèque) n'est plus jamais sous le curseur à l'ouverture d'un écran : on y va aux flippers.

### 0.2.3-essai.16 · 2026-11-21

- Mises à jour : quand GitHub ne répond pas depuis la borne, Cyber Pinball les fait passer tout seul par son propre service, qui va les chercher à sa place. Elles restent vérifiées comme d'habitude (signature, empreinte), et le joueur n'a rien à régler.
- Écran « Mise à jour impossible » : nouveau bouton « Installer automatiquement la dernière version », qui cherche, télécharge et installe la dernière version par ce service, en un clic ; tables, médias et configuration sont gardés.
- Les erreurs réseau des mises à jour et des téléchargements disent enfin pourquoi (adresse injoignable, nom du site introuvable, certificat refusé…), au lieu d'un simple « fetch failed ».

### 0.2.3-essai.14 · 2026-11-21

- Écran des tables : la couleur d'une table déjà vue change en même temps que sa vidéo, au lieu d'arriver un quart de seconde plus tard pendant l'arrêt de la roue.
- Flipper tenu sur l'écran des tables : la roue défile à 10 tables par seconde au lieu de 30, lisible et sans surcharge ; chaque appui distinct, même rapide, fait toujours avancer d'une table.
- Les logos de la roue sont réduits une fois à leur taille d'affichage et gardés en cache, en tâche de fond et jamais pendant une partie : plus d'à-coup quand un grand logo apparaît pour la première fois. Les logos animés restent tels quels.
- Le journal note la fluidité de l'écran des tables pendant le défilement (images lentes, la plus longue, rythme de l'écran), pour la mesurer sur chaque borne.

### 0.2.3-essai.13 · 2026-11-21

- Écran des tables : la lueur verte du nom de la table ne disparaît plus pendant qu'il apparaît pour revenir d'un coup à la fin ; elle suit le texte du début à la fin de l'effet.

### 0.2.3-essai.12 · 2026-11-21

- Mise à jour de Cyber Pinball : la recherche d'une nouvelle version part dès l'ouverture de l'entrée, sans avoir à choisir « Rechercher à nouveau ». Une version publiée quelques minutes plus tôt n'est plus cachée derrière « Cyber Pinball est à jour ».

### 0.2.3-essai.11 · 2026-11-21

- Faire défiler vite la roue ne lance plus la vidéo de chaque table survolée sur chaque écran (plateau, fronton, DMD, topper) : les médias de la table attendent que la roue s'arrête (un cinquième de seconde) ; un appui isolé les change toujours tout de suite.
- Le titre de la table « s'écarte en se précisant » sur un appui isolé ; pendant un défilement rapide, il change sans effet, puis l'effet se joue une fois sur la table où la roue s'arrête.

### 0.2.3-essai.10 · 2026-11-21

- Échanges avec l'équipe : tant qu'une conversation est en cours (moins de deux heures depuis le dernier message), la borne relève les réponses chaque minute au lieu de toutes les 20 minutes ; la notification arrive presque tout de suite.

### 0.2.3-essai.8 · 2026-11-21

- La roue de l'écran des tables est plus fluide : passer d'une table à l'autre ne fait plus recalculer toute la page pendant le fondu de la couleur de la table (sur un playfield 4K, de 40 à 60 images par seconde aux appuis isolés). Le fondu de couleur reste le même.
- Le halo vert de la table choisie baisse pendant le glissement et souffle à l'arrêt comme avant, mais sans faire repeindre ses lueurs à chaque image : la roue garde ses 60 images par seconde à chaque arrêt.
- L'éclat qui traverse le médaillon choisi et le reflet du filet des écrans de menu glissent sans recalculer la mise en page ; les médaillons vivants (Juke-box, Communauté, Collections) ne réveillent plus la page quand rien ne bouge.

### 0.2.3-essai.7 · 2026-11-21

- Ouverture : « CYBER » et « PINBALL » s'écartent de part et d'autre du centre de la tornade, le P de PINBALL ne se confond plus avec ses fils verts.

### 0.2.3-essai.6 · 2026-11-21

- Les parties ne sont plus limitées par un backglass plus lent que le playfield : Cyber Pinball livre VPX 10.8.1-5436 avec le correctif de VPX qui fait suivre à chaque écran annexe sa propre fréquence (backglass à 50 ou 60 Hz, playfield à 120 Hz : la partie tourne à 120 images par seconde). Seul l'exécutable de VPX change ; ses plugins restent les mêmes.

### 0.2.3-essai.5 · 2026-11-21

- Santé de la borne et fiche technique : la fréquence d'un écran n'est signalée que si elle change quelque chose à la partie. Un fronton, un DMD ou un topper réglé sous sa fréquence possible n'est plus « À vérifier » : la fiche le mentionne sur la ligne de l'écran, « sans effet sur la bille ». Le playfield sous sa fréquence possible reste à vérifier, et un écran annexe plus lent que le playfield aussi, avec la raison : VPX 10.8.1 cale alors toute la partie sur lui (sauf avec le VPX corrigé de Cyber Pinball).
- Souris : un clic n'importe où passe l'ouverture de Cyber Pinball, comme un bouton ; il réveille aussi le mode attente, le voile de nuit et le préavis d'arrêt.
- Souris : les flèches de la roue (roues Médaillons et Minimaliste) se cliquent pour passer à la table précédente ou suivante.
- Souris : la molette fait tourner la roue de l'écran des tables, une table par cran.

### 0.2.3-essai.4 · 2026-11-21

- Échange avec l'équipe : chaque rapport (écrit, envoyé aux développeurs ou plantage automatique) ouvre un échange. La réponse de l'équipe arrive sur la borne avec une notification et dans les messages en attente, et le joueur peut y répondre ; tout reste chiffré entre la borne et l'équipe (Menu système > Aide et infos > Retours et propositions > Mes échanges avec l'équipe).
- Une réponse de l'équipe sur l'une de vos propositions publiques vous est aussi annoncée, et vous pouvez lui répondre en privé.
- Vos rapports partent désormais avec votre pseudo, pour que l'équipe sache à qui elle répond ; vous pouvez choisir de les envoyer anonymement (réglage retenu), l'équipe peut alors quand même vous répondre.

### 0.2.3-essai.3 · 2026-11-21

- Mises à jour : la borne cherche une nouvelle version toutes les 30 minutes (au lieu de 6 heures), et aussi au réveil du PC et au retour d'une partie. La pastille rouge paraît peu après une publication, sans ouvrir « Mise à jour de Cyber Pinball ».
- Écran « Mise à jour de Cyber Pinball » : quand la recherche trouve une version, son retour mène bien à l'écran d'où l'on venait (Activité récente, par exemple), et non plus à « Aide et infos ».

### 0.2.3-essai.2 · 2026-11-21

- Diagnostic d'une table : un fronton aux proportions différentes de son écran n'est plus décrit avec des « bandes noires » et un écran en partie inutilisé. Il est étiré à tout l'écran, comme pendant la partie, et le diagnostic dit de combien l'image est déformée. Le DMD et le topper, eux, gardent leurs bandes noires.

## 0.2.2

### 0.2.2-essai.40 · 2026-11-20

- Une partie calée sur un écran plus lent que le playfield (backglass à 50 ou 60 Hz pour un playfield à 120 Hz) n'est plus présentée comme « La table rame » : le diagnostic nomme l'écran qui bride la partie et dit comment monter sa fréquence. La version 10.8.1 de VPX dessine tous ses écrans au rythme du plus lent.

### 0.2.2-essai.38 · 2026-11-20

- Future Pinball : une archive qui ne contient que des bibliothèques (.fpl), comme les sons, voix et musiques d'une table livrés à part (Ghostbusters), est rangée dans le dossier Libraries du jeu. Avant, elle restait non rangée et la table tournait sans elles.

### 0.2.2-essai.37 · 2026-11-20

- Future Pinball : le PuP-Pack d'une table (tables « PinEvent », comme Retroflair BAM Edition) s'affiche enfin à sa place. PinUP Player plaçait ses fenêtres d'après son propre réglage, écrit pour une autre disposition des écrans : son fronton recouvrait 90 % de celui du jeu, décalé, et son DMD tombait hors de tout écran. Pendant la partie, Cyber Pinball pose chaque fenêtre du PuP-Pack sur l'écran de son rôle (fronton, FullDMD, topper) et passe derrière elle ; le réglage de PinUP n'est pas modifié.

### 0.2.2-essai.36 · 2026-11-20

- Fronton : sur l'écran des tables, l'image du fronton remplit tout son écran, comme pendant la partie (B2S de Visual Pinball, Pinball FX3). Une image plus étroite que l'écran (4:3 sur un écran 16:9) n'est plus entourée de bandes noires.
- Pinball FX : Cyber Pinball ne dépose plus d'image de fronton dans le dossier du mode borne du jeu (Table_<numéro>.png, PFX.png) : le fronton de la borne reste celui de Cyber Pinball, le média de la table.
- Ajout d'une table de Pinball FX ou de Pinball FX3 : l'image du catalogue de frontons de FX3 (archive.org) fait partie des choix du fronton, sans être prise d'office.
- Trouver une table en ligne : les éditions d'un jeu ont maintenant leur propre ligne dans les résultats. Chercher « Space Cadet » montre « JP's Space Cadet: Galaxy Edition » et « JP's Space Cadet: Family Edition » juste sous leur jeu, avec leur image ; un appui mène droit à ce qu'il faut pour installer cette édition. Avant, elles restaient cachées parmi les versions du jeu, et l'on pouvait installer une autre version sans le savoir.
- Le nom d'une édition seul trouve son jeu : « galaxy edition », « galaxy » ou « space cadet galaxy » trouvent JP's Space Cadet et mettent la Galaxy Edition en tête ; de même « seahawks » pour les éditions de NFL, « LE » pour celle de JP's Deadpool. Hors recherche, la carte d'un jeu nomme ses éditions.
- Installation rapide d'une table dont la base VPS ne connaît aucune ROM (beaucoup de créations originales, dont JP's Space Cadet) : elle n'est plus refusée pour « ROM introuvable ». Le script de la table dit s'il en faut une une fois installée, et « Ce qu'il manque pour jouer » s'en occupe.

### 0.2.2-essai.35 · 2026-11-20

- Pinball FX sur une borne : une seule image sur le fronton, celle choisie à l'ajout de la table, affichée par Cyber Pinball comme avant le mode borne. La fenêtre du fronton de Pinball FX est éteinte dans son mode borne : elle se posait par-dessus et montrait le chemin d'un fichier quand son image manquait (menus du jeu, table choisie dans le jeu). Le DMD du jeu garde sa place sur l'écran du DMD.

### 0.2.2-essai.34 · 2026-11-20

- Pinball FX3 : après une partie, les images de fronton de toutes les tables installées arrivent en arrière-plan (catalogue d'archive.org, une fois par démarrage, suivies dans les Téléchargements). FX3 en montre aussi d'autres que celle de la table jouée pendant ses transitions : plus de chemin de fichier affiché à la place.
- Pinball FX : quand le jeu envoie son DMD à dmdext (option « appareil externe » de son mode borne : colorisation, PuP-Packs), le DMD virtuel de dmdext est posé sur l'écran DMD de la borne pendant la partie, comme le DMD de Future Pinball. Avant, il s'ouvrait là où DmdDevice.ini le plaçait, parfois par-dessus le fronton.
- Pinball FX : dans les menus du jeu, la fenêtre du fronton montre le fronton commun de la borne (ou du noir), au lieu du chemin de l'image que le jeu cherchait. Une image déjà mise par le joueur n'est jamais remplacée.

### 0.2.2-essai.33 · 2026-11-20

- Pinball FX en mode borne, sur une borne aux boutons de joystick : les boutons agissent de nouveau en partie. Le jeu ouvre plusieurs fenêtres (table, fronton, DMD) et le clavier pouvait aller à celle du fronton ou du DMD, que la table n'écoute pas. Avant chaque appui, et deux fois par seconde, la fenêtre de la table reprend le premier plan quand une autre fenêtre du jeu l'a ; le journal nomme la fenêtre en cause.

### 0.2.2-essai.32 · 2026-11-20

- Archives RAR que le tar de Windows ne sait pas lire (RAR5 à grand dictionnaire : « Declared dictionary size is not supported », par exemple la table Ghostbusters pour Future Pinball) : Cyber Pinball les lit maintenant avec le décompresseur officiel de RARLAB (node-unrar-js, en WebAssembly, rien à installer). Avant, la table restait « Rien à installer ».
- Archive d'une table Future Pinball : une bibliothèque de script (.vbs) va dans le dossier Scripts du jeu, et les réglages de physique de BAM de la table (.xml du même nom) à côté d'elle ; ils la suivent quand elle est ajoutée au front-end.

### 0.2.2-essai.31 · 2026-11-20

- Menu système > Ma borne : la rubrique s'appelle « Réalité virtuelle et vision 3D » ; sa ligne ne montre plus l'état de la VR ni le badge BÊTA, qui se lisent en entrant, sur chaque entrée.

### 0.2.2-essai.30 · 2026-11-20

- Médias d'une table absente de VPinMediaDB (Ghostbusters Limited Edition, par exemple) : l'image du fronton (aperçu de son .directb2s le plus récent) et celle du plateau que donne la base VPS sont prévues dans « Ce qu'il faut », puis rangées à l'installation, au lieu du seul habillage dessiné. Rien n'est remplacé, la source est notée.
- « Ce qu'il faut » d'une version Future Pinball : le fronton animé (.directb2s) n'est plus dit « inconnu de VPS » ; l'écran explique qu'il sert à VPX et que Future Pinball dessine son propre fronton.

### 0.2.2-essai.29 · 2026-11-20

- Catalogue filtré « Jeux : pour Future Pinball » : la carte d'un jeu ne compte plus que ses versions Future Pinball (ni versions VPX, ni ROM) et dit la dernière d'entre elles ; sa fiche ne liste qu'elles.
- Catalogue : chaque jeu porte les étiquettes des logiciels pour lesquels il existe (VPX, FP pour Future Pinball, FX, FX3…), même sans filtre ; dans sa fiche, chaque version porte celle de son logiciel.

### 0.2.2-essai.27 · 2026-11-20

- Menu système refait pour être plus court : huit lignes au plus par écran (Borne en avait 17, Cyber Pinball 14), dans l'ordre de l'usage : Tables, Ma borne, Téléchargements, Activité récente, Communauté, Juke-box, Aide et infos, Quitter ou éteindre.
- Ma borne regroupe ce qui dépend de la borne : Configuration de la borne, VPX, DMD et LED, VR et vision 3D, Télécommande du téléphone, Démarrage et accès, Santé et sauvegardes.
- La Configuration de la borne tient en six lignes : Boutons, Écrans, Son, Langue / Language, Configurations de la borne, Assistant complet.
- La Communauté du Menu système est désormais le même écran que le médaillon de la roue, avec Mon profil (niveau, badges, historique, pseudo, avatar, pays, confidentialité, compte) et les réglages de la communauté réunis.
- Aide et infos réunit Commandes de la borne, Nouveautés, Mise à jour, Retours et propositions, Nous suivre, Conditions d'utilisation et Crédits (l'ancienne « La communauté »).
- Quitter ou éteindre réunit le bureau Windows, quitter ou redémarrer Cyber Pinball, la veille, le redémarrage et l'extinction de la borne.
- Le Menu système s'ouvre sur la dernière rubrique choisie à sa racine, même après un redémarrage.
- Les Collections et la Migration passent dans Tables ; les réglages du Juke-box s'ouvrent depuis son écran.

### 0.2.2-essai.26 · 2026-11-20

- Partie de Future Pinball, Pinball FX ou Pinball FX3 : l'image du chargement ne reste plus devant le fronton du jeu. Au passage du jeu en plein écran, Windows déplace des écrans ; décalée de quelques pixels, la fenêtre du front-end n'était plus reconnue comme cachant le jeu et restait devant toute la partie. Elle passe maintenant derrière dès qu'elle couvre la moitié de l'écran que le jeu occupe.

### 0.2.2-essai.25 · 2026-11-20

- Pinball FX3 : avant chaque partie, la table reçoit son image de fronton si elle n'en a pas : son fronton dans Cyber Pinball, sinon celui du catalogue d'archive.org (avec l'image de l'accueil du jeu). La fenêtre du fronton de FX3 montre alors l'image de la table, au lieu du chemin du fichier qu'il cherchait. Une image déjà là n'est jamais remplacée. Une table sans fronton dans Cyber Pinball prend cette image, et la roue la montre.
- Pinball FX et FX3 : une image rangée à côté d'une table, en largeur, compte comme son fronton (c'est là que FX3 l'affiche), et non plus comme une image du plateau.

### 0.2.2-essai.24 · 2026-11-20

- Ajout d'une table de Pinball FX ou de Pinball FX3 : un média qui a plusieurs choix le dit sur sa carte, et Start les montre tous (chaque version de VPinMediaDB, image ou vidéo, l'image du dossier du jeu, la capture de VPS, chaque fiche de VPForums ou de VPUniverse). Celui que vous prenez remplace celui proposé, et c'est lui qui arrive après l'ajout. « Laisser ce média » l'écarte.
- Après « Ajouter au front-end », les médias de la table s'ouvrent aussitôt, comme pour une table VPX : on y voit chaque média arriver, et chacun se remplace (VPinMediaDB, sites, web, fichier de ce PC), se règle et s'enregistre là. Avant, l'ajout revenait à la liste sans rien montrer de ce qui était rangé.
- Vignettes de VPinMediaDB : elles s'affichent toutes, même quand l'écran se redessine pendant leur arrivée. Avant, certaines restaient des cases grises (liste des tables de Pinball FX notamment).
- Pinball FX : avant chaque partie, Cyber Pinball dépose l'image de fronton qu'il a pour la table dans le dossier du mode borne du jeu (PinballFX\Mods\Cabinet), sous le nom que le jeu attend (Table_ suivi du numéro de la table), convertie en PNG au besoin. En mode borne, la fenêtre du fronton du jeu montre alors l'image de la table. Une image déjà là, mise par le joueur ou venue d'un pack, n'est jamais remplacée ; rien n'est déposé pour une vidéo de fronton.
- Pinball FX : avant chaque partie, Cyber Pinball active aussi le mode borne du jeu et pose ses fenêtres du DMD et du fronton sur les écrans de la borne, d'après sa propre configuration des écrans (sur un FullDMD, le DMD prend la bande centrale, comme celui de Visual Pinball). Rien à régler dans le menu « Cabinet Support » du jeu. Seules l'activation, les positions et les tailles sont écrites dans son fichier de réglages ; le reste (DMD externe, marges, taille des points) est laissé tel quel.
- Pinball FX3 : nouvelle entrée « Télécharger les frontons des tables » dans l'écran des tables de Pinball FX3. En mode borne, avec le repositionnement du fronton activé, le jeu affiche sur l'écran du fronton une image rangée à côté du fichier de chaque table ; sans elle, il n'y écrit que le chemin cherché. Cyber Pinball télécharge ces images depuis le catalogue « FX3 Backglass art » d'archive.org (images faites par des joueurs, dont celle de l'écran d'accueil du jeu), vérifie chacune, et les dépose sous le nom attendu par le jeu, avec ou sans Steam. Une image déjà là n'est jamais remplacée, et un téléchargement interrompu reprend où il s'était arrêté. Cyber Pinball reprend aussi ces images comme médias de fronton de ses propres écrans.
- Médias des sites (VPForums, VPUniverse) : quand une fiche ne se télécharge pas d'elle-même (page d'attente, clic demandé, vérification), sa page reste affichée et ce que vous y téléchargez est rangé dans le média de la table. Avant, le fichier arrivait dans les téléchargements généraux et la table restait sans lui, par exemple le fronton d'une table de Pinball FX3 choisi à l'ajout.

### 0.2.2-essai.23 · 2026-11-20

- Future Pinball : secouer la borne agit enfin sur la bille. Le jeu ne lit pas l'accéléromètre d'un Pinscape (son réglage de manette ne marche que sous un Windows en anglais) ; Cyber Pinball suit l'accéléromètre relevé à l'étape « Tilt » et frappe au jeu sa touche de secousse du bon côté à chaque à-coup.

### 0.2.2-essai.22 · 2026-11-20

- Les fonctions réservées au développement (VPX d'essai) ne s'ouvrent plus que sur une machine qui a sa clé développeur, signée par la clé de publication de Cyber Pinball et liée à cette machine : impossible à fabriquer ou à recopier sur un autre PC, même en lançant Cyber Pinball depuis ses sources.

### 0.2.2-essai.21 · 2026-11-20

- « Nous suivre » : la page Facebook (francophone ou anglophone selon la langue de l'interface), les tutoriels vidéo sur YouTube et GitHub, en une liste. Le QR code de la ligne choisie s'ouvre sur le téléphone, Start ouvre la page dans le navigateur intégré. Une ligne discrète y mène depuis Retours et propositions, après l'envoi d'un retour ou d'un rapport, et depuis le diagnostic d'une table.
- Télécommande : « Nous suivre » dans le menu ⋮ du téléphone, avec des liens qui s'ouvrent directement sur le téléphone, sans QR code.
- Assistant : la question « Quitter sans enregistrer ? » montre aussi le QR code des tutoriels vidéo, pas à pas.

### 0.2.2-essai.20 · 2026-11-20

- Préparation de VPX 10.9 : Cyber Pinball sait décrire la prochaine version de VPX à côté de la sienne (réglages, plugins renommés, écrans nommés avec leur position), et la faire essayer sur une borne de développement sans réinstaller ni toucher aux réglages de VPX 10.8.1. Les scores faits avec cette version d'essai restent sur la borne.

### 0.2.2-essai.19 · 2026-11-20

- Future Pinball : la partie garde l'orientation du playfield de la session ; lancée sur celle de Windows (préversion précédente), la table s'affichait à l'envers.
- Future Pinball : le DMD recopié par dmdext est posé par Cyber Pinball sur l'écran DMD tel qu'il est pendant la partie. Le plein écran du jeu fait déplacer des écrans par Windows, et la place écrite dans DmdDevice.ini tombait hors de tout écran. Un DMD que le joueur a déjà placé sur l'écran DMD reste où il est.
- Catalogue : filtre « Jeux : pour Future Pinball », qui ne montre que les jeux ayant une version Future Pinball, ces versions en tête et conseillées. L'écran « Tables de Future Pinball » a son entrée « Trouver une table en ligne », qui ouvre le catalogue ainsi filtré.

### 0.2.2-essai.18 · 2026-11-20

- Future Pinball : quand dmdext est installé avec le jeu et réglé (son DmdDevice.ini à côté de lui), le DMD que le jeu dessine dans son fronton est recopié sur l'écran DMD de la borne pendant la partie, comme avec PinUP Popper ; dmdext est fermé à la fin.

### 0.2.2-essai.17 · 2026-11-20

- Future Pinball : les boutons d'une borne au Pinscape (ou à un encodeur en mode manette) répondent enfin en partie. Le jeu ne lit que le clavier ; Cyber Pinball lui rend chaque bouton sous la touche réglée dans ses préférences (flippers, lanceur, Start, crédit, secousses, MagnaSave), Exit quitte la table.
- Future Pinball : comme Pinball FX3, la partie démarre sur l'orientation de Windows du playfield. Son plein écran remettait l'écran à 0° en pleine partie, ce qui décalait aussi le fronton et le DMD.

### 0.2.2-essai.16 · 2026-11-20

- Catalogue : les versions Future Pinball de la base VPS (plus de 500, sur Pinball Nirvana, VPUniverse et VPForums) sont proposées à côté des versions VPX, marquées comme telles ; un jeu qui n'existe qu'en Future Pinball y est aussi. Pour une telle version, il ne faut que la table : ni fronton, ni ROM.
- Une archive de table Future Pinball reçue (catalogue ou Téléchargements) est rangée dans le jeu : le .fpt dans Tables, les bibliothèques (.fpl) dans Libraries, la musique, les scripts et les réglages de BAM à leur place, sans rien écraser ; la table arrive sur la roue avec le nom du jeu choisi et sa version notée. Avant, elle restait « non rangée », ou ses fichiers allaient dans le dossier d'une table VPX du même jeu.

### 0.2.2-essai.15 · 2026-11-20

- Future Pinball : quand BAM est installé (dossier BAM du jeu avec FPLoader.exe), la partie passe par lui, comme avec les autres front-ends ; les tables récentes (physique FizX) se jouent enfin comme prévu. La fiche de la table dit si BAM est là.
- Future Pinball par BAM : le jeu est reconnu même si FPLoader le lance à part, un Future Pinball déjà ouvert n'est pas pris pour la partie, et FPLoader est refermé à la fin.

### 0.2.2-essai.14 · 2026-11-20

- Messages entre amis et groupes : choisir un message puis répondre (d'une phrase prête ou au clavier) le cite. La citation, avec son auteur et ses deux premières lignes, s'affiche au-dessus de la réponse, au front-end comme au téléphone ; aux flippers ou à la souris, la choisir ramène au message cité. Un message cité puis supprimé garde son extrait, avec la mention « message supprimé ».
- Groupes : « Mentionner un membre… » choisit un membre dans la liste et écrit « @pseudo » ; un « @pseudo » tapé au clavier ou au téléphone compte aussi. La personne mentionnée reçoit une notification à part (« Bruno vous a mentionné dans … »), même si le groupe est en sourdine, et la mention est mise en évidence dans la bulle, plus fortement quand c'est vous.
- Une borne qui n'est pas encore à jour reçoit toujours ces messages et en affiche le texte.

### 0.2.2-essai.13 · 2026-11-20

- Son de la borne : une prise n'est plus dite "branchée" que si elle sait détecter un câble (Windows le dit prise par prise). Une carte dont les prises ne détectent rien reste proposée en SSF, mais "à vérifier par le son", après les propositions en stéréo.
- Son de la borne : un câble est détecté dans la prise des exciters mais rien n'a vibré pendant la vérification : le récapitulatif conseille de regarder l'ampli des exciters (allumé, volume), au lieu d'évoquer une carte à trois prises.

### 0.2.2-essai.12 · 2026-11-20

- Pinball FX3 : depuis la version 0.2.2-essai.10, le jeu démarre sur l'écran du playfield tel que Windows l'oriente. Sur une borne où Cyber Pinball tourne cet écran pour Visual Pinball, l'orientation réglée auparavant dans le mode borne de FX3 donne une image à l'envers. Avant la prochaine partie de FX3, Cyber Pinball le dit une fois, avec l'ancienne et la nouvelle valeur à saisir (par exemple « passez Orientation de 270° à 90° ») ; Start ouvre le jeu pour la changer, Exit revient au front-end. Le message ne paraît que si FX3 a déjà été lancé par Cyber Pinball sur cette borne et si la valeur change vraiment.

### 0.2.2-essai.11 · 2026-11-20

- Reprise des médias de PinUP Popper ou PinballX : la base du menu d'origine relie maintenant chaque jeu à son fichier .vpx. Les médias d'une table reprise sous un autre nom ("AC-DC Premium" pour "AC-DC LUCI Premium (Stern 2013).vpx") trouvent leur table.
- Reprise des médias : un jeu dont la table est dans l'installation mais pas encore dans Cyber Pinball est signalé comme tel, et "Reprendre aussi ces tables" ouvre "Depuis une autre installation..." avec ces tables déjà cochées, pour les ajouter avec leur VPX et leurs médias.

### 0.2.2-essai.10 · 2026-11-20

- Pinball FX3 démarre désormais sur l'écran du playfield tel que Windows l'oriente, comme avec un autre front-end. Pendant sa session, Cyber Pinball tourne cet écran pour Visual Pinball (par exemple à 180°) ; FX3 démarrait donc sur un playfield retourné, et les réglages de son mode borne (orientation, positions de l'afficheur et du fronton), saisis à la main dans le jeu, ne valaient plus d'un front-end à l'autre. L'orientation de Windows revient juste avant le lancement de FX3, ne bouge plus pendant la partie, et celle de Visual Pinball reprend au retour au menu.
- Pinball FX3 sur une borne au clavier (encodeur clavier, clavier) : les flippers parcourent maintenant les menus du jeu, comme sur une borne à joystick. Leur touche arrivait seule au jeu, bonne en partie mais sans effet dans les menus, qui se déplacent aux flèches gauche et droite. Pendant la partie, Cyber Pinball lit ces touches et envoie en plus la flèche de leur côté, sans rien retarder aux flippers.

### 0.2.2-essai.9 · 2026-11-20

- Tables de Pinball FX3 : les tables propres à Zen (Aliens, Archer, American Dad, Portal, The Walking Dead…) sont reliées à leur jeu de la base VPS. Elles ont désormais leur vignette et leurs médias, y compris celles déjà ajoutées (« Chercher les médias manquants »). Une table de Pinball FX ou FX3 que le catalogue ne relie pas est reconnue à son titre exact.
- Une image rangée à côté d'une table dans le dossier du jeu (« Archer.png » à côté de « Archer.pxp ») sert de vignette dans la liste, et elle est rangée avec la table à son ajout : comme logo si elle est à peu près carrée, sinon comme image de la table.

### 0.2.2-essai.8 · 2026-11-20

- Son de la borne : l'étape propose d'abord des configurations, d'après ce que la borne détecte (prises branchées sur la carte son de la carte mère, haut-parleurs des écrans, ampli HDMI, réglages déjà enregistrés), la plus probable en tête, avec un schéma de la borne qui montre où chaque son doit jouer. Essayer une configuration la vérifie paire par paire ("l'entendez-vous là ?") ; une carte réglée en stéréo passe d'abord par le panneau Son de Windows. "Régler pas à pas" reste le dernier choix.
- Son de la borne : les prises ne sont lues que sur une carte de la carte mère, qui les décrit ; une carte USB ou une sortie HDMI est vérifiée par le son, jamais par une couleur de prise supposée.

### 0.2.2-essai.7 · 2026-11-20

- Ajouter une table : un dossier de Pinball FX3 choisi par « Choisir un dossier… » (ou glissé sur la fenêtre) n'aboutit plus à « Rien à installer ». Il est reconnu, gardé comme dossier du jeu, et l'écran « Tables de Pinball FX3 » s'ouvre avec ses tables. Le reste de la sélection suit l'ajout habituel.

### 0.2.2-essai.6 · 2026-11-20

- Mises à jour sur une connexion lente : la borne trouve désormais ses mises à jour même à faible débit. La recherche ne s'arrête plus au bout de 20 secondes de transfert, mais seulement quand le site ne répond plus du tout pendant 20 secondes ; une coupure passagère est réessayée deux fois, avec une attente croissante, et la liste des publications lue est trois fois plus légère. Même correction pour la base des tables (VPS), l'index des médias, les règles des tables et les fiches des sites de téléchargement.

### 0.2.2-essai.5 · 2026-11-20

- Son de la borne : quand une carte son (ou un ampli branché en HDMI) est réglée en stéréo dans Windows, l'assistant demande s'il y a des exciters ou des haut-parleurs sur le plateau (SSF, surround). Sur un oui, il ouvre le panneau Son de Windows, explique le réglage en 5.1 ou 7.1 et lance le test des haut-parleurs dès que la carte l'annonce. Auparavant, le SSF n'était jamais proposé sur une carte laissée en stéréo, sans un mot.
- Son de la borne : deux exciters seulement sont reconnus. Le SSF en 5.1 leur envoie tout le son du plateau, et l'assistant conseille ce réglage plutôt que le 7.1, où une part de chaque son partait vers une prise muette. Le récapitulatif ne présente plus le SSF en 5.1 comme une erreur.
- Son de la borne : rien entendu sur l'arrière ni sur les côtés d'une carte de carte mère : l'assistant explique le cas des cartes à trois prises (prise à réaffecter dans la console audio du fabricant, ou prise casque en façade).
- Menu système > Ma borne > Configuration de la borne : l'entrée "Son de la borne" mentionne désormais le SSF et les exciters.

### 0.2.2-essai.4 · 2026-11-20

- Mon compte : la vérification du code de récupération ne propose plus que ses trois premiers mots, mélangés, à remettre dans l'ordre aux flippers (plus de mots pièges en plus).

### 0.2.2-essai.3 · 2026-11-20

- Publication : la date de sortie et celle de la révision des manuels sont prises à l'heure du poste, et non plus en UTC : une version publiée juste après minuit n'est plus datée de la veille.

### 0.2.2-essai.2 · 2026-11-20

- Pinball FX3 depuis un dossier du jeu choisi à la main : Menu système > Tables > Ajouter une table > « Tables de Pinball FX3 » > « Choisir le dossier du jeu… », pour des tables rangées hors de la bibliothèque de Steam. Le dossier est vérifié (« Pinball FX Classic.exe » ou « Pinball FX3.exe », tables dans data\steam), gardé, et les tables de l'écran viennent de lui ; « Oublier ce dossier » revient à Steam.
- Avec un dossier choisi, les parties se lancent par l'exécutable du jeu (`-offline`, `-class` pour Williams et Bally, `-table_<nom>`), sans passer par Steam. Cyber Pinball n'écrit rien dans le dossier du jeu : si le jeu exige Steam, c'est lui qui refuse de s'ouvrir, et le message le dit aussitôt. Le dossier de Steam choisi à la main passe toujours par Steam ; sans dossier choisi, rien ne change.
- « Tables de Pinball FX3 » s'ouvre aussi quand le jeu n'est pas trouvé : l'installer avec Steam, ou choisir son dossier. L'écran dit où est le jeu (Steam ou dossier choisi) et pourquoi un dossier choisi n'est plus utilisé (disque débranché, exécutable absent).

### 0.2.2-essai.1 · 2026-11-20

- Mon compte : le code de récupération se vérifie aux flippers, sans clavier. Parmi six mots proposés, on choisit les trois premiers du code dans l'ordre ; chaque mot choisi prend son numéro dans sa case (le mot sous le curseur montre d'avance le numéro qu'il prendrait), le dernier se rechoisit pour l'enlever, et l'écran propose « Recommencer » ou « Quitter ».

## 0.2.1

- Ajouter une table : l'entrée « Depuis une autre installation… » porte le badge « BÊTA », comme la reprise sans duplication qu'elle propose.
- Fiche d'une table, section Fichiers : un script adapté pour le fronton B2S ou pour le dossier du DMD dit maintenant ce qui a été changé, au lieu de « adapté par Cyber Pinball : » suivi de rien.

### 0.2.1-essai.40 · 2026-11-19

- Pinball FX3 sur une borne dont les boutons sont ceux d'un joystick (Pinscape, encodeur en mode manette) : les flippers parcourent maintenant les menus du jeu. Ces menus se déplacent aux flèches gauche et droite, que les flippers n'envoyaient pas ; chaque flipper envoie désormais aussi la flèche de son côté. On peut ainsi atteindre l'icône de borne et activer le mode borne sans clavier. En partie, les flippers lèvent toujours les batteurs.
- Jeux de Zen : à la fin de chaque partie, le journal compte les appuis de bouton envoyés au jeu et ceux gardés parce que le jeu n'était pas au premier plan.

### 0.2.1-essai.38 · 2026-11-19

- Assistant de configuration, boutons : un MagnaSave (ou tout autre bouton) choisi pour l'aide-mémoire, les réglages de VPX, le bureau Windows ou « Quitter sans enregistrer » garde sa touche dans le jeu. Sur une carte en mode clavier comme la CSD PinOne, le MagnaSave mis sur un de ces boutons du menu se retrouvait sans touche aux boutons du jeu, sa ligne vide, et ne faisait plus rien en partie.
- Relevé des boutons : un bouton qui perd sa touche parce qu'un autre l'a prise le dit sur sa propre ligne, en orange (« reprise par Extra Ball »), jusqu'à ce qu'il soit relevé de nouveau ; plus aucune ligne n'est vide.
- Relevé des boutons : un bouton envoyé par AltGr (Alt droit sur un clavier européen) n'est plus relevé deux fois ; Windows le fait précéder d'un Ctrl gauche que l'assistant prenait pour un bouton de plus.
- Journal : chaque bouton relevé, passé ou refusé, et les touches validées à la fin de chaque relevé, y sont écrits ; un rapport aux développeurs suffit pour voir ce qui s'est passé.

### 0.2.1-essai.37 · 2026-11-19

- Un jeu qui change la définition d'un écran pendant la partie (Pinball FX3 en plein écran 1080p sur un playfield 4K, par exemple) ne déplace plus les écrans du front-end : chaque fenêtre suit l'écran de son rôle, au lieu de montrer le plateau tourné sur l'écran du DMD et la carte du DMD sur le fronton. Une fenêtre trouvée sur l'écran d'un autre rôle est notée dans le journal et reposée.
- Pinball FX, Pinball FX3 et Future Pinball : le front-end relève les écrans où le jeu dessine lui-même (mode borne, fenêtres annexes), d'après les seules fenêtres du jeu ; il leur laisse la place et ne les cache plus. Les autres écrans montrent leur média selon « Médias pendant la partie ».

### 0.2.1-essai.36 · 2026-11-19

- Pinball FX3 : quand le jeu n'a encore jamais été ouvert sur le PC, Cyber Pinball le dit avant de lancer la table : son mode borne n'y est pas activé et le jeu s'ouvrirait sur son écran d'accueil, en paysage. Le message explique quoi faire dans le jeu (icône de borne à côté du profil, « Activer », rotation, fronton et DMD) ; Start ouvre le jeu quand même pour le régler, Exit revient au front-end. Ces réglages sont chiffrés par le jeu : Cyber Pinball ne peut pas les écrire à sa place, comme il le fait pour Pinball FX.
- Pinball FX3 : seules Fish Tales et Sorcerer's Lair sont gratuites ; pour une autre table, les messages rappellent qu'elle doit être achetée sur le compte Steam. Pour ces deux tables, le message d'une partie trop courte ne soupçonne plus un achat manquant.

### 0.2.1-essai.35 · 2026-11-19

- Passage de niveau : la musique de la table sur la roue se tait pendant l'animation du badge ou du niveau, puis reprend où elle en était ; le passage de niveau a maintenant sa vraie fanfare (4 s) au lieu de deux notes de cloche presque inaudibles.

### 0.2.1-essai.34 · 2026-11-19

- Pinball FX et Pinball FX3 sur une borne aux boutons de joystick : chaque bouton envoie maintenant la touche que le jeu attend, d'après son écran Contrôles > Clavier, et non plus celle des encodeurs de VPX. Flippers sur Maj gauche et droite, lanceur et Start sur Entrée (lancer, valider), Exit et Pause sur Échap (retour, pause), MagnaSave sur les flèches haut et bas (fenêtres des menus), tremblements sur Alt gauche, Alt droite et Espace. Dans les menus du jeu : flippers pour la barre du haut, MagnaSave pour les fenêtres qu'elle ouvre.

### 0.2.1-essai.33 · 2026-11-19

- Accéléromètre sans lanceur analogique : avec un lanceur à bouton, ou un lanceur branché sur une autre carte que le KL25Z, les secousses du Pinscape sont maintenant proposées d'office à l'étape « Tilt » de la configuration de la borne. Une nouvelle ligne « Accéléromètre » y choisit la carte, ou « Aucun ».
- « Pas de lanceur analogique » n'éteint plus l'accéléromètre : avant, ce choix coupait aussi les secousses dans VPX, et le balancier de l'essai restait immobile.

### 0.2.1-essai.32 · 2026-11-19

- « Touches par défaut des encodeurs » (Menu système > Borne > Configuration de la borne, et réglages de VPX) ne remplace plus les boutons d'une seule pression. Sur une borne aux boutons de joystick (Pinscape, encodeur en mode manette), elle reste visible mais grisée : des touches de clavier ne peuvent pas remplacer ces boutons, et plus aucun ne répondrait. L'écran qu'elle ouvre dit pourquoi et propose de refaire l'étape « Boutons ». Sur une borne au clavier, elle dit d'abord ce qui va changer, « Annuler » présélectionné, et « Remplacer » se choisit exprès. Le relevé remplacé est toujours gardé : « Rétablir les boutons d'avant » le remet. Chaque remise et chaque rétablissement sont notés au journal.

### 0.2.1-essai.31 · 2026-11-19

- Cyber Pinball ne se fait plus prendre pour un cheval de Troie par les antivirus qui surveillent le comportement des programmes (Kaspersky l'avait mis en quarantaine au démarrage). Ses scripts PowerShell passent désormais par des fichiers lisibles, jamais encodés, sans contourner la politique d'exécution de Windows, et la fiche technique ne relève plus la liste des antivirus du poste.
- La réparation automatique du pare-feu lance maintenant un script lisible, rangé dans un dossier de ProgramData que seuls les administrateurs peuvent modifier. Sur un poste où elle était déjà autorisée, Windows redemandera l'autorisation une seule fois, la prochaine fois qu'une règle du pare-feu sera à reposer.

### 0.2.1-essai.30 · 2026-11-19

- Pinball FX et Pinball FX3 sur une borne aux boutons de joystick (Pinscape, encodeur en mode manette) : chaque bouton envoie au jeu la touche qu'un encodeur clavier envoie pour son rôle en jeu, la même que dans VPX (flippers sur Maj, MagnaSave sur Ctrl, Start sur 1, lanceur sur Entrée, Exit sur Échap, crédit sur 5…). La borne se pilote comme une borne à encodeur clavier, en partie comme dans les menus du jeu : flippers dans la barre du haut, MagnaSave dans les fenêtres qu'elle ouvre. Les boutons de volume restent à Cyber Pinball.

### 0.2.1-essai.29 · 2026-11-19

- Quand un certificat de signature est configuré, la fabrication signe aussi les binaires que Cyber Pinball livre lui-même (plugins de VPX, couche OpenXR, compagnon du casque, serveur du DMD), et plus seulement l'exécutable et les installeurs : un binaire non signé suffit à faire bloquer l'application par certains antivirus.

### 0.2.1-essai.28 · 2026-11-19

- Pinball FX et Pinball FX3 sur une borne aux boutons de joystick : dans les menus du jeu, les boutons de l'interface de la borne font la même chose que dans la roue (Précédent et Suivant sur les flèches gauche et droite, Valider sur Entrée, Retour sur Échap), en plus de leur rôle en partie. Un MagnaSave qui sert à Valider ou Retour dans Cyber Pinball sert aussi à Valider ou Retour dans Pinball FX, qui n'a pas de commande MagnaSave ; les MagnaSave n'envoient plus les flèches haut et bas.

### 0.2.1-essai.27 · 2026-11-19

- Les groupes, les salons et les messages privés s'ouvrent sur les derniers messages, en bas, à la borne comme au téléphone : un groupe s'ouvrait sur sa table de la semaine, et au téléphone un fil repris après un autre onglet revenait au plus ancien.

### 0.2.1-essai.26 · 2026-11-19

- Pinball FX sur une borne : avant chaque partie, Cyber Pinball règle la rotation forcée de l'image du jeu dans le même sens que ses propres écrans du playfield (Options > Vidéo du jeu, fichier `LocalSettings.cfg`). La table est face au joueur au lieu de rester en paysage. Un PC dont l'écran est droit garde son réglage.
- Pinball FX et Pinball FX3 sur une borne dont les boutons sont des boutons de joystick (Pinscape, encodeur en mode manette) : ces jeux ne lisent pas un joystick, seulement le clavier et les manettes Xbox. Pendant la partie, Cyber Pinball leur rend les boutons sous forme de touches du clavier : flippers sur Maj gauche et droite (et flèches gauche et droite pour les menus), Start et lanceur sur Entrée, Exit sur Échap, MagnaSave sur les flèches haut et bas, tremblements sur Alt gauche, Alt droit et Espace. Rien à installer (x360ce, JoyToKey).

### 0.2.1-essai.25 · 2026-11-19

- DMD réel : un PIN2DMD s'allume enfin, en partie comme dans le front-end. Le module DMD de VPX 10.8.1 ne sait pas le piloter (sa prise en charge n'y a pas été compilée) ; le serveur du DMD de Cyber Pinball le pilote donc lui-même, au format d'images qu'emploient les autres front-ends (ordre des couleurs lu dans la carte), et VPX lui envoie ses images pendant les parties.
- DMD réel : le serveur du DMD reçoit enfin les images, pour tous les modèles (ZeDMD compris). Celui du module DMD de VPX coupait chaque connexion sous Windows et tournait à vide en remplissant le journal ; Cyber Pinball a désormais le sien.
- DMD réel : pour un PIN2DMD, le serveur du DMD tourne même avec « Image du front-end : non » ; le PIN2DMD reste alors noir entre les parties.
- DMD réel : le journal dit pourquoi un PIN2DMD ne s'ouvre pas (carte absente, ouverture refusée, interface prise, nom inconnu), avec le code de libusb.

### 0.2.1-essai.24 · 2026-11-19

- Mettre à la corbeille la table affichée sur la roue ne bute plus sur « opération refusée » : Cyber Pinball ne garde plus ses vidéos ouvertes pendant qu'elles tournent, et Windows laisse déplacer son dossier.

### 0.2.1-essai.23 · 2026-11-19

- Assistant de configuration, relevé des boutons : chaque écran dit en clair comment passer un bouton que la borne n'a pas, revenir en arrière, finir l'étape et corriger une erreur. Deux nouvelles actions à la souris : « Passer ce bouton » (boutons facultatifs) et « Terminer le relevé » (dès les boutons obligatoires relevés, les autres gardent leur touche actuelle). « Touches par défaut » s'appelle maintenant « Touches par défaut des encodeurs » pour les boutons du jeu.
- Assistant de configuration : une frise des étapes en haut de chaque écran, une pastille numérotée par étape ; celle en cours porte son nom et où l'on en est (« Boutons de l'interface · Bouton 1 sur 4 », « Écrans · Rôle 2 sur 4 », « Son · Sortie 1 sur 3 »), à la place de la ligne qui le disait au milieu de l'écran.
- Assistant de configuration au clavier et à la souris : chaque étape (lanceur, tilt, écrans et rôles, orientation, diagonale, son, haut-parleurs, récapitulatif, fin) a ses boutons à l'écran, cliquables, avec sous chacun les touches qui font la même chose (flèches, Entrée, Échap, Retour arrière, ou les boutons de la borne). Toute la première configuration se fait depuis un PC, en bureau à distance compris ; seul le relevé des boutons demande d'appuyer sur les vrais boutons de la borne.

### 0.2.1-essai.22 · 2026-11-19

- Juke-box : le correctif des morceaux locaux qui s'arrêtaient toutes les quelques secondes marche maintenant dans l'application installée. Le lecteur à part n'était pas livré avec elle, et le Juke-box retombait sur l'ancienne lecture.

### 0.2.1-essai.21 · 2026-11-19

- Page du projet sur GitHub : elle dit dès le début que Cyber Pinball s'installe à côté de PinUP Popper, PinballX ou PinballY sans toucher à leur installation, et qu'il reprend leurs tables sans les dupliquer quand elles sont sur le même disque.
- Pour les développeurs : un guide en anglais (CONTRIBUTING.md) explique l'organisation du code, la compilation, les tests et la façon de proposer un changement ; les commentaires des principaux modules du cœur sont désormais en anglais.

### 0.2.1-essai.20 · 2026-11-19

- Une table enregistrée par un VPX plus récent que celui qui la joue (une préversion 10.9 et le VPX 10.8.1 de Cyber Pinball) est repérée : le Diagnostic et la Santé de la borne la signalent, l'installation le dit, et la partie est refusée avec une explication au lieu d'échouer. Si un autre VPX assez récent est déjà dans Menu système > Borne > Autres versions de VPX, le Diagnostic propose « La jouer avec » lui, et l'installation le choisit d'office ; sinon, Cyber Pinball dit où l'ajouter.
- Le script d'une telle table est lu directement dans le fichier, sans lancer un VPX qui ne sait pas l'ouvrir et resterait bloqué sur sa fenêtre d'erreur.
- Une préversion 10.9 ajoutée aux autres versions de VPX est nommée avec sa révision (« VPX 10.8.1.6012 »), pour ne plus la confondre avec la 10.8.1.

### 0.2.1-essai.19 · 2026-11-19

- Tables de Future Pinball (bêta, premier niveau, sans BAM) : Menu système > Tables > Ajouter une table > « Tables de Future Pinball ». Cyber Pinball trouve le jeu aux emplacements habituels (`C:\Games\Future Pinball`, racine et Program Files de C:, D: et E:), ou dans le dossier qu'on lui montre (gardé dans `future-pinball.json`), et liste les `.fpt` de son dossier Tables ; Start ajoute une table : son dossier « Titre (Fabricant Année) », le `.fpt` lié (même disque, aucune place en plus) ou copié, son nom tiré de la base VPS (format « FP »), sinon du fichier, puis ses médias du front-end. Un `.fpt` choisi par « Choisir des fichiers… » ou glissé sur la fenêtre passe par le même ajout.
- Partie d'une table de Future Pinball : `"Future Pinball.exe" /open "<table>.fpt" /play /exit`, lancée depuis le dossier du jeu, avec la même partie que Pinball FX (chargement, barres des tâches, autres front-ends ouverts, appui long sur Exit, statistiques, retour à la roue). Le jeu est reconnu à la fenêtre de son propre processus ; ouvert en fenêtre ailleurs, il est posé sur le playfield, le plein écran reste où le jeu l'a mis. Fermé sans ouvrir la table : l'échec est dit aussitôt.
- Fiche d'une table de Future Pinball : ce qui est propre à VPX (diagnostic, ROM, PuP-Pack, réglages, DMD sur la roue, parties entre amis, scores) reste grisé avec sa raison ; la section Fichiers dit le `.fpt`, le jeu trouvé et que BAM n'est pas encore pris en charge. Le diagnostic ne lit plus que les tables VPX : jamais de « ROM absente » sur une table d'un autre logiciel.

### 0.2.1-essai.18 · 2026-11-19

- Retours et propositions : chaque proposition se lit dans votre langue. Le service traduit d'office le titre, la description et la réponse de l'équipe dans toutes les langues de Cyber Pinball, dès la publication, y compris les propositions déjà publiées ; une mention discrète signale un texte traduit, et « Voir l'original » sur la fiche montre ce que l'auteur a écrit.
- Retours et propositions : « Déjà proposé ? Votez plutôt » retrouve aussi les idées écrites dans une autre langue, et le filtre de mots s'applique aux textes traduits.

### 0.2.1-essai.17 · 2026-11-19

- Juke-box : les vidéos et les sons lus depuis le disque ne s'arrêtent plus toutes les quelques secondes. Une vidéo lourde (4K, son et image rangés loin l'un de l'autre dans le fichier) pouvait se figer, son compris, dès que le front-end était occupé ; ses fichiers sont maintenant lus par un processus à part.
- Juke-box : chaque coupure de la lecture d'un morceau local est notée au journal, avec sa cause (attente de données, image figée, son figé) et ce qui était chargé d'avance.

### 0.2.1-essai.16 · 2026-11-19

- Mettre une table à la corbeille pendant qu'un de ses fichiers est ouvert ailleurs : l'écran dit maintenant quel fichier est tenu et, quand Windows le sait, par quel programme, au lieu d'échouer sans rien dire à chaque appui. Toute action du front-end qui échoue est rattrapée et expliquée de la même façon.
- Tables dont le script envoie au fronton B2S un texte en clair là où VPX attend un nombre : la copie corrigée du script est jouée dès la première partie, sans attendre que VPX ait écrit son refus.
- Dossier du DMD rangé par erreur dans le dossier d'une autre table, qui ne le charge pas : le diagnostic le remet à sa table (au lieu d'en faire une copie), et le dit.
- Images du DMD qui ne se chargent pas : le diagnostic distingue une image absente d'une image présente mais illisible.

### 0.2.1-essai.15 · 2026-11-19

- Reprendre les tables d'une autre installation (PinUP Popper, PinballX, PinballY, VPX seul) ne duplique plus leurs gros fichiers quand elle est sur le même disque que Cyber Pinball : tables, frontons, vidéos, images et sons des PuP-Packs, ROM et musique deviennent des liens physiques NTFS, sans aucune place en plus, et l'installation d'origine reste telle quelle. Seuls les petits fichiers que VPX, PinMAME ou le PuP-Pack peuvent réécrire (.pup, .ini, .cfg, scripts...) sont copiés. Le plan d'ajout dit ce qui sera lié et ce qui sera copié, avec la place nécessaire.
- Installation d'origine sur un autre disque que Cyber Pinball : l'écran de reprise et le plan d'ajout le disent, avec la place que prendra la copie, et expliquent qu'installer Cyber Pinball sur le même disque évite toute duplication. La copie reste possible.
- Aucune écriture de Cyber Pinball ne peut modifier un fichier partagé avec une autre installation : avant d'écrire dans un fichier lié (option d'un PuP-Pack, fronton tiré du .directb2s, remplacement...), son lien est coupé, et l'original garde ses octets et sa date.

### 0.2.1-essai.14 · 2026-11-19

- Retours et propositions : chaque état d'une proposition a sa propre pastille (icône et couleur), avec un contour tant que l'équipe ne s'est pas engagée et un fond plein dès qu'elle l'est. « Nouvelle », « À l'étude », « Prévue », « En développement », « Faite » et « Pas retenue » se distinguent d'un coup d'œil, et la fiche d'une proposition dit ce que son état veut dire.

### 0.2.1-essai.13 · 2026-11-19

- Tables sans son : après chaque partie, le journal de la borne dit quelles sorties du son VPX a ouvertes, celles qu'il n'a pas trouvées, et la musique qu'il n'a pas trouvée. Le diagnostic signale une musique introuvable à la dernière partie, et un son coupé par le réglage propre à la table (volume à 0 dans son .ini), avec de quoi le rendre.
- PuP-Pack dont la playlist de musique est vide (Goldorak) : le diagnostic le signale comme un avertissement, et dit que la table sera muette tant que le pack n'est pas complet.
- Musique nommée par une variable, ou jouée par une procédure du script (« PlaySong "theme.mp3" ») : elle est maintenant reconnue, reprise avec la table depuis une autre installation, et signalée quand elle n'y est pas.
- Tables UltraDMD et FlexDMD : après chaque partie, le journal de la borne dit quel dossier d'images le DMD a utilisé, combien d'images il a chargées, et celles qui manquent ou dont le format n'est pas pris en charge. Le diagnostic signale les images introuvables à la dernière partie (un DMD qui ne montre que ses textes, en orange).
- Tables dont le script envoie au fronton B2S un texte là où VPX attend un nombre (Champions League 2023) : le fronton de VPX refusait l'appel, et l'initialisation de la table s'arrêtait là (« Objet requis: 'UltraDMD' » sur tout le plateau). Après une partie où VPX a écrit ce refus, Cyber Pinball joue une copie du script où un nombre écrit en texte est converti, et où un appel encore refusé n'arrête plus le script ; la table n'est pas modifiée.

### 0.2.1-essai.12 · 2026-11-19

- Le "médecin des tables" s'appelle désormais partout le diagnostic, comme l'écran ouvert par "Diagnostiquer et réparer" : "Ouvrir le diagnostic de la table" dans la santé de la borne, et le même mot dans les manuels et les pages du projet.

### 0.2.1-essai.11 · 2026-11-19

- Reprise d'une grosse installation existante : l'analyse ne s'arrête plus sur « File size (…) is greater than 2 GiB ». Une archive de plusieurs Go rangée avec les tables (l'archive téléchargée d'une table et de son PuP-Pack) était prise pour une ROM et lue d'un bloc ; elle est maintenant reconnue comme une archive et laissée où elle est.
- Les archives .zip se lisent par leur seule table des matières, quelle que soit leur taille (format Zip64 compris), et les empreintes des ROM, des médias et des PuP-Packs se calculent par morceaux : aucun fichier posé par l'utilisateur n'est plus lu d'un bloc.
- Le plan d'installation dit la place qu'il prendra sur chaque disque et la place libre. S'il en manque, il le dit avant de copier (« Pas assez de place sur D:\ : il faut 182 Go, 40 Go libres ») et propose « Revérifier la place » au lieu d'« Installer ».

### 0.2.1-essai.10 · 2026-11-19

- Page de téléchargement sur GitHub : les nouveautés s'affichent d'abord en anglais, puis en français, et les explications sur la mise à jour, les installeurs et la licence de VPX sont données dans les deux langues.

### 0.2.1-essai.9 · 2026-11-19

- Tables dont le script affiche un simple message avec un seul bouton OK (Goldorak : « UltraDMD userfiles directory … does not exist ») : la partie s'arrêtait comme pour une erreur. Le message est maintenant validé par OK, la partie continue et le message reste dans le journal. Les questions (Oui/Non, Annuler) et les erreurs de VPX arrêtent toujours la partie.
- Tables UltraDMD dont le script nomme son dossier par une variable (« DirName = curDir & … & ".UltraDMD" », la forme la plus recopiée) : ce dossier est maintenant reconnu. Il suit la table quand on reprend une autre installation, et le médecin signale son absence. Un dossier nommé comme la table (« Table.UltraDMD », « Table.FlexDMD ») suit aussi la table.
- Erreurs du script répétées pendant la partie (« Objet requis: 'UltraDMD' » à chaque tour) : le journal de la borne les résume en une ligne, avec la ligne du script et le nombre de fois.

### 0.2.1-essai.8 · 2026-11-18

- Tables UltraDMD et FlexDMD : quand le médecin range une table en vrac dans son propre dossier, il emporte aussi le dossier de son DMD (« Table.UltraDMD »), qui restait derrière et laissait le DMD vide.
- Le médecin retrouve un dossier du DMD resté à la racine du dossier des tables, ou dans le dossier d'une autre version de la table, et propose de le ranger avec la table.
- Une table dont le script cherche son dossier du DMD dans TablesDirectory (le dossier Tables de VPX, pas celui de la table) le trouve désormais dans son propre dossier : VPX joue une copie corrigée de son script, la table n'est pas modifiée.

### 0.2.1-essai.7 · 2026-11-18

- Le sélecteur de fichiers s'ouvre trié par nom, comme l'Explorateur de Windows ; « Trier par date » reste à portée de geste.

### 0.2.1-essai.6 · 2026-11-18

- Correctifs de script jamais appliqués sur une borne où les tables avaient déjà été lues (Daredevil et Hellboy s'arrêtaient encore à chaque clignotement) : Cyber Pinball gardait en mémoire ce que disait le script de chaque table, sans voir qu'une nouvelle version savait y repérer davantage. Un correctif de script ajouté fait maintenant relire les scripts, dans les tables elles-mêmes, sans lancer VPX.

### 0.2.1-essai.5 · 2026-11-18

- Menu système > Communauté > Jouer en local : pour une borne qui ne joue qu'en local, un seul réglage retire toute la partie sociale d'un coup, niveaux compris : niveaux, XP et badges (carte du joueur, moments de badge et de niveau), amis, joueurs en ligne, messages, salons, groupes, parties instantanées, classements en ligne, médaillon Communauté, Communauté au téléphone. Le réseau des bornes s'arrête ; la mise à jour, les Nouveautés, les tables et leurs scores restent. Rien n'est effacé : « Remettre la communauté » ramène tout, XP compris.

### 0.2.1-essai.4 · 2026-11-18

- Nouveautés : les réactions des joueurs passent toujours à la ligne, au début de chaque nouveauté, sous l'aperçu et le texte.

### 0.2.1-essai.3 · 2026-11-18

- Tables qui s'arrêtent un instant quand une minuterie de leur script arrive à échéance (Guardians of the Galaxy, Game of Thrones, et les tables qui décrivent leurs minuteries `vpmTimer` par un texte) : VPX compilait ce texte à chaque fois, et Windows le faisait analyser par son antivirus pendant que la partie attendait. Cyber Pinball joue maintenant une copie du script où chaque texte revu n'est compilé qu'une fois ; la table n'est pas modifiée.

### 0.2.1-essai.2 · 2026-11-18

- Retours et propositions : « Joindre des fichiers… » ajoute des fichiers de ce PC à un rapport privé (formulaire et « Envoyer un rapport aux développeurs »). On les choisit dans le sélecteur de fichiers de Cyber Pinball, aux flippers, à la souris ou au clavier. Cinq fichiers et 1,2 Mo en tout au plus ; une capture d'écran trop lourde est réduite plutôt que refusée. Les fichiers partent chiffrés avec le rapport, lus par l'équipe seule, jamais publiés ; seul leur nom part, jamais leur emplacement sur le disque. Start sur un fichier de la liste le retire.

### 0.2.1-essai.1 · 2026-11-18

- Téléphone : le bouton Retour (ou le geste retour) d'Android remonte les écrans de la télécommande au lieu de la fermer. Il ferme une feuille ouverte, revient d'un fil, d'un profil ou d'une page, remonte d'une rubrique dans Menus ou d'une playlist dans le Juke-box, ramène les autres onglets à l'Écran, et fait le retour de l'écran ouvert à la borne. À l'écran de départ, il quitte la page comme avant.

## 0.2.0

- Communauté : l'affiche de la Communauté et le filtre « Mon pays » de Joueurs indiquent le bon chemin (Menu système › Communauté › Partage et réseau, Mon compte › Mon pays) ; ils citaient encore l'ancienne rubrique Amis.
- Téléphone, Nouveautés : la chronologie de la borne au téléphone aussi. La date et la version sont en tête de chaque jour ; chaque ligne a son fil et son point (vert tant qu'elle est nouvelle), sa description, ses badges « Nouveau » et « BÊTA », ses réactions en bref et son petit aperçu.
- Téléphone, une nouveauté ouverte : sa date, sa version, son aperçu, son texte entier et où la trouver. Les sept réactions sont des badges côte à côte, avec le nombre de joueurs de chacune et la vôtre repérée ; elles tombaient l'une sous l'autre, sans nombre.
- LED et retours (DOF) : une configuration du configtool qui a des LED adressables (directoutputconfig30.ini…) sans Cabinet.xml pour dire où elles sont branchées est signalée, à l'écran et dans la Santé de la borne, avec le port série probable de leur contrôleur (Teensy, ou pont CH340/CP210x d'une Wemos D1 ou d'un ESP32). Jusqu'ici l'écran disait « Rien n'empêche DOF d'allumer la borne » alors que les bandes restaient éteintes ; « Bandes de LED adressables… » part maintenant de ce port.
- DMD réel : un pont USB-série courant (CH340, CP210x) n'est plus allumé d'office comme ZeDMD quand il n'a pas répondu comme un ZeDMD à la dernière partie, quand le Cabinet.xml de DOF le désigne, ou quand des LED adressables attendent encore leur contrôleur. L'écran DMD réel le montre pour ce qu'il est (« COM3 : pont USB-série, pas un ZeDMD ») ; « ZeDMD : oui » passe outre.
- LED et retours (DOF) : la reprise de la configuration de l'ancien DOF reprend aussi son Cabinet.xml quand elle a des LED adressables, s'il est cohérent et que ses ports sont branchés.
- LED et retours (DOF) : des bandes décrites pour une Wemos D1 reçoivent d'office le débit (2 000 000 bauds), la compression et la longueur par bande qu'attend son micrologiciel ; sans eux, le plugin DOF de VPX lui parlait à 9600 bauds et rien ne s'allumait. Un Cabinet.xml relu dans l'éditeur garde tous les réglages de son contrôleur.
- Nouveautés : les réactions des joueurs passent sous le texte de chaque ligne, comme sous un message, et quatre nouveautés de plus ont leur aperçu (votre compte, la Communauté au téléphone, la réalité virtuelle, les sauvegardes).
- Tables qui s'arrêtent un instant à chaque clignotement de lumière (Daredevil, Hellboy, et les nombreuses tables qui recopient la routine FlashForMs ou SetFlash) : leur script redéfinissait une procédure à chaque clignotement, et Windows faisait analyser chacune par son antivirus pendant que la partie attendait. Cyber Pinball joue maintenant une copie du script où une procédure n'est redéfinie que si elle change ; la table n'est pas modifiée.
- Après une partie qui a eu des à-coups, le journal de la borne dit où VPX attendait (antivirus de Windows, script, décodage d'une vidéo, pilote de la carte graphique).
- LED et retours (DOF) : une borne qui vient de PinUP Popper, PinballX ou PinballY retrouve sa configuration du configtool. Cyber Pinball cherche l'ancien DOF sur les disques (C:\DirectOutput, C:\vPinball\DirectOutput, Program Files…) ; quand le plugin DOF de VPX n'a aucun fichier, l'écran et la Santé de la borne montrent le dossier trouvé, et « Reprendre la configuration de l'ancien DOF » y copie ses directoutputconfig.ini et tablemappings, en sauvegardant l'existant. Le GlobalConfig de l'ancien DOF n'est jamais repris ; son Cabinet.xml (Teensy, LED adressables) est montré ensuite et repris seulement s'il est cohérent et qu'aucun autre n'est déjà en place.
- Retours et propositions : les propositions faites avant l'arrivée des pseudos reçoivent celui de leur auteur dès que sa borne est à jour, sans qu'il ait à voter de nouveau.
- Badges secrets : leur apparition "signal capté", en sautant, se joue enfin ; une erreur de règle la remplaçait par celle des autres badges.
- Téléphone, Scores : « Mon niveau » en résumé en tête (le niveau, le palier, la barre, les XP de la semaine) ; un toucher ouvre Mon niveau en plein écran, tel qu'à la borne : la barre, la semaine, les classements de la semaine, les badges les plus proches dessinés comme à la borne, puis « Mes badges » et « Comment gagner des XP ».
- Téléphone, Scores : une bascule « Une table / Toutes les tables ». Toutes les tables : une ligne par table, les dernières jouées d'abord, avec le premier de chacune et votre place, à la portée et à la période choisies ; une table sans classement reste grisée avec sa raison. Une ligne touchée ouvre le tableau des scores de cette table.
- Téléphone : une cloche dans la barre du haut de la Communauté, avec le nombre de notifications non lues. Elle ouvre l'Activité récente, jour par jour ; chaque ligne mène à son écran : le fil d'un ami ou d'un groupe, un profil, Joueurs ou un salon s'ouvrent au téléphone, le reste à la borne. « Effacer l'activité récente » après une confirmation.
- Nouveautés : la Communauté dans votre téléphone.
- Nouveautés : chaque ligne de la liste montre les réactions des joueurs en bref, les trois plus choisies et leur total, repérées en bleu quand vous avez réagi.
- Retours et propositions : chaque proposition affiche le pseudo de son auteur ("par Ressort"), et sa fiche liste ceux qui la soutiennent, avec leur drapeau, le plus récent d'abord. Votre pseudo s'y ajoute quand vous votez. Les votes donnés avant cette version restent comptés, sans nom.
- Téléphone, Messages : « Créer un groupe » et « Groupes publics » en tête, puis les invitations de groupe reçues (Accepter, Refuser), avant les conversations. Créer un groupe s'ouvre à la borne, où le nom se tape au clavier du téléphone.
- Téléphone : « Groupes publics » en plein écran : chercher un groupe par son nom, le rejoindre, voir son aperçu (sa table de la semaine, ses membres) ; vos propres groupes publics sont marqués « Déjà membre », un groupe plein est grisé avec sa raison.
- Téléphone, un groupe : sa table de la semaine (« Jouer » la lance à la borne) et son classement en tête du fil, le pseudo de l'auteur au-dessus de chaque message ; le menu ⋮ donne les membres (et leur profil), inviter des amis, couper ou rétablir les notifications du groupe, le quitter après une confirmation.
- Téléphone, Joueurs : les parties instantanées ouvertes en tête (Rejoindre ; une partie sur une autre version de la table reste grisée avec sa raison), puis « Ouvrir une partie instantanée » : la table choisie à la borne par défaut, « Changer » pour une autre, de 2 à 4 joueurs.
- Téléphone : « Votre partie » en plein écran : les places prises et libres, le départ, l'heure à laquelle elle se ferme si elle n'est pas complète, inviter des amis en ligne, l'annuler (ou la quitter) après une confirmation.
- Ce que le téléphone ne peut pas faire pendant une partie (créer un groupe, jouer la table de la semaine, rejoindre ou ouvrir une partie instantanée) reste visible, grisé, avec sa raison.
- Tables dont le DMD passe par FlexDMD (tables de JP comme Hellboy ou Daredevil) : le chargement d'avance de leurs images couvre aussi celles dont le script fabrique le nom (lettres du DMD de Hellboy) et toutes les images des grandes tables (Daredevil était coupé en route). Les paramètres qui ne sont pas des options d'image ne sont plus demandés à FlexDMD.
- Quand une partie s'arrête un instant, le journal de VPX dit maintenant où VPX en était pendant l'arrêt (script, décodage d'une vidéo, plugin, pilote de la carte graphique) : un rapport suffit à trouver la cause d'une table qui rame.
- Développement : les doublures des services et des hôtes de l'application (réseau des bornes, écran des tables, parties en direct, contenus des amis, téléchargements, retours, navigateur intégré, téléphone, tableaux des scores) ont chacune leur fabrique, typée sur la vraie interface, qui complète par des valeurs neutres ce que donne un test ou une démonstration. Un membre ajouté à une interface se règle une fois, dans sa fabrique et dans la branche qui l'ajoute : les 111 doublures écrites à la main dans les tests et les démonstrations y passent désormais, et un test refuse toute nouvelle copie écrite à la main ainsi que toute surcharge qui n'est pas un membre du contrat.
- Moment des badges : le voile reste posé d'un badge à l'autre, l'écran des tables ne se rallume plus un instant sous le badge suivant.
- Téléphone, Salons : le salon se choisit en tête (le vôtre, Monde, ceux où l'on parle, « Autres pays… »), indépendamment de celui ouvert à la borne ; écrire et les phrases préparées partent dans le salon choisi.
- Téléphone, Salons : une ligne touchée ouvre ses options, comme à la borne : réagir (sept réactions), répondre (le champ commence par @pseudo), voir son profil, envoyer une demande d'ami, l'ignorer, signaler le message avec sa raison, le bloquer ; sur votre ligne, la supprimer. Bloquer et supprimer se confirment au téléphone. Les réactions s'affichent sous chaque ligne.
- Téléphone : une ligne masquée par la modération l'est désormais aussi au téléphone, où elle s'affichait en clair.
- Téléphone, Communauté : l'onglet « Joueurs » reprend la liste de la borne, avec les demandes d'ami reçues en tête (Accepter, Refuser), les filtres en badges (Tous, Mon pays, À proximité, Mêmes tables) et les joueurs groupés comme à la borne, chacun avec son drapeau.
- Téléphone : un toucher sur un joueur ouvre son profil, le même qu'à la borne : son niveau, ses badges officiels, son activité avec les « J'aime », ses groupes publics ; envoyer une demande d'ami, écrire à un ami, l'inviter à une partie ou voir sa bibliothèque (à la borne), et sous « Plus » masquer son activité, le retirer de vos amis ou le bloquer, après une confirmation au téléphone.
- Téléphone : les onglets de la Communauté deviennent Messages, Joueurs, Salons et Scores ; le nombre de non-lus passe en capsule au coin, « Messages » n'est plus coupé.
- Tables dont le DMD passe par FlexDMD avec des images rangées dans la table (tables de JP comme Hellboy ou Daredevil) : ces images sont chargées pendant l'écran de chargement, et non plus à leur premier affichage, qui arrêtait la partie un instant, flippers compris. La table n'est pas modifiée.
- Nouveautés : sur une nouveauté agrandie, réagissez avec l'une des sept réactions des messages (👍 ❤️ 🥰 😆 😮 😢 😡). Chaque tuile dit combien de joueurs l'ont choisie, partout dans le monde, et la vôtre est repérée ; Start sur elle la retire. Une réaction par borne et par nouveauté ; supprimer son compte efface aussi ses réactions.
- Profil d'un joueur : le « J'aime » d'un record ou d'un badge s'affiche avec un pouce levé au lieu d'une étoile, pour qu'on comprenne qu'on peut l'aimer ; le pouce est rempli quand vous l'aimez déjà. Même pouce sur l'écran « Ont aimé », la notification d'un « J'aime » reçu, le détail des points d'expérience et les badges « Apprécié », « Populaire » et « Généreux ».
- Nouvelle rubrique Menu système > Mon compte, en tête : protéger et transférer son compte, pseudo, avatar, pays, badges, profil public, ce que voient les autres, et la suppression du compte.
- Copie de secours du compte, écrite d'office hors du dossier de Cyber Pinball : une réinstallation, même dans un autre dossier, retrouve le compte et propose de le reprendre au premier lancement.
- Code de récupération : 24 mots à noter, ou leur QR à photographier, qui redonnent le compte sur n'importe quel PC ; deux mots sont redemandés pour vérifier qu'il est bien noté.
- Mot de passe facultatif : le pseudo devient l'identifiant, et le compte est gardé chiffré sur le serveur de Cyber Pinball, qui ne peut pas l'ouvrir ; dix essais manqués par heure au plus.
- "J'ai déjà un compte" au premier lancement : reprendre un compte par son code, son mot de passe, une sauvegarde ou la copie de secours du PC.
- La rubrique Amis s'appelle désormais Communauté, comme le médaillon de la roue ; "Partage et réseau" n'y garde que le réseau.
- Correction : l'image de l'avatar entre enfin dans les sauvegardes.
- Tables dont le DMD passe par UltraDMD ou FlexDMD : leurs vidéos trop grandes, que VPX 10.8.1 décode en entier à chaque scène (la partie se figeait une à plusieurs secondes, flippers compris), sont ramenées à la taille du DMD avant la partie ; elles s'affichent pareil, l'original va à la corbeille de Cyber Pinball. La Santé et la fiche de la table le signalent.
- PuP-Packs à options dont l'option en place n'a pas d'écrans déclarés (Hellboy, Daredevil, 24…) : leurs écrans sont maintenant déclarés avant la partie, comme pour les packs sans options ; le pack s'affiche de nouveau.
- DMD réel (bêta), PIN2DMD resté noir en partie avec « Image du front-end : oui » : le serveur du DMD qui ne trouvait pas l'afficheur continuait de le chercher pendant la partie et gardait la carte, si bien que VPX ne pouvait plus l'ouvrir. Il s'arrête désormais au bout de 20 secondes sans réponse, et toujours avant une partie que VPX pilote lui-même.
- DMD réel : la vérification du PIN2DMD fait maintenant tout ce que fait VPX, jusqu'à lire le nom de la carte. Une carte qui ne donne pas son nom, ou un nom que le module DMD de VPX ne connaît pas (il n'accepte que PIN2DMD, PIN2DMD XL et PIN2DMD HD), est signalée avec le nom lu, à l'écran « DMD réel » et dans la Santé de la borne.
- DMD réel : quand le serveur du DMD ne trouve pas l'afficheur, l'écran « DMD réel » et la Santé le disent, avec la cause trouvée par la vérification du PIN2DMD, et VPX reprend le DMD lui-même pendant les parties.
- Retours et propositions, formulaire : « Envoyer à l'équipe seulement » vient d'abord, puis « Publier en public », pour qu'on ne publie plus par mégarde ce qui devait rester privé ; pour un problème signalé, c'est l'envoi privé qui est mis en avant.
- Téléphone : les phrases préparées et les réactions s'affichent en badges, les uns à côté des autres sur deux lignes au plus, et la bande défile vers la droite quand il y en a davantage ; plus de grande case par phrase dans la vue Écran (« Écrire dans le salon », « Répondre »), et les mêmes badges dans le salon, le fil d'un ami et la messagerie pendant la partie, les réactions sur une ligne à part au-dessus des phrases.
- Médaillon Communauté : l'affiche du plateau montre votre niveau (son palier et sa barre), votre place au classement mondial et dans votre pays, et votre semaine en une ligne (XP gagnés, places de la semaine). Une place encore inconnue garde sa case, grisée, avec sa raison. Pour alléger, le salon du pays ne paraît plus que sur l’affiche du fronton.
- Partie échouée : un flipper envoie un rapport aux développeurs d'un seul appui (le problème déjà rappelé, la fiche technique jointe, chiffré et anonymisé), une description restant facultative.
- Plantage de VPX dont le rapport automatique est parti : un encart 👌 sous l'erreur dit que l'équipe a été prévenue et va l'examiner ; le flipper n'y ajoute plus que vos détails.
- Diagnostic d'une table : « Envoyer un rapport aux développeurs » joint les constats, ce qui vient d'être réparé, la fiche technique et les journaux.
- Autres versions de VPX : une table peut se jouer avec un VPX déjà installé sur le PC (10.8.0, 10.7…). Il s'ajoute dans Menu système > Borne > Autres versions de VPX, où ceux des autres installations du PC sont proposés d'office ; il se choisit ensuite dans la fiche de la table (Gérer la table, « Jouée avec ») et dans le plan d'installation d'une table. Tant qu'aucun autre VPX n'est ajouté, rien de cela n'apparaît.
- Une table reprise d'une autre installation garde le VPX qui la jouait : Cyber Pinball retrouve avec quel exécutable chaque table y était lancée, et le plan d'installation reprend ce VPX s'il est dans la liste.
- Cyber Pinball lance cet autre VPX avec ses propres réglages (écrans, fronton, DMD, VPinMAME, B2S Server, PinUP Player), sans jamais écrire dans son dossier. La réalité virtuelle, le réglage de l'affichage en partie, les parties entre amis, la Vision 3D, les réglages de VPX de Cyber Pinball et la préparation des PuP-Packs restent réservés à son propre VPX ; la fiche le dit.
- Fiche technique : le numéro de la borne (« 7KQ2-M9XD »), en dernière ligne du bloc Cyber Pinball, à donner à l'équipe pour qu'elle retrouve les rapports de cette borne.
- Fichiers de VPX remplacés hors de Cyber Pinball (un autre VPX copié par-dessus) : la Santé de la borne et la fiche technique les nomment, avec leur version, et « Remettre les fichiers d'origine » les reprend dans l'archive vérifiée de VPX, sans toucher au reste du dossier.
- VPX arrêté avant d'écrire son journal : l'écran d'échec dit « VPX s'est arrêté en démarrant », la panne de VPX et non de la table, et Start remet ses fichiers d'origine quand ils ont changé.
- Cyber Pinball lance toujours son propre exécutable de VPX, même quand un autre VPX a été posé dans le même dossier.
- Rapport de plantage : le rapport de VPX (crash.txt, pile d'appels) est joint, et un journal de VPX plus ancien que le lancement est joint sous le nom « partie précédente » au lieu de passer pour celui du plantage.
- Tableaux des scores : le niveau des joueurs s'affiche aussi sur leurs scores publiés avant l'arrivée des niveaux, d'après leur carte publique.
- Tableaux des scores et Classements > Joueurs : Start passe à la portée suivante (Amis, National, Mondial), Exit revient ; une borne dont les MagnaSave valident et reviennent dans l'OS peut enfin changer de portée.

## 0.1.15

### 0.1.15-essai.8 · 2026-11-17

- Profil : le nom d'un badge ne se coupe plus au milieu d'un mot (« Ambassadeu / r »), et chaque médaille rappelle dessous les XP qu'elle rapporte, à la couleur de sa rareté.
- Mes badges : un badge pas encore reçu dit ce qu'il rapporte (« +400 XP à gagner »), badges secrets compris.
- Mon profil public : le barème des personnes invitées est rappelé (+100 XP par personne invitée, +25 XP à chacun de ses paliers, badge Ambassadeur dès la première), avec une invitation à faire découvrir Cyber Pinball tant qu'on n'a invité personne.

### 0.1.15-essai.7 · 2026-11-17

- Les pastilles du haut de l'écran (profil, badges, amis en ligne, téléchargements) se cliquent aussi depuis le Menu système et les autres écrans pleins, plus seulement depuis la roue ; « Retour » ramène à l'écran d'où l'on vient.

### 0.1.15-essai.5 · 2026-11-17

- Un autre programme de borne encore ouvert pendant la partie (PinUP Popper, son lecteur de PuP-Packs, dmdext…) est signalé par-dessus la partie, même si vous aviez choisi de continuer au démarrage ; il est noté avec la mesure de la partie et rappelé dans « La table rame sur cette borne ».
- Réglage de l'affichage en partie : l'aide-mémoire dit pourquoi « Enregistrer » est grisé (rien n'a changé) et que Lancer le rallume.

### 0.1.15-essai.4 · 2026-11-17

- Badge débloqué et niveau gagné : au bureau, les étoiles et les poussières du fond se répartissent sur tout l'écran, de part et d'autre du badge, au lieu de se tasser sur la gauche.

### 0.1.15-essai.3 · 2026-11-17

- Catalogue : l'édition d'une version (« Galaxy Edition » de JP's Space Cadet, par exemple) s'affiche devant ses auteurs et se cherche. « Space Cadet Galaxy Edition » trouve le jeu et met cette version en tête, et un fichier qui cite l'édition est reconnu comme elle. La note de VPS d'une version (« Pup Pack installation is REQUIRED ») s'affiche aussi.
- Médecin : un PuP-Pack fait pour une autre version du jeu est signalé (« PuP-Pack fait pour une autre version de la table »). Quand le script de la table ne pilote pas PuP, le pack n'affiche rien sans des événements que ce script n'envoie jamais, et le fronton reste noir : le constat le dit, avec les numéros attendus et ceux que le script envoie.

### 0.1.15-essai.2 · 2026-11-17

- Nouveautés : les niveaux y ont leur ligne, avec le moment d'un badge en aperçu ; « Essayer » ouvre « Mon niveau ». Une borne qui avait déjà tout vu retrouve la pastille rouge pour cette nouveauté.

### 0.1.15-essai.1 · 2026-11-17

- Mes badges montre le dessin de chaque badge, dans sa forme et sa rareté : un badge reçu brille, avec un halo à sa couleur et un reflet qui passe ; un badge pas encore reçu reste gris et éteint. Les badges les plus proches, dans Mon niveau, ont le même dessin.
- Une table reprise d'une autre installation garde le cadrage qui y avait été réglé pour elle : Cyber Pinball la passe en cadrage manuel pour elle seule, si le sens de la partie reste le bon sur votre borne.
- Un cadrage réglé pour une table, en partie ou repris, n'est plus présenté comme un problème dans sa fiche ; y revenir au cadrage automatique tient d'une partie à l'autre.

## 0.1.14

### 0.1.14-essai.47 · 2026-11-17

- Écran du DMD : quand une table a deux afficheurs, « (DMD) » et « (FullDMD) », le front-end montre celui dont les proportions remplissent le mieux l'écran, quel que soit son nom. Un « (DMD) » en 21:9 venu de PinUP Popper passe ainsi devant un « (FullDMD) » en 16:9 sur un DMD 4:1, au lieu de laisser la moitié de l'écran vide.
- Vérification d'une table ajoutée : « Afficheur rangé sous le mauvais type » ne demande plus de garder l'un des deux fichiers. Il ne paraît que lorsqu'un afficheur peut être renommé selon ses proportions, en un geste ; quand les deux noms sont pris, il n'y a rien à faire.
- « Pas de backglass » dit ce que montre vraiment l'écran du fronton pendant la partie : le média Backglass de la table, sinon son titre. Il se tait quand un PuP-Pack de la table occupe le fronton ou quand la borne n'a pas d'écran de fronton, et n'invite plus une table VR à pièce à recevoir un .directb2s.
- Les informations sans rien à régler (proportions d'un média, fronton absent) passent dans une section « À savoir », en bas du diagnostic, sans « Ignorer » : la vérification d'une table reprise ne garde en tête que ce qui se répare.

### 0.1.14-essai.46 · 2026-11-17

- Une version VR de table jouée sur les écrans ne dessine plus sa pièce VR (meuble, salle, fronton en 3D) pour rien : Cyber Pinball la réserve au casque, sans modifier la table, et le dit dans sa fiche.

### 0.1.14-essai.45 · 2026-11-17

- DMD visible sur les tables qui le règlent pour le mode bureau : certaines tables (JP's Space Cadet v7.0 de JPSalas, par exemple) choisissent leur DMD par une option du menu de VPX (F12) qui vaut par défaut « Desktop DMD », un DMD dessiné dans le décor du mode bureau, invisible sur une borne. Sur une borne qui a un écran ou une zone de DMD, Cyber Pinball règle désormais ces options sur FlexDMD dans le .ini de la table, dès l'installation et avant chaque partie, sans toucher à la table et sans jamais écraser un choix fait dans le menu de VPX. Le médecin montre ce réglage (« DMD réglé pour le mode bureau »).
- Réglages en partie : un DMD que la table n'envoie pas n'est plus affiché « Masqué ». VPX ne montre la fenêtre du DMD qu'à sa première image ; le menu le prenait pour un DMD masqué, qui revenait à chaque partie même après « Afficher ». Il garde maintenant la place enregistrée et explique que la table n'envoie aucun DMD.

### 0.1.14-essai.44 · 2026-11-17

- Chaque partie est mesurée : Cyber Pinball note dans son journal combien d'images par seconde VPX a tenues, les arrêts de l'image et la mémoire prise par VPX, et chaque rapport envoyé le contient.
- Une table qui rame ou saccade sur votre borne le dit dans la Santé de la borne et dans sa fiche, avec les chiffres de la dernière partie ; le constat disparaît dès qu'une partie tient la cadence.

### 0.1.14-essai.43 · 2026-11-17

- Volume de la ROM : les machines Williams WPC (Monster Bash, The Addams Family…) et une partie des Stern SAM gardent leur volume dans la mémoire de leur ROM, pas dans VPX. Sans mémoire, elles jouent leur volume d'usine (12 sur 31 en WPC), souvent presque muet à côté des bruits de la table. Cyber Pinball le lit et le dit sur la fiche de la table ; il monte de lui-même un volume d'usine bas au volume conseillé (23 sur 31) juste avant la partie, sommes de contrôle refaites.
- Le volume de la ROM se règle dans « Réglages de cette table » > Son, de 0 au maximum de la machine, ou en automatique. Un volume réglé à la porte du monnayeur pendant la partie (Fin, puis 8 ou 9) est gardé comme votre choix. Un volume bas réglé dans un autre front-end est signalé dans le diagnostic de la table et dans la santé de la borne, avec « Monter le volume de la ROM » ; une machine qui ne garde pas son volume en mémoire le dit, et rappelle le geste de la porte.
- Personnes invitées : au premier lancement, ou plus tard dans Menu système > Amis > Mon profil public, la borne demande « Qui vous a fait découvrir Cyber Pinball ? » (les joueurs de votre réseau local d'abord, vos amis, ou une recherche dans l'annuaire). L'invitation compte à votre première partie menée au bout : le profil de celui qui vous a invité affiche alors « A fait découvrir Cyber Pinball à N joueurs », avec leurs avatars. Votre propre profil ne dit jamais qui vous a invité.
- Chaque personne invitée rapporte 100 XP à celui qui l'a invitée, puis 25 XP à chaque palier qu'elle passe, et une notification annonce sa première partie. Le compte est vérifié par toutes les bornes : chaque personne invitée signe sa venue, une machine ne compte qu'une fois.
- Nouvelle famille de badges « Communauté » : Ambassadeur dès la première personne invitée, Rassembleur à cinq, Bâtisseur de communauté à vingt ; Une voix qui compte au premier avis, retour ou proposition, Force de proposition à dix, et Son idée est dans le jeu quand une de vos propositions arrive dans Cyber Pinball (avec sa notification).

### 0.1.14-essai.42 · 2026-11-17

- Messages en attente : une pastille dédiée au coin de l'écran des tables compte les messages non lus de vos amis, de vos groupes et les mentions dans les salons ; un clic ouvre « Messages en attente », une ligne par conversation, avec les accès rapides de la communauté.
- Activité récente : les messages se regroupent sur une ligne par conversation (« 3 messages de Nova », « 4 messages · Les Flippeurs du Nord »), qui ouvre la conversation et se lit avec elle.

### 0.1.14-essai.41 · 2026-11-17

- Classements : l'écran s'ouvre sur deux portes, « Joueurs » et « Tables ».
- Classements > Joueurs : les joueurs classés par leurs XP, entre amis, dans votre pays et dans le monde, de la semaine (à zéro chaque lundi) ou de tout temps ; votre place reste toujours visible.
- Classements > Tables : toutes vos tables apparaissent, les dernières jouées d'abord, puis de A à Z ; une table sans classement reste dans la liste, grisée, avec sa raison, et une recherche par nom les filtre.

### 0.1.14-essai.40 · 2026-11-17

- Un seul écran par joueur : la fiche d'un ami et son profil public ne font plus qu'un. Le profil d'un ami montre en plus sa présence, sa bibliothèque et ses parties jouées, dans la même liste d'activité que ses records et badges à aimer, avec l'invitation à une partie et « Retirer de mes amis ». Mes amis, l'annuaire, la messagerie, les salons, les groupes et l'Activité récente y mènent tous directement.

### 0.1.14-essai.39 · 2026-11-17

- En-tête homogène : la roue dentée du Menu système est désormais une pastille ronde, de la même taille et à la même hauteur que les pastilles des badges et des amis, avec le même survol ; elle n'est plus décalée par rapport à elles.
- La carte du joueur (avatar, niveau, barre d'XP) et la pastille des badges restent affichées en haut des écrans pleins (Menu système, Mes badges, aide…), et plus seulement sur l'écran des tables.

### 0.1.14-essai.38 · 2026-11-17

- « En train d'écrire » : dans les messages entre amis, les groupes et les salons, le badge de qui écrit (avatar, pseudo et trois petits points animés) apparaît sous le dernier message, à la borne comme au téléphone.

### 0.1.14-essai.37 · 2026-11-17

- **Profil public** : en tête, le niveau du joueur et sa barre ; ses badges en médailles, les plus rares d'abord ; puis son pays, son nombre d'amis, ses records, ses groupes publics et son activité. Un joueur dont la borne n'a pas encore cette version : « Niveau pas encore connu ».
- Table récupérée chez un ami : sa ROM est proposée même quand elle n'est que dans la bibliothèque de ROM de l'ami (trouvée par le dossier commun de PinMAME) ; elle arrivait absente.
- La ROM d'un ami part avec les alias de sa table (`pinmame\alias.txt`) : une ROM chargée sous un autre nom démarre chez vous aussi.
- L'écran des parties d'une table d'ami prévient quand sa borne ne propose pas la ROM demandée par la table, avant la réception.
- Journal : le titre d'un téléchargement et le sujet d'une notification s'écrivent en clair, plus « [object Object] ».

### 0.1.14-essai.36 · 2026-11-17

- Jouer une table depuis la Bibliothèque, un groupe ou une partie entre amis pendant que la roue montrait un médaillon (Communauté, Juke-box, Collections) : le chargement porte le nom de la table, et la roue revient sur elle après la partie.
- « Avis et propositions » devient « Retours et propositions » : le nom dit enfin qu’on y signale aussi un problème, pas seulement une idée.
- Pinball FX3 (« Pinball FX Classic » sur Steam) en bêta : Menu système > Tables > Ajouter une table > « Tables de Pinball FX3 » liste les tables installées avec le jeu ; vous choisissez celles que vous possédez, avec leurs médias, comme pour Pinball FX.
- Pinball FX3 : les tables Williams et Bally se lancent dans leur mode classique ; un appui long sur Exit ferme le jeu et revient à la roue.
- Pinball FX3 : plus aucun code borne à demander à Zen depuis novembre 2024 ; il suffit d'activer une fois le mode borne dans le jeu, et Cyber Pinball l'explique sur l'écran des tables et sur leur fiche.
- Pinball FX3 : une partie de moins de 45 s affiche au retour les causes possibles d'un jeu resté sur son écran d'accueil (table pas sur ce compte Steam, mode borne pas activé) au lieu d'un retour muet.
- Pinball FX et Pinball FX3 partagent désormais le même code (détection Steam, fiche, partie, fermeture) ; une même machine dans les deux jeux, ou en VPX, garde son propre dossier.

### 0.1.14-essai.35 · 2026-11-17

- Classements : « Empreintes de … tables en calcul… » ne reste plus affiché une fois les empreintes arrivées, et des classements reçus du réseau juste après l'ouverture s'affichent sans avoir à rouvrir l'écran.
- Tables reprises d'une autre installation (PinUP Popper, PinballX, VPX rangé à l'ancienne) : elles arrivent avec leurs réglages. Les interrupteurs DIP de leur ROM (`VPinMAME\cfg`) et ce que leur script avait enregistré dans VPX (options du menu de la table, tableau d'honneur des tables originales, crédits) sont repris, seulement ceux de chaque table ; plus besoin de tout régler de nouveau.
- PuP-Packs sans `screens.pup` : PinUP Player prenait ses écrans par défaut, le plugin PUP de VPX n'en crée aucun et le pack restait éteint. Les écrans que le pack utilise sont maintenant déclarés d'eux-mêmes avant la partie.
- DMD réel (bêta) : sur une borne à ZeDMD, VPX plantait souvent en se fermant après une table à FlexDMD ou à couleurs Serum : le plugin DMDUtil relançait la recherche de l'afficheur pendant la fermeture et était déchargé avant qu'elle finisse. Cyber Pinball laisse maintenant cette recherche finir avant de laisser VPX se fermer. Un plantage de VPX survenu après la fin de la partie est dit tel quel, sans laisser croire que la table est en cause.

### 0.1.14-essai.34 · 2026-11-17

- **Niveaux** : vos parties, vos progrès, les classements de la semaine, vos badges et la vie entre joueurs rapportent des XP, qui font monter un niveau qui ne baisse jamais. Votre carte de joueur (avatar, pseudo, niveau et barre) reste en haut de l'écran des tables, à côté de vos badges et de vos amis en ligne.
- **Mon niveau**, en tête de la Communauté : la barre, les derniers gains, les classements de la semaine avec les XP prévus, les badges les plus proches et le barème, « Comment gagner des XP ».
- **50 badges** en 11 familles, de commun à légendaire, dont des badges secrets ; une nouvelle vitrine « Mes badges ».
- **Le moment d'un badge** : au retour d'une partie, chaque badge reçu a son animation, avec un fond propre à sa famille, et sa musique ; le passage de niveau a ses rayons.
- Le niveau s'affiche aussi sur le profil public, avec le nombre d'amis, et dans une colonne des tableaux de scores.
- **Groupes publics sur le profil** : le profil public d'un joueur montre ses groupes publics, avec leur nombre de membres et leur table de la semaine ; Start ouvre le groupe pour le rejoindre. Jamais un groupe privé.

### 0.1.14-essai.33 · 2026-11-17

- Nouveautés (Menu système > Nouveautés) : les grandes nouveautés de Cyber Pinball, choisies une à une, en chronologie ; la date une seule fois par jour, un petit aperçu, et Start pour voir une nouveauté en grand, lire la suite et l'« Essayer » directement. Une pastille rouge invite à y passer, dès la première installation ; l'entrée reste en tête du menu système tant que les nouveautés sont récentes, puis dans la rubrique Cyber Pinball.
- Reprise depuis une autre installation (PinUP Popper, PinballX, PinballY) : les tables arrivent avec leur ROM même quand VPinMAME la range dans un autre dossier de son « rompath », l’a sous un autre nom (VPMAlias.txt, ancien nom), ou est installé loin des tables ; la ROM se lit dans le script que VPX joue vraiment (le .vbs posé à côté de la table), ou à défaut dans le front-end d’origine.
- Une ROM introuvable est dite avec les dossiers où elle a été cherchée, dans le plan d’ajout puis sur la fiche de la table.

### 0.1.14-essai.32 · 2026-11-17

- Parties du jeu : l'action du jeu reconnu s'appelle « Jeu : … » et l'écran « Quel jeu est-ce ? » ne nomme plus « VPS ».

### 0.1.14-essai.31 · 2026-11-17

- DMD réel (bêta) : un PIN2DMD reconnu mais qui restait noir en partie dit maintenant pourquoi. Cyber Pinball l'ouvre puis le relâche aussitôt, comme VPX le fera, au démarrage, au retour d'une partie et sur « Vérifier de nouveau ». Déjà ouvert par un autre programme (dmdext, PinUP Popper…), pilote que VPX ne sait pas utiliser, carte introuvable : c'est dit sur l'écran « DMD réel », dans la Santé de la borne et avant la partie, avec quoi faire. Quand tout va bien, la ligne dit « ouvert puis relâché : VPX pourra l'allumer ».
- DMD réel (bêta) : un programme qui garde souvent le DMD réel (dmdext, PinUP Popper, PinballX, PinballY, un autre VPX) est signalé avant chaque partie, pour le ZeDMD et le Pixelcade aussi.

### 0.1.14-essai.30 · 2026-11-17

- Propositions des médias : l'écran va droit aux résultats. En tête, le titre et une seule ligne ; plus de ligne par site ni de détail technique avant les propositions. « Chercher plus » devient la dernière tuile de la liste, comme une page suivante : Start va chercher la suite. Les téléchargements de chaque fiche s'affichent en icône et en chiffre (aussi dans Parties du jeu et le choix d'un fichier).

### 0.1.14-essai.29 · 2026-11-17

- « Médias du jeu » parle clair : ce que Cyber Pinball dessine quand un média manque s'appelle désormais « Affichage par défaut », ce qui remplace le fichier du jeu s'affiche « À la place : … », et le fichier commun à toutes les tables devient le « média commun de la borne ».

### 0.1.14-essai.28 · 2026-11-17

- DMD réel (bêta) : un ZeDMD, un PIN2DMD ou un Pixelcade branché à la borne est reconnu tout seul, sans ouvrir son port, et VPX l'allume pendant les parties. Tout se règle dans Menu système > Borne > DMD > « DMD réel » : un choix par modèle (automatique, oui, non), le ZeDMD en wifi, et le pilote qui manque dit à l'écran et dans la Santé de la borne.
- DMD réel (bêta) : « Image du front-end : oui » lui fait aussi montrer le DMD du front-end entre les parties (horloge, crédits, Juke-box…) ; VPX le reprend dès qu'une partie commence, puis le rend au retour.
- DMD réel (bêta) : un PIN2DMD resté sur le pilote libusb-win32 des anciens outils, que VPX ne peut pas ouvrir sur la plupart des PC, est signalé avec la marche à suivre (passer à WinUSB avec Zadig). La Santé de la borne dit aussi où allumer l'image du front-end.

### 0.1.14-essai.27 · 2026-11-17

- Pseudo obligatoire : au démarrage, l'écran « Votre profil de joueur » ne se quitte plus sans avoir choisi son pseudo (« Continuer » grisé, Exit le rappelle) ; il revient tant que le profil garde le nom donné d'office, l'avatar reste facultatif.

### 0.1.14-essai.26 · 2026-11-17

- Groupes (Communauté) : les « Groupes privés » deviennent « Groupes », publics ou privés. Un groupe privé n'apparaît nulle part, on y entre sur invitation ; un groupe public paraît dans la liste des groupes publics de toutes les bornes, et n'importe quel joueur le rejoint d'un appui. Le créateur choisit l'accès en créant le groupe et le change ensuite dans « Membres ». La discussion, la table de la semaine et le classement restent entre membres.

### 0.1.14-essai.25 · 2026-11-17

- Pinball FX (bêta), fiche d’ajout : un média qui se télécharge depuis un site (VPUniverse, VPForums) n’est plus pris d’office ; sa carte dit sa taille, si c’est un pack commun à plusieurs tables (Cyber Pinball n’y prend que le fichier de la table) et que la page du site s’ouvre pendant son attente. Un pack de logos Pinball FX déjà reçu donne le logo de chaque table, d’après son numéro dans le jeu (« Table_97.png »).
- Propositions d’un média : un pack reçu de plusieurs jeux ne propose plus que le fichier de la table (1 au lieu de 386 pour Back to the Future Pinball). Les recherches qu’on reprend (« Chercher un autre titre… », « Ajouter des mots à la recherche… ») disent le titre cherché en ce moment, et leur champ s’ouvre prérempli avec lui.

### 0.1.14-essai.24 · 2026-11-17

- Manuel technique : une page par rubrique, plus légère à ouvrir sur GitHub ; le sommaire garde les mêmes liens.
- Écrans de gestion des tables plus vifs : la fiche d'une table, « Ajouter une table », les médias et les parties du jeu, les Classements lisent le disque à leur ouverture, puis répondent aux flippers sans le relire. Sur une borne chargée (PuP-Pack de milliers de fichiers, centaines de téléchargements), chaque appui ne fige plus l'écran.

### 0.1.14-essai.23 · 2026-11-17

- Plus rapide, plus sûr : le lancement d'une table ne lance plus un outil de Windows pour chaque écran ; les vérifications des tables et des PuP-Packs lisent beaucoup moins le disque ; les relevés faits après le démarrage ne figent plus l'écran des tables ni le lancement d'une partie. Les réglages de la borne, les fichiers réparés par Cyber Pinball et ceux d'une partie entre amis s'écrivent d'un coup : une coupure de courant ne les laisse plus à moitié écrits.

### 0.1.14-essai.22 · 2026-11-17

- Installation d'une table, « Ce qu'il faut » : l'écran est rangé par écran de la borne (fronton, afficheur, plateau, roue, son). Chacun montre d'abord ce qui est prévu d'office, sans compte : le média de VPinMediaDB, ou à défaut un habillage dessiné au nom de la table. Dessous, un bloc « Autres choix » montre déjà leurs aperçus ; Start ouvre la galerie. Un bandeau dit en tête ce qui manque vraiment pour jouer.
- Contenus animés : une icône de lecture marque chaque vidéo, GIF ou APNG, et une note chaque son. Déjà sur la borne, l'animation se lit directement ; encore à télécharger, l'aperçu reste une image et Start récupère la vidéo ou la musique, puis la lit en grand.
- Parties du jeu : tous les fichiers connus d'une partie (fronton, PuP-Pack…) sont dans la liste même, avec leur aperçu, même quand le site n'en montre pas. Il n'y a plus de liste à part à ouvrir.
- Galeries : les tuiles ont toutes la même hauteur, et une image ne déborde plus de son cadre.

### 0.1.14-essai.21 · 2026-11-17

- Pinball FX (bêta) : choisir une table ouvre d’abord sa fiche, comme pour une table VPX : la table, puis chacun de ses médias avec son aperçu et sa provenance, à prendre ou à laisser. Rien n’est ajouté avant « Ajouter au front-end », qui télécharge ensuite les seuls médias pris.
- Pinball FX (bêta) : une table que VPinMediaDB ne connaît pas (« Back to the Future Pinball ») reçoit son logo, son fronton et son topper des fiches de VPUniverse ou de VPForums que la base VPS lui rattache, avec votre compte du site (Ajouter une table > Comptes des sites). Sans compte, le message après l’ajout dit ce qui manque et où se connecter. Pour les tables déjà ajoutées : « Chercher les médias manquants », sur l’écran « Tables de Pinball FX ». Le fronton d’un .directb2s devient aussi une proposition de « Médias du jeu », pour toutes les tables.
- Type de jeu : sur la roue, une puce devant le fabricant et l’année dit quel logiciel joue la table, « VPX » ou « Pinball FX ». Une borne qui mêle les deux a aussi, dans les collections, un groupe « Types de jeu » : Visual Pinball X, Pinball FX.

### 0.1.14-essai.20 · 2026-11-17

- Tableau des scores d'une table : il s'ouvre désormais sur le classement Mondial de la semaine. Changez de portée ou de période (clic, flippers, MagnaSave) : votre choix est gardé et rouvert la fois suivante, sur toutes les tables, même après un redémarrage. Sans partage, il s'ouvre sur Cette borne. La vue Scores du téléphone fait de même et garde son propre choix.

### 0.1.14-essai.19 · 2026-11-17

- Groupes privés (Communauté) : créez un groupe avec vos amis, sur invitation seulement. Une discussion, une table de la semaine choisie pour tous (Start la lance) et le classement du groupe sur cette table, rempli par les scores publiés. Chaque membre peut inviter ses amis ; une invitation ne montre jamais les messages avant d'être acceptée. Tout passe entre les bornes des membres, sans serveur : un membre absent reçoit les messages à son retour.

### 0.1.14-essai.18 · 2026-11-17

- Propositions de médias et parties du jeu : les fiches de VPForums (et celles que la base VPS range sous un jeu) montrent enfin leur aperçu, l'image que l'auteur a déposée sur sa page, au lieu de « Pas d'aperçu ». Leur nombre de téléchargements s'affiche aussi.

### 0.1.14-essai.17 · 2026-11-17

- Partie entre amis : chaque borne garde son propre volume. Le son de la table ne baisse plus (ni ne monte) chez l'invité : seuls les réglages de jeu de l'hôte voyagent (billes, sauvetage, tilt, extras), jamais son niveau sonore.

### 0.1.14-essai.16 · 2026-11-17

- Pinball FX (bêta) : la liste « Tables de Pinball FX » montre une vignette de chaque table. Une table ajoutée au front-end reçoit ses médias en arrière-plan quand ils existent (logo, fronton, vidéos), sinon au moins l’image de son plateau ; les tables déjà ajoutées les trouvent par « Trouver les médias manquants ».
- Communauté : le nombre de joueurs en ligne, et celui de votre pays, ne s'affiche qu'au-delà de cinq (médaillon, affiche, Menu système, téléphone) ; vos amis en ligne se comptent toujours.

### 0.1.14-essai.15 · 2026-11-16

- Vocabulaire : en français, l'interface de Cyber Pinball s'appelle désormais « le front-end » et non plus « le menu », dans tous les écrans, le manuel et la page du projet. « Revenir au menu » devient « Revenir au front-end », le « Menu des tables » devient l'« Écran des tables », et « Exit : menu » devient « Exit : Menu système ». « Menu » ne désigne plus que les vrais menus : Menu système, menu de VPX, menu de service.

### 0.1.14-essai.14 · 2026-11-16

- Page du projet sur GitHub : le trailer de Cyber Pinball s'affiche en tête, juste après « Télécharger », en français sur la page française et en anglais sur la page anglaise. Un clic sur la vignette ouvre la vidéo sur YouTube.

### 0.1.14-essai.13 · 2026-11-16

- Crédits d'une table : Start sur une ligne qui a une page (VPUniverse, VPForums…) l'ouvre directement dans le navigateur de la borne, avec tous ses auteurs dans le bandeau. Tant que la ligne est sélectionnée, son QR code s'affiche à côté des options, pour l'ouvrir aussi sur le téléphone. En mode invité, le navigateur reste fermé : Start montre les auteurs et le QR code.

### 0.1.14-essai.12 · 2026-11-16

- Clavier à l'écran : les flippers parcourent de nouveau les lettres après un texte tapé au clavier, au téléphone ou par le panneau des emojis ; ils ne répondaient plus dès que le champ avait reçu un texte.
- Réactions par emoji : 👍 J'aime, ❤️ J'adore, 🥰 Solidaire, 😆 Haha, 😮 Waouh, 😢 Triste, 😡 Grrr, dans les messages privés (elles remplacent Bravo, Revanche ?…) et dans les salons : Start sur une ligne, puis « Réagir ». Les réactions s'affichent en pastilles sous la ligne.
- Salons : quand une ligne arrive dans votre salon (ou dans un salon où vous avez écrit depuis hier), une notification discrète l'annonce dans le front-end, jusqu'à deux minutes. Réglage : Réglages de la communauté > « Nouveaux messages de mes salons ».
- Salons : en quittant un salon, vous y restez présent encore une minute, et vous ne disparaissez plus pendant que vous écrivez. Le nombre de présents ne s'affiche qu'au-delà de cinq.
- Salons : « Clavier à l'écran… » devient « Écrire… », avec un exemple de /me (« /me arrive » s'affiche « <Pseudo> arrive », en italique). Une ligne déjà lue dans le salon ne s'annonce plus ensuite.

### 0.1.14-essai.11 · 2026-11-16

- Changement de PC : sur un PC neuf (ni ami ni message), restaurer la sauvegarde de l'ancien (Sauvegardes > Restaurer une sauvegarde) propose d'office « Reprendre l'identité de « … » » : votre pseudo, vos amis et vos messages passent sur le nouveau PC, après confirmation. L'ancien PC ne doit plus se connecter.

### 0.1.14-essai.10 · 2026-11-16

- Communauté : « Avis et propositions » est aussi tout en bas de l'accueil de la Communauté ; son « Retour » y ramène.

### 0.1.14-essai.9 · 2026-11-16

- Pinball FX (bêta) : « Installer Pinball FX » trouve de nouveau Steam ; il était grisé (« Ni Steam ni Epic sur ce PC ») sur un PC qui l’avait. Horaire de la borne : la liste des boutons qui peuvent réveiller la borne donne enfin leur nom.

### 0.1.14-essai.8 · 2026-11-16

- Clavier à l'écran : les flèches gauche et droite du clavier, et les nouvelles touches ◀ ▶, déplacent la position dans le texte ; on corrige une faute au milieu sans tout effacer.
- Clavier à l'écran : une touche 😀 ouvre un panneau d'emojis à côté des touches, sans cacher le texte. Au bureau, le panneau de Windows (Win + point) écrit aussi dans le champ.
- Messages et salons : supprimez votre message (Start sur lui, puis « Supprimer ce message… » ou « Supprimer ma ligne… ») ; il disparaît aussi chez les autres joueurs.
- Partage et réseau : « Supprimer mon compte… » efface votre compte, ici et chez les autres joueurs (nom, amis, messages, salons, scores publiés, propositions et votes), puis Cyber Pinball repart avec un compte neuf.

### 0.1.14-essai.7 · 2026-11-16

- Bureau Windows : au retour, vous êtes là où vous l'aviez quitté (la rubrique « Borne » sur « Bureau Windows », l'écran ouvert, la table sélectionnée), et non plus sur la roue. Aussi quand le front-end se relance pour retourner l'écran, ou après un changement de langue ou de type de DMD. Au clavier, Ctrl et Maj de Ctrl+Maj+D ne changent plus de collection et ne déplacent plus la sélection : seuls, appuyés ou tenus, ils restent MagnaSave et flippers comme avant.

### 0.1.14-essai.6 · 2026-11-16

- Installation d'une table : pendant qu'un fichier se télécharge, sa carte (« Table », « Fronton »…) le montre elle-même, avec le badge « Téléchargement en cours », une barre verte et le pourcentage, le volume et le débit. De même dans la liste d'attente et dans les parties du jeu d'une table installée. Le message en tête de l'écran reste.

### 0.1.14-essai.5 · 2026-11-16

- Mon avatar : prendre une image sur le web (clic droit, « Télécharger cette image ») ne ferme plus Cyber Pinball. Le plantage venait de tout menu contextuel cliqué après une conversion d'image ou de son (musique de la ROM, par exemple) : corrigé pour tous ces menus.

### 0.1.14-essai.4 · 2026-11-16

- Assistant, borne neuve : le premier écran « Vos boutons sont-ils déjà les bons ? » montre maintenant les boutons de l'interface (précédent, suivant, valider, retour), et non plus ceux du jeu. « Garder ces touches » propose ensuite les boutons du jeu sur ces mêmes boutons ; « Modifier mes boutons » ouvre le relevé de l'interface.

### 0.1.14-essai.3 · 2026-11-16

- Assistant : les boutons de l'interface (précédent, suivant, valider, retour) se règlent d'abord, puisqu'ils pilotent le front-end et toute la suite ; ceux du jeu sont ensuite proposés sur les mêmes boutons. « ◀ Précédent » revient à l'étape d'avant au lieu de tourner en rond, et chaque écran porte le nom de son étape (« Boutons de l'interface · Bouton 2 sur 4 »).

### 0.1.14-essai.2 · 2026-11-16

- Parties instantanées (Communauté) : ouvrez une partie en direct à tous, sur la table de votre choix, en choisissant le nombre de joueurs (2 à 4). Elle s'affiche chez tous les joueurs en ligne ; n'importe qui la rejoint, ami ou non, s'il a la même version de la table, et elle part d'elle-même pour tout le monde dès qu'elle est complète. Aussi depuis la fiche d'une table (« Partie instantanée »). L'hôte est prévenu de chaque arrivée.

### 0.1.14-essai.1 · 2026-11-16

- Premier écran des boutons (« Vos boutons sont-ils déjà les bons ? ») : les flippers et les flèches passent d'un choix à l'autre, comme dans tout menu, sans jamais changer d'écran ; Start ou Entrée valident le choix sélectionné. En 0.1.13, une flèche ou un flipper gardait les touches et passait à l'écran suivant.

## 0.1.13

### 0.1.13-essai.15 · 2026-11-16

- Premier lancement : l'assistant commence par « Vos boutons sont-ils déjà les bons ? », avec les touches actuelles. Start, Entrée ou un flipper les gardent et l'assistant continue ; Exit ou « Modifier mes boutons » ouvre le relevé. Le compte à rebours est toujours visible et ne reste plus figé pendant le téléchargement de Visual Pinball X : le clavier marche tout de suite, et une borne à Pinscape revient au relevé par un bouton de son joystick dès VPX installé.
- Boutons de la borne : au récapitulatif, « Valider » est grisé tant qu'un bouton modifié n'a pas été pressé, avec dessous ceux qui restent (« Faire : Start ○ · Exit ○ »). « Tout relever » devient « Tout modifier ».

### 0.1.13-essai.14 · 2026-11-16

- Pinball FX (bêta) : Cyber Pinball lance aussi les tables de Pinball FX, acheté sur Steam ou Epic. Menu système > Tables > Ajouter une table > « Tables de Pinball FX » : choisissez celles que vous possédez, elles rejoignent la roue avec leurs collections, favoris et statistiques. Un appui long sur Exit (2 s) ferme le jeu et revient au front-end. Pas encore installé : « Installer Pinball FX » ouvre Steam (ou Epic) sur son installation, et la liste des tables apparaît dès que le jeu est prêt. Ce que Pinball FX ne fournit pas (scores, partie avec un ami, réalité virtuelle…) reste grisé sur la fiche, avec la raison.

### 0.1.13-essai.13 · 2026-11-16

- Avis et propositions (Menu système > Cyber Pinball) : un tableau public des idées et des problèmes signalés par les joueurs, les plus demandés en tête. On vote pour une proposition existante ou on en publie une nouvelle (au clavier à l'écran ou au téléphone) ; les propositions proches s'affichent pendant qu'on écrit. On y arrive aussi depuis l'écran d'une partie échouée (« Flipper : signaler ce problème »), la fiche technique (« Envoyer un rapport » > « À l'équipe de Cyber Pinball ») et le menu ⋮ du téléphone. Au premier plantage de VPX, Cyber Pinball demande s'il peut envoyer les rapports de plantage ; ils partent chiffrés, lisibles par l'équipe seule.

### 0.1.13-essai.12 · 2026-11-16

- Boutons de la borne : la croix d'une manette (I-PAC, Pinscape Pico ou carte à Raspberry Pico réglés en manette XInput) se relève comme un bouton. Deux cartes de boutons identiques sont signalées à l'étape « Boutons » et dans la Santé de la borne : Windows peut les intervertir d'un démarrage à l'autre.

### 0.1.13-essai.11 · 2026-11-16

- Mise à jour de Cyber Pinball : « Versions reçues » choisit entre les versions finales et les préversions. Pour qui maintient Cyber Pinball, un canal d'essai privé ajoute les « Essais privés », que seules ses bornes voient. Une borne ne revient jamais à une version plus ancienne.
- Changer de langue ne laisse plus de texte dans l'ancienne : « Ce qu'il manque pour jouer » sur la fiche (« Reprendre : étape 3 sur 4 »), la liste d'attente, l'Activité récente, les téléchargements et leur journal, les médias refusés de la recherche web et l'orientation des écrans se disent dans la langue choisie, y compris ce qui a été noté avant la mise à jour.
- Communauté : l'avatar de chaque joueur se voit partout, ami ou non (Joueurs en ligne, salons, classements, profils publics, demandes d'ami). Un joueur bloqué ne reçoit rien ; « Apparaître en ligne pour tous » s'applique toujours.

### 0.1.13-essai.10 · 2026-11-15

- L’installeur parle français ou anglais : une petite fenêtre propose la langue dès le début (celle de Windows par défaut), et ce choix devient aussi celui de Cyber Pinball. Pages, conditions d’utilisation et désinstalleur suivent ; `/LANGUE=fr` ou `/LANGUE=en` pour une installation en ligne de commande.

### 0.1.13-essai.9 · 2026-11-15

- Les scores écrits dans l’interface (Mes amis, messagerie, activité) suivent la langue de la borne : « 3 215 480 250 » en français au lieu de « 3,215,480,250 ». Le catalogue en ligne donne aussi la taille des fichiers dans la langue de la borne (« 381 Mo » au lieu de « 381.1 MB »).

### 0.1.13-essai.8 · 2026-11-15

- Télécommande du téléphone : sur Android, le raccourci de l'écran d'accueil retrouve la borne même quand le routeur change son adresse, sans scanner le QR. Le téléphone le propose une fois (puis dans son menu ⋮) ; il passe par t.cyberpinball.com, qui ne voit ni la clé du téléphone ni l'adresse de la borne : tout est chiffré. Se coupe dans Menu système > Borne > Télécommande du téléphone.

### 0.1.13-essai.7 · 2026-11-14

- Sauvegardes : choisir un niveau dans « Sauvegarder maintenant » suit de nouveau les flippers, sans attente ni appui perdu ; sur le plan d'une restauration, inclure ou exclure une partie est immédiat.

### 0.1.13-essai.6 · 2026-11-14

- Réalité virtuelle : le calage en partie est vérifié ; s'il n'a pas pris, l'étape le dit au lieu d'afficher « Borne calée ».
- Réalité virtuelle : après une mise en veille du casque en pleine partie, la table revient seule à sa place ; casque posé, plus de relances en boucle ; une table dont les réglages demandent le SMAA (refusé par VPX dans le casque) passe en FXAA pour la partie dans le casque, sans toucher à ses réglages.

### 0.1.13-essai.5 · 2026-11-14

- Réalité virtuelle : une session du casque qui échoue au démarrage ne fait plus croire à une limite fixe ni à un calage périmé, et Cyber Pinball ne prend plus Air Link pour le câble au début d'une connexion. Si une partie dans le casque se ferme brutalement avec la correction de la table, les suivantes se lancent sans elle jusqu'à la prochaine mise à jour.

### 0.1.13-essai.4 · 2026-11-14

- Réalité virtuelle : en pleine partie, quand on retire et remet le casque, la table reste à sa place sur la borne (le Quest refait la pièce, Cyber Pinball corrige VPX aussitôt).

### 0.1.13-essai.3 · 2026-11-14

- Réalité virtuelle : Link coupé puis revenu, Cyber Pinball retrouve seul la mesure de la pièce ; la borne n'est plus jamais déplacée d'après la limite d'une connexion passée.

### 0.1.13-essai.2 · 2026-11-13

- Réalité virtuelle : une borne calée avant cette version le dit au premier port du casque et propose le calage une fois ; ensuite elle se replace seule.

### 0.1.13-essai.1 · 2026-11-13

- Réalité virtuelle en Air Link : la borne ne suit plus la tête quand on remet le casque. Cyber Pinball reconnaît la remise de la pièce par le Quest, mesurée sur la tête au moment même, et remet la borne en place aussitôt, dans le front-end comme en partie, hauteur comprise ; la limite du Quest, relue au besoin par une session neuve (un court noir), le confirme. Les gestes du casque tenu en main ne déplacent plus rien.
- Salons : les phrases préparées se règlent (Réglages de la communauté > Phrases préparées, ou « Gérer les phrases… » depuis « Écrire dans le salon ») : ajouter au clavier à l'écran ou au téléphone, modifier, monter, descendre, supprimer, rétablir celles d'origine. `{table}` y devient la table choisie dans la roue. Le téléphone propose les mêmes, « Merci ! » compris.
- Vision 3D avec la Kinect : la perspective suit la tête dès le début de la partie. La Kinect s'allume maintenant dès le Start, pendant le chargement de la table, quand vous bougez encore (elle ne repère un joueur qu'en mouvement), et reste allumée deux minutes après la partie pour la suivante. L'écran Vision 3D dit au bout de combien de temps la tête a été suivie à la dernière partie.

## 0.1.12

- Position du DMD en partie : une largeur, une hauteur ou un format changés remplissent aussitôt la nouvelle place, sans bandes noires ni DMD resté petit dans un coin, sans attendre la partie suivante.

### 0.1.12-essai.15 · 2026-11-13

- Joueurs en ligne : la liste montre tous les joueurs que votre borne a croisés, même hors ligne. Ceux en ligne viennent d'abord (« En ligne en France », « En ligne ailleurs »), leur pastille cerclée de vert, avec dessous ce qu'ils font (« En partie », « En ligne ») ; les autres suivent dans « Hors ligne », vos amis d'abord, avec la dernière fois qu'on les a vus.
- Le drapeau de chaque joueur est devant son nom ; un joueur qui n'a pas dit son pays a le drapeau Cyber Pinball, une bille comète (joueurs, classements, salons).
- Écrire dans le salon : les derniers messages restent au-dessus des phrases préparées, pour répondre en sachant ce qui vient d'être dit ; le QR code du téléphone reprend sa taille normale, sous les phrases.

### 0.1.12-essai.14 · 2026-11-13

- Fiche de la table : la ligne « PuP-Pack » apparaît dès que la table a un pack, même sans options à choisir ; Start ouvre sa partie, où il se désactive.

### 0.1.12-essai.13 · 2026-11-13

- Tables qui plantaient VPX au lancement (« 0xC0000005, accès mémoire interdit ») à cause d’un fronton vide : un fichier .directb2s sans aucune image, souvent laissé par un autre front-end de borne (vu sur Indiana Jones venue d’une installation PinUP Popper). Le plugin du fronton de VPX s’arrête dessus dès la première image. Cyber Pinball met maintenant ce fichier à la corbeille de lui-même, à l’installation et avant chaque partie : la table se joue, avec son PuP-Pack. Le médecin de la table le signale aussi (« Fronton sans image »).
- Réalité virtuelle (Quest en limite de pièce) : la borne reste sur la vraie quand Link déplace la pièce. Cyber Pinball relit la limite du Quest et remet la borne en place tout seul, sans geste ni manettes ; si la limite a été redessinée, le calage est proposé une fois. L'option « Recalage automatique » (manettes posées sur la barre) disparaît : la borne se replace désormais seule sur le contour de la pièce. Quand Air Link refait la pièce au retour du casque, Cyber Pinball mesure le déplacement sur la tête elle-même et remet la borne en place, hauteur comprise, sans proposer le calage si la tête le confirme.
- Réalité virtuelle : quand le Quest déplace la pièce en remettant le casque (fréquent en Air Link), Cyber Pinball s'en aperçoit : la borne se replace sur la limite du Quest quand la position de la tête le confirme, sinon le calage s'ouvre en le disant.
- Réalité virtuelle : le relevé du casque démarre enfin avec le logiciel actuel de Meta (il cherchait un fichier sous un autre nom).

### 0.1.12-essai.12 · 2026-11-13

- Position du DMD en partie : masquer puis réafficher le DMD agit tout de suite, sans relancer la table (avant, un DMD masqué ne revenait qu'à la partie suivante). Le cadre qui montre le DMD descend maintenant jusqu'au bas de l'écran, et quand VPX n'a pas de fenêtre pour le DMD, il montre un aperçu de la place qu'il prendra.
- Réalité virtuelle : Cyber Pinball garde à VPX la minuterie précise de Windows pendant toute la partie dans le casque, et ne capture plus de fenêtre cachée de VPX : c'est à cette capture, huit secondes après le début, que les parties tombaient à 28 images par seconde sur toutes les tables. Le journal dit après chaque partie si la cadence a été bridée à un palier et si la minuterie a tenu.
- Réalité virtuelle : quitter une partie casque retiré fige VPX, qui attend une image que le casque ne demande plus ; Cyber Pinball le ferme comme avant, et le journal dit maintenant que la partie était finie, pas plantée.

### 0.1.12-essai.10 · 2026-11-13

- Ajouter une table > « Depuis une autre installation… » : une table rangée dans son propre dossier (`Tables\<Nom>\`), à n'importe quelle profondeur, arrive maintenant avec tout ce dossier, son PuP-Pack, sa ROM (même décompressée), sa sauvegarde, ses couleurs, ses sons, sa musique et tous ses médias (vidéo de chargement, topper…), retrouvés sous tous les noms que PinUP Popper, PinballX ou PinballY leur donnent. Les journaux, rapports de plantage et archives d'origine ne sont plus copiés.
- « Depuis une autre installation… » montre d'abord les tables réellement jouées : celles de vos listes de lecture PinUP Popper (ou activées dans PinballX et PinballY), avec le nom de leurs listes. « Cocher la liste » les coche toutes d'un coup ; « Montrer toutes les tables du disque » ajoute les copies et anciennes versions.

### 0.1.12-essai.7 · 2026-11-13

- Réalité virtuelle : les manettes dessinées, la commande à actionner en vert, aussi dans la pause en partie (« Caler la borne »), à chaque étape de l'assistant des manettes, et dans la légende du menu du casque.

### 0.1.12-essai.6 · 2026-11-13

- Réalité virtuelle : le calage de la borne montre les manettes dessinées, la commande à actionner en vert, et rappelle en bas qu'on peut recaler à tout moment en enfonçant les deux sticks 3 s. Le geste est expliqué de la même façon au premier port du casque et quand on tient les gâchettes à sa place.

### 0.1.12-essai.5 · 2026-11-13

- Roue des tables : les MagnaSave changent de collection sans plus afficher la liste des collections par-dessus les tables ; seul le repère sous le titre change. La liste complète s'ouvre par le médaillon Collections.

### 0.1.12-essai.4 · 2026-11-13

- Boutons : un bouton de la borne peut mener directement au bureau Windows (Menu système > Borne > Configuration de la borne > Boutons de l'interface > « Bureau Windows », facultatif). Un appui, de n'importe quel écran du front-end, libère tous les écrans du PC ; s'il s'agit d'un bouton de joystick (Pinscape, encodeur en mode manette), un nouvel appui au bureau ramène le front-end.

### 0.1.12-essai.3 · 2026-11-13

- Réalité virtuelle : en partie, les deux gâchettes pressées ensemble à l'étape « Caler la borne » ne calent qu'une fois. Dans le front-end, tenir les deux gâchettes rappelle que le geste se fait avec les deux sticks.

### 0.1.12-essai.2 · 2026-11-13

- Roue des tables : nouveau médaillon Collections, après le Juke-box et la Communauté, avec son étoile animée. Start ouvre la liste de vos collections (Toutes, Favoris, Récentes, fabricants, décennies, les vôtres) ; Start sur l'une l'affiche sur la roue, Exit revient au médaillon. Choisi, il montre son affiche au plateau et au fronton. Il se masque dans Menu système > Tables > Roue.

### 0.1.12-essai.1 · 2026-11-13

- Réalité virtuelle : le journal relève ce que le casque transmet (limite de la pièce, position de la tête et des manettes, chaque bouton), dans le front-end comme en partie, pour préparer un calage qui tienne d'une connexion de Link à l'autre. Rien ne change à l'usage.

## 0.1.11

### 0.1.11-essai.53 · 2026-11-13

- Réalité virtuelle : nouvelle option « Recalage automatique » (Menu système > Borne > Réalité virtuelle, désactivée par défaut) : les deux manettes posées aux coins inférieurs de la table, immobiles une seconde, et la borne se recale d'elle-même, dans le front-end. Jamais avec les manettes en main.

### 0.1.11-essai.52 · 2026-11-13

- Réalité virtuelle : quand la limite du Quest change (limite fixe ou de pièce, ou une autre taille), le calage de la borne est proposé une seule fois dans le front-end. Le journal dit après chaque partie et chaque recalage si la pièce est restée en place ou de combien elle s'est déplacée.

### 0.1.11-essai.51 · 2026-11-13

- Réalité virtuelle : à l'étape « Caler la borne » en partie, une gâchette enfoncée à fond ne cale plus deux fois de suite ; le journal dit, en fin de partie, quelles commandes des manettes sont arrivées.
- Réalité virtuelle : les deux joysticks tenus 3 s ouvrent le calage de la borne aussi depuis l’écran « Manettes du casque », qui se ferme sans rien changer ; chaque étape du geste est écrite au journal.

### 0.1.11-essai.50 · 2026-11-13

- Menus : les flippers suivent toujours l'ordre de l'écran, de haut en bas : les onglets, puis la liste, puis les actions, sans remonter aux onglets depuis le bas de la liste (Classements, Joueurs en ligne). Un réglage qu'on fait défiler (la période des Classements, un filtre, une option) garde le choix sur lui à chaque appui, et revenir d'un écran (le tableau d'une table, un profil) ramène le choix sur l'élément d'où l'on était parti.

### 0.1.11-essai.49 · 2026-11-13

- Réalité virtuelle : retirer le casque dans le front-end ne relance plus le front-end du casque ; il reprend là où il était quand le casque revient, sans repasser par l'accueil de Meta Horizon Link.
- Roue des tables : en faisant défiler vite, les médaillons ne se dédoublent plus (le halo vert de la table choisie glisse maintenant toujours avec elle), et chaque appui demande trois fois moins de travail à l'affichage : la roue suit mieux les rafales.

### 0.1.11-essai.48 · 2026-11-13

- Communauté : la porte « Classements » de l'accueil ouvre les classements de toutes vos tables (le premier de chacune, son score, votre place), en onglets Cette borne, Amis, National et Mondial, sur la période de votre choix ; elle n'ouvre plus le tableau d'une seule table, celle restée choisie dans la roue. Un salon vide dit simplement « Rien de neuf pour l'instant ».

### 0.1.11-essai.47 · 2026-11-13

- Tables Williams et Bally des années 1990 (Medieval Madness, Terminator 2, La Famille Addams…) : elles ne refont plus leur test « TESTING… » de plusieurs secondes avant chaque partie. Le réglage « Démarrage rapide des ROM » (Réglages de VPX, onglet « Essentiels ») est activé d’office, sauf si vous l’aviez déjà choisi ; règles et scores inchangés.

### 0.1.11-essai.46 · 2026-11-13

- Réalité virtuelle : dans Menu système > Borne, la ligne de la réalité virtuelle montre de nouveau si elle est activée, avec son badge Bêta. Le calage ne s'ouvre plus de lui-même au premier port du casque : seulement quand le casque est remis en limite fixe.

### 0.1.11-essai.45 · 2026-11-13

- Ouverture sur une borne au playfield vertical : en sortant de l'animation, le plateau ne passe plus un instant en paysage (ni à la fin d'une partie), et l'accord du souffle de l'ouverture tombe pile sur l'explosion du plateau au lieu d'arriver avant.
- Configuration de la borne : chaque écran dit maintenant, sous « Quitter sans enregistrer », le geste qui en sort à cette étape (Exit maintenu 2 s, ou toute touche maintenue 3 s pendant le relevé des boutons). Un bouton de la borne peut aussi lui être affecté (Boutons de l'interface > « Quitter sans enregistrer ») : un appui pose la question, un second sort sans rien changer, à toute étape, assistant complet ou étape seule.
- Boutons : un bouton de la borne déjà pris par un autre rôle n'est plus refusé ; il passe au nouveau rôle, l'ancien est vidé et l'écran le dit (redemandé s'il est obligatoire). Une borne dont tous les boutons sont pris peut ainsi en échanger.

### 0.1.11-essai.44 · 2026-11-13

- Juke-box sur plusieurs sorties : le son ne ralentit et n'accélère plus. Chaque sortie a maintenant sa propre lecture du morceau, cadencée par sa carte son, et toutes restent alignées. Dans la gestion du Juke-box, la tuile choisie en haut (Importer de YouTube, Nouvelle playlist, Compte YouTube, Réglages du Juke-box) se voit enfin : cadre vert et fond teinté.

### 0.1.11-essai.43 · 2026-11-13

- Communauté : quand le médaillon est choisi dans la roue, son affiche apparaît derrière la roue et sur le fronton, comme celle du Juke-box : le nombre de joueurs en ligne, ceux de votre pays et vos amis, le salon de votre pays avec sa dernière ligne, et les amis en ligne.

### 0.1.11-essai.42 · 2026-11-13

- Réglages du Juke-box : une rubrique à part (Menu système > Médias > Réglages du Juke-box, et en tête de la gestion du Juke-box) réunit ses réglages. Le Juke-box peut jouer sur plusieurs sorties à la fois (le fronton, l'écran du playfield, un caisson…), chacune avec son volume, un profil (complet, basses seules, médiums et aigus, ou vos basses, médiums et aigus de −12 à +12 dB) et un retard ; « Écouter cette sortie » joue cinq secondes sur elle seule. Tout s'entend aussitôt, même sur le morceau en cours. Le visualiseur du DMD et le médaillon dans la roue s'y règlent aussi.

### 0.1.11-essai.41 · 2026-11-13

- Communauté : l'accueil a aussi une porte « Mes amis » ; « Écrire dans le salon » montre le QR code du téléphone, et les phrases préparées sont des badges les uns à côté des autres, qu'on choisit d'un appui.

### 0.1.11-essai.40 · 2026-11-13

- Juke-box : le premier morceau joué après le démarrage sortait par la sortie par défaut de Windows (souvent les haut-parleurs de l'écran du playfield) au lieu de celle du fronton ; il suit maintenant la sortie de la borne, et le journal note sur quelle sortie joue chaque morceau.

### 0.1.11-essai.39 · 2026-11-13

- Réalité virtuelle : quand le Quest est en limite fixe, la borne dit une fois comment passer en limite de pièce, qui garde mieux la borne en place quand le casque est remis.

### 0.1.11-essai.38 · 2026-11-13

- Juke-box : la lueur du fil vert de la barre de progression n'est plus coupée net par un rectangle sombre ; elle s'éteint en douceur.

### 0.1.11-essai.37 · 2026-11-13

- Réalité virtuelle : sur l'écran « Mettez le casque », Exit de la borne arrête bien la partie et ramène à la roue (comme Échap et Ctrl+Maj+K) ; les deux consignes du bas sont sur deux lignes.

### 0.1.11-essai.36 · 2026-11-13

- Médaillons vivants : dans la roue, le médaillon du Juke-box s'anime (trois fils lumineux ondulent autour de la note) et celui de la Communauté aussi (des bulles de discussion avec des emojis montent derrière le joueur). Seul le médaillon au centre bouge, ses voisins restent immobiles.
- Juke-box : le médaillon animé en tête de l'écran, ses fils qui traversent l'affiche du fronton, et une barre de progression en fil vert, avec une étincelle en tête de lecture.

### 0.1.11-essai.34 · 2026-11-13

- Modération des salons : sur une ligne, « Signaler ce message » avec sa raison ; le signalement part chiffré aux seuls modérateurs, et le joueur signalé ne sait pas qui. Les modérateurs (une charte signée par le projet, livrée avec Cyber Pinball) ont Menu système > Amis > Modération : la file des signalements, le contexte, et les décisions (masquer le message, sourdine 1 h, 24 h ou 7 jours, exclure, lever, classer sans suite), appliquées par toutes les bornes ; ils posent aussi le sujet de chaque salon. Un joueur sanctionné lit toujours, et voit pourquoi il ne peut plus écrire et jusqu'à quand.

### 0.1.11-essai.33 · 2026-11-13

- Salons par pays : un salon de discussion public par pays, plus « Monde », depuis la porte du salon dans l'accueil Communauté. Un journal à l'ancienne, une ligne par message, avec l'heure, le drapeau et le pseudo de chacun, et les présents à côté. On écrit avec des phrases d'un appui, le clavier à l'écran ou le téléphone, après avoir accepté une fois les règles des salons ; une ligne toutes les 3 secondes au plus, et les mots grossiers sont masqués (réglable). Une ligne qui vous cite (@votre pseudo) s'annonce par une notification, même en partie si vous le voulez. Start sur une ligne : répondre, voir le profil, demande d'ami, ignorer ce joueur ou le bloquer. Tous les réglages sont dans Menu système > Amis > Réglages de la communauté.
- Téléphone : la partie « Joueurs » de la Communauté montre bien les autres joueurs en ligne (la préversion précédente ne gardait que vos amis), et une partie « Salon » permet de lire et d'écrire dans le salon.

### 0.1.11-essai.32 · 2026-11-13

- Communauté : un médaillon dans la roue, juste après le Juke-box, ouvre « Joueurs en ligne », vos messages et les classements. « Joueurs en ligne » (aussi en tête de Menu système > Amis) montre tous les joueurs connectés, amis ou non : vos amis d'abord, puis ceux de votre pays, puis les autres, avec leur drapeau et « En ligne » ou « En partie » ; jamais leur table, qui reste entre amis. MagnaSave passe de Tous à Mon pays, À proximité et Mêmes tables ; Start ouvre le profil du joueur. Pour ne plus apparaître aux autres : « Ne plus apparaître en ligne pour tous » dans Partage et réseau (vos amis vous voient toujours). Au téléphone, l'onglet Communauté a une partie « Joueurs ».

### 0.1.11-essai.31 · 2026-11-12

- Volume du jeu réglable depuis la borne : trois nouveaux boutons facultatifs dans l'étape « Boutons », « Porte du monnayeur », « Porte : bouton − » et « Porte : bouton + ». Porte ouverte, − et + montent ou baissent le volume de la ROM elle-même (WPC, Stern, Data East), sans toucher aux bruits mécaniques de la table, et la machine le garde d'une partie à l'autre : de quoi remonter une table trop faible comme Medieval Madness. Sans ces boutons, Fin, 8 et 9 au clavier font toujours la même chose.

### 0.1.11-essai.30 · 2026-11-12

- Réalité virtuelle : dans le front-end du casque, la caisse a une vraie barre avant en tôle qui coiffe le coin, avec des rails et des pieds en noir vert métallisé ; vitre, rails et barre sont au même niveau et l'écran du plateau est au ras de la vitre. La tirette a une poignée en champignon.

### 0.1.11-essai.29 · 2026-11-12

- Réalité virtuelle : recaler la borne d'un geste, à tout moment, dans le front-end comme en pleine partie : les deux joysticks enfoncés ensemble 3 s (une jauge se remplit ; un appui court ne fait rien). En partie, la partie se met en pause, on pose les manettes sur les coins de la vraie barre avant, gâchette, et on reprend où on en était ; « Caler la borne » est aussi dans le menu de la pause. Quand le casque est remis après avoir été retiré et que le Quest est en limite fixe (il déplace alors la pièce à chaque fois), le calage est proposé d'office. « Lancer la bille » passe sur le bouton Y.

### 0.1.11-essai.28 · 2026-11-12

- Amis et classements : « Vu il y a… » donne la dernière fois que chaque joueur était vraiment en ligne. Avant, tous les joueurs de l’annuaire semblaient vus au même moment (celui où une autre borne avait relayé la liste), et ceux qui ne revenaient plus n’en sortaient jamais ; les dates déjà faussées sont corrigées d’elles-mêmes.

### 0.1.11-essai.27 · 2026-11-12

- Premier lancement d’une borne à Pinscape ou à encodeur en mode manette : Visual Pinball X s’installe dès l’ouverture de l’assistant, et le relevé des boutons attend la fin de l’installation. Les boutons et le lanceur de la borne se relèvent directement, sans clavier.
- L’installeur installe le runtime Visual C++ de Microsoft s’il manque à Windows (Windows demande votre accord une fois), pendant que vous avez la souris en main : sur un Windows neuf, VPX démarre et les boutons d’un Pinscape sont lus dès le premier lancement.
- VPX ou son runtime installés depuis le front-end : un Pinscape vu pour la première fois est aussitôt lu, et le front-end dit où relever ses boutons.

### 0.1.11-essai.26 · 2026-11-12

- Jouer et enregistrer : le cercle rouge du balancier de VPX (tilt simulé de l'accéléromètre) n'apparaît plus dans les vidéos. Pendant la prise, les secousses bougent la bille mais ne font pas tilter ; tout redevient normal à la partie suivante.

### 0.1.11-essai.25 · 2026-11-12

- DMD à la couleur de la table : la couleur des points vient d'abord du média de l'écran du DMD (FullDMD, ou capture du DMD de la machine), plus proche du vrai DMD que le fronton ; sans couleur là, celle du fronton. L'ambiance du front-end garde la couleur du fronton.

### 0.1.11-essai.24 · 2026-11-12

- Réalité virtuelle : au retour d'une partie, les écrans du front-end reviennent toujours dans le casque (ils disparaissaient après la première partie). Le décor ne scintille plus (barre avant, inscriptions des flancs), le plateau est presque à fleur de la caisse, et la tête du fronton, légèrement évasée vers le haut et vers l'avant, repose sur la caisse.

### 0.1.11-essai.23 · 2026-11-12

- Réalité virtuelle : quand une partie part dans le casque alors qu'il n'est pas sur la tête, le playfield et le fronton de la borne le disent en grand (« Partie dans le casque · Mettez le casque »), avec comment arrêter ou jouer sur les écrans. VPX attend le casque pour démarrer la table : sans cette consigne, le chargement semblait bloqué.
- Roue : l'anneau de la table choisie est bien fermé (plus de fente sombre en haut), et le halo du pointeur n'est plus coupé.

### 0.1.11-essai.22 · 2026-11-12

- Tables qui proposent leurs options au premier lancement (The Addams Family VPW : « TABLE OPTIONS MENU ») : la fenêtre d'options est validée telle quelle et la partie se joue. Avant, « La partie n'a pas pu se dérouler » revenait à chaque lancement et la table ne se jouait jamais.

### 0.1.11-essai.21 · 2026-11-12

- DMD sur la roue, Position du DMD en partie et disposition des écrans : la largeur et la hauteur grandissent et rétrécissent des deux côtés à la fois, la zone reste en place (un pixel d'un côté, le suivant de l'autre).

### 0.1.11-essai.20 · 2026-11-12

- Jouer et enregistrer : le compte à rebours et le compteur de la prise passent en bas à gauche du plateau, côté flippers, là où se porte le regard ; ils n'apparaissent jamais dans la vidéo. Les vidéos à 60 images par seconde pèsent deux fois moins (environ 200 Mo pour 30 s en 4K au lieu de 370), à qualité égale.

### 0.1.11-essai.19 · 2026-11-12

- Roue : les logos animés restent fixes hors du centre, comme prévu (dans la préversion précédente, la page refusait de lire leur fichier et tous restaient animés).

### 0.1.11-essai.18 · 2026-11-12

- Jouer et enregistrer : la vidéo du plateau est filmée à 60 images par seconde, la bille glisse au lieu de sauter. La capture passe par la carte graphique : une borne 4K ne dépassait pas 20 à 25 images par seconde. La cadence réellement obtenue s'affiche sur l'aperçu de la prise.
- DMD sur la roue et Position du DMD en partie : « Taille » devient « Largeur » et « Hauteur », qui se règlent chacune seule. « Format » dit alors les proportions du moment (« Libre · 4,4:1 ») ; un flipper à gauche y rend le 4:1.
- DMD : plus de bandes noires quand sa place n'est pas en 4:1. Dans le front-end, les points remplissent toute la place réglée ; en partie, le DMD de VPX remplit sa fenêtre dès la partie suivante. Un écran 16:9 entier garde un DMD à ses proportions, au milieu.

### 0.1.11-essai.16 · 2026-11-12

- Crédits de la communauté : la fiche d'une table a une entrée « Crédits » qui dit qui a fait la table, son fronton, son PuP-Pack, ses couleurs et ses sons, ses médias et ses règles, d'après la base VPS. Start sur une ligne montre tous ses auteurs et la page d'où vient la pièce, en QR code à viser au téléphone. Un auteur inconnu reste affiché, grisé, sans nom deviné.
- Crédits de la communauté : la roue cite l'auteur principal de la table (« Data East · 1990 · par TastyWasps »), et Menu système > Cyber Pinball > « La communauté » rassemble les auteurs de vos tables, du plus présent au moins présent, puis les logiciels et les sites. Les pièces installées depuis le catalogue gardent désormais leurs auteurs.
- Mode attente : une ligne discrète en bas cite les auteurs de la table montrée. Tous ses réglages sont réunis dans Menu système > Médias > « Médias, son et attente » > « Mode attente » : délai, table suivante, son, crédits (affichés ou masqués) et horaire de la borne.

### 0.1.11-essai.15 · 2026-11-12

- Réalité virtuelle : dans le front-end du casque, les écrans prennent place dans une vraie caisse de flipper habillée (flancs CYBER PINBALL, boutons lumineux, porte, pieds), posée dans une capsule ouverte sur un ciel de nébuleuses et d'étoiles. Après « Caler la borne », la caisse prend la largeur de votre barre avant.

### 0.1.11-essai.14 · 2026-11-12

- Télécommande du téléphone : les navigateurs d'Android ne trouvent pas ce nom. Le téléphone reste sur l'adresse IP de la borne et le dit, aussi dans son menu ⋮ (« Adresse de la borne ») ; la Santé de la borne le dit aussi.

### 0.1.11-essai.13 · 2026-11-12

- DMD sur la roue : la position, la taille et le format se règlent de nouveau. La ligne choisie restait ouverte un instant puis se refermait d'elle-même, et un flipper relâché déplaçait le DMD d'un pixel de trop.

### 0.1.11-essai.12 · 2026-11-12

- Roue : tous ses réglages sont réunis dans Menu système > Tables > Roue (présentation, ordre des tables, table au démarrage, Start sur la roue, couleur de chaque table, Juke-box dans la roue) ; « Médias, son et attente » garde le son, l'attente et le DMD.
- Roue : les logos animés ne s'animent plus tous à la fois. Seul celui de la table choisie bouge, ses voisins restent sur leur première image ; « Logos animés : tous » (Menu système > Tables > Roue) les anime tous comme avant.

### 0.1.11-essai.11 · 2026-11-12

- Réalité virtuelle (BÊTA) : toute table montre un fronton et un DMD dans le casque. Le DMD de la table (PinMAME, FlexDMD, UltraDMD) s'affiche dans une bande sous le fronton ; à défaut de PuP-Pack ou de .directb2s, l'image du fronton et du DMD de la table prend le relais. Les tables ne montrent plus leur meuble de cabine devant le fronton. Le cadre DMD de la pièce VR d'une table (City Hunter) n'est plus gris : il montre l'écran DMD du PuP-Pack, ou à défaut l'image du DMD de la table. Chaque écran (fronton, DMD) remplit sa place, sans déformation, pour toute table : Cyber Pinball apprend la forme du PuP-Pack dès la première partie et signale dans la Santé de la borne un écran mal rempli. En dernier recours, dans la pause : « Ajuster les écrans » (position aux joysticks, taille aux poignées, A pour garder), réglage gardé pour la table. Le DMD des scores (ROM, FlexDMD, UltraDMD) n'est plus jamais caché : il s'affiche par-dessus le full DMD du PuP-Pack (2001), ou seul sous le fronton, et plus jamais sur l'illustration du fronton.

### 0.1.11-essai.10 · 2026-11-12

- Réalité virtuelle : casque éteint ou non relié, la partie démarre aussitôt en mode normal, avec le message « Casque non détecté : partie en mode normal » ; l'option reste activée.
- Réalité virtuelle : tous les réglages du casque sont réunis dans Menu système > Borne > Réalité virtuelle : l'activation, « Caler la borne », « Manettes du casque » et la nouvelle « Recopie sur le playfield » (éteinte par défaut : l'écran du plateau garde Cyber Pinball pendant une partie dans le casque).

### 0.1.11-essai.9 · 2026-11-12

- Médias du jeu, propositions : sur un écran en largeur, la carte choisie tient toujours entière dans la liste, et le détail en dessous garde la même hauteur d'une carte à l'autre.

### 0.1.11-essai.8 · 2026-11-12

- Jouer et enregistrer : la vidéo du plateau est filmée en 4K, à la netteté de la partie (elle s'arrêtait au 1080p). La qualité se règle dans « Jouer et enregistrer » > « Qualité de la vidéo » ou dans Menu système > Médias > « Médias, son et attente » : 4K, 1440p, 1080p ou 720p, avec le poids d'une prise ; jamais au-delà de l'écran.

### 0.1.11-essai.7 · 2026-11-12

- Médias du jeu, propositions : « Chercher plus » élargit la recherche sur VPUniverse et VPForums (jusqu'à 10 pages, toutes les éditions du jeu, titres approchés, marqués comme tels).
- Médias du jeu, propositions : « Animés seulement » ne garde que les vidéos et les wheels animées (APNG, GIF) ; VPUniverse cherche alors dans sa catégorie de wheels animées.
- Médias du jeu, propositions : « Ajouter des mots à la recherche… » précise la recherche par un style, un auteur, une couleur (« tarcisio », « diagonal », « glass orb »…), sur les sites comme sur le web.
- Médias du jeu, propositions : les wheels, toppers et packs que la base VPS range sous le jeu sont proposés d'office, même introuvables par leur titre, et ceux de VPForums sans compte.

### 0.1.11-essai.6 · 2026-11-12

- Ajouter une table : le catalogue répond aussitôt aux boutons. Les pages s'affichent sans attendre leurs vignettes, qui arrivent juste après (la page suivante est préparée d'avance), et l'écran des filtres ne fige plus la borne à chaque appui.
- Ajouter une table : les filtres ne bougent plus sous le curseur en borne. Une ligne par filtre, toujours à la même place ; Start ouvre ses choix, chacun avec son nombre de jeux, au lieu de faire défiler les valeurs une à une.
- Ajouter une table : le catalogue s'ouvre sur les jeux les plus populaires (ceux pour lesquels le plus d'auteurs ont fait des tables, frontons, PuP-Packs…). Les filtres et le tri que vous choisissez sont gardés, même après un redémarrage.
- Chercher sur le web : la ligne « Vos comptes » sous la recherche donne accès directement à vpuniverse.com, vpforums.org, pinballnirvana.com et pinsound-community.org. Connecté, la pastille cherche le titre sur le site ; pas encore, elle ouvre sa page de connexion.

### 0.1.11-essai.5 · 2026-11-12

- Conditions d’utilisation : la borne les présente au démarrage tant qu’elles ne sont pas acceptées, une page par partie, aux boutons (contenus de tiers et droit d’auteur, partage entre bornes, usage commercial, santé, absence de garantie). Elles restent à lire dans Menu système > Cyber Pinball > Conditions d’utilisation ; le prochain installeur les fera accepter avant d’installer.

### 0.1.11-essai.4 · 2026-11-12

- Roue : l'anneau se cale sur le chrome du médaillon pour toute wheel ajoutée ou remplacée, sans se laisser tromper par une ombre portée, une lueur autour du médaillon ou un titre qui déborde.

### 0.1.11-essai.3 · 2026-11-12

- Relance par Start : Cyber Pinball fermé, ou passé sur le bureau Windows, un appui long (2 s) sur le bouton Start de la borne le rouvre. Pour une borne dont Start est un bouton de joystick (Pinscape, encodeur en mode manette) ; réglable dans Menu système > Borne > « Relance par Start ».

### 0.1.11-essai.1 · 2026-11-12

- Télécommande du téléphone : Cyber Pinball annonce son nom sur le réseau local, cyberpinball.local (cyberpinball-2.local si une autre borne le porte). Un iPhone gardé passe par ce nom et retrouve la borne même si le routeur lui donne une autre adresse ; refaites une fois son raccourci quand la page le propose.
- Télécommande du téléphone : sans la borne (autre Wi-Fi, borne éteinte), la page dit « Borne injoignable » et se reconnecte seule dès que la borne répond, sans actualiser ni rescanner le QR.

## 0.1.10

### 0.1.10-essai.6 · 2026-11-12

- Roue : l'anneau reste sur le bord des médaillons dont le titre déborde du disque, et l'étincelle continue bien de tourner après son premier tour.

### 0.1.10-essai.5 · 2026-11-12

- Roue : l'anneau vert et l'étincelle passent derrière le médaillon choisi, collés à son bord, sans passer derrière ses voisins ; l'étincelle continue ensuite de tourner lentement. L'animation ne s'interrompt plus en cours de route.

### 0.1.10-essai.4 · 2026-11-12

- Roue : le halo vert autour du médaillon choisi revient, et l'anneau tracé par l'étincelle se pose exactement sur le bord chromé du médaillon. L'animation se rejoue à chaque nouvelle table au centre.

### 0.1.10-essai.3 · 2026-11-12

- Roue : à l'arrêt, une étincelle blanche fait le tour du médaillon choisi en traçant derrière elle un halo vert qui finit par l'entourer, puis elle continue son tour. L'éclat du médaillon s'affiche aussi sur la borne.

### 0.1.10-essai.2 · 2026-11-11

- Roue : l'anneau, l'étincelle et le halo retrouvent le dessin et le mouvement de la maquette ; seul le halo passe derrière les médaillons voisins. L'éclat qui traverse le médaillon choisi est plus lent et plus discret.

### 0.1.10-essai.1 · 2026-11-11

- Roue : l'anneau vert, son étincelle et la lueur épousent la taille de chaque médaillon, et le halo reste derrière les médaillons voisins.

## 0.1.9

### 0.1.9-essai.73 · 2026-11-11

- Télécommande du téléphone : le téléphone gardé n'a plus à rescanner le QR après une mise à jour ou une relance (la borne attend que son port se libère au lieu d'en prendre un autre), et un téléphone qui repasse par le QR remplace son entrée au lieu d'en ajouter une.
- Télécommande du téléphone : sur Android, la page passe en plein écran au premier toucher (sans barre d'adresse). Quitté exprès, il n'est plus repris de lui-même : le menu ⋮ propose « Plein écran » ou « Quitter le plein écran ».

### 0.1.9-essai.71 · 2026-11-11

- Nouvelle ouverture, celle de la maquette validée, à l'identique : les fils de lumière se tissent depuis le bas, l'étincelle monte et s'embrase au centre, « CYBER PINBALL » s'écarte en se précisant, et l'invite respire sous le fuseau. Le fronton et le DMD s'allument avec l'ignition. Elle est tracée par la carte graphique : fluide en 4K sur la borne. Les fils se croisent au centre, et quelques-uns sont verts.

### 0.1.9-essai.70 · 2026-11-11

- Télécommande du téléphone : « Gérer » le Juke-box se range clairement (ajouts, compte YouTube, playlists avec leur vignette) ; les options d'une playlist s'ouvrent depuis son menu ⋮. Le sélecteur Écouter / Gérer ne disparaît plus.

### 0.1.9-essai.68 · 2026-11-11

- Écrans de menu : titres en capitales, plus discrets, et un filet lumineux sous l'en-tête. À l'ouverture, l'écran arrive en une seconde : le filet se dessine, les lignes entrent une à une. Le halo de l'entrée choisie n'est plus coupé au bord de la liste.
- Ouverture au démarrage : un souffle léger monte avec l'étincelle et s'ouvre en accord à l'ignition (il suit le réglage des sons de l'interface, et se tait si une musique d'ouverture est choisie). Sur un PC, l'ouverture « Soie » se joue aussi, couchée en largeur, et « Redémarrer Cyber Pinball » la rejoue.
- Nouvelle Fiche technique (Menu système > Borne > « Fiche technique ») : le PC, Windows, les écrans, les contrôleurs, les logiciels et Cyber Pinball sur une page, chaque bloc avec son état ; Start ouvre le détail et l'écran qui répare.
- Un écran réglé sous la fréquence qu'il annonce (un 4K à 60 Hz qui accepte 144 Hz) est signalé, avec quoi vérifier ; Santé de la borne gagne un groupe « PC et Windows » (fréquence des écrans, redémarrage de Windows en attente, mode d'alimentation, pilote graphique ancien, mémoire).
- Envoyer un rapport de la borne sans logiciel de messagerie : le téléphone connecté le télécharge, prépare un e-mail avec le résumé ou copie le résumé ; ou sur une clé USB, ou son résumé à un ami dans la messagerie. Le rapport est anonymisé (ni nom d'utilisateur, ni nom du PC, ni adresse IP, ni noms d'amis) et peut décrire le problème.

### 0.1.9-essai.67 · 2026-11-11

- Télécommande du téléphone : elle démarre de nouveau sur une borne dont un téléphone est gardé (elle restait « Indisponible » à chaque démarrage). Si l'écoute échoue, elle se retente seule, avec un message clair.
- Les pages du DMD alternent trois effets : des fils de lumière qui courent sur chaque rangée en laissant une traînée, un volet lumineux, puis un scintillement en diagonale ; d'une table à l'autre, la nouvelle glisse dans le sens de la roue.
- Roue plus vivante : la table choisie s'éclaire d'un halo vert qui vient de derrière son médaillon, sur une lueur à la teinte de la table. À l'arrêt, un fil vert s'enroule au bord du médaillon, une étincelle en fait le tour et une lueur douce le traverse. Chaque appui lance une onde de lumière le long de l'arc des médaillons, et le nouveau titre s'écarte en arrivant. Le décor de la roue choisie ne change pas.
- Lancement d'une table : un faisceau de fils de lumière suit le logo hors du plateau, remonte sur le fronton et s'y referme, avec un éclat au moment où le logo se pose.
- Le médaillon du Juke-box est cerclé du même anneau chromé que les médaillons des tables ; une version légère s'affiche dans la roue, la pleine définition sur le fronton.

### 0.1.9-essai.66 · 2026-11-11

- Télécommande du téléphone : l'écran des tables montre le médaillon de chaque table, ou en grille l’image de son fronton, toujours à jour (une table ajoutée a les siens). Un bouton en tête change de collection, comme MagnaSave.

### 0.1.9-essai.65 · 2026-11-11

- Télécommande du téléphone : le Juke-box se pilote du téléphone, comme à la borne. Les playlists avec leurs pochettes, les morceaux, lecture et pause, précédent et suivant, aléatoire et répétition, avancer dans un morceau ; un mini-lecteur au-dessus des onglets ; « Gérer » ouvre la gestion à la borne.

### 0.1.9-essai.64 · 2026-11-11

- Télécommande du téléphone : plus de place à l’écran. Une seule barre fine en haut, avec « Clavier » quand la borne attend une saisie et le menu ⋮ (envoyer un fichier, se déconnecter) ; quatre onglets fins en bas : Écran, Menus, Communauté et Boutons.
- Télécommande du téléphone : l’onglet Communauté rassemble messages, amis et scores. Les conversations s’ouvrent en fil, les messages de l’ami à gauche et les vôtres à droite, avec réactions et phrases rapides d’un appui ; on écrit dans le front-end comme pendant une partie (si le réglage le permet). Une pastille rouge signale un message non lu.

### 0.1.9-essai.63 · 2026-11-11

- Dans le casque, Cyber Pinball prévient quand Air Link passe par un PC en Wi-Fi (des images se perdent) et conseille le câble Ethernet ou le câble USB Link ; la santé de la borne a un contrôle « Casque ». Après chaque partie, le journal donne le bilan réseau de Link et un verdict de fluidité (réseau, rendu, ou fluide).

### 0.1.9-essai.62 · 2026-11-11

- Télécommande du téléphone : le raccourci de l'écran d'accueil porte l'icône de Cyber Pinball sur une borne installée (il restait vide), nette sur iPhone comme sur Android.

### 0.1.9-essai.61 · 2026-11-11

- Télécommande du téléphone : les classements de chaque table dans la vue Scores, comme à la borne (cette borne, amis, national, mondial ; quatre périodes ; drapeaux, avatars et présence). La table choisie ou lancée à la borne s’ouvre d’abord, une autre se choisit dans la liste, aussi pendant une partie ; un classement indisponible est grisé, avec sa raison.

### 0.1.9-essai.60 · 2026-11-11

- VPX démarre sur un Windows fraîchement installé : il manquait le runtime Visual C++ de Microsoft. Cyber Pinball le détecte au démarrage et dans Santé de la borne, puis installe la version officielle de Microsoft (19 Mo, sans fenêtre) ; Windows demande votre accord une fois. Si VPX s'arrête faute d'une bibliothèque, l'écran d'échec le dit.

### 0.1.9-essai.58 · 2026-11-11

- Télécommande du téléphone : ouvrez directement n’importe quel menu. La vue Écran montre les entrées de l’écran ouvert à la borne, qu’on touche directement (sur l’écran des tables, ses tables : toucher pour choisir, encore pour Start) ; la vue Menus range tous les menus comme le menu système et en ouvre un d’un toucher ; la vue Boutons garde les boutons de la borne. Pendant une partie, seuls les réglages en partie s’ouvrent du téléphone. Le mode invité s’applique : menus verrouillés, rien ne se déverrouille.

### 0.1.9-essai.57 · 2026-11-11

- Menu : le message qui suit un geste (« Nom changé », « Avatar enregistré », « Pseudo refusé »…) reste affiché jusqu'au geste suivant, au lieu de s'effacer aussitôt, sur tous les écrans.

### 0.1.9-essai.56 · 2026-11-11

- Les pseudos s'affichent seuls, sans l'étiquette « #A1B2 » accolée : listes d'amis, scores, partie en direct, annuaire. L'identifiant unique d'un joueur n'apparaît plus que sur sa fiche, et se cherche toujours dans « Trouver un joueur ».

### 0.1.9-essai.55 · 2026-11-10

- Premier démarrage : juste après l'assistant d'écrans, Cyber Pinball propose de choisir votre pseudo (au clavier à l'écran) et de mettre un avatar (une photo ou une image, recadrée aux boutons). Rien d'obligatoire : « Continuer » reprend l'installation, et tout se change ensuite dans Menu système > Amis > « Partage et réseau ».

### 0.1.9-essai.54 · 2026-11-10

- Import du Juke-box : la pré-écoute se voit. « ▶ Écouter » sur le morceau choisi, « MagnaSave droit · écouter » en tête du bandeau ; pendant l’écoute, la ligne joue avec sa barre de progression. Elle marche aussi quand les MagnaSave ne sont pas relevés (Ctrl gauche et Ctrl droit, comme sur la roue).
- Les flippers suivent l’ordre de l’écran, de haut en bas : à l’import au bureau, les choix du haut, tous les morceaux, puis « Importer » et « Annuler » ; le tour ne se fait qu’aux deux bouts. De même pour tous les écrans de gestion.
- Juke-box, un morceau d’une playlist : « Déplacer vers… » et « Copier vers… » une autre playlist, ou une nouvelle. Il s’ajoute à la fin, sans fichier copié ; une playlist qui l’a déjà est grisée, rien n’est doublé. Déplacé pendant qu’il joue, il continue sans coupure, puis la lecture reprend dans sa playlist d’origine.

### 0.1.9-essai.53 · 2026-11-10

- Juke-box plus beau : nouveau disque sur la roue, affiches du fronton et du playfield redessinées et animées.
- Entrée dans le Juke-box en un geste : le disque quitte le playfield et prend la scène sur les trois écrans ; un bouton l'interrompt.
- DMD en couleurs pendant la musique : le visualiseur prend les couleurs de la pochette (ou Multicolore, ou la couleur du DMD), réglable dans Menu système > Médias > « Médias, son et attente » > « Visualiseur du Juke-box ».
- Annonce du Juke-box sur le DMD : nombres de playlists et de morceaux centrés, jamais collés.

### 0.1.9-essai.52 · 2026-11-10

- Juke-box au bureau : le titre de la playlist n’est plus coupé en hauteur ; la molette fait défiler la liste, un clic choisit, un double clic joue, et les flèches « ↑ avant · après ↓ » du pied sont cliquables.

### 0.1.9-essai.51 · 2026-11-10

- Dans le casque, le fronton et la pause sont dessinés dans la partie du fronton que la pièce VR de la table laisse voir (calculée pour chaque table) : plus de fronton à moitié caché. Chaque partie note au journal la cadence de VPX et des vidéos PuP, et garde deux captures de l'aperçu VR.

### 0.1.9-essai.50 · 2026-11-10

- Dans le casque, le fronton remplit son cadre en gardant ses proportions (B2S comme PuP), et la pause y tient entière. La pause affiche Reprendre ou Quitter, le choix encadré, au joystick ou aux flippers ; A valide.
- Dans le casque, le son des vidéos des PuP-Packs ne hache plus : VPX ne dessinant pas le DMD et le topper en VR, leurs vidéos avançaient par à-coups.

### 0.1.9-essai.49 · 2026-11-10

- Bureau Windows (Ctrl+Maj+D) : plus aucun son de Cyber Pinball tant que vous êtes sur Windows, juke-box compris ; le son revient au retour au front-end.
- Dans le casque : la pause et la sortie d'une partie répondent toujours ; Pause, Échap et le menu de VPX ne sont plus jamais avalés, et Quitter ferme VPX à coup sûr.
- Dans le casque : des manettes réglées à l'envers (A et B croisés) sont signalées au port du casque, avec le réglage par défaut proposé.
- Téléchargements : la pastille rouge de la roue dentée et de la rubrique Tables part dès que la liste des téléchargements est ouverte ; plus besoin d'ouvrir chaque téléchargement fini.

### 0.1.9-essai.48 · 2026-11-10

- Télécommande du téléphone : accepté une fois, le téléphone est gardé. Il revient ensuite sans QR code ni acceptation, d'un raccourci sur son écran d'accueil (Android comme iPhone, sans rien installer), et se reconnecte seul quand Cyber Pinball redémarre. Les téléphones gardés sont listés dans Menu système > Télécommande du téléphone, où l'on peut en oublier un.

### 0.1.9-essai.47 · 2026-11-10

- Connexion à YouTube dans Edge : le playfield montre en grand le QR code de la télécommande, « Scannez pour piloter Edge avec votre téléphone » ; le téléphone accepté devient aussitôt la souris et le clavier d’Edge.
- Import d’une playlist : « Choisir les morceaux » part d’une sélection vide, avec « Tout cocher » et « Tout décocher » ; le compte des morceaux retenus reste en tête de l’écran.
- Import : chaque morceau a sa miniature, et se pré-écoute avant d’être coché. En borne, MagnaSave droit écoute ou arrête, un flipper tenu avance ou recule dans le morceau ; au bureau, la barre d’espace. La vidéo passe sur le fronton, le son sur sa sortie ; la musique du Juke-box se met en pause le temps de l’écoute. De même pour les playlists de votre compte.

### 0.1.9-essai.46 · 2026-11-10

- PuP-Packs incomplets : tous les packs installés sont contrôlés (fichiers absents, playlists jouées mais vides). Le diagnostic de la table et le journal les signalent, sans jamais bloquer le lancement, et proposent de recompléter le pack.

### 0.1.9-essai.45 · 2026-11-10

- Dans le casque, le son sort dans ses écouteurs : front-end, sons de l'interface, Juke-box et partie. Hors du casque, la sortie de la configuration reprend.

### 0.1.9-essai.44 · 2026-11-10

- En partie dans le casque, la pause s'affiche sur le fronton de la scène : Reprendre ou Quitter. Tenir Pause 1,5 s remplit un cercle « Quitter » et sort de la partie ; lâcher annule. Le bouton Pause est obligatoire dans l'assistant des manettes.
- En VR, les tables dont le fronton est un PuP-Pack (sans directb2s) ne montrent plus un fronton vide ; un diagnostic au journal liste les tables concernées.
- Calage dans le casque : une manette sur chaque coin de la barre, une gâchette place la borne, autant de fois qu'on veut ; A valide et sort, B sort sans rien changer. La borne part toujours à l'opposé de votre tête, quel que soit l'ordre des coins ou la main.

### 0.1.9-essai.43 · 2026-11-10

- Juke-box : connectez votre compte YouTube (Gestion du Juke-box > « Compte YouTube » > « Se connecter à YouTube ») pour importer vos propres playlists, privées comprises, ainsi que « J’aime » et « À regarder plus tard ». Microsoft Edge s’ouvre sur l’écran choisi pour les navigateurs ; vous vous y connectez (au téléphone, le pavé tactile est sa souris et le clavier y tape), puis vous le fermez : la connexion reste gardée. Rien à créer chez Google, aucun mot de passe vu ni gardé par Cyber Pinball.
- Juke-box : un flipper tenu avance ou recule dans le morceau, par pas de 5 s, puis 10 s, puis 30 s ; un appui court change toujours de morceau. Au bureau, les flèches tenues font de même, et un clic dans la barre de progression va à cet endroit.
- Juke-box : Start sur la playlist qui joue l’ouvre sur le morceau en cours ; Start encore le met en pause, comme la carte le rappelle.
- « Récupérer » rouvert sur la page de connexion de Google ne reprend plus la page précédente : il dit que Google la refuse et propose « Se connecter à YouTube ».

### 0.1.9-essai.42 · 2026-11-10

- Dans le casque, VPX reçoit un profil graphique adapté à la carte de la machine (seulement pour les réglages laissés vides), et chaque partie note au journal la fluidité mesurée par Link. Le manuel explique les réglages de Link (définition, débit, ASW) selon la machine.

### 0.1.9-essai.41 · 2026-11-10

- Calage dans le casque plus simple : une seule consigne courte, écrite en très gros au milieu du regard, et un appui par étape. La hauteur est prise dès le premier calage, même si le sol du Quest est mal réglé. Les ombres autour des écrans du front-end sont retirées.
- Dans le casque, une partie a toujours un bouton pour quitter (Y par défaut), rappelé en gros pendant le chargement ; l'assistant des manettes l'impose.

### 0.1.9-essai.40 · 2026-11-10

- Dans le casque, « Réinitialiser la vue » de Link ne met plus la table de la partie dans votre dos : le front-end du casque reste dans la même pièce que VPX. Une partie jouée dos à la borne, ou un recentrage fait en jeu, est signalé à l'écran du calage.
- Les écrans du front-end restent stables dans l'espace quand on bouge la tête, même quand l'ordinateur peine à suivre la cadence du casque.
- À chaque démarrage dans le casque, le calage est proposé : A pour caler, B pour passer et garder le précédent. Chaque calage validé s'applique aussitôt ; on recommence autant de fois qu'on veut, puis B termine en gardant le dernier.

### 0.1.9-essai.39 · 2026-11-10

- Avant chaque demande d'autorisation de Windows (borne dédiée, pare-feu, pilote de la Kinect), un écran prévient qu'il faudra répondre au clavier ou à la souris (Alt+O pour Oui, Échap pour Non) : les boutons de la borne n'y peuvent rien. « Plus tard, au bureau » est choisi d'office, et Cyber Pinball n'attend plus la réponse au-delà de 3 minutes.
- Compte YouTube : « Installer Firefox » l'installe pour ce compte seul, sans demande d'autorisation de Windows.
- « Ouvrir dans mon navigateur » ouvre Firefox directement quand il est installé, sans faire choisir le navigateur par défaut de Windows.

### 0.1.9-essai.38 · 2026-11-10

- Juke-box, modes de lecture : dans une playlist, sous « Gestion du Juke-box », « Tout lire » (dans l’ordre), « Lecture aléatoire » (chaque morceau une fois avant d’en rejouer un) et « Répétition : playlist / morceau / aucune », que Start fait tourner. Le mode est retenu par chaque playlist et se voit sur la carte du morceau en cours (⤮, ⟳) ; au bureau, ses boutons ⤮ et ⟳.
- Juke-box : Start maintenu sur une playlist la lance directement en lecture aléatoire ; ailleurs, il ouvre toujours la gestion.

### 0.1.9-essai.37 · 2026-11-10

- Taper au téléphone ne fait plus planter Cyber Pinball : la cause était un raccourci clavier (Ctrl+A) d'un menu caché, hérité d'Electron, qui faisait tomber l'application ; ce menu est retiré, la copie, le collage et la sélection marchent comme avant.
- « Récupérer » n'ouvre plus la page de connexion de Google, qui refuse le navigateur intégré : la fenêtre explique pourquoi et propose « Se connecter à YouTube » (dans Edge).

### 0.1.9-essai.36 · 2026-11-10

- Juke-box : à l’entrée, toutes vos playlists en grandes lignes (pochettes, nombre de morceaux, durée, sources), celle qui joue marquée, « Gestion du Juke-box » en tête. Start ouvre une playlist, son nom en tête et « Playlists › Nom » ; Exit remonte aux playlists sans couper la musique, puis revient à la roue. La ligne des playlists voisines disparaît.
- Juke-box : chaque bouton y fait ce qu’il fait sur la roue, quels que soient les boutons relevés à l’étape « Boutons » ; les MagnaSave passent à la playlist voisine dans une playlist ouverte, et ne sont proposés que s’ils sont relevés.
- Juke-box : la page tient dans l’écran à toutes les tailles de playfield, de 720 × 1280 à la 4K, quelle que soit la mise à l’échelle de Windows.

### 0.1.9-essai.35 · 2026-11-10

- Mes collections : des collections personnelles, à votre nom. « Ajouter à une collection… » sur la fiche d'une table la coche ou la décoche dans chacune, ou en crée une nouvelle avec elle ; « Gérer mes collections… » (Menu système > Collections) les renomme ou les supprime.
- Collections : « Boutons des collections » (Menu système > Collections) choisit deux boutons de la borne, n'importe lesquels sauf les flippers, Start et Exit, pour passer à la collection précédente ou suivante. Collections est aussi en tête du menu système : Exit, puis Collections.

### 0.1.9-essai.34 · 2026-11-10

- Assistant des manettes du casque : il s'ouvre au premier port d'un casque, propose les boutons par défaut de ses manettes (Touch, Index, Vive, Windows Mixed Reality), puis permet de choisir chaque bouton un par un. Réglage gardé par casque et par configuration, appliqué dans le front-end comme en partie ; rouvrable par ≡ > « Manettes » ou Menu système > Borne.
- En partie dans le casque, B met en pause et reprend ; seul ≡ ouvre le menu de VPX.

### 0.1.9-essai.33 · 2026-11-10

- Dans le casque, le plateau de la partie tombe exactement sur celui du front-end, partout, vraie borne comprise : même place, même hauteur, même largeur.
- Dans le menu de VPX en partie, les joysticks des manettes réagissent sans être poussés à fond.

### 0.1.9-essai.32 · 2026-11-10

- Le front-end dans le casque est plus fluide : les écrans ne tremblent plus quand les médias bougent. La cadence du casque est notée au journal.
- Au bureau, la tête de la borne dans le casque a les proportions d'une vraie : fronton un peu plus large que le plateau, petit topper posé dessus, DMD de moitié moins large centré dessous.

### 0.1.9-essai.31 · 2026-11-10

- Dans le casque, « Réinitialiser la vue » de Link ne déplace plus la borne : elle reste au même endroit de la pièce, dans le front-end comme en partie, sans recaler.
- Au bureau, le plateau de la partie tombe exactement sur celui du front-end, à la même hauteur.
- Après une partie, le front-end revient directement dans le casque, sans repasser par l'accueil de Link.

### 0.1.9-essai.30 · 2026-11-10

- Taper depuis le téléphone dans la page de connexion de Google ne fait plus planter Cyber Pinball : le texte part comme au clavier. Une page qui plante quand même est rechargée.
- Toujours une sortie : Exit ferme « Récupérer » même quand Windows a pris le premier plan, et Exit tenu deux secondes le ferme de force. Une fenêtre du front-end qui plante est rechargée au lieu de rester noire ; une fenêtre de Windows (gestionnaire des tâches, dialogue) passe devant.
- Le navigateur intégré refuse ce qu'une borne ne sait pas servir (appareil photo, micro, position, notifications, périphériques) au lieu de l'accorder.
- Sur une vidéo YouTube, « Récupérer » propose d'abord « Ajouter au Juke-box », et ne prétend plus que yt-dlp manque.
- Les incidents rattrapés et les plantages sont notés dans logs\erreurs.txt ; en borne dédiée, Cyber Pinball figé est relancé tout seul.

### 0.1.9-essai.29 · 2026-11-10

- Téléchargements : chaque liste va du plus récent au plus ancien, en cours comme terminés.

### 0.1.9-essai.28 · 2026-11-10

- Dans le casque, hors partie, X passe à la collection suivante (en partie, X reste le crédit).

### 0.1.9-essai.27 · 2026-11-10

- Dans le casque, une seule règle pour les manettes, partout, front-end comme partie : A valide, B revient, les joysticks déplacent la sélection, les gâchettes font les flippers, les poignées MagnaSave en partie. Le clic du joystick gauche ne déplace plus la table.
- Le bouton ≡ de la manette gauche ouvre le menu du casque : caler la borne (guidé pas à pas, B annule), recentrer, légende des boutons.
- La table de la partie ne se retrouve plus derrière vous ni sous le sol quand le Quest a refait sa pièce hors partie : le casque repart sur la pièce neuve et propose de recaler.
- Casque éteint ou Link coupé : la partie se ferme et le front-end revient seul aux écrans du PC. Retirer simplement le casque ne change rien.

### 0.1.9-essai.26 · 2026-11-10

- Vision 3D, trois réglages dans son écran : « Calibrer la position de jeu » (deux secondes immobile en position de jeu), « Intensité » de 25 % à 150 % (75 % par défaut, aussi réglable en partie avec les MagnaSave, contre le mal de mer), et « Réactivité » douce, normale ou vive : la table suit la tête avec nettement moins de retard.

### 0.1.9-essai.25 · 2026-11-10

- Juke-box : « Chercher sur YouTube » depuis l’import ouvre « Récupérer » sur des résultats qui ne montrent que des playlists ; « Ajouter au Juke-box » sur une playlist ou une vidéo ramène à l’import sur ce lien.
- Juke-box : au clavier à l’écran, le lien commence déjà par l’adresse d’une playlist (ou d’une vidéo, par la touche « Vidéo ») : on ne tape que l’identifiant. Un identifiant seul (PL…, OLAK5uy_…) est accepté partout, au téléphone aussi, et un lien entier collé n’est jamais doublé.

### 0.1.9-essai.24 · 2026-11-10

- Vision 3D : reculer ou s'approcher fait maintenant bouger la table dans le bon sens. Pendant l'installation du pilote de la Kinect, le pointeur de la souris est posé sur la fenêtre d'accord de Windows, et l'écran dit comment répondre au clavier (Alt+O).

### 0.1.9-essai.23 · 2026-11-10

- Juke-box : un médaillon en tête de la roue des tables joue vos playlists. Le fronton montre le clip, le playfield la liste des morceaux, le DMD un spectre en points. Flippers : choisir un morceau ; Start : jouer ou mettre en pause ; MagnaSave : playlist voisine ; Exit : retour à la roue. Le médaillon se masque dans Menu système > Médias.
- Gestion des playlists, propre au Juke-box, aux boutons comme à la souris : depuis le lecteur, la ligne « Gestion du Juke-box » en tête de la liste, ou Start maintenu une seconde sur n'importe quel morceau (aussi dans Menu système > Juke-box). Créez vos playlists, importez une playlist ou une vidéo YouTube, ajoutez vos fichiers, renommez, réordonnez, supprimez ; la place prise et l'espace libre sont affichés. Exit ramène au lecteur, où la lecture reprend.
- Import d'une playlist YouTube : collez son lien depuis la télécommande du téléphone, au clavier (Ctrl+V), ou depuis « Récupérer » (bouton « Ajouter au Juke-box »). Vous voyez le nombre de morceaux, la durée, la taille estimée et les vidéos sautées avec leur raison, puis choisissez les morceaux, la playlist, la lecture en ligne ou le téléchargement sur la borne, et la qualité (1080p, 720p, son seul).
- Chaque morceau se lit en ligne, téléchargé sur la borne, ou depuis un fichier de votre disque (un dossier entier, sous-dossiers compris) ; « Tout télécharger » et « Libérer la place » font passer une playlist d'un mode à l'autre. Sans réseau ou sans place, ces fonctions restent visibles, grisées avec leur raison.
- Le titre, l'artiste et l'album d'un morceau se corrigent dans « Morceaux et informations » ; votre correction l'emporte sur ce que dit YouTube.

### 0.1.9-essai.22 · 2026-11-09

- Vision 3D avec une Kinect pour Xbox 360 : le pilote seul de Microsoft la refuse ; « Installer le pilote de la Kinect » installe maintenant aussi le kit de Microsoft (SDK 1.8) qui l'autorise, toujours sans fenêtre. Quand la Kinect refuse de démarrer, l'écran Vision 3D dit la vraie raison (pas prise en charge, sans courant, déjà utilisée, port USB saturé…).

### 0.1.9-essai.21 · 2026-11-09

- Vision 3D : un écran dédié dit où en est le capteur (prêt, sans courant, pilote à installer, à redémarrer, bloqué par Windows), permet de l'essayer sans lancer de table et de réinstaller le pilote de la Kinect ; après chaque partie, un bilan dit si VPX a bien suivi votre tête.
- Pilote de la Kinect installé sans aucune fenêtre (plus de licence à cocher cachée derrière le front-end). Si l'intégrité de la mémoire de Windows refuse ce pilote, Cyber Pinball le dit, prend une webcam à sa place si elle est branchée, et ouvre la bonne page de Sécurité Windows.

### 0.1.9-essai.20 · 2026-11-09

- Un calage par configuration : celui du bureau ne sert jamais à la borne, ni l'inverse. Au bureau, sans vraie borne, la borne du casque se pose une fois devant vous (ou sur le bord du bureau, touché aux manettes), puis ne bouge plus.

### 0.1.9-essai.19 · 2026-11-09

- Dans le casque, la borne ne bouge plus : le front-end et la partie sont au même endroit, celui du calage, sans recentrage automatique. Tant que la borne n'est pas calée, « Caler la borne » s'ouvre seul dans le casque avant le front-end ; si le sol du Quest est mal réglé, le casque dit où le régler.

### 0.1.9-essai.18 · 2026-11-09

- Vision 3D, dans Menu système > Borne (BÊTA) : la perspective de la table suit votre tête, comme une fenêtre ouverte sur le plateau. Une simple webcam suffit ; une Kinect pour Xbox 360 fait encore mieux et vise seule votre tête. Les images de la caméra ne quittent jamais le PC.
- Kinect branchée sans son pilote : choisir « Vision 3D » le télécharge chez Microsoft et l'installe, sans rien d'autre à faire que d'accepter la demande de Windows. En partie, les deux MagnaSave proposent « Recentrer la vue 3D ».

### 0.1.9-essai.17 · 2026-11-09

- Dans le casque, le front-end montre les écrans de la borne là où sont ceux de la vraie (une fois la borne calée, ils tombent dessus), sur un sol sobre, avec le halo de la teinte de la table choisie autour de la tête. Les écrans ont leur profondeur et restent nets, même le plateau vu en biais. Avant chaque partie, un fondu au noir laisse la place à VPX.

### 0.1.9-essai.16 · 2026-11-09

- « Caler la borne », dans Menu système > Borne (ou les deux poignées tenues 3 s dans le casque) : posez le bout d'une manette sur le coin gauche de la vraie barre avant, puis sur le coin droit, et la borne du casque se pose dessus. Le calage sert au front-end comme aux parties, et se garde ; à refaire seulement après un nouveau réglage du sol ou de la limite du Quest.

### 0.1.9-essai.15 · 2026-11-09

- Dans le casque, le front-end se pilote aux manettes du Quest : gâchettes pour les flippers, A pour Start, B pour Exit, poignées pour les MagnaSave.

### 0.1.9-essai.13 · 2026-11-09

- Un écran que Windows débranche puis rebranche, pendant une partie ou dans le front-end, retrouve son rôle et son image au lieu de rester noir ; au retour d'une partie, chaque fenêtre reprend son écran.

### 0.1.9-essai.12 · 2026-11-09

- Dans le casque, l'image de fond du plateau suit le sens du plateau (portrait) : la table se voit en entier pendant la navigation.

### 0.1.9-essai.11 · 2026-11-09

- Le front-end est dessiné exprès pour le casque : le plateau y est en portrait, pendant que le PC garde son front-end en paysage. Casque porté, les écrans du PC se mettent au repos et affichent « Dans le casque » ; casque retiré, ou menu de Meta ouvert, le PC reprend la main.

### 0.1.9-essai.10 · 2026-11-09

- Dans le casque, les écrans du front-end restent à leur place dans la pièce d'une fois sur l'autre ; la touche 5 du pavé numérique les remet devant vous.

### 0.1.9-essai.9 · 2026-11-09

- « Réalité virtuelle » porte un badge « BÊTA » dans le menu système : la fonction est en plein essai.
- Dans le casque : le plateau s'affiche en portrait, comme sur la borne ; les fenêtres du fronton, du DMD et du topper s'éteignent pendant une partie en VR ; un VPX qui se fige en quittant est fermé proprement.

### 0.1.9-essai.5 · 2026-11-09

- Menu système > Cyber Pinball > « Redémarrer Cyber Pinball » relance le logiciel seul, sans redémarrer le PC.

### 0.1.9-essai.4 · 2026-11-09

- Réalité virtuelle : le front-end de Cyber Pinball s'affiche aussi dans le casque, hors partie. La borne est posée devant vous à la taille réelle de ses écrans : plateau incliné, flippers vers vous, DMD, fronton et topper debout. Pendant une partie, le casque passe à VPX, puis revient au front-end.
- Dans le casque, le front-end se recentre devant vous quand vous mettez le casque, et une table jouée pour la première fois en VR se place d'elle-même devant vous.
- Tableau des scores : classements « Amis », « National » et « Mondial », à côté de « Cette borne », changés aux MagnaSave. Un score n'y est comparé qu'avec la même version de la table et le même nombre de billes ; votre place est donnée sous chaque classement.

### 0.1.9-essai.3 · 2026-11-09

- Dans le casque, une table qui paraît pixelisée ou posée autour de vous se recentre devant vous avec la touche 5 du pavé numérique ; sa place est gardée pour les parties suivantes.
- Tableau des scores sur la fiche de chaque table : tout temps, cette année, cette semaine, aujourd'hui, changés aux flippers. Chaque partie jouée sur la borne y laisse ses scores ; « Tout temps » reprend aussi les records que la table gardait déjà.

### 0.1.9-essai.2 · 2026-11-09

- Réalité virtuelle, dans Menu système > Borne : avec un casque (Meta Quest par Link ou Virtual Desktop, SteamVR), les tables se lancent dans le casque quand il est prêt, sinon sur les écrans, sans jamais de question de VPX. Sans logiciel de casque installé, l'entrée reste visible, grisée avec sa raison.
- Dans le casque : le fronton s'affiche au-dessus du plateau des tables qui n'ont pas leur propre pièce VR, la place de la table se garde d'une partie à l'autre, et les deux MagnaSave ouvrent le menu de VPX dans le casque pour la recaler. Sur la borne, l'écran du plateau montre aux spectateurs ce que voit le joueur ; le fronton, le DMD et le topper restent sur leurs écrans.

### 0.1.9-essai.1 · 2026-11-09

- DMD du front-end : les points restent affichés en permanence sur la roue ; ils ne disparaissent plus quelques secondes à chaque tour pour laisser la place au média de la table, qui se voit autour d'eux sur un FullDMD.
- DMD du front-end plus vivant : à l'arrivée sur une table, un détail de sa wheel en points (souvent son logotype) s'allume, glisse, puis laisse la place au titre.
- Un tour sur deux, une courte scène de jeu en points après les records : bumpers, lanceur, flippers, « BANK COMPLETE », « BALL LOCKED », multibille, jamais deux fois la même de suite.

## 0.1.8

- Guide du jeu pour dix tables (Back to the Future, Terminator 2, Game of Thrones, Guardians of the Galaxy, Star Trek, The Walking Dead, The Goonies, The Matrix, City Hunter, 2001) : en tête des règles, le but, puis un objectif par page, avec les coups numérotés sur le plateau et les tirs depuis les flippers.

### 0.1.8-essai.18 · 2026-11-07

- Règles d'une table trouvées seules : la carte et le texte que l'auteur a rangés dans la table, une feuille de règles publique (The Pinball Primer, Pinball Rule Sheets) pour plus de 800 machines, une vidéo d'explication à regarder sur le téléphone par QR code. Chaque page dit sa source ; les commandes de la partie passent en dernier, avec ce que chaque source a donné.

### 0.1.8-essai.17 · 2026-11-07

- Collections : aussi dans Menu système > Tables > Collections, aux flippers et à Start, pour une borne dont les MagnaSave ne répondent pas. Un MagnaSave non relevé à l'étape « Boutons » prend sa touche par défaut d'un clavier (Ctrl gauche, Ctrl droit).

### 0.1.8-essai.16 · 2026-11-07

- Télécommande, après le premier essai : le code se valide au clavier (« Accepter » est choisi d'office, flèches pour « Refuser », Entrée), le pointeur glisse sans à-coups, il monte dans le bandeau (Web, Images, YouTube, Vidéo, champ de recherche), « Plus » propose aussi les moteurs, et un champ déjà rempli arrive avec son texte sur le téléphone pour être corrigé (jamais un mot de passe).

### 0.1.8-essai.14 · 2026-11-06

- Collections : sur les roues Arche, Bandeau et Minimaliste aussi, la collection et la place de la table ont leur encart, dessiné dans le décor de la roue (sous l'Arche, entre les médaillons et le titre).

### 0.1.8-essai.13 · 2026-11-06

- Collections : la collection affichée et la place de la table (« ☆ FAVORIS │ 1 / 4 ») tiennent sur une seule ligne, dans un encart sur le dessus du cartouche du titre, à la place de la pastille et du compteur.

### 0.1.8-essai.12 · 2026-11-06

- DMD sur la roue, table par table : fiche > « Gérer la table… » > « DMD sur la roue ». Affichez ou masquez les points du DMD du front-end pour cette table (masqué, l'écran du FullDMD montre son média seul), et placez-les où vous voulez sur l'écran du DMD, aux boutons de la borne, en voyant le résultat en direct. Le DMD en partie garde son propre réglage (les deux MagnaSave pendant la partie).

### 0.1.8-essai.11 · 2026-11-06

- Start sur la roue, dans Médias, son et attente : « ouvrir la fiche » (comme avant) ou « jouer directement ». En « jouer directement », la fiche s'ouvre à Start maintenu (ou F6 d'un clavier) ; la ligne d'aide et l'aide-mémoire le disent.
- Fiche d'une table resserrée : « Jouer », « Jouer avec un ami » et « Prospectus et règles » en tête, tout le reste sous « Gérer la table… », qui signale dès la fiche ce qui est à vérifier. Le prospectus et les règles forment un seul livret, tourné aux flippers.
- Le bouton de retour en tête de chaque écran dit où il mène (« ‹ Neon Abyss », « ‹ Gérer la table », « ‹ Écran des tables ») ; dans une liste, il montre « Exit : actions ».
- Au bureau, une table qui tarde à charger le dit : passé 8 s, l'encart du chargement donne l'étape réellement vue (VPX lancé, puis ses fenêtres ouvertes), le temps écoulé, et Exit ou Ctrl+Maj+K pour arrêter ; la roue revient, sans partie comptée. Sur la borne, le média de chargement reste seul.

### 0.1.8-essai.9 · 2026-11-06

- Télécommande dans tout le front-end : Menu système > Télécommande du téléphone (Exit à l'écran des tables), ou le QR code sous le clavier à l'écran. Le téléphone accepté tient les boutons de la borne (Start, flippers, Exit, MagnaSave ; un flipper tenu fait défiler vite), tape à la place du clavier à l'écran et envoie un fichier dans le dossier d'import (2 Go au plus), qu'on retrouve ensuite dans Ajouter une table. La liaison suit la borne du navigateur au front-end et se coupe après 20 minutes sans geste dans le front-end ; le mode invité s'applique aussi au téléphone.

### 0.1.8-essai.8 · 2026-11-06

- Collections sur la roue des tables : Toutes, Favoris, Récentes, Jamais jouées, Avec mes amis en ligne, chaque fabricant et chaque décennie. MagnaSave gauche ou droit passe à la précédente ou à la suivante ; la liste des collections paraît quelques secondes, une collection vide grisée avec sa raison. Un repère fixe au-dessus de la roue dit laquelle est affichée et combien elle a de tables ; chaque collection garde sa table.
- Favoris : « Ajouter aux favoris » sur la fiche d'une table, une étoile blanche devant son titre. Le favori d'une table reprise d'une autre installation est gardé.
- Mode invité : « Tables proposées » le limite à une collection (les favoris, un fabricant…) ; au déverrouillage, la collection d'avant revient. Le mode attente ne montre que les tables de la collection affichée.

### 0.1.8-essai.7 · 2026-11-06

- Amis : une panne du réseau local (« addMembership EHOSTUNREACH », borne démarrée avant son réseau, VPN, câble débranché) ne bloque plus le réseau des amis. Internet continue, « Partage et réseau » affiche « Réseau local : indisponible » avec sa raison, et le réseau local se rétablit tout seul dès qu'une carte réseau est prête. Un démarrage raté se réessaie aussi tout seul, sans relancer Cyber Pinball.

### 0.1.8-essai.6 · 2026-11-06

- Télécommande : pilotez le navigateur intégré avec votre téléphone. Scannez le QR code du bandeau (même Wi-Fi que la borne, rien à installer), acceptez le téléphone à la borne avec Start (le même code s'affiche des deux côtés), puis déplacez le pointeur au pavé tactile, cliquez, faites défiler et tapez identifiant et mot de passe au clavier du téléphone. Un seul téléphone à la fois, liaison chiffrée sur le réseau local, coupée à la fermeture du navigateur.

### 0.1.8-essai.4 · 2026-11-06

- Activité récente, en tête du menu système : chaque notification en entier, par jour, pour relire celles qu'on a manquées (pendant une partie, dans un résumé « 4 nouveautés », trop vite passées). Start fait ce qu'elle annonce : la fiche de l'ami, l'invitation tant qu'elle vaut, les résultats, les téléchargements, la mise à jour ; ce qui ne vaut plus reste, grisé avec sa raison. Ce qui se répète tient sur une ligne (« Chloé : 3 connexions »)  ; le non-lu y est marqué sans pastille rouge : une mise à jour installée ou une connexion d'ami n'en allument plus, et ce qui attend a la sienne là où on y répond (Amis, Téléchargements, Mise à jour de Cyber Pinball, qui la prend aussi pour une mise à jour qui n'a pas abouti) ; l'entrée est rangée sous Cyber Pinball, plus sous Amis ; les 50 dernières gardées d'un démarrage à l'autre.

### 0.1.8-essai.3 · 2026-11-06

- Chaque table a sa couleur dans le front-end : la lumière de la roue, le halo des cadres et le fond des écrans sans média prennent la teinte de son fronton (ou de son logo, de son plateau), en fondu quand la table choisie s'arrête, jamais pendant le défilement. La table choisie reste en vert. Un fronton en noir et blanc garde la sarcelle de Cyber Pinball. Pour revenir à la sarcelle partout : Menu système > Médias > « Médias, son et attente » > « Couleur de chaque table dans le front-end ».
- Le DMD du front-end peut prendre la couleur de chaque table : « Couleur du DMD » > « Couleur de la table ». Le vert signal reste la couleur par défaut.

### 0.1.8-essai.2 · 2026-11-06

- Ouverture au démarrage : une fois l'animation finie, le plateau ne se fige plus. Les fils de lumière continuent de tourner lentement et la poussière lumineuse dérive sur plusieurs profondeurs, sans à-coup, tant que personne n'appuie sur un bouton. Les autres écrans, et votre image ou votre vidéo d'ouverture, restent tels quels.

### 0.1.8-essai.1 · 2026-11-06

- Avatar, dans Menu système > Amis > « Mon avatar » : une photo ou une image à vous, choisie sur ce PC ou dans le navigateur intégré (clic droit sur une image : « Télécharger cette image »), puis recadrée aux boutons de la borne (zoom, déplacer le cadre, recentrer) ou à la souris. Une photo y perd ses métadonnées, position GPS comprise.
- Vos amis voient votre avatar partout où votre nom s'affiche : Mes amis, votre fiche, les demandes d'amis, l'historique des parties, la partie en direct, la carte d'invitation et la bande des scores pendant la partie, les notifications. Sans avatar, vos initiales sur une teinte qui vous est propre. Seuls vos amis et les joueurs d'une demande en cours le reçoivent, jamais l'annuaire.

## 0.1.7

- Médecin des tables : un dossier dont une copie a abîmé les accents (« Ã© » au lieu de « é ») est signalé, et son contenu se range sous son vrai nom d'un geste.

### 0.1.7-essai.9 · 2026-11-06

- PuP-Pack désactivé, table par table : dans Parties du jeu > PuP-Pack, « Désactiver le PuP-Pack » fait jouer la table comme si le pack n'était pas installé, sans ses vidéos ; « Réactiver le PuP-Pack » le remet à l'identique. Un pack partagé avec une autre version de la table est signalé avant.
- Borne lancée au démarrage de Windows : les barres des tâches ne se voient plus, ni dans le front-end ni pendant les parties. Elles reviennent quand vous retournez sur Windows (Bureau Windows, ou Ctrl+Maj+D) et quand vous quittez Cyber Pinball, puis se masquent de nouveau au retour au front-end. Si Cyber Pinball s'arrête brutalement, elles reviennent seules quelques secondes après.
- Ajouter une table > « Depuis un ami… » : vos amis, ceux qui ont des tables que vous n'avez pas en tête ; choisissez-en un, et sa bibliothèque s'ouvre sur ces tables, à récupérer comme depuis sa fiche.

### 0.1.7-essai.8 · 2026-11-06

- Fronton et DMD sur deux écrans du même modèle (même nom) : le PuP-Pack ne disparaît plus du fronton quand il occupe aussi l'écran DMD. VPX ouvrait ses deux fenêtres en plein écran sur le même écran et Windows réduisait la première ; elles s'ouvrent maintenant en fenêtres à la taille de l'écran, puis Cyber Pinball remet chacune sur le sien.

### 0.1.7-essai.7 · 2026-11-06

- PuP-Pack fait pour un seul grand écran, score en bas du fronton (comme City Hunter) : sur une borne qui a un écran DMD, le score s'y affiche maintenant, aux proportions prévues par l'auteur, qu'il s'agisse d'un DMD allongé ou d'un FullDMD 16:9 (textes lisibles, sans se chevaucher), au lieu de laisser cet écran vide ; le fronton garde ses vidéos. Sans écran DMD, il reste en bas du fronton. Réglé seul avant la partie, et de nouveau si vous changez de configuration de borne, pour toutes les tables dans ce cas.

### 0.1.7-essai.6 · 2026-11-05

- Ajouter une table > « Depuis une autre installation… » : les tables de PinUP Popper ou de PinballX, listées une à une ; cochez celles que vous voulez, et chacune arrive avec son PuP-Pack, sa ROM, ses couleurs et ses sons, son dossier DMD, son fronton et ses médias. Une table choisie seule dans le dossier Tables les emporte aussi. Le plan dit ce qui a été retrouvé et ce qui manque ; l'installation d'origine ne change pas.
- Parties du jeu : « Chercher un fichier ou un dossier… » prend aussi un dossier (« Prendre ce dossier entier »), un PuP-Pack par exemple. Dans un dossier qui en contient plusieurs, comme PUPVideos entier, celui de la table est pris seul, ou choisi dans la liste.

### 0.1.7-essai.3 · 2026-11-05

- Disposition des écrans : sur les écrans autres que celui du panneau, le rappel du geste à la souris passe dans la ligne d'aide, en bas, et ne recouvre plus l'étiquette de la zone du haut. Mode invité : chaque cadenas reste devant son texte. Les invites du glisser-déposer de fichiers s'affichent maintenant en anglais quand l'interface l'est.
- LED et retours (DOF), dans Menu système > Borne : Cyber Pinball reconnaît les contrôleurs de la borne (Pinscape, LedWiz, Teensy, DudesCab, PacLed…) sans rien leur envoyer, allume le plugin DOF de VPX, et dit ce qui empêche une LED de s’allumer : configuration du configtool absente, contrôleur sans son fichier, Teensy non déclaré. « Ouvrir configtool.vpuniverse.com » ouvre le site dans « Récupérer » : le ZIP téléchargé revient et s’importe, l’ancienne configuration est sauvegardée.
- LED adressables (WS2812) : décrivez vos bandes (contrôleur Teensy ou Wemos D1, port, sorties, lignes et colonnes, câblage, couleurs, luminosité) et Cyber Pinball écrit le Cabinet.xml de DOF, sans jamais remplacer un fichier écrit à la main. Aussi en Art-Net (WLED sur un ESP32, 170 LED par univers) ; pour un DudesCab ou une Pinscape Pico, l’écran explique que leurs bandes se décrivent dans l’outil de la carte. L’écran rappelle qu’une KL25Z ne pilote pas de LED adressables. Le médecin d’une table signale une ROM sans effets DOF ou une table sans PinMAME, et l’onglet « Essentiels » des réglages de VPX choisit, pour les contacteurs, le knocker ou le vibreur, le son de la table, la borne ou les deux.

### 0.1.7-essai.2 · 2026-11-04

- Sauvegarde automatique (désactivée par défaut) : réglages et scores chaque jour ou chaque semaine, « Dès que possible » (la première fois que la borne est libre dans la journée ou la semaine, puisqu'elle n'est pas allumée toute la journée) ou « À heure fixe » (l'heure et le jour choisis ; manquée, elle se fait dès que possible). Une partie lancée passe avant : la sauvegarde s'arrête et reprend au moment libre suivant. Gardées sur la borne (les 10 dernières) puis copiées sur la clé dès qu'elle est branchée.

### 0.1.7-essai.1 · 2026-11-04

- Sauvegardes, dans Menu système > Cyber Pinball : copiez vos réglages et vos scores, vos tables en plus, ou toute l'installation, sur une clé USB, un disque ou un lecteur réseau, à sa racine ou dans le dossier de votre choix (« Choisir un dossier… »). Seuls les fichiers changés sont recopiés, et chaque fichier écrit est relu. Un niveau qui ne tient pas sur la clé est grisé avec sa raison (place manquante, clé en FAT32 et fichier de plus de 4 Go).
- Pendant une sauvegarde, le front-end reste libre, mais les tables attendent la fin de la copie. Une copie arrêtée, ou dont la clé a été retirée, garde ce qui était vérifié : « Reprendre la sauvegarde » ne copie que ce qui manque.
- Restaurer : un plan dit d'abord, partie par partie, ce qui sera remplacé, remis ou gardé, et Start inclut ou exclut chaque partie. Cyber Pinball redémarre et pose les fichiers avant de les lire ; l'état d'avant part à la corbeille, et « Annuler la dernière restauration » le remet. La sauvegarde d'une autre borne ne reprend pas d'office ses écrans ni son identité sur le réseau des amis.

## 0.1.6

- Partie entre amis sur une table au DMD dessiné par son script (FlexDMD, comme The Goonies) : VPX ne s'arrête plus en pleine partie. Cyber Pinball lisait ce DMD pendant la partie, d'une façon qui pouvait abîmer la mémoire de VPX ; il ne lit plus que le DMD des tables à ROM (les scores des amis y restent sur l'écran de score, sur le fronton pour les autres). Si VPX s'arrête quand même, l'écran dit pourquoi (erreur du script de la table, ligne et message, ou code de sortie expliqué) et Start rejoue la table, ou ouvre la partie entre amis, au lieu de chercher ce qui manque pour jouer.
- Notifications sur chaque écran : le nombre d'amis en ligne et toutes les notifications s'affichent maintenant dans le menu système et chacun de ses sous-écrans, l'aide, les messages et le mode attente, plus seulement sur la roue ; par-dessus le navigateur intégré aussi. Une invitation s'ouvre d'elle-même par-dessus l'écran ouvert, et « Répondre plus tard » le rend tel qu'il était. Pendant une partie : plus de compteur, seulement l'invitation, un ami qui se connecte et la partie entre amis. Les fins d'invitation arrivent aux deux bornes : un refus se voit tout de suite en tête du salon (sa place libérée), une annulation, une expiration ou un ami passé hors ligne change l'écran de l'invitation (« Invitation annulée par Bruno »), et le message est renvoyé s'il se perd.
- Partie entre amis : les scores des autres passent vraiment sur le DMD, toutes les 12 s pendant le jeu, sur l'écran de score de la table (jamais pendant une animation, le BONUS, un choix à faire ni la saisie des initiales) ; ils n'y passaient presque jamais, la bille en jeu. Sur une table à FlexDMD (The Goonies), dont l'image ne se lit plus, ils passent au même rythme, bille en jeu. Le journal dit, à chaque partie, combien de passages ont eu lieu, ou pourquoi aucun. Le fond des cartouches de la bande est un peu plus opaque : on la distingue mieux d'un PuP-Pack animé.

### 0.1.6-essai.8 · 2026-11-04

- Partie entre amis : plusieurs parties à la suite partent chacune, et les tables originales comme The Goonies ou The Matrix ne restent plus sur « Chargement de la table… » : leur « prêt » se lit avant la partie. Une table à l'écran qui ne se dit pas prête l'est quand même au bout de 20 s, et le journal dit pourquoi. Une invitation ou une réponse perdue en route est renvoyée.
- Notifications pendant les parties : un ami qui se connecte, une invitation (« Bruno vous invite à rejoindre une partie ») et les nouvelles d'une partie entre amis s'affichent maintenant tout le temps, aussi dans le menu système et en haut du plateau pendant les parties, par-dessus VPX sans lui prendre la main, avec leur son. Un ami qui se connecte a son propre petit son, une fois par quart d'heure au plus. Menu système > Amis > « Masquer les notifications pendant les parties » les coupe pendant les parties : tout attend alors le front-end.
- Partie entre amis : en automatique, la bande des scores des autres va sur le fronton, même quand la table s'en sert (B2S, PuP-Pack) : discrète, en bas, toujours devant. Sans fronton, sur le topper ; sans l'un ni l'autre, en bas du plateau. « Scores sur le DMD » devient un réglage à part, activé par défaut : les scores y passent aux moments calmes, et plus du tout une fois désactivé.

### 0.1.6-essai.7 · 2026-11-02

- Borne dédiée sous Windows Pro et Famille, et lancement au démarrage : Menu système > Borne > « Borne dédiée » (ou le nouveau « Lancement au démarrage ») propose deux façons, au choix. « Remplacer le bureau pour ce compte » ouvre la session directement sur Cyber Pinball, sans bureau ni barre des tâches, et le relance s'il se ferme (Shell Launcher n'existe pas sous Pro : l'option ne proposait rien). « Lancer au démarrage de Windows » l'ouvre avec Windows, le bureau masqué derrière (fond noir, sans icônes). Avant d'écrire, chaque réglage de Windows changé est sauvegardé ; « Désactiver » le remet tel quel et le vérifie, et un script de secours fait de même hors de Cyber Pinball.

### 0.1.6-essai.5 · 2026-11-02

- Le navigateur intégré bloque les publicités : sur YouTube (avant et pendant les vidéos), dans les résultats de recherche et sur les pages que vous consultez avant de télécharger un média. Les forums des tables ne sont jamais filtrés, pour que la connexion et les téléchargements y marchent comme avant. Réglage « Bloquer les publicités » dans Comptes des sites, activé par défaut ; les listes de filtres sont mises à jour chaque jour.

### 0.1.6-essai.4 · 2026-11-01

- La borne ne s'ouvre plus toujours sur la même table : dans « Médias, son et attente », « Table au démarrage » choisit la première, une table au hasard ou la dernière jouée, et « Ordre des tables » range les médaillons de la roue par titre, dernières jouées, plus jouées, année, fabricant, ou dans un ordre mélangé à chaque démarrage.
- Menu système > Tables > « Toutes les tables » : la liste de toutes vos tables ; Start ouvre la fiche de la table, la même que depuis la roue (Jouer, Modifier, médias, parties, fichiers, réglages…), et son « Retour » ramène à la liste.
- Partage et réseau : « Limiter le débit des téléchargements… » plafonne ce que vos amis vous envoient (de 256 ko/s à 20 Mo/s, ou sans limite), tous envois confondus, pour laisser la connexion libre au reste de la maison. Un ami dont la borne n'est pas à jour envoie encore à pleine vitesse.
- Les boutons de volume règlent enfin le son de toute la borne (le volume de Windows : VPX, PinMAME, PuP, le front-end), dans le front-end comme pendant une partie : 5 % par appui, et Volume − maintenu une seconde coupe le son ou le rétablit. Un bouton « Muet » peut aussi être relevé à l'étape « Boutons ». Une pastille montre le niveau en haut du plateau. Avant, ils ne bougeaient que le mixage de VPX, de 1 % par appui, sans effet audible.

### 0.1.6-essai.3 · 2026-11-01

- Récupérer une table chez un ami : l'écran des parties s'ouvre dans la liste, sur la première partie, et chaque ligne dit « Cochée » ou « Non cochée ». La ROM et le PuP-Pack disent comment les prendre : Start sur leur ligne, puis l'attestation de vos droits ; une fois cochée, on revient sur la ligne de la ROM, cochée. Les flippers descendent de la liste à « Récupérer les n parties cochées », puis à « Retour ».
- Une réception chez un ami ne part plus deux fois. Tant qu'elle tourne, attend votre ami ou n'est pas installée, la table le montre dans sa bibliothèque (« Réception en cours », sa barre, son pourcentage) et sur sa fiche (« Voir la réception de la table ») ; Start y mène au lieu de la relancer. L'écran de la réception dit qu'elle est lancée et qu'elle continue si vous le quittez ; la fiche de l'ami compte ses réceptions en cours.
- Dans le navigateur intégré, un lien cliqué une seconde fois pendant qu'il se télécharge ne repart pas : « Déjà en cours ».
- Récupérer une table chez un ami : toute partie non cochée dit qu'elle est disponible et comment la cocher ; le PuP-Pack se prend comme la ROM, par Start et l'attestation de vos droits.
- Une table reçue d'un ami dit « Reçue, pas encore installée » et propose d'abord « Installer dans ma bibliothèque », dans l'écran de la réception comme dans Téléchargements, au lieu de « Revenir à la bibliothèque de … ».
- Une table d'un ami ne s'arrête plus à un média refusé (comme un « .png » qui est en fait un JPEG) : un tel média n'est plus annoncé, et un fichier refusé en route est sauté avec sa vraie raison (« média refusé par les contrôles : … ») pendant que le reste de la table arrive. « Ne le partage plus » ne s'affiche plus à tort.
- À la borne, les actions d'un écran suivent son contenu, juste dessous, au lieu de rester collées au bas de l'écran sous un grand vide.
- Pare-feu de Windows : les règles du réseau des bornes et de VPX sont vérifiées à chaque démarrage et juste après chaque mise à jour, et reposées d'elles-mêmes, sans rien à valider, si l'une manque. Il faut l'autorisation de Windows une seule fois, depuis « Autoriser dans le pare-feu de Windows » : après une mise à jour, l'écran « Pare-feu de Windows » la propose s'il le faut, jamais au milieu d'une partie.
- Pare-feu de Windows : une règle que Windows bloque de lui-même (son invite « Autoriser l'accès » restée sans réponse) n'est plus prise pour une autorisation. « Partage et réseau » dit « Cyber Pinball bloqué » avec la raison, et « Mes amis » dit « Réseau des bornes bloqué par le pare-feu de Windows » au lieu de montrer vos amis hors ligne.
- Ouverture au démarrage : quand Cyber Pinball s'ouvre, le plateau, le fronton, le topper, le DMD et le FullDMD jouent ensemble l'animation de Cyber Pinball, puis gardent leur dernière image : « Appuyez sur un bouton pour choisir une table », et le premier bouton affiche la roue. Sur le plateau, la bille part du lanceur, prend l'orbite et frappe la cible, et la marque se pose. Dans « Ouverture au démarrage », jouez-la ou coupez-la, « Voir l’ouverture », et mettez votre image ou votre vidéo sur chaque écran et votre musique de fond ; revenir aux animations de Cyber Pinball ne supprime rien.

### 0.1.6-essai.2 · 2026-11-01

- Amis : la présence ne clignote plus. Un ami reste en ligne tant qu'une liaison le relie à votre borne, par Internet ou le réseau local, et une liaison qui tombe se refait sans le faire passer hors ligne (15 s de tolérance) ; les deux bornes se voient de la même façon. Une borne allumée en même temps qu'une autre la trouve en moins d'une minute, et non plus après plusieurs minutes, même quand l'une des deux bloque les connexions entrantes. « Vu » date le dernier moment où l'ami était vraiment en ligne.
- Amis : la liste dit si elle est sûre. « Recherche des amis… » au démarrage, « Mise à jour en cours… » quand une liaison vient de tomber, puis « Liste à jour : 1 ami en ligne » ; dans « Mes amis », « Jouer avec un ami », le menu système et la pastille de l'écran des tables. La fiche d'un ami dit par où il est relié (Internet, réseau local).
- Partie entre amis : « Partez ! » s'efface toujours au bout de 4 s, même sur une table sans relevé ou quand la connexion se tait (il pouvait rester affiché). Un « prêt » ou un « partez » perdu pendant une coupure est renvoyé : plus personne n'attend le délai pour rien.
- Partie entre amis : une table sans relevé de l'état de jeu est marquée « Départ manuel, pas de score en direct », avec la raison, dans le choix de la table, le salon et l'invitation. Son score compte s'il entre au tableau d'honneur de la table ; sinon les résultats disent pourquoi il manque. Une erreur après la partie ne fait plus perdre son résultat.

### 0.1.6-essai.1 · 2026-11-01

- Cyber Pinball ne se ferme plus tout seul quand Windows refuse un instant l'enregistrement d'un fichier (antivirus, indexation) : l'enregistrement est réessayé, et s'il échoue encore, il est noté au journal et refait au suivant. Pendant une partie entre amis, la borne ne redémarrait plus et ne passait plus hors ligne chez les autres.

## 0.1.5

### 0.1.5-essai.22 · 2026-10-31

- Partie entre amis : les scores des autres ne se posent plus sur le DMD au hasard, seulement quand il montre l'écran de score de la table (jamais pendant une animation, un mode ni la saisie des initiales). Nouveau réglage, Menu système > Amis > « Scores des amis pendant la partie » : automatique, sur le DMD, le fronton, le topper, en bas ou sur le côté du plateau ; un choix impossible sur la borne est grisé avec sa raison. Avec un PuP-Pack, la bande reste au-dessus de ses fenêtres.

### 0.1.5-essai.21 · 2026-10-31

- Partie entre amis : en choisissant la table, celles que vos amis ont dans la même version passent en tête. Les autres restent visibles, grisées avec la raison et le nom de qui bloque (« Autre version chez Bruno », « Bruno n’a pas cette table ») ; Start sur une autre version ouvre la sienne dans sa bibliothèque, à récupérer. Plus de refus à l’invitation pour une version différente. Avec plusieurs amis, « Changer de table » dans le salon et « Autre table, mêmes joueurs » aux résultats.
- Partie entre amis : quand vous n'êtes pas sur l'écran de la partie, une notification d'une ligne dit tout de suite qu'un invité accepte (« Bruno et Léa ont accepté ») ou décline, et pourquoi, qu'un joueur quitte la partie, ou que la partie est finie pour tout le monde (le gagnant, votre place, où voir les résultats). À l'écran des tables, dans le menu système, et par-dessus la partie d'une autre table si vous avez fini avant les autres ; au retour, les résultats s'ouvrent d'eux-mêmes. Même notifications coupées.
- Partie entre amis : tout le monde part en même temps. Chaque borne attend que les tables de tous soient chargées ; pendant l'attente, une carte au centre du plateau dit qui l'on attend et où il en est (« En attente : Bruno — Chargement de la table… »), puis « Partez ! » sur toutes les bornes. Un joueur qui n'est pas prêt au bout de 90 s ne bloque plus les autres : il part dès que sa table l'est. Une borne restée sur une ancienne version est signalée et n'est pas attendue.

### 0.1.5-essai.20 · 2026-10-30

- Au bureau, le fronton en fond de l'écran des tables montre aussi une vidéo : une table dont le fronton (Backglass) est une vidéo gardait l'image d'avant, voire celle de la table précédente, alors que l'écran du fronton montrait bien la vidéo.

### 0.1.5-essai.19 · 2026-10-30

- Les tables dont le script appelle vpmInit deux fois, comme Back to the Future (Data East 1990), démarrent : VPX 10.8 les arrêtait à chaque lancement (« Table script bug: cvpmFlips2.Init is called twice »). Cyber Pinball fait jouer une copie corrigée de leur script, sans modifier la table, dès l'installation et avant chaque partie ; si une partie s'arrête encore sur ce message, le script est corrigé pour la suivante.

### 0.1.5-essai.18 · 2026-10-30

- Partie entre amis, sur les tables à ROM Stern SAM (Star Trek, The Walking Dead) : le même départ automatique, la même bande en direct et la même fin de partie. Joueur, bille et fin de partie, que leur mémoire de réglages ne tient pas, sont lus par l'inspector de VPX, activé pour la partie entre amis seulement et lu sur la borne même ; une règle du pare-feu de Windows ferme VPX au réseau, posée par l'installeur avec celle du réseau des bornes. Sur une borne déjà installée : Menu système > Amis > Partage et réseau > « Autoriser dans le pare-feu de Windows », une seule demande de Windows (et de nouveau quand VPX change de version). Tant que la règle manque, la ligne « État en direct des tables Stern SAM » le dit, et ces tables se jouent comme avant. À confirmer sur une vraie borne : les adresses de la mémoire de ces deux jeux viennent de leur carte publique.
- The Walking Dead : son nombre de billes par partie est lu, pour le classement comme pour la bande.

### 0.1.5-essai.17 · 2026-10-30

- Partie entre amis : la bande des autres joueurs ne cache plus la bille. Elle quitte le haut du plateau : les scores passent sur le DMD de temps à autre (au départ, à chaque bille, quand un autre prend la tête), et restent affichés sur le fronton ou le topper quand la table ne s'en sert pas. Sans ces écrans, un petit encart en bas à gauche du plateau, sur le tablier.

### 0.1.5-essai.16 · 2026-10-30

- Historique des parties entre amis (Menu système > Amis > « Historique des parties ») : chaque partie en direct finie est gardée sur la borne, de la plus récente à la plus ancienne, la table en titre et les joueurs dessous avec leur rang et leur score. Ouvrez une partie pour revoir son détail : version de la table, durée de chacun, pourquoi un score était hors classement.

### 0.1.5-essai.15 · 2026-10-30

- Partie entre amis : une borne restée sur une ancienne version de Cyber Pinball est signalée dans le salon, l'invitation et la bande (« ni départ automatique ni score en direct, à mettre à jour »), au lieu de sembler boguée. Les résultats donnent le rang de chacun dans la partie et son score, plus « place 1 du tableau ».

### 0.1.5-essai.14 · 2026-10-30

- Partie entre amis, sur les tables à ROM Williams WPC (Terminator 2) : même départ automatique, même bande en direct et même fin de partie que sur les tables originales, lus dans la mémoire de la ROM ; pendant la saisie des initiales, VPX reste ouvert et Start valide les lettres.
- Une table qui charge une autre révision de sa ROM (alias, comme Star Trek) a désormais les records du groupe, le bon nombre de billes et les réglages de l'hôte dans une partie entre amis : sa mémoire est cherchée sous le nom de la ROM chargée.

### 0.1.5-essai.13 · 2026-10-30

- Partie entre amis, sur les tables originales (Game of Thrones, GOTG, The Goonies, The Matrix) : la partie démarre seule (un crédit, puis Start), le monnayeur et Start sont ignorés ensuite ; une bande montre le score et la bille de chacun en direct ; la partie finie, VPX se ferme seul et les résultats s'ouvrent avec le score de chacun, même sans initiales saisies.
- Une partie qui a tourné compte comme jouée même si VPX se ferme mal (« La partie n'a pas démarré de son côté » ne s'affiche plus à tort).

### 0.1.5-essai.12 · 2026-10-30

- Un texte plus long que l'écran se lit aux boutons : les nouveautés d'une mise à jour, un message… Flipper gauche sur la première action pour entrer dans le texte (ou MagnaSave), flipper droit ou Start pour descendre d'une page, et au bas du texte la première action ; Exit revient aux actions. Le cadre du texte montre la part lue. Dans les réglages de VPX, MagnaSave fait défiler le détail du réglage choisi.

### 0.1.5-essai.11 · 2026-10-30

- Un journal de l'application, `data\logs\journal.txt` : tout ce qu'elle fait est noté, daté, pour comprendre après coup ce qui s'est passé sur une borne.

### 0.1.5-essai.10 · 2026-10-30

- Partie en direct : le tableau des records du groupe, par version de table. Le salon donne le record à battre, les résultats les cinq meilleurs, et dans la partie la machine affiche les records du groupe à la place de ceux de l'hôte. Les tables à ROM aussi (Terminator 2, Star Trek, The Walking Dead…) : leur tableau est lu et écrit dans la mémoire de la ROM du double, d'après sa carte mémoire, sommes de contrôle comprises.

### 0.1.5-essai.8 · 2026-10-30

- Partie en direct : tout le monde joue avec les réglages de celui qui invite (nombre de billes, sauvetage de bille, tilt…), envoyés à chaque ami qui accepte et posés dans le double de sa table. Pour jouer à 5 billes, réglez votre table sur 5 avant d'inviter. Un ami qui ne les a pas reçus joue hors classement.

### 0.1.5-essai.7 · 2026-10-30

- Partie en direct : tout le monde joue la même version de la table, obligatoirement, pour un score sur lequel se défier : le même fichier `.vpx` et le même script. Sans elle, pas d'« Accepter » : « Récupérer sa version chez … » ouvre sa table dans sa bibliothèque partagée, cochée d'office.

### 0.1.5-essai.6 · 2026-10-30

- Partie en direct : votre table habituelle n'est jamais modifiée. La partie se joue sur un double de la table, fait juste avant le lancement et supprimé au retour : la mémoire de la ROM, vos records et vos réglages restent tels quels.

### 0.1.5-essai.5 · 2026-10-29

- Partie en direct : le nombre de billes par partie compte. Réglées autrement que chez celui qui invite (5 contre 3), vous jouez quand même, mais votre score reste hors classement ; l'invitation le dit avant d'accepter. Il se lit dans la ROM (tables à ROM décrites par le projet Pinball Memory Maps), le script ou le menu de service de la table.

### 0.1.5-essai.3 · 2026-10-29

- Une table récupérée chez un ami est reconnue à ses invitations, même quand votre borne l'a nommée autrement (« Game of Thrones (Limited Edition) » ici, « Game of Thrones LE » chez lui) : le même fichier `.vpx` est la même table. Elle garde désormais à l'installation le nom qu'elle a chez l'ami.

### 0.1.5-essai.2 · 2026-10-29

- « Jouer avec un ami » sur la fiche d'une table, juste sous « Jouer » : choisissez l'ami à inviter à une partie en direct. Une invitation impossible n'est plus cachée : elle reste visible, grisée avec sa raison (« Hors ligne », « Aucun ami en ligne pour l'instant »).
- Une invitation arrive même pendant une partie : un carillon et une carte discrète dans le coin du plateau (qui l'envoie, la table, le temps restant), sans gêner le jeu. Quittez votre partie pour rejoindre l'ami, l'invitation s'ouvre au retour au front-end ; ou continuez, elle s'efface seule.

### 0.1.5-essai.1 · 2026-10-29

- Lancement en cinéma : le logo du jeu se pose entier et centré sur le fronton, et part entier du plateau ; une grande roue (médaillon) sortait par le bas, coupée. Un logo plus haut que large reste aussi dans sa place sur la roue des tables.

## 0.1.4

### 0.1.4-essai.22 · 2026-10-29

- Écran des tables au bureau, sur un écran plus étroit que 16:9 (5:4, 4:3) : le plateau et le reste du front-end ne se recouvrent plus.
- Fenêtre « Récupérer » : son bandeau suit la taille de l'écran, et ses textes se lisent aussi bien en 4K que sur un petit écran ; en portrait, ses boutons passent dessous.

### 0.1.4-essai.21 · 2026-10-29

- Amis en ligne d'un coup d'œil sur l'écran des tables, et de petites notifications discrètes, une à la fois : un ami qui se connecte, une demande d'ami, un téléchargement terminé. Rien ne s'affiche pendant une partie : un résumé vous attend au retour. Se coupe dans « Médias, son et attente ».
- « Jouer et enregistrer », sur la fiche d'une table : Cyber Pinball filme la partie, du moment choisi jusqu'à la durée choisie ou la sortie de la table, avec un petit témoin dans le coin du plateau. Au retour, la vidéo peut devenir la présentation de la table sur la roue, après confirmation, ou être gardée de côté.

### 0.1.4-essai.20 · 2026-10-29

- Les noms sous les petits médaillons de la roue sont plus grands et se lisent de loin, comme tout texte du front-end.

### 0.1.4-essai.19 · 2026-10-29

- Téléchargements, dans le menu système et en pastille sur l'écran des tables : suit tout ce qui arrive des sites et de vos amis, reprend seul là où il s'était arrêté si la connexion tombe, même le lendemain, et vous ramène d'un geste à l'écran d'où vous l'aviez demandé.
- Longues listes : dans une liste de contenu (jeux, médias, fichiers…), marquée par son cadre et le repère « Exit · Sortir de la liste », Exit ramène aux actions de l'écran au lieu de le quitter ; MagnaSave (F6 au clavier) passe de l'une à l'autre en retrouvant sa place, et un flipper tenu fait défiler de lettre en lettre.

### 0.1.4-essai.18 · 2026-10-29

- La barre des tâches de Windows ne passe plus devant le DMD, le fronton ou le playfield au retour d'une partie : Cyber Pinball la remet aussitôt derrière, et « Santé de la borne » dit s'il a dû le faire.

### 0.1.4-essai.17 · 2026-10-29

- Bibliothèque des amis, partagée par défaut entre amis (se coupe dans « Partage et réseau ») : « Voir sa bibliothèque » sur la fiche d'un ami montre ses tables et les médias qui vous manquent. On peut récupérer toute une table absente de sa borne, ou choisir partie par partie celles d'une table qu'on a déjà, sa version et la vôtre côte à côte ; ROM et PuP-Pack sont décochés d'office, avec une mention des droits. Tout passe par le plan d'ajout avant d'être installé ; ni sauvegardes, ni records, ni programmes ne sont envoyés.

### 0.1.4-essai.16 · 2026-10-28

- La roue des tables a du son dès l'installation : la musique de chaque jeu est jouée par défaut, et une table sans musique fait entendre sa vidéo du plateau (40 %). Les bornes déjà réglées gardent leur choix : « Musique des jeux » se rallume dans Menu système > Médias > « Médias, son et attente ».

### 0.1.4-essai.15 · 2026-10-28

- Partie en direct entre amis, jusqu'à 4 bornes : l'invitation s'ouvre chez l'ami sur la même table (version vérifiée), un compte à rebours de 5 secondes lance la partie partout, puis chacun voit les résultats.
- Le nom d'un ami suit toujours son dernier renommage, et une demande d'ami en attente repart quand les bornes se retrouvent.

### 0.1.4-essai.14 · 2026-10-28

- Tout le son passe par les haut-parleurs de la borne : les musiques et sons proposés dans « Médias du jeu », et les vidéos regardées dans « Récupérer » (YouTube…), ne partent plus sur la sortie par défaut de Windows, souvent muette sur un PinCab.

### 0.1.4-essai.13 · 2026-10-28

- PuP-Packs : les images livrées sous un nom de vidéo (Game of Thrones LE) s’affichent enfin comme des images, sans clignoter, et les fichiers aux noms accentués sont retrouvés ; Cyber Pinball le corrige pour tout pack, dès l’installation et avant chaque partie.

### 0.1.4-essai.12 · 2026-10-28

- PuP-Packs : le fronton ne clignote plus quand une même vidéo de fond est demandée plusieurs fois de suite (Game of Thrones LE, écran du choix de la maison).

### 0.1.4-essai.11 · 2026-10-28

- Vidéos des PuP-Packs déclenchées par les images du DMD sur les tables FlexDMD sans ROM (Game of Thrones LE) : Cyber Pinball reconnaît ces images pendant la partie et lance les vidéos, comme PinUP Player.

### 0.1.4-essai.10 · 2026-10-28

- PuP-Packs que la table ne lance pas elle-même (Game of Thrones LE) : Cyber Pinball les range sous le bon nom et les lance avant chaque partie ; le médecin dit quelles vidéos du pack ne peuvent pas se déclencher avec le DMD de la table.

### 0.1.4-essai.9 · 2026-10-28

- Amis (Menu système > Amis), entre bornes et sans serveur central : vos amis en ligne avec la table qu'ils jouent et leurs derniers records, recherche d'un joueur par son nom ou sur le réseau local, demandes d'amis, premiers badges. Le partage est activé par défaut et se coupe dans « Partage et réseau », qui dit aussi ce que voient les autres bornes ; Windows demande une fois d'autoriser Cyber Pinball dans son pare-feu.

### 0.1.4-essai.8 · 2026-10-28

- Fenêtres de VPX à leur place en partie : quand deux écrans portent le même nom, le fronton, le DMD et l'afficheur des scores ne se superposent plus ; Cyber Pinball ramène chacun sur l'écran de son rôle.

### 0.1.4-essai.7 · 2026-10-27

- Tout fichier à choisir (médias, fronton, table, PuP-Pack…) s'affiche en galerie : aperçu, nombre de téléchargements et note lus sur le site, auteur, version et date, avec un tri par popularité ; le média enregistré est toujours celui qu'on a choisi.
- « Chercher sur le web… » sur chaque écran d'ajout ou de choix : le navigateur intégré s'ouvre sur une recherche déjà remplie. Une partie absente d'un jeu lance d'office la recherche sur VPS, Téléchargements, VPForums et VPUniverse.
- Recherche sur VPUniverse plus fiable : les mots courts du titre (« say », « die ») ne vident plus la recherche, et l'attente imposée par le site n'est plus prise pour « aucun résultat ».
- PuP-Packs visibles en partie : quand le script d'une table garde son PuP-Pack ou son PuP-DMD éteint, Cyber Pinball l'allume à l'installation et avant chaque partie.

### 0.1.4-essai.6 · 2026-10-27

- Parties du jeu : chaque fichier reçu va dans la partie que dit son contenu (table, PuP-Pack, fronton, ROM, couleurs, sons, musique…), même si l'on attendait autre chose ; un fichier à corriger ne bloque plus l'installation du reste. La fiche d'une table a une section « Parties du jeu » pour ajouter, remplacer, réaffecter ou retirer chaque partie.
- Téléchargements : un fichier peut être ajouté à une table, à un autre jeu, ou installé comme nouvelle table.
- Fronton et DMD aux couleurs de la marque, avec une police à points dessinée pour Cyber Pinball ; la couleur du DMD se règle (vert signal par défaut, préréglages ou couleur libre).
- Les listes ne bougent plus pendant un téléchargement : seul un geste de l'utilisateur les fait défiler.
- Boutons du jeu : les touches du clavier se relèvent de nouveau.

### 0.1.4-essai.5 · 2026-10-27

- Bureau Windows rendu dans son sens : Cyber Pinball ne tourne plus l'écran du plateau dans le réglage de Windows, seulement le temps d'être ouvert ; chaque sortie, même après un plantage, rend au bureau l'orientation d'avant. Une borne déjà laissée tournée le propose au premier démarrage.
- Sens des tables gardé d'un démarrage à l'autre : après un redémarrage ou une reconnexion, les tables ne s'affichent plus à l'envers en partie. « Santé de la borne » dit si elles sont dans votre sens, et répare celles qu'on avait retournées dans le menu de VPX.

### 0.1.4-essai.4 · 2026-10-26

- Horaire de la borne (« Médias, son et attente », désactivé par défaut) : comme en salle d'arcade, la borne baisse ses écrans et se tait la nuit, puis se met en veille ou s'éteint à l'heure choisie si personne ne joue, après 30 s de préavis qu'un simple bouton annule.

### 0.1.4-essai.3 · 2026-10-26

- Lancement en cinéma : au Start, le logo du jeu s'envole du plateau vers le fronton, le DMD charge, un coup de bobine quand VPX prend la main ; VPX n'attend jamais, et « Médias, son et attente » le coupe.
- Listes des menus : une liste trop longue est signalée par un filet en haut ou en bas au lieu d'un fondu, l'entrée choisie reste entière et chaque liste commence juste sous son titre.
- Éteindre, redémarrer et mettre en veille depuis la rubrique Cyber Pinball, juste après « Quitter Cyber Pinball » : une confirmation, puis les réglages sont enregistrés et tous les écrans passent au noir, sans jamais montrer le bureau ; au réveil, le front-end revient tel quel.
- Mode invité (rubrique Borne) : pour une soirée ou les enfants, on peut seulement choisir une table, jouer et lire sa fiche ; les deux flippers et les deux MagnaSave tenus 3 secondes déverrouillent.
- Force des secousses de l'accéléromètre, réglable dans l'étape « Tilt » de la configuration de la borne : ×2 est proposé pour un Pinscape, que VPX ignorait presque à l'échelle d'origine.

### 0.1.4-essai.1 · 2026-10-26

- Menu système en cinq rubriques, dans cet ordre : Amis, Tables, Médias, puis Téléchargements, Borne et Cyber Pinball ; ce qui ne sert qu'en venant d'un autre frontend est rangé dans « Migration ».
- DMD du front-end vivant : Cyber Pinball dessine lui-même l'afficheur, avec le titre, PRESS START, les crédits, l'horloge et les records.
- Sons de l'interface : clic de solénoïde au changement de table, pièce au Start, knocker quand un record tombe ; désactivables dans « Médias, son et attente ».
- Santé de la borne (rubrique Borne) : espace disque, tables qui ne démarrent pas, médias manquants, écrans et version de VPX sur un seul écran.
- Borne dédiée (rubrique Borne), désactivée par défaut : Cyber Pinball peut remplacer l'Explorateur de Windows, avec un moyen de le rappeler.

## 0.1.3

### 0.1.3-essai.10 · 2026-10-26

- Un média ajouté, remplacé ou retiré (logo de la roue, fronton, vidéo, musique…) et une table ajoutée ou renommée se voient aussitôt sur tous les écrans, sans redémarrer.
- Menu système, réglages, aide et messages : fronton, afficheur et topper passent à l'affichage de Cyber Pinball, sans la vidéo ni la musique de la dernière table ; la fiche d'une table garde ses médias.
- « Sons de la table » (Médias du jeu > Musique ou Son de lancement) : écouter les musiques du PuP-Pack et le son de ses vidéos, et en faire la musique de présentation ou le son de lancement du jeu.
- Médias : « Chercher moi-même sur le web… » sur chaque média ouvre le navigateur intégré sur une recherche que vous changez à votre guise ; le fichier téléchargé est vérifié, converti si besoin (une musique se découpe) et affecté aussitôt.
- « Bureau Windows » libère enfin tous les écrans du PC, et non plus souvent un seul ; Ctrl+Maj+D y va directement depuis le front-end et en revient, raccourci affiché à côté de l'entrée.
- Afficheur large (FullDMD) en partie : l'habillage du front-end reste à l'écran et le DMD du jeu se place dans son cadre ; sa place s'ajuste en partie, table par table, dans le menu de VPX.
- Médias : sur une page YouTube, Vimeo ou Dailymotion, « Récupérer le son » ou « Récupérer la vidéo » par l'outil yt-dlp, téléchargé depuis GitHub et vérifié à la première utilisation.
- PuP-Pack : l'option appliquée s'affiche enfin telle qu'elle est (l'option 2 de Guardians of the Galaxy ne passe plus pour l'option 0), chaque option une seule fois, la mieux adaptée à la borne conseillée ; « appliquée » n'est annoncé qu'une fois l'option vérifiée en place, sinon le message dit pourquoi.
- Écran de chargement : sur la borne, la vidéo de chargement du jeu seule, plein écran, sans texte ; au bureau, la vidéo dans le cadre du plateau et le titre avec les commandes de la partie dans un encart à côté, sans plus rien recouvrir.

### 0.1.3-essai.9 · 2026-10-26

- Tilt : nouvelle étape « Tilt » (balancier de la borne, ou balancier simulé par VPX d'après l'accéléromètre), balancier et slam tilt relevés dans l'étape « Boutons ».

### 0.1.3-essai.8 · 2026-10-26

- Écran du DMD : dites s'il s'agit d'un FullDMD (tout l'écran, DMD du jeu incrusté) ou d'un DMD seul ; le front-end, VPX et les PuP-Packs le respectent.
- PuP-Pack sur le fronton : l'option du pack est choisie d'après les écrans de la borne, le DMD du jeu reste devant le pack, et le pack est vérifié avant chaque partie.

### 0.1.3-essai.7 · 2026-10-25

- Bouton Pause, facultatif, dans l'étape « Boutons » : un appui met la partie en pause, un autre la reprend (P au clavier par défaut).

### 0.1.3-essai.6 · 2026-10-25

- PuP-Pack coupé par le script de sa table (2001, par exemple) : allumé à l'installation, et réparé par « Diagnostiquer et réparer » pour les tables déjà installées.

### 0.1.3-essai.5 · 2026-10-25

- Lanceur analogique (plunger à capteur d'un Pinscape) : détecté en le tirant, réglé et essayé dans l'étape « Lanceur », avec l'accéléromètre pour les tremblements.
- Seuls le fichier de la table et sa ROM sont obligatoires pour jouer ; contenu du DMD, fronton et PuP-Pack sont proposés pour aller plus loin.
- Écran « Téléchargements » : les fichiers déjà reçus, à reprendre ou à supprimer ; un sélecteur de fichiers intégré remplace celui de Windows.
- Fenêtre « Récupérer » : progression de chaque téléchargement (pourcentage, volume, débit, temps restant) et bouton « Annuler ».
- L'écran où s'ouvre la fenêtre « Récupérer » se choisit dans la configuration de la borne.

### 0.1.3-essai.4 · 2026-10-25

- Écran des tables sur la borne : bandeau d'aide réduit à Flippers, Start et Exit (« Commandes de la borne » dans le menu système), halos des flèches et du nom sans coupure.
- Les tables s'affichent dans le bon sens pendant la partie sur une borne dont les flippers sont en bas.

### 0.1.3-essai.3 · 2026-10-25

- La fenêtre « Récupérer » reste au premier plan : le fronton ne passe plus devant au premier clic.

### 0.1.3-essai.2 · 2026-10-25

- Boutons du jeu et boutons de l'interface réglés séparément ; touches du clavier et boutons de joystick se mélangent librement.
- « Ajouter une table » réunit au même endroit toutes les façons d'ajouter une table, avec des filtres dans le catalogue et l'installation rapide.
- « Ce qu'il manque pour jouer » : un parcours guidé, d'une ROM ou d'un fronton manquant jusqu'à « Jouer ».
- Une ROM rangée dans un sous-dossier de son zip est reconnue ; « Diagnostiquer et réparer » regroupe une ROM éparpillée dans une table.
- Liste d'attente corrigeable : réaffecter, vider, remplacer ou retirer un fichier reçu par erreur ; la fiche d'une table a une section « Fichiers ».
- Une icône pour chaque menu.

### 0.1.3-essai.1 · 2026-10-25

- Boutons d'un Pinscape (KL25Z) ou d'un encodeur en mode manette : relevés dans l'étape « Boutons » et suivis par tout le front-end et par VPX.
- Fenêtre « Récupérer » sur une borne : elle s'ouvre sur un écran lisible (le fronton si le playfield est tourné), le pointeur amené dessus ; Exit la ferme.
- La fenêtre « Récupérer » rouverte reprend la page où vous en étiez ; recherche des sites plus complète.
- Plus d'écran blanc quand une fenêtre s'ouvre ou change d'écran.
- Mises à jour plus légères (l'application seule, en quelques secondes) et préversions d'essai, à recevoir ou non depuis le menu de la mise à jour.

## 0.1.2

- Mise à jour : la recherche part dès le démarrage, puis toutes les 6 heures ; la pastille rouge s'affiche sans ouvrir le menu système.
- Mise à jour : l'installation ne bloque plus quand Cyber Pinball est lancé depuis son raccourci, et un échec relance Cyber Pinball sans clic.
- Bouton « ‹ Retour » au-dessus du titre de chaque menu, et dans les réglages de VPX.
- Médias proposés par les sites : afficheur que la borne ne montre pas signalé, nombre de sites par média, recherche sur le web.

## 0.1.1

- Mise à jour depuis la borne, aussi pour une borne copiée sans l'installeur : ses raccourcis restent ceux qui existent.
- Pastille rouge plus discrète sur la roue dentée ; le menu système s'ouvre sur l'entrée qui attend.

## 0.1.0

- Première version publique : assistant d'écrans, de boutons et de son, écran des tables aux boutons de la borne.
- Ajout de tables, bibliothèque de ROM, PuP-Packs, catalogue VPS et liste d'attente.
- Médias des jeux : import depuis PinUP Popper ou PinballX, téléchargement depuis VPinMediaDB, puis VPForums et VPUniverse avec votre compte, mode attente.
- Mise à jour depuis le menu système : « Mise à jour de Cyber Pinball », signalée par une pastille rouge sur la roue dentée quand une version est disponible.
- Interface en français ou en anglais, au choix dans le menu système : « Langue / Language ».
- S'installe à côté de PinUP Popper, PinballX ou PinballY : attend qu'un autre front-end ouvert soit fermé, prévient avant de retourner un écran dans Windows.
