[English](../manual/other-vpx-versions.md) · Français · [Sommaire du manuel](../manuel.md)

## Autres versions de VPX

Une table peut se jouer avec un VPX déjà installé sur le PC (10.9, 10.7…), par exemple une table reprise d'une autre installation qui tourne mieux avec lui.
Cyber Pinball n'installe jamais celui du joueur : c'est son installation, avec ses propres réglages, et VPinMAME et B2S Server, dont ces versions ont besoin, sont inscrits dans le registre de Windows.
Deux cas ne passent plus par l'installation d'un autre PC (0.2.5) :
- **VPX 10.8.0 et autres 10.8.x** : une table reprise d'une autre installation (PinUP Popper…) qui y était jouée avec un VPX 10.8.0 se joue avec le VPX 10.8.1 de Cyber Pinball, avec toutes ses fonctions, qui lit les mêmes tables ; avec le VPX 10.8.0 de l'autre installation, certaines tables quittaient dès l'appui sur Start.
  Tes tables déjà installées avec un autre VPX 10.8.x repassent d'elles-mêmes sur celui de Cyber Pinball au démarrage, et ce VPX quitte la liste.
  Les tables écrites pour VPX 10.8.0 qui changent le numéro d'une bille marchent aussi avec le VPX de Cyber Pinball (série 13).
