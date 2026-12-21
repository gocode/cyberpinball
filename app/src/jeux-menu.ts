// Jeux (04/12/2026, d'après les maquettes validées) : le médaillon de la roue qui lance des jeux autres
// que des flippers. Surfaces :
// - l'affiche du médaillon au focus (app/renderer/jeux.js) ;
// - la grille, ouverte par Valider : les tuiles au fronton, la fiche au playfield (Built.games) ;
//   flippers pour choisir, Valider pour jouer, Valider tenu une seconde (ou un MagnaSave libre) pour les
//   réglages ;
// - le catalogue, le téléchargement (qui continue en fond si on en sort), la partie en cours, la
//   fermeture et les erreurs, dans la même mise en page ;
// - l'ajout d'un jeu installé et les réglages, des écrans du front-end ordinaires, recopiés sur le
//   téléphone comme les autres.
//
// Le jeu qui tourne a la main : les boutons de la borne lui sont envoyés (jeux-lancement.ts), Exit tenu
// une seconde le ferme et la roue revient sur l'entrée Jeux. Un jeu intégré (Diapason) a ses fenêtres et
// lit lui-même les boutons : il se quitte depuis son menu, et la roue revient de même.
//
// Sans electron à l'exécution : les essais chargent ce module avec des services d'essai.

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  addCatalogEntry,
  addOwnEntry,
  BUILTIN_GAMES,
  catalogGame,
  collectionKeys,
  dropGameDownload,
  formatSize,
  gameDownloadPart,
  GAME_BUTTONS,
  GAME_CATALOG,
  GAME_EXIT_HOLD_MS,
  GAME_KEY_CHOICES,
  GAME_PROFILES,
  gameBindings,
  gameButtonLabel,
  gameButtonOf,
  gameFrame,
  GameInstallError,
  gameInstallDir,
  gameKeyLabel,
  gameKeysOf,
  gameLaunch,
  gameLayoutOf,
  gameMoves,
  assignGameKey,
  gameProfileLabel,
  gamesFolder,
  gamesImageDir,
  installCatalogGame,
  isBuiltinGame,
  isGameInstalled,
  isGameOutdated,
  keyLabel,
  loadGames,
  moveGameEntry,
  navigationButtons,
  needsAdmin,
  prepareFeraswheelGame,
  removeGameEntry,
  removeRetiredGames,
  arcadeKeysShared,
  assignRhythmButton,
  buttonKeys,
  RHYTHM_ROLES,
  rhythmButtonText,
  rhythmLayout,
  rhythmRoleLabel,
  rhythmRoleNote,
  WINDOWS_VOLUME_KEYS,
  shareArcadeKeys,
  saveGames,
  socialAgo,
  t,
  tLater,
  uninstallCatalogGame,
  updateGameEntry,
  type ButtonsSource,
  type CatalogGame,
  type DownloadManager,
  type DownloadReason,
  type GameArt,
  type GameButton,
  type GameEntry,
  type GameMove,
  type GameInstallFailure,
  type GameInstallProgress,
  type GameProfile,
  type GameScreen,
  type GamesStore,
  type IconName,
  type RhythmButtons,
  type RhythmRole,
  type ScreenRect,
  type UsageGameType,
  usageTypeOfGameEntry,
} from '@cyberpinball/core';
import type { MedallionPosterView } from './community-menu';
import { appExitHint, APP_EXIT_HINT_MS } from './exit-hint';
import type { PickRequest } from './file-picker';
import { startGame, watchGameButtons, type GameEnd, type GameEndReason, type GameSession, type GameStartOptions, type GameSystem } from './jeux-lancement';
import { padIsNative, padLabelsDoing, padReader, padsFor, takePadButton, wireLayout } from './jeux-manette';
import type { Action, Built } from './library-types';
import { emulatorDef } from './emulateurs';
import { createEmulatorScreens, type EmulatorServices } from './emulateurs-menu';

/** L'écran du front-end s'assombrit après ce temps sans geste pendant un jeu. */
export const GAME_DIM_MS = 30_000;
/** Tuiles montrées à la fois (quatre colonnes, deux rangées). */
export const GAMES_PER_PAGE = 8;
/** Entre deux dessins pendant un téléchargement. */
const PROGRESS_EVERY_MS = 250;
const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp'];

/** Une tuile (ou la fiche) : de quoi dessiner le jeu. */
export interface GameFace {
  id: string;
  name: string;
  art: GameArt | 'rythme';
  colors: readonly [string, string];
  /** Image du jeu : livrée avec le front-end (catalogue, jeu intégré) ou choisie à l'ajout ; `icon` : une icône, montrée entière sur le dégradé. */
  image?: string;
  icon?: true;
}

export interface GameTileView extends GameFace {
  line: string;
  lineIcon: IconName;
  tone?: 'bad' | 'ok';
  /** Rang de l'action qui l'ouvre (clic, téléphone). */
  action: number;
}

export interface GameStepView {
  label: string;
  detail: string;
  state: 'done' | 'cur' | 'todo';
}

/** Ce que le rendu dessine (app/renderer/jeux.js) ; textes déjà traduits. */
export interface GamesView {
  mode: 'grid' | 'catalog' | 'download' | 'closing' | 'error' | 'running';
  heading: string;
  count: string;
  online: { on: boolean; text: string };
  /** La grille va au fronton ; sans fronton, au playfield à la place de la fiche. */
  fronton: boolean;
  tiles: GameTileView[];
  add?: { label: string; detail: string; action: number };
  /** La seconde case d'ajout (un émulateur), après la première. */
  /** `attention` : la pastille rouge (une mise à jour d'UnSpike est utile, unspike-update.ts). */
  add2?: { label: string; detail: string; action: number; attention?: boolean };
  /** Rang choisi sur la page : une tuile, ou tiles.length pour la case d'ajout. */
  current: number;
  pager?: { count: number; at: number };
  banner?: string;
  note?: string;
  fiche?: GameFace & { label?: string; what: string; facts: { icon: IconName; label: string; value: string }[]; buttonsTitle?: string; buttons?: { key: string; text: string }[]; quit?: { key: string; text: string } };
  addCard?: { label: string; detail: string };
  commands: { key: string; text: string }[];
  /** Téléchargement ou fermeture : l'anneau et les étapes, au fronton. */
  progress?: GameFace & { title: string; percent?: number; amount?: string; steps: GameStepView[]; note?: string };
  dialog?: { tone: 'bad' | 'warn'; label: string; title: string; text: string; choices: { label: string; detail?: string; action: number }[]; current: number };
  open?: GameFace & { label: string; where: string; buttonsTitle: string; buttons: { key: string; text: string }[]; quit: { key: string; text: string; small: string }; note: string };
  dmd: { label: string; name: string; hint?: string };
  /** L'écran s'assombrit après GAME_DIM_MS sans geste pendant un jeu. */
  dim: boolean;
  /** Cet écran n'est que les bandes noires autour d'un jeu qui garde son format : rien d'autre dessus. */
  black?: GameScreen;
  remote: { title: string; text: string };
}

/** Un jeu intégré au logiciel, ouvert par le front-end dans ses propres fenêtres. */
export interface BuiltinGame {
  /** Ouvre le jeu, ou le ramène devant s'il l'est déjà ; `closed` : appelé quand il se ferme. Faux : aucun écran. */
  open(closed: () => void, options?: BuiltinOpenOptions): boolean;
  close(): void;
}

export interface BuiltinOpenOptions {
  /** Boutons choisis pour ses couloirs (rythme-boutons.ts). */
  lanes?: RhythmButtons;
  /** Le jeu demande l'écran de ses boutons : il se ferme, l'écran s'ouvre, et le jeu revient après. */
  configure?(): void;
}

export interface GamesMenuHost {
  dataDir: string;
  /** Racine de Cyber Pinball : les jeux s'y installent (dossier « Jeux »). */
  root(): string | undefined;
  library: {
    openCustom(build: () => Built, at?: number): void;
    openPrompt(heading: string, label: string, value: string, done: (value: string | undefined) => void, lead?: string): void;
    openNotice(heading: string, lines: string[], then?: () => void): void;
    changed(): void;
    /** L'écran construit par `build` est celui qui est affiché. */
    showing(build: () => Built): boolean;
    pick(request: Omit<PickRequest, 'done' | 'cancel'>): Promise<string[] | undefined>;
  };
  keys(): { previous: readonly string[]; next: readonly string[]; confirm: readonly string[]; exit: readonly string[] };
  /** MagnaSave libres : les réglages du jeu choisi ; au catalogue, retour à mes jeux. */
  zoneKeys(): readonly string[];
  /** Rectangle de l'écran, en pixels physiques du bureau ; undefined : la borne n'a pas cet écran. */
  screen(where: GameScreen): ScreenRect | undefined;
  fronton(): boolean;
  /** Le playfield tourné pour un jeu en portrait, et de quoi rendre l'orientation de jeu. */
  portrait(): { rect: ScreenRect; leave(): unknown } | undefined;
  system: GameSystem;
  /** Le jeu intégré d'une entrée (son `module`) ; undefined : cette version ne l'a pas. */
  builtin?(module: string): BuiltinGame | undefined;
  /** Une partie d'un jeu de cette rubrique est finie (statistiques anonymes : le type du jeu et la durée, jamais son nom ni son programme). */
  played?(game: { type: UsageGameType; seconds: number; crashed: boolean }): void;
  /** Boutons relevés de la borne. */
  cabinet(): ButtonsSource;
  /** Appareils dont un axe est le lanceur ou le capteur de secousses : jamais pris pour une manette. */
  sensors?(): readonly string[];
  phone?: { pending(): boolean; accept(): void; refuse(): void };
  /** Un jeu démarre : ce qui joue sur la borne se tait (le Juke-box en fond), le jeu a le son. */
  silence(): void;
  /** Le jeu fermé : Cyber Pinball reprend la main (Windows ne la rend pas toujours). */
  takeForeground(): void;
  online(): boolean;
  /** Raccourcis du Bureau qui mènent à un programme. */
  shortcuts(): { name: string; exe: string }[];
  /** Icône du programme, en PNG. */
  icon(exe: string): Promise<Buffer | undefined>;
  /** Adresse d'une image gardée (fichier du dossier des images des jeux) pour la page. */
  imageUrl(file: string): string;
  /** Le téléchargement d'un jeu entre dans le gestionnaire de téléchargements. */
  downloads?: Pick<DownloadManager, 'track'>;
  /** Ce que les émulateurs prennent au front-end (le navigateur intégré, pour les jeux) et que les essais remplacent. */
  emulators?: EmulatorServices;
  /** Lignes de plus au catalogue des émulateurs (UnSpike). */
  extraEmulators?(back: () => void): Action[];
  /** Un émulateur de la liste a une mise à jour utile : la pastille de la case « Ajouter un émulateur ». */
  emulatorsAttention?(): boolean;
  log?(line: string): void;
  now?(): Date;
  /** Essais. */
  install?: typeof installCatalogGame;
  timing?: GameStartOptions['timing'];
}

export interface GamesMenu {
  /** La grille (Valider sur le médaillon) ; Retour vers `back` (la roue). */
  open(back: () => void): void;
  poster(): MedallionPosterView;
  /** Ce que dit le médaillon sous son titre dans la roue. */
  card(): { title: string; subtitle: string };
  running(): GameEntry | undefined;
  /** L'écran affiché attend un bouton : il ne doit rien faire d'autre (volume, mode nuit). */
  capturing(): boolean;
  /** Jeu ouvert depuis peu : de quoi dire comment revenir à Cyber Pinball, sur sa fenêtre. */
  exitHint(): { text: string; rect: ScreenRect } | undefined;
  /** Arrête le jeu ouvert (partie de flipper lancée), sans changer d'écran. */
  close(): void;
  /** Cyber Pinball se ferme : jeu arrêté, téléchargements interrompus (repris la fois suivante). */
  dispose(): void;
}

interface Download {
  game: CatalogGame;
  abort: AbortController;
  progress: GameInstallProgress;
  cancelled?: boolean;
}

interface Dialog {
  tone: 'bad' | 'warn';
  label: string;
  title: string;
  text: string;
  name: string;
  choices: { label: string; detail?: string; icon: IconName; run: () => void }[];
  at: number;
  back: () => void;
}

