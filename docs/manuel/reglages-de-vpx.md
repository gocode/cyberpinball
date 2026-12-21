[English](../manual/vpx-settings.md) · Français · [Sommaire du manuel](../manuel.md)

## Réglages de VPX

Écran des tables, touche R (ou Menu système > Ma borne > Émulateurs > VPX > « Réglages de VPX ») ; seul : `npx electron app --reglages [--table=<morceau du nom>]`, action « reglages » du lanceur.

- La liste des réglages n'est pas codée à la main : `npm run vpx-schema` lit `src/core/Settings_properties.inl` du code source de VPX au commit de la version installée (`sourceCommit` du manifeste) et écrit `packages/installer/vpx-settings/<version>.json`.
  Il y ajoute les réglages que les plugins déclarent à leur chargement, lus dans le dossier `plugins/` du même commit (`packages/core/src/vpx-plugin-settings.ts`) : `[Plugin.<id>] Enable` de chaque plugin (`plugin.cfg`), les macros `MSGPI_*_SETTING` réellement enregistrées (`RegisterSetting`), et `[Backglass|ScoreView|Topper] Priority.<moteur>` pour chaque moteur de rendu des fenêtres annexes.
  Pour 10.8.1-5436 : 1240 réglages, dont 101 de plugins.
  Chaque réglage de plugin porte le plugin qui le déclare : sans effet quand ce plugin est éteint.
  Avec `-- --ini <VPinballX.ini>`, il vérifie que chaque réglage du schéma figure dans un fichier écrit par cette version (sauf ceux des plugins que VPX n'a pas chargés) ; avec `-- --check`, il échoue si le fichier committé diffère du code source.
- Onglet « Essentiels » : une sélection traduite (`packages/core/src/vpx-essentials.ts`), dont les groupes « Backglass, PuP et DMD réel » et « Dossiers communs à toutes les tables ».
  Onglet « Avancé » : tout le schéma par section, avec les libellés et descriptions d'origine, plus les clés hors schéma (touches, options déclarées par les tables) en lecture seule ; une touche `[Input] Mapping.*` s'affiche avec le nom de l'action et de la touche.
  Les réglages qui portent le même nom ne se répètent plus sans distinction : les sept profils du DMD s'affichent « Profil 1 · Dot Tint » …
  « Profil 7 · Dot Tint », et de même les jeux de réglages d'anaglyphe, les vues Desktop / FSS / Cab et les tailles plein écran.
- Flippers : se déplacer et choisir une valeur ; Start : modifier, valider ; Exit : annuler, revenir ; Suppr : valeur par défaut ; souris et molette, avec « ‹ Retour aux sections » ou « ‹ Fermer » sous la marque.
- Les clés écrites par Cyber Pinball (fenêtres, plugins activés ou éteints, priorités des plugins sur les fenêtres affectées, `SecurityLevel` et `AskToTurnOn` qui évitent les questions de VPX en partie (voir [Lancement d'une partie](lancement-d-une-partie.md#lancement-dune-partie)), `NudgeStrength` qui garde la table immobile à l'écran (voir [Tilt](tilt.md#tilt)), DMD réel détecté, touches des boutons une fois l'étape « Boutons » faite, et sorties audio une fois l'étape « Son » faite) sont affichées sans pouvoir être modifiées, avec l'origine de leur valeur et la façon de la changer.
- Écriture : seule la ligne du réglage change (`IniDocument`), avec sauvegarde horodatée (`writeWithBackup`).
  « Valeur par défaut » laisse la clé vide, la convention de VPX.
- Par table (`openSettings({ scope: 'table', table })`) : le fichier `<table>.ini` à côté du .vpx, trouvé comme VPX le fait (nom de la table, sinon nom du dossier).
  Seules les valeurs différentes du réglage général y sont gardées, comme VPX ; un fichier vide est supprimé.
  Pour une table qui joue une ROM, le groupe « Son » des Essentiels ajoute « Volume de la ROM » après les volumes de VPX : il n'est pas dans le `.ini` mais dans la mémoire de la ROM, que Cyber Pinball écrit hors partie (`RomVolumeControl`, voir [Volume de la ROM](son.md#volume-de-la-rom)).
  L'écran ouvert seul (`--reglages --table=…`) l'a aussi.
  En bac à sable (`CYBERPINBALL_HOME`), il est écrit dans `<bac à sable>\sandbox\tables\` et jamais à côté du vrai .vpx.
- Ces réglages sont ceux du VPX de Cyber Pinball : une table jouée avec un autre VPX du PC part avec les réglages de cet autre VPX, que Cyber Pinball ne touche jamais (voir [Autres versions de VPX](autres-versions-de-vpx.md#autres-versions-de-vpx)).

### Réglages de la machine (ROM)

Dans « Réglages de cette table », l'onglet « Machine » règle la machine elle-même, sans passer par son menu de service.

- **Ce qu'il propose** : billes par partie, avertissements avant tilt, extra balls, replay, langue, jeu gratuit, puis les réglages propres au jeu, avec leur valeur et leur valeur d'usine.
  Les réglages de monnayeur, de bobines, de billetterie, d'identification, d'horloge, de volume et les tableaux de champions n'y sont pas.
- **Quelles tables** : Williams WPC et Stern SAM dont la ROM est assez documentée ; sinon l'onglet dit pourquoi.
  Pour les WPC moins documentées, quelques réglages courants seulement (billes, avertissements avant tilt, extra balls), sans valeur d'usine ; le replay et la langue en plus pour Medieval Madness, Monster Bash, The Addams Family et Twilight Zone (versions de ROM essayées).
- **Quand** : un réglage prend effet à la partie suivante.
  Une table dont la ROM n'a pas encore de mémoire se règle après sa première partie.
- **Revenir en arrière** : le fichier de la ROM n'est jamais modifié, les réglages vivent dans sa mémoire (`<rom>.nv`).
  Avant ta première modification, Cyber Pinball la copie (`<rom>.nv.cyberpinball-origine`, jamais réécrite) ; « Revenir à l'origine » et « Revenir à l'usine » reposent les réglages, tes records restent.
- **Billes par partie** : un nombre différent de 3 retire tes scores du classement en direct des parties entre amis jouées à 3 billes.
  Pour les WPC moins documentées, les parties à un autre nombre de billes que 3 sont classées à part.

### Pré-réglages de qualité (bêta)

Menu système > Ma borne > Émulateurs > VPX > « Pré-réglages » propose Auto, Léger, Performance, Équilibré, Qualité, Ultra et Personnalisé ; le choix actif porte une coche et un badge contrasté.
Après mise à jour, une borne existante reste en Personnalisé et garde ses réglages jusqu'à votre choix.
Auto part prudemment de la carte graphique et du playfield, puis ajuste la qualité entre les parties selon le temps de rendu GPU mesuré par VPX corrigé, jamais en partie.
Les profils VR, les réglages propres à une table et les configurations de borne restent indépendants.
Personnalisé retrouve les réglages conservés avant le premier pré-réglage ; changer un réglage graphique à la main désactive aussi l'adaptation automatique.
**Léger** est plus fluide que Performance, pour une carte graphique qui sature (playfield 4K, tables lourdes) : l'image est calculée à 75 % puis agrandie, et les textures sont limitées à 2048 pixels, ce qui réduit beaucoup la mémoire vidéo, au prix d'une image un peu moins nette.
En quittant Léger, ta propre limite de textures revient.
Le mode Auto peut descendre jusqu'à Léger quand la carte graphique sature encore en Performance, et remonter dès que la marge revient ; il ne démarre jamais en Léger.
Chaque table peut avoir son propre pré-réglage (Auto, Léger, Performance, Équilibré, Qualité, Ultra ou Personnalisé), sinon elle reste « Comme la borne » ; le choix se fait sur la fiche de la table, dans le menu en partie (pour la partie suivante) ou dans Menu système > Ma borne > Émulateurs > VPX > Pré-réglages > Par table.
Le réglage de la borne n'est jamais modifié pour une table : la partie se joue avec une copie des réglages de VPX, et ce que tu changes dans VPX pendant la partie est ensuite repris par la borne.
En mode Auto, chaque table apprend son propre niveau : une table lourde descend seule sans rendre les autres moins belles, et une table réglée sur un mode fixe n'est jamais mesurée.
Quand une table rame parce que la carte graphique est saturée, le diagnostic le dit avec sa charge, et propose un bouton qui passe cette table seule en mode plus léger.

### Bille

Un groupe « Bille » de l'onglet Essentiels règle le flou de mouvement, la bille toujours ronde, l'éclairage de la bille, la traînée et son intensité, décrits dans ta langue.
Tant que tu n'as rien choisi, Cyber Pinball coupe le flou de mouvement de la bille (« Disable Motion Blur ») sur toutes les bornes et dans tous les modes de qualité : la bille n'a plus de reflet tronqué.
Le VPX corrigé efface aussi le reflet que la bille faisait d'elle-même sur une borne en recadrage automatique.
