// Position du DMD en partie : le menu que les deux MagnaSave ouvrent pendant une partie (sans eux,
// Crédit et Start : inGameMenuButtons), « Position du DMD » en tête, puis « Tous les réglages de
// VPX » (son propre menu, comme avant) et « Reprendre la partie ».
//
// Le DMD est la fenêtre « Score View » de VPX 10.8.1 ([ScoreView] de VPinballX.ini). Pendant le
// réglage, Cyber Pinball la déplace et la redimensionne en direct (setWindowBounds) : le joueur voit
// le vrai DMD bouger, sur n'importe quel écran de la borne, VPX en pause (il perd le premier plan au
// profit du menu : Player::OnFocusChanged). Sa place s'enregistre pour la table et pour la
// configuration de la borne (décision du 01/11/2026 : « toujours table par table, sinon, c'est la
// config générale de la borne ») : <données>\positions-dmd.json, par configuration puis par table.
// Avant chaque partie, la place de la table pour la configuration branchée est écrite dans le .ini
// de la table ([ScoreView], que VPX lit par-dessus VPinballX.ini) ; une table sans place suit la
// disposition générale (zones de la configuration, écrites dans VPinballX.ini).
//
// Sur un écran FullDMD, l'image FullDMD reste autour : seuls les points du DMD sont posés à la place
// choisie (Priority.B2S = 0 dans la fenêtre : le plugin B2S n'y dessine plus l'image FullDMD du
// .directb2s, le fond de partie de Cyber Pinball montre le média FullDMD derrière).
//
// Ici, rien que du calcul : la fenêtre de VPX, les touches et les fenêtres du menu sont dans
// app/src/in-game-menu.ts.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { buttonInfo } from './buttons';
import { t } from './i18n';
import { dmdScoreModeWord, nextDmdScoreMode, SCORE_ON_PUP_PRIORITIES, type DmdScoreMode } from './dmdpupscore';
import { IniDocument } from './ini';
import { GAIN_VOLUME_MAX, mixText, RELATIVE_VOLUME_MAX, stepMix, TABLE_VOLUME_MAX } from './table-mix';

/** Les lignes de volume : la table, les bruits, la musique, le PuP-Pack, les sorties. */
const isVolume = (id: DmdItemId): boolean => id === 'tableVolume' || id === 'volume' || id === 'musicVolume' || id === 'romGain' || id === 'pupVolume' || outIndex(id) >= 0;
import type { ObservedDisplay, Rect, ScreenZone } from './model';
import { vpxDisplayId, type VpxDisplayIdFormat } from './vpx';
import { formatLabel, moveZone, isFullZone, moveZoneToScreen, planDrag, ratioLabel, resizeZone, setZoneAspect, zoneRect, ZONE_FORMATS } from './zones';

// ---------------------------------------------------------------------------
// Places enregistrées

/** Place du DMD pour une table, dans une configuration de la borne. */
export interface DmdPlace {
  /** Empreinte de l'écran physique (PhysicalScreen.fingerprint de la configuration). */
  screen: string;
  /** Zone sur cet écran, en fractions (format verrouillé compris). */
  zone: ScreenZone;
  /** DMD masqué pour cette table : VPX n'ouvre pas sa fenêtre. */
  hidden?: boolean;
  /** Date du réglage. */
  at: string;
}

/** Contenu de <données>\positions-dmd.json. */
export interface DmdPlacesFile {
  version: 1;
  /** Identifiant de configuration -> identifiant de table -> place. */
  places: Record<string, Record<string, DmdPlace>>;
  /**
   * Place du score par-dessus le PuP-Pack (« PuP-Pack et score », dmdpupscore.ts), rangée comme `places`. À part : `places`
   * est la fenêtre du DMD, où un pack plein écran serait rétréci, et une place d'avant le pack ne dit rien du score.
   */
  scores?: Record<string, Record<string, DmdPlace>>;
  /**
   * Clés [ScoreView] écrites par Cyber Pinball dans le .ini de chaque table (chemin en minuscules),
   * avec leur valeur : retirées quand la table revient à la disposition générale, sauf celles
   * changées depuis (dans le menu de VPX, « Save as Table Override »).
   */
  written?: Record<string, Record<string, string>>;
}

export const DMD_PLACES_FILE = 'positions-dmd.json';

const emptyPlaces = (): DmdPlacesFile => ({ version: 1, places: {} });

const isZone = (z: unknown): z is ScreenZone =>
  !!z && typeof z === 'object' && ['x', 'y', 'width', 'height'].every((k) => Number.isFinite((z as Record<string, unknown>)[k])) && (z as ScreenZone).width > 0 && (z as ScreenZone).height > 0;

function validPlaces(raw: unknown): DmdPlacesFile['places'] {
  const places: DmdPlacesFile['places'] = {};
  if (!raw || typeof raw !== 'object') return places;
  for (const [config, tables] of Object.entries(raw as DmdPlacesFile['places'])) {
    for (const [table, place] of Object.entries(tables ?? {})) {
      if (!place || typeof place.screen !== 'string' || !isZone(place.zone)) continue;
      (places[config] ??= {})[table] = place;
    }
  }
  return places;
}

/** Lit positions-dmd.json ; un fichier absent ou illisible ne donne aucune place. */
export function readDmdPlaces(dataDir: string): DmdPlacesFile {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(dataDir, DMD_PLACES_FILE), 'utf8')) as Partial<DmdPlacesFile>;
    if (raw.version !== 1 || !raw.places || typeof raw.places !== 'object') return emptyPlaces();
    const scores = validPlaces(raw.scores);
    return { version: 1, places: validPlaces(raw.places), ...(Object.keys(scores).length && { scores }), ...(raw.written && typeof raw.written === 'object' && { written: raw.written }) };
  } catch {
    return emptyPlaces();
  }
}

export function saveDmdPlaces(dataDir: string, file: DmdPlacesFile): void {
  writeFileAtomic(path.join(dataDir, DMD_PLACES_FILE), JSON.stringify(file, null, 2) + '\n');
}

/** Place de la table dans cette configuration, s'il y en a une. */
export function dmdPlaceOf(file: DmdPlacesFile, configuration: string, table: string): DmdPlace | undefined {
  return file.places[configuration]?.[table];
}

/** La place de la table enregistrée (undefined : retirée, la table suit la disposition générale). */
export function withDmdPlace(file: DmdPlacesFile, configuration: string, table: string, place: DmdPlace | undefined): DmdPlacesFile {
  return { ...file, places: withPlace(file.places, configuration, table, place) };
}

function withPlace(all: DmdPlacesFile['places'], configuration: string, table: string, place: DmdPlace | undefined): DmdPlacesFile['places'] {
  const places = { ...all, [configuration]: { ...(all[configuration] ?? {}) } };
  if (place) places[configuration]![table] = place;
  else delete places[configuration]![table];
  if (!Object.keys(places[configuration]!).length) delete places[configuration];
  return places;
}

/** Place du score de la table par-dessus son PuP-Pack, si le joueur l'a réglée. */
export function scorePlaceOf(file: DmdPlacesFile, configuration: string, table: string): DmdPlace | undefined {
  return file.scores?.[configuration]?.[table];
}

/** La place du score enregistrée (undefined : retirée, le score suit le cadre du pack). */
export function withScorePlace(file: DmdPlacesFile, configuration: string, table: string, place: DmdPlace | undefined): DmdPlacesFile {
  const { scores, ...rest } = file;
  const next = withPlace(scores ?? {}, configuration, table, place);
  return Object.keys(next).length ? { ...rest, scores: next } : rest;
}

// ---------------------------------------------------------------------------
// [ScoreView] du .ini de la table

const SECTION = 'ScoreView';

/**
 * Clés [ScoreView] qui posent le DMD de la table à sa place : une fenêtre (Output = 1) sur l'écran
 * choisi, jamais plein écran, à la position et à la taille réglées. Priority.B2S = 0 : seuls les
 * points du DMD y sont dessinés, jamais l'image FullDMD du .directb2s (l'écran FullDMD garde son
 * image autour, montrée par le fond de partie).
 *
 * Masqué : la fenêtre existe quand même (Output = 1), à sa place ; Cyber Pinball la range hors des
 * écrans dès que VPX la crée, avant son premier affichage (in-game-menu.ts, parkHiddenDmd). Avec
 * Output = 0, VPX n'ouvre aucune fenêtre : « DMD affiché » dans le menu en partie ne montrait rien
 * jusqu'au redémarrage de la table (13/11/2026). À sa vraie taille, et non réduite : le plugin
 * ScoreView choisit sa mise en page sur la taille de la fenêtre à son premier rendu, et ne la
 * rechoisit qu'à un changement de taille signalé par le plugin « CyberPinballDmd » (dmd-suivi.cpp).
 */
