// Médias dans les fenêtres du menu :
// ce que chaque rôle affiche pour une table, l'adresse par laquelle le rendu lit
// le fichier, les dossiers que cette adresse peut atteindre, le réglage « médias
// pendant la partie » et les erreurs de lecture remontées par le rendu.
//
// Tout ce qui se décide ici est testable sans Electron ; app/src/media-protocol.ts
// sert les fichiers, app/renderer/media.js les affiche.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { b2sCacheDir, b2sImages } from './b2simage';
import { romAudioDir } from './romaudio';
import { DEFAULT_ARCADE_HOURS, normalizeArcadeHours, type ArcadeHoursSettings } from './arcadehours';
import { DEFAULT_NIGHT_MODE, normalizeNightMode, type NightModeSettings } from './modenuit';
import { DEFAULT_DMD_COLOR, normalizeDmdColor } from './dmdcolor';
import { DEFAULT_FULLDMD_BACKDROP, isFullDmdBackdropMode, type FullDmdBackdropMode } from './fulldmdbackdrop';
import { DEFAULT_FRONT_GRILLE, normalizeFrontGrille, type FrontGrilleSettings } from './grillefronton';
import { t } from './i18n';
import { DEFAULT_INTRO_SETTINGS, normalizeIntroSettings, type IntroSettings } from './intro';
import { DEFAULT_JUKEBOX_VISUALIZER, isVisualizerMode, type JukeboxVisualizerMode } from './jukebox-visualizer';
import { DEFAULT_JUKEBOX_AUDIO, normalizeJukeboxAudio, type JukeboxAudioSettings } from './jukebox-audio';
import { layoutOf } from './locations';
import { MEDIADB_QUALITY_SETTINGS, type MediaDbQualitySetting } from './mediadb';
import { NOTICES_MODES, type NoticesMode } from './notices';
import {
  MEDIA_TYPES,
  MediaDimensionCache,
  mediaKind,
  mediaMemory,
  mediaTurn,
  resolveMedia,
  resolveRoleMedia,
  roleMediaType,
  servedTableMediaDirs,
  type B2sImageKind,
  type MediaFallback,
  type MediaSource,
  type MediaTurn,
  type MediaType,
  type ResolvedMedia,
  type RomAudioProvider,
} from './medias';
import { ROLES, type Cabinet, type FlipperEdge, type RoleId, type Rotation } from './model';
import { companion } from './tablefiles';
import type { TableEntry } from './tables';
import { START_TABLES, TABLE_ORDERS, WHEEL_STARTS, type StartTable, type TableOrder, type WheelStart } from './tableorder';
import { tableBaseName } from './tables';
import type { Medallion } from './jukebox-screens';
import { DEFAULT_MEDALLION_ORDER, MEDALLION_ORDER_VERSION, ORDER_CATALOGUE_AFTER_ARENA, normalizeMedallionOrder } from './wheelmedallions';

// ---------------------------------------------------------------------------
// Adresse des fichiers

/** Protocole par lequel les fenêtres du menu lisent les médias (app/src/media-protocol.ts). */
export const MEDIA_SCHEME = 'cyber-media';

/**
 * Adresse d'un média pour le rendu. Le chemin complet est encodé d'un bloc ;
 * `?v=` change avec la date et la taille du fichier, pour qu'un média remplacé
 * sous le même nom ne soit pas repris du cache de Chromium.
 */
export function mediaUrl(file: string): string {
  const full = path.resolve(file);
  let version = '';
  try {
    const stat = fs.statSync(full);
    version = `?v=${Math.round(stat.mtimeMs).toString(36)}-${stat.size.toString(36)}`;
  } catch {
    // Fichier disparu entre la recherche et l'adresse : le rendu signalera l'erreur de lecture.
  }
  return mediaAddress(full, version);
}

/** Assemblage de l'adresse (le seul endroit où elle s'écrit). */
function mediaAddress(full: string, version: string): string {
  return `${MEDIA_SCHEME}://fichier/${encodeURIComponent(full)}${version}`; // i18n-ignore : adresse technique du protocole
}

/**
 * Même adresse que mediaUrl quand la taille et la date sont déjà connues (lecture d'un dossier) : aucune lecture du disque,
 * ce qui permet de la donner à chaque ligne d'une liste en construisant l'écran, même sur une clé USB lente.
 */
export function mediaUrlKnown(file: string, size: number, mtimeMs: number): string {
  return mediaAddress(path.resolve(file), `?v=${Math.round(mtimeMs).toString(36)}-${size.toString(36)}`);
}

/** Chemin désigné par une adresse de mediaUrl, ou undefined si elle n'en est pas une. */
export function mediaPathFromUrl(url: string): string | undefined {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== `${MEDIA_SCHEME}:` || parsed.hostname !== 'fichier') return undefined;
  let file: string;
  try {
    file = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  } catch {
    return undefined;
  }
  if (!file || file.includes('\0') || !path.isAbsolute(file)) return undefined;
  return path.resolve(file);
}

/** Extensions servies : celles que le catalogue accepte pour un type, et rien d'autre. */
export const SERVED_MEDIA_EXTENSIONS: ReadonlySet<string> = new Set(MEDIA_TYPES.flatMap((t) => t.formats));

