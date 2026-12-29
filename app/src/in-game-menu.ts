// Réglages en partie (packages/core/src/dmdplace.ts) : pendant une partie, les deux MagnaSave
// ensemble (sans eux, ou s'ils sont douteux, Crédit et Start : inGameMenuChords) ouvrent le menu de Cyber Pinball,
// « Position du DMD » en tête, puis « Tous les réglages de VPX » et « Reprendre la partie ».
//
// La combinaison est lue ici, VPX au premier plan : touches du clavier par GetAsyncKeyState
// (keysDown), boutons du joystick par le sondage de SDL (watchJoystickButtons). Elle n'est plus
// dans [Input] Mapping.InGameUI : VPX n'ouvre pas son propre menu par-dessus.
//
// Le menu ouvert, une fenêtre transparente couvre chaque écran de la borne, au-dessus de VPX : le
// cadre du DMD sur l'écran qui le porte (tiré à la souris, jusque sur un autre écran), le panneau
// sur l'écran du plateau, tourné vers le joueur. Celle du plateau prend le premier plan : VPX le
// perd et se met en pause (Player::OnFocusChanged), les boutons arrivent au menu. La fenêtre
// « Visual Pinball Score View » de VPX suit chaque réglage (setWindowBounds) : le joueur voit le
// vrai DMD bouger. Le plugin VPX « CyberPinballDmd » (dmd-suivi.cpp) donne la nouvelle taille à SDL
// (qui ne suit pas seul une fenêtre sans bordure redimensionnée de l'extérieur) et fait rechoisir sa
// mise en page à ScoreView : le DMD remplit sa nouvelle place tout de suite, sans bandes noires. À la
// sortie, VPX reprend le premier plan, et la partie.
//
// La place enregistrée vaut pour la table dans cette configuration (positions-dmd.json) ; elle
// est écrite dans le .ini de la table avant chaque partie (prepareDmdPlace), jamais pendant :
// VPX pourrait réécrire ce .ini en quittant.
//
// Table UnSpike (SPIKE 2) : le DMD est la fenêtre du jeu Stern (classe « unspike-display », processus
// d'UnSpike), que le menu déplace en direct à la place de celle de VPX ; sa place enregistrée est écrite
// dans le screen.ini d'UnSpike avant la partie suivante (unspike-screen.ts). Elle ne se masque pas.

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  SPIKE_WINDOW_CLASS,
  debugModeLabel,
  debugScreenLabel,
  nextDebugMode,
  nextDebugScreen,
  type DebugSettings,
  spaDmdValues,
  spaExtraDmdWindows,
  spaRegistryKey,
  validRomName,
  buttonKeys,
  cabinetRoleLabel,
  coinButton,
  CreditHold,
  dmdIniUpdate,
  dmdMenuAction,
  dmdMenuDirty,
  dmdMenuFrame,
  dmdMenuKey,
  dmdMenuPanel,
  dmdParkedRect,
  dmdPlaceOf,
  type DmdPlace,
  dmdPlaceSettings,
  scorePlaceOf,
  scoreZoneInWindow,
  withScorePlace,
  switchDmdMenuPlace,
  type DmdMenuPlace,
  dmdSpotOfRect,
  dmdSpotRect,
  vpxDmdWindowState,
  findTableIni,
  IniDocument,
  inGameMenuChords,
  inGameMenuPhrase,
  magnasInDoubt,
  dmdMenuKeyNames,
  markDmdGeneral,
  markDmdSaved,
  matchScreens,
  ownRulesButton,
  PressEdge,
  readDmdPlaces,
  readTextIfExists,
  roleZone,
  ROLES,
  rulesShortcutPhrase,
  saveDmdPlaces,
  startDmdMenu,
  t,
  tn,
  unusedScreensOf,
  vpxMenuKeys,
  vpxPovKeys,
  windowsVk,
  withDmdPlace,
  writtenKey,
  type ScriptFacts,
  type CabinetConfiguration,
  type DmdMenuAction,
  type DmdMenuHost,
  type DmdMenuOutcome,
  type DmdMenuState,
  type DmdScreen,
  type DmdSpot,
  type InGameRulesOutcome,
  type ObservedDisplay,
  type RemoteButton,
  type Rect,
  type Rotation,
  TABLE_QUALITY_CHOICES,
  type TableEntry,
  type VpxDisplayIdFormat,
  vpxKeyLog,
  type VpxKeyOutcome,
  isVpxPlayerWindow,
  vpxAncillaryRole,
} from '@cyberpinball/core';
import { bringToFront, hkcuSetValue, keysDown, listWindows, readProcessChannelVolumes, setProcessChannelVolumes, setProcessSessionVolume, setWindowBounds, type WindowInfo } from '@cyberpinball/win-displays';
import { sendVpxKey } from './vpx-key';
import { app, BrowserWindow, ipcMain, type Input } from 'electron';
import { keyboardFollows } from './foreground';
import { createInGameRules, rulesTargets, type GameRulesSource, type InGameRules } from './in-game-rules';
import { joystickButtonsHeld, onJoystickInput, watchJoystickButtons } from './joystick-input';
import { keepOverlayOnScreen } from './cover-display';
import { keepDrawnUnder } from './draw-under';
import { dmdScoreNote, dmdScoreRow, saveDmdScoreMode, type DmdScoreSpot } from './dmd-score';
import { chooseTableQuality, tableChoiceWord, tableQualityChoice } from './qualite-vpx-table';
import { startScoreDirect, type ScoreDirect } from './score-direct';
import { createWindow, OFFSCREEN, windowRect } from './offscreen';
import { VIRTUAL_DMD_TITLE } from './virtual-dmd-placement';
import { startOutputVolumes, type OutputVolumeSession } from './output-volumes';
import { spikeVolumeHost, startSpikeVolume } from './unspike-volume';
import { spikeFactsOf } from './unspike';
import { startBackglassVolume, startPlayfieldVolume, type PlayfieldVolumeSession } from './playfield-volume';
import { startGainVolume, startRelativeVolumes, type GainSession, type RelativeSession } from './table-mix';

/** Avant le lancement de VPX, pour que le volume du PuP-Pack du menu agisse pendant la partie. */
export { prepareSoundDirect } from './table-mix';

/** Titres des fenêtres de VPX 10.8.1 (Window.cpp). */
// Fenêtres de VPX : reconnues par vpxgamewindow.ts (isVpxPlayerWindow, vpxAncillaryRole), jamais par un titre écrit ici.
/** VPX classique (10.6, 10.7) : pas de ScoreView ; le DMD est la fenêtre de dmdext (virtual-dmd-placement.ts). */
const CLASSIC_DMD_TITLE = VIRTUAL_DMD_TITLE;
/** Sondage de la combinaison pendant la partie. */
const COMBO_POLL_MS = 25;
/** VPX reprend le premier plan avant qu'on lui appuie la touche de son menu. */
const VPX_MENU_DELAY_MS = 200;
/** DMD masqué pour la table : sa fenêtre, guettée dès le lancement, est rangée hors des écrans. */
const PARK_POLL_MS = 40;
const PARK_GIVE_UP_MS = 120_000;
/** Table VPinSPA : les DMD en trop, guettés toute la partie. */
const SPA_PARK_POLL_MS = 250;
/** Capture des écrans pour un rapport : le menu transparent ce temps-là avant la prise. */
const CAPTURE_HIDE_MS = 300;

/** Valeur de la ligne « Capturer les écrans pour un rapport » : ce qui attend déjà le rapport. */
const captureLine = (n: number): string => (n ? tn(n, '{n} en attente', '{n} en attente') : '');

/** Ce que dit la ligne du pré-réglage de VPX quand il change : il vaut à la partie suivante de la table. */
const VPX_PRESET_NOTE = (): string => t('Retenu pour cette table : il s’applique à sa prochaine partie.');