export function dmdPlaceSettings(place: DmdPlace, display: ObservedDisplay, format: VpxDisplayIdFormat): Record<string, string> {
  const rect = zoneRect(place.zone, display.bounds);
  return {
    ScoreViewOutput: '1',
    ScoreViewDisplay: vpxDisplayId(display, format),
    ScoreViewFullScreen: '0',
    ScoreViewWndX: String(rect.x),
    ScoreViewWndY: String(rect.y),
    ScoreViewWidth: String(rect.width),
    ScoreViewHeight: String(rect.height),
  };
}

/**
 * Où ranger la fenêtre du DMD de VPX masqué : hors de tout écran, à gauche du bureau, à sa taille.
 * Pas ShowWindow(SW_HIDE) : VPX 10.8.1 remontre à chaque image une fenêtre annexe cachée
 * (Renderer::RenderAncillaryWindow : « if (!IsVisible()) Show() ») ; elle ne bouge pas, elle.
 */
export function dmdParkedRect(displays: readonly Rect[], size: { width: number; height: number }): Rect {
  const left = displays.length ? Math.min(...displays.map((d) => d.x)) : 0;
  const top = displays.length ? Math.min(...displays.map((d) => d.y)) : 0;
  return { x: left - size.width - 256, y: top, width: size.width, height: size.height };
}

/** La fenêtre est rangée : le DMD ne se voit sur aucun écran. */
export function dmdWindowHidden(displays: readonly Rect[], rect: Rect): boolean {
  return !displays.some((d) => rect.x < d.x + d.width && rect.x + rect.width > d.x && rect.y < d.y + d.height && rect.y + rect.height > d.y);
}

/**
 * État de la fenêtre du DMD de VPX à l'ouverture du menu :
 * - `parked` : rangée hors des écrans, le DMD masqué par Cyber Pinball (dmdParkedRect) ;
 * - `empty` : sur un écran mais invisible : VPX ne montre une fenêtre annexe qu'à la première image
 *   qu'un plugin y dessine (Renderer.cpp au commit af26b2d93, « if (rendered) … Show() ») ; la table
 *   n'envoie aucun DMD (option de DMD réglée pour le bureau, table sans DMD). Ce n'est pas un DMD
 *   masqué : le croire faisait revenir « Masqué » à chaque partie, quoi qu'on enregistre (JP's Space
 *   Cadet, 17/11/2026) ;
 * - `shown` : visible sur un écran ; `none` : VPX n'a pas ouvert de fenêtre pour le DMD.
 */
export function vpxDmdWindowState(displays: readonly Rect[], vpx: { rect: Rect; visible: boolean } | undefined): 'none' | 'parked' | 'empty' | 'shown' {
  if (!vpx) return 'none';
  if (dmdWindowHidden(displays, vpx.rect)) return 'parked';
  return vpx.visible ? 'shown' : 'empty';
}

/** Délai avant de tenir le DMD de VPX pour muet : le chargement de la table ouvre sa fenêtre vide. */
export const VPX_DMD_SILENT_MS = 12_000;

/**
 * DMD de VPX muet pendant la partie : sa fenêtre manque ou reste vide (`none`, `empty`) depuis
 * `after` ms. La table n'envoie aucun DMD (table sans ROM ni FlexDMD : Dark Princess, PinCab
 * 09/12/2026) : la bande du fond de Cyber Pinball, réservée au DMD de VPX, restait une grille de
 * points éteints. Muet, elle reprend le DMD de Cyber Pinball. `parked` (masqué par le joueur) et
 * `shown` ne sont jamais muets. `tick` dit si l'état a changé.
 */
export function createVpxDmdSilence(after = VPX_DMD_SILENT_MS): { tick(state: ReturnType<typeof vpxDmdWindowState>, now: number): boolean; silent(): boolean } {
  let since: number | undefined;
  let silent = false;
  return {
    tick(state, now) {
      const was = silent;
      if (state === 'none' || state === 'empty') {
        since ??= now;
        silent = now - since >= after;
      } else {
        since = undefined;
        silent = false;
      }
      return silent !== was;
    },
    silent: () => silent,
  };
}

export interface DmdIniUpdate {
  /** Nouveau contenu du .ini ; undefined : rien à écrire ; '' : le fichier n'a plus rien. */
  content?: string;
  /** Clés à retenir comme écrites par Cyber Pinball ; null : plus aucune. */
  written: Record<string, string> | null;
}

/**
 * Le .ini de la table avant la partie. Avec une place (`wanted`) : ses clés, écrites telles quelles.
 * Sans place : les clés écrites la dernière fois (`written`) sont retirées, sauf celles changées
 * depuis : une place réglée dans le menu de VPX (« Save as Table Override ») reste.
 */
export function dmdIniUpdate(iniText: string, wanted: Record<string, string> | undefined, written: Record<string, string> | undefined): DmdIniUpdate {
  const doc = IniDocument.parse(iniText);
  if (wanted) {
    const changed = Object.entries(wanted).filter(([key, value]) => doc.get(SECTION, key)?.trim() !== value);
    for (const [key, value] of changed) doc.set(SECTION, key, value);
    // Clés écrites la dernière fois et que cette fois n'a plus (la fenêtre qui reprend toute sa zone, l'effet du score qui change) :
    // retirées si le joueur n'y a pas touché depuis.
    let dropped = 0;
    for (const [key, value] of Object.entries(written ?? {})) {
      if (key in wanted || doc.get(SECTION, key)?.trim() !== value) continue;
      doc.remove(SECTION, key);
      dropped++;
    }
    return { content: changed.length || dropped ? (doc.entries().length ? doc.toString() : '') : undefined, written: wanted };
  }
  if (!written) return { written: null };
  let removed = 0;
  for (const [key, value] of Object.entries(written)) {
    if (doc.get(SECTION, key)?.trim() !== value) continue;
    doc.remove(SECTION, key);
    removed++;
  }
  if (!removed) return { written: null };
  return { content: doc.entries().length ? doc.toString() : '', written: null };
}

/**
 * Le .ini sans les priorités de « PuP-Pack et score » posées à la partie précédente (`written`), avant la
 * réparation du pack : elle respecte toute ligne Priority.PUP présente. Une valeur changée depuis reste. undefined : rien à faire.
 */
export function withoutScorePriorities(iniText: string, written: Record<string, string> | undefined): { content?: string; written: Record<string, string> | null } | undefined {
  const all = Object.entries(written ?? {});
  const ours = all.filter(([key]) => key in SCORE_ON_PUP_PRIORITIES);
  if (!ours.length) return undefined;
  const rest = all.filter(([key]) => !(key in SCORE_ON_PUP_PRIORITIES));
  const { content } = dmdIniUpdate(iniText, undefined, Object.fromEntries(ours));
  return { ...(content !== undefined && { content }), written: rest.length ? Object.fromEntries(rest) : null };
}

/** Clé du .ini d'une table dans DmdPlacesFile.written. */
export const writtenKey = (iniPath: string): string => path.resolve(iniPath).toLowerCase();

// ---------------------------------------------------------------------------
// Le menu en partie

/** Un écran de la borne, tel que le menu le propose. */
export interface DmdScreen {
  /** Empreinte de l'écran physique de la configuration. */
  fingerprint: string;
  /** « 2 · PL2294H (1920 × 1080) ». */
  label: string;
  /** Bornes en pixels physiques du bureau (ObservedDisplay.bounds). */
  bounds: Rect;
}

export interface DmdMenuKeys {
  /** Ligne précédente ; dans une ligne ouverte, moins (flipper gauche). */
  previous: string[];
  /** Ligne suivante ; dans une ligne ouverte, plus (flipper droit). */
  next: string[];
  /** Ouvrir une ligne, la valider (Start). */
  confirm: string[];
  /** Annuler une ligne ouverte, puis quitter le menu (Exit). */
  exit: string[];
  /** MagnaSave gauche : monter (dans une ligne de position), sinon ligne précédente. */
  up: string[];
  /** MagnaSave droit : descendre (dans une ligne de position), sinon ligne suivante. */
  down: string[];
  /** La borne n'a sans doute pas de MagnaSave (buttons.ts, magnasInDoubt) : l'aide ne les promet pas. */
  magnaUnsure?: boolean;
}

