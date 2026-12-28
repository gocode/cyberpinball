// Nouveautés (Menu système > Aide et infos > Nouveautés, app/src/news-menu.ts) : les grandes nouveautés de Cyber
// Pinball, choisies à la main, jamais tirées du CHANGELOG (17/11/2026). Une chronologie : la plus
// récente en haut, la date dite une seule fois pour les nouveautés du même jour ; chaque ligne a son
// détail et son petit aperçu (une image, toujours : la liste doit rester vivante, 21/11/2026) ;
// Start l'agrandit (grand aperçu, texte entier) et
// « Essayer » mène à la fonction.
//
// Règles de choix (docs/manuel, rubrique « Nouveautés ») : une ligne par vraie capacité nouvelle,
// jamais une correction, un gain de vitesse ou un réglage ; une fonction améliorée sur plusieurs
// versions n'a qu'une ligne, à la date de son arrivée ; la date est celle de la version finale ;
// chaque ligne mène à sa fonction (`reach`). On n'en ajoute pas à chaque version : seulement quand
// une fonction le mérite. news.test.ts vérifie la forme (traductions, aperçus, cibles, ordre).
//
// Lu ou non : <données>\nouveautes.json garde les nouveautés déjà vues. Une borne qui n'a pas encore
// ce fichier (installation neuve, ou mise à jour depuis une version qui ne l'avait pas) voit comme
// nouvelles celles de la dernière date seulement : la pastille rouge l'invite à regarder dès la
// première installation (choix du 17/11/2026), sans marquer « Nouveau » toute la chronologie.

import * as fs from 'node:fs';
import { writeFileAtomic } from './atomicwrite';
import { language, t } from './i18n';
import { REACTIONS, isReaction, type Reaction } from './reactions';
import type { SystemEntryId } from './systemmenu';

export const NEWS_FILE = 'nouveautes.json';

/** Où « Essayer » mène : une entrée du menu système, une porte de la Communauté, l'écran de l'Arène, « Mon niveau », le Juke-box, une partie de la fiche de la table choisie. */
export type NewsReach =
  | { kind: 'system'; id: SystemEntryId }
  | { kind: 'community'; door: 'home' | 'instant' | 'groups' | 'daily' }
  | { kind: 'arena' }
  | { kind: 'level' }
  | { kind: 'jukebox' }
  /** La grille des Applications. */
  | { kind: 'applications' }
  /** La grille des Jeux. */
  | { kind: 'games' }
  /** L'écran « Tables de Pinball FX Midnight » (Menu système › Tables › Ajouter une table). */
  | { kind: 'midnight' }
  /** La roue, et un tirage de la table surprise tout de suite. */
  | { kind: 'surprise' }
  /** L'écran d'attente du Catalogue des créateurs, avant son ouverture (app/src/catalogue-attente.ts). */
  | { kind: 'catalogue' }
  | { kind: 'sheet'; part: 'credits' | 'scores' | 'rules' | 'pov' | 'colors' | 'machine' | 'together' };

export interface NewsItem {
  /** Identité stable : l'état lu, le nom de l'aperçu (app/renderer/nouveautes/<id>-<langue>.webp). */
  readonly id: string;
  /** Date de la version finale qui l'a apportée (AAAA-MM-JJ). */
  readonly date: string;
  readonly version: string;
  readonly title: string;
  /** La ligne de la chronologie : une phrase, le bénéfice d'abord. */
  readonly detail: string;
  /** Le texte entier, lu une fois la nouveauté agrandie. */
  readonly more: readonly string[];
  /** Où la trouver, en clair (« Communauté › Parties en direct »). */
  readonly where: string;
  readonly reach: NewsReach;
  /** Fonction encore en essai : badge « BÊTA ». */
  readonly beta?: boolean;
  /** Fonction annoncée, pas encore ouverte à tous : badge « PRÉ-OUVERTURE » ; « Essayer » mène à son écran d'attente. */
  readonly preOpening?: boolean;
  /**
   * Chaque nouveauté a son aperçu (app/renderer/nouveautes/<id>-fr.webp et -en.webp, faits par la
   * démonstration interne des aperçus) : un écran de la fonction ou, à défaut, une illustration.
   * Exception rare, à justifier ici : pourquoi aucune image n'est possible (news.test.ts l'exige).
   */
  readonly noPreview?: string;
}