const CONTENT_TYPES: Record<string, string> = {
  png: 'image/png',
  apng: 'image/apng',
  webp: 'image/webp',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  bmp: 'image/bmp',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  flac: 'audio/flac',
  wav: 'audio/wav',
  // Fichiers du Juke-box (jukebox-files.ts), lus un par un (media-protocol.ts, allowJukebox).
  mkv: 'video/x-matroska',
  mov: 'video/quicktime',
  aac: 'audio/aac',
  oga: 'audio/ogg',
  opus: 'audio/ogg',
};

export function mediaContentType(file: string): string {
  return CONTENT_TYPES[path.extname(file).slice(1).toLowerCase()] ?? 'application/octet-stream';
}

/** Dossiers absolus déjà normalisés : isServedMedia compare le fichier demandé à tous ceux des tables, à chaque requête de la roue. */
const normalizedDirs = new Map<string, string>();
function normDir(p: string): string {
  const known = normalizedDirs.get(p);
  if (known !== undefined) return known;
  const full = path.resolve(p).replace(/[\\/]+$/, '');
  const norm = process.platform === 'win32' ? full.toLowerCase() : full;
  // Un chemin relatif dépend du dossier courant : jamais gardé.
  if (path.isAbsolute(p)) {
    if (normalizedDirs.size >= 50_000) normalizedDirs.clear();
    normalizedDirs.set(p, norm);
  }
  return norm;
}

function sameDir(a: string, b: string): boolean {
  return normDir(a) === normDir(b);
}

/**
 * Le protocole sert-il ce fichier ? Il doit être directement dans un des dossiers
 * autorisés (pas dans un sous-dossier : la recherche des médias n'y descend jamais),
 * avec une extension de média. Le chemin est normalisé avant la comparaison :
 * « medias\..\..\x.png » sort du dossier et est refusé. Un flux de données
 * alternatif (« x.png:flux ») n'a pas d'extension de média et est refusé aussi.
 */
export function isServedMedia(file: string, allowedDirs: readonly string[]): boolean {
  if (!file || file.includes('\0') || !path.isAbsolute(file)) return false;
  const full = path.resolve(file);
  if (!SERVED_MEDIA_EXTENSIONS.has(path.extname(full).slice(1).toLowerCase())) return false;
  const dir = path.dirname(full);
  return allowedDirs.some((allowed) => sameDir(dir, allowed));
}

/**
 * Dossiers que le protocole peut lire : medias\ de chaque table et ses médias fabriqués
 * (servedTableMediaDirs), <racine>\media\ (défauts de la borne),le cache des images du .directb2s et les musiques tirées des ROM
 * (romaudio.ts : leur dossier seul, pas celui de travail de PinMAME). Les affichages par défaut sont
 * dessinés par le rendu (fallback.js) : aucun fichier de l'application à servir.
 */
export function allowedMediaDirs(opts: { root?: string; dataDir: string; tables: readonly TableEntry[] }): string[] {
  // La liste ne change qu'avec le tableau des tables (remplacé à chaque relecture) : gardée pour lui, tant que sa longueur et ses dossiers racine restent.
  const key = `${opts.root ?? ''}|${opts.dataDir}|${opts.tables.length}`;
  const kept = allowedDirsOf.get(opts.tables);
  if (kept && kept.key === key) return kept.dirs;
  const dirs = computeAllowedMediaDirs(opts);
  allowedDirsOf.set(opts.tables, { key, dirs });
  return dirs;
}

const allowedDirsOf = new WeakMap<readonly TableEntry[], { key: string; dirs: string[] }>();

function computeAllowedMediaDirs(opts: { root?: string; dataDir: string; tables: readonly TableEntry[] }): string[] {
  const dirs = opts.tables.flatMap(servedTableMediaDirs);
  if (opts.root) dirs.push(layoutOf(opts.root).media);
  dirs.push(b2sCacheDir(opts.dataDir));
  dirs.push(romAudioDir(opts.dataDir));
  return [...new Map(dirs.map((d) => [path.resolve(d).toLowerCase(), d])).values()];
}

// ---------------------------------------------------------------------------
// Ce que montre chaque rôle

/** Textes des affichages par défaut (app/renderer/fallback.js). */
export interface MediaCard {
  title: string;
  manufacturer?: string;
  year?: number;
}

export interface MediaView {
  role: RoleId;
  /** Type demandé ; `found` : celui du fichier (FullDMD à la place de DMD…). */
  type: MediaType;
  found?: MediaType;
  /** DMD ou FullDMD d'après la forme du fichier (ResolvedMedia.shape). */
  shape?: 'DMD' | 'FullDMD';
  source: MediaSource;
  /** Absent : affichage par défaut. */
  url?: string;
  kind?: 'image' | 'video';
  /** `cover` pour le fond du playfield, `fill` (étiré) pour le fronton, `contain` sur fond noir ailleurs. */
  fit: 'cover' | 'contain' | 'fill';
  /** Rotation horaire dans le repère de l'écran (fenêtre non pivotée). */
  rotation: Rotation;
  /**
   * Média orientable dont les dimensions n'ont pas pu être lues : le rendu
   * recalcule la rotation d'après la taille réelle de l'image ou de la vidéo.
   */
  orient?: { edge: FlipperEdge; turn: MediaTurn };
  fallback?: MediaFallback;
  card: MediaCard;
  /** Affichage par défaut de Cyber Pinball (defaultMediaView) : l'écran ne parle d'aucune table. */
  brand?: boolean;
  /**
   * Vidéo du fronton dont le son s'entend (menu-audio.js) : Date.now() du début de sa boucle,
   * sur lequel le rendu cale l'image (media.js).
   */
  since?: number;
}