export interface DmdMenuHost {
  screens: DmdScreen[];
  keys: DmdMenuKeys;
  /** Nom de la table en cours. */
  table: string;
  /** Nom de la configuration de la borne. */
  configuration: string;
  /** La table a sa propre place dans cette configuration. */
  ownPlace: boolean;
  /** Place générale de la configuration (zones de l'assistant) ; undefined : la configuration n'a pas de DMD. */
  general?: { screen: number; zone: ScreenZone; hidden: boolean };
  /**
   * « PuP-Pack et score » dans cette partie : la place réglée est celle du score dans la fenêtre du DMD, que le pack
   * garde entière (la fenêtre ne bouge pas, le score ne la quitte pas). `general` est alors le cadre trouvé dans le pack.
   */
  packScore?: boolean;
  /** Le réglage et la place du score s'appliquent pendant la partie (score-direct.ts) ; absent : à la prochaine. */
  scoreLive?: boolean;
  /** Le DMD a une fenêtre dans cette partie : le réglage se voit en direct. Sinon, pourquoi. */
  live: true | string;
  /** Le DMD ne se masque pas dans cette partie (fenêtre du jeu Stern d'UnSpike) : pourquoi, dit sur la ligne « DMD ». */
  hideBlocked?: string;
  /**
   * Écran (index dans `screens`) que la fenêtre réglée ne doit pas couvrir en entier : le playfield pour la
   * fenêtre du jeu Stern, qui cacherait la table et dont la place serait ignorée à la partie suivante.
   */
  coverBlocked?: number;
  /** « Tous les réglages de VPX » impossible : pourquoi (aucune touche n'ouvre son menu). */
  vpxMenuBlocked?: string;
  /**
   * « Cadrage de cette table » ouvre la page Point Of View de VPX elle-même (VPX corrigé, série 21,
   * et une touche du clavier pour elle) : sans cela, il ouvre le menu de VPX, où le joueur la choisit.
   */
  framingDirect?: boolean;
  /**
   * Vision 3D activée (vision3d.ts) : true, la tête est suivie et « Recentrer la vue 3D » est
   * possible ; un texte, pourquoi elle ne l'est pas. Absente : Vision 3D désactivée, ligne cachée.
   */
  vision3d?: true | string;
  /** Intensité de la Vision 3D, telle que la ligne la montre (« 75 % »). */
  vision3dIntensity?: string;
  /**
   * Volume de la table (0 à 100, table-mix.ts) : il multiplie tous les autres. Absent : ligne cachée.
   */
  tableVolume?: number;
  tableVolumeNote?: string;
  /** Amplification de la ROM (0 à 200, table-mix.ts). Absent (table sans ROM) : ligne cachée. */
  romGain?: number;
  romGainNote?: string;
  /** Volume du PuP-Pack (0 à 200, table-mix.ts). Absent (table sans PuP-Pack) : ligne cachée. */
  pupVolume?: number;
  pupVolumeNote?: string;
  /**
   * Volume des bruits de la partie (0 à 200, relatif à la musique : table-mix.ts, playfield-volume.ts) : la ligne « Volume des bruits » le règle par pas
   * de 5, tout de suite et sans « Enregistrer ». Absent : ligne cachée.
   */
  playfieldVolume?: number;
  /** Comment le volume du plateau prend effet (en direct, ou à la prochaine partie) : dit à l'ouverture de la ligne. */
  playfieldVolumeNote?: string;
  /**
   * Pack et score dans la fenêtre du DMD (dmdpupscore.ts) : le réglage de la table et ce qu'il fait. Présent seulement si le
   * PuP-Pack de la table dessine dans la fenêtre du DMD ; absent : ligne cachée.
   */
  dmdScore?: { mode: DmdScoreMode; note?: string };
  /**
   * Pré-réglage de VPX de cette table (qualite-vpx-table.ts) : les choix dans l'ordre, déjà traduits, et celui retenu.
   * Les flippers passent au suivant, retenu tout de suite pour la partie suivante (`note`, dite au premier changement).
   * Absent : ligne cachée (casque, autre VPX).
   */
  vpxPreset?: { choices: readonly string[]; index: number; note?: string };
  /** Les règles du jeu se lisent en partie (ingamerules.ts) : le geste direct, montré sur la ligne. Absent : ligne cachée. */
  rules?: string;
  /**
   * Captures pour un rapport (report-captures.ts) : la ligne « Capturer les écrans pour un rapport », qui capture
   * chaque écran de la borne tel qu'il est, le menu masqué. Sa valeur : ce qui attend déjà (« 3 en attente »), ou
   * vide. Absent : ligne cachée.
   */
  capture?: string;
  /** Volume de la musique et des voix (MusicVolume : musique et voix), même mécanique que le volume du plateau. Absent : ligne cachée. */
  backglassVolume?: number;
  /** Comment le volume du backglass prend effet. */
  backglassVolumeNote?: string;
  /**
   * Volume de chaque sortie audio de la borne (output-volumes.ts : fronton, plateau ou chaque paire de haut-parleurs du
   * SSF), réglé par pas de 5 comme les deux volumes ci-dessus. Absent ou vide : lignes cachées. Six lignes au plus.
   */
  outputVolumes?: { label: string; volume: number; note: string }[];
  /**
   * Nouvelle version de la table chez VPS (table-updates.ts) : la ligne « Mise à jour disponible », en tête et
   * signalée, ce qui change (« version 1.1 → 1.2 »). Absente : ligne cachée. `queued` : déjà choisie, son
   * écran s'ouvrira à la fin de la partie (le menu ne quitte pas la partie). `seen` : le joueur l'a déjà vue
   * (liste ou écran de la table) : la ligne reste, sans pastille.
   */
  update?: { text: string; queued?: boolean; seen?: boolean };
  /**
   * Mode débogage (debogage.ts) : le sous-menu « Mode débogage » et ses lignes, chaque valeur telle que la ligne la montre
   * (« compact », « backglass »). Absent : sous-menu caché.
   */
  debug?: { mode: string; screen: string };
}

/** Lignes « Sortie » : une par sortie audio réglable (six au plus), libellé donné par l'hôte. */
const OUT_IDS = ['out0', 'out1', 'out2', 'out3', 'out4', 'out5'] as const;
type OutItemId = (typeof OUT_IDS)[number];
const outIndex = (id: DmdItemId): number => OUT_IDS.indexOf(id as OutItemId);

/** Lignes du menu, dans l'ordre. */
export type DmdItemId = 'goDmd' | 'goSound' | 'goDebug' | 'back' | 'debugMode' | 'debugScreen' | 'screen' | 'moveX' | 'moveY' | 'width' | 'height' | 'format' | 'shown' | 'save' | 'general' | 'recenter3d' | 'intensity3d' | 'tableVolume' | 'volume' | 'musicVolume' | 'romGain' | 'pupVolume' | 'dmdScore' | OutItemId | 'rules' | 'capture' | 'vpxPreset' | 'framing' | 'vpx' | 'resume' | 'update';

const ITEMS: readonly { id: DmdItemId; label: () => string }[] = [
  // Page principale : trois sous-menus (DMD, Son, Débogage) puis les lignes de la partie. Les lignes de chaque sous-menu
  // suivent (DMD, Son, Débogage) et « Retour » ferme le groupe ; chaque page ne montre que les siennes (inPage).
  { id: 'goDmd', label: () => t('Réglages du DMD') },
  { id: 'goSound', label: () => t('Réglages du son') },
  { id: 'goDebug', label: () => t('Mode débogage') },
  { id: 'screen', label: () => t('Écran') },
  { id: 'moveX', label: () => t('Position horizontale') },
  { id: 'moveY', label: () => t('Position verticale') },
  { id: 'width', label: () => t('Largeur') },
  { id: 'height', label: () => t('Hauteur') },
  { id: 'format', label: () => t('Format') },
  { id: 'shown', label: () => t('DMD') },
  { id: 'dmdScore', label: () => t('Score du DMD avec le PuP-Pack') },
  { id: 'save', label: () => t('Enregistrer pour cette table') },
  { id: 'general', label: () => t('Revenir à la position générale') },
  { id: 'recenter3d', label: () => t('Recentrer la vue 3D') },
  { id: 'intensity3d', label: () => t('Intensité de la vue 3D') },
  { id: 'tableVolume', label: () => t('Volume de la table') },
  { id: 'volume', label: () => t('Volume des bruits') },
  { id: 'musicVolume', label: () => t('Volume de la musique et des voix') },
  { id: 'romGain', label: () => t('Amplification de la ROM') },
  { id: 'pupVolume', label: () => t('Volume du PuP-Pack') },
  ...OUT_IDS.map((id) => ({ id, label: () => t('Sortie') })),
  // Les règles de la table, par-dessus la partie en pause (ingamerules.ts) : sur la page principale, avant le cadrage.
  { id: 'rules', label: () => t('Règles du jeu') },
  // Les écrans tels qu'ils sont, pour un rapport : le menu masqué le temps de la capture, puis rouvert.
  { id: 'capture', label: () => t('Capturer les écrans pour un rapport') },
  // Le mode de VPX de cette table seule, pour sa partie suivante (VPX ne change pas de mode en cours de partie).
  { id: 'vpxPreset', label: () => t('Pré-réglage de VPX de cette table') },
  { id: 'debugMode', label: () => t('Affichage') },
  { id: 'debugScreen', label: () => t('Écran des mesures') },
  { id: 'back', label: () => t('Retour') },
  // Retouche du cadrage sur la table lancée (23/11/2026) : la page « Point of View » du menu de VPX règle en direct le
  // mode (Ajuster, Remplir), « garder le haut » et l'étirement (correctif 02), et l'enregistre pour cette table.
  { id: 'framing', label: () => t('Cadrage de cette table (menu de VPX › Point of View)') },
  { id: 'vpx', label: () => t('Tous les réglages de VPX') },
  { id: 'resume', label: () => t('Reprendre la partie') },
  // Montrée en tête du panneau (sa propre section), mais dernière ici : les flippers passent de
  // « Reprendre la partie » à elle, puis à « Écran », dans l'ordre où on les voit en boucle.
  { id: 'update', label: () => t('Mise à jour disponible') },
];