/** Les nouveautés, la plus récente d'abord. */
export const NEWS: readonly NewsItem[] = [
  {
    // Cyber Pup, le lecteur de PuP-Packs des tables Future Pinball (22/12/2026, packages/cyberpup,
    // app/src/cyberpup-launch.ts). Date à poser au jour de la version finale.
    id: 'cyberpup',
    beta: true,
    date: '2026-12-22',
    version: '0.3.1',
    get title() { return t('Cyber Pup : les PuP-Packs de Future Pinball sans PinUP (essai)'); },
    get detail() { return t('Les PuP-Packs des tables Future Pinball se jouent sans PinUP Player, ou quand le tien est trop ancien.'); },
    get more() {
      return [
        t('Cyber Pup se lance avec la table : les vidéos et la musique du pack passent au fronton, au DMD et au topper, comme le pack les a prévues. Si PinUP Player est installé et convient, c’est lui qui joue le pack.'),
        t('Les bruits mécaniques du pack (flippers, bille) passent au plateau quand ton son y est séparé, et la bille reste aussi fluide qu’avant.'),
      ];
    },
    get where() { return t('Écran des tables › une table Future Pinball avec son PuP-Pack'); },
    reach: { kind: 'system', id: 'wheel' },
  },

  {
    // Le Mixeur des sorties : le volume de chaque sortie audio de la borne, posé dans Windows (22/12/2026, app/src/mixeur-sorties-menu.ts).
    // Date à poser au jour de la version finale.
    id: 'mixeur-sorties',
    date: '2026-12-22',
    version: '0.3.1',
    get title() { return t('Mixeur des sorties : le volume de chaque sortie audio, au même endroit'); },
    get detail() { return t('Une barre par sortie audio, comme une table de mixage : elle règle en direct le volume de Windows.'); },
    get more() {
      return [
        t('Cyber Pinball pose ces volumes à son ouverture et rend ceux de Windows à sa fermeture ; si un arrêt brutal l’interrompt, ils sont rendus à la sortie suivante.'),
        t('Les boutons Volume et le mode nuit baissent ou montent toutes les sorties ensemble, en gardant les écarts du mixeur ; « Écouter » joue trois bips sur la seule sortie, et « Test en direct » une démonstration mixte pendant que tu bouges les barres.'),
      ];
    },
    get where() { return t('Menu système › Médias › Médias, son et attente › Mixeur des sorties'); },
    reach: { kind: 'system', id: 'menu-media' },
  },

  {
    // VPMU, le second moteur des Stern SPIKE 2 : les tables converties se lancent (22/12/2026,
    // app/src/vpmu-partie.ts). Date à poser au jour de la version finale.
    id: 'vpmu',
    beta: true,
    date: '2026-12-22',
    version: '0.3.1',
    get title() { return t('VPMU : les Stern SPIKE 2 dans VPX (essai)'); },
    get detail() { return t('Une table convertie pour VPMU se lance depuis la roue : la machine Stern tourne dans Visual Pinball lui-même.'); },
    get more() {
      return [
        t('Une table convertie pour VPMU se joue avec le VPX d’essai 10.9 et la ROM de la machine. Avant la partie, la machine est réglée d’avance : langue, Free Play, volume.'),
        t('L’écran LCD s’affiche sur le DMD, les LED (DOF) et le score suivent, et le son se règle avec les autres sources de la table. C’est un essai : tout ne marche pas forcément en partie.'),
      ];
    },
    get where() { return t('Menu système › Ma borne › Émulateurs › VPMU'); },
    reach: { kind: 'system', id: 'vpmu' },
  },

  {
    // Les réglages d'un PuP-Pack par mode de jeu et la version de la VR (19/12/2026, packages/core/src/modeconfig.ts).
    // Date à poser au jour de la version finale.
    id: 'config-par-mode',
    date: '2026-12-19',
    version: '0.3.1',
    get title() { return t('Jouer en VR ou sur les écrans, sans rien reconfigurer'); },
    get detail() { return t('Chaque PuP-Pack garde ses réglages pour la VR et pour les écrans, remis au lancement.'); },
    get more() {
      return [t('Sur la fiche, « Autres façons de jouer » passe de la VR aux écrans et retour. Dans « Options du PuP-Pack », choisis l’option de chaque mode ; aucune vidéo n’est copiée. Dans « Versions », une version peut devenir celle de la VR.')];
    },
    get where() { return t('Fiche de la table › Autres façons de jouer'); },
    reach: { kind: 'sheet', part: 'machine' },
    noPreview: 'Aperçu à faire par la démonstration interne des aperçus (nouveautes-apercus.ps1) avec une table à PuP-Pack ; non faisable hors écran dans la session qui a écrit le code.', // i18n-ignore : raison technique, jamais affichée
  },

  {
    // Les réglages rapides de la roue, ouverts par les deux MagnaSave appuyés ensemble (19/12/2026,
    // app/src/wheel-quick.ts). Date à poser au jour de la version finale.
    id: 'roue-reglages-rapides',
    date: '2026-12-19',
    version: '0.3.1',
    get title() { return t('Les réglages de la roue, sans quitter la roue'); },
    get detail() { return t('Deux boutons appuyés ensemble ouvrent les réglages de la roue et du son ; chaque changement se voit aussitôt.'); },
    get more() {
      return [
        t('Sur la roue, appuie brièvement sur les deux MagnaSave en même temps (Crédit et Start sur une borne sans MagnaSave) : présentation, scores, ordre des tables, logos animés, volumes des vidéos, de la musique et du lancement se règlent aux flippers et à Valider.'),
        t('La roue reste visible derrière le panneau et change tout de suite ; un volume s’entend aussitôt, celui du lancement par un court extrait du son de la table. Retour ou le même geste le referme.'),
      ];
    },
    get where() { return t('Écran des tables › les deux MagnaSave ensemble'); },
    reach: { kind: 'system', id: 'wheel' },
  },

  {
    // La ligue, saison d'essai de 4 semaines (16/12/2026). Date à poser au jour de la version finale.
    id: 'ligue',
    beta: true,
    date: '2026-12-16',
    version: '0.3.0',
    get title() { return t('La ligue : trois tables par semaine, un seul classement'); },
    get detail() { return t('Chaque semaine, mêmes tables et même version pour tous : un point par joueur battu, un pour avoir joué.'); },
    get more() {
      return [
        t('Trois tables par semaine, dont des connues et des découvertes. Ta borne te dit si ta version ou ton nombre de billes ne convient pas, et tes deux meilleures parties comptent.'),
        t('La saison d’essai dure quatre semaines, dans une seule division : inscris-toi, puis joue comme d’habitude.'),
      ];
    },
    get where() { return t('Arène › Ligue'); },
    reach: { kind: 'arena' },
  },

  {
    // Le logo de la table sur la matrice de LED de la backboard, et des ambiances en 2D (16/12/2026).
    id: 'led-backboard-logo',
    date: '2026-12-16',
    version: '0.3.0',
    get title() { return t('Le logo de ta table sur la backboard'); },
    get detail() { return t('Ta matrice de LED derrière le plateau affiche le logo de la table choisie, ou son titre qui défile.'); },
    get more() {
      return [
        t('À la roue, une matrice de LED (32 x 8, 32 x 16, 96 x 16…) devient un petit écran : le logo de la table choisie, réduit à ses LED, ou son titre qui défile quand l’image ne se lit pas. Quand plus personne ne touche à la borne, l’ambiance revient.'),
        t('Les ambiances des LED jouent aussi en vraie 2D sur une matrice. En partie, rien ne change : les LED restent à DOF.'),
      ];
    },
    get where() { return t('Menu système › Ma borne › DMD et LED › LED et retours (DOF) › Animations des LED'); },
    reach: { kind: 'system', id: 'dof' },
  },
  {
    // Les scores de l'Arène revus (13/12/2026).
    id: 'scores-arene',
    date: '2026-12-10',
    version: '0.3.0',
    get title() { return t('Tes scores : où tu en es, et quoi viser'); },
    get detail() { return t('Tes tables côte à côte, et pour chacune le joueur juste devant toi et l’écart à combler.'); },
    get more() {
      return [
        t('L’onglet Scores de l’Arène montre tes tables d’un coup, la place la plus facile à prendre d’abord. Valider ouvre le classement autour de toi ; les flippers montent et descendent rang par rang.'),
        t('Le classement réunit les versions d’un même jeu : « autre version » le signale, et un filtre revient à la tienne.'),
      ];
    },
    get where() { return t('Arène › Scores'); },
    reach: { kind: 'arena' },
  },
  {
    // Jouer à plusieurs sur la même borne (13/12/2026).
    id: 'jouer-a-plusieurs',
    date: '2026-12-10',
    version: '0.3.0',
    get title() { return t('Jouer à plusieurs sur la borne'); },
    get detail() { return t('Deux à quatre joueurs sur une partie : chacun garde son score et son XP.'); },
    get more() {
      return [
        t('Sur la fiche d’une table VPX, « Jouer à plusieurs » : choisis les joueurs, puis joue : les joueurs sont inscrits pour toi et se relaient bille par bille.'),
        t('Pendant la partie, le fronton et le DMD disent à qui le tour, ce qu’il reste à rattraper et le face-à-face.'),
        t('Parti avec « Jouer » et deux appuis sur Start ? « Qui a joué ? » s’affiche après la partie, et le bilan se corrige.'),
      ];
    },
    get where() { return t('Fiche d’une table › Jouer à plusieurs'); },
    reach: { kind: 'sheet', part: 'together' },
  },
  {
    // UnSpike, les Stern SPIKE 2 (12/12/2026) : « Lunettes 3D » (0.2.3) sort de la liste pour la garder
    // à 24.
    id: 'unspike',
    beta: true,
    date: '2026-12-10',
    version: '0.3.0',
    get title() { return t('UnSpike : les Stern SPIKE 2 (essai)'); },
    get detail() { return t('Avec UnSpike, ta table joue avec le programme et l’écran d’une Stern SPIKE 2.'); },
    get more() {
      return [
        t('Sur la fiche d’une table compatible, « Jouer avec UnSpike (SPIKE 2) » installe UnSpike, puis te fait prendre la carte SD chez Stern.'),
        t('Une copie de la table apparaît à côté de la tienne, qui ne change pas. C’est un essai : tout ne marche pas forcément en partie.'),
      ];
    },
    get where() { return t('Fiche d’une table compatible › Jouer avec UnSpike (SPIKE 2)'); },
    reach: { kind: 'games' },
  },
  {
    // Les profils de la borne, allumés pour tous (11/12/2026) : « L’Arène » (0.2.3) sort de la liste pour la
    // garder à 24. Date commune aux nouveautés de la 0.2.7, à poser au jour de la version finale.
    id: 'profils',
    date: '2026-12-10',
    version: '0.3.0',
    get title() { return t('Chacun son profil sur la borne'); },
    get detail() { return t('À plusieurs sur la même borne : chacun garde ses scores, ses favoris et son niveau.'); },
    get more() {
      return [
        t('Tout ce que tu as déjà (scores, niveau, favoris, compte en ligne, amis) est dans le profil principal : rien à refaire. Seul à jouer, tu retrouves ta borne comme avant.'),
        t('Ajoute un adulte ou un enfant : « Qui joue ? » s’affiche alors au démarrage, et le tableau des scores montre « La famille ». Un adulte peut avoir son code PIN ; pour un enfant, tu choisis les tables.'),
        t('Un profil ajouté peut aussi avoir sa propre identité en ligne.'),
      ];
    },
    get where() { return t('Menu système › Communauté › Profils de la borne'); },
    reach: { kind: 'system', id: 'profils-borne' },
  },
  {
    // Le Catalogue des créateurs, annoncé en pré-ouverture (10/12/2026) : « Les tables du jour » (0.2.3)
    // sort de la liste pour la garder à 24.
    id: 'catalogue-createurs',
    preOpening: true,
    date: '2026-12-10',
    version: '0.3.0',
    get title() { return t('Le Catalogue des créateurs'); },
    get detail() { return t('Les créateurs y publieront eux-mêmes leurs tables, PuP-Packs et médias, prêts à installer en un geste.'); },
    get more() {
      return [
        t('Les premiers créateurs s’installent en ce moment. Chaque création arrive avec le nom de son auteur et ses aperçus ; chaque fichier est vérifié avant d’être installé.'),
        t('Une table déjà sur ta borne pourra recevoir le fronton ou le PuP-Pack de son auteur, sur la bonne version.'),
        t('Le Catalogue n’est pas encore ouvert : demande à être prévenu le jour de l’ouverture. Tu es créateur ? Demande ton accès.'),
      ];
    },
    get where() { return t('Nouveautés › Le Catalogue des créateurs'); },
    reach: { kind: 'catalogue' },
  },
  {
    // Jeux de Feraswheel (10/12/2026) : « Un échange avec l'équipe » (0.2.3) sort de la liste pour la garder à 24.
    id: 'feraswheel',
    date: '2026-12-10',
    version: '0.3.0',
    get title() { return t('Six jeux de Feraswheel à la roue'); },
    get detail() { return t('Des jeux gratuits d’itch.io, pensés pour une borne : ils se jouent avec ses boutons.'); },
    get more() {
      return [
        t('VP Precision Driving, VP Fallin Ballin, VP Stack Tower, VP Bakers Drop, VP Flappy Bird et Shifting Lanes. Cyber Pinball ne les héberge pas : il les télécharge chez leur auteur, sans compte, et vérifie le fichier.'),
        t('Touches et écran sont réglés pour toi. « Avant de jouer » te prévient que Windows peut afficher son écran de protection au premier lancement, et ce qu’il faut y choisir.'),
        t('Exit maintenu quitte le jeu et ramène la roue.'),
      ];
    },
    get where() { return t('Sur la roue : le médaillon Jeux › Ajouter un jeu'); },
    reach: { kind: 'games' },
  },
  {
    // Archives tout-en-un, écran « Contenu de l'archive » (10/12/2026) : « Le Menu système, plus court »
    // (0.2.2) sort de la liste pour la garder à 24.
    id: 'archives-completes',
    beta: true,
    date: '2026-12-10',
    version: '0.3.0',
    get title() { return t('Une archive complète, rangée pour toi'); },
    get detail() { return t('Une archive complète s’installe d’un coup : chaque élément a déjà sa place, et tu peux la changer.'); },
    get more() {
      return [
        t('Table, PuP-Pack et ses variantes d’écrans, backglasses, musique, UltraDMD, images : chaque élément s’affiche avec son aperçu et l’endroit où il ira.'),
        t('Choisis une ligne pour changer sa destination ou l’ignorer, puis « Valider ». Le bon backglass et les images en vrac sont rangés d’après ta borne, leur nom et leur forme.'),
        t('Un PuP-Pack mal rangé par une installation précédente est remis à sa place par le diagnostic, sans rien perdre.'),
      ];
    },
    get where() { return t('Menu système › Tables › Ajouter une table'); },
    reach: { kind: 'system', id: 'add-table' },
  },
  {
    // Émulateurs, MAME d'abord (10/12/2026) : « Le son de la borne se règle presque seul » (0.2.2) sort de la liste
    // pour la garder à 24.
    id: 'emulateurs',
    beta: true,
    date: '2026-12-10',
    version: '0.3.0',
    get title() { return t('Les jeux d’arcade sur la borne'); },
    get detail() { return t('Ajoute MAME depuis Jeux : tes jeux d’arcade se jouent avec les boutons de la borne.'); },
    get more() {
      return [
        t('« Ajouter un émulateur » installe MAME depuis sa source officielle, vérifié, ou reprend celui que ton poste a déjà. Tes jeux viennent d’un dossier à toi ou du navigateur intégré : Cyber Pinball n’en fournit aucun.'),
        t('L’orientation du jeu choisit l’écran : vertical sur le playfield, horizontal au fronton. Les boutons de la borne sont les touches du jeu ; un jeu qui veut un joystick l’affiche et reste lançable.'),
        t('Exit maintenu quitte le jeu et ramène la roue.'),
      ];
    },
    get where() { return t('Sur la roue : le médaillon Jeux › Ajouter un émulateur'); },
    reach: { kind: 'games' },
  },
  {
    // Règles de la table pendant la partie (06/12/2026).
    id: 'regles-en-partie',
    beta: true,
    date: '2026-12-07',
    version: '0.2.6',
    get title() { return t('Les règles en pleine partie'); },
    get detail() { return t('Un bouton met la partie en pause et affiche les règles de la table, sur le backglass ou le plateau.'); },
    get more() {
      return [
        t('Trois accès : le bouton avancé « Afficher les règles », la ligne « Règles du jeu » du menu en partie, ou le bouton Crédit maintenu une seconde (un crédit est ajouté à la table au passage).'),
        t('Les flippers posent la page sur le plateau ou sur le backglass, les MagnaSave la tournent, Start ou Exit reprennent la partie.'),
        t('Pas encore dans le casque VR, où le bouton « Afficher les règles » garde la page de VPX.'),
      ];
    },
    get where() { return t('Pendant une partie : menu en partie › Règles du jeu'); },
    reach: { kind: 'sheet', part: 'rules' },
  },
  {
    // Réglages de la ROM (06/12/2026) : « Reprendre tes tables sans les dupliquer » (0.2.1) sort de la
    // liste pour la garder à 24.
    id: 'reglages-rom',
    beta: true,
    date: '2026-12-07',
    version: '0.2.6',
    get title() { return t('Les réglages de la machine, table par table'); },
    get detail() { return t('Billes, tilt, extra balls, langue : les réglages de la ROM se changent depuis la fiche, sans menu de service.'); },
    get more() {
      return [
        t('L’onglet « Machine » sert les tables Williams WPC et Stern SAM dont la ROM est assez documentée.'),
        t('La ROM n’est jamais modifiée : sa mémoire d’origine est gardée avant ton premier changement, et tu peux y revenir.'),
      ];
    },
    get where() { return t('Fiche d’une table › Gérer la table… › Réglages de cette table'); },
    reach: { kind: 'sheet', part: 'machine' },
  },
  {
    // Mises à jour des tables (05/12/2026) : « Autres versions de VPX » (0.2.0) sort de la liste pour
    // la garder à 24.
    id: 'mises-a-jour-tables',
    beta: true,
    date: '2026-12-07',
    version: '0.2.6',
    get title() { return t('Tes tables à jour'); },
    get detail() { return t('Une pastille signale les tables dont une nouvelle version est sortie chez VPS, sans rien télécharger.'); },
    get more() {
      return [
        t('Chaque table est reconnue une fois, d’après son auteur et sa version ; ensuite, la base VPS n’est relue qu’au plus deux fois par jour.'),
        t('La pastille mène de l’engrenage à « Tables › Mises à jour des tables » ; elle se voit aussi dans « Toutes les tables », sur la fiche et en partie.'),
        t('Une fois la liste vue, la pastille s’éteint, même sans rien installer ; seule une version plus récente la rallume. Rien n’est téléchargé sans toi.'),
      ];
    },
    get where() { return t('Menu système › Tables › Mises à jour des tables'); },
    reach: { kind: 'system', id: 'table-updates' },
  },
  {
    // Colorisation du DMD (05/12/2026) : « La Communauté dans ton téléphone » (0.2.0) sort de la liste
    // pour la garder à 24.
    id: 'colorisation-dmd',
    beta: true,
    date: '2026-12-07',
    version: '0.2.6',
    get title() { return t('Ton DMD en couleurs'); },
    get detail() { return t('Des tables passent en couleurs : la colorisation Serum ou PIN2DMD se cherche depuis leur fiche.'); },
    get more() {
      return [
        t('« Gérer la table… › Parties du jeu › Colorisation du DMD » propose les fichiers de la base des tables, ceux que tu as déjà téléchargés et les résultats de VPForums et VPUniverse.'),
        t('Les formats Serum (.cRZ) et PIN2DMD (.pal et .vni, ou .pac) sont joués. Une colorisation vaut pour une ROM précise, et toutes les tables n’en ont pas.'),
      ];
    },
    get where() { return t('Fiche d’une table › Gérer la table… › Parties du jeu'); },
    reach: { kind: 'sheet', part: 'colors' },
  },
  {
    // Jeux (04/12/2026) : « Ton compte te suit » (0.2.0) sort de la liste pour la garder à 24.
    id: 'jeux',
    beta: true,
    date: '2026-12-07',
    version: '0.2.6',
    get title() { return t('Des jeux sur la borne'); },
    get detail() { return t('Une entrée Jeux dans la roue : des jeux gratuits et les tiens, joués avec les boutons de la borne.'); },
    get more() {
      return [
        t('Le médaillon Jeux ouvre la grille au fronton et la fiche du jeu au playfield : les flippers choisissent, Valider joue, Valider tenu ou un MagnaSave libre ouvre ses réglages.'),
        t('« Ajouter un jeu » propose des jeux gratuits, pris chez leur auteur et vérifiés, ou le programme d’un jeu déjà installé sur la borne.'),
        t('En jeu, tes boutons de navigation parcourent ses menus et reviennent en arrière ; Exit maintenu 1 s le ferme.'),
      ];
    },
    get where() { return t('Sur la roue : le médaillon Jeux'); },
    reach: { kind: 'games' },
  },
  {
    // Onglet « Performances » de la Santé de la borne (29/11/2026) ; « Ta configuration DOF reprise » (0.2.0) sort
    // de la liste pour la garder à 24. Date à poser au jour de la version finale.
    id: 'onglet-performances',
    date: '2026-11-29',
    version: '0.2.5',
    get title() { return t('Ce qui fait ramer ta borne'); },
    get detail() { return t('Les tables qui ont ramé, la cause mesurée pendant la partie et la solution, réunies dans un onglet.'); },
    get more() {
      return [
        t('Après chaque partie, Cyber Pinball note si la table a ramé et ce qui tenait l’image : un antivirus, le script de la table, le décodage d’une vidéo, le pilote de la carte graphique ou un écran plus lent.'),
        t('Chaque ligne mène à sa solution : exclure VPX de l’analyse de Defender, la marche à suivre d’un autre antivirus avec le chemin de VPX à copier, le diagnostic de la table, ou la bonne page de Windows pour le mode d’alimentation et la fréquence des écrans.'),
      ];
    },
    get where() { return t('Menu système › Ma borne › Santé et sauvegardes › Santé de la borne › Performances'); },
    reach: { kind: 'system', id: 'health' },
  },
  {
    // Contrôle parental (28/11/2026), contribution d'un joueur sur GitHub ; « Niveaux » (0.1.14) sort
    // de la liste pour la garder à 24. Date à poser au jour de la version finale.
    id: 'controle-parental',
    beta: true,
    date: '2026-11-28',
    version: '0.2.5',
    get title() { return t('Contrôle parental'); },
    get detail() { return t('Un code PIN protège les collections et les tables de ton choix : les autres restent à portée des enfants.'); },
    get more() {
      return [
        t('Active-le dans Menu système › Ma borne › Contrôle parental : choisis un code à quatre chiffres, puis les collections ou les tables à protéger. Sur la borne, les flippers font défiler le chiffre, Valider le confirme.'),
        t('Une table protégée reste verrouillée partout (Favoris, recherche, Table surprise, défilement au repos). Un code correct l’ouvre le temps que tu choisis, sans jamais interrompre une partie.'),
        t('Développé par Emeric (lechable472-cloud), merci à lui.'),
      ];
    },
    get where() { return t('Menu système › Ma borne › Contrôle parental'); },
    reach: { kind: 'system', id: 'parental' },
  },
  {
    // Pinball FX Midnight (27/11/2026), contribution d'un joueur sur GitHub ; « Parties en direct »
    // (0.1.14) sort de la liste pour la garder à 24. Date à poser au jour de la version finale.
    id: 'pinballfx-midnight',
    beta: true,
    date: '2026-11-28',
    version: '0.2.4',
    get title() { return t('Pinball FX Midnight sur la roue'); },
    get detail() { return t('Les tables de Pinball FX Midnight, autre jeu de Zen Studios, lancées depuis la roue, de 1 à 4 joueurs.'); },
    get more() {
      return [
        t('Pinball FX Midnight (anciennement Pinball M) est un jeu à part de Pinball FX, avec ses propres tables (Chucky, Dead by Daylight, The Thing…). Il vient de Steam, qui gère l’accès aux tables.'),
        t('Cyber Pinball retrouve le jeu, même dans une bibliothèque Steam secondaire. Après Jouer sur la fiche d’une table, choisis 1 à 4 joueurs ; c’est aussi le cas pour Pinball FX.'),
        t('Développé par Emeric (lechable472-cloud), merci à lui.'),
      ];
    },
    get where() { return t('Menu système › Tables › Ajouter une table › Tables de Pinball FX Midnight'); },
    reach: { kind: 'midnight' },
  },
  {
    // Applications (26/11/2026) : « Pinball FX sur la roue » (0.1.13) sort de la liste pour la garder
    // à 24. Date à poser au jour de la version finale.
    id: 'applications',
    date: '2026-11-28',
    version: '0.2.4',
    get title() { return t('Applications'); },
    get detail() { return t('Netflix, YouTube, Spotify ou ton serveur de la maison, en plein écran sur la borne.'); },
    get more() {
      return [
        t('Le médaillon suit le Juke-box. Valider ouvre la grille au fronton, avec la fiche de l’application au playfield ; les flippers choisissent, Valider ouvre, Valider tenu ou un MagnaSave ouvre ses réglages.'),
        t('Le site s’ouvre en plein écran dans Microsoft Edge et ton compte y reste connecté. Les boutons de la borne le pilotent, ton téléphone sert de pavé tactile et de clavier, Exit tenu le ferme.'),
      ];
    },
    get where() { return t('Sur la roue : le médaillon Applications'); },
    reach: { kind: 'applications' },
    beta: true,
  },
  {
    // Table surprise (26/11/2026), contribution d'un joueur sur GitHub ; « Retours et propositions »
    // (0.1.13) sort de la liste pour la garder à 24. Date à poser au jour de la version finale.
    id: 'table-surprise',
    date: '2026-11-28',
    version: '0.2.4',
    get title() { return t('Table surprise'); },
    get detail() { return t('Tiens les deux flippers sur la roue : une table de la collection est tirée au hasard.'); },
    get more() {
      return [
        t('Sur la roue, tiens les deux flippers une seconde et demie : les logos des tables défilent comme à la loterie, puis l’une d’elles est tirée. Relâche les deux flippers et la partie démarre ; Retour ou un MagnaSave annule.'),
        t('Le tirage se fait dans la collection affichée. Une table s’en écarte dans Gérer la table > Table surprise ; une collection s’écarte du tirage de « Toutes les tables » dans Collections.'),
        t('Développé par Emeric (lechable472-cloud), merci à lui.'),
      ];
    },
    get where() { return t('Sur la roue : les deux flippers tenus'); },
    reach: { kind: 'surprise' },
  },
  {
    // Animations des LED hors partie (25/11/2026) : « Groupes » (0.1.14) sort de la liste pour la garder
    // à 24. Date à poser au jour de la version finale.
    id: 'animations-led',
    date: '2026-11-28',
    version: '0.2.4',
    get title() { return t('Animations des LED'); },
    get detail() { return t('Tes LED adressables s’animent aux couleurs de la table choisie, et se taisent quand une partie démarre.'); },
    get more() {
      return [
        t('Dans les écrans de la borne et à la roue, tes bandes de LED adressables montrent une ambiance douce, aux couleurs de la table choisie. Chaque changement de table lance un balayage dans le sens du défilement, et l’ouverture d’une fiche une pulsation.'),
        t('Style, luminosité maximale, vitesse, couleurs, extinction après inactivité : tout se règle. Dès qu’une partie se prépare, les LED sont rendues à DOF.'),
      ];
    },
    get where() { return t('Menu système › Ma borne › DMD et LED › LED et retours (DOF) › Animations des LED'); },
    reach: { kind: 'system', id: 'dof' },
  },
  {
    // Recherche dans le Menu système (24/11/2026) ; « La Communauté » (0.1.11) sort de la liste pour
    // la garder à 24. Date à poser au jour de la version finale.
    id: 'recherche-menu',
    date: '2026-11-28',
    version: '0.2.4',
    get title() { return t('Rechercher dans le Menu système'); },
    get detail() { return t('Tape une lettre dans le Menu système : les réglages qui correspondent s’affichent aussitôt.'); },
    get more() {
      return [
        t('Le nom d’un réglage, d’une rubrique ou un mot-clé (« logo », « volume », « kinect ») : les résultats suivent chaque lettre, au clavier à l’écran, sur un vrai clavier ou au téléphone.'),
        t('Un résultat ouvre son écran, le curseur posé sur le réglage ; Retour revient à la liste.'),
      ];
    },
    get where() { return t('Menu système › Aide et infos › Rechercher'); },
    reach: { kind: 'system', id: 'search' },
  },
  {
    // Mode débogage (23/11/2026) : les mesures de tous les écrans en direct, par-dessus l'un d'eux. « Les crédits de vos tables » (0.1.11)
    // sort de la liste pour la garder à 24. Date à poser au jour de la version finale.
    id: 'mode-debogage',
    date: '2026-11-28',
    version: '0.2.4',
    get title() { return t('Le mode débogage'); },
    get detail() { return t('Les mesures de tous tes écrans en direct : cadence, chargements, processeur, mémoire.'); },
    get more() {
      return [
        t('Allume-le dans Santé et sauvegardes : une ligne ou un panneau paraît sur l’écran de ton choix, le backglass par défaut, même pendant une partie, sans prendre la main à VPX.'),
        t('Tu vois la cadence de chaque écran et de VPX, les à-coups et leur cause probable, les temps de chargement, le processeur et la mémoire. Les mesures des 10 dernières minutes peuvent partir avec ton rapport.'),
      ];
    },
    get where() { return t('Menu système › Ma borne › Santé et sauvegardes › Mode débogage'); },
    reach: { kind: 'system', id: 'debug-mode' },
  },
  {
    // Cadrage des tables choisi sur une image (23/11/2026) ; « Le Juke-box » (0.1.9) sort de la liste pour la garder
    // à 24. Date à poser au jour de la version finale.
    id: 'cadrage-des-tables',
    date: '2026-11-28',
    version: '0.2.4',
    get title() { return t('Le cadrage des tables, choisi sur ta table'); },
    get detail() { return t('Choisis comment les tables remplissent l’écran, en voyant ta propre table rendue par VPX.'); },
    get more() {
      return [
        t('Plein écran avec l’apron rogné, table entière avec des bandes, ou table élargie : chaque cadrage est montré sur une de tes tables, rendue par VPX sans rien afficher sur la borne.'),
        t('Chaque table peut aussi avoir le sien : un autre style, le POV fourni ou celui de la communauté, et un retour arrière. Les tables reprises d’une autre installation gardent le cadrage qu’elles avaient.'),
      ];
    },
    get where() { return t('Menu système › Ma borne › Émulateurs › VPX › Cadrage des tables'); },
    reach: { kind: 'system', id: 'vpx-framing' },
    beta: true,
  },
  {
    id: 'point-de-vue',
    date: '2026-11-22',
    version: '0.2.3',
    get title() { return t('Le point de vue de chaque table'); },
    get detail() { return t('Garde le cadrage de la borne, utilise le POV fourni avec la table ou importe le tien, table par table.'); },
    get more() {
      return [
        t('Dans « Gérer la table… › Point de vue », choisis le cadrage de la borne ou le POV de cette table. Tu peux aussi importer un fichier .pov ou le .ini d’un POV pour VPX 10.8, depuis Téléchargements, une clé USB ou un disque.'),
        t('Le POV importé est rangé avec la table et appliqué à elle seule. Une vue qui mettrait la table de travers sur la borne est refusée, avec la raison.'),
      ];
    },
    get where() { return t('Fiche d’une table › Gérer la table… › Point de vue'); },
    reach: { kind: 'sheet', part: 'pov' },
    beta: true,
  },
  {
    id: 'vpx-corrige',
    date: '2026-11-22',
    version: '0.2.3',
    get title() { return t('Le VPX corrigé de Cyber Pinball'); },
    get detail() { return t('Le VPX de Cyber Pinball corrige les saccades des PuP-Packs et améliore le cadrage des tables.'); },
    get more() {
      return [
        t('Cyber Pinball installe son VPX 10.8.1-5436 corrigé et son plugin PuP : un fronton plus lent ne bride plus le plateau et les grandes images animées des PuP-Packs ne bloquent plus le rendu.'),
        t('Le cadrage garde le haut du plateau visible, et le temps de rendu GPU permet au mode Auto d’adapter la qualité entre les parties. Les sources des correctifs sont publiées avec la version ; la fiche technique indique le VPX installé.'),
      ];
    },
    get where() { return t('Menu système › Aide et infos › Fiche technique'); },
    reach: { kind: 'system', id: 'tech-sheet' },
  },
  {
    // Pré-réglages de qualité de VPX (22/11/2026). Date à poser au jour de la version finale.
    id: 'prereglages-vpx',
    date: '2026-11-22',
    version: '0.2.3',
    get title() { return t('Pré-réglages de qualité'); },
    get detail() { return t('Une belle image sans régler VPX : le mode Auto choisit la qualité qui convient à ta machine.'); },
    get more() {
      return [
        t('Auto part de ta carte graphique et de ton playfield, puis s’ajuste après chaque partie d’après le temps que la carte graphique met à dessiner une image : plus beau s’il reste de la marge, plus léger si elle peine.'),
        t('Ou choisis toi-même : Performance, Équilibré, Qualité ou Ultra. Un réglage changé à la main dans Réglages de VPX passe en Personnalisé : Cyber Pinball n’y touche plus.'),
      ];
    },
    get where() { return t('Menu système › Ma borne › Émulateurs › VPX › Pré-réglages'); },
    reach: { kind: 'system', id: 'vpx-presets' },
    beta: true,
  },
  {
    // Défis asynchrones (engagement, vague 2, 22/11/2026) ; « Collections et favoris » (0.1.8) sort de la
    // liste pour la garder à 24. Date à poser au jour de la version finale.
    id: 'defis',
    date: '2026-11-22',
    version: '0.2.3',
    get title() { return t('Les défis'); },
    get detail() { return t('Défie un joueur sur une table : 48 h pour battre ton score, chacun quand il veut.'); },
    get more() {
      return [
        t('Sur la fiche d’une table, « Autres façons de jouer… › Défier un joueur… » : un ami ou un joueur classé sur la même version. Ton meilleur score est celui à battre ; essais illimités, et chacun peut encore monter le sien.'),
        t('À l’échéance, le plus haut score gagne 40 XP, puis « Revanche » d’un geste. Les défis arrivent même si tes bornes ne sont jamais allumées en même temps.'),
      ];
    },
    get where() { return t('Arène › Défis'); },
    reach: { kind: 'arena' },
  },
];

