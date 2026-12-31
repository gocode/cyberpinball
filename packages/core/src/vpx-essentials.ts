// Onglet « Essentiels » de l'écran de réglages : une sélection de réglages de
// VPX, décrits par Cyber Pinball dans la langue de l'interface (accesseurs : rien
// ne se traduit au chargement du module). Le reste du schéma (libellés d'origine) est dans
// l'onglet « Avancé ». Une entrée absente du schéma d'une version est ignorée.

import { t } from './i18n';
import type { IconName } from './icons';
import type { VolumeChannel } from './playfield-volume';

export interface EssentialSetting {
  section: string;
  key: string;
  label: string;
  help: string;
  /** Énumération : un libellé par valeur, dans l'ordre du schéma. Booléen : [non, oui]. */
  values?: string[];
  unit?: string;
  /** Volume de VPX montré en pour cent à l'oreille (shownVolume), comme les lignes du son d'une table. */
  volume?: VolumeChannel;
  /** Multiplicateur d'affichage : 100 pour montrer 0.05 comme 5 %. */
  scale?: number;
  /** Fonction en phase de test : badge « BÊTA » dans l'écran des réglages. */
  beta?: boolean;
  /** Autres clés de la même section qui reçoivent la même valeur à l'enregistrement (ex. les 7 profils DMD). */
  also?: string[];
}

/** Les sept profils de DMD de VPX 10.8 : « Profile1… » à « Profile7… ». */
export const DMD_PROFILES = [1, 2, 3, 4, 5, 6, 7];

export interface EssentialGroup {
  title: string;
  /** Icône du groupe dans l'onglet « Essentiels » (registre app/renderer/icons.js). */
  icon: IconName;
  settings: EssentialSetting[];
}