/** Ligne montrée dans cette partie : « Recentrer la vue 3D » seulement quand la Vision 3D est activée. */
const shown = (host: DmdMenuHost, id: DmdItemId): boolean => (id === 'goSound' ? SOUND_ITEMS.some((i) => shown(host, i)) : id === 'goDebug' || id === 'debugMode' || id === 'debugScreen' ? host.debug !== undefined : id === 'update' ? host.update !== undefined : outIndex(id) >= 0 ? host.outputVolumes?.[outIndex(id)] !== undefined : id === 'volume' ? host.playfieldVolume !== undefined : id === 'musicVolume' ? host.backglassVolume !== undefined : id === 'tableVolume' ? host.tableVolume !== undefined : id === 'romGain' ? host.romGain !== undefined : id === 'pupVolume' ? host.pupVolume !== undefined : id === 'rules' ? host.rules !== undefined : id === 'dmdScore' ? host.dmdScore !== undefined : id === 'capture' ? host.capture !== undefined : id === 'vpxPreset' ? host.vpxPreset !== undefined : (id !== 'recenter3d' && id !== 'intensity3d') || host.vision3d !== undefined);


/** Lignes qui règlent la place du DMD (le reste : enregistrer, quitter). */
const PLACE_ITEMS: readonly DmdItemId[] = ['screen', 'moveX', 'moveY', 'width', 'height', 'format', 'shown'];

/** Pages du menu : la principale, puis un sous-menu par sujet (« Retour » ramène à la principale, sur la ligne qui l'a ouvert). */
export type DmdMenuPage = 'main' | 'dmd' | 'sound' | 'debug';

const DMD_ITEMS: readonly DmdItemId[] = [...PLACE_ITEMS, 'dmdScore', 'save', 'general'];
const SOUND_ITEMS: readonly DmdItemId[] = ['tableVolume', 'volume', 'musicVolume', 'romGain', 'pupVolume', ...OUT_IDS];
const DEBUG_ITEMS: readonly DmdItemId[] = ['debugMode', 'debugScreen'];
const MAIN_ITEMS: readonly DmdItemId[] = ['goDmd', 'goSound', 'goDebug', 'recenter3d', 'intensity3d', 'rules', 'capture', 'vpxPreset', 'framing', 'vpx', 'resume', 'update'];
const PAGE_ITEMS: Record<DmdMenuPage, readonly DmdItemId[]> = { main: MAIN_ITEMS, dmd: DMD_ITEMS, sound: SOUND_ITEMS, debug: DEBUG_ITEMS };
/** Ligne de la page principale qui ouvre chaque sous-menu. */
const PAGE_ENTRY: Record<Exclude<DmdMenuPage, 'main'>, DmdItemId> = { dmd: 'goDmd', sound: 'goSound', debug: 'goDebug' };

const inPage = (id: DmdItemId, page: DmdMenuPage): boolean => (id === 'back' ? page !== 'main' : PAGE_ITEMS[page].includes(id));

/** Ligne présente dans cette partie ET sur la page ouverte : seules celles-là se parcourent aux flippers. */
const visible = (host: DmdMenuHost, s: DmdMenuState, id: DmdItemId): boolean => shown(host, id) && inPage(id, s.page);

const firstOnPage = (host: DmdMenuHost, s: DmdMenuState): number => ITEMS.findIndex((it) => visible(host, s, it.id));

/**
 * Formats proposés pour le DMD : 4:1 (128 × 32) d'abord, puis libre (largeur et hauteur réglées
 * chacune seule : un flipper ramène au 4:1), et les autres.
 */
const FORMATS = [ZONE_FORMATS.find((f) => f.aspect === 4)!, ZONE_FORMATS.find((f) => !f.aspect)!, { label: '3:1', aspect: 3 }, { label: '2:1', aspect: 2 }, ...ZONE_FORMATS.filter((f) => f.aspect && f.aspect !== 4)];

/** Pas d'un réglage aux boutons : le pixel ; un bouton maintenu accélère jusqu'à MAX_STEP. */
const STEP = 1;
const MAX_STEP = 64;
const nextStep = (step: number, repeat: boolean) => (repeat ? Math.min(MAX_STEP, Math.max(step + 1, Math.round(step * 1.3))) : STEP);

/** Où est le DMD : un écran de la borne, une zone dessus, affiché ou masqué. */
export interface DmdSpot {
  screen: number;
  zone: ScreenZone;
  hidden: boolean;
}

/** Fin d'un geste sur le menu : ce que l'application doit faire. */
export type DmdMenuOutcome =
  | 'handled'
  | 'unhandled'
  /** Enregistrer la place pour la table, puis `then`. */
  | { save: true; then: 'stay' | 'resume' | 'vpx' | 'pov' | 'rules' }
  /** Les règles du jeu prennent la place du menu, la partie reste en pause ; `discard` : les changements sont abandonnés. */
  | { rules: true; discard: boolean }
  /** Retirer la place de la table (position générale), le menu reste ouvert. */
  | 'general'
  /**
   * Fermer le menu et ouvrir celui de VPX (`pov` : directement sa page Point Of View, à demander
   * seulement si `framingDirect`) ; `discard` : les changements sont abandonnés.
   */
  | { vpx: true; discard: boolean; pov?: true }
  /** Fermer le menu, la partie reprend ; `discard` : les changements sont abandonnés. */
  | { resume: true; discard: boolean }
  /** Vision 3D : remesurer la position de jeu sur la tête du joueur ; le menu reste ouvert. */
  | { recenter3d: true }
  /** Vision 3D : intensité suivante (25 à 150 %), effet immédiat ; le menu reste ouvert. */
  | { intensity3d: true }
  /** Volume des bruits changé (déjà dans l'hôte) : le mémoriser et l'appliquer ; le menu reste ouvert. */
  | { volume: number }
  /** Volume de la musique et des voix changé (déjà dans l'hôte) : le mémoriser et l'appliquer ; le menu reste ouvert. */
  | { musicVolume: number }
  /** Volume de la table, de la ROM ou du PuP-Pack changé (déjà dans l'hôte) : le mémoriser et l'appliquer ; le menu reste ouvert. */
  | { tableVolume: number }
  | { romGain: number }
  | { pupVolume: number }
  /** Score du DMD avec le PuP-Pack : valeur suivante (déjà dans l'hôte), à mémoriser pour la table ; le menu reste ouvert. */
  | { dmdScore: DmdScoreMode }
  /** Pré-réglage de VPX de cette table : choix suivant (`index` dans `vpxPreset.choices`, déjà dans l'hôte), à retenir pour la partie suivante ; le menu reste ouvert. */
  | { vpxPreset: number }
  /** Volume de la sortie `index` changé (déjà dans l'hôte) : le mémoriser et l'appliquer ; le menu reste ouvert. */
  | { outputVolume: { index: number; volume: number } }
  /** « Mise à jour disponible » choisie : son écran s'ouvrira à la fin de la partie ; le menu reste ouvert. */
  | { update: true }
  /** Capturer les écrans pour un rapport : le menu masqué le temps de la capture, puis rouvert avec son résultat. */
  | { capture: true }
  /** Mode débogage : passer au réglage suivant (`mode` : désactivé, compact, détaillé ; `screen` : l'écran des mesures) ; le menu reste ouvert. */
  | { debug: 'mode' | 'screen' };

/** Où mène la sortie du menu : la partie, le menu de VPX, ou les règles du jeu. */
type LeaveTo = 'resume' | 'vpx' | 'pov' | 'rules';

export interface DmdMenuState {
  /** Page ouverte : la principale ou un sous-menu. */
  page: DmdMenuPage;
  item: number;
  mode?: 'adjust' | 'choice';
  choice: number;
  step: number;
  spot: DmdSpot;
  /** Ce qui est en vigueur pour cette partie (enregistré, ou à l'ouverture) : « Annuler ». */
  saved: DmdSpot;
  /** Place à l'ouverture de la ligne : Exit y revient. */
  undo?: DmdSpot;
  /** Changements pas enregistrés au moment de quitter : la question, et vers quoi on allait. */
  leaving?: { to: LeaveTo; choice: number };
  /** Aimantation des bords tirés à la souris. */
  snap: boolean;
  /** Geste de souris en cours : l'écran où le DMD a été saisi. */
  grab?: number;
  notice?: string;
}