/** Bord des flippers dans l'image Windows du playfield, d'après la rotation du menu. */
export function edgeOfRotation(rotation: Rotation): FlipperEdge {
  return ({ 0: 'bottom', 90: 'left', 180: 'top', 270: 'right' } as const)[rotation];
}

export function mediaCard(table: TableEntry): MediaCard {
  return { title: table.title, manufacturer: table.manufacturer, year: table.year };
}

/** Résultat de resolveMedia mis en forme pour le rendu. */
export function toMediaView(table: TableEntry, role: RoleId, resolved: ResolvedMedia, edge: FlipperEdge): MediaView {
  const kind = resolved.kind === 'image' || resolved.kind === 'video' ? resolved.kind : undefined;
  const view: MediaView = {
    role,
    type: resolved.type,
    found: resolved.foundType,
    ...(resolved.shape && { shape: resolved.shape }),
    source: resolved.source,
    fit: resolved.fit ?? (role === 'playfield' ? 'cover' : 'contain'),
    rotation: resolved.rotation,
    card: mediaCard(table),
  };
  // Un son (ou un format inconnu) ne s'affiche pas : repli, comme sans fichier.
  if (resolved.file && kind) {
    view.url = mediaUrl(resolved.file);
    view.kind = kind;
    const orientable = MEDIA_TYPES.find((t) => t.type === resolved.type)?.orientable;
    if (orientable && !resolved.dimensions) {
      view.orient = { edge, turn: mediaTurn(mediaMemory(table.info), resolved.type) };
    }
  } else {
    view.source = 'fallback';
    view.fallback = resolved.fallback ?? MEDIA_TYPES.find((t) => t.type === resolved.type)?.fallback ?? 'none';
    view.rotation = 0;
  }
  return view;
}

/**
 * Affichage par défaut de Cyber Pinball sur l'écran d'un rôle, quand l'écran ouvert ne parle
 * d'aucune table (menu système, réglages, aide, messages : screensTable de menumoments.ts).
 * C'est l'affichage par défaut du rôle sans titre de jeu, qui dessine la marque (app/renderer/fallback.js) :
 * fronton « CYBER PINBALL » sous son verre fumé, afficheur avec le logo et la marque en points
 * (DMD ou FullDMD selon son écran), topper avec le logo et la marque, plateau en verre fumé.
 * Jamais un fichier : ni image, ni vidéo, ni son d'une table ne reste à l'écran.
 */
export function defaultMediaView(role: RoleId, cabinet?: Cabinet): MediaView {
  const type = roleMediaType(role, cabinet);
  return {
    role,
    type,
    source: 'fallback',
    fallback: MEDIA_TYPES.find((t) => t.type === type)?.fallback ?? 'none',
    fit: role === 'playfield' ? 'cover' : 'contain',
    rotation: 0,
    card: { title: '' },
    brand: true,
  };
}

export interface MenuMediaOptions {
  root: string | undefined;
  dataDir: string;
  /** Modèle de la borne : choix DMD ou FullDMD selon les proportions de l'écran. */
  cabinet?: Cabinet;
  /** Rotation de la mise en page du playfield (menuRotation) : donne le bord des flippers. */
  rotation: Rotation;
  allowed?(table: TableEntry): boolean;
  served?(table: TableEntry, file: string): void;
  /** Extraire l'image du .directb2s en tâche de fond (défaut : oui). */
  b2s?: boolean;
  /** Musique tirée de la ROM (romaudio.ts) : repli de la musique du jeu. */
  romAudio?: RomAudioProvider;
  /** Le rôle dmd montre le DMD seul (Grille du fronton) : lu à chaque résolution, invalidate() au changement. */
  dmdOnly?: () => boolean;
  /** Une image du .directb2s vient d'être extraite : l'état est à renvoyer aux fenêtres. */
  onChange?: () => void;
  /** Durée de vie des résultats : filet quand le guet des dossiers (mediawatch.ts) est impossible (défaut : 10 s). */
  ttlMs?: number;
  now?: () => number;
}

/**
 * Image du .directb2s d'une table. `stale` : médias changés depuis (invalidate), le
 * .directb2s est relu en tâche de fond ; en attendant, l'image d'avant reste montrée
 * (jamais de repli intercalé, qui ferait clignoter le fronton).
 */
type B2sEntry = { state: 'pending' | 'done'; backglass?: string; dmd?: string; stale?: boolean };

function isRole(what: RoleId | MediaType): what is RoleId {
  return ROLES.some((r) => r.id === what);
}

/**
 * Médias du menu : résolution mémorisée par table et par type, image du
 * .directb2s extraite une table à la fois en tâche de fond, dimensions gardées en
 * cache sur disque.
 */
export class MenuMedias {
  private readonly memo = new Map<string, { at: number; value: ResolvedMedia }>();
  private readonly b2s = new Map<string, B2sEntry>();
  private readonly queue: { key: string; file: string }[] = [];
  private extracting = false;
  private readonly dimensions: MediaDimensionCache;
  private readonly edge: FlipperEdge;
  private readonly now: () => number;

  constructor(private readonly opts: MenuMediaOptions) {
    this.dimensions = new MediaDimensionCache(opts.root ? MediaDimensionCache.fileFor(opts.root) : undefined);
    this.edge = edgeOfRotation(opts.rotation);
    this.now = opts.now ?? Date.now;
  }