- **VPX 10.7 et 10.6** : une table jouée avec un tel VPX d'une autre installation se joue avec une copie de cette série, installée et gérée par Cyber Pinball (dans le dossier des émulateurs), de même architecture (32 ou 64 bits) que l'ancien VPX : plus jamais le VPX d'une autre installation.
  La copie est installée avec la table (« Jouée avec VPX 10.7.4 » dans le plan d'installation) ; ses scripts sont complétés avec ceux de l'ancienne installation.
  Les réglages de son et d'écran de VPX 10, rangés dans un registre commun à tous les VPX 10 du PC, ne sont empruntés que le temps de la partie, puis rendus tels qu'ils étaient, même après un arrêt brutal (au démarrage suivant) : une autre installation de Visual Pinball n'est pas dérangée.
  Si les bruits mécaniques de tes tables ont disparu dans un autre front-end depuis la version du 29 novembre, rechoisis une fois tes sorties son dans les préférences audio de ce VPX : ce qui y a été modifié ne peut pas être deviné.
  Les entrées 10.7 et 10.6 déjà ajoutées, et les tables qui les avaient choisies, passent une seule fois sur la copie gérée, avec les records et options de leur `VPReg.stg`.
  Le diagnostic dit quand VPinMAME ou B2S Server n'est pas inscrit dans Windows pour l'architecture de la copie.
  Le son de ces versions est recalé avant chaque partie (voir [Son](son.md#sortie-par-défaut-de-windows-pendant-une-partie)).
Un VPX d'une autre série (10.9…) reste proposé dans la liste.
Les records et options restés dans l'autre installation (mémoire de la ROM, valeurs de la table) sont repris une seule fois au premier démarrage, quand ils sont plus récents que ceux de Cyber Pinball ; ton ancienne sauvegarde est gardée à côté en `.avant-reprise`.
Une partie jouée avec un autre VPX dit dans le journal ce qui l'a finie (Exit, arrêt, échec, code de sortie de VPX), utile pour un rapport.
Tant qu'aucun autre VPX n'est ajouté, rien de ce qui suit n'apparaît, ni dans la fiche d'une table, ni dans le plan d'installation, sauf l'avertissement d'une table enregistrée par un VPX plus récent (plus bas).

**La liste.**
Menu système > « Ma borne » > « Émulateurs » > « VPX » > « Autres versions de VPX » ; son détail nomme les VPX ajoutés, sinon « Aucune : toutes les tables sont jouées avec le VPX de Cyber Pinball ».
À l'ouverture, Cyber Pinball cherche les VPX des autres installations du PC (dossier de VPX seul, émulateurs de PinUP Popper) et propose chacun d'un Start (« Ajouter VPX 10.8.0 », « Trouvé sur ce PC : … ») ; une version déjà dans la liste n'est pas reproposée.
« Ajouter un autre VPX… » le fait choisir par son exécutable, dans le sélecteur de fichiers.
Seul un `VPinballX*.exe` de VPX 10 est accepté, reconnu à sa version de fichier (`checkOtherVpx`) ; la version que Cyber Pinball utilise déjà est refusée, ses tables n'y perdant que les fonctions de Cyber Pinball.
Un VPX est nommé par ses trois premiers nombres (« VPX 10.8.0 »), sauf une préversion 10.9, numérotée 10.8.1 mais qui lit les tables de la 10.9 : elle garde sa révision (« VPX 10.8.1.6012 », `vpxVersionName`), pour ne pas la confondre avec la 10.8.1.
Start sur un VPX ajouté le retire, après une confirmation qui dit combien de tables l'ont choisi : elles reviennent au VPX de Cyber Pinball et le retrouveront s'il est ajouté de nouveau ; rien n'est effacé du PC.
La liste est gardée dans `<données>\autres-vpx.json`.

**VPX d’essai (développement).**
Sur une machine qui a sa clé développeur, signée par la clé de publication de Cyber Pinball et liée à cette machine, la rubrique VPX a aussi « VPX d’essai » : la prochaine version de VPX, installée à côté de celle de Cyber Pinball, sans réinstaller ni toucher aux réglages de VPX 10.8.1 (elle a ses propres `VPinballX.ini`).
Changer de version redémarre Cyber Pinball ; les tables, les médias et les ROM restent partagés, et les scores faits avec la version d'essai restent sur la borne.
Ailleurs, l'entrée n'existe pas, même en lançant Cyber Pinball depuis ses sources : la clé ne se fabrique pas et ne se recopie pas sur un autre PC ([packages/core/src/devkey.ts](../../packages/core/src/devkey.ts), `app/src/vpx-essai.ts`).

**Le choix d'une table.**
Dans la fiche, « Gérer la table… » a alors la ligne « Jouée avec VPX 10.8.1 de Cyber Pinball » (ou « Jouée avec VPX 10.8.0 »), après « Réglages de cette table » ; Start ouvre « VPX de cette table », le curseur sur le choix actuel.
Le choix vaut pour cette version seule, même quand plusieurs versions de la table partagent le dossier.
Le choix est écrit dans le `.info` de la table (`CyberPinball.vpx`), où il suit la table ; un choix dont le VPX n'est plus dans la liste ne compte plus.
Le plan d'installation d'une table a la même ligne, et « Changer le VPX ».
Une table reprise d'une autre installation garde le VPX qui la jouait : Cyber Pinball retrouve l'exécutable avec lequel cette installation la lançait (dans PinUP Popper, l'émulateur de la table et son exécutable de remplacement, `ALTEXE`), et le plan d'installation reprend ce VPX s'il est dans la liste (même fichier, sinon même version).
En mode invité, la porte `sheet.vpx` est fermée.

**La partie.**
Cyber Pinball n'est alors que le lanceur : l'exécutable choisi avec `-Play` et la table, sans `-Ini`, donc avec les réglages de ce VPX (écrans, fronton, DMD, VPinMAME, B2S Server, PinUP Player), puis le retour au front-end.
Il n'écrit jamais dans le dossier de cet autre VPX et ne prépare rien de ce qu'il fait pour son propre VPX 10.8.1 en mode plugins : ni `VPinballX.ini` de la borne, ni plugins, ni position du DMD, ni volume de la ROM, ni vidéos du DMD réduites.
Restent réservés au VPX de Cyber Pinball : la réalité virtuelle, le réglage de l'affichage en partie, les parties entre amis, la Vision 3D, les réglages de VPX de Cyber Pinball (écrans, DMD réel, boutons) et la préparation des PuP-Packs (PinUP Player lit le pack tel que l'installation du joueur l'a réglé).
La fiche le dit (« Pas de réalité virtuelle, réglage de l'affichage en partie… pour ces tables. »), et « Régler l'affichage en partie » n'y paraît pas.
Une partie entre amis sur une telle table est refusée avant le lancement (« Partie entre amis impossible avec VPX 10.8.0 »), comme un exécutable déplacé ou désinstallé (« VPX 10.8.0 introuvable »), avec le chemin pour revenir au VPX de Cyber Pinball.
Le journal note chaque partie (« Partie (…) avec un autre VPX : VPX 10.8.0, …, ses propres réglages. »).
Un VPX 10.8.0 se lance sans la fenêtre de l'éditeur, et la partie se quitte avec le bouton Quitter de la borne, même si ce VPX utilise d'autres boutons.

**Table enregistrée par un VPX plus récent.**
Chaque table garde la version du format du VPX qui l'a enregistrée (`readVpxFileVersion`) ; un VPX plus ancien affiche une fenêtre d'erreur et la charge mal.
C'est le cas d'une table enregistrée par une préversion 10.9 (révision 5963 et suivantes) et jouée par le VPX 10.8.1 de Cyber Pinball (`packages/core/src/vpx-format.ts`).
Cyber Pinball compare ce format à celui que lit le VPX qui jouerait la table, le sien ou celui choisi dans « Jouée avec » (`tableTooNew`).
- **Le Diagnostic et la Santé de la borne** la signalent (« Table enregistrée par VPX 10.9 ») ; si un autre VPX assez récent est dans la liste, la correction « La jouer avec VPX 10.8.1.6012 » le choisit pour elle.
- **Le plan d'installation** le dit en orange (« VPX 10.8.1 de Cyber Pinball ne sait pas ouvrir une table enregistrée par VPX 10.9 : la partie échouerait. »), et choisit d'office le premier VPX de la liste qui sait l'ouvrir, le plus récent d'abord ; « Changer le VPX » reste possible.
- **La partie** est refusée avant de lancer VPX : « VPX 10.8.1 de Cyber Pinball ne peut pas ouvrir cette table », « Elle a été enregistrée par VPX 10.9, plus récent. », puis ce qu'il faut faire, et Start ou Exit revient au front-end ; le journal dit « Partie (…) refusée : enregistrée par VPX 10.9, plus récent que … ».
- **Ce qu'il faut faire** : quand un VPX de la liste sait l'ouvrir, « VPX 10.8.1.6012 sait la jouer : Gérer la table, puis « Jouée avec », pour le choisir. » ; sinon, « Ajoutez un VPX 10.9 ou plus récent (Menu système > Ma borne > Émulateurs > VPX > Autres versions de VPX), puis choisissez-le dans Gérer la table, « Jouée avec ». ».
- **Le script** d'une telle table est lu directement dans le `.vpx`, sans lancer un VPX qui ne sait pas l'ouvrir et resterait bloqué sur sa fenêtre d'erreur (`app/src/vbs.ts`).

Code : [packages/core/src/autres-vpx.ts](../../packages/core/src/autres-vpx.ts) (liste, choix d'une table, vérification de l'exécutable, reprise d'une autre installation, table trop récente), [packages/core/src/vpx-format.ts](../../packages/core/src/vpx-format.ts) (format lu par chaque version), [app/src/autres-vpx-menu.ts](../../app/src/autres-vpx-menu.ts) (écrans) ; tests `autres-vpx.test.ts` et `vpx-format.test.ts`.

### Bêta officielle de VPX 10.9

Dans Menu système > Ma borne, l'entrée VPX permet d'essayer la bêta officielle de VPX 10.9.0 : le VPX de Cyber Pinball reste celui par défaut et tu y reviens quand tu veux.
La bêta se télécharge depuis Cyber Pinball (environ 120 Mo) avec ses réglages de VPX à part ; la reprise de tes réglages se propose au moment où tu choisis la bêta (la première fois, elle part d'une copie sans rien demander), et un bouton les recopie ensuite.
Elle garde ses propres réglages de table et ses propres scores locaux, que le retour au VPX de Cyber Pinball retrouve comme avant ; les scores faits avec elle ne sont pas publiés.
L'image du menu n'y est pas encore disponible sur un DMD réel ; VPX continue de le piloter en partie.

### Copie des VPX installés

Cyber Pinball garde une copie inchangée de chaque VPX qu'il installe et la prend quand l'adresse officielle ne répond plus (les auteurs de VPX ont retiré de leur page la 10.8.1-5436 et la bêta 10.9.0-7267) ; l'empreinte du fichier est toujours vérifiée.