/** Menu ouvert sur la place actuelle du DMD, la ligne « Écran » choisie. */
export function startDmdMenu(spot: DmdSpot): DmdMenuState {
  return { page: 'main', item: 0, choice: 0, step: STEP, spot: { ...spot, zone: { ...spot.zone } }, saved: { ...spot, zone: { ...spot.zone } }, snap: true };
}

const sameSpot = (a: DmdSpot, b: DmdSpot) =>
  a.screen === b.screen && a.hidden === b.hidden && ['x', 'y', 'width', 'height'].every((k) => Math.abs(a.zone[k as keyof Rect] - b.zone[k as keyof Rect]) < 1e-6);

/** La place a changé depuis l'ouverture du menu (ou le dernier enregistrement). */
export function dmdMenuDirty(s: DmdMenuState): boolean {
  return !sameSpot(s.spot, s.saved);
}

/** Après un enregistrement : ce qui est en vigueur est la place montrée. */
export function markDmdSaved(s: DmdMenuState, notice: string): void {
  s.saved = { ...s.spot, zone: { ...s.spot.zone } };
  s.notice = notice;
}

/** Une place du DMD : celle montrée, et celle en vigueur. */
export type DmdMenuPlace = Pick<DmdMenuState, 'spot' | 'saved'>;

/**
 * Le réglage du score change pendant la partie ce que la place désigne (la fenêtre du DMD, ou le score sur le pack) :
 * l'autre place prend le relais. Rend celle qu'on quitte, gardée telle quelle pour y revenir.
 */
export function switchDmdMenuPlace(s: DmdMenuState, to: DmdMenuPlace): DmdMenuPlace {
  const left = { spot: s.spot, saved: s.saved };
  const copy = (p: DmdSpot): DmdSpot => ({ ...p, zone: { ...p.zone } });
  s.spot = copy(to.spot);
  s.saved = copy(to.saved);
  delete s.undo;
  return left;
}

/** Après « Revenir à la position générale » : la place générale, en vigueur pour la prochaine partie. */
export function markDmdGeneral(host: DmdMenuHost, s: DmdMenuState): void {
  if (host.general) s.spot = { ...host.general, zone: { ...host.general.zone } };
  s.saved = { ...s.spot, zone: { ...s.spot.zone } };
  s.notice = host.packScore
    ? host.scoreLive
      ? t('Le score suit de nouveau le cadre du PuP-Pack.')
      : t('Le score suit de nouveau le cadre du PuP-Pack, à la prochaine partie.')
    : t('Cette table suit de nouveau la position générale de la configuration « {name} ».', { name: host.configuration });
}

const boundsOf = (host: DmdMenuHost, s: DmdMenuState) => host.screens[s.spot.screen]!.bounds;

function itemBlocked(host: DmdMenuHost, s: DmdMenuState, id: DmdItemId): string | undefined {
  if (id === 'general' && !host.ownPlace && host.packScore) return t('Le score suit déjà le cadre du PuP-Pack.');
  if (id === 'screen' && host.packScore) return t('Le score est dessiné dans la fenêtre du PuP-Pack : il reste sur son écran.');
  if (id === 'general' && !host.ownPlace) return t('Cette table n’a pas de position à elle : elle suit déjà la position générale.');
  if (id === 'framing' && host.framingDirect) return undefined;
  if (id === 'vpx' || id === 'framing') return host.vpxMenuBlocked;
  if (id === 'recenter3d' && typeof host.vision3d === 'string') return host.vision3d;
  if (id === 'screen' && host.screens.length < 2) return t('Un seul écran branché.');
  if (id === 'shown' && host.hideBlocked && !s.spot.hidden) return host.hideBlocked;
  if (['moveX', 'moveY', 'width', 'height', 'format'].includes(id) && s.spot.hidden) return t('DMD masqué : affiche-le d’abord (ligne « DMD »).');
  return undefined;
}

interface Choice {
  label: string;
  apply: (host: DmdMenuHost, s: DmdMenuState) => void;
}

function choicesFor(host: DmdMenuHost, s: DmdMenuState, id: DmdItemId): Choice[] {
  const base = () => s.undo ?? s.spot;
  if (id === 'screen')
    return host.screens.map((screen, i) => ({
      label: screen.label,
      apply: (h, st) => {
        const from = base();
        st.spot = { ...st.spot, screen: i, zone: from.screen === i ? from.zone : moveZoneToScreen(from.zone, h.screens[from.screen]!.bounds, screen.bounds) };
      },
    }));
  if (id === 'format')
    return FORMATS.map((f) => ({
      label: f.label,
      apply: (h, st) => {
        st.spot = { ...st.spot, zone: setZoneAspect(base().zone, h.screens[st.spot.screen]!.bounds, f.aspect) };
      },
    }));
  return [];
}

function valueOf(host: DmdMenuHost, s: DmdMenuState, id: DmdItemId): string {
  const r = zoneRect(s.spot.zone, boundsOf(host, s));
  switch (id) {
    case 'screen':
      return host.screens[s.spot.screen]!.label;
    case 'moveX':
      return `${r.x} px`;
    case 'moveY':
      return `${r.y} px`;
    case 'width':
      return `${r.width} px`;
    case 'height':
      return `${r.height} px`;
    case 'format':
      // Largeur ou hauteur réglée seule : « Libre », avec les proportions du moment.
      return s.spot.zone.aspect || !(r.width > 0 && r.height > 0) ? formatLabel(s.spot.zone.aspect) : `${formatLabel(undefined)} · ${ratioLabel(r.width / r.height)}`;
    case 'shown':
      return s.spot.hidden ? t('masqué') : t('affiché');
    case 'intensity3d':
      return host.vision3dIntensity ?? '';
    case 'dmdScore':
      return host.dmdScore ? dmdScoreModeWord(host.dmdScore.mode) : '';
    case 'vpxPreset':
      return host.vpxPreset?.choices[host.vpxPreset.index] ?? '';
    case 'rules':
      return host.rules ?? '';
    case 'capture':
      return host.capture ?? '';
    case 'goDmd':
      return s.spot.hidden ? t('masqué') : t('affiché');
    case 'goDebug':
    case 'debugMode':
      return host.debug?.mode ?? '';
    case 'debugScreen':
      return host.debug?.screen ?? '';
    case 'volume':
      return host.playfieldVolume === undefined ? '' : mixText(host.playfieldVolume);
    case 'musicVolume':
      return host.backglassVolume === undefined ? '' : mixText(host.backglassVolume);
    case 'tableVolume':
      return host.tableVolume === undefined ? '' : mixText(host.tableVolume);
    case 'romGain':
      return host.romGain === undefined ? '' : mixText(host.romGain);
    case 'pupVolume':
      return host.pupVolume === undefined ? '' : mixText(host.pupVolume);
    case 'out0':
    case 'out1':
    case 'out2':
    case 'out3':
    case 'out4':
    case 'out5': {
      const out = host.outputVolumes?.[outIndex(id)];
      return out ? mixText(out.volume) : '';
    }
    case 'update':
      return host.update?.queued ? t('à la fin de la partie') : (host.update?.text ?? '');
    default:
      return '';
  }
}

/**
 * Pas courant selon l'axe : position, largeur ou hauteur seule (le format se libère, « Format » y
 * revient ; demande du 12/11/2026), ou les deux ensemble (+ et − du clavier : proportions gardées).
 */
function adjust(host: DmdMenuHost, s: DmdMenuState, axis: 'x' | 'y' | 'width' | 'height' | 'size', delta: number): void {
  const size = boundsOf(host, s);
  if (axis === 'width' || axis === 'height') {
    const { aspect: _free, ...zone } = s.spot.zone;
    s.spot = { ...s.spot, zone: resizeZone(zone, size, axis, delta) };
  } else if (axis === 'size') {
    // Format libre : la taille garde les proportions du moment.
    const zone = s.spot.zone.aspect ? s.spot.zone : { ...s.spot.zone, aspect: (s.spot.zone.width * size.width) / (s.spot.zone.height * size.height) };
    const resized = resizeZone(zone, size, 'width', delta);
    s.spot = { ...s.spot, zone: s.spot.zone.aspect ? resized : { x: resized.x, y: resized.y, width: resized.width, height: resized.height } };
  } else s.spot = { ...s.spot, zone: moveZone(s.spot.zone, size, axis === 'x' ? delta : 0, axis === 'y' ? delta : 0) };
}