interface Running {
  entry: GameEntry;
  session: GameSession;
  stop(): void;
  rect: ScreenRect;
  playfield: boolean;
  /** Le jeu active lui-même les écrans de la borne. */
  own: boolean;
  hintUntil: number;
  /** Le jeu ne remplit pas son écran (format gardé), et sa fenêtre y est posée. */
  banded: boolean;
  placed: boolean;
}

/** L'icône d'une action d'un jeu, d'après la touche qu'il reçoit : une par action dans un même écran. */
const MOVE_ICONS: Readonly<Record<string, IconName>> = { ArrowLeft: 'chevron-left', ArrowRight: 'chevron-right', ArrowUp: 'move-up', ArrowDown: 'move-down', Space: 'check', KeyZ: 'rocket', KeyX: 'star', KeyP: 'pause', F5: 'pause', AltLeft: 'start', Numpad1: 'rocket', Numpad3: 'star', Numpad9: 'sparkle', Digit5: 'plus', Digit1: 'play', Escape: 'exit' };

/** Une icône par couloir de Diapason : sa place sur la piste, ou la commande prévue. */
const LANE_ICONS: Readonly<Record<RhythmRole, IconName>> = { start: 'start', magnaG: 'move-left', flipG: 'chevron-left', flipD: 'chevron-right', magnaD: 'move-right', lancer: 'plunger', nudge: 'tilt' };

const PROFILE_ART: Readonly<Record<GameProfile, { art: GameArt; colors: readonly [string, string] }>> = {
  course: { art: 'course', colors: ['#12414a', '#07191d'] },
  plateforme: { art: 'plateforme', colors: ['#1d4426', '#08170d'] },
  tir: { art: 'tir', colors: ['#3a1f4d', '#120a1c'] },
  aucun: { art: 'blocs', colors: ['#2b3a52', '#0b111c'] },
};

/** Ce que le gestionnaire de téléchargements dit d'un échec. */
const DOWNLOAD_REASON: Readonly<Record<Exclude<GameInstallFailure, 'annule'>, DownloadReason>> = { reseau: 'network', empreinte: 'sha', archive: 'check', admin: 'refused' };

