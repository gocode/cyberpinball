[English](../manual/cabinet-health.md) · Français · [Sommaire du manuel](../manuel.md)

## Santé de la borne

Menu système > « Ma borne » > « Santé et sauvegardes » > « Santé de la borne » réunit sur une page ce que d'autres écrans savent déjà, pour voir d'un coup d'œil ce qui empêche de jouer ou mérite un détour.
Chaque ligne a un état — **OK** (coche, vert), **À vérifier** (point d'exclamation, ambre), **Bloquant** (croix, rouge), jamais la couleur seule — et ouvre, à Valider ou au clic, l'écran qui répare ; son « Retour » ramène à la page.
Le bilan en tête compte les lignes de chaque état et dit quand le relevé date.

| Contrôle | D'où il vient | États | Ce que la ligne ouvre |
| --- | --- | --- | --- |
| PC et Windows | Le dernier relevé de la [Fiche technique](fiche-technique.md#fiche-technique) (`pcLines`) | À vérifier : un écran sous la fréquence que Windows propose ou qu'il annonce, redémarrage de Windows en attente, mode « Économie d'énergie », pilote graphique de plus de deux ans, moins de 8 Go de mémoire ; OK sinon | Le bloc de la fiche technique qui l'explique |
| Espace disque | Un lecteur par racine, parmi ceux des tables, des téléchargements et des données | Bloquant sous 2 Go libres, ou lecteur des tables qui ne répond plus ; À vérifier sous 10 Go | Téléchargements (faire de la place) |
| Tables | Le diagnostic de chaque table, sur son script déjà lu (`diagnose`, `playBlockers`) | Bloquant : une ROM demandée manque ; À vérifier : la table a planté, script illisible, la table rame ou saccade sur cette borne, volume de la ROM bas, vidéos du DMD trop grandes, ramenées seules à la taille du DMD avant la prochaine partie, table enregistrée par un VPX plus récent que celui qui la joue (« Table enregistrée par VPX 10.9 », `tableTooNew` ; voir [Autres versions de VPX](autres-versions-de-vpx.md#autres-versions-de-vpx)) (`HEALTH_CHECK_FINDINGS`), ou script jamais lu ; OK : aucune ROM demandée ne manque | « Ouvrir le diagnostic de la table » (cinq lignes au plus, puis « Voir toutes les tables à revoir ») ; Bibliothèque de ROM (lire les scripts) |
| PuP-Packs | Le diagnostic de chaque table qui a un dossier `pupvideos` (`pupFacts`, `PUP_HEALTH_FINDINGS`) : pack introuvable ou mal rangé, coupé par le script, option absente ou faite pour une autre borne, pack qui cacherait le DMD, journal de VPX qui ne l'a pas vu chargé | À vérifier : une ligne par table, avec la cause, et « réparé de lui-même avant la prochaine partie » quand le front-end s'en charge (`PUP_PLAY_REPAIRS`) ; OK : tous prêts ; rien sans aucun pack | « Ouvrir le diagnostic de la table », où la réparation se fait en un geste |
| Médias | Le plan de « Trouver les médias manquants » sur l'index de VPinMediaDB déjà gardé, sans réseau | À vérifier : VPinMediaDB a des médias pour des tables reconnues avec certitude, ou n'a jamais été consulté ; OK sinon. Jamais bloquant : les médias sont facultatifs | Médias manquants |
| Écrans | La configuration retenue contre les écrans branchés (`scoreConfiguration`, `chooseConfiguration`) | Bloquant : aucune configuration, aucun de ses écrans branché, ou playfield introuvable ; À vérifier : un écran manque, une autre configuration correspondrait mieux, ou « VPX confond deux écrans » : deux rôles sur deux écrans du même nom, que VPX 10.8.1 ne distingue pas (`homonymousRoles`, il ouvre les deux fenêtres sur le premier ; les vidéos PuP faites pour l'un se cachent derrière l'autre), « recalé à chaque partie » (voir plus bas), ou « pas le playfield » quand le playfield en est | Configuration de la borne |
| Boutons de la borne | Les joysticks branchés, lus par la bibliothèque SDL de VPX, contre le relevé de la borne (`buttonsHealthFacts`) | À vérifier : deux cartes identiques (même GUID SDL) dont viennent des boutons, le lanceur ou l'accéléromètre (voir [Boutons de la borne](boutons-de-la-borne.md#boutons-de-la-borne)) ; OK : les joysticks lus, ou les boutons du clavier sans joystick | Commandes de la borne |
| DMD réel | Les DMD réels reconnus à l'USB, la sonde du PIN2DMD et le serveur du DMD (`hardwareDmdLines`) ; rien sans DMD réel | À vérifier : pilote manquant ou refusé, PIN2DMD qui ne donne pas son nom ou un nom que VPX ne connaît pas (avec le nom lu), serveur du DMD qui ne trouve pas l'afficheur (avec la cause trouvée), pont USB-série qui n'a pas répondu comme un ZeDMD ; OK : « DMD réel prêt » (voir [DMD réel](plugins-de-vpx-backglass-pup-et-dmd.md#plugins-de-vpx--backglass-pup-et-dmd)) | DMD réel |
| LED et retours (DOF) | Les contrôleurs reconnus à l'USB et le dossier que lit le plugin DOF de VPX (`dofLines`) ; rien sans contrôleur ni configuration | À vérifier : un point de l'écran DOF, dont des LED adressables du configtool sans Cabinet.xml (avec le port série probable de leur contrôleur) et la configuration d'un ancien DOF trouvée sur les disques ; OK : « DOF prêt » (voir [LED et retours (DOF)](led-et-retours-dof.md#led-et-retours-dof)) | LED et retours (DOF) |
| Visual Pinball X | La version active, contre celle du manifeste de l'installeur (sans réseau) | Bloquant : VPX absent ; À vérifier : une version plus récente est connue, ou des fichiers de VPX remplacés hors de Cyber Pinball (un autre VPX copié par-dessus), nommés avec leur version (« VPX 10.8.1-5436 : un fichier modifié hors de Cyber Pinball ») | Installer VPX (l'ancienne version reste à côté) ; « Remettre les fichiers d'origine », repris dans l'archive vérifiée de VPX sans toucher au reste du dossier (voir [Installation et organisation des fichiers](installation-et-organisation-des-fichiers.md#installation-et-organisation-des-fichiers)) ; Réglages de VPX si tout va bien |

**Tables qui rament ou saccadent.**
Chaque partie est mesurée (voir « Cadence de chaque partie » dans [Lancement d'une partie](lancement-d-une-partie.md#lancement-dune-partie)) et rangée dans `<données>\logs\cadence-parties.json`.
Le diagnostic lit la dernière partie jugée de chaque table (`slowTableFinding`, [slowtable.ts](../../packages/core/src/slowtable.ts)) : si elle a ramé, constat « La table rame sur cette borne » ; si elle a seulement saccadé, « La table saccade sur cette borne » (`slowTable`).
Son détail donne les chiffres de cette partie : « À la dernière partie (date), VPX a tenu … images par seconde pour … visées. », le pire moment (pire fenêtre de 10 s) quand il est plus bas, et le nombre d'arrêts de l'image d'au moins un dixième de seconde avec le plus long.
Quand la partie a tenu exactement la fréquence d'un autre écran plus lent que le playfield (un fronton à 60 Hz pour un playfield à 120 Hz), la table n'y est pour rien : VPX 10.8.1 cale toute la partie sur l'écran le plus lent.
Le constat devient alors « Partie limitée à … images par seconde par l'écran « … » », nomme cet écran et conseille de choisir sa fréquence la plus haute dans les paramètres d'affichage de Windows (`vpxcadence.ts`).
Un autre programme de borne ouvert pendant cette partie (PinUP Popper, PinUP Player, dmdext, serveur B2S) y est rappelé : « PinUP Popper était ouvert pendant la partie : il peut prendre le processeur, le disque ou le DMD réel par moments », avec le conseil de le fermer ou de le retirer du démarrage de Windows (voir [Cohabitation](cohabitation-avec-un-autre-front-end-de-borne.md#cohabitation-avec-un-autre-front-end-de-borne)).
Le constat compte « À vérifier » dans la ligne « Tables » et paraît dans le diagnostic de la table, donc sur sa fiche (« Diagnostiquer et réparer ») ; il disparaît dès qu'une partie tient la cadence, la dernière faisant foi, et le détail le rappelle.
Il n'a pas de correction : la cause (PC, réglages de VPX, PuP-Pack, table) reste à chercher, et le journal de VPX de cette partie, joint à chaque rapport, garde l'heure de chaque à-coup.

**Volume de la ROM bas.**
Un volume de la ROM bas réglé hors de Cyber Pinball (un autre front-end, la porte du monnayeur avant lui) compte « À vérifier » dans la ligne « Tables » (constat `lowRomVolume`), avec « Monter le volume de la ROM » dans le diagnostic de la table ; un volume d'usine bas n'y figure pas, puisqu'il est monté seul avant la partie (voir [Volume de la ROM](son.md#volume-de-la-rom)).

**Rapide à l'ouverture.**
Le relevé tourne en tâche de fond et cède la main dans le front-end entre deux tables : il ne lance jamais VPX, ne télécharge rien, et prend quelques secondes pour 200 tables.
La page s'ouvre aussitôt sur le dernier relevé, gardé d'un lancement à l'autre dans `<données>\cache\sante.json`, puis le refait (« Vérifié il y a 2 min · nouvelle vérification en cours… ») ; le dernier bilan reste affiché tant que le nouveau n'est pas prêt.
Un relevé a aussi lieu 15 secondes après le démarrage, puis toutes les 30 minutes (jamais pendant une partie), et « Vérifier maintenant » le relance.
La vérification des tables se fait à part de ce qui reçoit les touches : les boutons répondent sans à-coups dans les premières dizaines de secondes après le lancement.
Si un blocage les retarde quand même, le journal dit quelle tâche tournait et, pendant la première minute, quel code occupait Cyber Pinball.

**Aucune fenêtre au-dessus de VPX.**
Au lancement d'une partie, `closeTopmostWindows` ([frontend.ts](../../app/src/frontend.ts)) ferme toute fenêtre de Cyber Pinball « toujours au premier plan » (seule « Récupérer » l'est) : elle passerait devant les fenêtres où le plugin PUP dessine.
[pupvisible.test.ts](../../packages/core/src/test/pupvisible.test.ts) refuse toute autre fenêtre au premier plan.

**Fenêtres de VPX ramenées sur leur écran.**
VPX 10.8.1 ne reconnaît un écran que par son nom (`Window::GetDisplayConfig`) et prend le premier qui le porte.
Sur le poste de développement « Poste à 3 écrans », le fronton et le DMD sont deux PL2294H : VPX ouvrait « Visual Pinball Backglass » et « Visual Pinball Score View » sur le même écran (`vpinball.log` : « Window #1 » et « Window #2 » « on display PL2294H »), où elles se superposaient, et les vidéos PuP faites pour le DMD se cachaient.
Aucun réglage de `VPinballX.ini` ne l'évite : en fenêtré, `WndX` et `WndY` sont relatifs à l'écran choisi et doivent y tenir.
Pendant la partie, la boucle qui relit la pile des fenêtres toutes les 2 s (`watchOccupied`, [frontend.ts](../../app/src/frontend.ts)) ramène donc chaque fenêtre annexe de VPX sur l'écran de son rôle.
Elle reconnaît la fenêtre à son titre (`VPX_ANCILLARY_WINDOWS` : Backglass, Score View, Topper) et la déplace à la même taille, à la même place dans l'écran, sans l'activer ni changer son rang dans la pile (`moveWindow`, `SetWindowPos` avec `SWP_NOACTIVATE`, `SWP_NOZORDER` et `SWP_ASYNCWINDOWPOS`).
Cela ne se fait qu'avec une version de VPX qui repère les écrans par leur seul nom (format `name` du profil) et pour les rôles dont un autre écran branché porte le même nom (`confusableRoles` : l'écran d'un autre rôle, ou un écran inutilisé du même modèle).
Une fenêtre déjà sur son écran n'est jamais touchée : ce qu'on règle dans le menu de VPX reste.
Ces fenêtres annexes sont écrites fenêtrées à la taille de leur écran, jamais en plein écran (`vpxSettingsFor`, paramètre `confused`) : SDL ne garde qu'une fenêtre plein écran par écran et réduit la précédente quand une autre y passe (`SDL_UpdateFullscreenMode`, `SDL_MinimizeWindow`).
En plein écran sur le même PL2294H, le fronton restait réduit toute la partie, et une fenêtre réduite n'est jamais ramenée : le PuP-Pack ne se voyait plus sur le fronton dès qu'il occupait aussi le DMD (The Matrix, City Hunter).
Une fenêtre annexe de VPX réduite pendant une partie est signalée dans le journal du front-end (« [avertissement] Partie : « Visual Pinball Backglass » est réduite par Windows… », `minimizedVpxWindows`).
Une fenêtre que VPX remet ailleurs plus de trois fois est laissée où il la met, et le journal du front-end le dit.
La fenêtre du playfield, celle du rendu, n'est jamais déplacée : quand le playfield est l'un des rôles confondus, la santé de la borne le dit.
Code pur : `vpxWindowMoves` ([vpxwindows.ts](../../packages/core/src/vpxwindows.ts)), fixé par [vpxplacement.test.ts](../../packages/core/src/test/vpxplacement.test.ts) ; le journal du front-end note chaque fenêtre ramenée (« Partie : « Visual Pinball Score View » ramenée sur l'écran du rôle dmd… »).

**Pastille.**
Un point Bloquant au dernier relevé met la pastille rouge sur « Santé de la borne », sur les rubriques Santé et sauvegardes et Ma borne, et sur la roue dentée ; le détail de l'entrée dit combien de points sont bloquants ou à vérifier.

Code : les lignes et leurs états dans [packages/core/src/health.ts](../../packages/core/src/health.ts), le relevé, le cache et la page dans `app/src/health.ts`, le rendu dans `app/renderer/library.js` (`renderHealth`).
[health.test.ts](../../packages/core/src/test/health.test.ts) fixe chaque état de chaque contrôle et que **chaque ligne mène à un écran réel** : une entrée du menu système rangée dans l'arbre et fournie par l'application, le diagnostic d'une table, la liste des tables à revoir ou l'installation de VPX.

**ZeDMD qui ne répond pas à VPX.**
Si « ZeDMD : oui » est choisi mais que le ZeDMD ne répond toujours pas à VPX, la borne le dit (écran DMD réel, Santé, rapport) et nomme la cause fréquente : un firmware ancien (4.x) que VPX ne comprend plus.
Quand un port série ne répond pas comme un ZeDMD, le message ajoute que le firmware est peut-être trop ancien et dit quoi faire : mettre à jour le firmware, puis choisir « ZeDMD : oui ».

**Moins de faux avertissements.**
Les petits volumes presque vides ne sont plus signalés comme presque pleins, et les marges de fréquence de l'EDID ne déclenchent plus un conseil de changement de câble.
Un lecteur sans carte ni disque ne déclenche pas l'alerte de disque presque plein.

**Barre des tâches.**
Plus de VPX figé quelques secondes en pleine partie quand Windows réaffiche sans cesse la barre des tâches (Copilot, menu Démarrer ou notification au premier plan) : Cyber Pinball ne la remasque plus en rafale, il la laisse un moment, et le journal dit quel programme avait le premier plan.
Ces rafales faisaient aussi sortir le fronton du plein écran, comme si les écrans étaient redétectés.

### Onglet « Performances »

La page a un onglet « Performances » : les tables qui ont ramé à leur dernière partie, avec la cause mesurée pendant la partie (l'antivirus de Windows ou un autre antivirus, cité par son nom ; le script de la table ; le décodage d'une vidéo ; le pilote de la carte graphique ; un écran plus lent), puis l'exclusion Defender, le mode d'alimentation, la fréquence des écrans, la carte graphique et la mémoire.
Aux flippers, remonter le bilan mène aux onglets (« Vue d'ensemble », « Performances ») et descendre mène aux actions.
Les onglets restent accrochés en haut de l'écran pendant que la liste défile, et s'affichent même quand elle est vide, comme sur les autres écrans à onglets (« Joueurs en ligne »…).
Chaque ligne mène à sa solution : pour Defender, Cyber Pinball pose l'exclusion lui-même ; pour un autre antivirus, il affiche la marche à suivre et le chemin de VPX à copier, seulement pour celui que la mesure désigne ; pour le mode d'alimentation ou la fréquence d'un écran, il ouvre la bonne page de Windows avec les étapes ; pour une table, c'est son diagnostic.
Defender est mis en cause d'après la mesure de la partie (au moins 3 à-coups, plus de la moitié dans l'analyse de Defender) : « L'antivirus de Windows ralentit cette table », sur la fiche de la table et dans Santé.
Cyber Pinball n'interroge jamais Windows sur les antivirus installés.
Au retour sur la roue après une partie touchée (jamais pendant la partie), il propose d'exclure VPX de l'analyse de Defender : Oui, Plus tard (la proposition revient après 3 parties touchées) ou Ne plus proposer.
L'exclusion se pose en une seule autorisation de Windows, sur le chemin complet de VPX, après avoir dit ce qu'elle change : Defender n'analyse plus les scripts des tables.
La partie suivante confirme que l'exclusion marche, ou le dit et propose de la retirer ; un changement de version de VPX remplace l'ancienne exclusion en une autorisation.
« Retirer l'exclusion » est dans Santé, et le désinstalleur la retire.
Dès que VPX est installé, la vue d'ensemble et l'onglet « Performances » montrent la ligne « VPX n'est pas exclu de l'analyse de Defender », qui ouvre l'écran pour poser ou retirer l'exclusion, même sans partie ralentie ; tant que rien n'est mesuré, elle est neutre, sans pastille.
Avec un autre antivirus, la fiche explique sans rien poser.
Au premier lancement, une phrase prévient que certaines tables peuvent ramer à cause de l'antivirus et que Cyber Pinball le mesurera ; aucune exclusion n'est posée à l'installation.
Les textes que le script d'une table compile pendant la partie sont aussi compilés une seule fois dans plus de cas (*Hellboy*, *Daredevil* : `ExecuteGlobal` d'une variable, y compris dans une Class, `Execute` d'un texte ou d'une expression simple, `Eval` d'un nom d'élément bâti), sur la copie du script seulement ; une partie dont les à-coups viennent de l'antivirus note au journal les compilations qui restent, avec leur forme et leur ligne.

### Fréquences et arrêts de rendu

Le playfield sous sa fréquence possible reste à vérifier ; un écran annexe sous sa fréquence possible est seulement informatif s'il ne change pas la bille.
Un écran annexe plus lent peut brider un ancien VPX 10.8.1 ; le VPX corrigé de Cyber Pinball donne à chacun sa fréquence indépendante.
Les arrêts dus au script ou à l'antivirus ne sont pas assimilés à ce bridage ; le rapport situe aussi le fil de rendu pendant les pauses (pilote graphique, vidéo, textures).
Le journal mesure la fluidité de la roue : images lentes, plus longue image et rythme de l'écran.

### Statistiques d'usage

Cyber Pinball compte, sans te nommer et sans aucun identifiant (ni numéro d'installation, ni nom de profil, ni nom de PC, ni chemin), comment les bornes servent : le nombre de lancements, de parties, de profils actifs, les rubriques et menus ouverts, la version et, pour une installation neuve, la semaine d'installation.
Le pays est déduit par le service ; ton adresse IP n'est pas gardée.
Les chiffres de base partent peu après le lancement, puis toutes les 3 minutes tant que Cyber Pinball tourne : un simple signal « une borne est en ligne », additionné par minute et par pays, qui ne relie jamais deux signaux à une même borne.
Une partie de moins de 30 secondes n'est comptée ni comme partie, ni comme joueur, ni comme table.
Quatre options, actives par défaut, se coupent une à une dans Menu système > Ma borne > Santé et sauvegardes > Statistiques d'usage : les tables jouées et leur durée, les mises à jour et les plantages de VPX, le matériel (nombre d'écrans, borne ou bureau, casque, carte graphique, version de Windows) et les fonctions utilisées ; le détail de chaque option dit ce qui part.
Une option coupée n'est plus comptée ni envoyée, et ce qu'elle avait déjà compté est effacé.
Sans connexion, ou si le service refuse l'envoi, rien n'est affiché : les jours attendent dans un petit fichier local (45 jours au plus) et partent plus tard.
Seule l'application installée envoie ; une borne lancée depuis les sources ou en essai n'envoie rien.
Les bornes qui existaient déjà voient une annonce une seule fois, à la roue au repos (8 secondes sans entrée), jamais en pleine saisie ; une nouvelle installation la lit dans le résumé de l'assistant.

### Pare-feu et écran en panne

Le pare-feu de Windows a sa ligne, juste après l'exclusion de Defender : elle dit si Cyber Pinball est autorisé et si la réparation automatique est en place, et mène à l'autorisation.
Un écran du front-end resté noir ou figé après un plantage du moteur graphique de Cyber Pinball (souvent juste après une partie) se remet tout seul : il est rechargé, sans redémarrer le PC.
Seul l'écran en panne est touché, jamais pendant l'ouverture ni pendant une partie ; le DMD ne reste plus noir pendant l'écran d'accueil, PRESS START se redessine aussitôt.
Si le front-end se fige plusieurs fois de suite hors partie, le journal dit ce qui l'occupait.