function open(host: DmdMenuHost, s: DmdMenuState): DmdMenuOutcome {
  const id = ITEMS[s.item]!.id;
  s.notice = itemBlocked(host, s, id);
  if (s.notice) return 'handled';
  switch (id) {
    case 'goDmd':
    case 'goSound':
    case 'goDebug': {
      s.page = (Object.keys(PAGE_ENTRY) as (keyof typeof PAGE_ENTRY)[]).find((p) => PAGE_ENTRY[p] === id)!;
      s.item = firstOnPage(host, s);
      return 'handled';
    }
    case 'back': {
      // De retour sur la page principale, le curseur retrouve la ligne qui avait ouvert le sous-menu.
      const entry = PAGE_ENTRY[s.page as Exclude<DmdMenuPage, 'main'>];
      s.page = 'main';
      s.item = ITEMS.findIndex((it) => it.id === entry);
      return 'handled';
    }
    case 'debugMode':
      return { debug: 'mode' };
    case 'debugScreen':
      return { debug: 'screen' };
    case 'shown':
      s.spot = { ...s.spot, hidden: !s.spot.hidden };
      return 'handled';
    case 'save':
      return { save: true, then: 'stay' };
    case 'general':
      return 'general';
    case 'dmdScore': {
      const row = host.dmdScore!;
      row.mode = nextDmdScoreMode(row.mode);
      s.notice = row.note;
      return { dmdScore: row.mode };
    }
    case 'vpxPreset': {
      const row = host.vpxPreset!;
      row.index = (row.index + 1) % row.choices.length;
      s.notice = row.note;
      return { vpxPreset: row.index };
    }
    case 'recenter3d':
      return { recenter3d: true };
    case 'intensity3d':
      return { intensity3d: true };
    case 'volume':
      s.mode = 'adjust';
      s.notice = host.playfieldVolumeNote;
      return 'handled';
    case 'musicVolume':
      s.mode = 'adjust';
      s.notice = host.backglassVolumeNote;
      return 'handled';
    case 'tableVolume':
    case 'romGain':
    case 'pupVolume':
      s.mode = 'adjust';
      s.notice = id === 'pupVolume' ? host.pupVolumeNote : id === 'romGain' ? host.romGainNote : host.tableVolumeNote;
      return 'handled';
    case 'out0':
    case 'out1':
    case 'out2':
    case 'out3':
    case 'out4':
    case 'out5':
      s.mode = 'adjust';
      s.notice = host.outputVolumes?.[outIndex(id)]?.note;
      return 'handled';
    case 'framing':
      return leave(s, host.framingDirect ? 'pov' : 'vpx');
    case 'vpx':
      return leave(s, 'vpx');
    case 'rules':
      return leave(s, 'rules');
    case 'capture':
      return { capture: true };
    case 'resume':
      return leave(s, 'resume');
    case 'update':
      // Le menu ne quitte pas la partie : l'écran de mise à jour de la table l'attend à sa fin.
      if (host.update) host.update.queued = true;
      s.notice = t('L’écran de mise à jour de cette table s’ouvrira à la fin de la partie. Rien n’est téléchargé sans toi.');
      return { update: true };
    case 'moveX':
    case 'moveY':
    case 'width':
    case 'height':
      s.undo = { ...s.spot };
      s.mode = 'adjust';
      s.step = STEP;
      return 'handled';
    default: {
      s.undo = { ...s.spot };
      s.mode = 'choice';
      const choices = choicesFor(host, s, id);
      const current = id === 'screen' ? s.spot.screen : choices.findIndex((c) => c.label === formatLabel(s.spot.zone.aspect));
      s.choice = Math.max(0, current);
      return 'handled';
    }
  }
}

/** Quitter : directement sans changement, sinon la question « Enregistrer ? ». */
function leave(s: DmdMenuState, to: LeaveTo): DmdMenuOutcome {
  if (!dmdMenuDirty(s)) return gone(to, false);
  s.leaving = { to, choice: 0 };
  return 'handled';
}

function gone(to: LeaveTo, discard: boolean): DmdMenuOutcome {
  if (to === 'pov') return { vpx: true, discard, pov: true };
  if (to === 'vpx') return { vpx: true, discard };
  if (to === 'rules') return { rules: true, discard };
  return { resume: true, discard };
}

const LEAVE_CHOICES = ['save', 'discard', 'stay'] as const;

function leaveLabels(): string[] {
  return [t('Enregistrer pour cette table'), t('Abandonner les changements'), t('Continuer le réglage')];
}

function answerLeave(s: DmdMenuState, index: number): DmdMenuOutcome {
  const to = s.leaving!.to;
  s.leaving = undefined;
  switch (LEAVE_CHOICES[index]) {
    case 'save':
      return { save: true, then: to };
    case 'discard':
      return gone(to, true);
    default:
      return 'handled';
  }
}

function close(s: DmdMenuState): void {
  s.mode = undefined;
  s.undo = undefined;
}

function cancel(s: DmdMenuState): void {
  if (s.undo) s.spot = s.undo;
  close(s);
}

const ADJUST_AXIS: Partial<Record<DmdItemId, 'x' | 'y' | 'width' | 'height'>> = { moveX: 'x', moveY: 'y', width: 'width', height: 'height' };

/** Les lignes de volume hors sorties : leur valeur dans l'hôte, leur maximum, ce que le menu rend. */
const VOLUME_ROWS = {
  tableVolume: { field: 'tableVolume', max: TABLE_VOLUME_MAX, out: (v: number) => ({ tableVolume: v }) },
  volume: { field: 'playfieldVolume', max: RELATIVE_VOLUME_MAX, out: (v: number) => ({ volume: v }) },
  musicVolume: { field: 'backglassVolume', max: RELATIVE_VOLUME_MAX, out: (v: number) => ({ musicVolume: v }) },
  romGain: { field: 'romGain', max: GAIN_VOLUME_MAX, out: (v: number) => ({ romGain: v }) },
  pupVolume: { field: 'pupVolume', max: GAIN_VOLUME_MAX, out: (v: number) => ({ pupVolume: v }) },
} as const;

/** Un pas de volume : l'hôte garde le nouveau niveau, l'application l'enregistre et l'applique. */
function volumeStep(host: DmdMenuHost, direction: number, id: DmdItemId = 'volume'): DmdMenuOutcome {
  const out = outIndex(id) >= 0 ? host.outputVolumes?.[outIndex(id)] : undefined;
  if (out) {
    const to = stepMix(out.volume, direction, TABLE_VOLUME_MAX);
    if (to === out.volume) return 'handled';
    out.volume = to;
    return { outputVolume: { index: outIndex(id), volume: to } };
  }
  const row = VOLUME_ROWS[id as keyof typeof VOLUME_ROWS];
  const before = host[row.field] ?? 0;
  const next = stepMix(before, direction, row.max);
  if (next === before) return 'handled';
  host[row.field] = next;
  return row.out(next);
}

/** Touche ou bouton (KeyboardEvent.code, ou jeton de joystick) pendant le menu. */
/** Une place qui couvrirait tout l'écran interdit (`coverBlocked`) est ramenée à la moitié, au centre, et le menu le dit. */
function keepTableVisible(host: DmdMenuHost, s: DmdMenuState): void {
  if (s.spot.screen !== host.coverBlocked || !isFullZone(s.spot.zone)) return;
  s.spot = { ...s.spot, zone: { ...s.spot.zone, x: 0.25, y: 0.25, width: 0.5, height: 0.5 } };
  s.notice = t('En plein écran, la fenêtre du jeu Stern cacherait la table : elle est réduite au centre du plateau.');
}

export function dmdMenuKey(host: DmdMenuHost, s: DmdMenuState, input: { code: string; isAutoRepeat?: boolean }): DmdMenuOutcome {
  const out = menuKey(host, s, input);
  keepTableVisible(host, s);
  return out;
}

