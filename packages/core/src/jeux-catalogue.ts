// Jeux (04/12/2026) : le catalogue des jeux gratuits proposés. Chacun est pris chez son auteur (rien
// n'est hébergé par Cyber Pinball), sa licence permet ce téléchargement, et sa taille comme son
// empreinte SHA-256 sont figées ici, relevées sur le fichier publié le 04/12/2026 : un fichier différent
// n'est jamais installé. Aucun jeu sous licence d'un tiers (le projet est public).
//
// Les visuels de ces jeux ne sont pas livrés : le rendu les figure d'après `art`.

import type { GameKeys, GameProfile } from './jeux-commandes';
import { t } from './i18n';

export type GameArt = 'course' | 'plateforme' | 'tir' | 'blocs';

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
  /** Touches propres à ce jeu, par-dessus celles du modèle. */
  keys?: Partial<GameKeys>;
  art: GameArt;
  /** Couleurs de la figure. */
  colors: readonly [string, string];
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
    keys: { start: 'Escape' },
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
    art: 'plateforme',
    colors: ['#8be23a', '#123d1a'],
    get what() {
      return t('Plateforme rapide');
    },
  },
  {
    id: 'x-moto',
    name: 'X-Moto',
    get author() {
      return t('Équipe X-Moto');
    },
    get license() {
      return 'GPL 2';
    },
    version: '0.6.3',
    page: 'github.com/xmoto/xmoto',
    url: 'https://github.com/xmoto/xmoto/releases/download/v0.6.3/xmoto-0.6.3-win32.zip',
    size: 48953790,
    sha256: 'f6af9bc850d02a0dd106aa7fce035d13d9869e6ee33801ce118a0d0869e024c6',
    folder: 'xmoto-0.6.3',
    exe: 'xmoto.exe',
    args: ['-win', '--nowww', '-res', '{width}x{height}'],
    profile: 'course',
    keys: { start: 'Enter' },
    art: 'course',
    colors: ['#e0e34a', '#3a3b08'],
    get what() {
      return t('Moto trial en vue de côté');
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
    profile: 'tir',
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
    profile: 'tir',
    art: 'blocs',
    colors: ['#ff7b5c', '#451308'],
    get what() {
      return t('Tir à grande vitesse dans un tunnel');
    },
  },
];

export function catalogGame(id: string): CatalogGame | undefined {
  return GAME_CATALOG.find((g) => g.id === id);
}