/** Ce que la borne garde : les nouveautés déjà vues. */
export interface NewsState {
  seen: string[];
}

/** La dernière date de la liste. */
export const newestNewsDate = (items: readonly NewsItem[] = NEWS): string | undefined => items.reduce<string | undefined>((a, n) => (a === undefined || n.date > a ? n.date : a), undefined);

/**
 * Lit l'état. Sans fichier (installation neuve, mise à jour depuis une version qui ne l'avait pas) :
 * tout est vu sauf la dernière date, qui garde sa pastille. Un fichier illisible repart de même.
 */
export function loadNewsState(file: string, items: readonly NewsItem[] = NEWS): { state: NewsState; fresh: boolean } {
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
    const seen = (raw as { seen?: unknown })?.seen;
    if (Array.isArray(seen)) return { state: { seen: seen.filter((s): s is string => typeof s === 'string') }, fresh: false };
  } catch {
    // Absent ou illisible : l'état de départ.
  }
  const newest = newestNewsDate(items);
  return { state: { seen: items.filter((n) => n.date !== newest).map((n) => n.id) }, fresh: true };
}

export function saveNewsState(file: string, state: NewsState): void {
  writeFileAtomic(file, JSON.stringify({ seen: [...new Set(state.seen)] }, null, 1) + '\n');
}

