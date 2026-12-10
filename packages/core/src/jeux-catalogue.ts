// Jeux (04/12/2026) : le catalogue des jeux gratuits proposés. Chacun est pris chez son auteur (rien
// n'est hébergé par Cyber Pinball), sa licence permet ce téléchargement, et sa taille comme son
// empreinte SHA-256 sont figées ici, relevées sur le fichier publié le 04/12/2026 : un fichier différent
// n'est jamais installé. Aucun jeu sous licence d'un tiers (le projet est public).
//
// Chaque jeu a sa jaquette, recadrée d'une image libre de son auteur (app/renderer/jeux-images, sources
// et licences dans CREDITS.md) ; `art` et `colors` servent au dessin de repli et aux jeux ajoutés.
//
// `controls` : touches relevées le 05/12/2026 dans les fichiers du jeu ou ses sources publiées.

import type { GameControls, GameProfile } from './jeux-commandes';
import { t } from './i18n';

export type GameArt = 'course' | 'plateforme' | 'tir' | 'blocs';

/** Une bibliothèque prise chez son auteur, comme le jeu : taille et empreinte figées. */
export interface GameLibrary {
  url: string;
  size: number;
  sha256: string;
  /** Fichier voulu dans son archive. */
  member: string;
  /** Sa place, relative au dossier du jeu. */
  to: string;
}

// Les deux jeux de Kenta Cho sont bâtis sur SDL 1.2, qui lit toute manette et son capteur de secousses sans
// qu'on puisse la lui cacher. sdl12-compat (SDL 1.2 rejouée par SDL2, licence zlib) obéit aux réglages de SDL2.
// Jeux de Feraswheel (jeux-feraswheel.ts) : Unity, fenêtre sans bordure à la taille de l'écran voulu.
const FERASWHEEL_ARGS: readonly string[] = ['-popupwindow', '-screen-fullscreen', '0', '-screen-width', '{width}', '-screen-height', '{height}'];

// Touches de leur Controls.txt (FERASWHEEL_KEYS dans jeux-feraswheel.ts, un test les garde d'accord).
// Les jeux qui lisent aussi Launch et les MagnaSave (lâcher, changer de vitesse).
const FERASWHEEL_CONTROLS = {
  validate: 'Enter',
  actions: [
    { key: 'Space', button: 'plunger' },
    { key: 'ArrowDown', button: 'leftMagna' },
    { key: 'ArrowUp', button: 'rightMagna' },
  ],
} satisfies Omit<GameControls, 'moves'>;

const FERASWHEEL_FIRST_RUN = (): string =>
  t('Si Windows affiche un écran bleu « SmartScreen » au premier lancement, ce programme n’est pas encore connu de lui : choisis « Informations complémentaires », puis « Exécuter quand même ». Sur une borne à plusieurs écrans, le jeu ouvre une fenêtre sur chacun.');

const MODERN_SDL: readonly GameLibrary[] = [
  {
    url: 'https://github.com/libsdl-org/sdl12-compat/releases/download/release-1.2.78/sdl12-compat-1.2.78-win32-x86.zip',
    size: 1161315,
    sha256: 'bebe84e3951015e8543dce3a29305c46bd32db6c0e8bc3ac1e8b7f882c692c28',
    member: 'SDL.dll',
    to: 'SDL.dll',
  },
  {
    url: 'https://github.com/libsdl-org/SDL/releases/download/release-2.32.10/SDL2-2.32.10-win32-x86.zip',
    size: 530617,
    sha256: 'd72b0728a315ab25ad43123b89baa2ab6fd7c335a43f737213685d29fd2aa4fe',
    member: 'SDL2.dll',
    to: 'SDL2.dll',
  },
];