  /** Média d'un rôle pour une table (dmd : DMD ou FullDMD selon son écran). */
  roleMedia(table: TableEntry, role: RoleId): MediaView {
    if (this.opts.allowed?.(table) === false) return this.defaultMedia(role);
    return toMediaView(table, role, this.resolve(table, role), this.edge);
  }

  /** Affichage par défaut de Cyber Pinball sur l'écran d'un rôle (defaultMediaView), DMD ou FullDMD selon la borne. */
  defaultMedia(role: RoleId): MediaView {
    return defaultMediaView(role, this.opts.cabinet);
  }

  /** Média d'un type donné sur l'écran d'un rôle : la vidéo de chargement (Loading) du playfield. */
  typeMedia(table: TableEntry, role: RoleId, type: MediaType): MediaView {
    if (this.opts.allowed?.(table) === false) return this.defaultMedia(role);
    return toMediaView(table, role, this.resolve(table, type), this.edge);
  }

  /** Logo du jeu pour la liste du menu, s'il existe (sinon le titre en texte). */
  wheel(table: TableEntry): string | undefined {
    if (this.opts.allowed?.(table) === false) return undefined;
    const resolved = this.resolve(table, 'Wheel');
    return resolved.file && resolved.kind === 'image' ? mediaUrl(resolved.file) : undefined;
  }

  /** Musique du jeu (Audio) ou son de lancement (AudioLaunch) : adresse du fichier, s'il existe. */
  sound(table: TableEntry, type: 'Audio' | 'AudioLaunch'): string | undefined {
    if (this.opts.allowed?.(table) === false) return undefined;
    const resolved = this.resolve(table, type);
    return resolved.file && resolved.kind === 'audio' ? mediaUrl(resolved.file) : undefined;
  }

  /**
   * Musique du jeu selon son origine : `music`, déclarée (un fichier Audio), ou `romMusic`, tirée
   * de la ROM faute de fichier. menuSound les place de part et d'autre du son du fronton.
   */
  music(table: TableEntry): { music?: string; romMusic?: string } {
    const url = this.sound(table, 'Audio');
    if (!url) return {};
    return this.resolve(table, 'Audio').source === 'rom' ? { romMusic: url } : { music: url };
  }

  /** Dossiers servis par le protocole pour ces tables. */
  allowedDirs(tables: readonly TableEntry[]): string[] {
    return allowedMediaDirs({ root: this.opts.root, dataDir: this.opts.dataDir, tables });
  }

  /**
   * Oublie les résultats (tables relues, médias ajoutés, remplacés ou supprimés, guet des
   * dossiers : mediawatch.ts) ; les .directb2s déjà lus seront relus, un ajouté trouvé.
   */
  invalidate(): void {
    this.memo.clear();
    for (const entry of this.b2s.values()) if (entry.state === 'done') entry.stale = true;
  }

  /** Écrit le cache des dimensions. */
  save(): void {
    try {
      this.dimensions.save();
    } catch {
      // Racine en lecture seule : le cache se refera.
    }
  }

  /** `what` : un rôle (playfield, dmd…) ou un type (Wheel, Loading, Audio…) ; les deux ne se confondent pas. */
  private resolve(table: TableEntry, what: RoleId | MediaType): ResolvedMedia {
    const key = `${table.file.toLowerCase()}|${what}`;
    const known = this.memo.get(key);
    const ttl = this.opts.ttlMs ?? 10_000;
    if (known && this.now() - known.at < ttl) {
      if (known.value.file) this.opts.served?.(table, known.value.file);
      return known.value;
    }
    const options = {
      cabinet: this.opts.cabinet,
      flipperEdge: this.edge,
      dimensions: this.dimensions,
      b2sImage: this.opts.b2s === false ? undefined : (t: TableEntry, kind: B2sImageKind) => this.b2sImage(t, kind),
      romAudio: this.opts.romAudio,
      dmdOnly: this.opts.dmdOnly?.(),
    };
    // Sans racine (bac à sable vide) : pas de défauts de la borne, les médias des tables restent lus.
    const root = this.opts.root ?? path.join(this.opts.dataDir, 'sans-racine');
    const value = isRole(what) ? resolveRoleMedia(table, root, what, options) : resolveMedia(table, root, what, options);
    this.memo.set(key, { at: this.now(), value });
    if (value.file) this.opts.served?.(table, value.file);
    return value;
  }

  /** Point d'accroche de resolveMedia (étape 4) : synchrone, l'extraction se fait à part. */
  private b2sImage(table: TableEntry, kind: B2sImageKind): string | undefined {
    const key = table.file.toLowerCase();
    const entry = this.b2s.get(key);
    if (entry && !entry.stale) return entry[kind];
    const base = tableBaseName(table.file);
    const file = companion(table.folder, base, table.id.includes('/'), '.directb2s');
    if (!file) {
      this.b2s.set(key, { state: 'done' });
      return undefined;
    }
    // Relecture : l'image d'avant reste montrée jusqu'à la fin (le cache des images la rend vite).
    this.b2s.set(key, { state: 'pending', backglass: entry?.backglass, dmd: entry?.dmd });
    this.queue.push({ key, file });
    void this.extractNext();
    return entry?.[kind];
  }

