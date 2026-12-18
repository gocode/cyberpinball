[English](../manual/launching-a-game.md) · Français · [Sommaire du manuel](../manuel.md)

## Lancement d'une partie

`app/src/launcher.ts` lance la table comme un frontend : `VPinballX_BGFX64.exe -Ini <VPinballX.ini> -Play <table.vpx>`, puis surveille les fenêtres du processus toutes les 250 ms jusqu'à sa fin.
L'exécutable est toujours celui que nomme le manifeste de VPX (`findExecutable`, `Component.executable`) : un autre VPX posé dans le même dossier (`VPinballX64.exe`…) n'est jamais lancé à sa place.
Une table jouée avec un autre VPX du PC est lancée sans `-Ini`, avec les réglages de ce VPX : voir [Autres versions de VPX](autres-versions-de-vpx.md#autres-versions-de-vpx).
La partie commence quand la fenêtre « Visual Pinball Player » apparaît (elle reprend le premier plan si besoin, `onPlaying`) ; VPX a pris la main quand Windows dit que cette fenêtre tient le premier plan (`onForeground`, relu à chaque tour : le coup de bobine du lancement en cinéma).
Fermer cette fenêtre termine VPX proprement (code 0).
Ctrl+Maj+K arrête une partie bloquée (fermeture polie, puis forcée après 5 s).

**Aucun écran ne montre le bureau Windows.**
Les fenêtres du front-end ne sont plus masquées pendant une partie : elles restent derrière celles de VPX, sans lui prendre le focus.
Le playfield garde l'écran de chargement (vidéo de chargement du jeu, ou écran de secours ; au bureau, l'encart des commandes) jusqu'à l'apparition de la fenêtre de jeu, puis chaque écran passe à son **fond de partie** : le média du jeu, figé par défaut, visible seulement sur un écran que VPX n'occupe pas (topper sans fenêtre, backglass sans `.directb2s`, DMD absent) ; voir « Chargement et partie ».
Chaque fenêtre reçoit pour cela un état `game` (table, médias, lecture de chaque rôle), rendu par `renderGame` (`app/renderer/frontend.js`).
Au retour, le front-end reprend le premier plan comme avant.
Pendant la partie, les boutons du joystick ne vont plus au front-end : il ne reprend plus le premier plan à VPX.