/** La partie en cours, telle que le menu en a besoin. */
export interface InGameContext {
  /** Processus de VPX ; undefined : partie simulée (essais hors écran), aucune fenêtre de VPX. */
  pid: number | undefined;
  table: TableEntry;
  /** Configuration de la borne branchée. */
  cabinet: CabinetConfiguration;
  /** Écrans branchés. */
  displays: ObservedDisplay[];
  /** Zone du plateau (pixels physiques) et sens de sa mise en page : où se pose le panneau. */
  place: { zone: Rect; rotation: Rotation } | undefined;
  /** VPinballX.ini de la partie : la touche du menu de VPX. */
  configurationIni: string;
  /**
   * La partie se joue dans le casque (vr.ts) : le menu de Cyber Pinball, sur les écrans, n'y serait
   * pas vu. La combinaison ouvre alors directement le menu de VPX, qui s'affiche dans le casque
   * (sa page « Virtual Reality Settings » cale la table).
   */
  vr?: boolean;
  /** Table Stern Spike (VPinSPA.Controller) : son DMD n'est pas celui de VPX, il prend sa place à la partie suivante (prepareSpaDmdPlace). */
  spa?: boolean;
  /**
   * Copie gérée de VPX classique (10.6, 10.7) : son DMD est la fenêtre « Virtual DMD » de dmdext, que le menu déplace en direct ;
   * son et règles du menu, Vision 3D et menu de VPX n'y sont pas (ils écrivent les réglages du VPX de Cyber Pinball).
   */
  classic?: boolean;
  /** VPX corrigé de série 21 ou plus : une touche (vpxPovKeys) ouvre directement sa page Point Of View. */
  povPage?: boolean;
  dataDir: string;
  /** Vision 3D activée pour cette partie (vision3d.ts) : l'état du suivi, le recentrage, l'intensité. */
  vision3d?: { state: () => string; recenter: () => void; intensity: () => string; nextIntensity: () => string };
  /** Règles de la table, lisibles pendant la partie (in-game-rules.ts) ; absent dans le casque. */
  rules?: GameRulesSource;
  /** Un PuP-Pack dessine dans la fenêtre du DMD (même sans la ligne Priority.PUP = 0 du .ini) : la ligne « Score du DMD avec le PuP-Pack » (dmd-score.ts). */
  dmdScore?: {
    facts: ScriptFacts | undefined;
    /** Le plugin dessine le pack et le score dans cette partie : le menu en change ce qui est montré, et la place du score (score-direct.ts). */
    spot?: DmdScoreSpot;
  };
  /** Partie sur les écrans avec les pré-réglages de VPX : la ligne « Pré-réglage de VPX de cette table » (qualite-vpx-table.ts), pour la partie suivante. */
  vpxPreset?: boolean;
}

export interface InGameMenu {
  /** Partie lancée : la combinaison est guettée. */
  arm(game: InGameContext): void;
  /** Fin de la partie : plus de guet, le menu se ferme. */
  disarm(): void;
  /**
   * VPX vient d'être lancé : si la table a son DMD masqué, sa fenêtre est guettée dès maintenant et
   * rangée hors des écrans avant même son premier affichage (le menu n'est armé qu'une fois la table
   * à l'écran).
   */
  watchHiddenDmd(launch: HiddenDmdLaunch): void;
  /** Essais sans opérateur : ouvre le menu comme la combinaison. */
  open(): void;
  isOpen(): boolean;
  /**
   * Le téléphone (phone-remote.ts) peut-il ouvrir le menu, comme la combinaison : vrai, ou pourquoi
   * pas (aucune partie, mode invité, partie dans le casque, où le menu de VPX prend sa place).
   */
  openable(): true | string;
  /** Ce que le téléphone montre du menu ouvert : ses lignes (ou ses choix), chacune avec son geste ; undefined s'il est fermé. */
  remote(): InGameRemote | undefined;
  /** Un bouton tenu au téléphone, comme celui de la borne (flippers, Start, Exit ; MagnaSave : la hauteur). */
  button(b: RemoteButton, repeat: boolean): void;
}

/** Ce que le guet du DMD masqué demande au lancement de VPX. */
export interface HiddenDmdLaunch {
  /** Processus de VPX ; undefined : partie simulée, rien à guetter. */
  pid: number | undefined;
  table: TableEntry;
  cabinet: CabinetConfiguration;
  displays: ObservedDisplay[];
  dataDir: string;
  /** Table Stern Spike (VPinSPA) : son DMD est la fenêtre du contrôleur, les autres DMD sont rangés (spaExtraDmdWindows). */
  spa?: boolean;
  /** Un PuP-Pack dessine dans la fenêtre du DMD pendant la partie (pupInDmdWindow) : elle reste à sa place. */
  pupInDmdWindow?: boolean;
  /**
   * La décision des règles (medias-partie.ts, `parkDmd`) : rien de ce que VPX dessine ne montre le DMD de la table, sa fenêtre
   * est rangée. Défini, elle commande seule ; absent : la place masquée du joueur et `pupInDmdWindow` décident (ancien guet).
   */
  park?: boolean;
}

/** Le menu ouvert, vu du téléphone. */
export interface InGameRemote {
  title: string;
  note: string;
  items: { label: string; detail?: string; quiet?: boolean; pick?: () => void }[];
  current: number;
}

/** Écrans de la configuration branchés, l'écran du plateau d'abord, chacun nommé par ce qu'il montre. */
export function menuScreens(cabinet: CabinetConfiguration, displays: ObservedDisplay[]): DmdScreen[] {
  const { matched } = matchScreens(cabinet.screens, displays);
  // Écrans sans rôle laissés à Windows : rien ne s'y pose, réglage du DMD compris.
  const leftToWindows = unusedScreensOf(cabinet) === 'windows';
  const order = [...new Set([...ROLES.map((r) => cabinet.roles[r.id]).filter((fp): fp is string => Boolean(fp)), ...(leftToWindows ? [] : cabinet.screens.map((s) => s.fingerprint))])];
  return order
    .filter((fp) => matched.has(fp))
    .map((fp, i) => {
      const d = matched.get(fp)!;
      const roles = ROLES.filter((r) => cabinet.roles[r.id] === fp).map((r) => cabinetRoleLabel(cabinet, r.id, r.label));
      const name = roles.length ? roles.join(' + ') : d.friendlyName || d.monitorDescription || d.gdiName;
      return { fingerprint: fp, label: `${i + 1} · ${name} (${d.bounds.width} × ${d.bounds.height})`, bounds: d.bounds };
    });
}

/** Place générale du DMD dans la configuration (zones de l'assistant) ; undefined sans DMD branché. */
export function generalSpot(cabinet: CabinetConfiguration, screens: DmdScreen[]): DmdSpot | undefined {
  const screen = screens.findIndex((s) => s.fingerprint === cabinet.roles.dmd);
  return screen < 0 ? undefined : { screen, zone: roleZone(cabinet, 'dmd'), hidden: false };
}

/**
 * Avant la partie : la place du DMD de cette table dans la configuration branchée, écrite dans
 * [ScoreView] du .ini de la table ; sans place (ou son écran absent), les clés écrites la dernière
 * fois sont retirées et la table suit la disposition générale. Rend ce qui a été fait, pour le journal.
 */
export function prepareDmdPlace(
  table: TableEntry,
  ctx: { cabinet: CabinetConfiguration; displays: ObservedDisplay[]; dataDir: string; format: VpxDisplayIdFormat },
  score?: { keepWindow: boolean },
  /** Place à défaut de celle de la table : la marge de la Grille du fronton (le DMD réduit au centre de sa zone). */
  fallback?: DmdPlace,
): string | undefined {
  const file = readDmdPlaces(ctx.dataDir);
  const own = dmdPlaceOf(file, ctx.cabinet.id, table.id);
  const place = own ?? fallback;
  const display = place && matchScreens(ctx.cabinet.screens, ctx.displays).matched.get(place.screen);
  const ini = findTableIni(table.file);
  const key = writtenKey(ini.path);
  const written = file.written?.[key];
  if (!place && !written) return undefined;
  // Pack et score ensemble (dmd-score.ts) : la fenêtre garde toute la zone du DMD, la place du score est gardée à part.
  const wanted = { ...(display && !score?.keepWindow ? dmdPlaceSettings(place, display, ctx.format) : {}) };
  const update = dmdIniUpdate(readTextIfExists(ini.path), Object.keys(wanted).length ? wanted : undefined, written);
  if (update.content === '') fs.rmSync(ini.path, { force: true });
  else if (update.content !== undefined) fs.writeFileSync(ini.path, update.content);
  const next = { ...(file.written ?? {}) };
  if (update.written) next[key] = update.written;
  else delete next[key];
  saveDmdPlaces(ctx.dataDir, { ...file, written: next });
  if (score?.keepWindow && place) return `Position du DMD (${table.id}) : la fenêtre garde toute la zone du DMD (PuP-Pack), la place de la table attend une partie sans lui.`; // i18n-ignore : journal
  if (place && !display) return `Position du DMD (${table.id}) : écran de la place enregistrée absent, position générale pour cette partie.`; // i18n-ignore : journal
  if (place && !own) return `Position du DMD (${table.id}) : marge de la Grille du fronton (${update.written?.ScoreViewWidth} × ${update.written?.ScoreViewHeight} en ${update.written?.ScoreViewWndX}, ${update.written?.ScoreViewWndY})${update.content === undefined ? ', déjà écrite' : ''}.`; // i18n-ignore : journal
  if (place) return `Position du DMD (${table.id}) : ${place.hidden ? 'masqué' : `place de la table (${update.written?.ScoreViewWidth} × ${update.written?.ScoreViewHeight} en ${update.written?.ScoreViewWndX}, ${update.written?.ScoreViewWndY})`}${update.content === undefined ? ', déjà écrite' : ''}.`; // i18n-ignore : journal
  return update.content !== undefined ? `Position du DMD (${table.id}) : la table suit de nouveau la position générale.` : undefined; // i18n-ignore : journal
}