/** Les nouveautés pas encore vues, la plus récente d'abord. */
export const unreadNews = (state: NewsState, items: readonly NewsItem[] = NEWS): NewsItem[] => items.filter((n) => !state.seen.includes(n.id));

/** Marque ces nouveautés vues ; vrai si l'état a changé. */
export function markNewsSeen(state: NewsState, ids: readonly string[]): boolean {
  const add = ids.filter((id) => !state.seen.includes(id));
  if (!add.length) return false;
  state.seen.push(...add);
  return true;
}

// ---------------------------------------------------------------------------
// Réactions des joueurs (les sept des messages), comptées par le service des retours
// (packages/service-telephone/worker.mjs, GET et POST /api/nouveautes) : une par borne et par nouveauté.

/** Les réactions d'une nouveauté : combien de joueurs pour chacune, et la mienne. */
export interface NewsReactions {
  counts: Partial<Record<Reaction, number>>;
  mine?: Reaction;
}

/** Une réponse du service, vérifiée champ par champ : rien d'inattendu n'entre dans les écrans. */
export function parseNewsReactions(raw: unknown): Record<string, NewsReactions> {
  const all = raw && typeof raw === 'object' ? (raw as { reactions?: unknown }).reactions : undefined;
  const out: Record<string, NewsReactions> = {};
  if (!all || typeof all !== 'object') return out;
  for (const [item, value] of Object.entries(all as Record<string, unknown>)) {
    if (!/^[a-z0-9-]{2,40}$/.test(item)) continue;
    const one = parseNewsReaction(value);
    if (one) out[item] = one;
  }
  return out;
}