  /** Une extraction à la fois : un .directb2s fait souvent des dizaines de Mo. */
  private async extractNext(): Promise<void> {
    if (this.extracting) return;
    const job = this.queue.shift();
    if (!job) return;
    this.extracting = true;
    try {
      const images = await b2sImages(job.file, b2sCacheDir(this.opts.dataDir));
      const before = this.b2s.get(job.key);
      const after = { state: 'done' as const, backglass: images.backglass?.file, dmd: images.dmd?.file };
      this.b2s.set(job.key, after);
      // Rendu redemandé seulement si l'image a changé (relecture après invalidate : souvent la même).
      if (before?.backglass !== after.backglass || before?.dmd !== after.dmd) {
        for (const k of [...this.memo.keys()]) if (k.startsWith(`${job.key}|`)) this.memo.delete(k);
        this.opts.onChange?.();
      }
    } catch {
      // Illisible (copie en cours) : l'image d'avant reste ; le prochain changement relira.
      const before = this.b2s.get(job.key);
      this.b2s.set(job.key, { state: 'done', backglass: before?.backglass, dmd: before?.dmd });
    } finally {
      this.extracting = false;
      void this.extractNext();
    }
  }

  /** Extractions encore à faire (pour les essais). */
  get pendingB2s(): number {
    return this.queue.length + (this.extracting ? 1 : 0);
  }
}

// ---------------------------------------------------------------------------
// Prospectus et règles, sur demande depuis la fiche (§ 5.2, moment « fiche »)

/** Types montrés page par page depuis la fiche d'une table. */
export const SHEET_PAGE_TYPES = ['GameInfo', 'GameHelp'] as const;
export type SheetPageType = (typeof SHEET_PAGE_TYPES)[number];

/** Une page du prospectus ou des règles, telle que le rendu la lit. */
export interface SheetPage {
  url: string;
  kind: 'image' | 'video';
}

/**
 * Pages du prospectus (GameInfo) ou des règles (GameHelp) d'une table, dans l'ordre de
 * resolveMedia (la page sans numéro d'abord). Vide : la fiche dessine le repli du
 * catalogue (fiche générée depuis le .info, commandes de la partie).
 */
export function sheetPages(table: TableEntry, root: string | undefined, dataDir: string, type: SheetPageType): SheetPage[] {
  const resolved = resolveMedia(table, root ?? path.join(dataDir, 'sans-racine'), type);
  return resolved.files.flatMap((file) => {
    const kind = mediaKind(file);
    return kind === 'image' || kind === 'video' ? [{ url: mediaUrl(file), kind }] : [];
  });
}

// ---------------------------------------------------------------------------
// Réglage « médias pendant la partie » (§ 5.4)

/** Écrans libres pendant une partie : média animé, première image figée, ou noir. */
export type GameMediaMode = 'animated' | 'still' | 'off';

export const GAME_MEDIA_MODES: readonly GameMediaMode[] = ['still', 'animated', 'off'];

export const GAME_MEDIA_LABELS: Record<GameMediaMode, string> = {
  get animated() {
    return t('animés');
  },
  get still() {
    return t('figés');
  },
  get off() {
    return t('éteints');
  },
};

/** Son du mode attente : coupé, ou réduit (ATTRACT_SOUND_FACTOR de menumoments.ts). */
export type AttractSound = 'muted' | 'reduced';

/**
 * Présentation des tables dans le menu : une des roues de logos dessinées pour le menu
 * (Médaillons par défaut), ou la liste des titres.
 */
export type MenuLayout = 'medaillons' | 'bandeau' | 'minimal' | 'arche' | 'list';

export const MENU_LAYOUTS: readonly MenuLayout[] = ['medaillons', 'bandeau', 'minimal', 'arche', 'list'];

export const MENU_LAYOUT_LABELS: Record<MenuLayout, string> = {
  get medaillons() {
    return t('roue Médaillons');
  },
  get bandeau() {
    return t('roue Bandeau');
  },
  get minimal() {
    return t('roue Minimaliste');
  },
  get arche() {
    return t('roue Arche');
  },
  get list() {
    return t('liste');
  },
};

/**
 * Valeur lue de medias.json : une roue des versions précédentes (« wheel », Reflet, Ruban de
 * verre, Orbites) devient la roue par défaut.
 */
function menuLayoutOf(value: unknown, fallback: MenuLayout): MenuLayout {
  return MENU_LAYOUTS.includes(value as MenuLayout) ? (value as MenuLayout) : fallback;
}

/**
 * Logos animés de la roue (APNG, GIF ou WebP animés ; demande du 12/11/2026, « c'est très
 * perturbant ») : seul celui de la table choisie s'anime (défaut), les autres gardent leur
 * première image ; ou tous s'animent, comme avant.
 */
export type WheelMotion = 'selected' | 'all';

export const WHEEL_MOTIONS: readonly WheelMotion[] = ['selected', 'all'];

export const WHEEL_MOTION_LABELS: Record<WheelMotion, string> = {
  get selected() {
    return t('seulement la table choisie');
  },
  get all() {
    return t('tous');
  },
};

/**
 * Scores de la table centrée sur la roue (14/12/2026) : une fenêtre en tuiles, un tableau plus
 * complet, une bande d'une ligne au-dessus de la roue (défaut depuis le 18/12/2026 : la version
 * minimisée), ou rien.
 */
export type WheelScores = 'window' | 'full' | 'band' | 'off';

export const WHEEL_SCORES: readonly WheelScores[] = ['window', 'full', 'band', 'off'];

export const WHEEL_SCORES_LABELS: Record<WheelScores, string> = {
  get window() {
    return t('fenêtre');
  },
  get full() {
    return t('complet');
  },
  get band() {
    return t('bande');
  },
  get off() {
    return t('masqués');
  },
};