export interface CatalogGame {
  id: string;
  name: string;
  author: string;
  readonly license: string;
  version: string;
  /** Où l'auteur publie (montré sur la fiche). */
  page: string;
  /** Archive officielle. */
  url: string;
  size: number;
  sha256: string;
  /** Dossier du jeu dans l'archive. */
  folder: string;
  /** Programme, relatif à ce dossier. */
  exe: string;
  /** {width} {height} : l'écran voulu ; {saves} : dossier des sauvegardes du jeu, hors de son dossier. */
  args: readonly string[];
  env?: Readonly<Record<string, string>>;
  profile: GameProfile;
  /** Les touches propres à ce jeu, à la place de celles du modèle. */
  controls: GameControls;
  /** Jaquette, relative au dossier des pages (app/renderer). */
  image: string;
  art: GameArt;
  /** Couleurs de la figure. */
  colors: readonly [string, string];
  /** Format de l'image (largeur / hauteur) d'un jeu qui rogne tout autre : il est lancé à ce format, centré. */
  ratio?: number;
  /** Bibliothèques posées dans le dossier du jeu, à la place des siennes. */
  libraries?: readonly GameLibrary[];
  /** Fichier d'une page itch.io : l'adresse `url` n'est pas celle d'un fichier, une adresse signée est demandée au téléchargement (jeux-feraswheel.ts). */
  itch?: { upload: number };
  /** Le dossier du jeu garde sa place sous Jeux/<id>/<dossier> : le jeu écrit à côté de lui (Controls.txt, scores), ce que d'autres jeux se partageraient. */
  nest?: boolean;
  /** Jeu Unity de Feraswheel : société et produit (app.info), qui nomment sa clé de registre ; ses réglages sont posés avant chaque lancement. */
  unity?: { company: string; product: string };
  /** Le jeu active lui-même les écrans de la borne (playfield, fronton, DMD) : Cyber Pinball ne lui impose ni écran, ni orientation, et ne déplace aucune de ses fenêtres. */
  ownScreens?: boolean;
  /** Dit dans « Avant de jouer » : ce qui surprend au premier lancement (avertissement Windows, écrans). */
  readonly firstRun?: string;
  readonly what: string;
}