/** Les réactions d'une nouveauté (réponse d'un POST, ou une entrée de la liste). */
export function parseNewsReaction(raw: unknown): NewsReactions | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as { counts?: unknown; mine?: unknown };
  const counts: Partial<Record<Reaction, number>> = {};
  if (r.counts && typeof r.counts === 'object') {
    for (const kind of REACTIONS) {
      const n = (r.counts as Record<string, unknown>)[kind];
      if (typeof n === 'number' && Number.isSafeInteger(n) && n > 0) counts[kind] = n;
    }
  }
  return { counts, ...(isReaction(r.mine) ? { mine: r.mine } : {}) };
}

/** Ma réaction changée, tout de suite à l'écran (la réponse du service fait foi ensuite). */
export function withMyNewsReaction(before: NewsReactions | undefined, kind: Reaction | null): NewsReactions {
  const counts = { ...(before?.counts ?? {}) };
  const old = before?.mine;
  if (old) counts[old] = Math.max(0, (counts[old] ?? 0) - 1) || undefined;
  if (kind) counts[kind] = (counts[kind] ?? 0) + 1;
  for (const k of REACTIONS) if (!counts[k]) delete counts[k];
  return { counts, ...(kind ? { mine: kind } : {}) };
}

/**
 * Le résumé d'une ligne de la liste : les trois réactions les plus choisies (à égalité, dans l'ordre
 * des sept), le total des joueurs, et si j'ai réagi. Rien quand personne n'a réagi.
 */
export function newsReactionSummary(r: NewsReactions | undefined): { top: Reaction[]; total: number; mine: boolean } | undefined {
  if (!r) return undefined;
  const chosen = REACTIONS.filter((k) => (r.counts[k] ?? 0) > 0);
  const total = chosen.reduce((s, k) => s + r.counts[k]!, 0);
  if (!total) return undefined;
  const top = [...chosen].sort((a, b) => r.counts[b]! - r.counts[a]! || REACTIONS.indexOf(a) - REACTIONS.indexOf(b)).slice(0, 3);
  return { top, total, mine: r.mine !== undefined };
}

const locale = () => (language() === 'en' ? 'en-GB' : 'fr-FR');

/** « 17 nov. » ; « 17 Nov » en anglais. */
export function newsShortDate(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
}

/** « 17 novembre 2026 » ; « 17 November 2026 ». */
export function newsLongDate(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });
}