/**
 * DMD du menu : vivant (Cyber Pinball dessine l'afficheur à points : titre, records, PRESS
 * START, horloge, crédits, média DMD ; livedmd.ts), ou classique (le média DMD de la table,
 * sinon le DMD généré qui fait défiler le titre).
 */
export type MenuDmdMode = 'live' | 'classic';

export const MENU_DMD_MODES: readonly MenuDmdMode[] = ['live', 'classic'];

export const MENU_DMD_LABELS: Record<MenuDmdMode, string> = {
  get live() {
    return t('vivant');
  },
  get classic() {
    return t('classique');
  },
};

/** Réglages globaux des médias et du son du menu (§ 5.4), dans <données>\medias.json. */
export interface MenuMediaSettings {
  /** Figés par défaut : une image fixe ne coûte rien au GPU pendant que VPX joue. */
  game: GameMediaMode;
  /** Musique du jeu (Audio) pendant la navigation : jouée par défaut, la roue n'est jamais muette à l'installation. */
  music: boolean;
  /** Volumes en pour cent, avant le volume relatif du jeu (CyberPinball.medias.volume du .info). */
  musicVolume: number;
  /** Son des vidéos du fronton ou du plateau dans le menu, pour un jeu sans fichier de musique (40 % par défaut) ; 0 : muettes. */
  videoVolume: number;
  /** Son de lancement (AudioLaunch) et son de la vidéo de chargement (Loading). */
  launchVolume: number;
  /**
   * Lancement en cinéma (cinema.ts) : au Start, le logo du jeu s'envole du plateau vers le
   * fronton, le DMD charge, un coup de bobine quand VPX prend la main. Joué par défaut.
   */
  cinema: boolean;
  /** Sons de l'interface (clic de solénoïde, pièce, knocker : uisounds.ts) ; joués par défaut. */
  uiSounds: boolean;
  /** Leur volume en pour cent, sur la sortie du menu. */
  uiSoundsVolume: number;
  /** Secondes sans bouton avant le mode attente ; 0 : jamais. */
  attractDelay: number;
  /** Secondes entre deux tables tirées au hasard en mode attente. */
  attractInterval: number;
  attractSound: AttractSound;
  /** Crédits de la table montrée (credits.ts) : une ligne discrète au-dessus de l'invite ; affichés par défaut. */
  attractCredits: boolean;
  /** Roue de logos (une des cinq) ou liste de titres, dans le menu des tables. */
  menuLayout: MenuLayout;
  /** Ordre des tables dans le menu (tableorder.ts) : par titre par défaut. */
  tableOrder: TableOrder;
  /** Table choisie au démarrage : la première de l'ordre par défaut, ou au hasard, ou la dernière jouée. */
  startTable: StartTable;
  /**
   * Start sur la roue : ouvre la fiche de la table (défaut), ou la joue directement ; la fiche
   * reste alors à Start maintenu et à F6 d'un clavier (WHEEL_STARTS).
   */
  wheelStart: WheelStart;
  /** Qualité téléchargée depuis VPinMediaDB : d'après l'écran du plateau (défaut), ou imposée. */
  downloadQuality: MediaDbQualitySetting;
  /** DMD du menu : vivant par défaut, classique pour revenir au média seul. */
  dmd: MenuDmdMode;
  /**
   * Couleur des points des afficheurs que Cyber Pinball dessine (dmdcolor.ts) : vert signal par
   * défaut ; DMD_TABLE_COLOR (« table ») pour la couleur de chaque table.
   */
  dmdColor: string;
  /**
   * Fond FullDMD de Cyber Pinball (fulldmdbackdrop.ts) : animé dans les couleurs de la table autour
   * de la bande des points ; pour les tables sans média FullDMD (défaut), toutes, ou aucune.
   */
  fullDmdBackdrop: FullDmdBackdropMode;
  /**
   * Grille du fronton (grillefronton.ts) : sur une borne à deux écrans, les haut-parleurs dessinés de
   * part et d'autre du DMD, au bas du fronton ; forme, matière, fond et LED au choix.
   */
  frontGrille: FrontGrilleSettings;
  /**
   * Couleur de chaque table au menu (tabletint.ts) : la lueur du bandeau de la roue, le halo des
   * cadres et le fond des replis prennent la teinte de ses médias (oui par défaut) ; la sélection
   * reste au vert signal.
   */
  tableColor: boolean;
  /** Logos animés de la roue : seul celui de la table choisie s'anime (défaut), ou tous (WHEEL_MOTIONS). */
  wheelMotion: WheelMotion;
  /** Scores de la table centrée sur la roue : fenêtre, complet, bande (défaut) ou masqués (WHEEL_SCORES). */
  wheelScores: WheelScores;
  /**
   * Médaillon Juke-box en tête de chaque collection de la roue (jukebox-screens.ts) : montré par
   * défaut ; masqué, la bibliothèque musicale reste (gestion des playlists).
   */
  jukebox: boolean;
  /**
   * Médaillon Applications en tête de chaque collection, juste après le Juke-box (applications-menu.ts,
   * décidé le 26/11/2026 : Netflix et les autres sites en plein écran) : montré par défaut, masquable
   * (Tables > Roue) ; jamais en mode invité.
   */
  applications: boolean;
  /**
   * Médaillon Jeux en tête de chaque collection, après les Applications (jeux-menu.ts, décidé le
   * 04/12/2026 : lancer depuis la borne des jeux autres que des flippers) : montré par défaut,
   * masquable (Tables > Roue) ; jamais en mode invité.
   */
  games: boolean;
  /**
   * Médaillon Communauté en tête de chaque collection, après le Juke-box (community-menu.ts, décidé
   * le 12/11/2026) : montré par défaut, masquable (Tables > Roue) ; jamais en mode invité.
   */
  community: boolean;
  /**
   * Médaillon Arène en tête de chaque collection, après la Communauté (arena-menu.ts, décidé le
   * 21/11/2026 : jouer contre les autres) : montré par défaut, masquable (Tables > Roue) ; jamais en
   * mode invité ni en jeu local.
   */
  arena: boolean;
  /**
   * Médaillon Catalogue des créateurs (10/12/2026, creator-catalog-menu.ts), avant les Collections :
   * montré par défaut, mais seulement sur un PC invité à l'avant-première (creator-catalog.ts, access()).
   */
  catalogue: boolean;
  /**
   * Médaillon Collections en tête de chaque collection, après l'Arène (collections-menu.ts,
   * demandé le 13/11/2026) : Start ouvre la liste des collections, une collection choisie s'affiche
   * sur la roue. Montré par défaut, masquable (Tables > Roue).
   */
  collectionsMedallion: boolean;
  /**
   * Ordre des médaillons dans la roue (wheelmedallions.ts, Tables > Roue > « Médaillons de la
   * roue », demandé le 05/12/2026) ; les réglages ci-dessus disent lesquels sont affichés.
   */
  medallionOrder: Medallion[];
  /** La version de l'ordre par défaut qu'a connue ce fichier (wheelmedallions.ts) : migre l'ancien défaut une seule fois, jamais un ordre choisi ensuite. */
  medallionOrderVersion: number;
  /**
   * Visualiseur du DMD pendant le Juke-box, quand aucun habillage n'est choisi
   * (jukebox-visualizer.ts) : les couleurs de la pochette (défaut), multicolore, ou classique (la
   * couleur du DMD).
   */
  jukeboxVisualizer: JukeboxVisualizerMode;
  /**
   * Sorties du son du Juke-box (jukebox-audio.ts) : une ou plusieurs, chacune avec son volume, son
   * profil et son retard ; aucune choisie par défaut, le Juke-box suit la sortie du menu.
   */
  jukeboxAudio: JukeboxAudioSettings;
  /** Horaire de la borne (arcadehours.ts) : nuit voilée, arrêt à heure fixe ; non suivi par défaut. */
  hours: ArcadeHoursSettings;
  /** Mode nuit (modenuit.ts) : ce qu'il change, et qui l'active. */
  nightMode: NightModeSettings;
  /**
   * Menu des tables (notices.ts) : la pastille des amis en ligne et les notifications (tout, par
   * défaut), la pastille seule, ou rien. La pastille des téléchargements reste dans tous les cas.
   */
  notices: NoticesMode;
  /**
   * Ouverture au démarrage (intro.ts) : chaque écran joue son animation, puis garde sa dernière
   * image jusqu'au premier bouton ; l'animation de Cyber Pinball, ou un fichier de l'utilisateur.
   */
  intro: IntroSettings;
}