export const VPX_ESSENTIALS: EssentialGroup[] = [
  {
    icon: 'eye',
    get title() {
      return t('Vue de la table et cadrage');
    },
    settings: [
      {
        section: 'Player',
        key: 'BGSet',
        get label() {
          return t('Mode d’affichage');
        },
        get help() {
          return t('Choisit le point de vue préparé par l’auteur de la table. Cyber Pinball choisit « Borne » quand le playfield est plus haut que large pour le joueur.');
        },
        get values() {
          return [t('Bureau ou écran unique'), t('Borne'), t('Plein écran unique (FSS)')];
        },
      },
      {
        section: 'Player',
        key: 'CabinetAutofitMode',
        get label() {
          return t('Cadrage automatique');
        },
        get help() {
          return t('En mode borne, VPX peut cadrer la table tout seul. « Ajuster la table » agrandit la table sans la déformer ; « Remplir l’écran » l’étire pour montrer toute sa longueur.');
        },
        get values() {
          return [t('Manuel'), t('Ajuster la table'), t('Remplir l’écran')];
        },
      },
      {
        section: 'Player',
        key: 'CabinetAutofitKeepTop',
        beta: true,
        get label() {
          return t('Garder le haut de la table');
        },
        get help() {
          return t('Avec « Ajuster la table » : la table est agrandie tant que le fond du plateau reste à l’écran, avec un peu de place pour le décor du fond. C’est le bas décoratif, sous les flippers, et le vide au-dessus de la table qui sortent de l’écran ; le reste de la largeur est comblé par un léger étirement. Sans ce réglage, VPX agrandit jusqu’à remplir la largeur, quitte à couper le fond du plateau.');
        },
        get values() {
          return [t('Non'), t('Oui')];
        },
      },
      {
        section: 'Player',
        key: 'CabinetAutofitMaxStretch',
        beta: true,
        get label() {
          return t('Étirement maximal en largeur');
        },
        get help() {
          return t('Quand le haut de la table est gardé : étirement autorisé pour remplir la largeur de l’écran. 0 % garde les proportions exactes, avec des bandes sur les côtés.');
        },
        unit: '%',
        scale: 100,
      },
      {
        section: 'Player',
        key: 'CabinetAutofitPos',
        get label() {
          return t('Hauteur des flippers à l’écran');
        },
        get help() {
          return t('Avec le cadrage automatique : position des flippers du bas, 0 % étant le bas de l’écran. Quand le haut de la table est gardé, plus les flippers sont bas, plus la table est grande.');
        },
        unit: '%',
        scale: 100,
      },
      {
        section: 'Player',
        key: 'ScreenPlayerZ',
        get label() {
          return t('Hauteur des yeux');
        },
        get help() {
          return t('Hauteur des yeux du joueur au-dessus du bas de l’écran du plateau. VPX dessine la table comme vue de là : plus bas, la perspective est plus marquée.');
        },
        unit: 'cm',
      },
      {
        section: 'Player',
        key: 'ScreenPlayerY',
        get label() {
          return t('Recul des yeux');
        },
        get help() {
          return t('Distance des yeux du joueur par rapport au bas de l’écran du plateau (négatif : devant la borne).');
        },
        unit: 'cm',
      },
      {
        section: 'Player',
        key: 'ScreenWidth',
        get label() {
          return t('Largeur de l’écran du plateau');
        },
        get help() {
          return t('Largeur réelle de l’image (le côté le plus long), lue dans l’écran ou déduite de la diagonale indiquée dans l’assistant. Sert à montrer la table à la bonne échelle.');
        },
        unit: 'cm',
      },
      {
        section: 'Player',
        key: 'ScreenHeight',
        get label() {
          return t('Hauteur de l’écran du plateau');
        },
        get help() {
          return t('Hauteur réelle de l’image (le côté le plus court), lue dans l’écran ou déduite de la diagonale indiquée dans l’assistant.');
        },
        unit: 'cm',
      },
      {
        section: 'Player',
        key: 'ScreenInclination',
        get label() {
          return t('Inclinaison de l’écran');
        },
        get help() {
          return t('0° : écran posé à plat, comme dans une borne.');
        },
        unit: '°',
      },
      {
        section: 'Player',
        key: 'LockbarWidth',
        get label() {
          return t('Largeur de la lockbar');
        },
        get help() {
          return t('Largeur de la barre avant de la borne, mesurée sur le meuble.');
        },
        unit: 'cm',
      },
      {
        section: 'Player',
        key: 'LockbarHeight',
        get label() {
          return t('Hauteur de la lockbar');
        },
        get help() {
          return t('Hauteur du dessus de la barre avant, mesurée depuis le sol.');
        },
        unit: 'cm',
      },
    ],
  },
  {
    // Les réglages de la bille de VPX (Settings_properties.inl) ; Cyber Pinball propose les deux premiers (vpx.ts, VPX_BALL_DEFAULTS).
    icon: 'ball',
    get title() {
      return t('Bille');
    },
    settings: [
      {
        section: 'Player',
        key: 'ForceMotionBlurOff',
        get label() {
          return t('Couper le flou de la bille');
        },
        get help() {
          return t('Le flou de mouvement de VPX étire l’image de la bille quand elle va vite, et le reflet dessiné dedans en sort coupé. Cyber Pinball le coupe tant que tu n’as rien choisi.');
        },
        get values() {
          return [t('Non'), t('Oui')];
        },
      },
      {
        section: 'Player',
        key: 'BallAntiStretch',
        get label() {
          return t('Bille toujours ronde');
        },
        get help() {
          return t('Compense la perspective et l’étirement du cadrage, qui allongent ou écrasent la bille selon sa place sur le plateau. Cyber Pinball l’active tant que tu n’as rien choisi, et le coupe dans le casque VR.');
        },
        get values() {
          return [t('Non'), t('Oui')];
        },
      },
      {
        section: 'Player',
        key: 'DisableLightingForBalls',
        get label() {
          return t('Bille sans éclairage ni reflets');
        },
        get help() {
          return t('Une bille unie, sans lumières ni reflets du plateau : plus facile à suivre des yeux.');
        },
        get values() {
          return [t('Non'), t('Oui')];
        },
      },
      {
        section: 'Player',
        key: 'BallTrail',
        get label() {
          return t('Traînée derrière la bille');
        },
        get help() {
          return t('Ancienne traînée de VPX, dessinée derrière la bille quand elle va vite.');
        },
        get values() {
          return [t('Non'), t('Oui')];
        },
      },
      {
        section: 'Player',
        key: 'BallTrailStrength',
        get label() {
          return t('Intensité de la traînée');
        },
        get help() {
          return t('Force de la traînée derrière la bille, de 0 à 5, si elle est activée.');
        },
      },
    ],
  },
  {
    icon: 'sound',
    get title() {
      return t('Son');
    },
    settings: [
      {
        section: 'Player',
        key: 'MusicVolume',
        get label() {
          return t('Volume de la musique et des voix');
        },
        get help() {
          return t('Musique et voix, diffusées par les haut-parleurs du fronton.');
        },
        unit: '%',
        volume: 'backglass',
      },
      {
        section: 'Player',
        key: 'SoundVolume',
        get label() {
          return t('Volume des bruits');
        },
        get help() {
          return t('Bruits mécaniques : flippers, bille, bumpers.');
        },
        unit: '%',
        volume: 'playfield',
      },
      {
        section: 'Player',
        key: 'Sound3D',
        get label() {
          return t('Haut-parleurs du plateau');
        },
        get help() {
          return t('Répartition des bruits du plateau selon les haut-parleurs installés dans la borne. Les deux dernières valeurs : tables VPX seulement.');
        },
        get values() {
          return [
            t('Deux canaux à l’avant'),
            t('Deux canaux à l’arrière'),
            t('Jusqu’à 6 canaux, arrière côté lockbar'),
            t('Jusqu’à 6 canaux, avant côté lockbar'),
            t('6 canaux, côtés et arrière côté lockbar (ancien mixage)'),
            t('6 canaux, côtés et arrière côté lockbar (nouveau mixage)'),
            // Sound3D 6 et 7 : VPX corrigé de Cyber Pinball (17-plateau-avant-arriere.patch).
            t('Deux enceintes, une de ton côté et une côté fronton (la gauche de ton côté)'),
            t('Deux enceintes, une de ton côté et une côté fronton (la droite de ton côté)'),
          ];
        },
      },
    ],
  },
  {
    icon: 'gauge',
    get title() {
      return t('Performances et synchronisation');
    },
    settings: [
      {
        section: 'Player',
        key: 'SyncMode',
        get label() {
          return t('Synchronisation de l’image');
        },
        get help() {
          return t('Synchro verticale : pas de déchirure d’image, mais plus de latence. Régulation des images : latence minimale, au risque de saccades si le PC est juste.');
        },
        get values() {
          return [t('Aucune'), t('Synchro verticale'), t('Synchro adaptative'), t('Régulation des images')];
        },
      },
      {
        section: 'Player',
        key: 'MaxFramerate',
        get label() {
          return t('Limite d’images par seconde');
        },
        get help() {
          return t('−1 : fréquence de l’écran ; 0 : sans limite ; autre valeur : plafond fixe (moins de chauffe et de bruit).');
        },
        get unit() {
          return t('i/s');
        },
      },
      {
        section: 'Player',
        key: 'MaxPrerenderedFrames',
        get label() {
          return t('Images préparées à l’avance');
        },
        get help() {
          return t('Plus de marge pour la fluidité, mais plus de latence. Garde la plus petite valeur qui reste fluide.');
        },
      },
      {
        section: 'Player',
        key: 'ShowFPS',
        get label() {
          return t('Afficher les performances');
        },
        get help() {
          return t('Affiche le nombre d’images par seconde pendant la partie.');
        },
        get values() {
          return [t('Non'), t('Images par seconde'), t('Détaillé')];
        },
      },
      {
        section: 'Player',
        key: 'AAFactor',
        get label() {
          return t('Suréchantillonnage');
        },
        get help() {
          return t('Calcule l’image en plus haute définition puis la réduit : très belle image, mais coûteux. 100 % : désactivé.');
        },
        unit: '%',
        scale: 100,
      },
      {
        section: 'Player',
        key: 'MSAASamples',
        get label() {
          return t('Anticrénelage MSAA');
        },
        get help() {
          return t('Adoucit les bords des objets, au prix de performances et de mémoire graphique.');
        },
        get values() {
          return [t('Désactivé'), t('4 échantillons'), t('6 échantillons'), t('8 échantillons')];
        },
      },
      {
        section: 'Player',
        key: 'FXAA',
        get label() {
          return t('Anticrénelage de l’image finale');
        },
        get help() {
          return t('Adoucit les bords après le rendu ; les options « qualité » sont plus belles et plus coûteuses.');
        },
        get values() {
          return [t('Désactivé'), t('FXAA rapide'), t('FXAA standard'), t('FXAA qualité'), t('NFAA rapide'), t('DLAA standard'), t('SMAA qualité'), t('FAAA qualité')];
        },
      },
      {
        section: 'Player',
        key: 'PFReflection',
        get label() {
          return t('Qualité des reflets');
        },
        get help() {
          return t('« Dynamiques » donne le meilleur résultat ; « Statiques seulement » ne coûte rien.');
        },
        get values() {
          return [t('Aucun reflet'), t('Billes seulement'), t('Statiques seulement'), t('Statiques et billes'), t('Statiques et dynamiques non synchronisés'), t('Dynamiques')];
        },
      },
      {
        section: 'Player',
        key: 'ForceBloomOff',
        get label() {
          return t('Couper le halo des lumières');
        },
        get help() {
          return t('Désactive l’effet de halo (bloom) autour des lumières vives.');
        },
        get values() {
          return [t('Non'), t('Oui')];
        },
      },
      {
        section: 'Player',
        key: 'MaxTexDimension',
        get label() {
          return t('Taille maximale des textures');
        },
        get help() {
          return t('Les images plus grandes sont réduites au chargement : utile avec une carte graphique qui a peu de mémoire.');
        },
        unit: 'px',
      },
    ],
  },
  {
    icon: 'dmd',
    title: 'DMD', // même nom dans toutes les langues
    settings: [
      {
        section: 'DMD',
        key: 'Profile2DotBrightness',
        get label() {
          return t('Luminosité des points');
        },
        get help() {
          return t('Style « plasma néon », celui des DMD orange classiques dessinés par VPX. Les autres styles sont dans Avancé, section DMD.');
        },
      },
      {
        section: 'DMD',
        key: 'Profile2DotSize',
        get label() {
          return t('Taille des points');
        },
        get help() {
          return t('Taille relative de chaque point du DMD (style plasma néon).');
        },
        unit: '%',
        scale: 100,
      },
      {
        section: 'DMD',
        key: 'Profile2DotSharpness',
        get label() {
          return t('Netteté des points');
        },
        get help() {
          return t('De points ronds et doux (0 %) à des carrés nets (100 %).');
        },
        unit: '%',
        scale: 100,
      },
      {
        section: 'DMD',
        key: 'Profile2DiffuseGlow',
        get label() {
          return t('Lueur diffuse');
        },
        get help() {
          return t('Lueur entre les points, comme la lumière qui se diffuse sur la vitre.');
        },
      },
      {
        section: 'DMD',
        key: 'Profile2DotTint',
        get label() {
          return t('Couleur des points allumés');
        },
        get help() {
          return t('Couleur au format RRVVBB, à saisir au clavier.');
        },
      },
      {
        section: 'DMD',
        key: 'Profile2UnlitDotColor',
        // Écrite dans les 7 profils : un DMD en couleur n'est pas toujours dessiné par le style 2.
        also: DMD_PROFILES.filter((n) => n !== 2).map((n) => `Profile${n}UnlitDotColor`),
        get label() {
          return t('Couleur des points éteints');
        },
        get help() {
          return t('Couleur au format RRVVBB, à saisir au clavier, pour tous les styles de DMD. VPX met un gris (404040) qui dessine une grille claire sur les DMD en couleur : 141414, presque noir, la fait disparaître.');
        },
      },
    ],
  },
  {
    // Réglages déclarés par les plugins B2S, PUP et DMDUtil : sans effet quand le plugin est éteint.
    icon: 'pup',
    get title() {
      return t('Backglass, PuP et DMD réel');
    },
    settings: [
      {
        section: 'Plugin.B2S',
        key: 'ShowGrill',
        get label() {
          return t('Grille du backglass');
        },
        get help() {
          return t('La grille est la bande du bas d’un .directb2s, sous l’illustration. Masquée, l’illustration remplit tout l’écran du backglass.');
        },
        get values() {
          return [t('Masquée'), t('Affichée')];
        },
      },
      {
        section: 'Plugin.B2S',
        key: 'ScoreViewDMDOverlay',
        get label() {
          return t('DMD dans le cadre du FullDMD');
        },
        get help() {
          return t('Quand le .directb2s fournit une image pour l’écran DMD (FullDMD), dessine le DMD du jeu par-dessus. Cyber Pinball l’active quand la borne a un écran DMD.');
        },
        get values() {
          return [t('Non'), t('Oui')];
        },
      },
      {
        section: 'Plugin.B2S',
        key: 'ScoreViewDMDAutoPos',
        get label() {
          return t('Repérer le cadre du FullDMD');
        },
        get help() {
          return t('Cherche dans l’image FullDMD la zone sombre où placer le DMD. Sinon, la position et la taille se règlent dans l’onglet Avancé (section Plugin.B2S).');
        },
        get values() {
          return [t('Non'), t('Oui')];
        },
      },
      {
        section: 'Plugin.B2S',
        key: 'BackglassDMDOverlay',
        get label() {
          return t('DMD incrusté dans le backglass');
        },
        get help() {
          return t('Dessine le DMD du jeu dans l’illustration du backglass, pour une borne sans écran DMD dont le .directb2s prévoit sa place.');
        },
        get values() {
          return [t('Non'), t('Oui')];
        },
      },
      {
        section: 'Plugin.B2S',
        key: 'BackglassDMDAutoPos',
        get label() {
          return t('Repérer la place du DMD incrusté');
        },
        get help() {
          return t('Cherche dans l’illustration du backglass la zone sombre où placer le DMD.');
        },
        get values() {
          return [t('Non'), t('Oui')];
        },
      },
      {
        section: 'Plugin.PUP',
        key: 'MainVol',
        get label() {
          return t('Volume des packs PuP');
        },
        get help() {
          return t('Volume des vidéos et des sons des packs PuP, par rapport au reste du fronton.');
        },
        unit: '%',
        scale: 100,
      },
      {
        section: 'Plugin.DMDUtil',
        key: 'ZeDMDBrightness',
        get label() {
          return t('Luminosité du ZeDMD');
        },
        get help() {
          return t('−1 garde la luminosité enregistrée dans le ZeDMD.');
        },
      },
    ],
  },
  {
    // Réglages de [Controller] lus par les scripts qui utilisent controller.vbs (Settings_properties.inl) :
    // le son de la table, la borne (DOF), ou les deux. Défaut de VPX : les deux.
    icon: 'pulse',
    get title() {
      return t('Retours de la borne (DOF)');
    },
    settings: [
      {
        section: 'Plugin.DOF',
        key: 'Enable',
        get label() {
          return t('Retours de la borne (DOF)');
        },
        get help() {
          return t('Le plugin DOF de VPX pilote les contrôleurs de la borne (LED, LED adressables, solénoïdes, vibreur) d’après la configuration faite sur configtool.vpuniverse.com. Cyber Pinball l’allume dès qu’un contrôleur est branché ou configuré. Seules les tables à ROM PinMAME en profitent.');
        },
        get values() {
          return [t('Éteint'), t('Allumé')];
        },
      },
      {
        section: 'Controller',
        key: 'DOFContactors',
        get label() {
          return t('Contacteurs (bumpers, slingshots)');
        },
        get help() {
          return t('Bruit des solénoïdes du plateau : joué par le son de la table, par les contacteurs de la borne (DOF), ou les deux.');
        },
        get values() {
          return [t('Son de la table'), t('DOF'), t('Les deux')];
        },
      },
      {
        section: 'Controller',
        key: 'DOFKnocker',
        get label() {
          return t('Knocker');
        },
        get help() {
          return t('Le claquement d’une partie gratuite : son de la table, knocker de la borne (DOF), ou les deux.');
        },
        get values() {
          return [t('Son de la table'), t('DOF'), t('Les deux')];
        },
      },
      {
        section: 'Controller',
        key: 'DOFChimes',
        get label() {
          return t('Carillons');
        },
        get help() {
          return t('Les carillons des tables électromécaniques : son de la table, carillons de la borne (DOF), ou les deux.');
        },
        get values() {
          return [t('Son de la table'), t('DOF'), t('Les deux')];
        },
      },
      {
        section: 'Controller',
        key: 'DOFBell',
        get label() {
          return t('Cloche');
        },
        get help() {
          return t('La cloche des tables électromécaniques : son de la table, cloche de la borne (DOF), ou les deux.');
        },
        get values() {
          return [t('Son de la table'), t('DOF'), t('Les deux')];
        },
      },
      {
        section: 'Controller',
        key: 'DOFGear',
        get label() {
          return t('Moteur');
        },
        get help() {
          return t('Le moteur d’engrenages (gear motor) : son de la table, moteur de la borne (DOF), ou les deux.');
        },
        get values() {
          return [t('Son de la table'), t('DOF'), t('Les deux')];
        },
      },
      {
        section: 'Controller',
        key: 'DOFShaker',
        get label() {
          return t('Vibreur');
        },
        get help() {
          return t('Le moteur vibrant (shaker) : son de la table, vibreur de la borne (DOF), ou les deux.');
        },
        get values() {
          return [t('Son de la table'), t('DOF'), t('Les deux')];
        },
      },
      {
        section: 'Controller',
        key: 'DOFFlippers',
        get label() {
          return t('Flippers');
        },
        get help() {
          return t('Le claquement des flippers : son de la table, solénoïdes de la borne (DOF), ou les deux.');
        },
        get values() {
          return [t('Son de la table'), t('DOF'), t('Les deux')];
        },
      },
      {
        section: 'Controller',
        key: 'DOFTargets',
        get label() {
          return t('Cibles');
        },
        get help() {
          return t('Le choc des cibles : son de la table, contacteurs de la borne (DOF), ou les deux.');
        },
        get values() {
          return [t('Son de la table'), t('DOF'), t('Les deux')];
        },
      },
      {
        section: 'Controller',
        key: 'DOFDropTargets',
        get label() {
          return t('Cibles tombantes');
        },
        get help() {
          return t('La remise des cibles tombantes : son de la table, contacteurs de la borne (DOF), ou les deux.');
        },
        get values() {
          return [t('Son de la table'), t('DOF'), t('Les deux')];
        },
      },
    ],
  },
  {
    icon: 'folder',
    get title() {
      return t('Dossiers communs à toutes les tables');
    },
    settings: [
      {
        section: 'Plugin.PinMAME',
        key: 'PinMAMEPath',
        get label() {
          return t('Dossier PinMAME');
        },
        get help() {
          return t('Dossier qui contient roms, nvram… Chaque table cherche d’abord sa ROM dans son propre dossier pinmame\\roms. Cyber Pinball propose <racine>\\pinmame quand il existe.');
        },
      },
      {
        section: 'Plugin.Serum',
        key: 'SerumPath',
        get label() {
          return t('Couleurs Serum');
        },
        get help() {
          return t('Dossier qui contient <rom>\\<rom>.cRZ. Chaque table cherche d’abord dans ses dossiers serum et pinmame\\altcolor.');
        },
      },
      {
        section: 'Plugin.VNI',
        key: 'VniPath',
        get label() {
          return t('Couleurs VNI');
        },
        get help() {
          return t('Dossier qui contient <rom>\\<rom>.pal et .vni. Chaque table cherche d’abord dans ses dossiers vni et pinmame\\altcolor.');
        },
      },
      {
        section: 'Plugin.CyberPinballPac',
        key: 'PacPath',
        get label() {
          return t('Couleurs PAC');
        },
        get help() {
          return t('Dossier qui contient <rom>\\pin2dmd.pac. Chaque table cherche d’abord dans ses dossiers vni et pinmame\\altcolor.');
        },
      },
      {
        section: 'Plugin.PUP',
        key: 'PUPFolder',
        get label() {
          return t('Dossier PinUP Player');
        },
        get help() {
          return t('Pour réutiliser une collection de packs PuP existante : son dossier pupvideos est consulté après celui de la table.');
        },
      },
    ],
  },
  {
    icon: 'bulb',
    get title() {
      return t('Jeu et éclairage');
    },
    settings: [
      {
        section: 'Plugin.PinMAME',
        key: 'Cheat',
        get label() {
          return t('Démarrage rapide des ROM');
        },
        get help() {
          return t('Saute le test de la mémoire (« TESTING… ») que les ROM Williams et Bally WPC refont à chaque partie. Ne change ni les règles ni les scores. Cyber Pinball l’active tant que tu n’as rien choisi.');
        },
        get values() {
          return [t('Non'), t('Oui')];
        },
      },
      {
        section: 'TableOverride',
        key: 'Difficulty',
        get label() {
          return t('Difficulté');
        },
        get help() {
          return t('Difficulté générale : pente, taille des flippers, dispersion de la bille. Se règle table par table.');
        },
        unit: '%',
        scale: 100,
      },
      {
        section: 'TableOverride',
        key: 'Exposure',
        get label() {
          return t('Luminosité de la scène');
        },
        get help() {
          return t('Éclaircit ou assombrit toute la table. Se règle table par table.');
        },
        unit: '%',
        scale: 100,
      },
      {
        section: 'Player',
        key: 'OverrideTableEmissionScale',
        get label() {
          return t('Imposer le niveau de lumière');
        },
        get help() {
          return t('Remplace l’ambiance jour / nuit prévue par la table par celle choisie ci-dessous.');
        },
        get values() {
          return [t('Non'), t('Oui')];
        },
      },
      {
        section: 'Player',
        key: 'EmissionScale',
        get label() {
          return t('Jour / nuit');
        },
        get help() {
          return t('Lumière ambiante, de la nuit (0 %) au plein jour (100 %), si le niveau de lumière est imposé.');
        },
        unit: '%',
        scale: 100,
      },
    ],
  },
];