/**
 * Tables Stern Spike (VPinSPA.Controller) : la fenêtre DMD est celle du contrôleur, qui lit sa place
 * dans HKCU\Software\Freeware\Visual PinMame\<rom> (vpinspa-dmd.ts), pas dans le .ini de la table.
 * Écrite avant chaque partie, de la place de la table, sinon de la zone DMD de la configuration.
 * Rend la ligne du journal. Le registre de la ROM est celui de l'utilisateur (HKCU), jamais HKLM.
 */
export function prepareSpaDmdPlace(
  table: TableEntry,
  spa: { rom?: string },
  ctx: { cabinet: CabinetConfiguration; displays: ObservedDisplay[]; dataDir: string },
  write: (key: string, name: string, value: number) => void = writeRegistryDword,
): string {
  if (!validRomName(spa.rom)) return `Position du DMD (${table.id}) : VPinSPA sans nom de ROM lisible dans le script, fenêtre laissée à sa place d'origine.`; // i18n-ignore : journal
  const matched = matchScreens(ctx.cabinet.screens, ctx.displays).matched;
  const place = dmdPlaceOf(readDmdPlaces(ctx.dataDir), ctx.cabinet.id, table.id);
  const values = spaDmdValues(place, ctx.cabinet, [...matched].map(([fingerprint, display]) => ({ fingerprint, display })));
  if (!values) return `Position du DMD (${table.id}) : VPinSPA, aucun écran pour le DMD, fenêtre laissée à sa place d'origine.`; // i18n-ignore : journal
  const key = spaRegistryKey(spa.rom);
  try {
    for (const [name, value] of Object.entries(values)) write(key, name, value);
  } catch (error) {
    return `Position du DMD (${table.id}) : VPinSPA, écriture du registre impossible (${(error as Error).message}).`; // i18n-ignore : journal
  }
  return `Position du DMD (${table.id}) : VPinSPA (${spa.rom}) ${place?.hidden ? 'masqué, rangé hors des écrans' : `${values.dmd_width} × ${values.dmd_height} en ${values.dmd_pos_x}, ${values.dmd_pos_y}`}.`; // i18n-ignore : journal
}

/** Écrit une valeur DWORD sous HKCU, la clé créée au besoin (sans lancer de processus). */
function writeRegistryDword(key: string, name: string, value: number): void {
  hkcuSetValue(key, name, value, true);
}

/** Une fenêtre par écran pendant le menu. */
interface ScreenWindow {
  win: BrowserWindow;
  index: number;
  loaded: boolean;
}