export const DEFAULT_MENU_MEDIA_SETTINGS: MenuMediaSettings = {
  game: 'still',
  music: true,
  musicVolume: 60,
  videoVolume: 40,
  launchVolume: 80,
  cinema: true,
  uiSounds: true,
  uiSoundsVolume: 50,
  attractDelay: 300,
  attractInterval: 20,
  attractSound: 'muted',
  attractCredits: true,
  menuLayout: 'medaillons',
  tableOrder: 'title',
  startTable: 'first',
  wheelStart: 'sheet',
  downloadQuality: 'auto',
  dmd: 'live',
  dmdColor: DEFAULT_DMD_COLOR,
  fullDmdBackdrop: DEFAULT_FULLDMD_BACKDROP,
  frontGrille: DEFAULT_FRONT_GRILLE,
  tableColor: true,
  wheelMotion: 'selected',
  wheelScores: 'band',
  jukebox: true,
  applications: true,
  games: true,
  community: true,
  arena: true,
  catalogue: true,
  collectionsMedallion: true,
  medallionOrder: [...DEFAULT_MEDALLION_ORDER],
  medallionOrderVersion: MEDALLION_ORDER_VERSION,
  jukeboxVisualizer: DEFAULT_JUKEBOX_VISUALIZER,
  jukeboxAudio: DEFAULT_JUKEBOX_AUDIO,
  hours: DEFAULT_ARCADE_HOURS,
  nightMode: DEFAULT_NIGHT_MODE,
  notices: 'all',
  intro: DEFAULT_INTRO_SETTINGS,
};

/** <données>\medias.json */
export function menuMediaSettingsFile(dataDir: string): string {
  return path.join(dataDir, 'medias.json');
}