export function createGamesMenu(host: GamesMenuHost): GamesMenu {
  const install: typeof installCatalogGame = host.install ?? ((...args) => installCatalogGame(...args));
  const now = () => host.now?.() ?? new Date();
  const log = (line: string) => host.log?.(line);
  const gamesDir = () => gamesFolder(host.root(), host.dataDir);
  let store: GamesStore = loadGames(host.dataDir);
  const emulators = createEmulatorScreens({
    dataDir: host.dataDir,
    root: () => host.root(),
    library: host.library,
    shortcuts: () => host.shortcuts(),
    ...(host.downloads ? { downloads: host.downloads } : {}),
    games: () => store,
    apply: (next) => save(next),
    home: (id) => (id ? showEntry(id) : showGrid()),
    ...(host.emulators ? { services: host.emulators } : {}),
    ...(host.extraEmulators ? { extra: host.extraEmulators } : {}),
    log,
    now,
  });
  let at = 0;
  let catalogAt = 0;
  let back: () => void = () => undefined;
  let running: Running | undefined;
  /** Le jeu intégré ouvert, par-dessus le front-end. */
  let inside: { entry: GameEntry; game: BuiltinGame; closed: () => void } | undefined;
  let closing: GameEntry | undefined;
  const closedOutside = new WeakSet<GameSession>();
  const downloads = new Map<string, Download>();
  const failures = new Map<string, GameInstallFailure>();
  let dialog: Dialog | undefined;
  let lastGesture = Date.now();
  let dimTimer: ReturnType<typeof setTimeout> | undefined;
  let dim = false;
  /** Valider appuyé : relâché avant GAME_EXIT_HOLD_MS, l'action courte ; tenu, l'action longue. */
  let confirmDown: ReturnType<typeof setTimeout> | undefined;

  /** Ce qui est sur le disque, lu à l'ouverture d'un écran et après un changement : un écran ne lit pas le disque en se construisant. */
  const onDisk = { catalog: new Set<string>(), outdated: new Set<string>(), own: new Set<string>(), emulated: new Set<string>() };
  function look(): void {
    const dir = gamesDir();
    onDisk.catalog = new Set(GAME_CATALOG.filter((g) => isGameInstalled(dir, g)).map((g) => g.id));
    onDisk.outdated = new Set(GAME_CATALOG.filter((g) => isGameOutdated(dir, g)).map((g) => g.id));
    onDisk.own = new Set(store.games.filter((g) => g.kind === 'ajoute' && g.exe && fs.existsSync(g.exe)).map((g) => g.id));
    onDisk.emulated = new Set(store.games.filter((g) => g.kind === 'emulateur' && emulators.ready(g)).map((g) => g.id));
  }

  /** Les jeux sortis du catalogue : ce que Cyber Pinball en avait installé est retiré (la liste les oublie seule). */
  function retire(): void {
    try {
      for (const id of removeRetiredGames(gamesDir())) log(`Jeux : ${id} sorti du catalogue, installation retirée`); // i18n-ignore : journal
    } catch (error) {
      log(`Jeux : retrait d'un jeu sorti du catalogue impossible (${(error as Error).message})`); // i18n-ignore : journal
    }
  }

  const save = (next: GamesStore) => {
    store = next;
    try {
      saveGames(host.dataDir, store);
    } catch (error) {
      log(`Jeux : enregistrement impossible (${(error as Error).message})`); // i18n-ignore : journal
    }
    look();
  };

  const installed = (entry: GameEntry): boolean => (entry.kind === 'catalogue' ? onDisk.catalog.has(entry.id) : entry.kind === 'ajoute' ? onDisk.own.has(entry.id) : entry.kind === 'emulateur' ? onDisk.emulated.has(entry.id) : isBuiltinGame(entry));
  const outdated = (entry: GameEntry): boolean => entry.kind === 'catalogue' && onDisk.outdated.has(entry.id);

  /** Un MagnaSave dont aucun autre geste ne se sert : sur certaines bornes ils sont Valider et Retour. */
  const freeMagna = (): boolean => {
    const magna = collectionKeys(host.cabinet());
    return host.zoneKeys().some((code) => magna.previous.includes(code) || magna.next.includes(code));
  };

  // ---------- Les visages ----------

  function face(entry: GameEntry): GameFace {
    const known = entry.kind === 'catalogue' ? catalogGame(entry.id) : undefined;
    if (known) return { ...catalogFace(known), id: entry.id, name: entry.name };
    const builtin = entry.kind === 'integre' ? BUILTIN_GAMES.find((b) => b.module === entry.module) : undefined;
    const look = entry.kind === 'integre' ? { art: 'rythme' as const, colors: ['#12414a', '#07191d'] as const, ...(builtin ? { image: builtin.image } : {}) } : PROFILE_ART[entry.profile];
    return { id: entry.id, name: entry.name, ...look, ...(entry.image ? { image: host.imageUrl(entry.image), ...(/-icone\.png$/.test(entry.image) ? { icon: true as const } : {}) } : {}) };
  }

  const catalogFace = (game: CatalogGame): GameFace => ({ id: game.id, name: game.name, art: game.art, colors: game.colors, image: game.image });

  const screenName = (screen: GameScreen) => (screen === 'playfield' ? t('Playfield') : t('Fronton'));
  /** Un jeu qui active lui-même les écrans de la borne (jeux de Feraswheel). */
  const ownScreens = (entry: GameEntry): boolean => entry.kind === 'catalogue' && Boolean(catalogGame(entry.id)?.ownScreens);
  const screenChoice = (screen: GameScreen) => (screen === 'playfield' ? t('Playfield en portrait') : t('Fronton'));
  const screenIcon = (screen: GameScreen): IconName => (screen === 'playfield' ? 'playfield' : 'monitor');

  const percentOf = (p: GameInstallProgress) => (p.step !== 'telechargement' ? 100 : p.total > 0 ? Math.min(100, Math.floor((p.received / p.total) * 100)) : 0);

  function tileLine(entry: GameEntry): Pick<GameTileView, 'line' | 'lineIcon' | 'tone'> {
    const download = downloads.get(entry.id);
    if (download) return { line: t('Téléchargement {percent} %', { percent: percentOf(download.progress) }), lineIcon: 'download' };
    if (entry.kind === 'integre') return { line: t('Intégré'), lineIcon: 'pinball-app' };
    if (entry.kind === 'emulateur') {
      if (!installed(entry)) return { line: t('Introuvable'), lineIcon: 'alert', tone: 'bad' };
      if (entry.info?.joystick) return { line: t('Joystick ou manette'), lineIcon: 'gamepad' };
      return { line: [t('Arcade'), entry.info?.year].filter(Boolean).join(' · '), lineIcon: screenIcon(entry.screen) };
    }
    if (outdated(entry)) return { line: t('À mettre à jour'), lineIcon: 'download' };
    if (!installed(entry)) return entry.kind === 'catalogue' ? { line: t('À retélécharger'), lineIcon: 'alert', tone: 'bad' } : { line: t('Introuvable'), lineIcon: 'alert', tone: 'bad' };
    if (entry.kind === 'ajoute') return { line: t('Ajouté par toi'), lineIcon: screenIcon(entry.screen) };
    if (ownScreens(entry)) return { line: t('Tous les écrans'), lineIcon: 'screens' };
    return { line: screenName(entry.screen), lineIcon: screenIcon(entry.screen) };
  }

  function catalogLine(game: CatalogGame): Pick<GameTileView, 'line' | 'lineIcon' | 'tone'> {
    const download = downloads.get(game.id);
    if (download) return { line: t('Téléchargement {percent} %', { percent: percentOf(download.progress) }), lineIcon: 'download' };
    if (onDisk.catalog.has(game.id)) return { line: t('Installé'), lineIcon: 'check', tone: 'ok' };
    if (failures.has(game.id)) return { line: t('Installation arrêtée'), lineIcon: 'alert', tone: 'bad' };
    return { line: t('{size} à télécharger', { size: formatSize(game.size) }), lineIcon: 'download' };
  }

  /** Ce que fait la touche dans ce jeu : le nom de son action quand le jeu les donne, sinon celui de la touche. */
  const moveName = (entry: Pick<GameEntry, 'id' | 'kind' | 'profile'>, key: string): string => gameMoves(entry).find((m) => m.key === key)?.label ?? gameKeyLabel(key);

  /** Ce que fait chaque bouton dans le jeu ; un bouton de navigation hors des boutons de jeu a sa ligne, sous son nom. */
  function buttonRows(entry: Pick<GameEntry, 'id' | 'kind' | 'profile' | 'keys'>): { key: string; text: string }[] {
    const { keys, others } = gameLayoutOf(entry, host.cabinet());
    const name = (key: string) => moveName(entry, key);
    const pair = (left: GameButton, right: GameButton) => (keys[left] || keys[right] ? `${name(keys[left])} / ${name(keys[right])}` : '');
    const rows = [
      { key: t('Flippers'), text: pair('leftFlipper', 'rightFlipper') },
      { key: t('MagnaSave'), text: pair('leftMagna', 'rightMagna') },
      { key: t('Lanceur'), text: keys.plunger ? name(keys.plunger) : '' },
      { key: t('Start'), text: keys.start ? name(keys.start) : '' },
    ];
    return [...rows.filter((r) => r.text), ...others.map(([code, key]) => ({ key: keyLabel(code), text: name(key) }))];
  }

  /** Avant une partie : un bouton par ligne, puis les deux gestes d'Exit. */
  function buttonFacts(entry: GameEntry): { label: string; text: string }[] {
    const { keys, others } = gameLayoutOf(entry, host.cabinet());
    return [
      ...GAME_BUTTONS.filter((b) => b !== 'exit' && keys[b]).map((b) => ({ label: gameButtonLabel(b), text: moveName(entry, keys[b]) })),
      ...others.map(([code, key]) => ({ label: keyLabel(code), text: moveName(entry, key) })),
      ...(keys.exit ? [{ label: t('Exit, appui bref'), text: moveName(entry, keys.exit) }] : []),
      { label: t('Exit maintenu 1 s'), text: t('Quitter le jeu') },
      ...padFacts(entry),
    ];
  }

  /** Une manette est branchée : où sont le crédit, le départ et le premier bouton. */
  function padFacts(entry: GameEntry): { label: string; text: string }[] {
    const pads = padsFor(entry, host.system);
    return pads.length ? ['Digit5', 'Digit1', 'ControlLeft'].flatMap((key) => padLabelsDoing(pads, store, host.cabinet(), key).slice(0, 1).map((label) => ({ label, text: moveName(entry, key) }))) : [];
  }

  // ---------- La vue ----------

  function base(mode: GamesView['mode'], heading: string): GamesView {
    return {
      mode,
      heading,
      count: '',
      online: { on: host.online(), text: host.online() ? t('En ligne') : t('Hors ligne') },
      fronton: host.fronton(),
      tiles: [],
      current: 0,
      commands: [],
      dmd: { label: t('Jeux'), name: heading },
      dim,
      remote: { title: t('Télécommande'), text: t('Scanne pour piloter depuis ton téléphone : croix, pavé tactile et clavier.') },
    };
  }

  const k = (key: string, text: string) => ({ key, text });

  /** La page du rang `current` : ses tuiles, la case d'ajout si elle y tombe. */
  function paged(v: GamesView, tiles: GameTileView[], add: NonNullable<GamesView['add']>, current: number, add2?: NonNullable<GamesView['add2']>): void {
    const total = tiles.length + (add2 ? 2 : 1);
    const page = Math.floor(current / GAMES_PER_PAGE);
    const first = page * GAMES_PER_PAGE;
    v.tiles = tiles.slice(first, first + GAMES_PER_PAGE);
    if (tiles.length >= first && tiles.length < first + GAMES_PER_PAGE) v.add = add;
    if (add2 && tiles.length + 1 >= first && tiles.length + 1 < first + GAMES_PER_PAGE) v.add2 = add2;
    v.current = current - first;
    const pages = Math.ceil(total / GAMES_PER_PAGE);
    if (pages > 1) v.pager = { count: pages, at: page };
  }

  /** Les boutons du jeu intégré (le seul : le jeu de rythme, renderer/rythme-commun.js). */
  const builtinButtons = (entry: Pick<GameEntry, 'lanes'>) => {
    const exit = { key: t('Exit'), text: t('Pause ; maintenu 1 s : abandonner le morceau') };
    if (!entry.lanes)
      return [{ key: t('Flippers et MagnaSave'), text: t('Frapper les notes') }, { key: t('Start et Lanceur'), text: t('Deux couloirs de plus en Difficile et Virtuose') }, exit];
    // Des boutons choisis par le joueur : chacun avec son couloir.
    const source = host.cabinet();
    const layout = rhythmLayout(source, entry.lanes);
    return [...RHYTHM_ROLES.filter((role) => role !== 'nudge' && layout[role].length).map((role) => ({ key: rhythmButtonText(source, layout[role]), text: rhythmRoleLabel(role) })), exit];
  };

  /** Les gestes de la grille sur un jeu choisi ; `play` : ce que fait Valider. */
  const entryCommands = (play: string) => [k(t('Flippers'), t('Choisir')), k(t('Valider'), play), k(t('Valider maintenu 1 s'), t('Réglages')), k(t('Retour'), t('Retour à la roue'))];

  type Facts = NonNullable<GamesView['fiche']>['facts'];

  /** Ce que l'émulateur dit d'un jeu d'arcade, pour sa fiche. */
  function arcadeFacts(entry: GameEntry): Facts {
    const info = entry.info;
    const made = [info?.maker, info?.year].filter(Boolean).join(' · ');
    return [
      { icon: 'chip', label: t('Émulateur'), value: emulatorDef(entry.emulator)?.name ?? entry.emulator ?? '' },
      ...(made ? [{ icon: 'account' as const, label: t('Fabricant'), value: made }] : []),
      { icon: screenIcon(entry.screen), label: t('Écran'), value: info?.vertical ? t('{screen}, jeu vertical', { screen: screenChoice(entry.screen) }) : screenChoice(entry.screen) },
      ...(info?.joystick ? [{ icon: 'gamepad' as const, label: t('Commandes'), value: t('Joystick ou manette') }] : []),
    ];
  }

  function arcadeWhat(entry: GameEntry): string {
    if (!installed(entry)) return emulators.missing(entry);
    return entry.info?.joystick ? t('Ce jeu d’arcade demande un joystick ou une manette. Il se lance quand même : sans eux, certains gestes manqueront.') : t('Jeu d’arcade : il se joue avec les boutons de la borne ou avec une manette.');
  }

  function gridView(): GamesView {
    const list = store.games;
    const current = Math.min(at, list.length + 1);
    const entry = list[current];
    const v = base('grid', t('Jeux'));
    paged(
      v,
      list.map((g, i) => ({ ...face(g), ...tileLine(g), action: i })),
      { label: t('Ajouter un jeu'), detail: t('Catalogue ou jeu installé'), action: list.length },
      current,
      { label: t('Ajouter un émulateur'), detail: t('MAME, pour les jeux d’arcade'), action: list.length + 1, ...(host.emulatorsAttention?.() ? { attention: true } : {}) },
    );
    v.count = list.length === 1 ? t('1 jeu sur la borne') : t('{n} jeux sur la borne', { n: list.length });
    if (list.every(isBuiltinGame)) v.note = t('Aucun autre jeu pour l’instant : prends-en un au catalogue ou ajoute un jeu installé.');
    if (entry && isBuiltinGame(entry)) {
      v.fiche = {
        ...face(entry),
        what: t('Le jeu de rythme de Cyber Pinball : les notes descendent sur le playfield, au son d’un morceau.'),
        facts: [
          { icon: 'music', label: t('Musique'), value: t('Un morceau livré, et ceux du Juke-box') },
          { icon: 'screens', label: t('Écrans'), value: t('Playfield, fronton et DMD') },
        ],
        buttonsTitle: t('Dans le jeu'),
        buttons: builtinButtons(entry),
        quit: { key: t('Retour'), text: t('Depuis son accueil : quitter et revenir à la roue') },
      };
      v.commands = entryCommands(t('Jouer à {name}', { name: entry.name }));
      v.dmd = { label: t('Jeux'), name: entry.name, hint: t('Valider : jouer') };
    } else if (entry) {
      const known = entry.kind === 'catalogue' ? catalogGame(entry.id) : undefined;
      const facts: NonNullable<GamesView['fiche']>['facts'] = entry.kind === 'emulateur' ? arcadeFacts(entry) : known
        ? [
            { icon: 'account', label: t('Auteur'), value: known.author },
            { icon: 'rules', label: t('Licence'), value: known.license },
            { icon: 'drive', label: t('Taille'), value: t('{size} · version {version}', { size: formatSize(known.size), version: known.version }) },
            { icon: 'globe', label: t('Source'), value: known.page },
          ]
        : entry.exe
          ? [{ icon: 'folder', label: t('Programme'), value: path.basename(entry.exe) }]
          : [];
      facts.push(ownScreens(entry) ? { icon: 'screens', label: t('Écrans'), value: t('Le jeu choisit ses écrans') } : { icon: screenIcon(entry.screen), label: t('Écran'), value: screenChoice(entry.screen) });
      const rows = buttonRows(entry);
      v.fiche = {
        ...face(entry),
        what: known ? known.what : entry.kind === 'emulateur' ? arcadeWhat(entry) : entry.kind !== 'ajoute' ? t('Ce jeu arrive avec une prochaine version.') : installed(entry) ? t('Jeu installé sur la borne.') : t('Programme introuvable : le jeu a été déplacé ou désinstallé.'),
        facts,
        buttonsTitle: t('Dans le jeu'),
        buttons: rows.length ? rows : [{ key: t('Manette'), text: t('Le jeu lit la manette lui-même.') }],
        quit: { key: t('Exit maintenu 1 s'), text: t('En jeu : quitter et revenir à la roue') },
      };
      v.commands = entryCommands(installed(entry) || entry.kind !== 'catalogue' ? t('Jouer à {name}', { name: entry.name }) : outdated(entry) ? t('Mettre à jour') : t('Télécharger à nouveau'));
      v.dmd = { label: t('Jeux'), name: entry.name, hint: t('Valider : jouer') };
    } else if (current === list.length + 1) {
      v.addCard = { label: t('Ajouter un émulateur'), detail: t('Un émulateur fait tourner les jeux d’une autre époque : MAME pour l’arcade. Il s’installe depuis sa source officielle.') };
      v.commands = [k(t('Flippers'), t('Choisir')), k(t('Valider'), t('Ajouter un émulateur')), k(t('Retour'), t('Retour à la roue'))];
      v.dmd = { label: t('Jeux'), name: t('Émulateur'), hint: t('Valider : ajouter') };
    } else {
      v.addCard = { label: t('Ajouter un jeu'), detail: t('Prends un jeu gratuit au catalogue, ou ajoute un jeu déjà installé sur la borne.') };
      v.commands = [k(t('Flippers'), t('Choisir')), k(t('Valider'), t('Ajouter un jeu')), k(t('Retour'), t('Retour à la roue'))];
      v.dmd = { label: t('Jeux'), name: t('Ajouter'), hint: t('Valider : ajouter') };
    }
    return v;
  }

  function catalogView(): GamesView {
    const current = Math.min(catalogAt, GAME_CATALOG.length);
    const game = GAME_CATALOG[current];
    const v = base('catalog', t('Catalogue de jeux'));
    paged(
      v,
      GAME_CATALOG.map((g, i) => ({ ...catalogFace(g), ...catalogLine(g), action: i })),
      { label: t('Jeu déjà installé'), detail: t('Depuis ton PC'), action: GAME_CATALOG.length },
      current,
    );
    v.count = t('{n} jeux gratuits', { n: GAME_CATALOG.length });
    v.note = t('Jeux gratuits, téléchargés chez leur auteur. Cyber Pinball n’en héberge aucun.');
    if (!host.online()) v.banner = t('Pas de connexion Internet : le téléchargement attendra son retour.');
    v.remote = { title: t('Sur ton téléphone'), text: t('Un jeu déjà installé ? Scanne et choisis son programme depuis ton téléphone, ou ajoute-le depuis la fenêtre de bureau.') };
    const mine = freeMagna() ? [k(t('MagnaSave'), t('Mes jeux'))] : [];
    if (!game) {
      v.addCard = { label: t('Jeu déjà installé'), detail: t('Choisis le programme d’un jeu présent sur la borne.') };
      v.commands = [k(t('Flippers'), t('Choisir')), k(t('Valider'), t('Ajouter un jeu installé')), ...mine, k(t('Retour'), t('Retour aux jeux'))];
      v.dmd = { label: t('Catalogue'), name: t('Jeu installé'), hint: t('Valider : ajouter') };
      return v;
    }
    const have = onDisk.catalog.has(game.id);
    const going = downloads.has(game.id);
    v.fiche = {
      ...catalogFace(game),
      label: have ? t('Installé') : t('À télécharger'),
      what: game.what,
      facts: [
        { icon: 'account', label: t('Auteur'), value: game.author },
        { icon: 'rules', label: t('Licence'), value: game.license },
        { icon: 'drive', label: t('Taille'), value: t('{size} · version {version}', { size: formatSize(game.size), version: game.version }) },
        { icon: 'globe', label: t('Chez l’auteur'), value: game.page },
        { icon: 'check', label: t('Contrôle'), value: t('Fichier vérifié avant installation') },
      ],
      buttonsTitle: t('Dans le jeu'),
      buttons: [...buttonRows({ id: game.id, kind: 'catalogue', profile: game.profile }), { key: t('Exit maintenu 1 s'), text: t('Quitter et revenir à la roue') }],
    };
    const act = going ? t('Voir le téléchargement') : have ? t('Jouer à {name}', { name: game.name }) : t('Télécharger {name}', { name: game.name });
    v.commands = [k(t('Flippers'), t('Choisir')), k(t('Valider'), act), ...mine, k(t('Retour'), t('Retour aux jeux'))];
    v.dmd = { label: t('Catalogue'), name: game.name, hint: have ? t('Valider : jouer') : t('Valider : télécharger') };
    return v;
  }

  function downloadView(download: Download): GamesView {
    const { game, progress } = download;
    const percent = percentOf(progress);
    const order = ['telechargement', 'verification', 'installation'] as const;
    const here = order.indexOf(progress.step);
    const state = (i: number): GameStepView['state'] => (i < here ? 'done' : i === here ? 'cur' : 'todo');
    const amount = t('{received} / {total} · {percent} %', { received: formatSize(progress.received, true), total: formatSize(progress.total, true), percent });
    const v = base('download', t('Jeux'));
    v.progress = {
      ...catalogFace(game),
      title: t('Téléchargement : {name}', { name: game.name }),
      percent,
      amount,
      steps: [
        { label: t('Téléchargement chez l’auteur'), detail: here > 0 ? formatSize(progress.total, true) : amount, state: state(0) },
        { label: t('Vérification du fichier'), detail: t('Avant toute installation'), state: state(1) },
        { label: t('Installation'), detail: t('Dans ton dossier de jeux'), state: state(2) },
      ],
    };
    v.fiche = {
      ...catalogFace(game),
      label: t('Téléchargement en cours'),
      what: game.what,
      facts: [
        { icon: 'account', label: t('Auteur'), value: game.author },
        { icon: 'rules', label: t('Licence'), value: game.license },
        { icon: 'globe', label: t('Chez l’auteur'), value: game.page },
      ],
    };
    v.commands = [k(t('Retour'), t('Continuer en fond, retour au catalogue')), k(t('Valider maintenu 1 s'), t('Annuler le téléchargement'))];
    v.dmd = { label: t('Téléchargement'), name: game.name, hint: `${percent} %` };
    return v;
  }

  function closingView(entry: GameEntry): GamesView {
    const v = base('closing', t('Jeux'));
    v.progress = {
      ...face(entry),
      title: t('Fermeture : {name}', { name: entry.name }),
      steps: [
        { label: t('Fermeture demandée'), detail: t('Demande envoyée au jeu'), state: 'done' },
        { label: t('Le jeu se ferme'), detail: t('S’il ne répond pas : arrêt dans 6 s'), state: 'cur' },
        { label: t('Retour à la roue'), detail: t('Sur l’entrée Jeux'), state: 'todo' },
      ],
      note: t('Retour automatique à la roue.'),
    };
    v.dmd = { label: t('Fermeture'), name: entry.name };
    return v;
  }

  function errorView(d: Dialog): GamesView {
    const v = base('error', t('Jeux'));
    // La grille reste derrière le dialogue, assombrie, sans case choisie.
    const behind = gridView();
    v.tiles = behind.tiles;
    if (behind.add) v.add = behind.add;
    v.current = -1;
    v.dialog = { tone: d.tone, label: d.label, title: d.title, text: d.text, choices: d.choices.map((c, i) => ({ label: c.label, ...(c.detail ? { detail: c.detail } : {}), action: i })), current: d.at };
    v.commands = [k(t('Flippers'), t('Choisir')), k(t('Valider'), d.choices[d.at]?.label ?? ''), k(t('Retour'), t('Revenir'))];
    v.dmd = { label: d.label, name: d.name };
    return v;
  }

  function runningView(r: Running): GamesView {
    const v = base('running', t('Jeux'));
    const rows = buttonRows(r.entry);
    const exit = gameKeysOf(r.entry, host.cabinet()).exit;
    if (exit) rows.push({ key: t('Exit, appui bref'), text: moveName(r.entry, exit) });
    if (r.banded && r.placed) v.black = r.playfield ? 'playfield' : 'backglass';
    v.open = {
      ...face(r.entry),
      label: t('En jeu'),
      where: r.own ? t('Sur les écrans de la borne') : r.playfield ? t('Sur le playfield') : t('Sur le fronton'),
      buttonsTitle: t('Boutons de la borne'),
      buttons: rows,
      quit: { key: t('Exit maintenu 1 s'), text: t('Quitter {name}', { name: r.entry.name }), small: t('Le jeu se ferme, la roue revient.') },
      note: t('Le playfield s’assombrit après 30 secondes sans geste ; un bouton le rallume.'),
    };
    v.remote = { title: t('Sur ton téléphone'), text: t('Reprends le jeu ou quitte-le depuis ton téléphone.') };
    v.dmd = { label: r.entry.name, name: t('Exit maintenu 1 s'), hint: t('Quitter') };
    return v;
  }

  function insideView(entry: GameEntry): GamesView {
    const v = base('running', t('Jeux'));
    v.open = {
      ...face(entry),
      label: t('En jeu'),
      where: t('Sur les écrans de la borne'),
      buttonsTitle: t('Boutons de la borne'),
      buttons: builtinButtons(entry),
      quit: { key: t('Retour, à son accueil'), text: t('Quitter {name}', { name: entry.name }), small: t('Le jeu se ferme, la roue revient.') },
      note: '',
    };
    v.remote = { title: t('Sur ton téléphone'), text: t('Reprends le jeu ou quitte-le depuis ton téléphone.') };
    v.dmd = { label: t('En jeu'), name: entry.name };
    return v;
  }

  // ---------- Valider court ou tenu ----------

  function dropConfirm(): void {
    clearTimeout(confirmDown);
    confirmDown = undefined;
  }

  /** Vrai : la touche est celle de Valider, et elle est prise. */
  function confirmKey(input: { type?: string; code: string; isAutoRepeat?: boolean }, short: () => void, long: () => void): boolean {
    if (!host.keys().confirm.includes(input.code)) return false;
    if (input.type === 'keyDown') {
      if (input.isAutoRepeat || confirmDown) return true;
      confirmDown = setTimeout(() => {
        confirmDown = undefined;
        long();
      }, GAME_EXIT_HOLD_MS);
    } else if (confirmDown) {
      dropConfirm();
      short();
    }
    return true;
  }

  /** Écran ouvert par un Valider tenu : tant qu'il n'est pas relâché, il ne valide rien. */
  function waitRelease(held: boolean): (input: { type?: string; code: string }) => boolean {
    let waiting = held;
    return (input) => {
      if (!waiting) return false;
      if (host.keys().confirm.includes(input.code)) {
        if (input.type === 'keyUp') waiting = false;
        return true;
      }
      if (input.type === 'keyDown') waiting = false;
      return false;
    };
  }

  // ---------- La grille ----------

  function move(current: number, total: number, dir: -1 | 1): number {
    return (Math.min(current, total - 1) + dir + total) % total;
  }

  function activate(index: number): void {
    dropConfirm();
    at = Math.min(index, store.games.length + 1);
    const entry = store.games[at];
    if (entry) launch(entry, showGrid);
    else if (at > store.games.length) emulators.openCatalog(showGrid);
    else openCatalog();
  }

  function settingsOfCurrent(held = false): void {
    const entry = store.games[Math.min(at, store.games.length + 1)];
    if (entry) openSettings(entry.id, held);
    else if (at > store.games.length) emulators.openCatalog(showGrid);
    else openCatalog();
  }

  function gridBuilt(): Built {
    const list = store.games;
    return {
      heading: t('Jeux'),
      icon: 'gamepad',
      sections: [],
      games: gridView(),
      phone: true,
      actions: [
        ...list.map((g, i) => ({ label: t('Jouer à {name}', { name: g.name }), key: `jeu:${g.id}`, run: () => activate(i) })),
        { label: t('Ajouter un jeu'), icon: 'plus' as const, key: 'add', run: () => activate(list.length) },
        { label: t('Ajouter un émulateur'), icon: 'chip' as const, key: 'add-emulator', run: () => activate(list.length + 1) },
        { label: t('Retour à la roue'), icon: 'back' as const, key: 'back', run: () => back() },
      ],
      keysUp: true,
      keys: (input) => {
        if (confirmKey(input, () => activate(at), () => settingsOfCurrent(true))) return true;
        if (input.type !== 'keyDown') return false;
        const keys = host.keys();
        if (keys.previous.includes(input.code)) return ((at = move(at, store.games.length + 2, -1)), true);
        if (keys.next.includes(input.code)) return ((at = move(at, store.games.length + 2, 1)), true);
        if (host.zoneKeys().includes(input.code)) return (settingsOfCurrent(), true);
        return false;
      },
      back: () => (dropConfirm(), back()),
    };
  }

  function showGrid(): void {
    dropConfirm();
    dialog = undefined;
    look();
    host.library.openCustom(gridBuilt);
  }

  function showEntry(id: string): void {
    const index = store.games.findIndex((g) => g.id === id);
    if (index >= 0) at = index;
    showGrid();
  }

  // ---------- Le catalogue ----------

  function pickCatalog(index: number): void {
    dropConfirm();
    catalogAt = Math.min(index, GAME_CATALOG.length);
    const game = GAME_CATALOG[catalogAt];
    if (!game) return openAdd(openCatalog);
    if (downloads.has(game.id)) return showDownload(game.id);
    if (!isGameInstalled(gamesDir(), game)) return download(game);
    // Déjà sur le disque mais sorti de la liste : il y revient avant de jouer.
    save(addCatalogEntry(store, game, now()));
    launch(store.games.find((g) => g.id === game.id)!, openCatalog);
  }

  function catalogBuilt(): Built {
    return {
      heading: t('Catalogue de jeux'),
      icon: 'download',
      sections: [],
      games: catalogView(),
      phone: true,
      actions: [
        ...GAME_CATALOG.map((g, i) => ({ label: g.name, key: `cat:${g.id}`, run: () => pickCatalog(i) })),
        { label: t('Jeu déjà installé'), icon: 'folder' as const, key: 'add', run: () => pickCatalog(GAME_CATALOG.length) },
        { label: t('Retour aux jeux'), icon: 'back' as const, key: 'back', run: showGrid },
      ],
      keysUp: true,
      keys: (input) => {
        if (confirmKey(input, () => pickCatalog(catalogAt), () => undefined)) return true;
        if (input.type !== 'keyDown') return false;
        const keys = host.keys();
        if (keys.previous.includes(input.code)) return ((catalogAt = move(catalogAt, GAME_CATALOG.length + 1, -1)), true);
        if (keys.next.includes(input.code)) return ((catalogAt = move(catalogAt, GAME_CATALOG.length + 1, 1)), true);
        if (host.zoneKeys().includes(input.code)) return (showGrid(), true);
        return false;
      },
      back: showGrid,
    };
  }

  function openCatalog(): void {
    dropConfirm();
    dialog = undefined;
    look();
    host.library.openCustom(catalogBuilt);
  }

  // ---------- Le téléchargement ----------

  const downloadBuilds = new Map<string, () => Built>();

  function downloadBuild(id: string): () => Built {
    let build = downloadBuilds.get(id);
    if (!build) {
      build = (): Built => {
        const download = downloads.get(id);
        if (!download) return catalogBuilt();
        return {
          heading: t('Téléchargement : {name}', { name: download.game.name }),
          icon: 'download',
          sections: [],
          games: downloadView(download),
          phone: true,
          actions: [
            { label: t('Continuer en fond'), icon: 'back', key: 'back', run: openCatalog },
            { label: t('Annuler le téléchargement'), icon: 'close', key: 'cancel', run: () => cancel(id) },
          ],
          keysUp: true,
          keys: (input) => {
            if (confirmKey(input, () => undefined, () => cancel(id))) return true;
            const keys = host.keys();
            return keys.previous.includes(input.code) || keys.next.includes(input.code);
          },
          back: openCatalog,
        };
      };
      downloadBuilds.set(id, build);
    }
    return build;
  }

  function showDownload(id: string): void {
    dropConfirm();
    host.library.openCustom(downloadBuild(id));
  }

  function cancel(id: string): void {
    const download = downloads.get(id);
    if (!download) return;
    download.cancelled = true;
    download.abort.abort();
    openCatalog();
  }

  function download(game: CatalogGame): void {
    if (downloads.has(game.id)) return showDownload(game.id);
    failures.delete(game.id);
    const state: Download = { game, abort: new AbortController(), progress: { step: 'telechargement', received: 0, total: game.size } };
    downloads.set(game.id, state);
    const job = host.downloads?.track({
      id: `jeu-${game.id}`,
      kind: 'game',
      title: tLater('Jeu : {name}', { name: game.name }),
      source: { kind: 'http', label: new URL(game.url).hostname },
      files: [{ ref: game.url, name: game.name, bytes: game.size, part: gameDownloadPart(gamesDir(), game.id) }],
      back: { screen: 'jeux' },
      resumable: true,
    });
    // Arrêté dans le gestionnaire (pause, annulation) : le motif dit s'il faut garder ce qui est reçu.
    job?.signal.addEventListener('abort', () => state.abort.abort(job.signal.reason), { once: true });
    showDownload(game.id);
    let drawn = 0;
    const onProgress = (progress: GameInstallProgress) => {
      const fresh = progress.step !== state.progress.step;
      state.progress = progress;
      if (progress.step === 'telechargement') job?.progress(progress.received, progress.total);
      if (!fresh && Date.now() - drawn < PROGRESS_EVERY_MS) return;
      drawn = Date.now();
      host.library.changed();
    };
    /** Le joueur regarde ce téléchargement : sa fin change d'écran ; sinon elle ne dérange pas. */
    const end = (then: () => void) => {
      const watching = host.library.showing(downloadBuild(game.id));
      downloads.delete(game.id);
      if (watching) then();
      else host.library.changed();
    };
    void install(game, gamesDir(), { signal: state.abort.signal, onProgress }).then(
      (target) => {
        job?.done([{ index: 0, file: target }]);
        save(addCatalogEntry(store, game, now()));
        end(() => showEntry(game.id));
      },
      (error: unknown) => {
        const reason: GameInstallFailure = state.cancelled || job?.signal.aborted ? 'annule' : error instanceof GameInstallError ? error.reason : 'reseau';
        log(`Jeux : installation de ${game.id} arrêtée (${reason}) : ${(error as Error).message}`); // i18n-ignore : journal
        if (reason === 'annule') {
          downloads.delete(game.id);
          // Annulé par le joueur : rien n'est gardé. Mis en pause ou fermé : repris la fois suivante.
          if (state.cancelled) {
            dropGameDownload(gamesDir(), game.id);
            job?.cancel();
          }
          return host.library.changed();
        }
        job?.fail(DOWNLOAD_REASON[reason], (error as Error).message);
        failures.set(game.id, reason);
        end(() => showDialog(installDialog(game, reason)));
      },
    );
  }

  // ---------- Les erreurs ----------

  function errorBuilt(): Built {
    const d = dialog;
    if (!d) return gridBuilt();
    const run = (i: number) => {
      dialog = undefined;
      d.choices[i]?.run();
    };
    return {
      heading: d.label,
      icon: 'alert',
      sections: [],
      games: errorView(d),
      phone: true,
      actions: d.choices.map((c, i) => ({ label: c.label, ...(c.detail ? { detail: c.detail } : {}), icon: c.icon, key: `choix:${i}`, run: () => run(i) })),
      keys: (input) => {
        const keys = host.keys();
        if (keys.confirm.includes(input.code)) {
          if (!input.isAutoRepeat) run(d.at);
          return true;
        }
        if (keys.previous.includes(input.code)) return ((d.at = move(d.at, d.choices.length, -1)), true);
        if (keys.next.includes(input.code)) return ((d.at = move(d.at, d.choices.length, 1)), true);
        return false;
      },
      back: () => ((dialog = undefined), d.back()),
    };
  }

  function showDialog(next: Omit<Dialog, 'at'>): void {
    dropConfirm();
    dialog = { ...next, at: 0 };
    host.library.openCustom(errorBuilt);
  }

  function installDialog(game: CatalogGame, reason: GameInstallFailure): Omit<Dialog, 'at'> {
    const text: Record<Exclude<GameInstallFailure, 'annule'>, [string, string]> = {
      reseau: [t('Le téléchargement a échoué'), t('La source du jeu ne répond pas. Ce qui est déjà reçu est gardé ; tu peux réessayer plus tard.')],
      empreinte: [t('Le fichier reçu n’est pas celui prévu'), t('Le fichier diffère de celui du catalogue. Il a été supprimé ; rien n’a été installé. Tu peux revenir au catalogue ou réessayer.')],
      archive: [t('L’archive du jeu est illisible'), t('Rien n’a été installé. Tu peux revenir au catalogue ou réessayer.')],
      admin: [t('Ce jeu demande les droits d’administrateur'), t('La demande Windows ne se commande pas avec les boutons de la borne. Rien n’a été installé.')],
    };
    const [title, what] = text[reason === 'annule' ? 'reseau' : reason];
    return {
      tone: 'bad',
      label: t('Installation arrêtée'),
      title,
      text: what,
      name: game.name,
      choices: [
        { label: t('Retour au catalogue'), icon: 'back', run: openCatalog },
        { label: t('Réessayer'), detail: t('Télécharger à nouveau et vérifier le fichier'), icon: 'refresh', run: () => download(game) },
      ],
      back: openCatalog,
    };
  }

  function launchDialog(entry: GameEntry, reason: GameEndReason, detail: string | undefined, after: () => void, home: () => void): Omit<Dialog, 'at'> {
    const known = entry.kind === 'catalogue' ? catalogGame(entry.id) : undefined;
    const retour = { label: t('Retour aux jeux'), icon: 'back' as const, run: home };
    const change = { label: t('Changer le programme'), detail: t('Depuis ton téléphone ou la fenêtre de bureau'), icon: 'folder' as const, run: () => void changeProgram(entry.id, home) };
    const again = known ? [{ label: t('Télécharger à nouveau'), icon: 'download' as const, run: () => download(known) }] : [];
    const own = store.games.some((g) => g.id === entry.id && g.kind === 'ajoute') ? [change] : [];
    const frame = { tone: 'bad' as const, label: t('Lancement impossible'), name: entry.name, back: home };
    if (reason === 'admin')
      return { ...frame, title: t('Ce jeu demande les droits d’administrateur'), text: t('La demande Windows ne se commande pas avec les boutons de la borne. Choisis une version du jeu qui fonctionne sans droits d’administrateur.'), choices: [...own, retour] };
    if (reason === 'absent')
      return { ...frame, title: t('Le programme du jeu est introuvable'), text: known ? t('Des fichiers du jeu manquent.') : t('Il a été déplacé ou désinstallé.'), choices: [...again, ...own, retour] };
    if (reason === 'bloque')
      return { ...frame, label: t('Fermeture impossible'), title: t('Le jeu ne se ferme pas'), text: t('Windows n’a pas pu l’arrêter. Ferme-le au bureau, ou redémarre la borne.'), choices: [retour] };
    return {
      ...frame,
      title: t('Le jeu n’a pas démarré'),
      text: detail ? t('Il s’est arrêté aussitôt ({detail}). Vérifie qu’il se lance au bureau.', { detail }) : t('Il s’est arrêté aussitôt. Vérifie qu’il se lance au bureau.'),
      choices: [{ label: t('Réessayer'), icon: 'refresh', run: () => play(entry, after, home) }, ...own, retour],
    };
  }

  // ---------- La partie ----------

  function wake(): void {
    lastGesture = Date.now();
    if (dim) {
      dim = false;
      host.library.changed();
    }
    clearTimeout(dimTimer);
    dimTimer = setTimeout(() => {
      if (!running || Date.now() - lastGesture < GAME_DIM_MS) return;
      dim = true;
      host.library.changed();
    }, GAME_DIM_MS);
    dimTimer.unref?.();
  }

  function runningBuilt(): Built {
    const r = running;
    if (!r) return gridBuilt();
    return {
      heading: r.entry.name,
      icon: 'gamepad',
      sections: [],
      games: runningView(r),
      phone: true,
      actions: [
        { label: t('Reprendre le jeu'), icon: 'play', key: 'front', run: () => r.session.front() },
        { label: t('Quitter {name}', { name: r.entry.name }), icon: 'exit', key: 'quit', run: quit },
      ],
      keys: (input) => {
        const keys = host.keys();
        if (keys.confirm.includes(input.code)) {
          if (!input.isAutoRepeat) r.session.front();
          return true;
        }
        // Exit ne quitte que tenu (jeux-lancement.ts), même quand le front-end a le premier plan.
        return keys.exit.includes(input.code) || keys.previous.includes(input.code) || keys.next.includes(input.code);
      },
      back: quit,
    };
  }

  function closingBuilt(): Built {
    if (!closing) return gridBuilt();
    return {
      heading: t('Fermeture : {name}', { name: closing.name }),
      icon: 'gamepad',
      sections: [],
      games: closingView(closing),
      actions: [{ label: t('Fermeture en cours'), icon: 'clock', key: 'wait', run: () => undefined }],
      keys: () => true,
      back: () => undefined,
    };
  }

  function quit(): void {
    if (!running || running.session.closing) return;
    closing = running.entry;
    running.session.quit();
    host.library.openCustom(closingBuilt);
  }

  // ---------- Un jeu intégré ----------

  function insideBuilt(): Built {
    const i = inside;
    if (!i) return gridBuilt();
    const resume = () => void i.game.open(i.closed);
    return {
      heading: i.entry.name,
      icon: 'gamepad',
      sections: [],
      games: insideView(i.entry),
      phone: true,
      actions: [
        { label: t('Reprendre le jeu'), icon: 'play', key: 'front', run: resume },
        { label: t('Quitter {name}', { name: i.entry.name }), icon: 'exit', key: 'quit', run: () => i.game.close() },
      ],
      // Le jeu a le focus ; ce qui arrive ici malgré tout le ramène devant, sans rien faire bouger dessous.
      keys: (input) => {
        const keys = host.keys();
        if (keys.confirm.includes(input.code)) {
          if (!input.isAutoRepeat) resume();
          return true;
        }
        return keys.exit.includes(input.code) || keys.previous.includes(input.code) || keys.next.includes(input.code);
      },
      back: () => i.game.close(),
    };
  }

  function playBuiltin(entry: GameEntry, game: BuiltinGame, after: () => void, home: () => void): void {
    let configuring = false;
    const opened = {
      entry,
      game,
      options: {
        ...(entry.lanes ? { lanes: entry.lanes } : {}),
        configure: () => {
          configuring = true;
          game.close();
        },
      },
      closed: () => {
        // Fermé par le front-end (une partie de flipper se lance) : ni premier plan ni écran.
        if (inside !== opened) return;
        inside = undefined;
        host.played?.({ type: usageTypeOfGameEntry(entry.kind), seconds: (now().getTime() - startedAt) / 1000, crashed: false });
        // Ses boutons réglés, Retour ramène au jeu, qui les a pris.
        if (configuring) return openLanes(entry.id, () => play(store.games.find((g) => g.id === entry.id) ?? entry, after, home));
        after();
      },
    };
    inside = opened;
    const startedAt = now().getTime();
    if (!game.open(opened.closed, opened.options)) {
      inside = undefined;
      return host.library.openNotice(t('Jeux'), [t('Aucun écran pour ouvrir {name}.', { name: entry.name })], home);
    }
    host.silence();
    if (store.games.some((g) => g.id === entry.id)) save(updateGameEntry(store, entry.id, { lastPlayed: now().toISOString() }));
    host.library.openCustom(insideBuilt);
  }

  // ---------- Avant la partie ----------

  /** Valider sur un jeu : ses boutons d'abord, quand c'est le front-end qui les lui envoie. */
  function launch(entry: GameEntry, from: () => void): void {
    dropConfirm();
    const program = entry.kind === 'emulateur' || ((entry.kind === 'catalogue' || entry.kind === 'ajoute') && entry.profile !== 'aucun');
    if (running || inside || !program || !installed(entry)) return play(entry);
    openReady(entry.id, from);
  }

  function openReady(id: string, from: () => void): void {
    const build = (): Built => {
      const entry = store.games.find((g) => g.id === id);
      if (!entry) return gridBuilt();
      const show = () => host.library.openCustom(build);
      return {
        heading: entry.name,
        subheading: t('Avant de jouer'),
        icon: 'gamepad',
        ...(entry.kind === 'catalogue' && catalogGame(entry.id)?.firstRun ? { lead: catalogGame(entry.id)?.firstRun } : {}),
        // 'spec' : les actions dans une colonne commune, au même bord d'une ligne à l'autre.
        sections: [{ kind: 'spec', rows: buttonFacts(entry) }],
        variant: 'facts',
        actions: [
          { label: t('Jouer'), icon: 'play', key: 'play', run: () => play(entry) },
          { label: t('Changer les boutons'), icon: 'button', key: 'keys', opens: false as const /* écran propre à un jeu (donnée) */, run: () => openButtons(id, show) },
          { label: t('Retour'), icon: 'back', key: 'back', run: from },
        ],
        back: from,
      };
    };
    host.library.openCustom(build);
  }

  /** Les boutons d'un jeu : par action quand le jeu les nomme (choisir l'action, appuyer sur le bouton), sinon touche par touche. */
  function openButtons(id: string, from: () => void): void {
    const first = store.games.find((g) => g.id === id);
    if (first && isBuiltinGame(first)) return openLanes(id, from);
    if (!first || !gameMoves(first).length) return openCommands(id, from);
    const build = (): Built => {
      const entry = store.games.find((g) => g.id === id);
      if (!entry) return gridBuilt();
      const moves = gameMoves(entry);
      // Un autre modèle de commandes choisi dans le détail : le jeu ne nomme plus ses actions.
      if (!moves.length) return { heading: t('Changer les boutons'), subheading: entry.name, icon: 'button', sections: [], actions: [{ label: t('Modèle et touches'), icon: 'keyboard', key: 'detail', opens: false as const /* écran propre à un jeu (donnée) */, run: () => openCommands(id, show) }, { label: t('Retour'), icon: 'back', key: 'back', run: from }], back: from };
      const { keys, others } = gameLayoutOf(entry, host.cabinet());
      const arcade = entry.kind === 'emulateur';
      const pads = padsFor(entry, host.system);
      const doing = (key: string) => [...GAME_BUTTONS.filter((b) => keys[b] === key).map((b) => (b === 'exit' ? t('Exit, appui bref') : gameButtonLabel(b))), ...others.filter(([, k]) => k === key).map(([code]) => keyLabel(code)), ...padLabelsDoing(pads, store, host.cabinet(), key)].join(', ');
      const changed = Boolean(entry.keys && Object.keys(entry.keys).length);
      return {
        heading: t('Changer les boutons'),
        subheading: entry.name,
        icon: 'button',
        lead: arcade ? t('Choisis une action, puis appuie sur le bouton de la borne ou de la manette qui doit la faire. Une manette se règle pour tous les jeux d’arcade.') : t('Choisis une action, puis appuie sur le bouton qui doit la faire.'),
        sections: [],
        actions: [
          ...moves.map((move) => ({ label: move.label, activeChoice: doing(move.key) || t('Aucun bouton'), icon: MOVE_ICONS[move.key] ?? ('button' as const), key: `action:${move.key}`, opens: false as const /* geste : capture d'un bouton */, run: () => openCapture(id, move, show) })),
          changed
            ? { label: t('Boutons conseillés'), detail: t('Revenir aux boutons prévus pour ce jeu'), icon: 'refresh' as const, key: 'reset', run: () => (save(updateGameEntry(store, id, { keys: undefined })), show()) }
            : { label: t('Boutons conseillés'), detail: t('Ce jeu les a déjà'), icon: 'refresh' as const, tone: 'quiet' as const, key: 'reset', run: () => undefined },
          ...(arcade && store.manettes ? [{ label: t('Boutons conseillés de la manette'), detail: t('Dans tous les jeux d’arcade'), icon: 'gamepad' as const, key: 'reset-pad', run: () => (save({ ...store, manettes: undefined }), show()) }] : []),
          ...(arcade && store.games.filter((g) => g.kind === 'emulateur').length > 1
            ? [
                arcadeKeysShared(store, id)
                  ? { label: t('Les mêmes dans tous les jeux d’arcade'), detail: t('C’est déjà le cas'), icon: 'chip' as const, tone: 'quiet' as const, key: 'share', run: () => undefined }
                  : { label: t('Les mêmes dans tous les jeux d’arcade'), detail: t('Donner ces boutons de la borne à tous tes jeux d’arcade'), icon: 'chip' as const, key: 'share', run: () => (save(shareArcadeKeys(store, id)), show()) },
              ]
            : []),
          { label: t('Modèle et touches'), detail: t('Réglage détaillé, bouton par bouton'), icon: 'keyboard' as const, key: 'detail', opens: false as const /* écran propre à un jeu (donnée) */, run: () => openCommands(id, show) },
          { label: t('Retour'), icon: 'back' as const, key: 'back', run: from },
        ],
        back: from,
      };
    };
    const show = () => host.library.openCustom(build);
    show();
  }

  /** Les boutons de Diapason : un couloir, puis le bouton qui le joue (rythme-boutons.ts). */
  function openLanes(id: string, from: () => void): void {
    const build = (): Built => {
      const entry = store.games.find((g) => g.id === id);
      if (!entry) return gridBuilt();
      const source = host.cabinet();
      const layout = rhythmLayout(source, entry.lanes);
      const choose = (role: RhythmRole) =>
        capture(id, rhythmRoleLabel(role), show, (code) => {
          if (code === buttonKeys(source?.buttons).exit) return t('Exit met le morceau en pause et l’abandonne : il garde ce rôle. Choisis un autre bouton.');
          if (WINDOWS_VOLUME_KEYS.includes(code)) return t('Windows règle toujours le son avec cette touche. Choisis un autre bouton.');
          const lanes = assignRhythmButton(source, entry.lanes, role, code);
          if (lanes !== entry.lanes) save(updateGameEntry(store, id, { lanes }));
          return undefined;
        });
      return {
        heading: t('Changer les boutons'),
        subheading: entry.name,
        icon: 'button',
        lead: t('Choisis un couloir, puis appuie sur le bouton qui doit le jouer. Un bouton de volume choisi ici ne règle plus le son pendant un morceau.'),
        sections: [],
        actions: [
          ...RHYTHM_ROLES.map((role) => {
            const note = rhythmRoleNote(role);
            return { label: rhythmRoleLabel(role), activeChoice: rhythmButtonText(source, layout[role]) || t('Aucun bouton'), ...(note ? { detail: note } : {}), icon: LANE_ICONS[role], key: `couloir:${role}`, run: () => choose(role) };
          }),
          entry.lanes
            ? { label: t('Boutons conseillés'), detail: t('Revenir aux boutons prévus pour ce jeu'), icon: 'refresh' as const, key: 'reset', run: () => (save(updateGameEntry(store, id, { lanes: undefined })), show()) }
            : { label: t('Boutons conseillés'), detail: t('Ce jeu les a déjà'), icon: 'refresh' as const, tone: 'quiet' as const, key: 'reset', run: () => undefined },
          { label: t('Retour'), icon: 'back' as const, key: 'back', run: from },
        ],
        back: from,
      };
    };
    const show = () => host.library.openCustom(build);
    show();
  }

  function openCapture(id: string, move: GameMove, from: () => void): void {
    capture(id, move.label, from, (code) => {
      const entry = store.games.find((g) => g.id === id);
      if (!entry) return undefined;
      const source = host.cabinet();
      const button = gameButtonOf(source, code);
      const padded = button ? undefined : takePadButton(store, padsFor(entry, host.system), source, code, move.key);
      if (padded) {
        save(padded);
        return undefined;
      }
      if (!button) return t('{key} ne peut pas servir dans un jeu. Choisis un autre bouton de la borne.', { key: keyLabel(code) });
      const layout = gameLayoutOf(entry, source);
      const changes = assignGameKey(layout.keys, button, move.key, layout.others.map(([, key]) => key));
      if (Object.keys(changes).length) save(updateGameEntry(store, id, { keys: { ...entry.keys, ...changes } }));
      return undefined;
    });
  }

  /** L'écran qui attend un bouton : tant qu'il est affiché, un bouton de volume ou du mode nuit ne fait que se choisir. */
  let capturing: (() => Built) | undefined;

  /** Le prochain bouton relâché est pris par `assign`, qui rend pourquoi il le refuse ; tenu une seconde, il annule. */
  function capture(id: string, heading: string, from: () => void, assign: (code: string) => string | undefined): void {
    let pending: { code: string; timer: ReturnType<typeof setTimeout> } | undefined;
    let refused: string | undefined;
    const drop = () => {
      clearTimeout(pending?.timer);
      pending = undefined;
    };
    const cancel = () => (drop(), from());
    const take = (code: string) => {
      refused = assign(code);
      if (refused) return host.library.changed();
      from();
    };
    const build = (): Built => ({
      heading,
      subheading: store.games.find((g) => g.id === id)?.name ?? t('Jeux'),
      icon: 'button',
      lead:
        store.games.find((g) => g.id === id)?.kind === 'emulateur'
          ? t('Appuie sur le bouton de la borne ou de la manette qui doit faire cette action. Maintiens un bouton 1 s pour annuler.')
          : t('Appuie sur le bouton de la borne qui doit faire cette action. Maintiens un bouton 1 s pour annuler.'),
      sections: refused ? [{ rows: [{ text: refused, tone: 'warning' }] }] : [],
      actions: [{ label: t('Annuler'), icon: 'back', key: 'back', run: cancel }],
      keysUp: true,
      keys: (input) => {
        if (input.type === 'keyDown') {
          if (input.isAutoRepeat || pending) return true;
          pending = {
            code: input.code,
            timer: setTimeout(() => {
              pending = undefined;
              if (host.library.showing(build)) from();
            }, GAME_EXIT_HOLD_MS),
          };
          return true;
        }
        // Relâché sans avoir été pressé ici (le Valider qui a ouvert l'écran) : rien.
        if (pending?.code !== input.code) return true;
        drop();
        take(input.code);
        return true;
      },
      back: cancel,
    });
    capturing = build;
    host.library.openCustom(build);
  }

  // ---------- La partie d'un programme ----------

  /** `after` : où revenir après la partie (la roue) ; `home` : d'où elle a été lancée (retour d'une erreur). */
  function play(entry: GameEntry, after: () => void = () => back(), home: () => void = showGrid): void {
    dropConfirm();
    if (running) return host.library.openCustom(runningBuilt);
    if (inside) {
      inside.game.open(inside.closed);
      return host.library.openCustom(insideBuilt);
    }
    const builtin = entry.kind === 'integre' ? host.builtin?.(entry.module ?? '') : undefined;
    if (builtin) return playBuiltin(entry, builtin, after, home);
    if (entry.kind === 'integre') return host.library.openNotice(entry.name, [t('Ce jeu arrive avec une prochaine version.')], home);
    if (entry.kind === 'emulateur' && !emulators.ready(entry)) return host.library.openNotice(entry.name, [emulators.missing(entry)], home);
    const known = entry.kind === 'catalogue' ? catalogGame(entry.id) : undefined;
    if (known && !isGameInstalled(gamesDir(), known)) return download(known);
    let turned: { rect: ScreenRect; leave(): unknown } | undefined;
    // Un jeu qui active lui-même les écrans de la borne reçoit la taille du playfield : ni écran choisi, ni rotation, ni fenêtre déplacée.
    const own = ownScreens(entry);
    let rect = own ? host.screen('playfield') ?? host.screen('backglass') : host.screen(entry.screen);
    let playfield = own ? Boolean(host.screen('playfield')) : entry.screen === 'playfield' && Boolean(rect);
    if (playfield && !own) {
      turned = host.portrait();
      if (turned) rect = turned.rect;
    }
    if (!rect) {
      rect = host.screen('backglass') ?? host.screen('playfield');
      playfield = !host.screen('backglass');
    }
    if (!rect) return host.library.openNotice(t('Jeux'), [t('Aucun écran pour ouvrir {name}.', { name: entry.name })], home);
    // Un jeu qui ne sait pas remplir un autre format garde le sien, centré entre deux bandes noires.
    const frame = gameFrame(entry, rect);
    const banded = frame.width < rect.width || frame.height < rect.height;
    const source = host.cabinet();
    const emulated = entry.kind === 'emulateur' ? emulators.launch(entry, { source, native: padIsNative(entry, host.system) }) : undefined;
    const program = entry.kind === 'emulateur' ? emulated : gameLaunch(entry, gamesDir(), frame);
    if (!program) {
      turned?.leave();
      return showDialog(launchDialog(entry, 'absent', undefined, after, home));
    }
    // Jeux de Feraswheel : leurs boutons et leur écran sont posés avant chaque lancement (jeux-feraswheel.ts).
    if (known?.unity) for (const problem of prepareFeraswheelGame({ id: known.id, unity: known.unity }, gameInstallDir(gamesDir(), known.id))) log(`Jeux : réglage de ${entry.name} impossible : ${problem}`); // i18n-ignore : journal
    const session = startGame(program, frame, { system: host.system, log, ...(own ? { keepWindows: true } : {}), ...(host.timing ? { timing: host.timing } : {}) });
    const failed = (end: GameEnd) => showDialog(launchDialog(entry, end.reason, end.reason === 'echec' ? end.detail : undefined, after, home));
    // Refus immédiat (programme absent, élévation) : rien ne tourne. Ni partie, ni boutons repris, ni
    // indication de sortie (l'écran se redessine avant que la fin soit connue) : seul le message suit.
    if (session.pid === undefined) {
      void session.done.then((end) => {
        log(`Jeux : ${entry.name} non lancé (${end.reason}${end.detail ? `, ${end.detail}` : ''})`); // i18n-ignore : journal
        turned?.leave();
        host.takeForeground();
        failed(end);
      });
      return;
    }
    host.silence();
    const startedAt = now().getTime();
    const phone = host.phone;
    const wire = emulated?.wire ?? {};
    const layout = wireLayout(gameLayoutOf(entry, source), wire);
    const pads = padReader(entry, () => store, { system: host.system, source, sensors: host.sensors?.() ?? [] }, wire);
    const stop = watchGameButtons({
      source,
      bindings: gameBindings(source, layout.keys, layout.others),
      ...(pads ? { pads } : {}),
      system: host.system,
      gameHasFocus: () => session.hasFocus(),
      quit,
      // Un téléphone attend d'être accepté (codes comparés à l'écran) : Valider accepte, Retour (ou Exit) refuse.
      intercept: (button, code) => {
        if (!phone?.pending()) return false;
        const nav = navigationButtons(source);
        if (code === nav.confirm) phone.accept();
        else if (code === nav.back || button === 'exit') phone.refuse();
        else return false;
        return true;
      },
      activity: wake,
      log,
    });
    const r: Running = { entry, session, stop, rect: frame, playfield, own, hintUntil: Date.now() + APP_EXIT_HINT_MS, banded, placed: false };
    running = r;
    if (store.games.some((g) => g.id === entry.id)) save(updateGameEntry(store, entry.id, { lastPlayed: now().toISOString() }));
    setTimeout(() => host.library.changed(), APP_EXIT_HINT_MS + 100).unref?.();
    wake();
    host.library.openCustom(runningBuilt);
    void session.shown.then((placed) => {
      r.placed = placed;
      host.library.changed();
    });
    void session.done.then((end) => {
      host.played?.({ type: usageTypeOfGameEntry(entry.kind, Boolean(known?.unity)), seconds: (now().getTime() - startedAt) / 1000, crashed: false });
      stop();
      clearTimeout(dimTimer);
      dim = false;
      if (running === r) running = undefined;
      closing = undefined;
      turned?.leave();
      // Arrêté par le front-end (une partie de flipper se lance, il se ferme) : ni premier plan ni écran.
      if (closedOutside.delete(session)) return;
      host.takeForeground();
      if (end.reason === 'fini' || end.reason === 'quitte') after();
      else failed(end);
    });
  }

  // ---------- Ajouter un jeu installé ----------

  async function pickProgram(): Promise<string | undefined> {
    const paths = await host.library.pick({ title: t('Choisir le programme du jeu'), icon: 'folder', purpose: tLater('Ajout d’un jeu'), mode: 'file', start: 'desktop', filter: { label: t('Programmes'), extensions: ['exe'] } });
    return paths?.[0];
  }

  const adminLines = () => [t('Un jeu qui demande les droits d’administrateur ne se lance pas depuis la borne.')];

  async function changeProgram(id: string, then: () => void): Promise<void> {
    const exe = await pickProgram();
    if (!exe) return then();
    if (needsAdmin(exe)) return host.library.openNotice(t('Changer le programme'), adminLines(), then);
    save(updateGameEntry(store, id, { exe }));
    then();
  }

  function openAdd(from: () => void): void {
    dropConfirm();
    const found = host.shortcuts().filter((s) => !store.games.some((g) => g.exe && g.exe.toLowerCase() === s.exe.toLowerCase()));
    const build = (): Built => ({
      heading: t('Ajouter un jeu installé'),
      icon: 'plus',
      lead: t('Le programme reste à sa place : Cyber Pinball ne le copie pas et ne le désinstallera jamais.'),
      sections: [],
      actions: [
        {
          label: t('Parcourir la borne…'),
          detail: t('Choisir le programme du jeu (.exe)'),
          icon: 'folder',
          key: 'browse',
          run: async () => {
            const exe = await pickProgram();
            if (!exe) return host.library.openCustom(build);
            preview(exe, path.basename(exe, path.extname(exe)), () => host.library.openCustom(build));
          },
        },
        ...found.map((s) => ({ label: s.name, detail: t('Trouvé sur la borne · {file}', { file: path.basename(s.exe) }), key: `lien:${s.exe}`, run: () => preview(s.exe, s.name, () => host.library.openCustom(build)) })),
        { label: t('Retour'), icon: 'back', key: 'back', run: from },
      ],
      back: from,
    });
    host.library.openCustom(build);
  }

  const imagePath = (file: string) => path.join(gamesImageDir(host.dataDir), file);
  const dropImage = (file: string | undefined) => {
    if (file) fs.rmSync(imagePath(path.basename(file)), { force: true });
  };

  function keepImage(write: (to: string) => void, suffix: string): string | undefined {
    const file = `jeu-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}${suffix}`;
    try {
      fs.mkdirSync(gamesImageDir(host.dataDir), { recursive: true });
      write(imagePath(file));
      return file;
    } catch (error) {
      log(`Jeux : image non gardée (${(error as Error).message})`); // i18n-ignore : journal
      return undefined;
    }
  }

  async function iconFile(exe: string): Promise<string | undefined> {
    const png = await host.icon(exe).catch(() => undefined);
    return png?.length ? keepImage((to) => fs.writeFileSync(to, png), '-icone.png') : undefined;
  }

  async function pickImage(): Promise<string | undefined> {
    const paths = await host.library.pick({ title: t('Choisir l’image du jeu'), icon: 'image', purpose: tLater('Image d’un jeu'), mode: 'file', start: 'desktop', filter: { label: t('Images'), extensions: IMAGE_EXTENSIONS } });
    const from = paths?.[0];
    if (!from) return undefined;
    const ext = path.extname(from).slice(1).toLowerCase();
    return IMAGE_EXTENSIONS.includes(ext) ? keepImage((to) => fs.copyFileSync(from, to), `.${ext}`) : undefined;
  }

  const nextProfile = (profile: GameProfile) => GAME_PROFILES[(GAME_PROFILES.indexOf(profile) + 1) % GAME_PROFILES.length]!;
  const otherScreen = (screen: GameScreen): GameScreen => (screen === 'playfield' ? 'backglass' : 'playfield');

  function preview(exe: string, name: string, from: () => void): void {
    if (needsAdmin(exe)) return host.library.openNotice(t('Ajouter un jeu installé'), adminLines(), from);
    const draft: { name: string; profile: GameProfile; screen: GameScreen; image?: string; own?: boolean } = { name: name.slice(0, 40), profile: 'plateforme', screen: 'backglass' };
    let left = false;
    const show = () => host.library.openCustom(build);
    const leave = () => {
      left = true;
      dropImage(draft.image);
      from();
    };
    const asEntry = (): GameEntry => ({ id: 'essai', kind: 'ajoute', name: draft.name, exe, profile: draft.profile, screen: draft.screen, hideJoystick: draft.profile !== 'aucun', added: now().toISOString() });
    const build = (): Built => ({
      heading: draft.name,
      subheading: t('Ajouter un jeu installé'),
      icon: 'gamepad',
      sections: [{ kind: 'facts', rows: [{ label: t('Programme'), text: path.basename(exe) }, { label: t('Image'), text: draft.own ? t('Une image choisie') : draft.image ? t('Icône du jeu') : t('Dessin du modèle') }] }],
      variant: 'facts',
      actions: [
        {
          label: t('Ajouter à la borne'),
          icon: 'check',
          key: 'add',
          run: () => {
            left = true;
            const r = addOwnEntry(store, { name: draft.name, exe, profile: draft.profile, screen: draft.screen, ...(draft.image ? { image: draft.image } : {}) }, now());
            save(r.store);
            showEntry(r.id);
          },
        },
        {
          label: t('Nom'),
          activeChoice: draft.name,
          icon: 'edit',
          key: 'name',
          run: () =>
            host.library.openPrompt(t('Nom'), t('Nom affiché'), draft.name, (typed) => {
              if (typed?.trim()) draft.name = typed.trim().slice(0, 40);
              show();
            }),
        },
        {
          label: t('Choisir une image…'),
          icon: 'image',
          key: 'image',
          run: async () => {
            const file = await pickImage();
            if (file) {
              dropImage(draft.image);
              draft.image = file;
              draft.own = true;
            }
            show();
          },
        },
        { label: t('Modèle de commandes'), activeChoice: gameProfileLabel(draft.profile), detail: t('Valider : {choice}', { choice: gameProfileLabel(nextProfile(draft.profile)) }), icon: 'button', key: 'profile', run: () => ((draft.profile = nextProfile(draft.profile)), show()) },
        { label: t('Écran du jeu'), activeChoice: screenChoice(draft.screen), detail: t('Valider : {choice}', { choice: screenChoice(otherScreen(draft.screen)) }), icon: 'screens', key: 'screen', run: () => ((draft.screen = otherScreen(draft.screen)), show()) },
        { label: t('Essayer maintenant'), detail: t('Exit maintenu 1 s pour revenir ici'), icon: 'play', key: 'try', run: () => play(asEntry(), show, show) },
        { label: t('Retour'), icon: 'back', key: 'back', run: leave },
      ],
      back: leave,
    });
    show();
    void iconFile(exe).then((file) => {
      if (left || draft.own) return dropImage(file);
      draft.image = file;
      host.library.changed();
    });
  }

  // ---------- Réglages d'un jeu ----------

  function openSettings(id: string, confirmHeld = false): void {
    dropConfirm();
    const keys = waitRelease(confirmHeld);
    const build = (): Built => {
      const entry = store.games.find((g) => g.id === id);
      if (!entry) return { heading: t('Jeux'), sections: [], actions: [{ label: t('Retour aux jeux'), icon: 'back', key: 'back', run: showGrid }], back: showGrid };
      const show = () => host.library.openCustom(build);
      const set = (patch: Parameters<typeof updateGameEntry>[2]) => (save(updateGameEntry(store, id, patch)), show());
      const own = entry.kind === 'ajoute';
      const listed = own || entry.kind === 'emulateur';
      const place = store.games.length > 1 ? [{ label: t('Place dans la liste'), detail: t('Valider, puis Flippers pour déplacer'), icon: 'sort' as const, key: 'place', opens: false as const /* geste : déplacer */, run: () => openMove(id, show) }] : [];
      const leave = { label: t('Retour aux jeux'), icon: 'back' as const, key: 'back', run: showGrid };
      const frame = { heading: entry.name, subheading: t('Réglages'), icon: 'gear' as const, sections: [], keysUp: true, keys, back: showGrid };
      // Livré avec le logiciel : il se règle chez lui, et ne se retire pas.
      if (isBuiltinGame(entry)) return { ...frame, lead: t('Le son et l’image de {name} se règlent dans le jeu, à « Décalage du son et de l’image ».', { name: entry.name }), actions: [{ label: t('Commandes'), activeChoice: entry.lanes ? t('Changées') : t('Conseillées'), detail: t('Les boutons de la borne dans ce jeu'), icon: 'button' as const, key: 'keys', opens: false as const /* écran propre à un jeu (donnée) */, run: () => openButtons(id, show) }, ...place, leave] };
      return {
        ...frame,
        actions: [
          ...(ownScreens(entry) ? [] : [{ label: t('Écran du jeu'), activeChoice: screenChoice(entry.screen), detail: t('Valider : {choice}', { choice: screenChoice(otherScreen(entry.screen)) }), icon: 'screens' as const, key: 'screen', run: () => set({ screen: otherScreen(entry.screen) }) }]),
          { label: t('Commandes'), activeChoice: !gameMoves(entry).length ? gameProfileLabel(entry.profile) : entry.keys && Object.keys(entry.keys).length ? t('Changées') : t('Conseillées'), detail: entry.kind === 'emulateur' ? t('Les boutons de la borne et de la manette') : t('Les boutons de la borne dans ce jeu'), icon: 'button', key: 'keys', opens: false as const /* écran propre à un jeu (donnée) */, run: () => openButtons(id, show) },
          ...(entry.kind === 'emulateur'
            ? [{ label: t('Manette'), activeChoice: entry.padNative ? t('Lue par MAME') : t('Lue par Cyber Pinball'), detail: entry.padNative ? t('Pour un volant, une boule ou un stick fin, réglés dans MAME') : t('Ses boutons se règlent dans « Commandes »'), icon: 'gamepad' as const, key: 'joystick', run: () => set({ padNative: entry.padNative ? undefined : true }) }]
            : [{ label: t('Manette de la borne'), activeChoice: entry.hideJoystick ? t('Cachée au jeu') : t('Laissée au jeu'), detail: t('Le capteur de secousses ne doit pas diriger le jeu'), icon: 'gamepad' as const, key: 'joystick', run: () => set({ hideJoystick: !entry.hideJoystick }) }]),
          ...(own
            ? [
                {
                  label: t('Nom'),
                  activeChoice: entry.name,
                  icon: 'edit' as const,
                  key: 'name',
                  run: () =>
                    host.library.openPrompt(t('Nom'), t('Nom affiché'), entry.name, (typed) => {
                      if (typed?.trim()) save(updateGameEntry(store, id, { name: typed.trim().slice(0, 40) }));
                      show();
                    }),
                },
                {
                  label: t('Choisir une image…'),
                  icon: 'image' as const,
                  key: 'image',
                  run: async () => {
                    const file = await pickImage();
                    if (file) {
                      dropImage(entry.image);
                      save(updateGameEntry(store, id, { image: file }));
                    }
                    show();
                  },
                },
                { label: t('Changer le programme'), activeChoice: path.basename(entry.exe ?? ''), icon: 'folder' as const, key: 'exe', run: () => changeProgram(id, show) },
              ]
            : []),
          ...place,
          listed
            ? { label: t('Retirer de la liste'), detail: entry.kind === 'emulateur' ? t('Le fichier du jeu reste dans son dossier') : t('Le programme reste sur la borne'), icon: 'trash' as const, tone: 'error' as const, key: 'remove', run: () => confirmRemove(entry, show) }
            : { label: t('Désinstaller'), detail: t('Tes sauvegardes restent sur la borne'), icon: 'trash' as const, tone: 'error' as const, key: 'remove', run: () => confirmRemove(entry, show) },
          leave,
        ],
      };
    };
    host.library.openCustom(build);
  }

  function confirmRemove(entry: GameEntry, from: () => void): void {
    const own = entry.kind === 'ajoute' || entry.kind === 'emulateur';
    host.library.openCustom(() => ({
      heading: own ? t('Retirer {name} ?', { name: entry.name }) : t('Désinstaller {name} ?', { name: entry.name }),
      icon: 'trash',
      lead: own ? (entry.kind === 'emulateur' ? t('Il quitte la liste. Le fichier du jeu reste dans son dossier.') : t('Il quitte la liste. Le programme reste sur la borne.')) : t('Le jeu est effacé du disque. Tes sauvegardes restent sur la borne.'),
      sections: [],
      actions: [
        { label: t('Annuler'), icon: 'back', key: 'back', run: from },
        {
          label: own ? t('Retirer de la liste') : t('Désinstaller'),
          icon: 'trash',
          tone: 'error',
          key: 'remove',
          run: () => {
            try {
              if (!own) uninstallCatalogGame(gamesDir(), entry.id);
            } catch (error) {
              log(`Jeux : désinstallation de ${entry.id} impossible (${(error as Error).message})`); // i18n-ignore : journal
              return host.library.openNotice(t('Désinstaller'), [t('Des fichiers du jeu sont encore utilisés. Ferme le jeu, puis recommence.')], from);
            }
            dropImage(entry.image);
            save(removeGameEntry(store, entry.id));
            at = 0;
            showGrid();
          },
        },
      ],
      back: from,
    }));
  }

  function openMove(id: string, from: () => void): void {
    at = Math.max(0, store.games.findIndex((g) => g.id === id));
    const shift = (delta: -1 | 1) => {
      save(moveGameEntry(store, id, delta));
      at = store.games.findIndex((g) => g.id === id);
    };
    const build = (): Built => {
      const v = gridView();
      const name = store.games[at]?.name ?? '';
      v.banner = t('Déplace {name} avec les flippers, puis appuie sur Valider.', { name });
      v.commands = [k(t('Flippers'), t('Déplacer')), k(t('Valider'), t('Garder cette place'))];
      delete v.add;
      return {
        heading: t('Place dans la liste'),
        icon: 'sort',
        sections: [],
        games: v,
        actions: [
          { label: t('Avancer'), icon: 'move-left', key: 'before', run: () => (shift(-1), host.library.openCustom(build)) },
          { label: t('Reculer'), icon: 'move-right', key: 'after', run: () => (shift(1), host.library.openCustom(build)) },
          { label: t('Garder cette place'), icon: 'check', key: 'done', run: from },
        ],
        keys: (input) => {
          const keys = host.keys();
          if (keys.previous.includes(input.code)) return (shift(-1), true);
          if (keys.next.includes(input.code)) return (shift(1), true);
          if (keys.confirm.includes(input.code)) {
            if (!input.isAutoRepeat) from();
            return true;
          }
          return false;
        },
        back: from,
      };
    };
    host.library.openCustom(build);
  }

  /** Une icône par bouton : sans elle, chaque ligne ne montrerait que la coche de sa valeur. */
  const BUTTON_ICONS = { leftFlipper: 'chevron-left', rightFlipper: 'chevron-right', leftMagna: 'move-left', rightMagna: 'move-right', plunger: 'plunger', start: 'start', exit: 'exit' } as const satisfies Record<GameButton, string>;

  function openCommands(id: string, from: () => void): void {
    const build = (): Built => {
      const entry = store.games.find((g) => g.id === id);
      if (!entry) return gridBuilt();
      const show = () => host.library.openCustom(build);
      const keys = gameKeysOf(entry, host.cabinet());
      return {
        heading: t('Commandes'),
        subheading: entry.name,
        icon: 'button',
        lead: t('Choisis un modèle, puis ajuste chaque bouton. Les appuis sont envoyés au jeu en touches du clavier, sans rien installer.'),
        sections: [],
        actions: [
          {
            label: t('Modèle'),
            icon: 'gamepad' as const,
            activeChoice: gameProfileLabel(entry.profile),
            detail: t('Valider : {choice}', { choice: gameProfileLabel(nextProfile(entry.profile)) }),
            key: 'profile',
            // Un autre modèle repart de ses touches ; « Aucun » rend la manette au jeu.
            run: () => {
              const profile = nextProfile(entry.profile);
              save(updateGameEntry(store, id, { profile, keys: undefined, hideJoystick: profile !== 'aucun' }));
              show();
            },
          },
          ...GAME_BUTTONS.map((button) => ({ label: gameButtonLabel(button), icon: BUTTON_ICONS[button], activeChoice: gameKeyLabel(keys[button]), key: `bouton:${button}`, opens: false as const /* geste : capture d'un bouton */, run: () => openKey(id, button, show) })),
          { label: t('Exit maintenu 1 s'), icon: 'lock' as const, detail: t('Toujours réservé : il quitte le jeu'), tone: 'quiet' as const, key: 'hold', run: () => undefined },
          { label: t('Retour'), icon: 'back' as const, key: 'back', run: from },
        ],
        back: from,
      };
    };
    host.library.openCustom(build);
  }

  function openKey(id: string, button: GameButton, from: () => void): void {
    const entry = store.games.find((g) => g.id === id);
    if (!entry) return from();
    const current = gameKeysOf(entry, host.cabinet())[button];
    const choices = GAME_KEY_CHOICES.includes(current) ? GAME_KEY_CHOICES : [current, ...GAME_KEY_CHOICES];
    host.library.openCustom(
      () => ({
        heading: gameButtonLabel(button),
        subheading: entry.name,
        icon: 'keyboard',
        lead: t('La touche que le jeu reçoit quand tu appuies sur ce bouton.'),
        sections: [],
        actions: [
          ...choices.map((code) => ({
            label: gameKeyLabel(code),
            ...(code === current ? { activeChoice: t('Choisie') } : {}),
            key: `touche:${code}`,
            run: () => {
              save(updateGameEntry(store, id, { keys: { ...entry.keys, [button]: code } }));
              from();
            },
          })),
          { label: t('Retour'), icon: 'back' as const, key: 'back', run: from },
        ],
        back: from,
      }),
      choices.indexOf(current),
    );
  }

  // ---------- Le médaillon ----------

  function poster(): MedallionPosterView {
    const list = store.games;
    const last = [...list].filter((g) => g.lastPlayed).sort((a, b) => b.lastPlayed!.localeCompare(a.lastPlayed!))[0];
    // Un seul nom en titre : une liste de noms à la suite serait rognée sur l'affiche.
    const featured = last ?? list[0];
    const others = list.length - 1;
    // Rien de joué et rien d'ajouté : le catalogue reste annoncé à côté du jeu livré.
    const detail = last
      ? socialAgo(last.lastPlayed!, now())
      : list.every(isBuiltinGame)
        ? t('et {n} jeux gratuits au catalogue', { n: GAME_CATALOG.length })
        : others === 1
          ? t('et un autre jeu')
          : others > 1
            ? t('et {n} autres jeux', { n: others })
            : undefined;
    return {
      edition: t('À côté du flipper'),
      label: t('Ta borne joue à autre chose.'),
      title: t('Jeux'),
      stats: list.length === 1 ? t('1 jeu sur la borne') : t('{n} jeux sur la borne', { n: list.length }),
      empty: list.length === 0,
      eyebrow: last ? t('Dernier joué') : t('Pour commencer'),
      heading: featured ? featured.name : t('{n} jeux gratuits au catalogue', { n: GAME_CATALOG.length }),
      ...(detail ? { detail } : {}),
      tagline: t('Commandés par les boutons de la borne.'),
      start: t('Valider'),
      open: t('Ouvrir les jeux'),
    };
  }

  return {
    open(to) {
      back = to;
      retire();
      store = loadGames(host.dataDir);
      at = 0;
      dialog = undefined;
      emulators.photographAll();
      if (running) host.library.openCustom(running.session.closing ? closingBuilt : runningBuilt);
      else if (inside) host.library.openCustom(insideBuilt);
      else showGrid();
    },
    poster,
    card: () => ({ title: t('Jeux'), subtitle: store.games.length === 1 ? t('1 jeu') : t('{n} jeux', { n: store.games.length }) }),
    running: () => running?.entry ?? inside?.entry,
    capturing: () => Boolean(capturing && host.library.showing(capturing)),
    exitHint: () => (running && Date.now() < running.hintUntil ? { text: appExitHint(GAME_EXIT_HOLD_MS), rect: running.rect } : undefined),
    close: () => {
      if (inside) {
        const { game } = inside;
        inside = undefined;
        game.close();
      }
      if (!running) return;
      closedOutside.add(running.session);
      running.stop();
      running.session.kill();
    },
    dispose() {
      this.close();
      dropConfirm();
      for (const d of downloads.values()) d.abort.abort('stop');
      emulators.dispose();
    },
  };
}