function menuKey(host: DmdMenuHost, s: DmdMenuState, input: { code: string; isAutoRepeat?: boolean }): DmdMenuOutcome {
  const is = (group: string[]) => group.includes(input.code);
  const k = host.keys;
  if (s.leaving) {
    if (is(k.previous) || is(k.up)) s.leaving.choice = (s.leaving.choice + LEAVE_CHOICES.length - 1) % LEAVE_CHOICES.length;
    else if (is(k.next) || is(k.down)) s.leaving.choice = (s.leaving.choice + 1) % LEAVE_CHOICES.length;
    else if (is(k.confirm) || input.code === 'Enter') return answerLeave(s, s.leaving.choice);
    else if (is(k.exit) || input.code === 'Escape') s.leaving = undefined;
    else return 'unhandled';
    return 'handled';
  }
  const id = ITEMS[s.item]!.id;
  const arrow = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[input.code];
  const sizeKey = ({ NumpadAdd: 1, Equal: 1, NumpadSubtract: -1, Minus: -1 } as Record<string, number>)[input.code];
  // Flèches du clavier et + / − : la place du DMD, quelle que soit la ligne (DMD affiché) ; sur la
  // largeur ou la hauteur ouverte, ← → la largeur, ↑ ↓ la hauteur.
  // Volume des bruits ouvert : flippers, MagnaSave et flèches règlent le niveau par pas de 5, Start et Exit referment la ligne
  // (chaque pas est déjà enregistré : sortir ne défait rien).
  if (s.mode === 'adjust' && isVolume(id)) {
    const up = is(k.next) || is(k.down) || (arrow !== undefined && arrow[0] + arrow[1] > 0) || (sizeKey ?? 0) > 0;
    const down = is(k.previous) || is(k.up) || (arrow !== undefined && arrow[0] + arrow[1] < 0) || (sizeKey ?? 0) < 0;
    if (up || down) return volumeStep(host, up ? 1 : -1, id);
    if (is(k.confirm) || is(k.exit) || input.code === 'Enter' || input.code === 'Escape') close(s);
    else return 'unhandled';
    return 'handled';
  }
  if ((arrow || sizeKey) && s.mode !== 'choice' && !s.spot.hidden && s.page === 'dmd') {
    s.step = nextStep(s.step, Boolean(input.isAutoRepeat));
    const sizing = s.mode === 'adjust' && (id === 'width' || id === 'height');
    if (arrow && sizing) adjust(host, s, arrow[0] ? 'width' : 'height', (arrow[0] || -arrow[1]) * s.step);
    else if (arrow) adjust(host, s, arrow[0] ? 'x' : 'y', (arrow[0] || arrow[1]) * s.step);
    else adjust(host, s, 'size', sizeKey! * s.step * 4);
    return 'handled';
  }
  if (s.mode === 'adjust') {
    s.step = nextStep(s.step, Boolean(input.isAutoRepeat));
    const axis = ADJUST_AXIS[id]!;
    const moving = axis === 'x' || axis === 'y';
    if (is(k.previous) || is(k.next)) adjust(host, s, axis, (is(k.next) ? 1 : -1) * s.step);
    // MagnaSave : la hauteur, dans les lignes de position (le DMD se promène dans les deux sens sans changer de ligne).
    else if ((is(k.up) || is(k.down)) && moving) adjust(host, s, 'y', (is(k.down) ? 1 : -1) * s.step);
    else if (is(k.confirm) || input.code === 'Enter') close(s);
    else if (is(k.exit) || input.code === 'Escape') cancel(s);
    else return 'unhandled';
    return 'handled';
  }
  if (s.mode === 'choice') {
    const choices = choicesFor(host, s, id);
    if (is(k.previous) || is(k.next) || is(k.up) || is(k.down) || arrow) {
      const forward = is(k.next) || is(k.down) || (arrow !== undefined && arrow[0] + arrow[1] > 0);
      s.choice = (s.choice + (forward ? 1 : -1) + choices.length) % choices.length;
      choices[s.choice]!.apply(host, s);
    } else if (is(k.confirm) || input.code === 'Enter') close(s);
    else if (is(k.exit) || input.code === 'Escape') cancel(s);
    else return 'unhandled';
    return 'handled';
  }
  s.notice = undefined;
  if (is(k.previous) || is(k.up) || is(k.next) || is(k.down)) {
    const step = is(k.previous) || is(k.up) ? -1 : 1;
    do s.item = (s.item + step + ITEMS.length) % ITEMS.length;
    while (!visible(host, s, ITEMS[s.item]!.id));
  }
  else if (is(k.confirm) || input.code === 'Enter') return open(host, s);
  else if (is(k.exit) || input.code === 'Escape') {
    if (s.page === 'main') return leave(s, 'resume');
    s.item = ITEMS.findIndex((it) => it.id === 'back');
    return open(host, s);
  }
  else return 'unhandled';
  return 'handled';
}

/** Geste de la souris, envoyé par la page du menu ou par celle d'un écran. */
export type DmdMenuAction =
  | { op: 'item'; index: number }
  | { op: 'step'; delta: number }
  | { op: 'confirm' | 'cancel' }
  | { op: 'leave'; index: number }
  | { op: 'grab'; screen: number }
  | {
      op: 'drag';
      handle: 'move' | 'nw' | 'ne' | 'sw' | 'se';
      /** Rectangle tiré, en fractions de l'écran où le geste a commencé. */
      rect: ScreenZone;
      /** Pointeur en fractions de la fenêtre du geste, hors de 0..1 s'il l'a quittée. */
      pointer?: { x: number; y: number };
      /** Alt maintenu : pas d'aimantation. */
      free?: boolean;
    };

export function dmdMenuAction(host: DmdMenuHost, s: DmdMenuState, action: DmdMenuAction): DmdMenuOutcome {
  const out = menuAction(host, s, action);
  keepTableVisible(host, s);
  return out;
}

function menuAction(host: DmdMenuHost, s: DmdMenuState, action: DmdMenuAction): DmdMenuOutcome {
  switch (action.op) {
    case 'item':
      if (!ITEMS[action.index] || !visible(host, s, ITEMS[action.index]!.id) || s.leaving) return 'handled';
      if (s.mode) close(s);
      s.item = action.index;
      return open(host, s);
    case 'step': {
      const id = ITEMS[s.item]!.id;
      if (s.mode === 'choice') {
        const choices = choicesFor(host, s, id);
        s.choice = (s.choice + action.delta + choices.length) % choices.length;
        choices[s.choice]!.apply(host, s);
      } else if (s.mode === 'adjust' && isVolume(id)) return volumeStep(host, action.delta, id);
      else if (s.mode === 'adjust') adjust(host, s, ADJUST_AXIS[id]!, action.delta * 10);
      return 'handled';
    }
    case 'confirm':
      if (s.mode) close(s);
      return 'handled';
    case 'cancel':
      cancel(s);
      return 'handled';
    case 'leave':
      return s.leaving ? answerLeave(s, action.index) : 'handled';
    case 'grab':
      if (s.mode) close(s);
      s.grab = s.spot.screen;
      return 'handled';
    case 'drag': {
      if (s.spot.hidden) return 'handled';
      const origin = s.grab ?? s.spot.screen;
      const plan = planDrag({
        displays: host.screens,
        role: 'dmd',
        origin,
        current: s.spot.screen,
        zone: s.spot.zone,
        handle: action.handle,
        rect: action.rect,
        // Le score ne quitte pas la fenêtre du pack : sans pointeur, la zone reste sur son écran.
        ...(!host.packScore && { pointer: action.pointer }),
        snap: s.snap && !action.free,
        others: () => [],
      });
      s.spot = { ...s.spot, screen: plan.display, zone: plan.zone };
      s.notice = plan.display !== origin ? t('DMD sur l’écran {n} : relâche pour l’y laisser.', { n: plan.display + 1 }) : undefined;
      return 'handled';
    }
  }
}

/** Ce que montre le panneau du menu (page in-game-menu.html). */
export interface DmdMenuPanel {
  title: string;
  detail: string;
  /** `attention` : ligne mise en avant, pastille rouge (« Mise à jour disponible »). */
  sections: { title: string; items: { index: number; label: string; value: string; selected: boolean; open: boolean; disabled?: string; attention?: boolean }[] }[];
  choices?: { label: string; selected: boolean }[];
  leaving?: { title: string; choices: { label: string; selected: boolean }[] };
  hint: string;
  notice?: string;
  live?: string;
  mouse: string;
}

/**
 * Nom montré d'un groupe de touches du menu : le bouton de la borne (« Flipper gauche », « MagnaSave
 * droit », « Start », « Exit »), jamais la touche de l'encodeur ni le numéro d'un bouton de joystick.
 */
export function dmdMenuKeyNames(keys: DmdMenuKeys): (codes: string[]) => string {
  const names = new Map<string[], string>([
    [keys.previous, buttonInfo('leftFlipper').label],
    [keys.next, buttonInfo('rightFlipper').label],
    [keys.up, buttonInfo('leftMagna').label],
    [keys.down, buttonInfo('rightMagna').label],
    [keys.confirm, buttonInfo('start').label],
    [keys.exit, buttonInfo('exit').label],
  ]);
  return (codes) => (codes.length ? (names.get(codes) ?? codes.join(' / ')) : '');
}

/** Libellé d'une ligne : en « PuP-Pack et score », c'est le score qu'on place, cache ou ramène au cadre du pack. */
function labelOf(host: DmdMenuHost, it: (typeof ITEMS)[number]): string {
  if (host.packScore && it.id === 'shown') return t('Score');
  if (host.packScore && it.id === 'general') return t('Revenir au cadre du PuP-Pack');
  return it.label();
}