export function createInGameMenu(opts: {
  log: (line: string) => void;
  /** La porte game.settings du mode invité est ouverte. */
  allowed: () => boolean;
  /** Le menu s'est ouvert, fermé ou a changé : le téléphone suit (phone-remote.ts). */
  changed?: () => void;
  /** Le joueur vient d'ouvrir le menu (combinaison ou téléphone) : il le connaît, sa leçon n'a plus lieu d'être (didacticiel-partie.ts). */
  opened?: () => void;
  /** Une carte posée sur la partie a les boutons : Crédit maintenu et le bouton des règles n'ouvrent rien, seule la combinaison. */
  covered?: () => boolean;
  /** Nouvelle version de la table chez VPS (table-updates.ts) : la ligne « Mise à jour disponible », et si le joueur l'a déjà demandée dans cette partie. */
  tableUpdate?: (table: TableEntry) => { text: string; queued: boolean; seen: boolean } | undefined;
  /** Le joueur a choisi « Mise à jour disponible » : l'écran de mise à jour de la table s'ouvrira à la fin de la partie. */
  updateAfterGame?: (table: TableEntry) => void;
  /** Mode débogage (debogage.ts) : le sous-menu « Mode débogage » du menu. Absent : sous-menu caché. */
  debug?: () => { settings(): DebugSettings; update(change: Partial<DebugSettings>): void };
  /**
   * Captures pour un rapport (report-captures.ts) : la ligne « Capturer les écrans pour un rapport ».
   * `screens` capture chaque écran (undefined, ou ce qui a empêché) ; `pending` : combien attendent.
   */
  capture?: { screens(): Promise<string | undefined>; pending(): number };
}): InGameMenu {
  let game: InGameContext | undefined;
  let comboTimer: NodeJS.Timeout | undefined;
  let stopWatch: (() => void) | undefined;
  /** Volume des bruits de la partie (playfield-volume.ts) : la ligne « Volume des bruits » du menu. */
  let volume: PlayfieldVolumeSession | undefined;
  /** Volume de la musique et des voix (MusicVolume) : la ligne « Volume de la musique et des voix », même mécanique. */
  let music: PlayfieldVolumeSession | undefined;
  /** Volume de chaque sortie audio (output-volumes.ts) : les lignes « Sortie », par table. */
  let outputs: OutputVolumeSession | undefined;

  let spike: { end(): void } | undefined;
  /** Partie d'une table UnSpike : le DMD réglé est la fenêtre du jeu Stern (sternWindow). */
  let stern = false;
  /** Valeurs voulues (0 à 200) des deux volumes ci-dessus, volume du PuP-Pack et amplification de la ROM (table-mix.ts). */
  let relative: RelativeSession | undefined;
  let pup: GainSession | undefined;
  let rom: GainSession | undefined;
  /** Combinaison vue enfoncée : elle doit être relâchée avant de rouvrir le menu. */
  let latched = false;
  /** `rules` : le menu montre les règles de la table (in-game-rules.ts), qui prennent les boutons. */
  let menu: { host: DmdMenuHost; state: DmdMenuState; windows: ScreenWindow[]; panel: number; vpx?: WindowInfo; applied: string; vpxHidden: boolean; desktop: Rect[]; vpxState?: ReturnType<typeof vpxDmdWindowState> | undefined; otherPlace?: DmdMenuPlace; rules?: InGameRules } | undefined;
  /** Le score et le PuP-Pack, changés pendant cette partie (score-direct.ts) ; absent : le plugin ne s'en mêle pas. */
  let score: ScoreDirect | undefined;
  /** Où la fenêtre du DMD était au début de la partie, sans place de la table. */
  let windowSpot: DmdSpot | undefined;
  /** Crédit maintenu, ou le bouton « Afficher les règles » : les règles, sans passer par le menu. */
  const creditHold = new CreditHold();
  const rulesPress = new PressEdge();
  /** Le bouton « Afficher les règles » quand il ouvre les nôtres dans cette partie (ownRulesButton). */
  let rulesButton: string | undefined;
  /** Guet de la fenêtre du DMD de VPX, à ranger hors des écrans (DMD masqué pour la table). */
  let parkTimer: NodeJS.Timeout | undefined;

  /** Les combinaisons qui ouvrent le menu, chacune en codes de boutons. */
  function comboCodes(cabinet: CabinetConfiguration): string[][] {
    const keys = buttonKeys(cabinet.buttons);
    return inGameMenuChords(keys).map((ids) => ids.map((id) => keys[id]!).filter(Boolean));
  }

  /** La combinaison est-elle tenue, maintenant ? Clavier par Windows, joystick par SDL. */
  function comboDown(codes: string[]): boolean {
    if (!codes.length) return false;
    const joystick = new Set(joystickButtonsHeld());
    const vks = codes.filter((c) => !c.startsWith('SDLJoy_')).map(windowsVk);
    if (vks.some((vk) => vk === undefined)) return false;
    let keyboard: number[] = [];
    try {
      keyboard = vks.length ? keysDown(vks as number[]) : [];
    } catch {
      return false; // API de Windows indisponible
    }
    return codes.every((c) => (c.startsWith('SDLJoy_') ? joystick.has(c) : keyboard.includes(windowsVk(c)!)));
  }

  function poll(): void {
    if (!game) return;
    // Menu ouvert : un Crédit ou un bouton des règles tenu alors ne comptera pas à la reprise.
    if (menu) {
      creditHold.waitRelease();
      return rulesPress.waitRelease();
    }
    const down = comboCodes(game.cabinet).some(comboDown);
    if (down && !latched) {
      latched = true;
      // Mode invité : la porte game.settings est fermée, la partie continue sans menu.
      if (!opts.allowed()) opts.log('Réglages en partie : fermés en mode invité.'); // i18n-ignore : journal
      else if (game.vr) openVpxMenuInHeadset();
      else open();
    } else if (!down) latched = false;
    if (menu) return;
    if (opts.covered?.()) {
      creditHold.waitRelease();
      return rulesPress.waitRelease();
    }
    const asked = rulesAsked();
    if (asked) {
      opts.log(`Règles en partie (${game.table.id}) : demandées par ${asked}.`); // i18n-ignore : journal
      open(true);
    }
  }

  /**
   * Le geste qui vient de demander les règles sans passer par le menu (ouvertes aussi en mode invité : lire
   * ne règle rien) : un appui sur « Afficher les règles », ou Crédit tenu assez longtemps.
   */
  function rulesAsked(): string | undefined {
    if (!game?.rules) return undefined;
    const keys = buttonKeys(game.cabinet.buttons);
    const pressed = rulesButton !== undefined && rulesPress.update(comboDown([rulesButton]));
    const coin = keys[coinButton(keys)];
    const down = coin !== undefined && comboDown([coin]);
    const held = creditHold.update(down, down && Boolean(keys.start) && comboDown([keys.start!]), Date.now());
    if (pressed) return 'le bouton « Afficher les règles »'; // i18n-ignore : journal
    return held ? 'Crédit maintenu' : undefined; // i18n-ignore : journal
  }

  /** En VR : la touche du menu de VPX, appuyée pour lui (il a le premier plan pendant la partie). */
  function openVpxMenuInHeadset(): void {
    if (!game) return;
    const code = vpxMenuKeys(IniDocument.parse(readTextIfExists(game.configurationIni))).find((c) => windowsVk(c) !== undefined);
    const vk = code === undefined ? undefined : windowsVk(code);
    const outcome: VpxKeyOutcome = vk === undefined ? 'no-key' : !game.pid || OFFSCREEN ? 'no-window' : sendVpxKey(vk, game.pid);
    opts.log(`Réglages en partie (${game.table.id}) : partie dans le casque, ${vpxKeyLog('ouvrir son menu', code, outcome)}.`); // i18n-ignore : journal
  }

  function vpxWindow(match: (w: WindowInfo) => boolean): WindowInfo | undefined {
    if (!game?.pid || OFFSCREEN) return undefined;
    try {
      return listWindows((w) => w.pid === game!.pid && match(w))[0];
    } catch {
      return undefined;
    }
  }

  /** La fenêtre du jeu Stern d'une partie UnSpike (processus d'UnSpike, pas celui de VPX) : la plus grande des visibles. */
  function sternWindow(): WindowInfo | undefined {
    if (!game?.pid || OFFSCREEN) return undefined;
    try {
      const area = (w: WindowInfo) => w.rect.width * w.rect.height;
      return listWindows((w) => w.className === SPIKE_WINDOW_CLASS && w.visible && !w.minimized).sort((a, b) => area(b) - area(a))[0];
    } catch {
      return undefined;
    }
  }

  /** La place à régler : celle du score sur le pack (`forScore`), ou celle de la fenêtre du DMD. */
  function placeFor(g: InGameContext, screens: DmdScreen[], forScore: boolean): { own: boolean; general: DmdSpot | undefined; stored: DmdSpot } {
    const places = readDmdPlaces(g.dataDir);
    const own = (forScore ? scorePlaceOf : dmdPlaceOf)(places, g.cabinet.id, g.table.id);
    const dmd = screens.findIndex((s) => s.fingerprint === g.cabinet.roles.dmd);
    const general = forScore ? { screen: dmd, zone: g.dmdScore!.spot!.auto, hidden: false } : generalSpot(g.cabinet, screens);
    const at = own ? screens.findIndex((s) => s.fingerprint === own.screen) : -1;
    const ownSpot = own && at >= 0 ? { screen: at, zone: own.zone, hidden: Boolean(own.hidden) } : undefined;
    const stored = ownSpot ?? (forScore ? undefined : windowSpot) ?? general ?? { screen: 0, zone: { x: 0.3, y: 0.4, width: 0.4, height: 0.1, aspect: 4 }, hidden: false };
    return { own: Boolean(own), general, stored };
  }

  /** Le réglage de la place se voit-il pendant la partie ? Sinon, pourquoi. `window` : état de la fenêtre du DMD de VPX, s'il y en a une. */
  function liveText(g: InGameContext, packScore: boolean, window: ReturnType<typeof vpxDmdWindowState> | undefined): true | string {
    if (packScore) {
      if (!score?.live) return t('Le PuP-Pack garde toute la fenêtre du DMD : le cadre est la place du score, qui s’appliquera à la prochaine partie.');
      return score.effect === 'both' || t('Le PuP-Pack est affiché seul : le cadre est la place que prendra le score avec « PuP-Pack et score ».');
    }
    if (stern) return window ? true : t('La fenêtre du jeu Stern n’est pas encore ouverte : la place choisie s’enregistre et s’appliquera à la prochaine partie.');
    if (g.spa) return t('Cette table (Stern Spike) a son propre DMD, que ce menu ne déplace pas pendant la partie : la place choisie s’y appliquera à la prochaine partie.');
    if (window === 'empty') return t('VPX n’a encore rien dessiné dans la fenêtre du DMD : la table ne lui envoie aucun DMD (réglage de la table pour le mode bureau, ou table sans DMD). La place choisie s’enregistre et servira dès que la table en enverra un.');
    if (window) return true;
    return g.classic
      ? t('Aucune fenêtre « Virtual DMD » de dmdext dans cette partie (DMD dessiné par la table elle-même, ou dmdext absent) : ce VPX n’a pas d’autre DMD à déplacer ; la place choisie s’enregistre et servira dès que dmdext en ouvrira un.')
      : t('VPX n’a pas ouvert de fenêtre pour le DMD dans cette partie (DMD éteint ou incrusté dans le plateau) : la place choisie se verra à la prochaine partie.');
  }

  /**
   * Le score du DMD et le PuP-Pack, changés pendant la partie : la ligne « Position » règle la place du score quand le pack
   * tient la fenêtre, celle de la fenêtre sinon. La place qu'on quitte est gardée, pas enregistrée.
   */
  function followScoreEffect(): void {
    if (!menu || !game || !score) return;
    const { host, state } = menu;
    const dmd = game.cabinet.roles.dmd;
    const forScore = score.placesScore && host.screens.some((s) => s.fingerprint === dmd);
    if (Boolean(host.packScore) !== forScore) {
      const place = placeFor(game, host.screens, forScore);
      const left = switchDmdMenuPlace(state, menu.otherPlace ?? { spot: place.stored, saved: place.stored });
      menu.otherPlace = left;
      host.ownPlace = place.own;
      if (place.general) host.general = place.general;
      else delete host.general;
      if (forScore) host.packScore = true;
      else delete host.packScore;
    }
    host.live = liveText(game, forScore, menu.vpxState);
  }

  /** `reading` : droit sur les règles (Crédit maintenu), sans montrer le menu. */
  function open(reading = false): void {
    if (!game || menu) return;
    const g = game;
    const screens = menuScreens(g.cabinet, g.displays);
    if (!screens.length) {
      opts.log('Réglages en partie : aucun écran de la configuration retrouvé, menu pas ouvert.'); // i18n-ignore : journal
      return;
    }
    if (!reading) opts.opened?.();
    // Le pack occupe toute la fenêtre : la place réglée est celle du score. Déplacer la fenêtre rétrécirait le pack.
    const dmdScreen = screens.findIndex((s) => s.fingerprint === g.cabinet.roles.dmd);
    const packScore = !stern && dmdScreen >= 0 && Boolean(score?.placesScore);
    const { own, general, stored } = placeFor(g, screens, packScore);
    // Table UnSpike : la fenêtre du jeu Stern. Table VPinSPA : le ScoreView de VPX est rangé (spaExtraDmdWindows), le menu ne le ramène pas. Plugin muet : la fenêtre du pack ne bouge pas.
    const vpx = stern ? sternWindow() : g.spa || (packScore && !score?.live) ? undefined : vpxWindow(g.classic ? (w) => w.title === CLASSIC_DMD_TITLE : (w) => vpxAncillaryRole(w) === 'dmd');
    const desktop = g.displays.map((d) => d.bounds);
    // Fenêtre du DMD rangée hors des écrans (ou encore d'un pixel) : le DMD est masqué. Invisible sur
    // un écran, elle attend sa première image : la table n'envoie pas de DMD, il n'est pas masqué.
    // La fenêtre du jeu Stern ne se masque jamais.
    const vpxState = vpxDmdWindowState(desktop, vpx);
    const vpxHidden = !stern && vpxState === 'parked';
    // Départ : la fenêtre du DMD telle que VPX l'a ouverte, sinon la place enregistrée, sinon la générale.
    const fromVpx = vpx && !packScore && vpxState === 'shown' ? dmdSpotOfRect(screens, vpx.rect) : undefined;
    // Sans place à elle, la fenêtre peut être dans l'habillage du FullDMD : le réglage du score l'y ramènera.
    if (!score?.switched) windowSpot ??= fromVpx;
    const spot = fromVpx ?? (vpxHidden && !packScore ? { ...stored, hidden: true } : stern ? { ...stored, hidden: false } : stored);
    const vpxKey = vpxMenuKeys(IniDocument.parse(readTextIfExists(g.configurationIni))).find((c) => windowsVk(c) !== undefined);
    const keys = buttonKeys(g.cabinet.buttons);
    const group = (...codes: (string | undefined)[]) => codes.filter((c): c is string => Boolean(c));
    const update = opts.tableUpdate?.(g.table);
    const dmdScore = g.dmdScore ? dmdScoreRow(g.table, g.dmdScore.facts) : undefined;
    const playfield = screens.findIndex((s) => s.fingerprint === g.cabinet.roles.playfield);
    const host: DmdMenuHost = {
      screens,
      keys: {
        previous: group(keys.leftFlipper),
        next: group(keys.rightFlipper),
        confirm: group(keys.start, 'NumpadEnter'),
        exit: group(keys.exit),
        up: group(keys.leftMagna),
        down: group(keys.rightMagna),
        ...(magnasInDoubt(keys) && { magnaUnsure: true }),
      },
      table: g.table.title || g.table.id,
      configuration: g.cabinet.name,
      ownPlace: own,
      ...(general && { general }),
      ...(packScore && { packScore: true }),
      ...(score?.live && { scoreLive: true }),
      ...(stern && { hideBlocked: t('La fenêtre du jeu Stern ne se masque pas : c’est elle qui montre le score et les animations de la table.') }),
      ...(stern && playfield >= 0 && { coverBlocked: playfield }),
      live: liveText(g, packScore, vpx && vpxState),
      ...(povKey(g) && { framingDirect: true }),
      ...(g.classic && { vpxMenuBlocked: t('Cette partie se joue avec un VPX classique (10.6 ou 10.7) : ses réglages et son cadrage ne s’ouvrent pas d’ici, seule la position du DMD de dmdext se règle.') }),
      ...(!g.classic && !vpxKey && { vpxMenuBlocked: t('Aucune touche du clavier n’ouvre le menu de VPX : un bouton de la borne a pris F12.') }),
      ...(outputs?.table && { tableVolume: outputs.table.volume, tableVolumeNote: outputs.table.note }),
      ...(relative && { playfieldVolume: relative.volume('playfield'), playfieldVolumeNote: relative.note('playfield') }),
      ...(relative && { backglassVolume: relative.volume('backglass'), backglassVolumeNote: relative.note('backglass') }),
      ...(rom && { romGain: rom.volume, romGainNote: rom.note }),
      ...(pup && { pupVolume: pup.volume, pupVolumeNote: pup.note }),
      ...(dmdScore && { dmdScore: { mode: dmdScore.mode, note: dmdScoreNote(dmdScore.mode, Boolean(score?.live)) } }),
      ...(g.vpxPreset && { vpxPreset: { choices: TABLE_QUALITY_CHOICES.map(tableChoiceWord), index: Math.max(0, TABLE_QUALITY_CHOICES.indexOf(tableQualityChoice(g.dataDir, g.table.id))), note: VPX_PRESET_NOTE() } }),
      ...(outputs?.lines.length && { outputVolumes: outputs.lines.map((l) => ({ label: l.label, volume: l.volume, note: l.note })) }),
      ...(g.vision3d && { vision3d: vision3dLine(g.vision3d.state()), vision3dIntensity: g.vision3d.intensity() }),
      ...(g.rules && { rules: t('ou {gesture}', { gesture: rulesShortcutPhrase(g.cabinet.buttons, rulesButton !== undefined) }) }),
      ...(update && { update: { text: update.text, ...(update.queued && { queued: true }), ...(update.seen && { seen: true }) } }),
      ...(opts.debug && { debug: debugLines(opts.debug().settings()) }),
      ...(opts.capture && { capture: captureLine(opts.capture.pending()) }),
    };
    const panel = Math.max(0, playfield);
    const windows = screens.map((screen, index) => overlay(screen, index, index === panel));
    menu = { host, state: startDmdMenu(spot), windows, panel, ...(vpx && { vpx }), applied: '', vpxHidden, desktop, vpxState: vpx && vpxState };
    if (reading) return startRules();
    opts.log(`Réglages en partie (${g.table.id}) : menu ouvert, DMD ${stern ? (vpx ? `du jeu Stern (UnSpike), fenêtre en ${vpx.rect.width} × ${vpx.rect.height} à ${vpx.rect.x}, ${vpx.rect.y}` : 'du jeu Stern (UnSpike), fenêtre pas encore ouverte') : vpx ? `de VPX ${vpxHidden ? 'masqué (fenêtre rangée hors des écrans)' : vpxState === 'empty' ? `vide (VPX n'y a rien dessiné : la table n'envoie pas de DMD), fenêtre en ${vpx.rect.width} × ${vpx.rect.height} à ${vpx.rect.x}, ${vpx.rect.y}` : `en ${vpx.rect.width} × ${vpx.rect.height} à ${vpx.rect.x}, ${vpx.rect.y}`}` : 'sans fenêtre dans cette partie'}${own ? ', place de la table' : ''}.`); // i18n-ignore : journal
  }

  /**
   * Une autre fenêtre de l'application prend le focus pendant le réglage (le fond de partie cliqué) :
   * le panneau le reprend et repasse devant, comme « Récupérer » (acquire-window.ts) ; sans lui, les
   * boutons iraient ailleurs, VPX toujours en pause.
   */
  function keepInFront(win: BrowserWindow): void {
    const raise = () => {
      if (win.isDestroyed() || OFFSCREEN) return;
      win.moveTop();
      if (!win.isFocused()) win.focus();
    };
    const otherFocused = (_e: Electron.Event, other: BrowserWindow) => {
      if (other !== win) setImmediate(raise);
    };
    app.on('browser-window-focus', otherFocused);
    win.once('closed', () => app.off('browser-window-focus', otherFocused));
  }

  function overlay(screen: DmdScreen, index: number, panel: boolean): ScreenWindow {
    const win = createWindow({
      show: false,
      frame: false,
      transparent: true,
      resizable: false,
      movable: false,
      focusable: panel,
      skipTaskbar: true,
      alwaysOnTop: true,
      hasShadow: false,
      ...windowRect(screen.bounds),
      webPreferences: { preload: path.join(__dirname, 'in-game-preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false },
    });
    win.setContentProtection(true);
    win.setAlwaysOnTop(true, 'screen-saver');
    // Ce que le calque recouvre reste dessiné : le fond du FullDMD sert à placer le DMD.
    const under = keepDrawnUnder(win, windowRect(screen.bounds), BrowserWindow.getAllWindows());
    if (under.length) opts.log(`Réglages en partie : sous le calque de l'écran ${screen.label}, gardées à l'écran : ${under.join(', ')}.`); // i18n-ignore : journal
    const sw: ScreenWindow = { win, index, loaded: false };
    win.webContents.once('did-finish-load', () => {
      sw.loaded = true;
      if (OFFSCREEN) win.showInactive();
      else if (panel) {
        win.show();
        win.focus();
        // Le premier plan de Windows : VPX le perd et se met en pause, le clavier vient ici.
        keyboardFollows(win, 'les réglages en partie s’ouvraient'); // i18n-ignore : console
      } else win.showInactive();
      // Montré, le calque doit couvrir tout son écran : sinon reposé, et le journal dit l'écart.
      const gap = keepOverlayOnScreen(win, windowRect(screen.bounds));
      if (gap) opts.log(`Réglages en partie : fenêtre de l'écran ${screen.label} : ${gap}.`); // i18n-ignore : journal
      render();
    });
    if (panel) {
      win.webContents.on('before-input-event', (event, input) => {
        if (input.type !== 'keyDown') return;
        event.preventDefault();
        key(input);
      });
      onJoystickInput(win, (input) => {
        if (input.type === 'keyDown') key(input);
      });
      keepInFront(win);
    }
    void win.loadFile(path.join(__dirname, '..', 'renderer', 'in-game-menu.html'));
    return sw;
  }

  /**
   * Où est l'écran dans la page de sa fenêtre (pixels CSS) : le cadre du DMD s'y dessine, à la place
   * de l'écran même si la fenêtre ne le couvre pas exactement (keepOverlayOnScreen).
   */
  function screenBox(sw: ScreenWindow, screen: DmdScreen): Rect {
    const wanted = windowRect(screen.bounds);
    // Hors écran, la fenêtre (rendue sans bureau) est l'écran simulé lui-même.
    if (OFFSCREEN || sw.win.isDestroyed()) return { x: 0, y: 0, width: wanted.width, height: wanted.height };
    const content = sw.win.getContentBounds();
    return { x: wanted.x - content.x, y: wanted.y - content.y, width: wanted.width, height: wanted.height };
  }

  function key(input: Input): void {
    if (!menu) return;
    if (menu.rules) return read(menu.rules.key(input));
    outcome(dmdMenuKey(menu.host, menu.state, input));
  }

  function act(action: DmdMenuAction): void {
    if (!menu || menu.rules) return;
    outcome(dmdMenuAction(menu.host, menu.state, action));
  }

  /** Les règles prennent le menu : mêmes fenêtres, VPX toujours en pause. */
  function startRules(): void {
    if (!menu || !game?.rules) return;
    menu.rules = createInGameRules({
      source: game.rules,
      cabinet: game.cabinet,
      targets: rulesTargets(game.cabinet, menu.host.screens, menu.panel, game.place),
      dataDir: game.dataDir,
      log: opts.log,
      changed: render,
    });
    opts.log(`Règles en partie (${game.table.id}) : ouvertes ${menu.rules.where()}.`); // i18n-ignore : journal
    render();
  }

  /** Fin de lecture : la partie reprend. */
  function read(out: InGameRulesOutcome): void {
    if (out === 'close') close(false);
  }

  function outcome(out: DmdMenuOutcome): void {
    if (!menu || !game) return;
    if (out === 'unhandled') return;
    if (out === 'general') {
      saveDmdPlaces(game.dataDir, (menu.host.packScore ? withScorePlace : withDmdPlace)(readDmdPlaces(game.dataDir), game.cabinet.id, game.table.id, undefined));
      menu.host.ownPlace = false;
      markDmdGeneral(menu.host, menu.state);
      opts.log(`Réglages en partie (${game.table.id}) : ${menu.host.packScore ? 'le score suit de nouveau le cadre du PuP-Pack' : 'la table suit de nouveau la position générale'}.`); // i18n-ignore : journal
    } else if (typeof out === 'object' && 'save' in out) {
      save();
      if (out.then === 'rules') return startRules();
      if (out.then !== 'stay') return close(out.then === 'vpx' || out.then === 'pov', out.then === 'pov');
    } else if (typeof out === 'object' && 'rules' in out) {
      if (out.discard) applyLive(menu.state.saved);
      return startRules();
    } else if (typeof out === 'object' && 'resume' in out) {
      if (out.discard) applyLive(menu.state.saved);
      return close(false);
    } else if (typeof out === 'object' && 'vpx' in out) {
      if (out.discard) applyLive(menu.state.saved);
      return close(true, out.pov === true);
    } else if (typeof out === 'object' && 'recenter3d' in out) {
      game.vision3d?.recenter();
      menu.state.notice = t('Vue 3D recentrée : ta position de jeu est remesurée pendant une seconde, reste en place.');
      opts.log(`Réglages en partie (${game.table.id}) : vue 3D recentrée.`); // i18n-ignore : journal
    } else if (typeof out === 'object' && 'volume' in out && relative) {
      menu.host.playfieldVolumeNote = menu.state.notice = relative.set('playfield', out.volume);
    } else if (typeof out === 'object' && 'tableVolume' in out && outputs) {
      menu.host.tableVolumeNote = menu.state.notice = outputs.setTable(out.tableVolume);
    } else if (typeof out === 'object' && 'romGain' in out && rom) {
      menu.host.romGainNote = menu.state.notice = rom.set(out.romGain);
    } else if (typeof out === 'object' && 'dmdScore' in out) {
      saveDmdScoreMode(game.table, out.dmdScore);
      const live = Boolean(score?.choose(out.dmdScore));
      if (live) followScoreEffect();
      // La note suit la valeur choisie, pas celle de l'ouverture du menu.
      menu.state.notice = dmdScoreNote(out.dmdScore, live);
      if (menu.host.dmdScore) menu.host.dmdScore.note = menu.state.notice;
      opts.log(`Réglages en partie (${game.table.id}) : score du DMD avec le PuP-Pack ${out.dmdScore}, ${live ? 'en direct' : 'à la prochaine partie'}.`); // i18n-ignore : journal
    } else if (typeof out === 'object' && 'vpxPreset' in out) {
      // Le mode de VPX ne change pas en cours de partie : retenu pour la table, il vaut à son prochain lancement.
      chooseTableQuality(game.dataDir, game.table.id, TABLE_QUALITY_CHOICES[out.vpxPreset] ?? 'general');
      menu.state.notice = VPX_PRESET_NOTE();
    } else if (typeof out === 'object' && 'pupVolume' in out && pup) {
      menu.host.pupVolumeNote = menu.state.notice = pup.set(out.pupVolume);
    } else if (typeof out === 'object' && 'outputVolume' in out && outputs) {
      const line = outputs.lines[out.outputVolume.index];
      if (line) {
        const note = outputs.set(line.key, out.outputVolume.volume);
        const row = menu.host.outputVolumes?.[out.outputVolume.index];
        if (row) row.note = note;
        menu.state.notice = note;
      }
    } else if (typeof out === 'object' && 'musicVolume' in out && relative) {
      menu.host.backglassVolumeNote = menu.state.notice = relative.set('backglass', out.musicVolume);
    } else if (typeof out === 'object' && 'intensity3d' in out && game.vision3d) {
      menu.host.vision3dIntensity = game.vision3d.nextIntensity();
      menu.state.notice = t('Intensité de la vue 3D : {v}. Bouge la tête pour juger ; Start pour la suivante.', { v: menu.host.vision3dIntensity });
    } else if (typeof out === 'object' && 'debug' in out && opts.debug) {
      const controller = opts.debug();
      const now = controller.settings();
      if (out.debug === 'mode') {
        const mode = nextDebugMode(now.mode);
        // Les mesures demandées depuis la partie doivent s'y voir : « Pendant les parties » est remis à oui si le joueur l'avait retiré.
        controller.update({ mode, ...(mode !== 'off' && !now.inGame && { inGame: true }) });
      } else controller.update({ screen: nextDebugScreen(now.screen) });
      const after = controller.settings();
      menu.host.debug = debugLines(after);
      menu.state.notice =
        after.mode === 'off'
          ? t('Mode débogage désactivé : plus aucune mesure à l’écran.')
          : t('Mesures {mode} sur l’écran {screen}. Les mesures de VPX lui-même (cadence de la table) ne viennent qu’aux parties lancées avec le mode allumé.', { mode: debugModeLabel(after.mode), screen: debugScreenLabel(after.screen) });
    } else if (typeof out === 'object' && 'update' in out) {
      opts.updateAfterGame?.(game.table);
      opts.log(`Réglages en partie (${game.table.id}) : écran de mise à jour demandé pour la fin de la partie.`); // i18n-ignore : journal
    } else if (typeof out === 'object' && 'capture' in out) {
      void captureScreens();
      return;
    }
    applyLive(menu.state.spot);
    render();
  }

  /** Une capture en cours : un second appui attend la première. */
  let capturing = false;
  /**
   * « Capturer les écrans pour un rapport » : le menu se rend transparent le temps de la capture (la
   * partie en pause, telle qu'elle est), puis revient avec ce qui attend le rapport. Sans hide() : le
   * panneau garde le focus et VPX reste en pause.
   */
  async function captureScreens(): Promise<void> {
    if (!menu || !game || !opts.capture || capturing) return;
    capturing = true;
    const table = game.table.id;
    const shown = menu.windows.filter((sw) => sw.loaded && !sw.win.isDestroyed());
    for (const sw of shown) sw.win.setOpacity(0);
    // Le temps que le compositeur de Windows retire le menu de l'image.
    await new Promise((resolve) => setTimeout(resolve, CAPTURE_HIDE_MS));
    let error: string | undefined;
    try {
      error = await opts.capture.screens();
    } catch (e) {
      opts.log(`Réglages en partie (${table}) : capture des écrans impossible (${(e as Error).message}).`); // i18n-ignore : journal
      error = t('La borne n’a pas pu capturer ses écrans.');
    }
    for (const sw of shown) if (!sw.win.isDestroyed()) sw.win.setOpacity(1);
    capturing = false;
    if (!menu) return;
    const n = opts.capture.pending();
    menu.host.capture = captureLine(n);
    menu.state.notice = error ?? tn(n, 'Écrans capturés : {n} capture attend ton rapport, gardée 2 heures. Elle s’y joindra d’elle-même ; un rappel t’attend en sortant de la partie.', 'Écrans capturés : {n} captures attendent ton rapport, gardées 2 heures. Elles s’y joindront d’elles-mêmes ; un rappel t’attend en sortant de la partie.');
    opts.log(`Réglages en partie (${table}) : ${error ? `capture des écrans refusée (${error})` : `écrans capturés pour un rapport, ${n} en attente`}.`); // i18n-ignore : journal
    render();
  }

  function save(): void {
    if (!menu || !game) return;
    const s = menu.state;
    const packScore = menu.host.packScore ? game.dmdScore?.spot : undefined;
    if (packScore) s.spot = { ...s.spot, zone: scoreZoneInWindow(s.spot.zone, packScore.window) };
    const place = { screen: menu.host.screens[s.spot.screen]!.fingerprint, zone: s.spot.zone, ...(s.spot.hidden && { hidden: true }), at: new Date().toISOString() };
    saveDmdPlaces(game.dataDir, (packScore ? withScorePlace : withDmdPlace)(readDmdPlaces(game.dataDir), game.cabinet.id, game.table.id, place));
    menu.host.ownPlace = true;
    markDmdSaved(
      s,
      packScore
        ? menu.host.scoreLive
          ? t('Enregistré pour cette table dans la configuration « {name} » : le score gardera cette place.', { name: game.cabinet.name })
          : t('Enregistré pour cette table dans la configuration « {name} » : le score prendra cette place à la prochaine partie.', { name: game.cabinet.name })
        : stern
        ? t('Enregistré pour cette table dans la configuration « {name} » : la fenêtre du jeu Stern s’ouvrira à cette place à chaque partie.', { name: game.cabinet.name })
        : game.spa
        ? t('Enregistré pour cette table dans la configuration « {name} ». Le DMD de cette table (Stern Spike) ne bouge pas pendant la partie : il prendra cette place à la prochaine partie.', { name: game.cabinet.name })
        : t('Enregistré pour cette table dans la configuration « {name} » : elle s’ouvrira ainsi à chaque partie.', { name: game.cabinet.name }),
    );
    const r = dmdSpotRect(menu.host, s.spot);
    opts.log(`Réglages en partie (${game.table.id}) : ${packScore ? 'score sur le PuP-Pack' : 'DMD'} enregistré pour la table, ${s.spot.hidden ? 'masqué' : `${r.width} × ${r.height} à ${r.x}, ${r.y}`} (configuration ${game.cabinet.id}).`); // i18n-ignore : journal
  }

  /**
   * La fenêtre du DMD de VPX suit la place montrée ; masqué, elle est rangée hors des écrans à sa
   * taille, prête à revenir (cachée, VPX la remontrerait à l'image suivante : dmdParkedRect).
   * Un PuP-Pack qui la tient garde toute sa zone : c'est le score qui suit la place montrée (score-direct.ts).
   */
  function applyLive(shown: DmdSpot): void {
    if (!menu || !game) return;
    const pack = menu.host.packScore ? game.dmdScore?.spot : undefined;
    score?.show(pack && shown);
    if (!menu.vpx || (pack && !score?.switched)) return;
    const spot = pack ? { screen: shown.screen, zone: pack.window, hidden: false } : shown;
    const r = dmdSpotRect(menu.host, spot);
    const applied = `${spot.hidden}:${r.x},${r.y},${r.width},${r.height}`;
    if (applied === menu.applied) return;
    menu.applied = applied;
    try {
      if (spot.hidden) {
        if (!menu.vpxHidden) setWindowBounds(menu.vpx, dmdParkedRect(menu.desktop, r));
        menu.vpxHidden = true;
        return;
      }
      setWindowBounds(menu.vpx, r);
      menu.vpxHidden = false;
    } catch (error) {
      opts.log(`Réglages en partie : fenêtre ${stern ? 'du jeu Stern' : 'du DMD de VPX'} pas déplacée (${(error as Error).message}).`); // i18n-ignore : journal
    }
  }

  function render(): void {
    if (!menu) return;
    opts.changed?.();
    const panel = dmdMenuPanel(menu.host, menu.state, dmdMenuKeyNames(menu.host.keys));
    const place = game?.place;
    for (const sw of menu.windows) {
      if (!sw.loaded || sw.win.isDestroyed()) continue;
      if (menu.rules) {
        // Lecture : ni cadre du DMD ni panneau ; seul l'écran choisi est couvert.
        const rules = menu.rules.view(sw.index);
        sw.win.webContents.send('in-game:state', { screen: sw.index, box: screenBox(sw, menu.host.screens[sw.index]!), ...(rules && { rules }) });
        continue;
      }
      const bounds = menu.host.screens[sw.index]!.bounds;
      const isPanel = sw.index === menu.panel;
      // Le panneau se pose dans la zone du plateau, en fractions de la fenêtre de son écran, tourné vers le joueur.
      const zone = isPanel && place ? { x: (place.zone.x - bounds.x) / bounds.width, y: (place.zone.y - bounds.y) / bounds.height, width: place.zone.width / bounds.width, height: place.zone.height / bounds.height } : { x: 0, y: 0, width: 1, height: 1 };
      sw.win.webContents.send('in-game:state', {
        screen: sw.index,
        box: screenBox(sw, menu.host.screens[sw.index]!),
        frame: dmdMenuFrame(menu.host, menu.state, sw.index),
        dirty: dmdMenuDirty(menu.state),
        ...(isPanel && { panel, zone, rotation: place?.rotation ?? 0 }),
      });
    }
  }

  /** Touche du clavier qui ouvre la page Point Of View du VPX corrigé (série 21), s'il y en a une pour cette partie. */
  function povKey(g: InGameContext | undefined): string | undefined {
    if (!g?.povPage) return undefined;
    return vpxPovKeys(IniDocument.parse(readTextIfExists(g.configurationIni))).find((c) => windowsVk(c) !== undefined);
  }

  /**
   * Le menu se ferme, VPX reprend le premier plan (et la partie) ; `vpxMenu` : puis son propre menu,
   * ou, avec `pov` et la touche du VPX corrigé, directement sa page Point Of View.
   */
  function close(vpxMenu: boolean, pov = false): void {
    if (!menu) return;
    const closing = menu;
    menu = undefined;
    closing.rules?.end();
    for (const sw of closing.windows) if (!sw.win.isDestroyed()) sw.win.close();
    const player = vpxWindow(isVpxPlayerWindow);
    if (player) {
      try {
        bringToFront(player);
      } catch {
        // VPX quitte peut-être déjà.
      }
    }
    opts.changed?.();
    if (!vpxMenu) return void opts.log('Réglages en partie : menu fermé, la partie reprend.'); // i18n-ignore : journal
    const direct = pov ? povKey(game) : undefined;
    const action = direct ? 'page Point Of View' : 'ouvrir son menu'; // i18n-ignore : journal
    const code = direct ?? vpxMenuKeys(IniDocument.parse(readTextIfExists(game?.configurationIni ?? ''))).find((c) => windowsVk(c) !== undefined);
    const vk = code === undefined ? undefined : windowsVk(code);
    const say = (outcome: VpxKeyOutcome) => opts.log(`Réglages en partie : menu fermé, ${vpxKeyLog(action, code, outcome)}.`); // i18n-ignore : journal
    if (vk === undefined) return say('no-key');
    if (!player || !game?.pid) return say('no-window');
    const pid = game.pid;
    setTimeout(() => say(sendVpxKey(vk, pid)), VPX_MENU_DELAY_MS);
  }

  /**
   * Le menu vu du téléphone : la question du départ (réglage non enregistré), les choix d'une ligne
   * ouverte, ou les lignes du panneau. Une ligne bloquée part grisée avec sa raison, sans geste.
   */
  function remote(): InGameRemote | undefined {
    if (!menu) return undefined;
    if (menu.rules) {
      return menu.rules.remote((a) => {
        if (menu?.rules) read(menu.rules.act(a));
      });
    }
    const panel = dmdMenuPanel(menu.host, menu.state, dmdMenuKeyNames(menu.host.keys));
    const note = panel.notice ?? panel.hint;
    if (panel.leaving) {
      return { title: panel.leaving.title, note, items: panel.leaving.choices.map((c, index) => ({ label: c.label, pick: () => act({ op: 'leave', index }) })), current: panel.leaving.choices.findIndex((c) => c.selected) };
    }
    const lines = panel.sections.flatMap((s) => s.items);
    const open = lines.find((l) => l.open);
    if (panel.choices && open) {
      const at = panel.choices.findIndex((c) => c.selected);
      // Un choix touché : la ligne passe dessus (comme les flippers), puis le valide (comme Start).
      return {
        title: open.label,
        note,
        items: panel.choices.map((c, index) => ({ label: c.label, pick: () => {
          act({ op: 'step', delta: index - Math.max(0, at) });
          act({ op: 'confirm' });
        } })),
        current: at,
      };
    }
    return {
      title: panel.title,
      note,
      items: lines.map((l) => ({ label: l.label, ...(l.disabled ? { detail: l.disabled, quiet: true } : l.value ? { detail: l.value } : {}), ...(l.disabled ? {} : { pick: () => act({ op: 'item', index: l.index }) }) })),
      current: lines.findIndex((l) => l.selected),
    };
  }

  function openable(): true | string {
    if (!game) return t('Aucune partie en cours.');
    if (!opts.allowed()) return t('Fermés en mode invité.');
    if (game.vr) return t('Partie dans le casque : les réglages s’ouvrent dans le casque ({combo}).', { combo: inGameMenuPhrase(game.cabinet.buttons) });
    return true;
  }

  function stopParking(): void {
    if (parkTimer) clearInterval(parkTimer);
    parkTimer = undefined;
  }

  /**
   * DMD masqué pour cette table (place enregistrée, son écran branché) : VPX ouvre quand même sa
   * fenêtre, à sa place (dmdPlaceSettings), cachée jusqu'à son premier rendu (SDL_WINDOW_HIDDEN) ;
   * guettée dès le lancement, elle est rangée hors des écrans à sa taille avant de paraître. Elle
   * existe donc pendant toute la partie, et « DMD : affiché » dans le menu la ramène aussitôt, sa
   * mise en page ScoreView déjà faite pour sa place.
   */
  function parkHiddenDmd(g: HiddenDmdLaunch): void {
    stopParking();
    if (!g.pid || OFFSCREEN) return;
    if (g.spa) return parkSpaExtraDmds(g.pid, g.table.id, g.displays.map((d) => d.bounds));
    const place = dmdPlaceOf(readDmdPlaces(g.dataDir), g.cabinet.id, g.table.id);
    if (g.park !== undefined) {
      // La décision commande : rangée seulement si rien de VPX ne s'y montre, et si l'écran du DMD est branché.
      if (!g.park || !menuScreens(g.cabinet, g.displays).some((s) => s.fingerprint === g.cabinet.roles.dmd)) return;
    } else if (!place?.hidden || !menuScreens(g.cabinet, g.displays).some((s) => s.fingerprint === place.screen)) return;
    // Le pack dessine dans cette fenêtre (écran 5 ou 1) : la ranger hors des écrans l'éteindrait (brentgl, #22).
    else if (g.pupInDmdWindow) return void opts.log(`Position du DMD (${g.table.id}) : masqué, mais un PuP-Pack dessine dans la fenêtre du DMD : elle reste à sa place.`); // i18n-ignore : journal
    const started = Date.now();
    const desktop = g.displays.map((d) => d.bounds);
    const pid = g.pid;
    parkTimer = setInterval(() => {
      let w: WindowInfo | undefined;
      try {
        w = listWindows((x) => x.pid === pid && vpxAncillaryRole(x) === 'dmd')[0];
      } catch {
        w = undefined;
      }
      if (!w) {
        if (Date.now() - started < PARK_GIVE_UP_MS) return;
        stopParking();
        return void opts.log(`Position du DMD (${g.table.id}) : masqué, mais VPX n'a pas ouvert de fenêtre pour le DMD en ${PARK_GIVE_UP_MS / 1000} s.`); // i18n-ignore : journal
      }
      stopParking();
      try {
        setWindowBounds(w, dmdParkedRect(desktop, w.rect));
        opts.log(`Position du DMD (${g.table.id}) : masqué, fenêtre de VPX rangée hors des écrans ${Date.now() - started} ms après le lancement (réaffichable en partie).`); // i18n-ignore : journal
      } catch (error) {
        opts.log(`Position du DMD (${g.table.id}) : fenêtre de VPX pas rangée (${(error as Error).message}).`); // i18n-ignore : journal
      }
    }, PARK_POLL_MS);
  }

  /**
   * Table VPinSPA : un seul DMD, la fenêtre du contrôleur placée par le registre. Le ScoreView de VPX
   * et le DMD virtuel de dmdext (placé par DmdDevice.ini, sur le fronton d'une borne réelle) sont rangés
   * hors des écrans dès qu'ils paraissent, pendant toute la partie : dmdext ouvre le sien après le
   * chargement de la ROM. Ils existent toujours (colorisation et PuP-Pack de dmdext intacts).
   */
  function parkSpaExtraDmds(pid: number, tableId: string, desktop: Rect[]): void {
    parkTimer = setInterval(() => {
      let extra: WindowInfo[];
      try {
        extra = spaExtraDmdWindows(listWindows((w) => w.visible), pid, desktop);
      } catch {
        return;
      }
      for (const w of extra) {
        try {
          setWindowBounds(w, dmdParkedRect(desktop, w.rect));
          opts.log(`Position du DMD (${tableId}) : VPinSPA, fenêtre « ${w.title} » rangée hors des écrans (un seul DMD, celui du contrôleur).`); // i18n-ignore : journal
        } catch (error) {
          opts.log(`Position du DMD (${tableId}) : fenêtre « ${w.title} » pas rangée (${(error as Error).message}).`); // i18n-ignore : journal
        }
      }
    }, SPA_PARK_POLL_MS);
  }

  ipcMain.on('in-game:act', (event, action: DmdMenuAction) => {
    if (!menu?.windows.some((sw) => !sw.win.isDestroyed() && sw.win.webContents === event.sender)) return;
    act(action);
  });

  return {
    arm(next) {
      volume?.end();
      music?.end();
      outputs?.end();
      spike?.end();
      pup?.end();
      rom?.end();
      score?.end();
      game = next;
      windowSpot = undefined;
      score = next.dmdScore?.spot ? startScoreDirect({ pid: next.pid, tableId: next.table.id, dataDir: next.dataDir, spot: next.dmdScore.spot }, opts.log) : undefined;
      const volumeHost = { log: opts.log, setSession: (pid: number, id: string, level: number) => (OFFSCREEN ? 0 : setProcessSessionVolume(pid, id, level)) };
      volume = next.vr || next.classic ? undefined : startPlayfieldVolume(next, volumeHost);
      music = next.vr || next.classic ? undefined : startBackglassVolume(next, volumeHost);
      relative = volume && music ? startRelativeVolumes(next, { playfield: volume, backglass: music }, opts.log) : undefined;
      pup = next.vr || next.classic ? undefined : startGainVolume('pup', next, opts.log);
      rom = next.vr || next.classic ? undefined : startGainVolume('rom', next, opts.log);
      outputs = next.vr || next.classic ? undefined : startOutputVolumes(next, {
        log: opts.log,
        readChannels: (pid, id) => (OFFSCREEN ? undefined : readProcessChannelVolumes(pid, id)),
        setChannels: (pid, id, levels) => (OFFSCREEN ? 0 : setProcessChannelVolumes(pid, id, levels)),
      });
      stern = !next.vr && !next.classic && spikeFactsOf(next.table, next.dataDir)?.engine === 'unspike';
      spike = !stern || OFFSCREEN ? undefined : startSpikeVolume(next, spikeVolumeHost(opts.log));
      latched = false;
      creditHold.waitRelease();
      rulesPress.waitRelease();
      rulesButton = next.rules ? ownRulesButton(next.cabinet.buttons, readTextIfExists(next.configurationIni)) : undefined;
      if (magnasInDoubt(buttonKeys(next.cabinet.buttons))) opts.log(`Réglages en partie (${next.table.id}) : MagnaSave restées au clavier sur une borne à manette, Crédit et Start ouvrent aussi le menu.`); // i18n-ignore : journal
      stopWatch ??= watchJoystickButtons(() => poll());
      comboTimer ??= setInterval(poll, COMBO_POLL_MS);
    },
    disarm() {
      if (menu) close(false);
      volume?.end();
      volume = undefined;
      music?.end();
      music = undefined;
      outputs?.end();
      outputs = undefined;
      spike?.end();
      spike = undefined;
      stern = false;
      relative = undefined;
      pup?.end();
      pup = undefined;
      rom?.end();
      rom = undefined;
      score?.end();
      score = undefined;
      game = undefined;
      stopParking();
      if (comboTimer) clearInterval(comboTimer);
      comboTimer = undefined;
      stopWatch?.();
      stopWatch = undefined;
    },
    watchHiddenDmd: parkHiddenDmd,
    open: () => open(),
    isOpen: () => Boolean(menu),
    openable,
    remote,
    button(b, repeat) {
      if (!menu) return;
      if (menu.rules) return read(menu.rules.button(b, repeat));
      const k = menu.host.keys;
      // MagnaSave du téléphone : le MagnaSave droit de la borne (la hauteur dans les lignes de position).
      const code = { previous: k.previous, next: k.next, confirm: k.confirm, exit: k.exit, zone: k.down }[b][0];
      if (code) key({ type: 'keyDown', code, isAutoRepeat: repeat } as Input);
    },
  };
}

/** « Recentrer la vue 3D » : possible quand la tête est suivie, sinon pourquoi (HeadTracker.state). */
/** Les deux lignes du sous-menu « Mode débogage », telles que le menu les montre. */
function debugLines(s: DebugSettings): { mode: string; screen: string } {
  return { mode: debugModeLabel(s.mode), screen: debugScreenLabel(s.screen) };
}

function vision3dLine(state: string): true | string {
  if (state === 'tracking') return true;
  if (state === 'failed') return t('Le capteur de la Vision 3D ne répond pas : vois le journal de Cyber Pinball.');
  if (state === 'searching') return t('Vision 3D : aucune tête devant le capteur pour l’instant.');
  return t('Vision 3D : le capteur démarre, réessaie dans un instant.');
}