/** Entier dans [min, max], sinon la valeur par défaut (fichier écrit à la main, version plus ancienne). */
function intIn(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

/** Réglages lus d'un objet quelconque : chaque champ absent ou invalide prend sa valeur par défaut. */
const sameOrder = (a: unknown, b: readonly string[]): boolean => Array.isArray(a) && a.length === b.length && a.every((m, i) => m === b[i]);

export function normalizeMenuMediaSettings(raw: unknown): MenuMediaSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_MENU_MEDIA_SETTINGS;
  return {
    game: GAME_MEDIA_MODES.includes(r.game as GameMediaMode) ? (r.game as GameMediaMode) : d.game,
    music: typeof r.music === 'boolean' ? r.music : d.music,
    musicVolume: intIn(r.musicVolume, 0, 100, d.musicVolume),
    videoVolume: intIn(r.videoVolume, 0, 100, d.videoVolume),
    launchVolume: intIn(r.launchVolume, 0, 100, d.launchVolume),
    cinema: typeof r.cinema === 'boolean' ? r.cinema : d.cinema,
    uiSounds: typeof r.uiSounds === 'boolean' ? r.uiSounds : d.uiSounds,
    uiSoundsVolume: intIn(r.uiSoundsVolume, 0, 100, d.uiSoundsVolume),
    attractDelay: intIn(r.attractDelay, 0, 24 * 3600, d.attractDelay),
    attractInterval: intIn(r.attractInterval, 3, 3600, d.attractInterval),
    attractSound: r.attractSound === 'reduced' || r.attractSound === 'muted' ? r.attractSound : d.attractSound,
    attractCredits: typeof r.attractCredits === 'boolean' ? r.attractCredits : d.attractCredits,
    menuLayout: menuLayoutOf(r.menuLayout, d.menuLayout),
    tableOrder: TABLE_ORDERS.includes(r.tableOrder as TableOrder) ? (r.tableOrder as TableOrder) : d.tableOrder,
    startTable: START_TABLES.includes(r.startTable as StartTable) ? (r.startTable as StartTable) : d.startTable,
    wheelStart: WHEEL_STARTS.includes(r.wheelStart as WheelStart) ? (r.wheelStart as WheelStart) : d.wheelStart,
    downloadQuality: MEDIADB_QUALITY_SETTINGS.includes(r.downloadQuality as MediaDbQualitySetting) ? (r.downloadQuality as MediaDbQualitySetting) : d.downloadQuality,
    dmd: MENU_DMD_MODES.includes(r.dmd as MenuDmdMode) ? (r.dmd as MenuDmdMode) : d.dmd,
    dmdColor: normalizeDmdColor(r.dmdColor),
    fullDmdBackdrop: isFullDmdBackdropMode(r.fullDmdBackdrop) ? r.fullDmdBackdrop : d.fullDmdBackdrop,
    frontGrille: normalizeFrontGrille(r.frontGrille),
    tableColor: typeof r.tableColor === 'boolean' ? r.tableColor : d.tableColor,
    wheelMotion: WHEEL_MOTIONS.includes(r.wheelMotion as WheelMotion) ? (r.wheelMotion as WheelMotion) : d.wheelMotion,
    wheelScores: WHEEL_SCORES.includes(r.wheelScores as WheelScores) ? (r.wheelScores as WheelScores) : d.wheelScores,
    jukebox: typeof r.jukebox === 'boolean' ? r.jukebox : d.jukebox,
    applications: typeof r.applications === 'boolean' ? r.applications : d.applications,
    games: typeof r.games === 'boolean' ? r.games : d.games,
    community: typeof r.community === 'boolean' ? r.community : d.community,
    arena: typeof r.arena === 'boolean' ? r.arena : d.arena,
    catalogue: typeof r.catalogue === 'boolean' ? r.catalogue : d.catalogue,
    collectionsMedallion: typeof r.collectionsMedallion === 'boolean' ? r.collectionsMedallion : d.collectionsMedallion,
    medallionOrder: normalizeMedallionOrder(r.medallionOrderVersion === MEDALLION_ORDER_VERSION || !sameOrder(r.medallionOrder, ORDER_CATALOGUE_AFTER_ARENA) ? r.medallionOrder : DEFAULT_MEDALLION_ORDER),
    medallionOrderVersion: MEDALLION_ORDER_VERSION,
    jukeboxVisualizer: isVisualizerMode(r.jukeboxVisualizer) ? r.jukeboxVisualizer : d.jukeboxVisualizer,
    jukeboxAudio: normalizeJukeboxAudio(r.jukeboxAudio),
    hours: normalizeArcadeHours(r.hours),
    nightMode: normalizeNightMode(r.nightMode),
    notices: NOTICES_MODES.includes(r.notices as NoticesMode) ? (r.notices as NoticesMode) : d.notices,
    intro: normalizeIntroSettings(r.intro),
  };
}

export function loadMenuMediaSettings(dataDir: string): MenuMediaSettings {
  try {
    return normalizeMenuMediaSettings(JSON.parse(fs.readFileSync(menuMediaSettingsFile(dataDir), 'utf8').replace(/^﻿/, '')));
  } catch {
    return { ...DEFAULT_MENU_MEDIA_SETTINGS };
  }
}

export function saveMenuMediaSettings(dataDir: string, settings: MenuMediaSettings): void {
  const file = menuMediaSettingsFile(dataDir);
  fs.mkdirSync(dataDir, { recursive: true });
  writeFileAtomic(file, JSON.stringify(settings, null, 2) + '\n');
}

/** Mode suivant, dans l'ordre de GAME_MEDIA_MODES (choix au bouton Start dans le menu système). */
export function nextGameMediaMode(mode: GameMediaMode): GameMediaMode {
  return GAME_MEDIA_MODES[(GAME_MEDIA_MODES.indexOf(mode) + 1) % GAME_MEDIA_MODES.length]!;
}

// Erreurs de lecture : journal unique dans mediaerrors.ts (recordMediaError), lu par le médecin.