/** Panneau du menu, sur l'écran du playfield. `keyLabel` : nom montré d'un groupe de touches (dmdMenuKeyNames). */
export function dmdMenuPanel(host: DmdMenuHost, s: DmdMenuState, keyLabel: (codes: string[]) => string): DmdMenuPanel {
  const id = ITEMS[s.item]!.id;
  const line = (index: number) => {
    const it = ITEMS[index]!;
    const disabled = itemBlocked(host, s, it.id);
    return { index, label: outIndex(it.id) >= 0 ? t('Sortie : {name}', { name: host.outputVolumes?.[outIndex(it.id)]?.label ?? '' }) : labelOf(host, it), value: valueOf(host, s, it.id), selected: index === s.item && !s.leaving, open: index === s.item && Boolean(s.mode), ...(disabled && { disabled }), ...(it.id === 'update' && !host.update?.queued && !host.update?.seen && { attention: true }) };
  };
  const indices = (ids: readonly DmdItemId[]) => ITEMS.map((it, i) => (ids.includes(it.id) ? i : -1)).filter((i) => i >= 0);
  const prev = keyLabel(host.keys.previous);
  const next = keyLabel(host.keys.next);
  const up = keyLabel(host.keys.up);
  const down = keyLabel(host.keys.down);
  const ok = keyLabel(host.keys.confirm);
  const no = keyLabel(host.keys.exit);
  const choices = s.mode === 'choice' ? choicesFor(host, s, id) : [];
  const hint = s.leaving
    ? t('{previous} / {next} : choisir · {confirm} : valider · {exit} : continuer le réglage', { previous: prev, next, confirm: ok, exit: no })
    : s.mode === 'adjust'
      ? isVolume(id)
        ? t('{previous} / {next} : moins, plus (par 5 %) · {confirm} ou {exit} : fermer le réglage', { previous: prev, next, confirm: ok, exit: no })
        : id === 'width' || id === 'height'
        ? t('{previous} / {next} : réduire ou agrandir (maintenir pour aller vite) · {confirm} : valider · {exit} : annuler', { previous: prev, next, confirm: ok, exit: no })
        : up && down && !host.keys.magnaUnsure
          ? t('{previous} / {next} : gauche, droite · {up} / {down} : haut, bas (maintenir pour aller vite) · {confirm} : valider · {exit} : annuler', { previous: prev, next, up, down, confirm: ok, exit: no })
          : t('{previous} / {next} : déplacer (maintenir pour aller vite) · {confirm} : valider · {exit} : annuler', { previous: prev, next, confirm: ok, exit: no })
      : s.mode === 'choice'
        ? t('{previous} / {next} : {choice} · {confirm} : valider · {exit} : annuler', { previous: prev, next, choice: choices[s.choice]?.label ?? '', confirm: ok, exit: no })
        : s.page === 'main'
          ? t('{previous} / {next} : choisir une ligne · {confirm} : l’ouvrir · {exit} : reprendre la partie', { previous: prev, next, confirm: ok, exit: no })
          : t('{previous} / {next} : choisir une ligne · {confirm} : l’ouvrir · {exit} : retour', { previous: prev, next, confirm: ok, exit: no });
  const some = (ids: readonly DmdItemId[]) => indices(ids.filter((i) => shown(host, i))).map(line);
  const sections: DmdMenuPanel['sections'] =
    s.page === 'dmd'
      ? [
          { title: host.packScore ? (host.ownPlace ? t('Position du score · réglée pour cette table') : t('Position du score · cadre du PuP-Pack')) : host.ownPlace ? t('Position du DMD · réglée pour cette table') : t('Position du DMD · position générale'), items: some(PLACE_ITEMS) },
          ...(shown(host, 'dmdScore') ? [{ title: t('PuP-Pack et score'), items: some(['dmdScore']) }] : []),
          { title: '', items: some(['save', 'general', 'back']) },
        ]
      : s.page === 'sound'
        ? [{ title: t('Son'), items: some([...SOUND_ITEMS, 'back']) }]
        : s.page === 'debug'
          ? [{ title: t('Mode débogage'), items: some([...DEBUG_ITEMS, 'back']) }]
          : [
              ...(shown(host, 'update') ? [{ title: t('Table'), items: some(['update']) }] : []),
              { title: t('Réglages'), items: some(['goDmd', 'goSound', 'goDebug']) },
              { title: t('Partie'), items: some(['recenter3d', 'intensity3d', 'rules', 'capture', 'vpxPreset', 'framing', 'vpx', 'resume']) },
            ];
  return {
    title: s.page === 'main' ? t('Réglages en partie') : t('Réglages en partie · {page}', { page: { dmd: t('DMD'), sound: t('Son'), debug: t('Débogage') }[s.page] }),
    detail: t('{table} · configuration « {configuration} »', { table: host.table, configuration: host.configuration }),
    sections,
    ...(s.mode === 'choice' && { choices: choices.map((c, i) => ({ label: c.label, selected: i === s.choice })) }),
    ...(s.leaving && {
      leaving: {
        title: host.packScore ? t('La position du score a changé sans être enregistrée.') : t('La position du DMD a changé sans être enregistrée.'),
        choices: leaveLabels().map((label, i) => ({ label, selected: i === s.leaving!.choice })),
      },
    }),
    hint,
    ...(s.notice && { notice: s.notice }),
    // La mise en garde sur la fenêtre du DMD et l'aide de la souris ne concernent que la page du DMD.
    ...(host.live !== true && s.page === 'dmd' && { live: host.live }),
    mouse: s.page !== 'dmd' ? '' : host.packScore ? t('Souris : tire le cadre pour déplacer le score, un coin pour le redimensionner ; Alt maintenu : sans aimantation.') : t('Souris : tire le DMD pour le déplacer, jusque sur un autre écran ; tire un coin pour le redimensionner ; Alt maintenu : sans aimantation.'),
  };
}

/** Cadre du DMD sur un écran (fenêtre de cet écran par-dessus VPX) : fractions de l'écran. */
export interface DmdMenuFrame {
  zone: ScreenZone;
  label: string;
  hidden: boolean;
  /**
   * Aucune fenêtre du DMD de VPX dans cette partie : le cadre se remplit d'un aperçu (points du DMD),
   * pour voir la place qu'il prendra à la prochaine partie.
   */
  preview: boolean;
}

/**
 * Cadre à dessiner sur l'écran `index`, s'il porte le DMD. Quand la partie n'en montre aucun (`host.live`), seuls
 * la page du DMD, avec son explication, et la question sur la place non enregistrée le dessinent : sur les autres
 * pages, ce cadre et son aperçu passaient pour un défaut (signalement du 07/12/2026).
 */
export function dmdMenuFrame(host: DmdMenuHost, s: DmdMenuState, index: number): DmdMenuFrame | undefined {
  if (s.spot.screen !== index) return undefined;
  if (host.live !== true && s.page !== 'dmd' && !s.leaving) return undefined;
  const r = zoneRect(s.spot.zone, host.screens[index]!.bounds);
  return {
    zone: s.spot.zone,
    label: s.spot.hidden ? t('DMD masqué · {width} × {height}', { width: r.width, height: r.height }) : t('DMD · {width} × {height} en {x}, {y}', { width: r.width, height: r.height, x: r.x, y: r.y }),
    hidden: s.spot.hidden,
    preview: host.live !== true && !s.spot.hidden,
  };
}

/** Rectangle du DMD en pixels physiques du bureau (pour la fenêtre de VPX). */
export function dmdSpotRect(host: { screens: readonly DmdScreen[] }, spot: DmdSpot): Rect {
  const bounds = host.screens[spot.screen]!.bounds;
  const r = zoneRect(spot.zone, bounds);
  return { x: bounds.x + r.x, y: bounds.y + r.y, width: r.width, height: r.height };
}

/**
 * Place du DMD lue sur sa fenêtre (pixels physiques du bureau) : l'écran qui contient son centre, et
 * la zone qu'elle y occupe (format 4:1 verrouillé quand elle l'a, à un pixel près) ; undefined hors
 * de tout écran.
 */
export function dmdSpotOfRect(screens: readonly DmdScreen[], rect: Rect, hidden = false): DmdSpot | undefined {
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const screen = screens.findIndex((s) => cx >= s.bounds.x && cx < s.bounds.x + s.bounds.width && cy >= s.bounds.y && cy < s.bounds.y + s.bounds.height);
  if (screen < 0) return undefined;
  const b = screens[screen]!.bounds;
  const x = Math.max(0, rect.x - b.x);
  const y = Math.max(0, rect.y - b.y);
  const width = Math.min(rect.width, b.width - x);
  const height = Math.min(rect.height, b.height - y);
  const aspect = Math.abs(width - height * 4) <= 1 ? 4 : undefined;
  return { screen, hidden, zone: { x: x / b.width, y: y / b.height, width: width / b.width, height: height / b.height, ...(aspect && { aspect }) } };
}