Une seule règle couvre tous les moments, le **gardien des écrans** (`app/src/screen-guard.ts`, démarré par `main.ts` avant toute autre fenêtre, sauf l'écran d'attente d'un autre menu ouvert) :

- **un voile noir par écran**, présent du démarrage à la fermeture, qui suit l'ajout, le retrait et la rotation des écrans ; il ne prend jamais le focus (`focusable: false`) et n'apparaît qu'une fois peint en noir.
  Il couvre les écrans sans fenêtre de Cyber Pinball : écran sans rôle, écrans autres que le principal avec `--reglages` ;
- **écran débranché puis rebranché par Windows**, même pendant une partie (une carte graphique qui redétecte ses sorties peut le faire toutes les vingt secondes ; vu pendant une partie dans le casque) : Windows chasse les fenêtres de l'écran qui disparaît vers l'écran principal, et l'écran revient avec un autre identifiant.
  Son voile neuf passe aussitôt sous les fenêtres de Cyber Pinball (`tuckVeil`), jamais devant celle du rôle de l'écran ; les noms des écrans dans les constats suivent leur place, pas leur identifiant.
  Hors lancement et hors partie, une fois les écrans posés, chaque fenêtre du front-end chassée de son écran le reprend (`recoverScreens`, `recoverCovered` dans `app/src/cover-display.ts`) ; pendant un lancement ou une partie, rien ne bouge (le premier plan va à VPX), et la reprise a lieu au retour, aussitôt puis 1,5 s plus tard.
  Un jeu qui change la définition d'un écran pendant la partie (Pinball FX3 en plein écran 1080p sur un playfield 4K, par exemple) ne déplace pas les fenêtres du front-end : chacune suit l'écran de son rôle, reconnu à son identité et non à ses anciennes coordonnées, pendant la partie comme hors partie.
  Une fenêtre trouvée sur l'écran d'un autre rôle est notée dans le journal et reposée sur le sien (`followDisplays`, `misplacedWindows` dans `packages/core/src/gamescreens.ts`).
  Partie de Future Pinball, Pinball FX ou Pinball FX3 : une fenêtre du front-end posée devant une fenêtre du jeu passe derrière elle dès qu'elle couvre la moitié de l'écran que le jeu occupe (`HIDING_SHARE`, `gameScreens`).
  Au passage du jeu en plein écran, Windows déplace des écrans : une fenêtre décalée de quelques pixels (98,98 % du fronton) n'était plus reconnue comme cachant le jeu, et l'image du chargement restait devant le fronton du jeu toute la partie ; une petite fenêtre, comme une notification, reste devant.
  Un écran de la borne resté noir sous son voile (`veiledScreens`, `packages/core/src/screencover.ts`) est signalé (« Écran « FullDMD » : resté noir sous son voile (retour d’une partie) ; la fenêtre du front-end repasse devant. »), compté dans le bilan d'endurance et noté au journal des écrans ;
- **relance sans trou** (`relaunchCovered`, seule façon de relancer l'application : front-end → assistant, assistant → front-end, réglages → assistant) : le nouveau processus ouvre ses voiles et ses fenêtres par-dessus celles de l'ancien, qui ne se ferme que 400 ms après que le nouveau lui a signalé ses fenêtres peintes (fichier témoin `CYBERPINBALL_RELEVE`, créé par `paintedOnScreen` de `app/src/offscreen.ts` ; au plus 15 s d'attente) : visibles pour Windows ne suffit pas, une fenêtre étant transparente jusqu'à sa première image ;
- **jamais d'écran clair** : au moment où une fenêtre apparaît, Windows 11 la peint en clair avant d'y afficher sa page, même déjà peinte (`ready-to-show`) et malgré `backgroundColor`.
  Deux éclairs distincts, mesurés sur de vrais écrans (sonde lisant l'écran toutes les 8 ms) : le fond système du thème clair (#F3F3F3, « Mica »), tant que la fenêtre n'a reçu aucune image, toujours pour la première fenêtre du processus et d'une à trois secondes au démarrage du front-end, sur les quatre écrans ; et un aplat bleu pâle (#D3E3FD) d'environ 25 ms chaque fois qu'une fenêtre apparaît déjà en plein écran (montrée, ou rouverte depuis la barre des tâches).
  `createWindow` crée donc chaque fenêtre sans fond système (`backgroundMaterial: 'none'`) : avant sa première image, elle laisse voir ce qu'elle recouvre (le voile noir).
  Et `coverDisplay` ne met en plein écran qu'une fenêtre affichée : pas encore montrée, elle prend la taille de son écran et passe en plein écran à son apparition ; `minimizeCovered` (« Bureau Windows ») quitte le plein écran avant de la réduire.
  Essayés sans effet suffisant : les transitions de DWM coupées, le thème sombre d'Electron (gris #202020), l'apparition transparente puis opaque (`setOpacity` : transparente, la fenêtre ne présente pas ses images à Windows, et l'éclair revient à l'opacité) ;
- **barres des tâches masquées pendant une partie** : quand VPX prend le premier plan, avant que sa fenêtre de jeu soit en plein écran, Windows remet un instant la barre des tâches devant les écrans qu'il n'occupe pas (vu sur l'écran du DMD).
  Elles reviennent à la fin de la partie, à la fermeture de l'application, et au démarrage suivant si l'application s'est arrêtée en pleine partie (témoin `barres-des-taches-masquees` dans le dossier des données) : seulement celles que Cyber Pinball a masquées, une barre déjà masquée par un autre front-end le reste ;
- **barres des tâches toujours derrière le front-end** (gardien des barres, `packages/core/src/taskbarguard.ts`) : l'Explorateur ne range la barre d'un écran derrière une fenêtre plein écran que quand cette fenêtre prend le premier plan, et la remet devant dès qu'une autre fenêtre le prend ou qu'on la réaffiche.
  Au démarrage, chaque fenêtre du front-end prend le premier plan en apparaissant ; après une partie, seul le playfield le reprend, et le DMD et le fronton ne l'ont jamais : leur barre, réaffichée, restait devant (par moments sur le DMD, parfois sur le playfield).
  Désormais, chaque barre est rangée sous la fenêtre du front-end de son écran avant d'être réaffichée (`placeWindowBelow`, sans rien activer), puis le gardien des barres repasse au retour de partie, au retour du bureau, à chaque changement d'écrans ou de zone de travail, chaque fois qu'une fenêtre du front-end reprend le premier plan, et à chaque relecture du gardien des écrans : une barre devant une fenêtre du front-end est remise derrière (« Barre des tâches (Shell_SecondaryTrayWnd) devant « Cyber Pinball — DMD » sur l’écran « DMD » (retour d’une partie) : remise derrière. »).
  Jamais quand un autre programme a le premier plan (VPX en partie, menu Démarrer).
  Quand Windows réaffiche sans cesse la barre des tâches en pleine partie (Copilot, menu Démarrer, notification au premier plan), Cyber Pinball ne la remasque plus en rafale : il la laisse un moment, et le journal dit quel programme avait le premier plan.
  Ces rafales figeaient VPX quelques secondes et faisaient sortir le fronton du plein écran, comme si les écrans étaient redétectés.
  Une barre que Windows remet devant cinq fois en dix secondes est masquée comme pendant une partie, avec le même témoin, jusqu'au mode bureau ou à la fermeture.
  Rien n'est réglé dans Windows : seul l'ordre des fenêtres change, comme l'Explorateur le fait lui-même ;
- **journal des écrans** (`<données>\logs\ecrans.txt`, 512 Ko au plus, les entrées les plus anciennes retirées) : à chaque bascule (démarrage du front-end, début de partie, fenêtre de jeu de VPX affichée, retour de partie, bureau Windows et retour, changement d'écrans, barre remise derrière), le premier plan de Windows, pour chaque écran de la borne la fenêtre de Cyber Pinball qui le couvre et tout ce qui est au-dessus d'elle (« BARRE DES TÂCHES DEVANT », « DÉCOUVERT »), et le rectangle de chaque barre des tâches, visible ou masquée, au premier plan permanent ou non.
  « Santé de la borne », groupe « Écrans », dit combien de fois le gardien a remis une barre derrière depuis le démarrage, et signale à vérifier une barre qu'il a dû masquer ;
- **constat dans la console** : deux fois par seconde, la pile des fenêtres de Windows est relue (`screenCover`, `packages/core/src/screencover.ts`) ; un écran qui reste plus d'une seconde sans fenêtre de Cyber Pinball qui le couvre, ou sous une barre des tâches, donne « Écran « Topper » : aucune fenêtre de Cyber Pinball ne le couvre, le bureau Windows se voit. », puis « de nouveau couvert ».
  Le test d'endurance compte ces constats par lancement (« écrans découverts »).
  « Bureau Windows » du menu système suspend la règle jusqu'au retour ;
- **mode bureau**, la règle inverse (`app/src/desktop-mode.ts`, menu système > « Quitter ou éteindre » > « Bureau Windows » ou Ctrl+Maj+D) : tous les écrans du PC redeviennent utilisables, quel que soit leur nombre.
  Chaque fenêtre de l'application quitte son écran, quelle qu'elle soit (`BrowserWindow.getAllWindows`) : les fenêtres du front-end sont réduites, les voiles noirs cachés (`hideCovered`, sortis du plein écran d'abord pour ne pas revenir en bleu pâle), et les barres des tâches qu'une partie aurait laissées masquées reviennent.
  Le son de chaque page de l'application est coupé jusqu'au retour (`DesktopContents`), juke-box compris.
  Sans cela, un seul écran revenait souvent, parce que seules les fenêtres du front-end étaient réduites et que les voiles, sans bouton dans la barre des tâches, restaient en plein écran sur tous les écrans.
  Au bureau, deux fois par seconde, une fenêtre de Cyber Pinball revenue sur un écran (voile d'un écran branché entre-temps, fenêtre rouverte) est rangée de nouveau (« Mode bureau : « … » était revenue sur son écran, de nouveau rangée. »), et le gardien signale un écran encore recouvert, même en partie (« Mode bureau : écran « Topper » encore couvert par « … ». », `desktopBlockers`).
  Ctrl+Maj+D devient un raccourci global le temps du mode bureau (rendu au retour ; s'il est déjà pris par un autre programme, la console le dit et la barre des tâches reste le chemin du retour).
  **Bouton « Bureau Windows » de la borne** (Boutons de l'interface, facultatif, `navigation.desktop`, sans touche de secours) : d'un appui, de n'importe quel écran du front-end, il fait comme Ctrl+Maj+D (`handleKey`, porte `shortcut.desktop` du mode invité).
  Bouton de joystick, il est suivi au bureau (`watchDesktopButton`, `app/src/start-relaunch.ts`) : relâché puis appuyé de nouveau, il ramène le front-end, sauf pendant une partie de VPX lancée depuis le bureau.
  Touche du clavier, il n'est pas lu au bureau (un raccourci global sans Ctrl prendrait cette touche à tout Windows) : Ctrl+Maj+D, la barre des tâches ou Start maintenu ramènent alors le front-end.
  L'aide-mémoire et l'entrée « Bureau Windows » nomment ce bouton.
  Au retour, chaque écran retrouve d'abord son voile (un écran branché pendant le mode bureau reçoit le sien), puis les fenêtres rangées reviennent devant lui, et le playfield reprend le premier plan.
  **On revient là où on était** (16/11/2026) : le mode bureau ne ferme plus l'écran ouvert (rubrique « Borne » sur « Bureau Windows », Vision 3D, fiche d'une table…), qui attend tel quel ; avant, le retour se faisait toujours sur la roue.
  Une relance au retour (quart de tour de l'écran) le reprend aussi (voir l'orientation des écrans).
  **Ctrl et Maj d'un raccourci n'agissent pas** (`packages/core/src/modifier-chords.ts`) : au clavier, Ctrl gauche est le MagnaSave gauche (collection précédente sur la roue) et Maj gauche le flipper gauche, et Ctrl+Maj+D changeait de collection ou reculait d'une ligne avant d'ouvrir le bureau.
  Dans les fenêtres du front-end, l'appui d'une touche modificatrice attend 300 ms (`CHORD_HOLD_MS`) : relâchée avant, elle agit à son relâchement ; tenue, elle agit au bout du délai puis se répète comme avant ; suivie d'un raccourci de Cyber Pinball (Ctrl+Maj+D, Ctrl+Maj+K, Ctrl+Q, `isAppShortcut`), ni son appui ni son relâchement n'agissent ; suivie d'une autre touche, elle agit juste avant elle.
  Des modificateurs tenus ensemble (combinaison de déverrouillage du mode invité) arrivent tous, dans l'ordre, au bout du délai.
  Boutons de joystick, téléphone et manettes du casque n'y passent pas.
  Une touche D tenue au retour ne renvoie pas au bureau (répétition ignorée).
  Tests : `packages/core/src/test/bureau-reprise.test.ts`.
- **fermeture complète, une seule instance** (`app/src/app-lifetime.ts`, `app/src/single-instance.ts`, règles dans `packages/core/src/lifetime.ts`) : une fenêtre du front-end ou de l'assistant fermée depuis Windows (bouton de Cyber Pinball dans la barre des tâches, Alt+F4) ferme toute l'application, ses autres fenêtres et ses voiles compris, comme la dernière fenêtre qui a un bouton dans la barre des tâches (réglages de VPX seuls).
  Avant, seul le playfield se fermait : le fronton, le DMD, le topper et les voiles restaient ouverts, invisibles en mode bureau, et des processus « Cyber Pinball » restaient dans le gestionnaire des tâches (signalement du 08/11/2026).
  Le mode invité refuse toujours Alt+F4.
  Une fermeture demandée qui n'aboutit pas est forcée au bout de 15 s (« Fermeture : Cyber Pinball tourne encore 15 s après la demande (…) ; sortie forcée. », avec les fenêtres restées ouvertes).
  Si le processus principal ne répond plus à la fermeture (cas vu après une partie de Ghostbusters LE : « Application Hang » dans Windows), un garde-fou indépendant le tue au bout de 25 secondes ; les barres des tâches et l'orientation de tes écrans sont alors rendues au démarrage suivant, comme après un plantage.
  Les fenêtres dont le rendu s'arrête pendant la sortie ne sont plus rechargées en boucle : elles meurent avec l'application.
  Le journal (`journal.txt`) note chaque étape de la sortie, début et fin avec sa durée : la dernière ligne « début » sans « fin » désigne ce qui bloque.
  Un second lancement ne démarre pas à côté du premier : l'instance ouverte quitte le mode bureau ou reprend le premier plan (pas pendant une partie), et le second lancement se ferme ; il attend jusqu'à 8 s une instance en train de se fermer (relance de la borne dédiée, double-clic juste après avoir quitté).
  Le verrou est celui d'Electron, lié au profil : chaque bac à sable d'essai a le sien ; le nouveau processus d'une relève démarre tout de suite et prend le verrou quand l'ancien est sorti.
  Tests : `packages/core/src/test/fermeture-complete.test.ts`.

Des tests fixent la règle : aucune fenêtre n'est masquée par `hide()` (sauf les voiles, par `hideCovered`, en mode bureau seulement), l'application ne se relance que par `relaunchCovered`, le gardien démarre avant les autres fenêtres (`packages/core/src/test/screencover.test.ts`) ; toute fenêtre naît sans fond système, plein écran et réduction ne passent que par `cover-display.ts` (`packages/core/src/test/offscreen.test.ts`) ; en mode bureau, avec les écrans simulés de `packages\core\ecrans-simules` (1 à 4 écrans), aucune fenêtre de Cyber Pinball ne recouvre plus rien, puis chaque écran est de nouveau couvert au retour, son voile remis avant sa fenêtre (`packages/core/src/test/mode-bureau.test.ts`).

**Aucune fenêtre d'éditeur ni d'audit.**
En `-Play`, VPX 10.8.1 ne crée pas son éditeur (`PlayTableCommand`, `src/core/AppCommands.cpp`) : pas d'audit de la table (la boîte « Table audit » n'existe que dans l'éditeur, à l'ouverture d'une table en erreur), pas d'éditeur de script (une erreur de script va au journal et en notification dans la partie), pas de fenêtre de progression, de débogueur ni de choix de table.
Vérifié sur le PC de développement avec trois tables, dont Terminator 2 1.25, dont l'audit signale 18 erreurs : seules les fenêtres « Visual Pinball Player », « Visual Pinball Backglass » et « Visual Pinball Score View » (classe `SDL_app`) s'affichent ; « Visual Pinball Topper » est créée cachée quand le topper n'est pas affecté ; rien de plus à la sortie.

Deux réglages de VPinballX.ini font encore poser une question à VPX en plein chargement ; Cyber Pinball les gère (écrits à chaque synchronisation, modification à la main repérée et jamais écrasée en silence, comme les autres clés gérées) :

| Réglage | Valeur écrite | Sinon |
| --- | --- | --- |
| `[Player] SecurityLevel` | `0` : tous les objets ActiveX du script autorisés (défaut de VPX) | de 1 à 3, « This table is attempting to create an object of type … » (Oui / Non) pour chaque objet, même `Scripting.Dictionary` ; à 4, tous refusés et le script s'arrête |
| `[PlayerVR] AskToTurnOn` | `2` : VR éteinte (défaut de VPX) ; une partie en VR a son propre INI (« Réalité virtuelle », plus bas) | à 0, « Connection to VR headset failed / Retry connection ? » (Oui / Non) ou « VR mode activated but OpenXR initialization failed. » ; la version Windows de VPX inclut OpenXR |

Chaque autre fenêtre visible de VPX est classée (`classifyVpxWindow`, `packages/core/src/vpxwindows.ts`) :

- **boîte de dialogue** (`#32770`) : la partie s'arrête et son texte devient le message à l'écran, sans les boutons.
  L'invite ActiveX et celle du casque VR sont reconnues : le message nomme le réglage à remettre.
  Le texte est lu par `WM_GETTEXT` (`windowControls`) : c'est le seul moyen de lire une zone d'édition d'un autre processus, où VPX met le rapport d'audit et les erreurs de script ;
- **formulaire d'options de la table** : boîte qui contient au moins une case à cocher ou un bouton radio, et un bouton OK (ou un seul bouton à presser).
  C'est celle que `core.vbs` construit avec `VPinMAME.WSHDlg` (`cvpmDips`) quand une table propose ses options au démarrage, par exemple « TABLE OPTIONS MENU » d'Addams Family VPW.
  Elle n'apparaît que si VPinMAME est enregistré dans Windows, souvent sur une borne qui vient d'un autre frontend.
  Personne ne peut y répondre sur une borne sans souris : Cyber Pinball presse son OK (`pressDialogButton`, `WM_COMMAND` posté), comme un clic, et la partie continue avec les choix déjà enregistrés par la table.
  Si la boîte est encore là 3 s après, la partie s'arrête comme pour une erreur.
  Avant le 12/11/2026, elle arrêtait la partie, et la table reposait la question à chaque lancement : elle ne se jouait jamais ;
- **message du script à un seul bouton OK** : boîte ouverte par le script de la table (MsgBox, titre « VBScript » ou celui que lui donne le script) qui n'a qu'un bouton, nommé OK, sans case à cocher, bouton radio ni champ de saisie.
  Il n'y a rien à décider : Cyber Pinball presse OK comme pour le formulaire d'options, et la partie continue (*Goldorak* : « UltraDMD userfiles directory … does not exist », qui arrêtait la partie comme une erreur).
  Le message reste au journal de la borne : « Message du script de la table validé par OK, la partie continue : « … » ».
  Si la boîte est encore là 3 s après, la partie s'arrête comme pour une erreur.
  Une question (Oui / Non, Annuler) et les boîtes de VPX lui-même (titre « Visual Pinball ») arrêtent toujours la partie ;
- **aide de débogage de `core.vbs`** (« Click YES to Add a ball to the Trough… »), que le bouton Extra Ball de VPX (touche B, même sans bouton sur la borne) ouvre sur une table à ROM : pendant une partie lancée par Cyber Pinball, elle ne s'ouvre pas.
  Cyber Pinball corrige pour cela `core.vbs` (copie `.cyberpinball-avant` gardée, [vpmaddball.ts](../../packages/core/src/vpmaddball.ts)) ; le journal note les appuis, VPX lancé hors de Cyber Pinball ne change pas et une table qui se sert elle-même de cette touche la reçoit toujours.
  Quand `core.vbs` ne peut pas être corrigé, la boîte est fermée par Annuler, sans effet sur la table ;
  Cyber Pinball ne répond jamais Oui ni Non à ta place, et les autres questions des tables restent fatales ;
- **fenêtre de l'éditeur**, si une autre version de VPX en ouvrait une : l'éditeur (classe `VPinball`), l'éditeur de script (`CVFrame`), « Preparing Table » et le débogueur sont masqués (les fermer quitterait VPX ou poserait une question), l'audit de la table (boîte « Dialog » dont le texte commence par « Table audit: » ou « This table contains error(s) ») est fermé ; la partie continue, le jeu reprend le premier plan ;
- **fenêtre inconnue** : laissée à l'écran.

Le formulaire d'options, le message du script et les deux derniers cas laissent un constat d'une phrase (`LaunchResult.notices`) : écrit dans la console à la fin de la partie, ajouté au message d'une partie échouée et au bilan du test d'endurance (« autres fenêtres de VPX »).

**VPX arrêté en démarrant.**
Un `vpinball.log` que ce lancement n'a pas écrit (plus ancien que lui, `logWrittenSince`) n'est jamais lu comme le sien : sa fin ne paraît pas à l'écran d'échec.
VPX planté avant d'écrire la moindre ligne de son journal n'avait pas encore ouvert la table : l'écran d'échec dit « VPX s'est arrêté en démarrant », la panne de VPX et non de la table, avec une même signature pour toutes les tables (`vpxStartupCrash`, [vpxfailure.ts](../../packages/core/src/vpxfailure.ts)).
Cyber Pinball compare alors les fichiers de son VPX à ceux de l'archive (voir « Fichiers de VPX contrôlés » dans [Installation et organisation des fichiers](installation-et-organisation-des-fichiers.md#installation-et-organisation-des-fichiers)) : remplacés hors de Cyber Pinball, ils sont nommés à l'écran et Start remet leurs originaux ; sinon l'écran renvoie à « Santé de la borne ».
Cas réel : un autre VPX copié par-dessus celui de Cyber Pinball (SDL 3.2.18 à la place de 3.4.14) arrêtait VPX 0,2 s après chaque lancement, sur toutes les tables.
VPX arrêté juste après le démarrage du PuP-Pack : l'écran d'échec le dit et propose de rejouer la table sans son PuP-Pack (Start), rangé à part ; « Réactiver le PuP-Pack », dans « Parties du jeu », le remet tel quel (voir [PuP-Pack désactivé, table par table](pup-pack-desactive-table-par-table.md#pup-pack-désactivé-table-par-table)).
Si VPX reste bloqué à la fermeture (écran figé, son de la bille en boucle) et ne se ferme pas dans les 10 secondes qui suivent la fin de la partie (3 secondes seulement quand son journal reste muet après « PUP Manager stop » : un PuP-Pack lourd comme *Back to the Future* qui se fige à l'arrêt), Cyber Pinball le ferme, relève la partie et te ramène à l'écran des tables, avec une note qui explique ce qui s'est passé : il n'y a pas à redémarrer la borne.
Quand VPX s'est figé en arrêtant le PuP-Pack, cette note te propose de jouer la table sans son PuP-Pack.
Quand VPX s'arrête sans laisser de rapport de plantage, le rapport joint l'événement de Windows qui nomme le module fautif (le plugin PuP, par exemple), et l'écran d'arrêt le cite.
Un plantage de VPX dont le rapport n'a pas fini de s'écrire est annoncé comme un plantage, et non comme un blocage en quittant la table.

**ROM qui ne démarre pas.**
La fenêtre de jeu s'ouvre mais la machine reste inerte quand PinMAME ne peut pas démarrer la ROM.
Cyber Pinball le lit dans le journal de VPX pendant la partie et l'affiche par-dessus le jeu : « La ROM « … » n'a pas démarré », avec les fichiers qui manquent dans son zip.
Au retour, l'écran des tables dit quoi faire : remplacer le zip, dans `pinmame\roms` de la table, par un zip complet de cette révision exacte, puis relancer ([romstart.ts](../../packages/core/src/romstart.ts)).
Pour une table qui propose plusieurs ROM (*Twilight Zone*, par exemple), Cyber Pinball prépare celle que la table choisit : la première partie ne s'arrête pas sur « FACTORY SETTINGS RESTORED ».

**Rapport d'une partie échouée.**
L'écran d'échec propose « Flipper : envoyer un rapport aux développeurs » (au téléphone, « Envoyer un rapport aux développeurs ») : le problème déjà rappelé, la fiche technique, la santé de la borne et les journaux joints, chiffrés et anonymisés comme le rapport de la [fiche technique](fiche-technique.md#fiche-technique).
« Envoyer le rapport » part d'un appui ; « Décrire ce qui s'est passé » reste facultatif, et « Voir le contenu du rapport » liste ce qui part.
Un plantage de VPX dont le rapport automatique est parti (accord donné, voir [Retours et propositions](retours-et-propositions.md#retours-et-propositions)) a sous l'erreur un encart 👌 « L'équipe a été prévenue » : les développeurs vont l'examiner.
Le flipper devient alors « Flipper : ajouter des détails pour les développeurs » et n'envoie plus que la description, le rapport technique étant déjà parti.
Le rapport d'un lancement échoué joint le `crash.txt` de VPX (sa pile d'appels, qui nomme le module fautif) ; un journal de VPX plus ancien que le lancement y est joint sous le nom `vpinball-partie-precedente.log` au lieu de passer pour celui du plantage (`launchAttachments`, [app/src/launch-evidence.ts](../../app/src/launch-evidence.ts)).
Une partie réussie efface ces pièces.

**Script écrit pour un ancien core.vbs.**
*Back to the Future (Data East 1990)* s'arrêtait à chaque lancement sur « Table script bug: cvpmFlips2.Init is called twice. Maybe 'vpmInit Me' is duplicated in the code ? » : son script appelle `vpmInit Me` deux fois dans `bttf_Init`.
Les anciens core.vbs le laissaient faire (un second `vpmInit` ne refait rien : événements déjà créés, mêmes réglages de PinMAME) ; celui de VPX 10.8.1-5436 (`cvpmFlips2.Init`) affiche ce message et quitte la partie (`QuitPlayer 2`).
Les scripts que VPX fournit aux tables refusent ainsi des maladresses d'anciennes tables : chaque cas connu est une règle de [scriptcompat.ts](../../packages/core/src/scriptcompat.ts), qui le repère dans le texte du script (sans VPX), le corrige sans déplacer une ligne et reconnaît le message par lequel VPX s'arrête.
Pour `vpmInit` : à partir de deux appels dans le code (commentaires, chaînes, `objet.vpmInit` et un `vpmInit` défini par le script écartés), le `.vbs` de Cyber Pinball (`scriptpatch.ts`, comme pour les PuP-Packs) remplace chaque appel par `CyberPinball_VpmInit`, défini après la dernière ligne, qui n'appelle `vpmInit` que la première fois ; sa dernière ligne garde `"compat": ["vpmInitOnce"]`, que les autres réparations du `.vbs` (PuP-Pack, table mise à jour) conservent.
La table n'est pas modifiée ; un `.vbs` venu d'ailleurs est corrigé lui-même.
Constat du diagnostic « Script écrit pour un ancien core.vbs » (`scriptCoreCompat`), réparé dès l'installation et avant chaque partie (`PUP_PLAY_REPAIRS`) ; les tables déjà installées en profitent sans rien faire (voir « Scripts relus quand un correctif arrive », plus bas).
Quand le texte ne montre rien (un seul `vpmInit`, dans une Sub appelée deux fois), la partie arrêtée par ce message fait corriger le `.vbs` aussitôt (`repairScriptAfterStop`), et l'écran d'échec dit « Cyber Pinball a corrigé le script de la table (…) : relancez-la. ».
**Procédure redéfinie à chaque clignotement** (`executeGlobalOnce`) : des tables s'arrêtaient un instant à chaque clignotement d'une lumière (*Daredevil*, *Hellboy*, et les nombreuses tables qui recopient la routine `FlashForMs` ou `SetFlash`).
Leur script redéfinit la Sub `<lumière>_Timer` par `ExecuteGlobal` à chaque appel, et Windows fait analyser par son antivirus (AMSI, Microsoft Defender par défaut) chaque texte que VBScript compile pendant la partie, le fil des images de VPX attendant la fin de l'analyse : sur une borne, *Daredevil* faisait 155 arrêts de 100 à 1 000 ms en trois minutes.
La règle repère un `ExecuteGlobal` qui définit une procédure depuis une Sub (donc pendant la partie), et le `.vbs` de Cyber Pinball le remplace par `CyberPinball_ExecuteGlobal`, défini après la dernière ligne, qui ne recompile une procédure que si son texte a changé depuis la dernière définition de ce nom ; tout autre texte est exécuté comme avant, à chaque fois.
La table n'est pas modifiée ; un `.vbs` venu d'ailleurs est corrigé lui-même.
Le diagnostic le dit dans la fiche de la table (« Script qui arrête la partie à chaque clignotement », action « Ne redéfinir une procédure que si elle change ») et le répare avant chaque partie ; un script protégé ne se corrige pas.
Tests : `code-dynamique.test.ts` (repérage, lignes à leur place, exécution par `cscript`, diagnostic).
**Minuterie décrite par un texte** (`timerTextOnce`) : des tables s'arrêtaient un instant chaque fois qu'une minuterie de leur script arrivait à échéance (*Guardians of the Galaxy*, *Game of Thrones*).
Leur script donne à `vpmTimer` (`AddTimer`, `PulseSwitch`) un texte à exécuter plutôt qu'une procédure (`GetRef`) : le core.vbs compile ce texte par `Execute` à chaque échéance, et l'antivirus de Windows l'analyse chaque fois, comme pour les clignotements.
Le `.vbs` de Cyber Pinball fait passer les scripts de VPX que la table charge (`GetTextFile` : le core.vbs et les scripts de système) par `CyberPinball_TextFile`, qui les corrige au chargement : avant cet `Execute`, `CyberPinball_TimerCall` fait d'un texte déjà vu une Sub compilée une seule fois.
Un texte vu une seule fois, ou qui se sert des variables internes de la minuterie, reste exécuté comme avant.
Ni la table ni les scripts de VPX sur le disque ne sont modifiés.
Le diagnostic le dit dans la fiche de la table (« Script qui arrête la partie à chaque minuterie », ou « … à chaque clignotement et à chaque minuterie », action « Ne compiler chaque texte qu'une fois ») et le répare avant chaque partie ; les fichiers de la table nomment alors le `.vbs` « minuteries sans analyse de l'antivirus ».
Tests : `minuteries-texte.test.ts` (repérage, lignes à leur place, même résultat avec et sans correctif par `cscript`, core.vbs installé, diagnostic).
Les minuteries décrites par un texte (*Guardians of the Galaxy*, *Game of Thrones*…) sont compilées une seule fois, et celles écrites telles quelles dans la table le sont d'un seul coup au chargement, au lieu d'une analyse à chaque échéance.
**Commande rangée dans un texte avant d'être exécutée** (`Execute qCmd` de *Guardians of the Galaxy*, à chaque scène) : même cause, même arrêt.
Le diagnostic les repère (« Script qui arrête la partie à chaque commande exécutée ») et la copie du script que joue VPX compile chaque texte une seule fois ; la table n'est jamais modifiée, et un texte qui dépend de la procédure qui l'exécute reste exécuté comme avant.
Un script adapté par une version précédente de Cyber Pinball est refait d'office avant la partie avec les correctifs d'aujourd'hui, au lieu d'être pris pour un script venu d'ailleurs.
Quand la partie s'arrête par à-coups, le journal dit si le script de la table faisait analyser du texte par l'antivirus à ce moment-là (`amsi.dll` et `vbscript.dll` relevés sur la pile), et le journal comme le rapport nomment l'antivirus en cause : Microsoft Defender, McAfee (`mc-sec-plugin-x64.dll`, `mfe*`), Avast et AVG, Bitdefender, Kaspersky, ESET, Malwarebytes, Sophos, ou tout autre antivirus qui se déclare comme fournisseur AMSI.
Avant, seul Defender était reconnu : un à-coup causé par un autre antivirus restait sans explication.
**Composants .NET des scripts** : les anciens composants ActiveX .NET des scripts de table utilisent le moteur .NET présent sur Windows, même sans .NET 3.5.
Cela évite l'arrêt de l'initialisation des musiques, puis les erreurs UltraDMD en cascade, sans modifier les tables.
**Erreurs de script de la dernière partie** : le diagnostic donne la première erreur de script et le nombre d'erreurs de la dernière partie de la table, sans confondre les tables, et retire ce constat après une nouvelle partie sans erreur.
Il indique aussi les scripts complémentaires que VPX n'a pas pu charger, avant les erreurs de variables ou d'objets qui en découlent, pour cette dernière partie seulement.
**Appel refusé par le fronton B2S de VPX** (`b2sArgs`) : le plugin B2S de VPX 10.8.1, qui tient lieu de B2S Server, n'accepte que des nombres à certaines places de ses fonctions (`B2SSetData`, `B2SSetScore`, `B2SSetLED`…).
Un nombre écrit en texte (« "1" ») passe ; tout autre texte est refusé (« Failed to convert a parameter in call to B2S_Server.B2SSetData » dans `vpinball.log`), et la procédure du script qui faisait l'appel s'arrête, alors que B2S Server l'acceptait.
*Champions League 2023* s'arrêtait ainsi pendant son initialisation, avant de créer son DMD : « Objet requis: 'UltraDMD' » sur tout le plateau, à chaque tour.
Le `.vbs` de Cyber Pinball fait passer ces appels par des procédures (`CyberPinball_B2S…`) qui convertissent en nombre un texte numérique, aux seules places qui n'acceptent qu'un nombre, et qui laissent le script continuer si le fronton refuse encore : un élément du fronton qui ne s'allume pas plutôt qu'une table arrêtée.
Quand le texte du script montre à coup sûr un tel appel (texte écrit en clair qui n'est pas un nombre, ou texte assemblé par `&` ou `CStr`), la copie corrigée est jouée dès la première partie.
Un texte venu d'une variable ne se voit qu'en partie : le refus que VPX écrit dans son journal réclame alors le correctif, appliqué avant la partie suivante.
La table n'est pas modifiée.
Le diagnostic le dit dans la fiche de la table (« Script arrêté par le fronton B2S de VPX », action « Adapter les appels au fronton B2S ») et le répare avant chaque partie.
Tests : `b2s-arguments.test.ts`.
**Dossier du DMD cherché dans TablesDirectory** (`tablesDirectoryDmd`) : UltraDMD et FlexDMD chargent leurs images d'un dossier livré avec la table (« Table.UltraDMD »).
La plupart des scripts le cherchent dans le dossier courant, que VPX 10.8 place sur celui de la table ; d'autres passent par `TablesDirectory`, où VPX met son propre dossier « Tables » (à côté de son exécutable, sinon un dossier « tables » dans celui de la table), jamais le dossier de la table : avec une table par dossier, ce DMD restait vide.
Le `.vbs` de Cyber Pinball remplace `TablesDirectory` par le dossier de la table (`CyberPinball_TableDir`, relevé au chargement du script), sur les seules lignes qui mènent au dossier du DMD.
La table n'est pas modifiée.
Le diagnostic le dit dans la fiche de la table (« DMD cherché hors du dossier de la table », action « Chercher le DMD dans le dossier de la table ») et le répare avant chaque partie.
Tests : `dossier-ultradmd.test.ts`.
**Contacts pressés au démarrage** : une table dont le script presse des contacts de la ROM dès le démarrage (*Stargate* : « SWITCH SHORT RETURN 5 » en boucle sur le DMD) attend la fin du démarrage de la ROM, sans que la table soit modifiée.
**Scripts relus quand un correctif arrive.**
Cyber Pinball garde ce qu'il a lu du script de chaque table (`<données>\cache\scripts.json`), et le diagnostic s'y fie sans relire le script.
Chaque lecture note les correctifs de script que la version savait repérer (`COMPAT_FIXES`) : une lecture faite avant l'arrivée d'un correctif est refaite dans le `.vpx` lui-même, sans lancer VPX, dès que la santé de la borne, le diagnostic ou la préparation d'une partie la demande.
Avant cela, un correctif publié ne s'appliquait jamais sur une borne dont les tables avaient déjà été lues (*Daredevil* et *Hellboy* s'arrêtaient encore à chaque clignotement).
Tests : `scripts-cache.test.ts`.
**Pièce VR dessinée hors du casque** (`vrRoomOnScreens`) : une version VR de table allume sa pièce (meuble, salle, fronton en 3D) par un interrupteur du script ; une table hybride le garde pour le casque (« If RenderingMode = 2 or VRTest = 1 »), mais une version faite pour le casque seul l'allume d'office (« Const VR_Room = 1 »), et un interrupteur d'essai laissé à 1 (`VRTest`, `LiveViewVRSim`) l'allume même dans une table hybride.
Sur les écrans, VPX dessine alors toute la pièce à chaque image alors qu'elle ne sert que dans le casque.
La règle repère ces interrupteurs allumés hors de toute Sub (`VR_FLAG`), et le `.vbs` de Cyber Pinball multiplie leur valeur par `Abs(RenderingMode = 2)`, qui vaut 1 en VR et 0 sur les écrans, sur la même ligne (une `Const` devient une variable).
Le diagnostic le dit dans la fiche de la table (« Pièce VR dessinée hors du casque », action « Réserver la pièce VR au casque ») et le répare avant chaque partie ; un script protégé ne se corrige pas : le constat conseille la version sans VR, ou l'interrupteur mis à 0 dans l'éditeur de VPX.
Tests : `vr-hors-casque.test.ts`.
Tests : `scriptcompat.test.ts` (repérage, lignes à leur place, exécution par `cscript` sur un faux core.vbs : un seul appel à `vpmInit`, diagnostic, PuP-Pack, table mise à jour, `.vbs` venu d'ailleurs, message d'arrêt) et la table piégée `scriptCoreCompat`.
Avant la partie, les images du DMD que FlexDMD tire de la table sont chargées pendant l'écran de chargement, et les vidéos du DMD trop grandes sont ramenées à la taille du DMD : voir [DMD de FlexDMD et d'UltraDMD sans arrêt en partie](plugins-de-vpx-backglass-pup-et-dmd.md#dmd-de-flexdmd-et-dultradmd-sans-arrêt-en-partie).

`node scripts/sonde-fenetres.mjs --exe … --ini … --table …` (après `npm run build`) relève toutes les fenêtres d'une partie, cachées comprises, avec ce qu'en ferait le lanceur ; `--commande Edit` ouvre la table dans l'éditeur pour vérifier la reconnaissance de l'éditeur et de l'audit sur de vraies fenêtres.
Toujours sur des copies de la table et de VPinballX.ini.

**DMD réglé pour le mode bureau.**
Une table qui choisit son DMD par une option du menu de VPX réglée par défaut pour le mode bureau (*JP's Space Cadet* v7.0 : « DMD Type » sur « Desktop DMD ») laissait la fenêtre du DMD noire sur une borne.
Sur une borne qui a un écran ou une zone de DMD, cette option passe sur FlexDMD dans le `.ini` de la table, dès l'installation et avant chaque partie (`PUP_PLAY_REPAIRS`), sans écraser un choix fait dans le menu de VPX : voir [DMD réglé pour le mode bureau](plugins-de-vpx-backglass-pup-et-dmd.md#dmd-réglé-pour-le-mode-bureau).

**Volume de la ROM avant et après la partie.**
Juste avant la partie, Cyber Pinball pose dans la mémoire de la ROM le volume voulu (le choix du joueur, ou le volume conseillé à la place d'un volume d'usine bas) ; après, un volume changé à la porte du monnayeur devient le choix du joueur.
Jamais pendant la partie, ni dans le double d'une partie entre amis, ni pour « Régler l'affichage en partie » : voir [Volume de la ROM](son.md#volume-de-la-rom).

**Cadence de chaque partie.**
Une table qui rame ne laissait aucune trace : ni le journal de VPX ni les rapports ne disaient combien d'images par seconde la partie tenait (17/11/2026 : des tables reprises d'une autre installation ramaient sur une borne et pas sur une autre).
Le plugin VPX « CyberPinballDmd », activé dans toutes les parties (voir [Position du DMD en partie](plugins-de-vpx-backglass-pup-et-dmd.md#position-du-dmd-en-partie)), compte désormais les images rendues (`VPXPI_EVT_ON_PREPARE_FRAME`, [cadence.h](../../packages/vpx-vision3d/src/cadence.h)) et range l'écart entre deux images dans un histogramme à la milliseconde ; les 5 premières secondes (préparation de la table, premières vidéos) ne comptent pas.

- **Dans `vpinball.log`** : chaque à-coup (au moins 100 ms entre deux images) au moment où il arrive (« Cadence: stall of … ms at …s », les 30 premiers), puis un bilan toutes les minutes et à la fin de la partie : `Cadence end: frames=… duration=…s fps=… p50=…ms p95=…ms p99=…ms max=…ms late=…% stalls=… worst10s=…fps mem=…MB`.
  Soit les images par seconde, la médiane et les 95e et 99e centiles de l'écart, le plus long écart, la part des images en retard (plus de 1,5 fois la médiane), les à-coups, la pire fenêtre de 10 s et la mémoire privée de VPX ; un bilan `Cadence running` est un bilan d'étape.
  Pendant qu'une image tarde, un fil de veille du plugin suspend un instant le fil des images, copie sa pile et compte les relevés par module ([arrets.h](../../packages/vpx-vision3d/src/arrets.h)) : chaque ligne « Cadence: stall » dit où VPX en était pendant l'arrêt (« … samples: in vbscript.dll …, ntdll.dll … ; under … »), script, décodage d'une vidéo, plugin ou pilote de la carte graphique.
- **Relu après la partie** (`noteGameCadence`, [app/src/game-cadence.ts](../../app/src/game-cadence.ts) ; lecture dans [vpxcadence.ts](../../packages/core/src/vpxcadence.ts)) : seulement ce que VPX a écrit pendant cette partie ; le bilan de fin, sinon le dernier d'étape (VPX arrêté avant la fin, plantage).
  La cadence visée est lue au lancement (« Synchronization mode: … with maximum FPS: …, display FPS: … » : la plus petite des deux ; 60 si la ligne manque).
- **Au journal de la borne**, une ligne en français : « Cadence de la partie (…) : tenue — … images/s pour … visées, médiane … ms, … », suivie du 99e centile, du pire écart, de la part des images en retard, des à-coups, de la pire fenêtre de 10 s, de la mémoire de VPX et de la durée mesurée.
  Le verdict y est « tenue », « RAME », « À-COUPS », « RAME, avec des à-coups » ou « trop courte pour juger » ; sans bilan (plugin absent, partie trop courte), la ligne le dit.
  Après une partie qui a eu des à-coups, une seconde ligne dit où VPX attendait, d'après ces relevés (`stallPlaceJournal`) : « À-coups de la partie (…) : le fil des images de VPX était surtout dans mpclient.dll (… % de … relevés), l'antivirus de Windows… » ; un module connu est nommé par ce qu'il fait : antivirus de Windows, script de la table, décodage d'une vidéo, pilote de la carte graphique.
  Chaque rapport de la borne contient ce journal et celui de VPX de la dernière partie (voir [Fiche technique](fiche-technique.md#fiche-technique)).
- **Verdict** (`cadenceVerdict`) : la partie rame si sa moyenne est sous 90 % de la cadence visée, sa pire fenêtre de 10 s sous 75 %, ou si au moins 10 % des images sont en retard ; elle saccade à partir de 3 à-coups et d'au moins un par minute ; sous 20 s de jeu mesuré, elle est trop courte pour juger.
- **Relevé par table** (`recordGameCadence`) : chaque partie jugée va dans `<données>\logs\cadence-parties.json` (les 3 dernières par table, 400 tables au plus, celles jouées le plus récemment ; écriture atomique), une partie dans le casque marquée comme telle.
  Le diagnostic le lit pour dire qu'une table rame sur cette borne (voir [Santé de la borne](sante-de-la-borne.md#santé-de-la-borne)).
- **Banc et tests** : `scripts/banc-cadence.ps1` (le vrai VPX sur le bureau caché, la même table jouée avec des fenêtres du fronton et du DMD de plusieurs tailles), `packages/vpx-vision3d/test/banc-cadence.cpp` (le compteur seul), [cadence-partie.test.ts](../../packages/core/src/test/cadence-partie.test.ts) (bilan relu champ par champ, même forme écrite par le plugin et lue par Cyber Pinball, cadence visée, verdict, ligne du journal) et le piège `slowTable` de [doctor-traps.test.ts](../../packages/core/src/test/doctor-traps.test.ts).

**Son, DMD et erreurs du script au journal de la borne.**
Une table sans son, un DMD qui ne montre pas ses images ou une erreur du script répétée ne laissent rien à l'écran.
Après chaque partie, Cyber Pinball relit donc ce que VPX a écrit dans `vpinball.log` pendant cette partie (`noteGameCadence`, [vpxgamelog.ts](../../packages/core/src/vpxgamelog.ts), [vpxfailure.ts](../../packages/core/src/vpxfailure.ts)) et en tire, avant la ligne de la cadence, jusqu'à trois lignes du journal de la borne :

- **Erreurs du script** (`scriptErrorsJournal`) : chaque erreur une seule fois, avec la ligne du script, son message et le nombre de fois, la plus fréquente d'abord, cinq au plus : « Erreur du script répétée en boucle pendant la partie (…) : ligne … : « Objet requis: 'UltraDMD' », 540 fois. ».
  Sans erreur répétée au moins trois fois, la ligne commence par « Erreur du script pendant la partie ».
  Une erreur dans une procédure appelée à chaque tour d'une minuterie revient à chaque tour : elle se perdait parmi des centaines de lignes identiques.
- **Son de la partie** (`vpxAudioJournal`) : les sorties du son que VPX a ouvertes, celles qu'il n'a pas trouvées avec la sortie prise à leur place, ses erreurs de son, et la musique qu'il n'a pas trouvée : « Son de la partie (…) : sorties « … » ; sortie absente, remplacée : … ; musique introuvable (cherchée dans le dossier « music » de la table, puis celui de VPX) : « … ». ».
- **Images du DMD de la partie** (`flexAssetsJournal`, tables UltraDMD et FlexDMD) : le dossier d'images que le DMD a utilisé, le nombre d'images chargées, et celles qui sont introuvables, non chargées ou d'un format non pris en charge, cinq au plus de chaque : « Images du DMD de la partie (…) : dossier « … » ; 12 images chargées ; introuvables : black.jpg. ».
  Un DMD UltraDMD orange est normal tant qu'il n'affiche que des textes : le plugin FlexDMD de VPX les dessine dans cette couleur.

Le diagnostic de la table lit aussi la dernière partie de la table dans `vpinball.log` : musique introuvable (voir [Musique et son d'une table](son.md#musique-et-son-dune-table)), images du DMD absentes ou illisibles (voir « Contenu du DMD » dans [Ce qu'il manque pour jouer](ce-qu-il-manque-pour-jouer-parcours-guide.md#ce-quil-manque-pour-jouer--parcours-guidé)).
Tests : `message-du-script.test.ts` (erreurs regroupées), `son-et-dmd.test.ts` (lignes du journal et constats).

**Premier plan et boutons au démarrage.**
Au démarrage, Cyber Pinball insiste pour prendre le premier plan (jusqu'à 30 s, seulement tant que le bureau le tient).
Quand Windows le lui refuse (ouverture de session, relance par le bouton Start), les appuis des boutons de la borne ne sont plus jetés : si le bureau ou la barre des tâches a le premier plan, l'appui va au front-end, qui le reprend ; si une autre application l'a (VPX, un navigateur), rien ne lui est pris.
Le journal dit au bout de combien de temps le clavier, les boutons et le premier plan sont arrivés, ou qu'ils ne sont jamais arrivés, et note tout arrêt du processus principal de plus d'une demi-seconde avec la phase en cours.

**Pendant la partie.**
La fenêtre de jeu reprend le premier plan quand un PuP-Pack, le DMD ou le fronton le lui prend : crédits, Start et flippers répondent toujours.
VPX tourne en priorité « au-dessus de la normale » : quand d'autres programmes prennent le processeur en fond (mises à jour, navigateur, autre front-end resté ouvert), il tient mieux la cadence ; la priorité haute n'est pas utilisée et aucun réglage de Windows ni de VPX n'est modifié.
À la fin de la partie, le PuP-Pack lancé par la table est fermé : il ne reste plus sur le FullDMD.

**Tables Stern Spike (VPinSPA).**
Leur DMD garde la taille choisie (un ancien réglage « taille double » de la ROM ne l'agrandit plus deux fois) et il n'y en a qu'un seul à l'écran, à la place choisie : le DMD de VPX et le DMD virtuel de dmdext, qui le doublaient parfois sur le fronton, sont rangés hors des écrans.
La fenêtre du DMD est placée avant chaque partie d'après la place enregistrée pour la table (sinon celle de la zone DMD de ta configuration) ; DMD masqué, elle est rangée hors des écrans.
Cyber Pinball arrête le contrôleur VPinSPA à la fin de chaque partie, et avant chaque lancement s'il en reste un : il ne joue plus la table en arrière-plan, et la partie suivante ne reste plus sur l'écran de chargement jusqu'à « La fenêtre de jeu n'est pas apparue après 90 s ».
Les vidéos du PuP-Pack déclenchées par le DMD marchent sur ces tables : le diagnostic propose « Reconnaître les images du DMD » comme pour FlexDMD, et dit précisément pourquoi quand ce n'est pas possible.
Une image du DMD rangée dans le fichier de la table dans un format que le DMD de VPX ne lit pas (webp) est dite illisible, sans rien à chercher dans une ancienne installation.

**Navigateur intégré.**
Une page qui ne charge pas (pas de réseau, adresse introuvable) ou une fermeture pendant un chargement ne font plus planter l'application : l'échec est seulement noté au journal.

### Menu en cours de partie

Les deux MagnaSave ensemble ouvrent « Réglages en partie » (dans le casque VR, c'est le menu de VPX qui s'ouvre).
La liste principale annonce une mise à jour de la table quand il y en a une, mène aux sous-menus, et garde les gestes de la partie : « Règles du jeu », la vue 3D, « Cadrage de cette table », « Tous les réglages de VPX » et « Reprendre la partie ».

- **« Réglages du DMD »** : écran, position, taille, format et enregistrement (voir [Position du DMD en partie](plugins-de-vpx-backglass-pup-et-dmd.md#position-du-dmd-en-partie)).
  Quand la partie n'affiche aucun DMD, son cadre et son aperçu ne se montrent que sur cette page, avec leur explication.
- **« Réglages du son »** : tous les volumes (voir [Volume du plateau, du backglass et de chaque sortie](son.md#volume-du-plateau-du-backglass-et-de-chaque-sortie-en-partie)).
- **« Mode débogage »** : affiche, cache ou change l'écran des mesures sans quitter la partie (désactivé, compact, détaillé).

Dans un sous-menu, « Retour » (ou Exit) revient à la liste principale, sur la ligne qui l'avait ouvert.
Quand la liste ne tient pas à l'écran (playfield en paysage), elle défile : la ligne choisie reste visible et un filet sur le bord signale les lignes cachées en haut ou en bas.
À côté d'un grand DMD posé sur le plateau, le menu se raccourcit au lieu de le cacher.
« Cadrage de cette table » ouvre directement la page Point Of View de VPX (les réglages VR dans le casque) avec le VPX corrigé, série 21 au moins ; avec un autre VPX, son menu s'ouvre.

### Règles du jeu en partie

Les règles de la table se lisent sans la quitter, la partie en pause.

- **Les ouvrir** : le bouton « Afficher les règles » de la borne, la ligne « Règles du jeu » du menu en partie, ou le bouton Crédit maintenu 1 seconde (l'appui ajoute un crédit à la table ; Start pressé en même temps l'annule).
- **Choisir l'écran** : flipper gauche pour le plateau, flipper droit pour le backglass ; le choix est retenu (le backglass la première fois).
- **Tourner les pages** : MagnaSave gauche et droit.
- **Voir les tirs d'un guide** : le lanceur les regarde un à un, le tir choisi allumé sur le plateau et sa fiche à la place du texte, puis passe à la page suivante et revient à la première après la dernière.
  Sur une borne sans MagnaSave, il tourne les pages.
- **Reprendre** : Start, Exit ou le bouton des règles.

Au clavier : flèches haut et bas pour l'écran, gauche et droite pour les pages, Entrée pour le tir suivant, Échap pour refermer.
La télécommande au téléphone a la ligne « Tir suivant ».
Dans le casque VR, le bouton « Afficher les règles » ouvre la page de règles de VPX.

### Réalité virtuelle

Menu système > Ma borne > Réalité virtuelle et vision 3D > « Réalité virtuelle » (`app/src/vr.ts`, règles dans `packages/core/src/vr.ts`) : désactivée par défaut, Start bascule.
L'entrée porte un badge « BÊTA » dans tous ses états, car la fonction est en plein essai : une pastille après le libellé (`badge: 'beta'`, type `MenuBadge` de `app/src/library.ts`, réutilisable par toute entrée de menu ; composant `LigneMenu` du design system).
L'entrée lit le runtime OpenXR actif sans réveiller le casque : la variable `XR_RUNTIME_JSON`, sinon `HKLM\SOFTWARE\Khronos\OpenXR\1`, valeur `ActiveRuntime` (`packages/win-displays/src/openxr.ts`), qu'écrivent Meta Quest Link, SteamVR ou Virtual Desktop.
Son détail nomme le runtime ; sans runtime, ou si son manifeste a disparu, l'entrée reste visible, grisée, avec la raison.
Le choix est gardé dans `<données>\vr\reglage.json`.

Activée, chaque partie (pas « Régler l'affichage en partie ») reçoit son propre VPinballX.ini, `<données>\vr\VPinballX.ini`, ou le double d'une partie entre amis, réécrit sur place.
C'est une copie de celui de la borne, qui garde `[PlayerVR] AskToTurnOn = 2`, avec :

- `[PlayerVR] AskToTurnOn = 1` (« Autodetect ») : VPX 10.8.1 joue dans le casque si le runtime répond et que le casque est prêt, sinon sur les écrans, sans aucune question (`Player::Player`).
  La valeur 0 n'est jamais écrite : sans casque, elle bloquerait la borne sur « Retry connection ? » ;
- `[PlayerVR] AddBackglass` : à 1, VPX pose au-dessus du plateau un panneau qui montre ce que dessinerait la fenêtre du fronton (plugins B2S et PUP).
  À 0 pour une table qui a sa propre pièce VR, et donc déjà son fronton : elle se reconnaît à son script (`tableHasVrRoom` : `RenderingMode = 2`, une option `VRRoom` ou `VR_Room`, ou au moins trois objets `VR_…`, commentaires écartés ; 7 tables sur 11 sur le PC de développement) ;
- `[PlayerVR] PreviewDisplay` et `PreviewFullScreen` (`vrPreviewSettings`) : l'aperçu de ce que voit le casque prend la place de la fenêtre de jeu, qui n'existe pas en VR : écran du plateau (`[Player] PlayfieldDisplay`) et même mode (`PlayfieldFullScreen`, plein écran ou fenêtre).
  Le fronton, le DMD et le topper gardent leurs fenêtres en VR (journal de VPX du 9 novembre 2026) : y mettre l'aperçu les superposerait.
  Sans ce réglage, VPX ouvre une fenêtre carrée au centre de l'écran principal.
  Rien n'est écrit quand le VPinballX.ini de la borne choisit déjà l'écran de l'aperçu.
  Recalculé à chaque partie : un écran rebranché change de nom.
  Si VPX confond deux écrans du même nom, la fenêtre est ramenée sur celui du plateau pendant la partie (`VPX_ANCILLARY_WINDOWS`) ;
- les réglages de la VR de la partie précédente : la section `[PlayerVR]` (orientation et position de la table, que VPX enregistre en quittant, `LockFeetToGround`…), sauf l'écran de l'aperçu, et `[Player] VRPreview`.
  Après une partie entre amis, ils sont repris du double avant qu'il parte (`rememberVrSettings`).

En VR, VPX n'ouvre pas « Visual Pinball Player », mais « Visual Pinball VR Preview » (ce qu'un œil voit).
Il crée aussi les fenêtres du fronton, du DMD et du topper, mais cachées, et ne les montre jamais en VR (leur rendu est sauté : « Ancillary windows are not yet supported while in VR mode ») : ces écrans gardent le fond de Cyber Pinball.
L'INI de la partie garde donc les sorties de la borne (`[Backglass] BackglassOutput`, `[ScoreView] ScoreViewOutput`, `[Topper] TopperOutput`, `ANCILLARY_OUTPUTS`) : casque pas prêt, la partie se joue sur les écrans avec ce même INI, et le fronton, le DMD et le topper doivent y être (le 12 novembre 2026, ils étaient éteints : les voix du PuP-Pack d'Aliens sans aucune vidéo).
Une partie repliée sur les écrans sans l'un d'eux est signalée au journal (`screensFallbackGaps`).
Le fronton du casque n'en dépend pas : VPX y dessine par les plugins, quel que soit le mode des fenêtres.
VPX 10.8.1 se fige en quittant une partie dans le casque (trois parties sur trois le 9 novembre 2026, rien dans son journal après la dernière image) : quand Windows déclare l'aperçu figé (5 s sans réponse) et qu'il le reste 3 s de plus, après au moins 20 s de partie, Cyber Pinball le ferme (`isHung`) ; le code 0xCFFFFFFF (« Fermer le programme » choisi dans la fenêtre « ne répond pas » de Windows, `VPX_HUNG_EXIT_CODE`) n'est plus pris pour un échec de la partie.
Le lanceur prend l'aperçu pour fenêtre de jeu (`LaunchResult.vr`), et le journal dit « partie dans le casque » ou « casque pas prêt, partie sur les écrans ».
**Une seule pose, fixe.**
La place de la borne du casque (`<données>\vr\casque.json`) est la seule : à chaque partie dans le casque, elle est écrite dans l'INI de la partie (`placeVpxSettings` : `[PlayerVR] Orientation`, `TableX`, `TableY`, `TableZ`, et la barre avant si la borne est calée), si bien que la table de VPX est exactement où était la borne du front-end.
Rien ne la déplace de soi-même : ni le compagnon (dans la pièce du Quest, un changement d'espace annoncé par le Quest est seulement signalé), ni Cyber Pinball.
Elle ne bouge que sur demande : « Caler la borne », ou le 5 du pavé (dans le front-end, la borne vient devant le joueur ; en partie, VPX recentre la table pour cette partie seulement).
Seulement si rien ne donne de place (ni casque.json, ni place enregistrée par VPX, `vrHasSavedPlace`), la table serait posée à l'origine de l'espace du casque, souvent autour du joueur ; Cyber Pinball attend alors « Startup done » dans `vpinball.log`, puis appuie pour VPX, s'il a le premier plan, sur sa touche de recentrage (`VRCenter`, 5 du pavé numérique : `vrCenterKey`, `centerWhenStarted`) : la table vient devant le joueur, barre avant à `[Player] LockbarHeight` (85 cm par défaut).
Le 5 la recentre à la main, 8 et 2 la montent et la descendent ; VPX garde cette place en quittant.
Pendant une partie dans le casque, les deux MagnaSave ouvrent directement le menu de VPX (sa touche, F12 par défaut), qui s'affiche dans le casque : sa page « Virtual Reality Settings » recentre et déplace la table.
Le front-end de Cyber Pinball, sur les écrans, n'y serait pas vu.
Le menu de VPX est dessiné dans le casque seulement, par-dessus l'image des deux yeux (passe « LiveUI » après `ApplyStereo`, `Renderer.cpp`) : l'aperçu ne le montre pas.
Fermer la fenêtre de l'aperçu arrête la partie comme Échap (`SDL_EVENT_WINDOW_CLOSE_REQUESTED`, `CS_STOP_PLAY`) : avec `-Play`, VPX enregistre les réglages de la VR et se ferme, et Cyber Pinball revient au front-end comme après une partie.

**Charge pendant la partie.**
Pendant une partie, dans le casque ou non, le front-end reste au repos : ses fenêtres gardent une image fixe derrière VPX, le compagnon du casque s'est arrêté après avoir passé la main, et ses écrans rendus hors écran sont fermés.
Pour le vérifier sur la borne, toutes les 5 s, le front-end relève ce que prennent ses processus (`app.getAppMetrics` : principal, GPU de Chromium, pages des écrans, autres) et VPX (`GetProcessTimes`, `processCpuMs` de `packages/win-displays/src/processes.ts`), en pourcentage d'un cœur, sans rien lancer ni réveiller ; à la fin, une ligne du journal résume (« Charge pendant la partie (dans le casque) : Cyber Pinball 1,2 % d’un cœur en moyenne, 3 % au plus (principal 0,4 %, GPU de Chromium 0,3 %…) ; VPX 95 % d’un cœur en moyenne… »).
Elle sert à comparer avant et après un changement (réglages de Link, pilote, version de VPX).
Code : `app/src/game-load.ts`, `packages/core/src/game-load.ts`, test [game-load.test.ts](../../packages/core/src/test/game-load.test.ts).

Limites : le front-end de Cyber Pinball reste sur les écrans (Virtual Desktop montre le bureau dans le casque) ; pas de DMD dans le casque pour une table sans pièce VR (VPX n'y ajoute que le fronton, et ses plugins ne peuvent pas poser d'objet dans la scène) ; un réglage autre que ceux de la VR, changé pendant une partie dans le casque, n'est gardé que s'il est enregistré pour la table (« Réglages de VPX » règle les autres pour toutes les parties).
Tests : `packages/core/src/test/vr.test.ts`.

#### Front-end dans le casque

Réalité virtuelle activée et casque prêt, le front-end de Cyber Pinball se voit aussi dans le casque, posé en borne : le playfield couché devant le joueur et incliné de 6,5°, le bord des flippers vers lui, la barre avant à 85 cm du sol ; au bout du plateau, debout, le DMD (ou FullDMD), le fronton au-dessus, puis le topper.
Sur une vraie borne calée, chaque écran garde sa taille réelle (EDID ou taille saisie dans l'assistant ; sinon une largeur par défaut).
Au bureau, ou sans borne calée, la tête prend les proportions d'une borne (`STANDARD_HEAD`) : le fronton un peu plus large que le plateau (1,05 fois), le DMD de moitié moins large que le fronton (un quart de sa surface), centré dessous, le topper tout petit (0,4 fois le fronton), posé dessus ; chacun garde les proportions de son image.
Dans tous les cas, le playfield au moins celle d'une borne de 42 pouces (`MIN_PLAYFIELD_M`, 93 cm : un playfield de bureau de 17 pouces ferait une borne jouet).
On navigue avec les boutons de la borne, comme d'habitude : les écrans ne changent pas, et Cyber Pinball garde le premier plan.

Le front-end est dessiné à part pour le casque (`app/src/casque-vues.ts`) : une fenêtre de Cyber Pinball rendue hors écran par écran de la borne, la même page que sur les écrans, le playfield en disposition de borne (portrait), quel que soit l'écran du PC, qui garde le front-end en paysage.
Windows ramène une fenêtre, même cachée, à la zone de travail de l'écran principal (1920 × 1032 sur un écran de 1080) : la page garde les proportions de son écran et un zoom lui donne sa mise en page (`headsetViewSize`).
Leurs images sont des textures du GPU (`webPreferences.offscreen.useSharedTexture`) : leur NT HANDLE est dupliqué dans le compagnon (`openHandleTarget`, `packages/win-displays/src/handles.ts`), un neuf à chaque image (Electron en ouvre un par image et Windows en recycle les numéros), et Electron reprend sa texture quand le compagnon répond « libre ».
Ces fenêtres n'entendent rien, ne reçoivent aucun bouton, et ce qu'elles envoient d'elles-mêmes est ignoré (`isHeadsetView`).
Le compagnon natif `cyberpinball-casque.exe` (`packages/casque-vr`, C++, Direct3D 11 et OpenXR) montre chaque image en panneau OpenXR (couche « quad ») ; sans ces fenêtres, il duplique les écrans du PC (duplication de bureau de DXGI).
Il n'ouvre aucune fenêtre.
Bascule entre le PC et le casque : casque porté, le front-end est dessiné pour lui seul, et les écrans du PC se reposent (« Dans le casque », plus rien d'autre à dessiner) ; retiré, ou le menu de Meta ouvert (session OpenXR qui n'est plus « FOCUSED », « porte 0 »), plus rien n'est rendu pour le casque, mais les écrans du PC restent sur « Dans le casque » : pas d'allers-retours à chaque fois qu'on soulève le casque.
Ils ne reprennent le front-end que casque éteint ou Link coupé (voir plus bas).
Le chargeur OpenXR est `openxr_loader64.dll` de la copie de VPX, chargé à l'exécution : rien n'est installé dans Windows.
Cyber Pinball (`app/src/casque.ts`) le lance quand la réalité virtuelle est activée et le runtime présent, lui décrit les panneaux (`packages/core/src/casque.ts`, `headsetPanels`, une ligne par écran sur son entrée standard), et le relance toutes les 15 s tant que le casque n'est pas prêt.
Avant une partie, Cyber Pinball lui passe la relève (« releve ») : il garde le casque, écran de chargement compris, jusqu'à ce que VPX prenne le regard du joueur (sa session OpenXR n'est plus « FOCUSED »), puis reste en veille, sans rien dessiner (« releve … veille ») ; jamais l'accueil de Meta entre le front-end et la table.
La partie finie, le compagnon repart sur une session neuve (`HeadsetMenu.restart`) : une session neuve prend le casque d'elle-même (environ 1 s), alors que la session en veille attendait que le joueur la rechoisisse dans l'accueil de Link (5 à 11 s, essai du 10 novembre 2026).
Un arrêt de session par le runtime (« session-arretee » : accueil de Link, application rechoisie) relance aussitôt une session neuve ; ce n'est pas un casque perdu.
Deux minutes au plus si VPX ne prend pas le casque ; partie sur les écrans (casque pas prêt pour VPX) : arrêté tout de suite.
Dans le casque, le playfield est en portrait, comme sur une borne, même avec un écran de PC en paysage : sa page rendue pour le casque est tournée d'un quart (`headsetTurn`) et prend la disposition de borne.
Une fois par démarrage, quelques secondes après les premières images, le compagnon enregistre l'image de chaque panneau telle qu'il l'envoie au casque (`<données>\logs\casque\<rôle>.bmp`) : un défaut vu dans le casque se compare à elle.
La borne reste à sa place dans la pièce, comme un objet : sa position au sol et son cap sont gardés dans `<données>\vr\casque.json` et redonnés au compagnon à chaque lancement (« ancre »), après une partie comme au démarrage suivant.
Sans place gardée, elle se pose devant le joueur au premier regard que le casque suit vraiment (position et orientation « TRACKED » : posé ou pas encore porté, le casque ne rend qu'une pose figée).
Le 5 du pavé numérique (la touche de recentrage de VPX) et le recentrage du casque (bouton Meta maintenu) la remettent devant le joueur.
Un écran n'est recopié dans le casque que quand son image change (un mouvement seul du pointeur ne compte pas) : un front-end immobile ne coûte rien au GPU ni à Link.
**Fluidité** (essai du 10 novembre 2026 : « ça bouge un petit peu trop, ce n'est pas très fluide ») : la boucle des images du compagnon n'attend plus jamais le GPU ; chaque texture d'Electron copiée lui est rendue (« libre ») quand une requête d'événement posée après la copie a abouti, relue sans attendre à chaque tour (auparavant, `gpuFinish` y attendait la fin de tout le travail du GPU, mipmaps comprises, à chaque image reçue, de quoi manquer des images du casque et laisser sa reprojection faire trembler les écrans).
Casque porté, le compagnon note toutes les 10 s sa cadence : fréquence du casque, images par seconde, images sautées (écart des temps d'affichage prédits), copie et rendu les plus longs, images reçues (« cadence casque … »).
La scène ne bouge jamais d'elle-même : ni halo animé, ni rien d'autre.
**Écrans stables quelle que soit la cadence** (essai du 10 novembre 2026 : « ça donne un peu envie de vomir » en tournant la tête).
Mesuré : 14 à 56 images/s du compagnon pour 72 Hz (« cadence casque »), et, au journal de performance d'Oculus, 147 à 1 359 images de l'application par minute pour 4 320 attendues, 291 à 519 images du PC perdues par minute, la plupart avec un processeur chargé, ASW actif (« ASW Enabled ») sur Link par câble.
La chaîne de pose était juste (`xrWaitFrame`, puis `xrLocateViews` au `predictedDisplayTime`, le rendu, et `xrEndFrame` à ce même temps, tout posé dans STAGE), mais les écrans étaient dessinés dans la couche de projection, sans profondeur : chaque image en retard était réaffichée avec la seule rotation de la tête, et des écrans à un mètre glissaient dès qu'elle bougeait de côté.
Hors calage, les écrans sont donc des couches « quad » posées dans la pièce : le runtime les recompose à chaque image du casque, à leur place exacte, quelle que soit la cadence du compagnon.
La couche de projection (le reste de la scène, et les écrans pendant le calage, où le bout des manettes passe devant) est soumise avec sa profondeur (XR_KHR_composition_layer_depth, proche 5 cm et lointain 50 m comme la projection : `NEAR_Z`, `FAR_Z`) ; le compagnon dit au lancement « profondeur soumise au runtime », ou pourquoi elle ne l'est pas.

**Profil graphique des parties selon la machine** (`packages/core/src/vr-profil.ts`).
Le compagnon dit la carte graphique qui porte le casque (« carte <Mo> batterie|secteur <nom> », gardée dans `<données>\vr\carte.json`).
Le profil se choisit sur des critères généraux, jamais sur un nom de modèle (`vrGraphicsProfile`) :
- **puissant** : 10 Go de mémoire vidéo ou plus, machine de bureau (une borne avec une 2080 Ti) : suréchantillonnage `AAFactor` 1,25, FXAA standard, occlusion ambiante statique, reflets statiques et des billes, bloom gardé ;
- **standard** : 6 Go ou plus, ou un portable (le PC de développement, Quadro RTX 4000 de 8 Go) : `AAFactor` 1, FXAA rapide, ni occlusion ambiante ni bloom, reflets statiques ;
- **prudent** : moins de 6 Go, ou carte inconnue : comme standard, reflets des billes seulement.
Tous coupent le MSAA (4 échantillons au moins dans VPX, trop cher à la résolution du casque), les reflets d'écran (`SSRefl`) et le flou de mouvement.
Le profil n'est écrit dans l'INI de la VR que dans les clés vides : un réglage choisi par le joueur l'emporte.
`[PlayerVR] ResFactor` n'est jamais écrit : VPX 10.8.1 compare la résolution demandée à une limite de texture lue avant que son rendu ne démarre, et retombe toujours sur la résolution recommandée du casque (« Requested resolution exceed the GPU capability » au journal de VPX).
La résolution de rendu se règle donc dans l'application Oculus (plus bas).

**Son dans le casque** (essai du 10 novembre 2026 : le son restait sur le PC, jamais dans les écouteurs du casque).
Cyber Pinball cherche la sortie audio du casque parmi celles de Windows, sur des critères généraux (`headsetAudioOutput` : runtimes et marques de casques dans le nom de la sortie, « Virtual Audio Device » de Link en premier ; jamais les sorties « Steam Streaming » ni celles du PC).
Tant que le front-end est dans le casque, la musique du front-end, les sons de l'interface et le Juke-box sortent sur elle (`menuOutput`) ; en partie dans le casque, VPX aussi, son de la table et du fronton (ROM, PuP, musique), par l'INI de la partie (`[Player] SoundDevice` et `SoundDeviceBG`, `vrAudioSettings`).
Hors du casque, tout revient à la sortie de la configuration (étape « Son »), l'INI de la borne n'étant jamais touché.
Sans sortie de casque (Link pas encore branché : elle est recherchée toutes les 30 s), le son reste sur la sortie de la configuration, et le journal le dit (« Son dans le casque : … »).

**Relevé de Link à chaque partie dans le casque** (`noteLinkStats`) : à la fin de la partie, les statistiques de Link minute par minute, lues dans le journal de performance d'Oculus (`%LOCALAPPDATA%\Oculus\PerfLog_*.json`), sont notées au journal : images présentées, perdues, réaffichées plus de 5 fois (VPX n'en donnait pas de nouvelle), résolution d'encodage ; puis le bilan par minute, avec la pire minute et le profil appliqué (« Link, bilan de la partie (profil VR standard (8 Go de mémoire vidéo, portable, …)) »).
Le 10 novembre 2026, avant profil : 541 images réaffichées plus de 5 fois par minute en moyenne, 733 la pire minute, sur 4 320.
Viser moins de 50.

**Réglages de Link, hors de Cyber Pinball.**
Deux endroits :
- **Application Meta Quest Link** (sur le PC) > Appareils > le casque > Préférences graphiques : **fréquence** (72, 80, 90 Hz) et **résolution de rendu** (le curseur, qui change la résolution recommandée que VPX prend).
- **Oculus Debug Tool** (`C:\Program Files\Oculus\Support\oculus-diagnostics\OculusDebugTool.exe`, à rouvrir après chaque redémarrage du PC) : **Encode Resolution Width** (largeur d'encodage de Link : la netteté reçue par le casque), **Encode Bitrate (Mbps)** (débit), **Asynchronous Spacewarp** (ASW).
Valeurs conseillées, à vérifier avec le bilan de Link :
- **puissant** (borne, 2080 Ti) : 80 Hz si le bilan reste sous 50 images réaffichées par minute (sinon 72 Hz) ; résolution de rendu 1,2× ; largeur d'encodage 3 664 ; débit 300 Mbit/s par câble USB 3 (200 en Air Link) ; ASW « Auto ».
- **standard** (portable, Quadro RTX 4000) : 72 Hz ; résolution de rendu 1,0× ; largeur d'encodage 2 784 (2 304 par défaut sur cette machine, 1 152 points de large par œil : le plafond de netteté de l'essai) ; débit 200 Mbit/s par câble (150 en Air Link) ; ASW « Auto ».
- **prudent** : 72 Hz ; résolution de rendu 0,9× ; largeur d'encodage et débit par défaut ; ASW « Auto ».
  `cyberpinball-casque.exe --diagnostic` liste chaque carte graphique, ses écrans et ce que donne leur duplication, sans rien montrer dans le casque.

Le détail de l'entrée « Réalité virtuelle » dit où il en est : « front-end de Cyber Pinball dans le casque », « front-end dans le casque dès qu'il est prêt », ou « compagnon absent de cette version ».
Le compagnon est construit avec l'application (`npm run deployer`, ou seul : `npm run casque-vr`) quand CMake et les outils C++ de Visual Studio 2022 sont installés ; il ne dépend que de DLL de Windows.

Autour des écrans, le décor décidé le 12 novembre 2026 : une caisse de flipper habillée aux couleurs de Cyber Pinball, dans une capsule d'observation ovoïde ouverte sur l'espace.

- **La caisse** : barre avant et rails latéraux en acier brossé, dessinés d'après des photos de vraies bornes.
  La barre est une tôle creuse qui coiffe le coin avant de la caisse, avec un nez arrondi et une lèvre sur la façade ; ses coins s'enroulent sur les flancs, et son dessus tombe sur celui de la vraie barre calée.
  La vitre et les rails sont presque à fleur, 6 mm sous son dessus ; l'écran est à la place que lui donne le calage, 4 cm sous la vitre.
  Flancs « C Y B E R  P I N B A L L », boutons d'arcade avec leur lueur, tirette, porte, pieds en cornière.
  La tête repose sur l'arrière de la caisse (la caisse va jusqu'à son dos), une enceinte de chaque côté du DMD ; ses joues s'évasent légèrement vers le haut et vers l'avant, comme une casquette.
- **Le ciel** : nébuleuses, étoiles qui scintillent, et un passage lointain toutes les 25 à 45 s, en hauteur ou sur les côtés, jamais devant le plateau ni le fronton.
- **Ciel sans couture** : le raccord de la texture des nébuleuses (u = 0, pile devant le joueur, du zénith à l'horizon) est flouté d'un seul tenant par `scripts/decor-textures.cjs`, qui refuse toute colonne différente de ses voisines de plus de 8 %.
  L'essai `casque-rendu.test.ts` rend le ciel seul (`ciel-seul`) sous 12 angles, sur 360° et jusqu'au zénith, et refuse toute colonne anormale.
- **Construction** : Cyber Pinball construit le décor d'après les panneaux (`packages/core/src/decor.ts`, `buildDecor`), avec l'éclairage de la maquette cuit dans les sommets.
- **Fichier** : il l'écrit en glTF (`glb.ts`) dans `<données>\vr\decor.glb`, refait seulement si les panneaux changent.
  Ses textures sont dans `packages/casque-vr/decor` (dessinées par `scripts/decor-textures.cjs`) et livrées dans `natif\decor`.
- **Affichage** : le compagnon le charge (`decor <chemin>`, `packages/casque-vr/src/decor.cpp`) et le dessine dans la couche de projection, avec la profondeur.
  Le ciel est à l'infini, ses étoiles calculées pixel par pixel.
  Les lueurs prennent la teinte de la table (`teinte <#rrggbb>`).
- **Images des écrans** : rien du décor ne s'y pose (`packages/core/src/test/decor.test.ts`).
- **Pas de scintillement** : deux faces tournées du même côté, à moins d'un millimètre l'une de l'autre, se disputent la profondeur et scintillent dans le casque (le compagnon dessine les deux côtés des faces).
  `coplanarConflicts` (`packages/core/src/decor-controle.ts`) les cherche dans tout le décor ; l'essai du décor exige qu'il n'y en ait aucune, pour chaque configuration.
  Les lueurs sont décollées de leur support de 1,5 mm ; façade, dos et dessous sont entre les flancs, jamais dans leur plan.
- **Dans le front-end seulement** : en partie, rien de Cyber Pinball autour de la table de VPX.
  Quand VPX prend le casque, le compagnon passe en veille sans rien dessiner et libère le décor de la mémoire de la carte graphique ; il le recharge au retour au front-end (« reprise »).
  L'essai `casque-rendu.test.ts` rend la scène hors écran après cinq allers-retours veille/reprise (`cycles 5`) : même image, écrans compris.
- **Un seul compagnon à la fois** : à la fin d'une partie, le compagnon repart sur une session neuve ; le suivant n'est lancé qu'une fois l'ancien sorti, et la sortie d'un ancien ne ferme jamais les écrans ni le canal des textures du suivant (`CompanionCycle`, `packages/core/src/compagnon-cycle.ts`).
  Panne corrigée le 12/11/2026 : après chaque partie, le front-end répondait mais plus aucun écran n'arrivait dans le casque.
- **Alertes au journal** : « [avertissement] Casque : aucune image des écrans n'arrive au compagnon… » quand, casque porté, aucune image des écrans n'est arrivée depuis le lancement du compagnon ; « Casque : erreur ecrans pas soumis au casque 6 s apres … » quand un écran n'est toujours pas soumis au casque 6 s après sa prise ou une reprise.
- **Sans textures** : le compagnon garde le sol mat d'avant (`headsetScene`).
- **À vérifier au casque** : la cadence du compagnon.
  Ce qui est dans la couche de projection se décale des écrans quand elle ne suit pas (essai du 10 novembre 2026).

Hors calage, les écrans sont des couches « quad », recomposées par le runtime à chaque image du casque.
Pendant le calage, ils passent dans la couche de projection, avec la profondeur (`scene::ImageRenderer`, `packages/casque-vr/src/scene.cpp`), pour que les repères et le bout des manettes passent devant le playfield comme dans la pièce.
Chaque image d'écran garde ses mipmaps (`scene::makeImage`) et se lit en filtrage anisotrope : le playfield couché reste net en biais sans scintiller.

Au lancement d'une table, tout fond au noir en 300 ms (`XR_KHR_composition_layer_color_scale_bias` quand le runtime l'a).

`--rendu-essai <scène> <image.bmp>` rend la scène hors écran, les écrans y portant une image témoin orientée (coin haut-gauche rouge, haut-droit vert, bas-gauche bleu).
Lignes de plus dans la scène :
- `decor <chemin.glb>` ;
- `teinte <#rrggbb>` ;
- `vue <x> <y> <z> <tangage> <lacet>` (yeux en mètres, angles en radians) ;
- `temps <secondes>`.

**Manettes : une seule règle, dans le front-end comme en partie** (`packages/core/src/manettes.ts`, `headsetControls`, figée par [manettes.test.ts](../../packages/core/src/test/manettes.test.ts)).
A = valider, toujours ; B = retour ou annuler, toujours ; les joysticks (les deux) déplacent la sélection, répétée tant qu'on les tient ; les gâchettes sont les flippers en partie, précédent et suivant dans le front-end (comme les flippers de la borne, répétées elles aussi) ; les poignées sont les MagnaSave, en partie seulement ; X passe à la collection suivante dans le front-end (comme le MagnaSave droit de la borne sur la roue ; ailleurs, entre la liste et ses actions), le crédit en partie ; ≡ de la manette gauche ouvre le menu du casque (dans le front-end de Cyber Pinball) ou le menu de VPX (en partie).
Dans le front-end, le compagnon lit les actions OpenXR (profil `oculus/touch_controller`) à chaque image tant que le front-end a le regard du joueur, et envoie « bouton <nom> 1|0 » à chaque changement : `start`, `exit`, `menu`, `collection` (X), les gâchettes, et les directions des deux joysticks (`haut`, `bas`, `gauche`, `droite` : l'axe dominant, appuyé au-delà de 0,6, relâché sous 0,4).
Cyber Pinball les remet dans le front-end par le chemin des boutons de la borne (`HEADSET_BUTTONS`, `headsetButton`, `headsetKey` de `app/src/frontend.ts`).
Casque retiré, menu de Meta ouvert ou partie lancée, plus rien n'arrive, et tout bouton tenu est relâché.
**En partie**, ce sont les liaisons OpenXR de VPX 10.8.1 (`XRInputHandler.h`), dont celles par défaut ne suivaient pas cette règle : B donnait un crédit, X ouvrait le menu de VPX, et le clic du joystick gauche alignait la table sur les manettes, en continu (`VRControllerCalibration`, `m_controllerViewCentering` : la table suit alors le milieu des deux manettes, à leur hauteur).
L'INI de chaque partie dans le casque reçoit donc les liaisons de la règle (`vpxHeadsetInput`, `VPX_HEADSET_MAPPINGS`) : A = Start, et « augmenter / valider » dans le menu de VPX (`UIRight`) ; ≡ = le menu de VPX, et retour dans ce menu (`InGameUI`) ; B = pause et reprise (`Pause` : le menu de VPX, collé aux yeux en VR, ne s'ouvre plus par accident, décision du 10 novembre 2026) ; joysticks = haut, bas, gauche, droite de ce menu (le gauche secoue aussi la table, le droit tiré vers soi arme le lanceur, comme par défaut) ; gâchettes = flippers (en deux temps à mi-course) ; poignées = MagnaSave ; X = crédit ; Y = lancer la bille ; les clics des deux joysticks, enfoncés ensemble 3 s = caler la borne, dans le front-end comme en partie (rien d'autre).
Les touches du clavier et les boutons de la borne de chaque action restent ; la disposition automatique de VPX est coupée pour les manettes (`[Input] Device.OpenXR.NoAutoLayout = 1`), sans quoi il remettrait toutes ses liaisons dès qu'il en manque une (`InputManager::SetDeviceDefaultMapping`) ; le lanceur et les secousses aux joysticks sont ajoutés comme capteurs s'ils n'y sont pas (`PlungerSensorCount`, `NudgeSensorCount`).
Le menu du casque montre cette légende, dans le front-end et en partie.
**Assistant des manettes** (pour tous les casques et toutes les configurations) : le compagnon lit chaque bouton et chaque axe du catalogue (`CONTROLLER_ELEMENTS` : gâchettes, poignées, A, B, X, Y, ≡ gauche et droit, clics des joysticks et des pavés, joysticks, pavés), lié pour chaque profil d'interaction OpenXR qui l'a (Touch du Quest, Valve Index, HTC Vive, Windows Mixed Reality), et dit le profil branché (« profil touch »).
Chaque profil a son réglage par défaut (`defaultControllerSetting`) ; celui des Touch est la règle ci-dessus.
Au premier port d'un casque sans réglage pour la configuration active, l'assistant s'ouvre d'office (avant le calage) : les boutons proposés pour ces manettes, puis valider pour les garder, ou retour pour les régler un par un, comme l'étape « Lanceur » de la borne.
**Pause, et la seule sortie d'une partie** (essai du 10 novembre 2026 : Y quittait trop facilement, et un réglage sans sortie enfermait le joueur).
« Retour, Pause » est la fonction obligatoire de l'assistant, pour tous les casques ; « Quitter la partie » est facultative, et aucun réglage par défaut ne la donne.
Au chargement d'une partie dans le casque, le fronton dit en gros « B : pause · tenu : quitter » (le bouton du réglage).
**En partie, le plugin VPX « CyberPinball »** (`packages/vpx-vision3d/src/cyberpinball.cpp`, logique dans `pause.h`, installé dans `<VPX>\plugins\cyberpinball` comme Vision 3D, `app/src/pause-vr.ts`) : appui court sur Pause, VPX se met en pause lui-même ; le plugin le constate (le temps de jeu de VPX, `GetGameTime`, n'avance plus depuis 0,15 s) et montre « PAUSE », « REPRENDRE » / « QUITTER », le choix courant en vert dans un cadre, et dessous, en gros, le rappel des touches avec les vrais boutons du réglage (« JOYSTICK : CHOISIR » puis « A : VALIDER », `[Plugin.CyberPinball] Help`, une ligne par morceau séparé par « · »).
Le joystick (vers le haut « Reprendre », vers le bas « Quitter » : actions `UIUp` / `UIDown` de VPX), les flippers ou les MagnaSave choisissent ; valider (Start) confirme ; Pause de nouveau reprend aussi.
« Reprendre » envoie la touche Pause de VPX (P) à sa fenêtre (VPX lit le clavier de toutes ses fenêtres en VR), puis, sans effet au bout de 0,5 s, la même touche par `SendInput` si VPX a le premier plan ; toujours sans effet, le front-end le dit (« B : REPRENDRE », `ResumeHint`).
Appui tenu **1,5 s** (`QUIT_HOLD_S`), la partie quitte : un cercle de 48 traits se remplit en vert autour de « QUITTER » (il paraît après 0,2 s, pour ne pas clignoter à l'appui court), lâcher avant annule.
**Quitter est garanti** : l'action `ExitGame` (comme Échap : le script de la table la voit), puis, si la partie tourne encore 0,8 s plus tard, la fermeture des fenêtres de VPX (`WM_CLOSE`, `SDL_EVENT_WINDOW_CLOSE_REQUESTED` : la partie s'arrête quel que soit le menu ouvert), redemandée tant qu'elle tourne.
**Ce que le plugin ne retient jamais** (essai du 10 novembre 2026 : partie bloquée, ni Pause ni Échap ne répondaient, le joueur a dû fermer Cyber Pinball).
Cause : `OnActionChanged` donne au plugin le numéro **interne** de l'action (`InputManager`, ordre de création), pas l'énumération `VPXAction` de l'API ; le plugin les confondait : 15, « Pause » pour lui, est le crédit dans VPX, si bien que le crédit ouvrait son menu, que la vraie Pause (22) et la vraie sortie (24) étaient alors avalées, et que sa tentative de mettre VPX en pause échouait (« A plugin requested to set state of undefined action #15 » : VPX ne laisse pas un plugin injecter Pause).
Le surveillant ne voyait rien : VPX n'était pas figé, il dessinait, seules ses sorties étaient retenues.
Correctif de la classe : une table des numéros internes de VPX 10.8.1 (`commandeVpx1081`, `pause.h`), vérifiée pendant la partie à chaque action que VPX lie à l'API (son état lu par `GetInputState` doit être celui annoncé) ; en désaccord, ou avec une autre version de VPX que 10.8.1, le plugin devient passif et n'avale plus rien.
Et une seule règle pour avaler une action (`Pause::avaler`) : jamais Pause, la sortie (Échap, `ExitGame`), le menu de VPX ni une action inconnue ; le reste seulement pendant son menu, et plus rien une fois la sortie demandée.
Le menu de VPX ouvert (≡) : la pause de Cyber Pinball s'efface devant lui.
Côté Cyber Pinball, pendant une partie dans le casque, **Échap au clavier** est pris par l'application (raccourci global) et ferme VPX, qu'il ait le clavier ou non ; Ctrl+Maj+K reste l'arrêt forcé de toute partie.
Invariants figés par [sortie-garantie.test.ts](../../packages/core/src/test/sortie-garantie.test.ts) (avec tout réglage des manettes de tous les casques, Échap reste lié à la sortie de VPX et Pause a un bouton ; le plugin n'avale jamais Pause, la sortie ni le menu de VPX) et par le banc de la pause.
**Fronton cadré** (même essai : le contenu du fronton déformé).
VPX dessine un rendu annexe sur toute la surface du flasher, quelle que soit sa forme : son fronton en VR est en 4:3 (1,2 × la largeur de la table), et B2S y étirait son image, PuP son écran racine (posé sur toute la surface, `PUPManager::Render`).
Hors de la pause, le plugin, en tête des rendus du fronton, dessine lui-même le rendu suivant à travers un contexte intermédiaire (`dessinerCadre`) : ce que le rendu dessine dans sa propre surface est posé dans le fronton proportions gardées, centré (`cadrer`, `pause.h`), les bandes restant au fond noir du flasher.
L'ordre des rendus lui est donné par Cyber Pinball (`[Plugin.CyberPinball] Order`, d'après les priorités `[Backglass] Priority.*`, à priorité égale B2S puis PuP comme VPX les charge, sans ceux coupés par une priorité négative) ; PuP ne connaissant pas sa forme, celle de son fronton lui est donnée (`PupRatio`, 16:9 par défaut).
La pause, dessinée dans un repère 4:3 de 1000 × 750, textes réduits à 940 de large, tient entière dans ce fronton.
**Partie visible du fronton** (essai 0.1.9-essai.50, *The Matrix* : « fronton toujours coupé à la moitié de sa hauteur » ; les proportions n'y étaient pour rien).
Preuve par la géométrie de la table : VPX pose son fronton dans le plan du haut du plateau (y = 0), son bas à la hauteur du haut de la vitre (`player.cpp`) ; la caisse de la pièce VR de *The Matrix* (`PinCab_Backbox`, calque `VRCab`, montrée en VR par le script, matériau opaque, image sans alpha) l'enferme et en cache les 46 % du bas vers les yeux du joueur ; le haut se voit à travers le panneau où la table montrait son propre fronton (`VR_PupBackglass`, image WebP à canal alpha, transparente).
Cyber Pinball calcule pour toute table qui reçoit le fronton de VPX la partie que rien d'opaque ne cache (`vrBackglassView`, `packages/core/src/fronton-vr.ts`) : chaque triangle des primitives entre le plan du fronton et les yeux (au milieu, 30 cm derrière le bas du plateau, 45 cm au-dessus), projeté vers les yeux, rastérisé sur une grille de 160 × 120 ; une primitive compte si elle est opaque (matériau sans opacité active, pas en mélange additif, image sans alpha) et visible en VR (visible dans le fichier, ou de la pièce VR : nom, calque ou collection « VR… »).
Un objet hors pièce VR dont le script change la visibilité (*Terminator 2* : `Cab_FS` ou `Cab_DT` selon `Table1.ShowDT`) n'est pas compté : il est dit « peut-être » au journal.
Le plus grand rectangle libre est la zone (`[Plugin.CyberPinball] Zone`, fractions gauche, haut, droite, bas) : le plugin y dessine le fronton cadré et la pause, proportions gardées.
Calcul gardé par table (`data\vr\fronton-zones.json`, chemin, taille et date du fichier), fait d'avance au relevé des frontons une minute après le lancement (2,5 s pour *The Matrix*, 220 Mo).
Sur ce PC le 10 novembre : *The Matrix*, haut 53 % visible ; *2001*, *Back to the Future*, *Star Trek* : tout ; *Terminator 2* : tout, ses deux caissons dits incertains.
**Mesures et captures de chaque partie dans le casque** : toutes les 5 s, le plugin écrit dans `data\logs\casque-vpx.txt` les images de VPX par seconde et le plus grand écart entre deux, les fois où VPX dessine le fronton, les fois où PuP dessine, les nouvelles images de la vidéo de PuP la plus active (PuP crée une texture neuve à chaque image, `PUPMediaPlayer::Render`), la vitesse du temps de jeu, les fenêtres pompées ; il capture deux fois la fenêtre d'aperçu VR de VPX (8 s après le début, et au premier menu de pause), en PNG de demi-taille dans `data\logs\captures-casque` (les 8 dernières gardées), sans rien montrer (`PrintWindow`, ou la zone de l'écran sous la fenêtre si l'image est noire ; encodeur `encoderPng`, `pause.h`).
À la fin de la partie, le journal en donne le bilan (« Casque, mesures de VPX (… relevé(s) de 5 s) : VPX … images/s … », « Casque, capture de l'aperçu VR … »).
**Fronton et DMD de toute table dans le casque** (`packages/core/src/vr-sources.ts`, essai sur la borne du 12 novembre 2026 : *The Matrix* sans PuP-Pack, rien ; *Terminator 2*, rien ; *Back to the Future*, un fronton mais aucun DMD ; *City Hunter*, un DMD gris vide).
Mécanisme commun : VPX 10.8.1 ne dessine en VR aucune fenêtre annexe ; le DMD (PinMAME, FlexDMD, UltraDMD, AlphaDMD) n'arrive dans le casque que si la table a un objet DMD dans sa scène.
Règle : toute table en VR a un fronton et un DMD.
Sur le fronton que VPX pose (tables sans pièce VR, ou pièce VR captant PuP), le plugin réserve une bande DMD sous le fronton (`[Plugin.CyberPinball] DmdBand`, 25 % de la partie visible) et y dessine la première source qui dessine (`DmdOrder` : PuP, puis ScoreView, le DMD de PinMAME, FlexDMD, UltraDMD et AlphaDMD, puis B2S), à défaut l'image du DMD de Cyber Pinball (`DmdImage`) ; la bande ne paraît que si une source y dessine (essai à vide toutes les 0,5 s tant qu'aucune n'a dessiné) : jamais de cadre vide.
Le fronton : PuP, B2S, puis l'image du fronton de Cyber Pinball (`BackglassImage`, médias de la table ou par défaut, `resolveMedia`, images seulement), puis le fond.
Mode de vue des parties en VR : bureau (`[Player] BGSet = 0`, `VR_VIEW_MODE`) : l'INI de la borne est en mode cabine, et les scripts montraient alors leur meuble de cabine devant le fronton de VPX (*Terminator 2* : `Cab_FS` au lieu de `Cab_DT`) ; la partie visible du fronton tient compte de ce que le script montre en mode bureau (`desktopVisibility` : blocs « If DesktopMode Then … Else … End If », directs ou par une variable de `Table1.ShowDT` ; règle des zones gardées `ZONE_RULE` = r2).
Si VPX se replie sur les écrans avec cet INI (casque vu par le compagnon mais OpenXR pas prêt), la borne montre la vue bureau : le journal le dit (`screensFallbackViewMode`, à côté de `screensFallbackGaps`) ; les sorties annexes de la borne restent allumées.
**Cadre DMD d'une pièce VR** (*City Hunter*, même jour : un DMD gris, alors que sa pièce VR montre le FullDMD de PuP).
C'est un flasher en mode DMD (`vpxDmdFrames`, balises `IDMD` ou `RDMD`), où VPX 10.8.1 ne montre qu'une source d'affichage de contrôleur, la plus grande (`ctrl://default/display`, `ResURIResolver`) : PinMAME, FlexDMD, UltraDMD.
Le plugin PuP n'en publie aucune, et son FullDMD ne va qu'à la fenêtre ScoreView, jamais rendue en VR.
Le plugin de Cyber Pinball publie donc la sienne, en 512 × 288 (`[Plugin.CyberPinball] RoomDmd`, `roomDmdSetting`) : l'écran DMD de PuP dessiné en logiciel (`poserTexture`, `pause.h`, essayé au banc), sinon l'image du DMD de la table.
Même chaîne que la bande : PuP, puis le DMD du script (le plugin ne publie alors rien), puis l'image.
Journal : le cadre et sa source à chaque partie, au relevé du démarrage les tables au cadre rempli par Cyber Pinball, au bilan ce que le plugin y a dessiné (« salle dmd= »).
**Écrans remplis, pour toute table** (même jour, *The Matrix* : son PuP-Pack trop petit dans le fronton ; il était posé en 16:9 supposé).
Chaque source (PuP, B2S, DMD de la ROM, image) remplit la partie visible de son cadre (fronton, bande DMD, cadre DMD de la pièce VR) : proportions gardées, rognée de 12 % au plus sur un axe (`ROGNE_MAX`, au-delà des bandes), centrée en largeur, posée en bas (le fronton repose sur le DMD), centrée quand elle est rognée (`remplir`, `pause.h`, essayé au banc).
Rien de propre à une table : la zone visible vient de la pièce VR (`vrBackglassView`), la forme du cadre DMD de la pièce de son flasher (`flasherRatio`, `RoomDmdRatio`), celle de PuP de ce qu'il dessine : la plus grande image qu'il pose sur toute sa surface donne la forme de son écran (« ratio fenetre= »), prise aussitôt et reprise dès la partie suivante (`PupRatio`, `PupDmdRatio`, `vr-ecrans.ts`, fichier `<données>\vr\ecrans-vr.json`).
Le plugin mesure le remplissage de chaque cadre (part de la zone couverte, `couverture`, colonnes `remplir_*` des mesures) ; sous 85 % (`VR_FILL_MIN`), le journal le dit à la fin de la partie, et la Santé de la borne (contrôle Casque) liste les tables : « VR : écran mal rempli ».
En dernier recours, le joueur règle lui-même, sur la table lancée : Pause, « Ajuster les écrans », le cadre (Fronton, DMD), puis les joysticks pour la position, les poignées (MagnaSave) pour la taille, A garde, B revient (B des manettes est le crédit dans VPX : hors de ce menu, il reste un crédit).
Le réglage est gardé pour la table (« reglage », `Screens`) et vaut dès l'image suivante.
**Fronton, full DMD et DMD des scores** (même jour : *2001*, le full DMD de PuP sans aucun score ; *Terminator 2*, *Back to the Future*, un DMD vu sur l'illustration du fronton).
Trois emplacements distincts : le fronton (PuP, B2S, image) ; sous lui, la bande du full DMD, la grande zone de fond (`DmdOrder` = `PUP,B2S` : l'écran 5, sinon 1, du PuP-Pack, puis l'image DMD du .directb2s, qui porte déjà le DMD de B2S, `ScoreViewDMDOverlay` = 1) ; et le DMD des scores (ROM de PinMAME, FlexDMD, UltraDMD), que le plugin dessine lui-même (`dessinerScores`, la plus grande source d'affichage d'un autre plugin, entière et jamais rognée) : par-dessus le full DMD, au centre, ou seul dans la bande.
La bande prend la hauteur que demande la forme du full DMD (entre 25 et 40 % de la zone visible).
Jamais de DMD incrusté dans le fronton en VR (`BackglassDMDOverlay` = 0).
Le cadre DMD d'une pièce VR suit la même règle : le full DMD de PuP, les scores par-dessus.
Une ROM se reconnaît à `VPinMAME.Controller` ou `LoadVPM`, plus à `cGameName` seul (que les tables originales gardent pour leur .directb2s).
Pour vérifier sans casque, le plugin rend en logiciel ce qu'il dessine sur le fronton, 8 s après le début et à la pause (`fronton-…-debut.png`, `-pause.png` dans `captures-casque`, ligne « composition » avec la place de chaque cadre), et le DMD de la pièce (`dmd-piece-…`).
Une pièce VR à elle (*City Hunter*) garde son fronton et son DMD, alimentés par son script : Cyber Pinball ne peut pas les remplir.
Au journal, à chaque partie : « sources dans le casque : fronton …, DMD … » (« VR : pas de source DMD ni de fronton pour cette table » quand il en manque) ; au relevé du démarrage, « N table(s) sans source de fronton ou de DMD dans le casque » ; la santé de la borne, contrôle « Casque » : « VR : pas de source DMD ou fronton pour N tables », vers Médias manquants ; après la partie, « Casque, sources dessinées : fronton …, DMD … » (ce que le plugin a vraiment dessiné).
**Casque non détecté** : option VR cochée mais casque éteint ou non relié (le compagnon ne le trouve pas, état autre que « shown »), la partie démarre en mode normal, sans attente ni écran de Link, avec un message bref (« Casque non détecté : partie en mode normal ») ; l'option reste cochée.
**Recopie sur le playfield** (Menu système > Ma borne > Réalité virtuelle et vision 3D, entrée `vr-mirror`) : la vue d'un œil du casque sur l'écran du plateau pendant la partie.
Éteinte par défaut : VPX ne sait pas la tourner en portrait (`[Player] VRPreview` n'a que aucun, œil gauche, œil droit, deux yeux), et la copier en 4K plein écran à chaque image coûte à la carte graphique pour une image que les spectateurs voient couchée ; éteinte, l'aperçu n'est plus dessiné (`VRPreview = 0`) et sa fenêtre se réduit à un timbre de 320 × 180 dans le coin du plateau (`VR_NO_MIRROR`), l'écran gardant celui de Cyber Pinball.
**Réseau du casque** (`packages/core/src/vr-reseau.ts`, diagnostic du 11 novembre 2026 sur la borne : VPX tenait 68 à 72 images/s pour 72 Hz et le rendu du PC 4 ms par image, mais Link perdait 7 à 37 % des images en Air Link, débit tombé à 15-33 Mbit/s, aller-retour réseau jusqu'à 1,9 s ; le PC était lui-même en Wi-Fi, signal 49 %, câble Ethernet débranché : deux sauts sans fil).
Le transport de Link vient de la dernière minute du journal de performance d'Oculus (`linkTransport` : Air Link relève le Wi-Fi du casque, `wifi_rssi`, le câble non) ; la carte réseau du PC, de la route par défaut (`PC_NETWORK_COMMAND`, PowerShell sans fenêtre : `Get-NetRoute` puis `Get-NetAdapter`), reconnue sans fil par son support physique (« Native 802.11 », `NdisPhysicalMedium` 1 ou 9), quelle que soit sa marque.
Relevés au port du casque et à chaque partie.
Air Link alors que le PC est en Wi-Fi (`airLinkOverWifi`) : au chargement d'une partie dans le casque, sous la consigne de la pause, « Air Link avec un PC en Wi-Fi : des images se perdent. Reliez le PC au routeur par un câble Ethernet, ou utilisez le câble USB Link. », une fois par session du casque (de nouveau après l'avoir retiré dans le front-end, jamais pendant une partie) ; et dans la santé de la borne (Menu système > Ma borne), contrôle « Casque », à vérifier, vers « Réalité virtuelle ».
Après chaque partie, le journal donne le réseau de Link (« Link, réseau de la partie (Air Link) : … % d'images perdues, … coupures par minute, débit d'encodage …, débit utile …, aller-retour réseau au 99e centile jusqu'à … ms », `linkNetworkSummary`) et un verdict en une ligne avec les images/s de VPX (`fluidityVerdict`) : « réseau en cause » au-delà de 3 % d'images perdues (`LINK_LOSS_NETWORK`) alors que VPX tient 90 % de la fréquence du casque (`VPX_CADENCE_SHARE`), « rendu en cause » dans le cas inverse, « réseau et rendu », ou « fluide ».
**Son des vidéos de PuP haché** (même essai, *The Matrix*).
VPX 10.8.1 ne rend pas les fenêtres annexes en VR (`player.cpp` : « Ancillary windows are not yet supported while in VR mode ») : les écrans de PuP du ScoreView (FullDMD, écran 5) et du topper (écran 0), et le fronton quand la pièce VR en a un en image, ne sont jamais dessinés.
Or le lecteur de PuP règle son décodage sur les images dessinées (`PUPMediaPlayer::Run` : la synchronisation repose sur l'attente d'une place libre dans le tampon des images) : sans dessin, le décodage avance par à-coups, le son de ces vidéos n'a plus d'avance et arrive haché ; il cale aussi ses vidéos sur le temps de jeu, mis à jour seulement quand il dessine.
Le plugin fait dessiner à vide, à chaque image, chaque fenêtre de PuP que VPX n'a pas demandée depuis 0,3 s (`pomper` : une surface de 320 × 180, des fonctions de dessin qui ne font rien).
Un rendu de veille (`CyberPinball.Veille`, en tête du ScoreView et du topper, PuP descendu à 99) note quand VPX dessine lui-même ces fenêtres (un flasher de la pièce VR) : elles ne sont alors pas dessinées une seconde fois.
Invariants dans [pause-vr.test.ts](../../packages/core/src/test/pause-vr.test.ts) et le banc.
**Réglage des manettes à l'envers** (le même essai : valider sur B, retour et pause sur A) : au port du casque, l'assistant des manettes le dit en clair (« Vos manettes sont réglées à l'envers de l'habitude… », `controllerOddity`), propose le réglage par défaut (A : le prendre ; B : régler un par un ; ≡ : garder le sien, noté `keptAsIs` dans le fichier du réglage, plus jamais redemandé).
Il dessine sur le fronton de la scène VR : VPX 10.8.1 pose en VR un fronton (flasher en rendu externe de la fenêtre Backglass, `player.cpp`) qui dessine les « rendus annexes » des plugins en 3D, à sa place dans la pièce (`flasher.cpp`), le premier qui dessine l'emportant par priorité (`[Backglass] Priority.<id>`).
La pause est en tête (`Priority.CyberPinball.Pause = 100`, un autre rendu à 100, comme PuP, descend à 99) et ne dessine que pendant le front-end ou l'appui tenu : le reste du temps, B2S ou PuP dessinent le fronton.
Libellés dans la langue de l'application, en capitales d'une police intégrée (`[Plugin.CyberPinball] Pause`, `Resume`, `Quit`).
Hors du casque, rien : le plugin n'est activé que dans l'INI des parties dans le casque (`[Plugin.CyberPinball] Enable = 1`), et ne dessine jamais en 2D (fenêtre du fronton d'une borne).
Une table dont la pièce VR n'a pas de fronton dans la scène (fronton en image) ne demande jamais ce dessin : la pause passe alors par la notification de VPX, moins lisible.
Banc : `build\vision3d\Release\banc-pause.exe` (construit par `node scripts/vision3d.mjs`).

**Sortie audio en VR** (Menu système > Ma borne > Réalité virtuelle et vision 3D, entrée `vr-audio`) : où sort le son du menu et des parties dans le casque.
Un appui passe au choix suivant : Automatique (la sortie audio du casque quand Windows en connaît une, sinon la borne), La borne (le son reste sur la sortie de la configuration, même dans le casque), puis chaque sortie audio de Windows.
Utile quand le casque n'a pas de périphérique audio reconnu, ou quand on préfère garder le son de la borne.

**Casque pas sur la tête au lancement** (`vrWearHint` de `app/src/frontend.ts`, `vrWearCard` de `app/renderer/frontend.js`, figé par [chargement.test.ts](../../packages/core/src/test/chargement.test.ts)).
VPX attend le casque pour démarrer la table : tant que personne ne le porte, il reste sur sa première image du casque, sans rien écrire dans son journal (12/11/2026, The Addams Family lancée depuis la borne : plus de 3 minutes de chargement, crues bloquées).
Quand une partie part dans le casque alors qu'il n'est pas sur la tête (le compagnon le dit, ou il ne tourne pas), le playfield et le fronton de la borne affichent en grand « Partie dans le casque · Mettez le casque : la table démarre quand il est sur la tête », avec, une consigne par ligne, l'arrêt (« Exit : arrêter », et au clavier Ctrl+Maj+K ou Échap) et le chemin pour jouer sur les écrans (Menu système > Ma borne > Réalité virtuelle et vision 3D).
Pendant cette attente, VPX a le premier plan mais ne lit encore aucun bouton : Exit de la borne (touche du clavier ou bouton du joystick) est lu par Cyber Pinball quelle que soit la fenêtre au premier plan (`watchExitWhileWaiting` : touches par `GetAsyncKeyState`, boutons du joystick par SDL, toutes les 50 ms, tant que la consigne est là et le casque pas sur la tête) ; un appui arrête la partie (VPX compris) et ramène à la roue (essai.30 : Exit ne faisait rien, le joueur restait bloqué).
Échap et Ctrl+Maj+K sont des raccourcis globaux de toute partie dans le casque.
À l'écran, l'espace avant « : ; ! ? » et dans les guillemets est insécable (`typo`, frontend.js) : une ligne ne se coupe jamais juste avant « : ».
La consigne reste du Start à la fin de la partie.
Elle disparaît si VPX, faute de casque, joue sur les écrans.
Le journal le dit : « casque pas sur la tête au lancement ».

**Fronton vide en VR** (The Matrix, même essai : on voyait à travers).
Sa pièce VR montre le fronton en capturant les fenêtres de PuP (`VR_PupBackglass`, `VideoCapWidth`) : le lecteur de PuP de PinUp Popper le permettait, celui intégré à VPX 10.8 non.
Pour toute table dont la pièce VR capte PuP sans flasher du fronton en rendu externe (`readVpxBackglassDisplays`, `tableUsesPupCapture`), Cyber Pinball ajoute le fronton de VPX (`[PlayerVR] AddBackglass = 1`, `vrNeedsVpxBackglass`), que PuP ou B2S remplissent ; en dernier recours, le plugin y met un fond opaque (`CyberPinball.Fond`, priorité 0) plutôt que du vide.
Diagnostic au journal, une minute après le lancement (`auditVrBackglass`) : « Réalité virtuelle : N table(s) au fronton vide dans le casque sans correctif … ».
Une fonction après l'autre (flippers, valider et Start, retour, menu du casque, crédit, quitter, MagnaSave, lancer la bille, lanceur, déplacer la sélection), « appuyez sur le bouton voulu » ; un bouton déjà pris est refusé avec la fonction qu'il tient ; le bouton de retour, une fois choisi, passe une fonction facultative ou revient à l'étape précédente ; au résumé, valider garde.
Le réglage est gardé par casque et par configuration (`<données>\vr\manettes-<configuration>-<profil>.json`, `readControllerSetting` : un fichier incohérent redonne le défaut) et sert dans le front-end (`menuActionOf`) comme à l'INI de chaque partie (`vpxHeadsetInput` : boutons, lanceur et secousses sur leurs axes).
Rouvrable par ≡ > « Manettes » et par Menu système > Ma borne > Réalité virtuelle et vision 3D > « Manettes du casque ».
Dans le menu de VPX, un joystick incliné à 0,6 déplace la sélection (VPX demandait 0,9 : le joystick poussé à fond).
**Le menu de VPX en VR** est une image plate attachée à la tête, dessinée directement dans l'image de chaque œil (`vs_imgui.sc` : position en z = 0, `LiveUI.cpp`), avec un décalage croisé fixe de 15 % de la largeur d'un œil pour simuler la profondeur (`LiveUI.cpp`, ligne 440) et une échelle fixe (ligne 208) : il paraît collé aux yeux, et aucun réglage de l'INI ne le recule ni ne le place.

**Menu du casque** (≡ de la manette gauche, dans le front-end de Cyber Pinball) : « Caler la borne », « Recentrer la borne » (devant le joueur, tournée comme son regard : sa barre avant garde sa largeur et sa hauteur, la place est gardée), « Retour », et la légende des manettes.
Il s'ouvre par-dessus l'écran du moment, qui revient tel quel (`openHeadsetMenu`, `library.interrupt`).

**Casque éteint ou Link coupé.**
Le compagnon dit « casque-perdu » quand sa session se perd (LOSS_PENDING, instance perdue, xrWaitFrame en échec de session), ou s'arrête sans que personne l'ait demandé hors relève : il s'arrête, et les écrans du PC reprennent le front-end tout seuls ; il ne repart que 15 s plus tard.
Pendant une partie dans le casque, il veille (voir la relève) : VPX 10.8.1 ne fait rien de la perte de sa session (`VRDevice::PollEvents` remet `m_applicationRunning` à faux sans que rien ne le lise), la partie continuerait sans personne ; Cyber Pinball ferme donc VPX (`headsetLost`, `vrGameStop`) et le front-end revient sur les écrans du PC.
Un casque seulement retiré de la tête ne bascule rien : une fois porté, le front-end reste au casque (`HeadsetMenu.inUse`), les écrans du PC sur « Dans le casque » ; seul ce qui est dessiné pour le casque s'arrête jusqu'à ce qu'on le remette.

**Caler la borne.**
Menu système > Ma borne > Réalité virtuelle et vision 3D > « Caler la borne » (juste après l'activation), ou dans le casque ≡ de la manette gauche > « Caler la borne ».
Le calage guide pas à pas, en peu de mots (« Étape 1 sur 3 : coin gauche »…) : le joueur touche la vraie barre avant du bout de la manette (un petit cube vert y est dessiné), gâchette appuyée, coin gauche (un plot vert le marque) puis coin droit ; la borne du casque vient aussitôt dessus, deux plots verts sur les coins de sa barre avant et un troisième au milieu, le point à toucher pour vérifier : l'écran dit à combien de centimètres du milieu calé il tombe.
**Un seul bouton** (demande du 10 novembre 2026) : les gâchettes placent et replacent la borne autant de fois qu'on veut, et elle vient aussitôt dessus ; A valide et sort en gardant ce calage (`applyCalibration`, puis `closeCalibration`) ; B sort sans rien changer.
Consigne : « Gâchette : placer · A : valider ».
**Les deux coins d'un coup** : une manette posée sur chaque coin, une gâchette prend les deux points (compagnon : « pointes main x y z x y z tete x z ») si elles font une barre plausible ; sinon le point de la gâchette pressée, premier ou second d'une paire.
**Le côté de la borne vient de la tête** (`orderCorners`) : le joueur est toujours devant la barre, la borne part à l'opposé de sa tête au moment du calage, quels que soient l'ordre des coins et la main (essai du 10 novembre 2026 : les deux gâchettes à 60 ms d'écart, et la borne posée dans le dos selon celle qui arrivait la première ; test [calage-cote.test.ts](../../packages/core/src/test/calage-cote.test.ts), 24 orientations, les deux ordres).
Gardé : la place de la borne du casque, hauteur de la barre avant comprise (`<données>\vr\casque.json`), et celle de la table de VPX dans l'INI de la VR (`[PlayerVR] Orientation`, `TableX`, `TableY`, `TableZ`, `[Player] LockbarWidth`, `LockbarHeight`), reprise à chaque partie dans le casque.
Le calcul est celui de VPX 10.8.1 quand il cale la table sur ses manettes (`VRDevice`, `m_controllerViewCentering`), dans l'espace de la pièce que VPX et le compagnon partagent : la table tombe sur la vraie barre avant.
Des coins à moins de 40 ou plus de 120 cm, ou un coin 5 cm plus haut que l'autre, sont refusés, et le calage reprend au coin gauche.
Aucune hauteur n'est refusée : les points touchés sont dans la pièce que VPX reçoit aussi, même quand le sol du Quest est faux (essai du 10 novembre 2026 : sol faux de 70 cm, yeux mesurés à 2,35 m, chaque barre touchée refusée « à 184 cm du sol »).
Sans limite du Quest (pas d'espace de la pièce), il est refusé : il ne tiendrait pas d'une session à l'autre.
Le Quest garde ce calage tant que sa limite et son sol ne changent pas ; après « Ajuster le sol » ou une nouvelle limite, il est à refaire, et l'entrée le dit.
**Un calage par configuration** de Cyber Pinball (`<données>\vr\casque-<configuration>.json`, `cabinetPlaceFileName`) : un poste de bureau et une borne n'ont ni la même pièce ni la même limite du Quest, et le calage de l'un ne sert jamais à l'autre.
**Au bureau** (playfield à plat, en largeur : `calibrationSetting`), il n'y a pas de barre avant à toucher : l'écran du calage propose de poser la borne où regarde le joueur (A : sa barre avant 30 cm devant lui, 55 cm sous ses yeux mesurés, `freePlace`, `DESK_EYES_TO_LOCKBAR_M` ; jamais d'après le sol du Quest, qui mettait ce jour-là la borne par terre), ou sur le bord gauche puis le bord droit du bureau touchés du bout de la manette ; ensuite, elle ne bouge plus, exactement comme sur une borne.
À chaque session VR (au premier port du casque, après l'assistant des manettes, et de nouveau après un casque éteint ou Link coupé), l'écran du calage s'ouvre d'office avant la navigation (`offerCalibration`), directement sur la consigne de la première étape : la gâchette (ou A au bureau) cale, B passe en gardant le calage précédent.
**Un appui, une étape** : plus d'appui « pour commencer ».
**Dans le casque, une seule consigne courte, en très gros, au milieu du regard** : sur le fronton (`message.prompt`, carte `.headset-prompt`, 13 % de sa hauteur), « Touchez le coin gauche », « Touchez le coin droit », « Touchez le plot vert du milieu », « Écart : … cm », « Regardez droit devant vous » au bureau, avec les boutons en rappel (« A : valider · B : terminer ») ; un problème (point refusé, partie jouée dos à la borne, limite changée, table hors de portée) ou « Calage appliqué » seulement quand il y a lieu.
Les plots verts des coins sont plus gros (3,5 cm).
La limite du Quest (rectangle de la pièce, « piece l p » du compagnon) est gardée avec le calage : si elle a changé au lancement suivant (limite refaite, autre limite fixe : l'origine de la pièce a bougé), ou si le Quest annonce pendant la session qu'il a déplacé sa pièce (« piece-changee »), le journal le dit et le calage est proposé de nouveau, avec la raison.
Le compagnon dit aussi la hauteur des yeux à chaque port du casque (« yeux h ») : hors de 1,0 à 2,1 m, le sol du Quest est mal réglé (la borne serait aux pieds du joueur), et l'écran du calage donne le chemin du réglage (Paramètres rapides > Paramètres > Configuration de l’environnement > Limite > « Définir le niveau du sol » ; les noms varient selon la version du Quest).
Un recentrage (5 du pavé, ou « Recentrer la borne » du menu du casque) garde la barre avant calée, sa largeur et sa hauteur.
**La table de la partie, exactement sur la borne** : [pose-vpx.test.ts](../../packages/core/src/test/pose-vpx.test.ts) rejoue le calcul de VPX 10.8.1 (`VRDevice::UpdateVR`, matrices de `src/math/matrix.h`) sur les réglages écrits dans l'INI, pour neuf orientations et les deux configurations (coins touchés, placement au bureau), et sur le calage de l'essai du 10 novembre 2026 : le bas du plateau tombe devant la barre avant touchée, à sa hauteur, le plateau partant devant le joueur.
VPX borne `TableX` et `TableY` à ±100 cm (`Settings_properties.inl`) : une barre avant à plus d'un mètre environ du centre de la limite du Quest ne peut pas recevoir la table ; l'écran du calage et le journal le disent (`vpxPlaceProblem`).
Après une partie dans le casque quittée proprement, Cyber Pinball compare la place que VPX réécrit en sortant (`SaveVRSettings`) à celle de la borne : une table déplacée pendant la partie (5 du pavé, menu de VPX) est notée au journal, avec l'écart (`checkVrPlaceAfterGame`) ; la partie suivante repart de la borne.
**Hauteur du plateau** : VPX pose le plateau à « barre avant − vitre du bas × échelle », lue dans la table (`readVpxGlass` : `GLAB`, ou `GLAS` avant le format 1080, où la vitre était horizontale), 21,6 cm sur la plupart des tables installées, 10,8 cm sur Back to the Future : jusqu'à 20 cm sous la barre avant, quand le front-end pose le sien 5 cm dessous (`GLASS_DROP_M`).
Partout, vraie borne calée comprise, le plateau de VPX tombe exactement sur celui du front-end : `TableZ` et `TableY` mettent son bas au droit de la barre avant, 5 cm sous elle, et `LockbarWidth` lui donne la largeur du plateau du front-end (`menuPlayfield`), VPX réglant l'échelle de la table sur « LockbarWidth / (largeur de la table + 2 1/4") » (`placeVpxSettings` avec la table et cette largeur ; vérifié pour quatre vitres, deux largeurs, cinq orientations au bureau et une borne calée).
**Deux pièces pour un même Quest** (essai du 10 novembre 2026 : table « derrière moi et sous le sol » dès la première image).
Quand le Quest refait sa pièce sous une session déjà ouverte (« piece-changee » : casque remis, limite ou sol refaits), cette session passe à la nouvelle, mais une application qui démarre ensuite, comme VPX, peut recevoir l'autre : ce jour-là, le même bord de bureau touché avant et après était 1,25 m plus bas et tourné de 131°, et la place calée dans la nouvelle pièce, posée par VPX dans l'ancienne, tombait derrière le joueur et sous le sol (test « l'ancienne pièce du Quest » de pose-vpx.test.ts).
**La pièce est celle de l'application, pas du casque** (même essai, 13:44 : table de nouveau derrière le joueur au lancement).
« Réinitialiser la vue » de Link recentre la pièce de l'application qui a le casque, et le runtime d'Oculus garde ce recentrage pour elle seule, sous une clé tirée du chemin de son exécutable (« Request App Should Recenter: … (D_CyberPinball_app_resources_app_natif_cyberpinball-casque) » au journal du service d'Oculus), dans ses sessions neuves et même après une reconnexion de Link.
Preuve sur les relevés : le même bord de bureau, touché dans deux sessions neuves du compagnon (11:26 et 11:35), était tourné de 163° autour des deux recentrages de 11:28 et 11:31 ; à 13:44, la tête du joueur était 4 cm derrière la barre avant calée, face à elle, dans la pièce du compagnon, mais VPX, jamais recentré, posait la table aux mêmes nombres dans la pièce d'origine : sa barre avant 0,47 m derrière la tête, la table tournée à 171° du regard ([piece-vpx.test.ts](../../packages/core/src/test/piece-vpx.test.ts)).
Le compagnon part donc d'une copie de lui-même dont le dossier change à chaque recentrage (`<données>\vr\compagnon-<n>\`, génération dans `<données>\vr\compagnon.json`, `COMPANION_KEY_FILE`) : une clé que le runtime n'a jamais recentrée, comme celle de VPX, donc la même pièce.
À chaque « piece-changee », la génération suivante est prise et le compagnon repart sur une session neuve, tout de suite dans le front-end, à la fin de la partie pendant une veille (`roomRestart`) : la borne reste où elle est dans la vraie pièce, sans recaler.
Au premier lancement sous une clé à lui (mise à jour), l'écran du calage demande de vérifier la borne : un calage fait dans une pièce recentrée n'est plus à sa place.
Un recentrage fait pendant une partie reste à VPX : `vpinball.log` le dit (« Reference Space Change pending », `vpxRoomChanges`), le journal aussi, et l'écran du calage demande de recaler.
Plus généralement, le compagnon en veille relève la tête toutes les 5 s pendant la partie ; à la fin, le bilan est noté (regard moyen par rapport à l'axe de la borne, relevés dos à elle, distance à la barre avant : `gameHeadSummary`), et une partie jouée dos à la borne calée (au moins 3 relevés, 60 % à plus de 100°) est dite au journal et à l'écran du calage (`roomMismatchProblem`).
Une erreur du runtime pendant la veille (accueil de Link bloqué, 14:46 ce jour-là) ne touche que la session du compagnon (« session-veille-perdue ») : la partie continue, le compagnon repart à la fin.
Si la session neuve mesure encore des yeux hors de 1,0 à 2,1 m, le Quest donne l'ancienne pièce aux applications qui démarrent : l'écran du calage demande de couper puis relancer Link.
Pendant une partie, le compagnon en veille note au journal la tête du joueur et le milieu de la barre avant calée vu d'elle (« tête du joueur pendant la partie… ») ; après une partie où VPX a recentré la table, la tête qu'il a vue (`vpxRecenteredHead`) est notée à côté de celle du compagnon : un écart dit que les deux n'ont pas la même pièce.
Le 9 novembre 2026, elles concordaient au millimètre (test « VPX et le compagnon voyaient la tête au même endroit »).
Code : `packages/core/src/calage.ts` (`lockbarPlace`, `lockbarVpxSettings`, `calibrationProblem`, `roomToCabinet` pour les repères), `app/src/frontend.ts` (`openCalibration`, `calibrationMarks`), compagnon : « calage 1|0 », « pointe gauche|droite x y z » ; test [calage.test.ts](../../packages/core/src/test/calage.test.ts).

**Caler la borne d'un geste, à tout moment ; le calage quand on retire le casque** (12 novembre 2026).
Constat sur le PinCab : retirer le casque pour le donner à quelqu'un, et la table n'est plus sur la vraie borne.
Le Quest y est en limite fixe (Guardian désactivé, « Stationary boundary » au journal de Link) : chaque fois que le casque est remis, il recentre la pièce sur la tête, pendant que la session de l'application est arrêtée (accueil de Link), donc sans aucun événement (`XrEventDataReferenceSpaceChangePending` jamais reçu, ni par le compagnon ni par VPX).
Trois calages de la même barre avant, le même soir, étaient tournés de +29°, 0° et -53° dans la pièce du Quest ; la hauteur, elle, ne bougeait pas (le sol est gardé).
Link ne donne aucune ancre spatiale aux applications PC (`XR_FB_spatial_entity` et `XR_EXT_spatial_anchor` absents des extensions proposées) : rien de fixe dans la pièce ne permet de mesurer l'écart.
D'où : (1) **la pièce recentrée se voit** : le compagnon dit `piece aucune` quand le Quest n'a pas de limite de pièce lisible, Cyber Pinball l'écrit au journal, et quand le casque revient après un retrait qui a arrêté la session (`session-arretee` casque retiré, puis `porte 1`), le calage est proposé d'office (« casque remis, pièce recentrée par le Quest ») ; l'écran du calage conseille une limite de pièce, que le Quest garde mieux.
Un changement de pièce dit par le runtime pendant une session (`piece-changee pose …`) est écrit avec son écart (cm, degrés) et la correction faite. (2) **Le recalage d'un geste** : **les deux joysticks enfoncés ensemble, tenus 3 s** (`CALIBRATION_COMBO`, `CALIBRATION_HOLD_S`), dans le front-end comme en pleine partie, avec une jauge circulaire comme pour Quitter (un appui court ne fait rien).
Les clics des deux joysticks ne servent plus à rien d'autre : « Lancer la bille » passe sur Y (libre jusque-là), un réglage gardé d'avant y est repris, et l'assistant des manettes refuse ces deux boutons.
Dans le front-end, le calage s'ouvre (le même : gâchette pour placer, A pour valider, B pour sortir).
En partie, le plugin met VPX en pause et montre « Caler la borne » sur le fronton : manettes sur les coins de la barre, gâchette, et la table vient dessus (autant de fois qu'on veut) ; A ou B, la partie reprend où elle en était.
« Caler la borne » est aussi le troisième choix du menu de la pause, pour les manettes sans combinaison (Index, Vive).
Le geste est rappelé au premier port du casque (une fois, `<données>\vr\astuce-calage.json`), dans le détail de « Caler la borne » et dans la légende du menu du casque.
**Comment VPX recale sans relancer la table** : VPX 10.8.1 ne laisse pas un plugin déplacer sa table, mais il sait l'aligner sur les manettes (`VRControllerCalibration`, `VRDevice::RenderFrame`) ; Cyber Pinball lie cette action à F13 et `VRUp`, `VRDown` à F14, F15 (`VPX_CALIBRATION_KEYS`), les deux clics aux porteurs `Custom1`, `Custom2` (actions 52 et 53, que le plugin reconnaît et ne laisse jamais à la table).
À la gâchette, le plugin poste F13, laisse quatre images, reposte F13, puis reprend la hauteur par pas d'un centimètre.
VPX s'aligne sur la prise des manettes (pose `grip`), le calage de Cyber Pinball sur leur bout (pose de visée) : au calage du front-end, le compagnon relève les deux (« prises … »), Cyber Pinball en garde l'écart (`gripOffset`, `grip` dans `casque.json`) et écrit à chaque partie `ControllerLockbarScale`, `ControllerCabYOffset` et `CalibrateHeight` (`inGameCalibration`) : pour les mêmes bouts, VPX tombe exactement sur la place que Cyber Pinball donnerait à la table.
Après la partie, la place que VPX réécrit (`[PlayerVR] Orientation`, `TableX`, `TableY`) redonne la barre touchée (`placeFromVpxCentering`), et la borne du front-end et les parties suivantes la suivent (journal : « borne recalée pendant la partie », avec l'écart).
Ligne du plugin : `calage-partie n=… hauteur=… resultat=ok`.
Dans Menu système > Ma borne, la ligne « Réalité virtuelle » reprend l'état et le badge BÊTA de son entrée d'activation (`lead` de la rubrique, `SystemGroup`) : on voit si la VR est activée avant d'entrer.
**Départager la cause, conseiller la limite de pièce** (13 novembre 2026) : à chaque port, le compagnon dit aussi la tête vue de l'origine de la pièce (`tete-au-port x z lacet`, `headAtWear`) ; à moins de 40 cm et 20°, le journal dit « origine remise sur la tête », en précisant si le port suit un retrait (session neuve du compagnon) : comparé à un retrait en pleine partie, où VPX garde sa session, cela dit si c'est le Quest ou la session neuve qui recentre.
La première fois que la limite fixe est vue, un bandeau dit, une fois (`<données>\vr\astuce-limite.json`), de passer en limite de pièce dans le Quest (environ 3 minutes) ; Meta la mémorise avec la pièce, sans garantie (des Quest repassent en limite fixe après la veille).
L'essai du 13 novembre 2026 a tranché : casque retiré puis remis, l'origine est remise sur la tête (à 1 cm, 1°) dans le front-end comme en pleine partie, où VPX garde sa session : c'est le Quest, pas la session neuve du compagnon.
**Calage proposé d'office** (même jour) : seulement quand le casque a été retiré puis remis et que le Quest est en limite fixe (`shouldOfferCalibration`) ; jamais au premier port, jamais en limite de pièce (une limite changée est seulement écrite au journal).
**Suivre le geste en partie** : le plugin écrit chaque étape dans `casque-vpx.txt` (`calage actif=… hauteur=…` au début, `calage-clic gauche|droit=1|0`, `calage-combinaison tenue`, `calage-combinaison pause demandee`, `calage-etape ouverte`, `calage-gachette`, `calage-touche F13 marche|arret`, `calage-partie … resultat=ok`, et `passif raison=version|actions` s'il cesse d'écouter VPX) ; à la fin de la partie, Cyber Pinball en écrit le bilan au journal (`inGameCalibrationReport` : « Casque, calage en partie : … » avec l'étape où le geste s'est arrêté).
**Banc d'essai du casque** (13 novembre 2026 : chaque correctif de la VR partait sans avoir tourné sur un runtime).
`packages/casque-vr/test/runtime-factice.cpp` est un runtime OpenXR factice, construit avec le compagnon (`npm run casque-vr`) : une DLL sans fenêtre que le compagnon charge à la place du chargeur de VPX (`--chargeur`), ou qu'un chargeur charge comme runtime.
Elle joue un scénario au fil de l'horloge : casque mis ou retiré (la session descend jusqu'à STOPPING, comme sur Link), session redonnée d'elle-même ou à rechoisir, limite fixe ou de pièce, origine de la pièce déplacée (avec ou sans événement), poses de la tête et des manettes, boutons, gâchettes et joysticks.
Elle note tout ce que fait l'application dans une trace.
`scripts/banc-casque.mjs` lance le vrai compagnon dessus, et `scripts/banc-casque.test.mjs` (dans `npm test`, sauté si le banc n'est pas construit) rejoue dix retraits de suite, la session rendue tard ou jamais, les limites, les clics des joysticks et le calage.
Plus aucun correctif du casque sans passage au banc.
**Une seule vie du compagnon dans le front-end** : casque retiré, le compagnon termine la session (`xrEndSession`) et reste en vie (`session-suspendue`) ; le casque remis, le runtime redonne la session (READY), qui reprend (`session-reprise`).
Avant, chaque retrait lançait un compagnon neuf, et l'accueil de Link pouvait rester à l'écran jusqu'à 29 s.
Si le runtime ne redonne pas la session en 30 s, le compagnon repart sur une session neuve, comme avant (`session-arretee pas reprise en 30 s`).
**Le geste dans le front-end, quel que soit l'écran** : l'assistant des manettes prenait tous les boutons du casque avant la combinaison, si bien que les deux joysticks n'ouvraient rien quand il était à l'écran.
La combinaison est maintenant lue la première, pour tout bouton, quels que soient l'écran et le réglage des manettes (seul compte le profil des manettes branchées) ; le suivi de l'appui est une classe à part (`CalibrationComboHold`, `manettes.ts` : `clic`, `debut` quand les deux sont tenus, `lachee` avant 3 s, `due` à 3 s), figée par [calage-partie.test.ts](../../packages/core/src/test/calage-partie.test.ts) avec une horloge factice.
Chaque étape est écrite au journal (« Casque : combinaison du calage, … enfoncé, les deux tenus », « lâchée avant 3 s », « tenue 3 s ; calage de la borne ouvert (assistant des manettes fermé) », ou « rien à ouvrir » avec la raison).
L'assistant ouvert est fermé sans rien enregistrer avant le calage.
**Banc de VPX** (même jour) : `scripts/banc-vpx.ps1 -Vpx <dossier de VPX 10.8.1> -Table <fichier.vpx>` lance le vrai VPX, avec le plugin construit (`node scripts/vision3d.mjs`), sur le runtime factice (déclaré par `XR_RUNTIME_JSON`), sur le bureau caché : VPX est copié une fois dans le dossier temporaire (robocopy `/XJ`), une copie par dépôt (`dossierCopieVpx` : le checkout principal et chaque worktree ont la leur, et le plugin n'y est recopié que s'il a changé, si bien que deux bancs en même temps ne se gênent pas ; leurs arrêts visent un PID, jamais un nom de processus), la table jouée est une copie, l'INI est celui d'une partie dans le casque (liaisons de `vpxHeadsetInput`, réglages du calage).
Le runtime factice donne à VPX ce qu'il demande en plus du compagnon (propriétés du système, configurations de vues, modes de fondu) et, comme Link, refuse les liaisons hors du profil Touch : VPX en garde 17, comme au journal du PinCab.
Scénario par défaut : les deux clics tenus 4 s, gâchette, A.
Résultat : la chaîne entière marche (clics reçus par le plugin, combinaison tenue, étape ouverte, F13 posté, `calage-partie … resultat=ok`).
Le banc a montré un défaut : une gâchette enfoncée à fond donne le flipper et son second temps (0,3 puis 0,6), comptés comme deux gâchettes, donc deux calages ; seules les actions 0 et 1 sont des gâchettes (`estGachette`, `pause.h`).
Pour que l'essai sur la borne tranche, le plugin écrit la première action de chaque sorte reçue dans la partie (`action-vue id=… pressee=…`), et le bilan de fin de partie (`inGameCalibrationReport`) les reprend, même sans aucun clic : « aucune action de VPX », « les gâchettes arrivent, les clics non », ou « ni clic ni gâchette ».
**Calage périmé, dit une fois** (même jour) : la place calée garde le type de limite du Quest (`boundary` : `fixe` ou `piece`) avec la taille de la limite de pièce.
À chaque lancement du compagnon et à chaque retour du casque, `staleCalibration` la compare à la limite du moment : type changé (fixe ↔ pièce) ou limite de pièce d'une autre taille (plus de 5 cm sur un côté), le journal le dit une fois (« Casque : calage périmé, calage fait en limite fixe, Quest maintenant en limite de pièce (2.50 × 3.40 m) … »), et le calage est proposé une seule fois dans le front-end, retenu dans `<données>\vr\calage-perime.json` par la signature de l'écart ; pas proposable sur le moment (casque pas sur la tête, partie), il l'est au retour suivant.
Un calage d'avant ce relevé, sans limite de pièce gardée, a un type inconnu : rien n'est dit.
**Pièce gardée ou déplacée, mesurée** (même jour) : plus de seuil deviné sur l'origine de la pièce.
La place calée garde la tête du joueur au moment du calage, mains sur les coins de la barre avant (`head`).
Deux mesures sur ces repères physiques : en fin de partie, la médiane des têtes relevées par le compagnon en veille (toutes les 5 s) face à la tête au calage (`roomFromHeads`, au moins 3 relevés ; gardée sous 30 cm et 20°) ; à chaque recalage, la nouvelle barre avant face à la précédente (`roomFromRecalibration`, gardée sous 5 cm et 3°).
Le journal dit « pièce gardée (… : écart X cm et Y°) » ou « pièce déplacée de X cm et Y° (…) ».
La tête au port n'est plus qu'un relevé indicatif, mesuré lui aussi sur la tête au calage.
La place relue de `casque.json` garde aussi `free` : une borne posée au bureau était relue comme calée sur une vraie barre.
**Recalage automatique, option retirée** (même jour) : l'option « Recalage automatique » (Menu système > Ma borne > Réalité virtuelle et vision 3D : les manettes posées sur la barre avant, immobiles une seconde, recalaient la borne, après l'apprentissage de leur position de repos) a été retirée le jour même, à la demande du joueur, au profit de l'ancrage sur la limite du Quest (plus bas), qui n'a pas d'option : toujours actif quand la limite de pièce le permet.
Un réglage `autoRecal` déjà écrit est ignoré, puis effacé à la prochaine écriture d'un réglage de la VR ; un champ `rest` dans `casque.json` est ignoré, puis oublié à la prochaine place écrite ; le compagnon ne relève plus les manettes au repos.
**Dans le front-end seulement** : en partie, VPX a le casque, et OpenXR ne donne les actions des manettes qu'à l'application qui a le regard (session sans focus : actions inactives) ; le texte de l'option le dit.
Seuils figés par [calage-partie.test.ts](../../packages/core/src/test/calage-partie.test.ts), relevés du compagnon par le banc.
**Sonde LibOVR** (même jour, essai sur le PinCab : à chaque nouvelle connexion de Link, l'origine de la pièce est refaite sur la tête, même en limite de pièce, et son sol change, 33 cm ce jour-là ; aucun clic de joystick vu, ni par le compagnon dans le front-end, ni par VPX en partie).
Avant toute solution, une mesure : `cyberpinball-sonde-ovr.exe` (`packages/casque-vr/src/sonde-ovr.cpp`, construite avec le compagnon, `natif\` dans l'application) est un client invisible du runtime de Meta, dans un processus à part, lancé tant que la réalité virtuelle est activée (`app/src/sonde-ovr.ts`).
Elle charge la DLL `LibOVRRT64_1.dll` que Meta installe, dans le dossier de son runtime OpenXR (`ovrRuntimeDll` : le manifeste OpenXR de Meta nomme cette DLL) ; rien de Meta n'est livré, et les quelques fonctions et structures appelées sont décrites à la main, sans en-tête du SDK.
Elle ne dessine rien, ne prend ni le regard ni l'affichage, et ne change aucun comportement : elle écrit au journal (« Casque, sonde LibOVR : … ») l'initialisation, l'état de la session (visible, casque, porté, regard), le contour extérieur de la limite et l'aire de jeu dans l'espace de suivi (quand ils changent), la tête et les manettes toutes les 5 s, et chaque appui et relâchement des boutons bruts (A, B, X, Y, clics des joysticks, menu, gâchettes), dans le front-end comme pendant une partie de VPX.
En regard, le compagnon écrit sa tête dans la pièce OpenXR toutes les 5 s dans le front-end (« Casque, tête (OpenXR, pièce) »), en partie aussi (« tête en partie »), et chaque bouton brut qu'il reçoit (« Casque, bouton brut : … », sans les directions des joysticks).
Le runtime factice exporte aussi ces fonctions de LibOVR, sur le même monde que le scénario (verbes `contour`, `aire`, `ovr-entrees`) : `scripts/banc-casque.test.mjs` y fait tourner la vraie sonde.
Selon ce qu'elle relève sur le vrai Link : contour fixé à la pièce, ancrage automatique sur lui ; entrées données sans le regard, geste et recalage lus par elle, dans le front-end comme en partie.
**Ce que l'essai suivant a appris** (même jour, en enfonçant les sticks, le geste marche dans le front-end comme en partie ; le joueur tenait d'abord les gâchettes, d'où le journal muet). (1) **Une pression des deux mains, un calage** : à l'étape du calage en partie, le joueur presse les deux gâchettes ensemble, une main sur chaque coin (n=2, 4, 6, 8 au journal) ; une gâchette à moins de 0,5 s de la précédente est la même pression (`CALAGE_REGROUPE_S`, `pause.h`), vérifié au banc de la pause et au banc de VPX. (2) **Le geste confondu avec les gâchettes** : dans le front-end, les deux gâchettes tenues seules 2 s (`TRIGGERS_HINT_S`) font paraître « Pour recaler la borne : enfoncez les deux sticks, pas les gâchettes » ; jamais pendant le calage, l'assistant des manettes ou une partie. (3) **Pièce glissée de 17 cm dans la même session** : après un retrait de 4 s en limite de pièce, la barre recalée était à 17 cm de la précédente, cap inchangé, et la tête du joueur au toucher avait bougé d'autant (5 cm d'écart entre les deux) : la pièce du Quest a glissé, sans événement ; le calage d'office au retour du casque ne vaut donc pas seulement en limite fixe (suite : sonde LibOVR, contour de la limite).
**Le schéma des manettes** (maquette validée par le joueur le 13 novembre 2026) : partout où le casque demande une commande des manettes, un dessin d'abord, une ligne courte ensuite.
Un seul composant, `app/renderer/schema-manettes.js` (`schemaManettes(vert, taille)`) : les deux manettes Touch au trait blanc, les commandes à actionner en vert signal (sticks avec une flèche d'enfoncement, gâchettes, poignées, A, B, X, Y, menu), trois tailles (`schema-grand`, `schema-moyen`, `schema-petit`), styles dans `frontend.css` (la CSP de la page interdit les styles en ligne, la lueur est un `drop-shadow`).
Profil Touch seulement (`CONTROLLER_SCHEMA_PROFILES`) : pour d'autres manettes, pas de dessin faux, le texte seul.
Les lettres du dessin ne sont pas mesurées par le garde-fou des 20 px (`data-below-floor`) : la commande est aussi écrite sous le schéma.
Déployé : l'écran du calage (les gâchettes pour placer, A une fois la borne placée, le mot de la commande en vert dans la ligne des boutons ; en bas, une bande « À tout moment, enfoncez les deux sticks 3 s — pour recaler la borne, dans le front-end comme en partie » ; le conseil de la limite fixe ne répète plus le geste ; un problème long fait céder la taille du schéma, jamais la consigne) et la carte du geste au milieu du regard, 6 s (`GESTURE_CARD_MS`) : « Enfoncez les deux sticks, 3 s — Sous les pouces, jusqu'au clic · pas les gâchettes », au premier port du casque et quand les deux gâchettes sont tenues dans le front-end.
Le texte du geste dit où et avec quel doigt (« enfoncez les deux sticks (sous les pouces) jusqu'au clic, 3 s »).
Revue hors écran (démonstration interne : la vraie page du fronton, français et anglais, contrôle de la mise en page, des chevauchements, de ce qui sort de l'écran et du vert).
L'assistant des manettes, la légende du menu du casque et les consignes en partie (dessinées par le plugin dans VPX) demandent une adaptation de la forme : montrées avant d'être faites.
**Les trois écrans adaptés** (planches validées telles quelles par le joueur, même jour). (1) **La pause en partie**, étape « Caler la borne », dessinée par le plugin dans VPX : Cyber Pinball fabrique hors écran, avec le vrai composant, une image transparente (`app/src/schema-image.ts`, page `schema-image.html`) : le titre, les deux manettes les gâchettes en vert, la ligne d'aide avec « Gâchette » en vert ; une seconde avec « Borne calée » en vert pour après un calage.
Elles sont gardées dans `<données>\vr\schemas` sous une clé tirée de leur contenu (refaites quand la langue ou le texte change), préparées d'avance au démarrage du casque (l'INI de la partie s'écrit d'un trait), et nommées dans `[Plugin.CyberPinball] CalibrateImage` et `CalibratedImage`.
Le plugin pose le voile sur le fronton puis l'image, centrée ; sans image (autres manettes), la consigne en texte d'avant.
Le fronton du plugin est en 4:3 : l'image garde les proportions de la planche, la ligne d'aide en donne la largeur.
Prouvé au banc de VPX : le plugin compose l'étape en logiciel et l'enregistre (`fronton-…-calage.png`, puis `fronton-…-calee.png` après le premier calage, dans `CaptureDir` ; option `-ImageCalage` de `scripts/banc-vpx.ps1`). (2) **L'assistant des manettes**, chaque étape d'un bouton : une carte, l'étape en capitales, la fonction en grand, le schéma avec le bouton proposé (celui du réglage par défaut) en vert, « Proposé : A · appuyez sur le bouton voulu », puis le retour ; une étape de joystick (pousser, tirer) garde le texte seul. (3) **La légende du menu du casque** (≡) : deux colonnes, un petit schéma par commande à gauche (`controls` d'une ligne de la bibliothèque, section `controls`), une case vide pour un joystick.
Les éléments que le schéma sait dessiner : `SCHEMA_ELEMENTS` (des boutons, jamais une direction).
**La sonde trouvait la mauvaise DLL** (essai du 13 novembre 2026 : « pas lancée, runtime OpenXR actif sans LibOVR de Meta ») : le manifeste OpenXR de Meta Horizon Link nomme `LibOVRRTImpl64_1.dll`, pas `LibOVRRT64_1.dll`, et la sonde cherchait le nom du manifeste.
Les deux DLL sont dans le même dossier et exportent les 125 `ovr_*` (lu dans leurs tables d'export) ; `LibOVRRT64_1.dll`, l'entrée des applications LibOVR, relaie vers l'autre.
La sonde prend désormais le dossier du runtime actif et y essaie `LibOVRRT64_1.dll`, puis `LibOVRRTImpl64_1.dll` (`ovrRuntimeDlls`).
Prouvé sur le vrai runtime de Meta d'un poste sans casque branché : DLL chargée, fonctions trouvées, `ovr_Initialize` en client invisible réussi (version 1.43), `ovr_Create` refusé « No HMD attached » (-1007), comme attendu sans casque ; un test le refait sur tout poste où Meta est installé, et le banc rejoue le manifeste réel.
Sans casque, la sonde réessaie toutes les 10 s et ne redit la session que quand le résultat change.
**La pièce refaite au port du casque, détectée** (essai du 13 novembre 2026, Air Link, limite de pièce) : au retour du casque, la tête est retombée à 0,6 cm et 1° de l'origine de la pièce, et les yeux de 1,64 à 1,23 m : le Quest avait refait sa pièce sur la tête (la borne déplacée de 73 cm).
`originResetAtWear` le reconnaît au port (tête à moins de 3 cm et 2° de l'origine, ce qu'un hasard ne donne pas ; par câble, les retraits laissaient la tête à sa place) : le journal le dit, et le port suit l'ordre décrit plus bas (le saut mesuré, puis le contour rafraîchi) ; si ni l'un ni l'autre ne repose la borne, le calage est proposé, avec « Le Quest a déplacé la pièce en remettant le casque : recalez. ».
**Ancrage sur la limite du Quest** (Meta, limite de pièce) : la sonde LibOVR relit le contour de la limite toutes les 2 s, casque porté (« ovr points », des centaines de points au millimètre, pour l'application seulement).
Le calage garde le contour du moment avec la place (`casque.json`, champ `contour`) ; chaque place écrite ensuite garde le contour courant, ou aucun s'il est inconnu, pour que la place et son contour soient toujours du même repère.
Dans le front-end, casque porté, hors calage et hors partie, le contour relu est recalé sur celui gardé (`fitContour`, moindres carrés sur les points dans l'ordre) : si la limite a bougé dans l'espace de suivi (Link a déplacé l'origine), la borne est reposée d'autant (`anchorPlace`), sans geste ni manettes, l'INI de la VR suit, et au-delà de 5 cm le bandeau dit « Borne remise en place sur la limite du Quest ».
Gardes : un autre nombre de points ou des contours qui ne se recouvrent plus à 3 cm près (limite redessinée) : dit une fois au journal et le calage proposé une fois ; limite fixe (le Quest la recentre sur la tête), bureau ou placement libre : rien.
Le contour que rend le PC ne suit pas la remise d'origine du Quest ; l'ancrage travaille donc sur le contour effectif (plus bas).
Après une partie en VR, l'ancrage est refait.
La hauteur n'est pas couverte : le contour est au sol.
Toujours actif, sans option.
**Le saut mesuré dans le flux de la tête, et la limite testée par le runtime** (même jour ; appliqué dans le front-end depuis, voir plus bas).
Une tête ne se téléporte pas : la sonde relit la tête environ 200 fois par seconde (minuterie à 1 ms et priorité au-dessus de la normale, pour elle seule : elle ne fait presque rien à chaque tour), casque présent, et quand deux relevés suivis (15) consécutifs, à moins de 60 ms, montrent un bond de plus de 5 cm ou de 10° de lacet par rapport à la tête d'avant avancée par sa vitesse (LibOVR la donne : une tête qui tourne vite n'est pas un saut, et des relevés espacés par une machine chargée, 50 ms vus au banc, restent mesurables), tangage et roulis continus (à 3° près : un recentrage ne touche que le lacet, la position et le sol), ce bond est la transformation du saut : « ovr saut angle=… deplacement=… sol=… » (`parseOvrJump`, `movePlace`).
Depuis l'essai réel de 20:07-20:13, seule la signature de la remise d'origine est un saut : la tête arrive à l'origine même (à 2 cm et 2° près ; neuf remises sur neuf ce soir-là, arrivée « a=0.000,1.679,0.000,-0.000 »), le regard à moins de 60° de l'horizontale ; les rafales du casque tenu en main (le cap tiré du quaternion tourne de 10 à 160° en quelques millisecondes, tête immobile, basculée vers ±90°) sont refusées (`arrivee-hors-origine`, `tete-inclinee`).
Sinon, « ovr saut-refuse raison=… », une fois par seconde au plus.
Vérifié sur les relevés de l'essai de 18:37 : la tête lue par la sonde juste avant le saut (17,891 s) et par OpenXR juste après (18,019 s) prédisent la barre recalée ensuite à 2,1 cm et 2,2° près, pour le saut de 155 cm et 97° que le contour ne voyait pas (il n'avait bougé que de 12 cm).
À chaque relevé de tête et après chaque saut, « ovr test-limite » compare la distance de la tête à la limite selon le runtime (`ovr_TestBoundary`) à celle calculée sur le contour lu, et teste huit points lus (`ovr_TestBoundaryPoint`, à zéro s'ils sont sur la limite du runtime) : un contour lu périmé, ou d'un autre espace, s'y voit.
Au banc : les neuf remises d'origine réelles sont mesurées ; un contour figé par le runtime après le saut (verbe `contour-fige` du runtime factice) laisse les points lus à des dizaines de centimètres de la vraie limite.
**Le repère de la pièce : J et le contour effectif** (essai réel du 13 novembre 2026, Air Link, 20:07-20:13 ; il remplace l'arbitrage du saut et les confirmations par une distance, qui avaient « confirmé » cinq fois une borne laissée fausse, tête à 49 cm pour un seuil de 50, cap ignoré).
Constats du journal : à chaque remise du casque, front-end ou partie, le Quest remet l'origine sur la tête (neuf fois sur neuf, sauts pris par la sonde à 4,5 ms d'intervalle) ; le contour que rend le PC ne suit pas (empreinte identique avant et après sept remises dans le front-end, et `ovr_TestBoundary` teste sur la même géométrie périmée) ; il n'a été rafraîchi qu'une fois, 0,5 s après une session neuve du compagnon, et suivait alors la vraie pièce (56 cm et 27° face à l'ancien, le recalage en partie avait mesuré 54 cm et 27°).
D'où `RoomFrame` (`calage.ts`) : J, la composée des sauts mesurés depuis le dernier contour rafraîchi, reporte le contour lu dans le repère courant (contour effectif) ; J revient à l'identité quand le contenu du contour lu change (`sameContour`, 2 mm).
La place garde toujours le contour effectif (`writePlace`), si bien qu'elle et lui restent du même repère, même écrite après un saut, recalage en partie compris (défaut d'essai.13 : à 20:10:13, la place recalée en partie avait gardé le contour périmé, et l'ancrage l'avait reposée de 56 cm et 27° à tort).
Un saut accepté repose la borne tout de suite (`headsetJump`, `movePlace`, sol compris), dans le front-end comme en partie et pendant le calage, l'INI de la VR suit, et dans le front-end le bandeau dit « Borne remise en place » ; l'ancrage, qui travaille sur le contour effectif, n'a ensuite rien à faire : jamais deux corrections.
Au rafraîchissement, il rattrape la dérive accumulée ou confirme.
Au port, origine remise sur la tête (`headsetOriginReset`) : le saut mesuré repose la borne ; sans contour rafraîchi en 2,5 s, session neuve du compagnon pour le relire (`headset.restart()`, un noir le temps de la relance ; le journal dit après combien de millisecondes le contour a changé) ; au bout de 8 s, « Casque, au port : » dit lequel a reposé la borne, et l'écart entre les deux quand on a les deux (« écart entre le saut et le contour » : la mesure de précision sur le vrai Link) ; ni l'un ni l'autre : le calage est proposé.
Recréer la session OpenXR dans le même processus n'a pas été retenu : le compagnon crée sa session au fil de son démarrage (chaînes d'images, espaces, actions, Direct3D en dépendent), la relance fait la même chose sans risque nouveau.
Trois essais, relevés sur le vrai Link (essai réel du 13 novembre 2026, 23:49), ont répondu, puis ont été retirés de la sonde et de l'application : a) l'ancien repère redonné par `ovr_SpecifyTrackingOrigin` ne vaut que pour l'application qui l'appelle (tête d'OpenXR à 0 et 5 cm du repère d'après le saut, à 55 et 197 cm de l'ancien), et il coûtait 6 s de repère défait en partie ; b) `ShouldRecenter` n'est jamais levé ; c) une session LibOVR neuve de la sonde ne rafraîchit pas le contour, seule la session OpenXR neuve du compagnon le fait.
Au banc : les neuf remises réelles mesurées, les rafales du casque tenu en main refusées (verbe `tete-penche`), 18:37 rejoué contour figé (la borne à moins de 2 cm et 1°, l'ancrage ne la défait pas), un contour qui suit (une seule correction), un saut refusé puis le contour rafraîchi qui repose seul la borne, le contour figé (verbe `contour-fige`).
**Borne calée sans contour gardé** (même jour) : une borne calée avant l'ancrage n'a pas de contour, et l'ancrage ne pouvait rien pour elle, en silence.
Quand la sonde lit un contour, casque porté dans le front-end, et que la place calée n'en garde aucun (`noContourCheck`) : le journal le dit, et le calage est proposé une fois pour cette place (« Calez la borne une fois : elle se replacera ensuite seule. », avec le schéma des manettes ; retenu dans `<données>\vr\calage-sans-contour.json`).
Le contour courant n'est jamais attaché en silence à une place qui n'en avait pas (on ne sait pas si elle est encore du même repère) : seuls le calage du front-end et celui fait en partie, sur la vraie barre, le lui donnent (`showPlace(…, calibrated)`).
**Sonde qui se remet seule, contour de la connexion en cours** (essai réel du 13 novembre 2026, 23:35-23:48) : Link coupé puis revenu, l'ancienne session LibOVR de la sonde ne voyait plus le casque (« casque=0 », une erreur d'entrées -3003), la sonde est restée muette toute une séance, et l'ancrage a reposé la borne de 121 cm sur un contour lu dans une connexion passée, que le calage suivant a même attaché à la place.
Désormais : la sonde refait sa session de zéro (`ovr_Shutdown`, `ovr_Initialize`, `ovr_Create`) quand l'état ou les entrées répondent une erreur du service (-3000 à -3999), quand l'affichage est perdu, ou quand le casque est absent pour elle depuis 10 s (« ovr session refaite raison=… », dit quand la raison change) ; elle écrit un pouls chaque seconde (« ovr pouls casque=0|1 porte=0|1 », hors du journal).
Elle sort d'elle-même 3 s après la fin demandée ou la fermeture de son entrée (Cyber Pinball parti) : un appel bloqué dans LibOVR ne la laisse jamais orpheline.
Côté application, une garde (`OvrProbe.check`) : compagnon prêt et sonde muette ou sans casque depuis 5 s (`PROBE_GUARD_MS`), elle est relancée, au plus une fois par 30 s, avec une ligne au journal.
Le contour n'est utilisable que lu pendant une session du compagnon où la sonde a suivi le casque sans interruption (`RoomFrame.companionSession`, `probeLost`, état `bloque`) : la sonde perd le casque, le contour est oublié et le journal dit qu'aucun saut ne peut être mesuré ; à chaque session du compagnon (« pret »), le contour gardé attend d'être relu (la sonde le redit, commande « contour ») ; sonde pas suivie à cet instant, rien n'est relu avant une session suivie (la sonde retrouvant le casque dans le front-end, le compagnon est relancé une fois pour le relire).
Entre-temps, ni ancrage ni contour attaché à une place : au calage, la place n'a pas de contour, et l'avis « Calez la borne une fois » le dira.
Au banc : verbes `link 0|1` (Link coupé, sessions d'avant en erreur -3003, puis revenu), `sonde-perimee` (casque=0 sans erreur), `sonde-gelee` (la sonde ne répond plus) ; la sonde refait sa session et relit le contour du nouveau repère (borne reposée à moins de 2 cm et 1°), la garde relance une sonde gelée (pas si le compagnon n'a pas le casque), et 23:39 rejoué : ancrage refusé, rien d'attaché, puis la borne reposée juste.
**La table de VPX gardée à sa place en partie : la couche du repère** (essai réel du 13 novembre 2026, 23:50-23:52 : trois remises d'origine en partie, mesurées, place et INI réécrits, mais VPX 10.8.1 ne relit rien et la table est restée fausse dans le casque jusqu'à la partie suivante).
L'essai a) a montré que l'origine redonnée par la sonde ne vaut que pour elle : la correction se fait donc dans VPX même, par une couche d'API OpenXR (`packages/casque-vr/src/couche-repere.cpp`, `XR_APILAYER_CYBERPINBALL_repere`), chargée dans le seul processus de VPX : Cyber Pinball pose `XR_API_LAYER_PATH`, `XR_ENABLE_API_LAYERS` (devant celles déjà demandées) et `CYBERPINBALL_REPERE` au lancement (`roomLayerEnv`, `launchVpx`), rien n'est installé pour le poste.
VPX crée un seul espace de la pièce (STAGE), où il pose sa table d'après son INI et situe ses vues, sa projection et ses manettes.
La couche lui rend, à sa place, un espace STAGE corrigé par la composée des sauts mesurés depuis son lancement (pose de l'ancien repère dans le nouveau : rotation de −angle autour de la verticale, puis déplacement et sol), substitué dans `xrLocateViews`, `xrLocateSpace`, `xrLocateSpaces` et les couches de `xrEndFrame` ; la correction est prise au début de chaque image (`xrWaitFrame`) et tenue toute l'image.
Côté application (`app/src/couche-repere.ts`, `GameRoom`) : à chaque partie dans le casque, la place lue par VPX et une correction nulle (`<données>\vr\correction-partie.txt`, écrit d'un coup) ; à chaque saut mesuré en partie, la composée réécrite (trois sauts de suite se composent) ; l'INI de base continue d'être réécrit pour la partie suivante, qui repart d'une correction nulle (pas de double correction).
Après la partie, le journal de la couche (`couche-repere.txt`) est recopié au journal (« Casque, couche du repère : … ») ; un recalage fait en partie est exprimé dans le repère corrigé de VPX : il est lu par rapport à la place du lancement et reporté par les sauts que la couche a appliqués (`checkVrPlaceAfterGame`).
Couche absente, refusée ou sans effet : VPX part comme avant, dit au journal.
Preuve au banc (`scripts\banc-vpx.ps1 -Repere 1`, vrai VPX 10.8.1 sur le runtime factice, vraie sonde) : trois remises d'origine en partie (170,7°, −29,8°, −48,1°), l'espace de la projection de VPX revenu à 0,01 cm et 0,00° de sa place de départ dans le monde après chacune (deux images fausses au plus), et les manettes posées vues par VPX au geste du calage, après les trois remises, à leur place du lancement ; `-Couche 0` rejoue la même partie sans elle.
**Rien de conclu d'une session en erreur ; une seule vérité pour le transport de Link** (essai réel du 13 novembre 2026).
À 23:26, « pièce du Quest sans limite » puis « calage périmé, Quest maintenant en limite fixe » avaient été conclus d'une session mourante (image d'un œil refusée, contour illisible, perdue 13 s après) : la limite n'avait pas changé.
Désormais « piece aucune » n'est plus jugé au « pret » mais au port du casque, dans la même session, sans erreur de scène ni d'OpenXR entre-temps (`stationaryVerdict`) ; session en erreur ou perdue avant : « rien n'est conclu, type de limite inchangé ».
Ce qu'un tel verdict laissait : l'avis « La limite du Quest a changé : recalez. » restait armé (vu au calage de 23:39) ; quand la limite redevient celle du calage, l'avis et la marque `<données>\vr\calage-perime.json` sont retirés (`checkStaleCalibration`), et un vrai changement futur sera proposé de nouveau.
La place calée de la borne n'en gardait rien.
Transport de Link : « par câble USB » à 23:39 puis « Air Link sur un PC en Wi-Fi » à 23:50, dans la même séance.
Le transport venait du dernier relevé du journal de performance d'Oculus, quelle que soit son heure, et de la seule présence du Wi-Fi du casque (allumé aussi en câble).
Désormais : le champ `transmission_type` du relevé d'abord (« USB » : câble), le Wi-Fi seulement à défaut (`blockTransport`, le même pour toute l'application), et seulement les relevés de la connexion en cours (`linkTransportSince`, depuis le premier « pret » après un casque perdu ou une sonde sans casque) ; sans relevé, le transport reste inconnu et l'avertissement « Air Link » ne sort pas.
Le journal dit l'heure du relevé retenu.
La cause, lue dans le journal de performance réel de la borne (Air Link, PC en Wi-Fi d'après le joueur) : le premier relevé de chaque connexion (23:39:18, 23:48:14) est une ouverture de 20 champs, « TCP » mais pas encore de Wi-Fi ; lu par le Wi-Fi seul, il donnait « câble USB » ; le relevé suivant, avec le Wi-Fi, donnait Air Link (23:50).
Rejoué sur ce journal, la règle nouvelle dit Air Link aux trois instants ; sans type ni Wi-Fi, le transport est inconnu, jamais le câble (bilan de partie compris).
**La couche écartée si VPX tombe avec elle** (règle « plantage de VPX : module fautif ») : une partie dans le casque lancée avec la couche et finie anormalement (VPX planté, code de sortie d'erreur, ou fin dans les 10 premières secondes de jeu sans arrêt demandé par Cyber Pinball, `roomLayerFault`) le dit au journal en nommant la couche, et les parties suivantes se lancent sans elle jusqu'à la prochaine mise à jour (`<données>\vr\couche-repere-ecartee.json`, levé quand la version change), sans option à l'écran.
Au banc (`scripts\banc-vpx.ps1 -GardeCouche 1`, verbe `planter` du runtime factice) : VPX tombe avec la couche (0xC0000005), elle est écartée, la partie suivante se joue sans elle.
**Essai 0.1.13-essai.5 sur le PinCab (14 novembre 2026) : veille, boucle, INI de table.** (1) Veille du casque en partie (Indiana Jones, 32 s) : le Quest refait l'origine au réveil sans la signature (« saut-refuse raison=arrivee-hors-origine », premier relevé suivi pris après la remise), mais le runtime redonne le contour dans le nouveau repère 31 ms après, sans session neuve.
Un contour rafraîchi sans saut mesuré est désormais une mesure du changement de repère : le contour effectif d'avant recalé sur le contour relu (`contourFrameChange`, seuils et résidu de l'ancrage), appliqué comme un saut (`applyFrameChange`) : borne reposée, INI réécrit, et en partie la correction de la couche de VPX.
Rejoué sur les deux contours du journal : recalés à 0,05 cm, −112,3° et 93 cm ; le test le fixe sur un contour de synthèse (la forme de la pièce du joueur ne sort pas de la borne).
Dans le front-end, l'ancrage le faisait déjà. (2) Boucle de sessions neuves (casque posé, 8 relances en 40 s) : le premier port de la session neuve demandée pour relire le contour n'est plus une remise de plus, une tête restée à l'origine quand la sonde suit le casque sans avoir vu ni saut ni bond refusé (« ovr saut-refuse », `onRefused`) n'en est pas une non plus, et une seule session neuve par minute au plus. (3) SMAA de l'INI de la table (« FXAA = 6 » à côté d'Indiana Jones) : VPX lit l'INI propre à la table après celui de la partie ; une copie neutralisée (`<données>\vr\table-partie.ini`, FXAA 6 → 3) est passée par `-TableIni` (`prepareVrTableIni`), pour la seule partie dans le casque ; le fichier du joueur n'est pas touché, et ce que VPX réécrit dans la copie pendant la partie y est reporté après, sauf le réglage neutralisé (`restoreVrTableIni`). (4) Les têtes relevées pendant la partie sont reportées à chaque changement de repère, comme la place : le contrôle d'après partie (« pièce déplacée », « joué dos à la borne ») compare des relevés d'un seul repère ; il n'écrit rien dans la place.
**Le calage en partie fait et vérifié** (même essai : 46 calages écrits « ok » de suite, la table ailleurs que sous les manettes).
Un calage par gâchette était déjà complet (F13 marche, quatre images, F13 arrêt, puis la hauteur), mais rien ne vérifiait ce que VPX en faisait, et F13 est dans VPX 10.8.1 une bascule de son calage continu (`InputManager.cpp`, VRControllerCalibration) : un appui perdu l'inversait.
VPX ne situe ses manettes que pendant ce calage continu (`VRDevice.cpp`, `if (m_controllerViewCentering)`) : la couche du repère note chaque image où il le fait et la paire de manettes qu'il voit (`CalageVu`, exportée par `CyberPinballRepereCalage`), et le plugin, dans le même processus, la lit.
Il n'appuie sur F13 que si l'état lu le demande (déjà en marche : pas d'appui ; pas en marche à l'arrêt : pas d'appui ; encore en marche après l'arrêt : un appui de plus), laisse tourner jusqu'à une paire de manettes suivies, et n'écrit « resultat=ok » que si VPX a vu les deux manettes et s'est arrêté ; sinon « resultat=echec raison=manettes_non_vues | calage_continu_reste_allume », et l'étape affiche « Pas calée : manettes immobiles sur les coins de la barre, gâchette de nouveau » au lieu de « Borne calée » (`CalibrateFailedLabel`).
Sans la couche : « non_verifie ».
Après la partie, une ligne par calage au journal (`inGameCalibrationLines`).
Par construction, VPX pose la barre avant de la table entre les deux manettes qu'il a vues : « table sous les manettes » équivaut à « calage tourné avec les deux manettes suivies, puis arrêté ».
Au banc (`scripts\banc-vpx.ps1 -Calage 1`) : deux remises d'origine en partie (correction non nulle), puis cinq gâchettes de suite : cinq calages faits et vérifiés, deux appuis F13 chacun, manettes vues par VPX à 0,01 cm de leur vraie place dans son espace.

Limites : un écran tourné dans Windows (portrait) reste noir dans le casque ; un écran branché sur une autre carte graphique que le casque aussi ; un écran HDR (format autre que BGRA 8 bits) n'est pas recopié.
Tests : `packages/core/src/test/casque.test.ts`, `packages/core/src/test/casque-scene.test.ts`.

### Vision 3D

Menu système > Ma borne > « Réalité virtuelle et vision 3D » > « Vision 3D » (`app/src/vision3d.ts`, règles dans `packages/core/src/vision3d.ts`) : la perspective de la table suit la tête du joueur, comme une fenêtre ouverte sur le plateau (« head tracking »).
Désactivée par défaut, Start bascule ; badge « BÊTA ».
Le réglage est gardé dans `<données>\vision3d\reglage.json`, avec la position de jeu de la tête par configuration de borne.

Capteurs, reconnus sans rien ouvrir parmi les périphériques USB présents (`vision3dHardware` ; la classe de pilote « Camera » ou « Image » est relevée par `packages/win-displays/src/usb.ts`) :

- une Kinect pour Xbox 360 (VID 045E), branchée avec son adaptateur secteur, est prise d'abord.
  Sans son pilote (`Kinect10.dll` dans System32) ou, pour une Kinect pour Xbox 360 (caméra 045E:02AE), sans le SDK 1.8 inscrit (`HKLM\SOFTWARE\Microsoft\Kinect` `SDKInstallPath`, ou `KINECTSDK10_DIR`), l'entrée devient « pilote Kinect à installer ».
  Le pilote seul (runtime) refuse en effet une Kinect pour Xbox 360 (`NuiInitialize` : `E_NUI_NOTSUPPORTED`, 0x83010008) ; seule la Kinect pour Windows s'en contente.
  La choisir télécharge chez Microsoft l'installateur du SDK 1.8, qui contient aussi pilotes et runtime (composant `kinect-sdk-1.8` de `packages/installer/components.json`, distribution `on-demand`, empreinte SHA-256 vérifiée), contrôle sa signature Authenticode (sujet exact de Microsoft Corporation, champ `signer`).
  L'installateur lui-même n'est jamais lancé : son interface (« RedistUX », .NET) montre sa licence à cocher malgré `/quiet`, et le front-end plein écran la recouvre.
  Ses paquets (`bundlePackages` : Visual C++ x64, pilotes, runtime et SDK x64, avec l'archive externe `redist.cab` du SDK posée à côté de lui) sont pris dans son archive attachée (la plus grande archive CAB du fichier, `attachedCabinet`) par `expand.exe` de Windows, chacun vérifié signé par Microsoft, puis installés sans fenêtre (`msiexec /qn`) par un script élevé : Windows demande son accord une fois.
  L'entrée dit qu'installer vaut acceptation de la licence de Microsoft.
  Le pilote posé, la Vision 3D s'active.
  Il n'est jamais livré par Cyber Pinball.
  Le pilote de 2013 (`kinectcamera.sys`) est refusé par l'intégrité de la mémoire de Windows 11 (Sécurité Windows > Sécurité de l'appareil > Isolation du noyau ; lue dans `HKLM\SYSTEM\CurrentControlSet\Control\DeviceGuard\Scenarios\HypervisorEnforcedCodeIntegrity`, `packages/win-displays/src/device-guard.ts`).
  Activée, l'installation n'est pas proposée ; une webcam branchée prend la place de la Kinect (le détail le dit), sinon l'entrée « Kinect bloquée par Windows » libère les écrans et ouvre la page « Isolation du noyau ».
  Cyber Pinball ne change jamais ce réglage de sécurité : le joueur décide.
  Un échec du pilote est dit en clair d'après son code (`nuiErrorReason`, codes de `NuiApi.h`) : Kinect non prise en charge sans le SDK, sans courant, déjà utilisée, débit USB insuffisant… ;
- sinon, une webcam.
  Une fenêtre jamais montrée (`renderer/vision3d-webcam.html`, partition `vision3d`) ouvre la caméra seule (aucun micro) et repère le visage à chaque image avec MediaPipe Tasks Vision (BlazeFace longue portée, `app/ressources/vision3d/blaze_face_full_range.tflite`, sur le processeur).
  Le modèle courte portée ne trouve pas un visage qui n'occupe qu'un dixième de l'image, ce qu'il est devant une borne, à plus d'un mètre.
  Les images sont lues par `MediaStreamTrackProcessor` : une fenêtre cachée peut cesser de décoder une vidéo.
  La distance vient de l'écart des yeux (6,3 cm) et du champ de la caméra (70° par défaut, `webcamFovDeg`).
  Cette fenêtre n'a accès à aucun réseau : les images ne quittent pas le PC ;
- une Kinect pour Xbox One est reconnue, mais pas encore prise en charge : l'entrée le dit.

Sans capteur, l'entrée reste visible, grisée avec sa raison.
Une application fabriquée sans les outils C++ n'a pas le plugin : l'entrée le dit aussi.

L'entrée ouvre l'écran « Vision 3D » (`openVision3dScreen`, `app/src/frontend.ts`) : où en est le capteur, en clair, puis « Activer » ou « Désactiver », « Tester le capteur », « Installer » ou « Réinstaller le pilote de la Kinect », « Ouvrir « Isolation du noyau » ».
L'état de la Kinect est lu dans Windows sans l'ouvrir : sa caméra (PID 02AE ou 02BF) n'apparaît qu'alimentée par l'adaptateur secteur (« Kinect sans courant »), et l'état de son pilote vient du gestionnaire de configuration (`deviceStatus`, `packages/win-displays/src/usb.ts` : pilote chargé, sinon le code du Gestionnaire de périphériques ; 28 : aucun pilote, à installer ; autre code : pilote présent mais pas chargé, à redémarrer, par exemple juste après avoir désactivé l'intégrité de la mémoire).
Une Kinect pas prête cède la place à une webcam branchée, et le détail dit pourquoi.
« Tester le capteur » l'allume hors partie pendant 20 s (`HeadTracker.test`) : l'écran montre la distance et le décalage de la tête en direct, rien n'est envoyé à VPX ni enregistré ; l'essai s'arrête seul, au retour, ou au lancement d'une table.
Après chaque partie avec Vision 3D, un bilan est noté au journal et montré dans l'écran (`vision3dGameReport`) : ce que `vpinball.log` dit du plugin depuis le lancement (« Plugin Vision3D loaded », « was found but is disabled », échec de chargement, ou rien : `vision3dPluginLog`), le nombre de positions envoyées, le délai entre la table à l'écran et la première tête suivie (« dès le début », ou « N s après le début ») et la panne du capteur s'il y en a eu.
Il dit où chercher quand la vue ne bouge pas, ou tarde à bouger.

Trois réglages, dans l'écran « Vision 3D », gardés dans `reglage.json` et appliqués aussitôt au capteur allumé (`HeadTracker.configure`) :

- « Calibrer la position de jeu » : le capteur allumé (essai), 50 mesures, environ deux secondes, le joueur immobile en position de jeu ; leur médiane devient la position de jeu de la configuration de borne.
  Plus sûr que la mesure prise au vol au début d'une partie ;
- « Intensité » (`intensity`, 25 % à 150 %, 75 % par défaut) : le déplacement de la tête est multiplié par elle avant l'envoi au plugin.
  À 100 %, la table bouge comme derrière une vraie fenêtre ; moins, elle bouge moins, contre le « mal de mer ».
  Aussi réglable en partie : les MagnaSave, puis « Intensité de la vue 3D », chaque Start passe à la suivante ;
- « Réactivité » (`smoothing`, `SMOOTHING_PRESETS`) : le filtre « 1 € » et une anticipation d'après la vitesse de la tête (au plus 4 cm), qui masque une partie du retard du capteur (la Kinect mesure 30 fois par seconde et livre la tête avec 60 à 100 ms de retard).
  Douce : 0,7 Hz, 0,05, sans anticipation (le réglage d'avant, environ 45 ms de retard ajoutées par le lissage sur un mouvement franc) ; normale : 1 Hz, 0,3, 35 ms (environ 12 ms) ; vive : 1,5 Hz, 0,8, 60 ms (presque rien).

Pour une partie (pas « Régler l'affichage en partie », pas une partie dans le casque), le capteur s'allume dès le Start, pendant le chargement de la table (`HeadTracker.warm`) : rien n'est envoyé à VPX avant que la table soit à l'écran (`HeadTracker.start`).
En mode assis, la Kinect ne repère un joueur qu'en mouvement (documentation du SDK 1.8) ; allumée une fois le joueur immobile devant le plateau, elle tardait de longues secondes (journal du PinCab, 13/11/2026 : 13 à 39 s de partie sans suivi).
À la fin de la partie, le capteur reste allumé deux minutes (`HeadTracker.release`, `VISION3D_KEEP_WARM_MS`) : la partie suivante le reprend, joueur déjà repéré, puis il s'éteint seul ; désactiver la Vision 3D ou lancer une partie dans le casque l'éteint aussitôt.
`NuiInitialize` (une demi-seconde à une seconde) et l'arrêt du pilote passent sur un fil de koffi, l'un après l'autre (`nuiAsync`) : l'écran de chargement ne gèle pas.
Le journal dit quand la tête a été repérée après l'allumage, et suivie après le début de la partie.
Kinect : `Kinect10.dll` est lue par koffi, squelette en mode assis (le haut du corps suffit derrière la caisse de la borne), articulation « tête » du premier squelette suivi, redressée d'après le sol que voit le capteur (`kinectHead`).
Une fois par allumage, le moteur de la Kinect vise la tête si elle est à plus de 6° du centre (`kinectAim`) ; les images suivantes, pendant qu'il tourne, sont ignorées.
La position est lissée (filtre « 1 € », `OneEuroFilter`), comparée à la position de jeu, plafonnée à 60 cm, puis envoyée au plugin VPX par UDP local (127.0.0.1, port 4242, format d'opentrack : six doubles, x, y, z en centimètres).
La position de jeu est la médiane des 24 premières mesures, enregistrée pour la configuration de borne ; « Recentrer la vue 3D », dans les réglages en partie (MagnaSave), la remesure.

Le plugin VPX « Vision3D » (`packages/vpx-vision3d`, C++) est copié dans `plugins\vision3d` de la version active de VPX avant chaque partie s'il a changé, et activé comme les autres plugins (`enabledPlugins` du manifeste).
Il reste inerte tant qu'il ne reçoit rien : une partie sans Vision 3D n'en paie rien.
Au premier paquet, il coupe le pré-rendu statique de VPX (le décor doit suivre la tête), puis, à chaque image (`OnPrepareFrame`), déplace le point de vue (`SetActiveViewSetup`, `viewX`, `viewY`, `viewZ`).
En mode « Window » (borne, `ViewCabMode` = 2), le déplacement prend la même rotation que VPX applique à la position du joueur (`ViewSetup::SetViewPosFromPlayerPosition`) : la perspective est celle d'une vraie fenêtre.
En mode « Camera » (bureau), la caméra suit la tête, effet approché.
Gain réglable (`[Plugin.Vision3D] Gain`, 1 = mouvement réel).
Capteur muet : retour progressif à la vue neutre en une seconde.
En fin de partie : vue d'origine et pré-rendu rétablis.
Le format d'opentrack permet aussi d'y brancher opentrack lui-même (son sens des axes se règle dans opentrack).
Construction : `node scripts/vision3d.mjs` (avec `--banc` : banc d'essai sans VPX) ; `npm run deployer` le fait aussi quand CMake et les outils C++ de Visual Studio 2022 sont là.

Limites : l'effet ne vaut que pour le joueur suivi, et une caméra qui filme l'écran ne le montre pas ; la webcam a besoin d'un peu de lumière ; la Kinect pour Xbox One n'est pas prise en charge.
Tests : `packages/core/src/test/vision3d.test.ts`, `vision3d-webcam.test.ts` (fausse caméra de Chromium et portrait d'essai), `vision3d-kinect.test.ts` (fausse `Kinect10.dll`, `packages/vpx-vision3d/test/kinect-factice.cpp`), banc du plugin (`packages/vpx-vision3d/test/banc.cpp`).

### Lunettes 3D (bêta)

Menu système > Ma borne > Réalité virtuelle et vision 3D > « Lunettes 3D » permet de jouer en relief avec des filtres rouge / cyan, vert / magenta ou ambre / bleu.
Les lunettes se cumulent avec la Vision 3D : la perspective suit alors la tête.
Le calibrage se fait aux boutons devant le playfield, avec six réglages et un œil fermé à chaque étape ; profondeur et couleurs se règlent au même endroit.
« Roue en relief », activé avec les lunettes, met les médaillons et l'interface en profondeur ; le médaillon choisi vient devant les voisins, le fond de table et les cadres chromés du bureau restent à plat.
Une copie des réglages est donnée à VPX pour la partie : VPinballX.ini et fichier de table ne changent pas ; SMAA, indisponible en relief, est remplacé par FXAA qualité.

La Vision 3D accepte en bêta la Kinect pour Xbox One (et Kinect pour Windows v2), avec son adaptateur PC et un port USB 3 ; Cyber Pinball propose d'installer le pilote de Microsoft depuis l'écran Vision 3D.
Elle n'est pas encore essayée sur un vrai capteur : tes retours sont les bienvenus.

### Chargement : vidéo figée, fenêtre de jeu

Sur un pilote graphique ancien, la vidéo et la musique de l'écran de chargement pouvaient s'arrêter de 3 à 7 secondes quand VPX ouvrait ses fenêtres.
Cyber Pinball constate l'arrêt (un lecteur figé alors que son fichier est déjà en mémoire), le note sur cette machine seulement et démarre ensuite en décodage logiciel : seul le premier chargement qui fige reste visible.
Le journal le dit (« Vidéo : décodage logiciel ») et note, pour chaque écran, les arrêts du chargement et les lecteurs figés ; la variable CYBERPINBALL_DECODAGE_MATERIEL=1 rétablit le décodeur de la carte, et une nouvelle version de Chromium le réessaie d'elle-même.
Un VPX dont la fenêtre de jeu existe ne reste plus derrière l'écran de chargement : si « Visual Pinball Player » appartient à un autre processus VPX né depuis le lancement, Cyber Pinball la suit au lieu d'attendre 90 s.
Quand la fenêtre de jeu n'apparaît pas, l'échec dit ce qui a été vu à la place (une fenêtre de jeu chez un autre processus, ou un PinUP Player déjà ouvert avant la partie, jamais fermé par Cyber Pinball).

### Première partie à ROM et retour de partie

Une ROM sans mémoire est initialisée hors écran et sans son, en arrière-plan après installation ou pendant le chargement si nécessaire ; une mémoire présente n'est jamais remplacée.
Le chargement annonce cette préparation, Exit l'arrête et le volume conseillé est posé dès la première partie.
Une ROM sans ses fichiers de son est notée sans musique sans faire échouer l'enregistreur.
Après une partie avec record ou joueur dépassé, le retour montre score, record, XP détaillés, place gagnée et prochain objectif, puis Rejouer, message préparé entre amis, Défier et Retour aux tables selon le contexte.
Les animations des badges et du niveau viennent ensuite.
VPX 10.8.1-5436 patched Cyber Pinball 4 réunit fréquence indépendante des écrans annexes, cadrage, décodage des GIF PuP hors du rendu et temps GPU ; il est posé dès le démarrage après mise à jour.
Les séries suivantes (5 à 9) corrigent des arrêts de VPX et du plugin PuP : voir [VPX corrigé livré avec Cyber Pinball](plugins-de-vpx-backglass-pup-et-dmd.md#vpx-corrigé-livré-avec-cyber-pinball).