export const GAME_CATALOG: readonly CatalogGame[] = [
  {
    id: 'pixel-wheels',
    name: 'Pixel Wheels',
    author: 'Aurélien Gâteau', // i18n-ignore : nom de l'auteur
    get license() {
      return t('GPL 3 et Apache 2, sons CC');
    },
    version: '1.0.1',
    page: 'github.com/agateau/pixelwheels',
    url: 'https://github.com/agateau/pixelwheels/releases/download/1.0.1/pixelwheels-1.0.1-windows64.zip',
    size: 79262554,
    sha256: '7a87920415d95baab9993425b80adbb1ae793c697048045d169cdee4156aadf8',
    folder: 'pixelwheels-1.0.1-windows64',
    exe: 'pixelwheels.exe',
    args: [],
    profile: 'course',
    controls: {
      validate: 'Space', actions: [{ key: 'Space', button: 'plunger' }, { key: 'ArrowUp', button: 'rightMagna' }, { key: 'ArrowDown', button: 'leftMagna' }],
      get moves() {
        return [
          { key: 'ArrowLeft', label: t('Gauche') },
          { key: 'ArrowRight', label: t('Droite') },
          { key: 'Space', label: t('Valider, bonus') },
          { key: 'ArrowUp', label: t('Monter') },
          { key: 'ArrowDown', label: t('Descendre') },
          { key: 'Escape', label: t('Retour, pause') },
        ];
      },
    },
    image: 'jeux-images/pixel-wheels.webp',
    art: 'course',
    colors: ['#f2b33d', '#4a2a07'],
    get what() {
      return t('Courses vues de dessus, la voiture accélère seule');
    },
  },
  {
    id: 'caveexpress',
    name: 'CaveExpress',
    author: 'Martin Gerhardy',
    get license() {
      return t('GPL 3, images et sons CC BY-SA');
    },
    version: '2.6',
    page: 'github.com/mgerhardy/caveexpress',
    url: 'https://github.com/mgerhardy/caveexpress/releases/download/2.6/win-caveexpress.zip',
    size: 54287166,
    sha256: '2e465dbe4a44776ca342719215d2d3761d790f8eeb7fff774fcf55943bf56c31',
    folder: 'caveexpress',
    exe: 'caveexpress.exe',
    args: ['-set', 'fullscreen', 'false', '-set', 'width', '{width}', '-set', 'height', '{height}', '-set', 'grabmouse', 'false', '-set', 'network', 'false'],
    profile: 'plateforme',
    controls: {
      validate: 'Space', actions: [{ key: 'ArrowUp', button: 'rightMagna' }, { key: 'Space', button: 'plunger' }, { key: 'ArrowDown', button: 'leftMagna' }],
      get moves() {
        return [
          { key: 'ArrowLeft', label: t('Gauche') },
          { key: 'ArrowRight', label: t('Droite') },
          { key: 'ArrowUp', label: t('Monter') },
          { key: 'ArrowDown', label: t('Descendre') },
          { key: 'Space', label: t('Valider, action') },
          { key: 'Escape', label: t('Retour, pause') },
        ];
      },
    },
    image: 'jeux-images/caveexpress.webp',
    art: 'plateforme',
    colors: ['#d99a5b', '#3b2108'],
    get what() {
      return t('Livraisons en grotte');
    },
  },
  {
    id: 'open-surge',
    name: 'Open Surge',
    author: 'Alexandre Martins',
    get license() {
      return t('GPL 3, images et sons libres');
    },
    version: '0.6.1.3',
    page: 'github.com/alemart/opensurge',
    url: 'https://github.com/alemart/opensurge/releases/download/v0.6.1.3/opensurge-0.6.1.3-windows.zip',
    size: 41357396,
    sha256: 'facfba3701b15ea488ff87d1c21f3085c4e8cbdffe5054dc96df13bd78b00993',
    folder: 'opensurge-0.6.1.3-windows',
    exe: 'opensurge.exe',
    args: ['--windowed'],
    env: { OPENSURGE_USER_PATH: '{saves}' },
    profile: 'plateforme',
    controls: {
      validate: 'Space', actions: [{ key: 'Space', button: 'plunger' }, { key: 'ArrowDown', button: 'leftMagna' }, { key: 'ArrowUp', button: 'rightMagna' }],
      get moves() {
        return [
          { key: 'ArrowLeft', label: t('Gauche') },
          { key: 'ArrowRight', label: t('Droite') },
          { key: 'Space', label: t('Sauter, valider') },
          { key: 'ArrowUp', label: t('Monter') },
          { key: 'ArrowDown', label: t('Descendre') },
          { key: 'Escape', label: t('Retour') },
        ];
      },
    },
    image: 'jeux-images/open-surge.webp',
    art: 'plateforme',
    colors: ['#8be23a', '#123d1a'],
    get what() {
      return t('Plateforme rapide');
    },
  },
  {
    id: 'gunroar',
    name: 'Gunroar',
    author: 'Kenta Cho',
    get license() {
      return t('BSD à 2 clauses');
    },
    version: '0.15',
    page: 'abagames.sakura.ne.jp',
    url: 'https://abagames.sakura.ne.jp/windows/gr0_15.zip',
    size: 5499246,
    sha256: '6ec5cf6f0a28cba738f51020629b2e1c4b6a7298712caa1764f0189c2dec508f',
    folder: 'gr',
    exe: 'gr.exe',
    args: ['-window', '-res', '{width}', '{height}'],
    ratio: 4 / 3,
    libraries: MODERN_SDL,
    profile: 'tir',
    controls: {
      validate: 'KeyZ',
      pause: 'KeyP',
      actions: [{ key: 'KeyZ', button: 'rightMagna' }, { key: 'KeyX', button: 'leftMagna' }, { key: 'ArrowUp', button: 'plunger' }, { key: 'ArrowDown', button: 'start' }],
      get moves() {
        return [
          { key: 'ArrowLeft', label: t('Gauche') },
          { key: 'ArrowRight', label: t('Droite') },
          { key: 'ArrowUp', label: t('Monter') },
          { key: 'ArrowDown', label: t('Descendre') },
          { key: 'KeyZ', label: t('Tirer') },
          { key: 'KeyX', label: t('Tir de lance') },
          { key: 'KeyP', label: t('Pause') },
        ];
      },
    },
    image: 'jeux-images/gunroar.webp',
    art: 'tir',
    colors: ['#5fb4cf', '#0b3142'],
    get what() {
      return t('Combat naval vu de dessus');
    },
  },
  {
    id: 'torus-trooper',
    name: 'Torus Trooper',
    author: 'Kenta Cho',
    get license() {
      return t('BSD à 2 clauses');
    },
    version: '0.22',
    page: 'abagames.sakura.ne.jp',
    url: 'https://abagames.sakura.ne.jp/windows/tt0_22.zip',
    size: 6315755,
    sha256: '6fcbb3de9ac5cfce38253f71257143631a978c625b041c8527d18ddb5c8813fa',
    folder: 'tt',
    exe: 'tt.exe',
    args: ['-window', '-res', '{width}', '{height}'],
    ratio: 4 / 3,
    libraries: MODERN_SDL,
    profile: 'tir',
    controls: {
      validate: 'KeyZ',
      pause: 'KeyP',
      actions: [{ key: 'KeyZ', button: 'rightMagna' }, { key: 'KeyX', button: 'leftMagna' }, { key: 'ArrowUp', button: 'plunger' }],
      get moves() {
        return [
          { key: 'ArrowLeft', label: t('Gauche') },
          { key: 'ArrowRight', label: t('Droite') },
          { key: 'KeyZ', label: t('Tirer') },
          { key: 'KeyX', label: t('Tir chargé') },
          { key: 'ArrowUp', label: t('Accélérer') },
          { key: 'KeyP', label: t('Pause') },
        ];
      },
    },
    image: 'jeux-images/torus-trooper.webp',
    art: 'blocs',
    colors: ['#ff7b5c', '#451308'],
    get what() {
      return t('Tir à grande vitesse dans un tunnel');
    },
  },
  {
    id: 'vp-precision-driving',
    name: 'VP Precision Driving',
    author: 'Feraswheel', // i18n-ignore : nom de l'auteur
    get license() {
      return t('Gratuit chez l’auteur (itch.io), droits réservés');
    },
    version: '1.0',
    page: 'feraswheel.itch.io/vpprecisiondriving',
    url: 'https://feraswheel.itch.io/vpprecisiondriving',
    itch: { upload: 10309071 },
    size: 24068350,
    sha256: '63b86107944c7f8ee7bc27b4897d86a57e7d6af5f480e1d0023412685230d2dc',
    folder: 'VP Precision Driving',
    exe: 'VP Precision Driving.exe',
    nest: true,
    unity: { company: 'Feraswheel Games', product: 'VP Precision Driving' },
    ownScreens: true,
    args: FERASWHEEL_ARGS,
    profile: 'course',
    controls: {
      validate: 'Enter',
      actions: [{ key: 'Space', button: 'plunger' }, { key: 'KeyZ', button: 'leftMagna' }], // Launch et Extra Ball
      get moves() {
        return [
          { key: 'ArrowLeft', label: t('Tourner à gauche') },
          { key: 'ArrowRight', label: t('Tourner à droite') },
          { key: 'Space', label: t('Lancer la partie') },
          { key: 'KeyZ', label: t('Bille bonus') },
          { key: 'Enter', label: t('Lancer la partie') },
          { key: 'Escape', label: t('Retour, pause') },
        ];
      },
    },
    image: 'jeux-images/vp-precision-driving.webp',
    art: 'course',
    colors: ['#6fbf4a', '#10300a'],
    get firstRun() {
      return FERASWHEEL_FIRST_RUN();
    },
    get what() {
      return t('Une voiture que les flippers font tourner, sans toucher l’herbe ni les autres voitures');
    },
  },
  {
    id: 'vp-fallin-ballin',
    name: 'VP Fallin Ballin',
    author: 'Feraswheel', // i18n-ignore : nom de l'auteur
    get license() {
      return t('Gratuit chez l’auteur (itch.io), droits réservés');
    },
    version: '1.0',
    page: 'feraswheel.itch.io/vpfallinballin',
    url: 'https://feraswheel.itch.io/vpfallinballin',
    itch: { upload: 10283372 },
    size: 22550675,
    sha256: '753d3f0e53c9303a00cdb41606b150b704defdff8af4d5ee6b218ee607ed301d',
    folder: 'VP Fallin Ballin',
    exe: 'VP Fallin Ballin.exe',
    nest: true,
    unity: { company: 'DefaultCompany', product: 'VP Fallin Ballin' },
    ownScreens: true,
    args: FERASWHEEL_ARGS,
    profile: 'plateforme',
    controls: {
      validate: 'Enter',
      actions: [{ key: 'Space', button: 'plunger' }, { key: 'KeyZ', button: 'leftMagna' }], // Launch et Extra Ball
      get moves() {
        return [
          { key: 'ArrowLeft', label: t('Panier à gauche, grille précédente') },
          { key: 'ArrowRight', label: t('Panier à droite, grille suivante') },
          { key: 'Space', label: t('Lancer la partie') },
          { key: 'KeyZ', label: t('Bille bonus') },
          { key: 'Enter', label: t('Lancer la partie') },
          { key: 'Escape', label: t('Retour, pause') },
        ];
      },
    },
    image: 'jeux-images/vp-fallin-ballin.webp',
    art: 'plateforme',
    colors: ['#5aa7e6', '#0b2540'],
    get firstRun() {
      return FERASWHEEL_FIRST_RUN();
    },
    get what() {
      return t('Attraper un maximum de balles avec le panier, choisi parmi trois grilles');
    },
  },
  {
    id: 'vp-stack-tower',
    name: 'VP Stack Tower',
    author: 'Feraswheel', // i18n-ignore : nom de l'auteur
    get license() {
      return t('Gratuit chez l’auteur (itch.io), droits réservés');
    },
    version: '1.0',
    page: 'feraswheel.itch.io/vpstacktower',
    url: 'https://feraswheel.itch.io/vpstacktower',
    itch: { upload: 10237415 },
    size: 21582957,
    sha256: 'dc49ef4abe23470be222cc5a604ee3f13da2bf913f2247ebeed637323eea46ef',
    folder: 'VP Stack Tower',
    exe: 'VP Stack Tower.exe',
    nest: true,
    unity: { company: 'Feraswheel Games', product: 'VP Stack Tower' },
    ownScreens: true,
    args: FERASWHEEL_ARGS,
    profile: 'plateforme',
    controls: {
      validate: 'Enter',
      actions: [{ key: 'Space', button: 'plunger' }, { key: 'KeyZ', button: 'leftMagna' }], // Launch et Extra Ball
      get moves() {
        return [
          { key: 'ArrowLeft', label: t('Poser le bloc') },
          { key: 'ArrowRight', label: t('Poser le bloc') },
          { key: 'Space', label: t('Lancer la partie') },
          { key: 'KeyZ', label: t('Bille bonus') },
          { key: 'Enter', label: t('Lancer la partie') },
          { key: 'Escape', label: t('Retour, pause') },
        ];
      },
    },
    image: 'jeux-images/vp-stack-tower.webp',
    art: 'blocs',
    colors: ['#c6d93a', '#33380a'],
    get firstRun() {
      return FERASWHEEL_FIRST_RUN();
    },
    get what() {
      return t('Empiler des blocs le plus haut possible, en se recouvrant au mieux');
    },
  },
  {
    id: 'vp-bakers-drop',
    name: 'VP Bakers Drop',
    author: 'Feraswheel', // i18n-ignore : nom de l'auteur
    get license() {
      return t('Gratuit chez l’auteur (itch.io), droits réservés');
    },
    version: '1.2',
    page: 'feraswheel.itch.io/vpbakersdrop',
    url: 'https://feraswheel.itch.io/vpbakersdrop',
    itch: { upload: 10212336 },
    size: 25375933,
    sha256: 'c9ecfada127fe8ec8d40276008deb2ec66b63165f9e3a568c8657b5b620d8931',
    folder: 'VP Bakers Drop',
    exe: 'VP Bakers Drop.exe',
    nest: true,
    unity: { company: 'DefaultCompany', product: 'VP Bakers Drop' },
    ownScreens: true,
    args: FERASWHEEL_ARGS,
    profile: 'plateforme',
    controls: {
      ...FERASWHEEL_CONTROLS,
      get moves() {
        return [
          { key: 'ArrowLeft', label: t('Déplacer à gauche') },
          { key: 'ArrowRight', label: t('Déplacer à droite') },
          { key: 'Space', label: t('Lâcher') },
          { key: 'ArrowUp', label: t('Lâcher') },
          { key: 'ArrowDown', label: t('Lâcher') },
          { key: 'Enter', label: t('Lancer la partie') },
          { key: 'Escape', label: t('Retour, pause') },
        ];
      },
    },
    image: 'jeux-images/vp-bakers-drop.webp',
    art: 'blocs',
    colors: ['#e89a5c', '#40200a'],
    get firstRun() {
      return FERASWHEEL_FIRST_RUN();
    },
    get what() {
      return t('Lâcher des pâtisseries et réunir deux identiques pour passer à la suivante');
    },
  },
  {
    id: 'shifting-lanes',
    name: 'Shifting Lanes',
    author: 'Feraswheel', // i18n-ignore : nom de l'auteur
    get license() {
      return t('Gratuit chez l’auteur (itch.io), droits réservés');
    },
    version: '1.0',
    page: 'feraswheel.itch.io/vpshiftinglanes',
    url: 'https://feraswheel.itch.io/vpshiftinglanes',
    itch: { upload: 10135935 },
    size: 88391858,
    sha256: '07c48fce32c13ed368512f9b1c3ae364a393a2480db1b808ed9a2bce7fc8ff97',
    folder: 'Shifting Lanes',
    exe: 'Shifting Lanes.exe',
    nest: true,
    unity: { company: 'Feraswheel Games', product: 'Shifting Lanes' },
    ownScreens: true,
    args: FERASWHEEL_ARGS,
    profile: 'course',
    controls: {
      ...FERASWHEEL_CONTROLS,
      get moves() {
        return [
          { key: 'ArrowLeft', label: t('Voie de gauche') },
          { key: 'ArrowRight', label: t('Voie de droite') },
          { key: 'Space', label: t('Changer de vitesse') },
          { key: 'ArrowUp', label: t('Changer de vitesse') },
          { key: 'ArrowDown', label: t('Changer de vitesse') },
          { key: 'Enter', label: t('Lancer la partie') },
          { key: 'Escape', label: t('Retour, pause') },
        ];
      },
    },
    image: 'jeux-images/shifting-lanes.webp',
    art: 'course',
    colors: ['#f0663c', '#3a1006'],
    get firstRun() {
      return FERASWHEEL_FIRST_RUN();
    },
    get what() {
      return t('Esquiver la circulation en changeant de voie, et passer les vitesses au bon moment');
    },
  },
  {
    id: 'vp-flappy-bird',
    name: 'VP Flappy Bird',
    author: 'Feraswheel', // i18n-ignore : nom de l'auteur
    get license() {
      return t('Gratuit chez l’auteur (itch.io), droits réservés');
    },
    version: '1.1',
    page: 'feraswheel.itch.io/vpflappybird',
    url: 'https://feraswheel.itch.io/vpflappybird',
    itch: { upload: 10109975 },
    size: 25765975,
    sha256: '290952f95d52cf40a41959e0d9b4070587fbac9bb95840813ad0b89ffd7445ba',
    folder: 'Flappy Bird',
    exe: 'Flappy Bird.exe',
    nest: true,
    unity: { company: 'Feraswheel Games', product: 'Flappy Bird' },
    ownScreens: true,
    args: FERASWHEEL_ARGS,
    profile: 'plateforme',
    controls: {
      validate: 'Enter',
      actions: [{ key: 'Space', button: 'plunger' }, { key: 'KeyZ', button: 'leftMagna' }], // Launch et Extra Ball
      get moves() {
        return [
          { key: 'ArrowLeft', label: t('Battre des ailes') },
          { key: 'ArrowRight', label: t('Battre des ailes') },
          { key: 'Space', label: t('Lancer la partie') },
          { key: 'KeyZ', label: t('Bille bonus') },
          { key: 'Enter', label: t('Lancer la partie') },
          { key: 'Escape', label: t('Retour, pause') },
        ];
      },
    },
    image: 'jeux-images/vp-flappy-bird.webp',
    art: 'plateforme',
    colors: ['#6ec6e8', '#1d4a5c'],
    get firstRun() {
      return FERASWHEEL_FIRST_RUN();
    },
    get what() {
      return t('Passer entre les tuyaux sans les toucher, en battant des ailes au bon moment');
    },
  },
];

/** Jeux sortis du catalogue : l'installation faite par Cyber Pinball est retirée (removeRetiredGames). X-Moto : injouable aux boutons (05/12/2026). */
export const RETIRED_GAMES: readonly string[] = ['x-moto'];

export function catalogGame(id: string): CatalogGame | undefined {
  return GAME_CATALOG.find((g) => g.id === id);
}
