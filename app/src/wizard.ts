// Assistant d'écrans : une fenêtre plein écran sur chaque écran, pilotée avec les
// boutons de la borne. On relève d'abord la touche de chaque bouton (étape
// « Boutons », puisque tout le reste se pilote avec eux), puis on affecte chaque
// rôle à un écran, chaque sortie audio au fronton ou au plateau (étape « Son »),
// et on enregistre le modèle de borne et VPinballX.ini. Lancé au premier
// démarrage, ou avec --assistant ; --assistant --boutons, --ecrans, --playfield,
// --disposition ou --son ne refait que cette étape (WIZARD_STEPS, core).
// À toute étape, « Quitter sans enregistrer » (souris, Ctrl+Q, Échap ou Exit
// maintenu 2 s, n'importe quelle touche maintenue 3 s pendant le relevé des boutons)
// rend la main au menu sans rien écrire. Le bouton en haut à droite de chaque
// écran dit le geste qui marche à ce moment-là.

import { markFreshInstall } from './statistiques-menu';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { app, BrowserWindow, ipcMain, screen, session, type Input } from 'electron';
import {
  AUDIO_ROLES,
  BUTTONS,
  FOLLOW_URLS,
  shortFollowUrl,
  PREVIOUS_KEY,
  buttonKeys,
  altGrPhantomControl,
  gameFromNavigation,
  gameKeysTakenByNavigation,
  defaultNavigation,
  GAME_KEYS,
  INTERFACE_KEYS,
  keyProblems,
  MAIN_GAME_BUTTONS,
  navigationButtons,
  inGameClashes,
  recordKey,
  refusedInGameKey,
  takenNotice,
  withoutButtonKeys,
  withoutInGameClashes,
  IniDocument,
  defaultKeyLabel,
  keyLabel,
  moveName,
  NAVIGATION,
  NAVIGATION_ROLES,
  navigationName,
  type NavigationRole,
  type HatDirection,
  twinJoysticks,
  twinJoysticksAdvice,
  loadOwnedMemory,
  navigationKeys,
  type ButtonsSource,
  type KeySet,
  type NavigationButtons,
  type NavigationId,
  type SetKeys,
  vpxInputSettings,
  readJsonFile,
  zoneFindings,
  CAPTURE_PHASES,
  QUIT_DIALOG_TIMEOUT_MS,
  WIZARD_FLAGS,
  cabinetChanges,
  isQuitShortcut,
  quitDestination,
  quitHoldMs,
  QUIT_HOLD_MS,
  stepCabinet,
  wizardStepOf,
  wizardStepInfo,
  skippedNotice,
  skipStepLabel,
  type CabinetField,
  type WizardPhase,
  antivirusFirstLaunchNotice,
  type WizardStep,
  type WizardStepId,
  ANCILLARY_ROLES,
  centeredDmdBand,
  DMD_RATIO_THRESHOLD,
  dmdKindAfterArrange,
  dmdKindChoices,
  dmdKindLabel,
  dmdKindOf,
  dmdKindQuestion,
  type DmdKind,
  embeddedDmdZone,
  isFullZone,
  sameZone,
  splitBackglassDmd,
  zoneRect,
  FULL_ZONE,
  type AncillaryRoleId,
  type ScreenZone,
  type CabinetButtons,
  type CabinetAnalog,
  type CabinetTilt,
  analogLines,
  hasBob,
  proposedNudge,
  tiltLines,
  audioScreen,
  channelsLabel,
  describeAudioOutput,
  describeDisplay,
  isCabinetCandidate,
  soundTarget,
  matchAudioOutputs,
  needsChannelTest,
  stereoSurroundCandidate,
  silentPairNotices,
  pluggedButSilentNotices,
  proposeAudioSetups,
  quickCheckPlace,
  describeDetected,
  type AudioSetup,
  PLAYFIELD_MODE_LABELS,
  playfieldModeFromTest,
  SPEAKER_PLACE_LABELS,
  speakerPairsOf,
  toAudioOutput,
  vpxSound3D,
  diagonalInches,
  currentFlipperEdge,
  playfieldWindowsRotation,
  EDGE_LABELS,
  edgeAfterRotation,
  frontendNames,
  type OtherFrontend,
  edgeRotation,
  playfieldViewRotation,
  edidSize,
  playfieldSize,
  FLIPPER_EDGES,
  fingerprintOf,
  isCabinetView,
  formatChanges,
  addConfiguration,
  configIniPath,
  createConfiguration,
  loadCabinet,
  loadCabinetSet,
  type CabinetConfiguration,
  planVpxSync,
  readTextIfExists,
  ROLES,
  rotatedDisplay,
  rotationDelta,
  saveCabinet,
  toPhysicalScreen,
  vpxDisplayId,
  wantedGameOutput,
  writeWithBackup,
  sizeFromDiagonal,
  vpxFlipperEdge,
  vpxOrientationFix,
  formatList,
  t,
  tn,
  UNUSED_SCREENS,
  type UnusedScreens,
  unusedScreensDetail,
  unusedScreensLabel,
  unusedScreensLine,
  unusedScreensOf,
  joystickReturnsToButtons,
  JOYSTICK_RETURN_PHASES,
  menuWaitsForVpx,
  wizardInstallsVpx,
  type WizardVpx,
  type AudioRole,
  type Cabinet,
  type CabinetAudio,
  type ChannelTestResult,
  type FlipperEdge,
  type ObservedAudioOutput,
  type ObservedDisplay,
  type OrientationFix,
  type RoleId,
  type Rotation,
  type SpeakerPair,
  type SpeakerPlace,
  type SyncFinding,
  type VpxChange,
} from '@cyberpinball/core';
import { buttonRows } from './advanced-buttons';
import { orientation } from './display-orientation';
import { observedDisplays, orientationSimulated } from './displays';
import { qrRows } from './remote-qr';
import { createWindow, isShown, OFFSCREEN, readyToShow, whenReadyToShow, windowRect } from './offscreen';
import { keyboardFollows, keyboardIncident } from './foreground';
import { onKeyInput, sendableKey, sendableModifiers } from './key-input';
import { joystickAxes, joystickStatus, moveVirtualAxis, onJoystickInput, onJoystickPoll, pressVirtualButton, pressVirtualHat, pressVirtualPinscapeButton, readJoysticksNow, retryJoysticks } from './joystick-input';
import { installVpx, vpxArchivePresent } from './install-vpx';
import { vcRuntimeReady } from './vc-runtime';
import { plungerClick, plungerKey, plungerSample, plungerTick, plungerView, startPlungerStep, withoutPlunger, type PlungerAction, type PlungerOutcome, type PlungerStep } from './plunger-step';
import { HOLD_LEAVE_MS, buttonTestClick, buttonTestKey, buttonTestTick, buttonTestUp, buttonTestView, namesToSave, startButtonTest as startButtonTestStep, type ButtonTestStep, type TestAction, type TestOutcome } from './button-test';
import { analogWithGain, startTiltStep, tiltClick, tiltKey, tiltTick, tiltView, type TiltAction, type TiltOutcome, type TiltStep } from './tilt-step';
import { locations, vpxInstall, vpxProfile } from './paths';
import { activeVpxIni, audioOutputs, syncVpxIni, vpxFrontRearSound } from './vpx-ini';
import { coverDisplay } from './cover-display';
import { LayoutReport } from './layout-check';
import { arrangeAction, arrangeKey, arrangePanel, arrangeZones, startArrange, type ArrangeAction, type ArrangeHost, type ArrangeOutcome, type ArrangeState } from './arrange';
import { relaunchCovered } from './screen-guard';
import { createPending } from './pending-action';
import { quitWithWindow } from './app-lifetime';
import { otherFrontendsOnThisPc } from './frontend-gate';
import { controlActions, controlCode, controlRole, isControlRole, pressedIn, type ControlAction, type ControlRole, type ControlSpec } from './wizard-controls';
import { progressView } from './wizard-progress';
import { nextAssignableRole } from './wizard-roles';
import { openSoundPanel } from './sound-panel';
import { frontRearCabinet, quickCheckCabinet, quickCheckTexts, setupsView } from './sound-setups';
import { probeAudioJacks } from '@cyberpinball/win-displays';
import { lignePourLeJournal, reperer } from './ouverture-chrono';

const COLORS = ['#ff3d7f', '#22d3ee', '#facc15', '#a3e635', '#c084fc', '#fb923c'];

/**
 * Touches de l'assistant : celles des boutons de l'interface (par défaut flippers, Start,
 * Exit du jeu, ceux des encodeurs tant qu'ils n'ont pas été relevés), plus les flèches,
 * Entrée, Échap et Retour arrière d'un clavier.
 */
function wizardKeys(source: ButtonsSource) {
  return { ...navigationKeys(source, false), back: withoutButtonKeys(['Backspace'], source) };
}
let KEYS = wizardKeys(undefined);

/** Nom d'un bouton de navigation dans une consigne, d'après la touche en vigueur (core, navigationName). */
const nav = (role: NavigationRole): string => navigationName(role, KEYS[role === 'back' ? 'exit' : role][0]);
/** Les mêmes noms, pour les écrans qui reçoivent les quatre boutons (lanceur, tilt, essai). */
const navNames = () => ({ previous: nav('previous'), next: nav('next'), confirm: nav('confirm'), exit: nav('back') });

// « buttons » : un bouton de la borne après l'autre ; « buttonsSummary » : leurs touches ; « advanced » et
// « advancedSummary » : les mêmes pour le second écran, les boutons avancés.
// Après le choix du playfield : où se tient le joueur, puis la diagonale de l'écran.
// « flip » : l'écran vient d'être tourné dans Windows pour VPX, on attend la confirmation.
// Après les écrans : « sound », un son sur chaque sortie audio, puis « channels », un
// bip par haut-parleur quand la sortie du plateau annonce 6 ou 8 canaux.
// La liste des étapes est dans le cœur (WIZARD_PHASES) : la sortie sans enregistrer y est vérifiée pour chacune.
type Phase = WizardPhase;

const DIAGONAL = { min: 10, max: 110, fallback: 42 };

/**
 * Sans aucun bouton pressé pendant ce délai, l'étape « Boutons » garde les touches actuelles.
 * CYBERPINBALL_DELAI_BOUTONS_MS : plus court pour les essais, qui attendent sa fin (« FinDuDelai »).
 */
const BUTTONS_TIMEOUT_MS = Number(process.env.CYBERPINBALL_DELAI_BOUTONS_MS) || 20_000;

/**
 * --assistant --boutons, --ecrans, --playfield, --disposition, --son : seulement
 * cette étape, sur une borne déjà configurée, depuis le menu système.
 */
const STEP_ARGUMENT = wizardStepOf(process.argv);
/**
 * --assistant --nouvelle-configuration : l'assistant crée une configuration de borne
 * (avec son VPinballX.ini) au lieu de refaire celle qui sert.
 */
const NEW_CONFIGURATION = process.argv.includes('--nouvelle-configuration');
/** Configuration créée par cet assistant : les enregistrements suivants la refont. */
let created: string | undefined;

/** Délai pour garder la nouvelle orientation, comme dans Windows ; sans réponse, retour à l'ancienne. */
const FLIP_TIMEOUT_MS = 15_000;

interface Wizard {
  phase: Phase;
  /** Touches des boutons du jeu en vigueur : celles du modèle, puis celles relevées. Absentes : touches par défaut. */
  buttons?: CabinetButtons;
  /** Boutons de l'interface en vigueur : ceux du modèle, puis relevés. Absents : flippers, Start et Exit du jeu. */
  navigation?: NavigationButtons;
  /** Étape « Boutons » en cours. */
  capture?: ButtonCapture;
  /** Lanceur et accéléromètre en vigueur : ceux du modèle, puis ceux de l'étape « Lanceur ». Absents : rien d'écrit. */
  analog?: CabinetAnalog;
  /** Étape « Lanceur » en cours. */
  plunger?: PlungerStep;
  /** Tilt en vigueur : celui du modèle, puis celui de l'étape « Tilt ». Absent : rien d'écrit. */
  tilt?: CabinetTilt;
  /** Étape « Tilt » en cours. */
  tiltStep?: TiltStep;
  /** Étape « Essai et noms des boutons » en cours (étape seule : jamais dans l'assistant complet). */
  buttonTest?: ButtonTestStep;
  roleIndex: number;
  /** Réponse proposée au rôle en cours : indice dans roleOptions(). */
  option: number;
  assignments: Partial<Record<RoleId, number>>;
  /** Part d'écran de chaque rôle annexe qui partage le sien ; absente : l'écran entier. */
  zones: Partial<Record<RoleId, ScreenZone>>;
  /** Étape « Disposition » en cours. */
  arrange?: ArrangeState;
  flipperEdge: FlipperEdge;
  /** Diagonale du playfield en pouces, proposée depuis l'EDID ou la saisie précédente. */
  diagonal: number;
  /** Écran tourné pour VPX, en attente de confirmation : de quoi revenir en arrière. */
  flip?: { from: Rotation; edge: FlipperEdge; turn: Rotation; deadline: number };
  /** Bord gardé malgré VPX (rotation annulée ou refusée par Windows) : Start passe à la suite. */
  keepEdge?: FlipperEdge;
  /** Retournement demandé alors qu'un autre menu de borne est installé : avertissement affiché pour ce bord. */
  flipWarning?: FlipperEdge;
  notice?: string;
  /** Étape « Son » ; absente tant qu'elle n'a pas commencé ou s'il n'y a aucune sortie à proposer. */
  sound?: SoundStep;
  /** Le bord des flippers et la diagonale ont été demandés dans cette session. */
  layoutAsked?: boolean;
  /** Rôles auxquels on a répondu « aucun écran » dans cette session. */
  unassigned: Set<RoleId>;
  /** Écrans restés sans rôle : noirs, ou laissés à Windows. Celui du modèle tant que la question n'a pas été posée. */
  unused: UnusedScreens;
  /** Réponse cerclée à cette question : indice dans UNUSED_SCREENS ; absent, la réponse en vigueur. */
  unusedAt?: number;
  /**
   * FullDMD ou DMD seul, répondu à l'étape des rôles (ou enregistré), pour l'écran dont c'est
   * l'empreinte : gardé quelle que soit la zone que l'éditeur donne ensuite au DMD sur cet
   * écran, jamais redéduit de sa forme (issue n° 3).
   */
  dmdKind?: { kind: DmdKind; screen: string };
  /** DMD placé librement sans type connu : sa place, en attendant la réponse « FullDMD ou DMD seul ? ». */
  placedDmd?: { display: number; zone: ScreenZone };
  /** « Placer librement… » : l'éditeur de disposition ouvert sur ce rôle, et l'état d'avant pour revenir. */
  free?: { role: AncillaryRoleId; option: number; assignments: Partial<Record<RoleId, number>>; zones: Partial<Record<RoleId, ScreenZone>>; dmdKind?: Wizard['dmdKind'] };
  /** « Quitter sans enregistrer ? » ouvert : ce qui serait perdu, et la fin du délai de réponse. */
  quit?: { lines: string[]; deadline: number };
  /** Sortie sans enregistrer en cours : où l'on va. */
  leaving?: string;
  result?: { lines: string[]; findings: SyncFinding[]; iniPath: string; backup?: string };
}

interface ButtonCapture {
  /** « Tout modifier » : l'interface se relève en entier, un bouton après l'autre, sans le récapitulatif après les quatre essentiels. */
  everything?: boolean;
  /** Jeu de boutons relevé : ceux du jeu (GAME_KEYS) ou de l'interface (INTERFACE_KEYS). */
  set: KeySet;
  /** Bouton demandé, indice dans set.items. */
  index: number;
  keys: SetKeys;
  /** Boutons répondus : relevés, ou passés (pas de bouton sur la borne). */
  answered: Set<string>;
  /** Fin du délai de 20 s ; plus de délai dès qu'un bouton a été pressé ou qu'on a cliqué. */
  deadline?: number;
  /** Dernier bouton relevé ou passé, rappelé sous la question suivante. */
  last?: string;
  /** Touche refusée et pourquoi. */
  refused?: string;
  /** Bouton qui vient de perdre sa touche au profit d'un autre (takenNotice, core) : dit jusqu'au relevé suivant. */
  taken?: string;
  /**
   * Boutons restés sans touche parce qu'un autre l'a reprise -> nom de cet autre : dit sur leur ligne
   * jusqu'à ce qu'ils soient relevés ou passés (19/11/2026 : une ligne vidée sans un mot).
   */
  lost?: Record<string, string>;
  /** Dernière touche relevée et quand : un contact qui rebondit (balancier, interrupteur) ne compte qu'une fois (BOUNCE_MS). */
  bounce?: { code: string; at: number };
  /**
   * Récapitulatif : choix aux flippers (une action de SUMMARY_ACTIONS, puis un bouton
   * du jeu relevé à refaire), boutons essayés, message.
   */
  action: number;
  tried: Set<string>;
  notice?: string;
  /**
   * Second écran des boutons du jeu : les boutons avancés (advanced-buttons.ts), seuls. Le relevé reste le même
   * (touches, essais, historique) : seuls les boutons montrés et la phase changent.
   */
  advanced?: boolean;
  /** Ce que chaque touche relevée, passée ou remise par défaut a changé, la dernière en dernier : « Annuler la dernière touche » les défait une à une. */
  history?: UndoStep[];
}

/** L'état du relevé juste avant un changement, et ce que le retour dit au joueur. */
interface UndoStep {
  message: string;
  keys: SetKeys;
  answered: string[];
  tried: string[];
  lost?: Record<string, string>;
  last?: string;
  index: number;
  phase: Phase;
  advanced?: boolean;
  action: number;
}

/** Annulations gardées : bien plus que les boutons d'une borne. */
const UNDO_LIMIT = 50;

interface SoundStep {
  /** Sorties proposées, dans l'ordre où on les joue. */
  outputs: ObservedAudioOutput[];
  index: number;
  /** Rôle -> endpointId ; une même sortie peut tenir les deux rôles. */
  roles: Partial<Record<AudioRole, string>>;
  /** Pourquoi une sortie est proposée d'office (endpointId -> raison). */
  reasons: Map<string, string>;
  /** Test des canaux de la sortie du plateau : paire en cours et réponses. */
  pairIndex: number;
  places: Partial<Record<SpeakerPair, SpeakerPlace>>;
  /** Résultat du test, pour la sortie testée. */
  test?: { endpointId: string; result: ChannelTestResult };
  /**
   * Carte son analogique réglée en stéréo dans Windows (stereoSurroundCandidate) : « Exciters ou
   * haut-parleurs sur le plateau ? », puis l'attente de son réglage en 7.1. Pendant ce temps, la
   * phase est « channels » sans test en cours.
   */
  stereoCard?: { endpointId: string; state: 'ask' | 'windows'; notice?: string };
  /** Réponse « non » à cette question : elle n'est plus reposée dans cet assistant. */
  stereoDeclined?: boolean;
  /**
   * Plateau sur les haut-parleurs de l'écran du playfield (AudioSetup.frontRearTest) : un son sur le
   * seul canal gauche, « D'où vient ce son ? ». Pendant la question, la phase est « channels ».
   */
  frontRearAsk?: boolean;
  /** Réponse à cette question, pour la sortie testée : canal côté joueur, stéréo, ou rien entendu. */
  frontRear?: { endpointId: string; answer: 'left' | 'right' | 'stereo' | 'none' };
  /**
   * « Son des jeux sans choix de sortie » (Future Pinball, Pinball FX…) : question posée en fin d'étape quand le
   * fronton et le plateau sont deux sorties. Pendant la question, la phase est « channels ».
   */
  gameOutputAsk?: boolean;
  /** Réponse : absente, automatique (CabinetAudio.gameOutput). */
  gameOutput?: 'playfield' | 'backglass';
  /** Configurations proposées avant toute question (audio-setups.ts) ; la dernière place est « pas à pas ». */
  setups?: { list: AudioSetup[]; index: number; detected: string };
  /** Configuration essayée : la vérification rapide attend chaque paire à sa place. */
  chosen?: AudioSetup;
  /** Vérification rapide, paire entendue « ailleurs » : la question de toujours (où l'entendez-vous ?). */
  detail?: boolean;
  /** Réponse en surbrillance, pour la question `key` (soundQuestion) ; une autre question repart de sa réponse proposée. */
  choice?: { key: string; index: number };
}

/** Compte rendu de la fenêtre qui joue les sons (renderer/sound.js). */
interface SoundStatus {
  key: string;
  ok: boolean;
  reason?: 'enumerate' | 'not-found' | 'no-labels' | 'sink' | 'channels' | 'error';
  maxChannels?: number;
  homonyms?: number;
  detail?: string;
  /** Noms des sorties que Chromium voit, quand aucune ne porte le nom demandé. */
  labels?: string[];
}

/** La cause d'un essai muet, pour le journal : la raison, et les noms vus par Chromium si la sortie n'y est pas. */
function soundFailure(status: SoundStatus): string {
  const parts = [status.reason ?? 'inconnue']; // i18n-ignore : journal
  if (status.maxChannels !== undefined) parts.push(`${String(status.maxChannels)} canaux ouverts`); // i18n-ignore : journal
  if (status.detail) parts.push(status.detail);
  if (status.labels?.length) parts.push(`sorties vues par Chromium : ${status.labels.map((l) => `« ${l} »`).join(', ')}`); // i18n-ignore : journal
  return parts.join(' ; ');
}

const loc = locations();
const profile = vpxProfile(loc).profile;
let displays: ObservedDisplay[] = [];
let windows: BrowserWindow[] = [];
/** Sorties audio actives au lancement de l'assistant. */
let audio: ObservedAudioOutput[] = [];
/** Dernière commande envoyée à la fenêtre qui joue les sons, et son compte rendu. */
let soundSent = { json: '', key: '' };
let soundStatus: SoundStatus | undefined;
let previous: Cabinet | undefined;
let wizard: Wizard;
/** Vrai pendant un changement d'orientation : les touches sont ignorées. */
let busy = false;
/**
 * Le point unique des validations qui ne finissent pas à l'instant (enregistrer, ouvrir le front-end par une relance) :
 * l'écran dit qu'elles sont en cours, une nouvelle validation est ignorée (pending-action.ts).
 */
const pending = createPending({ onChange: () => broadcast() });
let countdown: NodeJS.Timeout | undefined;
let buttonsCountdown: NodeJS.Timeout | undefined;
/** Lecture des axes pendant l'étape « Lanceur ». */
let plungerTimer: NodeJS.Timeout | undefined;
let stopPlungerPoll: (() => void) | undefined;
/** Lecture de l'accéléromètre pendant l'étape « Tilt ». */
let tiltTimer: NodeJS.Timeout | undefined;
/** Compte à rebours de l'attente du bouton à nommer (étape « Essai et noms des boutons »). */
let buttonTestTimer: NodeJS.Timeout | undefined;
let quitCountdown: NodeJS.Timeout | undefined;
/** Étape refaite seule (--boutons, --son…) : le modèle existe, le reste est gardé. */
let only: WizardStep | undefined;
const isOnly = (id: WizardStepId) => only?.id === id;
/** Mode --boutons : le modèle existe, seule l'étape « Boutons du jeu » est refaite. */
let buttonsOnly = false;
/** Mode --interface : le modèle existe, seule l'étape « Boutons de l'interface » est refaite. */
let interfaceOnly = false;
/** Mode --disposition : le modèle existe, seules les zones sont refaites. */
let arrangeOnly = false;
/** Les boutons de l'interface ont été gardés d'un mot (premier écran), non relevés : le retour de l'orientation y revient. */
let interfaceFromChoice = false;
/**
 * VPX installé par l'assistant dès son ouverture, quand il manque (premier lancement) : sa
 * bibliothèque SDL lit les boutons et le lanceur d'un Pinscape (packages/core/src/first-run.ts).
 */
let vpxPrep: WizardVpx = { state: 'none' };
/** Assistant fini pendant l'installation de VPX : le menu s'ouvre à la fin de celle-ci. */
let continueAfterVpx = false;

/**
 * Touches enfoncées pendant le relevé des boutons : un bouton est relevé quand on le
 * relâche, pour qu'une touche maintenue 3 s ouvre « Quitter sans enregistrer ? » sans
 * avoir été relevée.
 */
const pressed = new Set<string>();
/** Dernier appui du relevé et quand : un Ctrl gauche suivi aussitôt d'Alt droit est AltGr (altGrPhantomControl). */
let lastDown: { code: string; at: number } | undefined;
/** Touche maintenue qui ouvrira la question (ou y répondra oui) au bout de `ms`. */
let held: { code: string; at: number; ms: number; timer: NodeJS.Timeout; answering: boolean } | undefined;
/** Maintien affiché à partir de ce délai : en dessous, c'est un appui ordinaire. */
const HOLD_SHOWN_MS = 700;

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Assistant d'écrans : affecte chaque rôle à un écran, puis enregistre le modèle de borne. */
/** Autres menus de borne de ce PC (PinUP Popper…), relevés au démarrage de l'assistant. */
let otherFrontends: OtherFrontend[] = [];

/** La durée d'ouverture n'est écrite qu'une fois : à la première fenêtre montrée. */
let openingLogged = false;

/** Première fenêtre montrée : la durée de l'ouverture va au journal (avertissement au-delà du plafond). */
function logOpening(): void {
  reperer('fenêtre montrée'); // i18n-ignore : journal
  if (openingLogged) return;
  openingLogged = true;
  const line = lignePourLeJournal('Assistant, ouverture');
  (line.lente ? console.warn : console.log)(line.texte);
}

export function startWizard(): void {
  reperer('démarrage du processus'); // i18n-ignore : journal
  otherFrontends = otherFrontendsOnThisPc();
  reperer('autres menus'); // i18n-ignore : journal
  ipcMain.on('ready', () => broadcast());
  // Souris : étape « Boutons » (refaire un bouton, précédent, touches par défaut…).
  ipcMain.on('action', (_event, action: WizardAction) => {
    actionsReceived++;
    handleWizardAction(action);
    wakeAutopilot();
  });
  ipcMain.on('state-shown', (event, seq: number) => {
    stateShown.set(event.sender.id, Math.max(seq, stateShown.get(event.sender.id) ?? 0));
    wakeAutopilot();
  });
  ipcMain.on('sound-status', (_event, status: SoundStatus) => {
    if (status.key !== soundSent.key) return; // compte rendu d'un son déjà remplacé
    // Sans opérateur, le compte rendu est la seule trace que le son a bien été joué.
    if (process.env.CYBERPINBALL_AUTOPILOT) console.log(`Son ${status.key} : ${JSON.stringify(status)}`);
    // Un essai muet doit laisser sa cause dans le journal (rapport YQsoJQDAq7 : « pas de son lors du test SSF », rien d'écrit).
    else if (!status.ok) console.log(`[avertissement] Essai du son sans son (${status.key}) : ${soundFailure(status)}`); // i18n-ignore : journal
    soundStatus = status;
    broadcast();
  });
  // Chromium ne donne le nom des sorties audio, et n'autorise setSinkId, qu'avec la
  // permission « media » ou « speaker-selection » : ce sont les seules dont les
  // pages locales de l'assistant ont besoin.
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'media' || permission === 'speaker-selection');
  displays = observedDisplays();
  reperer('écrans'); // i18n-ignore : journal
  audio = loadAudioOutputs();
  reperer('sorties audio'); // i18n-ignore : journal
  previous = loadCabinet(loc.dataDir);
  if (!previous) markFreshInstall(loc.dataDir); // la borne naît ici : ses statistiques anonymes aussi (annoncées au résumé)
  reperer('modèle de borne'); // i18n-ignore : journal
  // Sans modèle enregistré, il n'y a rien à garder : l'assistant complet.
  only = previous ? STEP_ARGUMENT : undefined;
  buttonsOnly = isOnly('boutons');
  interfaceOnly = isOnly('interface');
  arrangeOnly = isOnly('disposition');
  // Avant le relevé des boutons : VPX, sans qui les boutons d'un Pinscape ne sont pas lus.
  prepareVpx();
  reperer('VPX'); // i18n-ignore : journal
  startMode();
  reperer('départ de l’étape'); // i18n-ignore : journal
  windows = displays.map((d) => {
    const win = createWindow({
      frame: false,
      show: false,
      skipTaskbar: true,
      backgroundColor: '#030807',
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        sandbox: true,
        // Les boutons passent par le processus principal : la page ne voit jamais de geste du joueur.
        autoplayPolicy: 'no-user-gesture-required',
      },
    });
    // Positions en pixels physiques -> coordonnées Electron (DIP), écran par écran.
    coverDisplay(win, windowRect(d.bounds));
    // Le relevé compte une touche à son relâchement : onKeyInput le fait arriver (key-input.ts).
    onKeyInput(
      win,
      (input) => ignoredKey(input) || handleKey(input),
      (input) => void (ignoredKey(input) || handleKey(input)),
    );
    // Boutons d'un joystick (Pinscape…) : relevés et suivis comme des touches. Sans opérateur,
    // un joystick virtuel de SDL appuie (autopilote « Joy<n> »).
    onJoystickInput(win, (input) => void handleKey(input));
    // Une touche relâchée hors de l'assistant n'arrive jamais : elle n'est plus tenue pour
    // maintenue. Le focus qui passe d'un de ses écrans à l'autre garde les touches enfoncées,
    // dont le relâchement arrive à l'autre fenêtre : sinon, la touche n'est jamais relevée.
    win.on('blur', () => setImmediate(() => windows.some((w) => !w.isDestroyed() && w.isFocused()) || releaseKeys()));
    // Fermée depuis Windows (Alt+F4) : tout l'assistant se ferme, ses autres écrans compris.
    quitWithWindow(win, 'Assistant'); // i18n-ignore : journal
    win.loadFile(path.join(__dirname, '..', 'renderer', 'screen.html'));
    whenReadyToShow(win, () => {
      win.show();
      logOpening();
      if (windows.every((w) => w.isDestroyed() || isShown(w))) takeKeyboard();
    });
    return win;
  });
  // Une rotation change la géométrie des écrans : chaque fenêtre reprend le sien.
  screen.on('display-metrics-changed', () => placeWindows());

  const autopilot = process.env.CYBERPINBALL_AUTOPILOT;
  if (autopilot) void runAutopilot(autopilot.split(','), process.env.CYBERPINBALL_CAPTURE);
}

/**
 * Premier lancement : VPX installé en arrière-plan dès l'ouverture de l'assistant, sans rien
 * demander (wizardInstallsVpx). Le délai du premier écran des boutons ne l'attend pas ; les
 * joysticks se relisent aussitôt VPX installé, et l'un de leurs boutons ramène au relevé
 * (joystickReturnsToButtons). Un échec
 * (pas de connexion) n'arrête rien : le clavier reste, et le menu repropose l'installation.
 */
function prepareVpx(): void {
  if (!wizardInstallsVpx({ step: only?.id, root: loc.root, vpxInstalled: Boolean(vpxInstall(loc)), env: process.env })) return;
  const root = loc.root!;
  const offline = vpxArchivePresent(root);
  vpxPrep = { state: 'installing', percent: 0, offline };
  console.log(`Assistant : installation de VPX avant le relevé des boutons (${offline ? 'archive déjà sur la borne' : 'téléchargement'}).`); // i18n-ignore : journal
  installVpx(root, (p) => {
    if (vpxPrep.state !== 'installing' || vpxPrep.percent === p.percent) return;
    vpxPrep = { state: 'installing', percent: p.percent, offline };
    broadcast();
  })
    .then((version) => {
      vpxPrep = { state: 'ready', version };
      console.log(`Assistant : VPX ${version} installé ; joysticks relus.`); // i18n-ignore : journal
      retryJoysticks();
    })
    .catch((error: Error) => {
      vpxPrep = { state: 'failed', reason: error.message };
      console.error(`Assistant : installation de VPX impossible (${error.message}) ; le front-end la reproposera.`); // i18n-ignore : journal
    })
    .finally(afterVpx);
}

/** VPX installé ou non : le délai du relevé repart de zéro, et la fin de l'assistant suit si elle attendait. */
function afterVpx(): void {
  const capture = wizard.capture;
  if (capture?.deadline !== undefined) capture.deadline = Date.now() + BUTTONS_TIMEOUT_MS;
  if (continueAfterVpx) {
    continueAfterVpx = false;
    continueToTables();
    return;
  }
  broadcast();
}

/** Où en est VPX, sous chaque écran de l'assistant, tant qu'il s'installe. */
function vpxNotice(): string | undefined {
  if (vpxPrep.state !== 'installing') return undefined;
  const line = vpxPrep.offline
    ? t('Installation de Visual Pinball X depuis la borne : {percent} %', { percent: vpxPrep.percent })
    : t('Téléchargement de Visual Pinball X : {percent} %', { percent: vpxPrep.percent });
  return continueAfterVpx ? `${line} · ${t('le front-end s’ouvre à la fin de l’installation')}` : line;
}

/**
 * Ce que l'autopilote attend, par événement et non par délai : le dernier état envoyé (broadcast) affiché par
 * chaque écran, le clic reçu par le processus principal, la fin du délai des boutons. Sur une machine chargée,
 * le rendu peut avoir plus de 400 ms de retard : le geste suivant visait alors un bouton pas encore là
 * (clavier-reel, 26/11/2026).
 */
let stateSent = 0;
const stateShown = new Map<number, number>();
let actionsReceived = 0;
let buttonsTimedOut = false;
const autopilotWaiters = new Set<() => void>();
function wakeAutopilot(): void {
  for (const check of [...autopilotWaiters]) check();
}
/** Attend que `ok()` soit vrai, réveillé par wakeAutopilot ; au bout d'une minute, le dit (l'essai échoue) et continue. */
function autopilotUntil(ok: () => boolean, what: string): Promise<void> {
  if (ok()) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      autopilotWaiters.delete(check);
      resolve();
    };
    const check = () => ok() && done();
    const timer = setTimeout(() => {
      console.error(`Autopilote : ${what} au bout d’une minute`); // i18n-ignore : console de l'autopilote
      done();
    }, 60_000);
    autopilotWaiters.add(check);
  });
}
/** Chaque écran a affiché le dernier état envoyé. */
const allShown = () => windows.every((w) => w.isDestroyed() || (stateShown.get(w.webContents.id) ?? 0) >= stateSent);

/** Touche que l'autopilote rejoue en ce moment par le chemin d'une vraie touche (« Clavier:KeyA »). */
let replaying: string | undefined;

/**
 * Sans opérateur, seules les touches rejouées comptent : une touche tapée sur le PC pendant
 * les captures serait relevée comme un bouton. Ctrl+Q reste permis.
 */
function ignoredKey(input: Input): boolean {
  return Boolean(process.env.CYBERPINBALL_AUTOPILOT) && !isQuitShortcut(input) && input.code !== replaying;
}

/**
 * Autopilote « Clavier:KeyA » : la touche appuyée puis relâchée par webContents.sendInputEvent,
 * comme une vraie touche (before-input-event, Chromium, preload.ts), sur l'écran principal.
 * Faux si elle n'y est pas arrivée, appui et relâchement compris.
 *
 * Le relâchement suit l'appui sans minuterie entre les deux (before-input-event est émis pendant
 * sendInputEvent). Bancs du 26/11/2026 : une pause de 50 ms entre eux a duré 6 s sur une machine
 * chargée ; la touche était alors vraiment tenue pour l'assistant, dont le maintien ouvrait
 * « Quitter sans enregistrer ? », et l'essai partait sur un autre chemin que celui écrit.
 */
function pressRealKey(code: string): boolean {
  const keyCode = sendableKey(code);
  const win = windows[displays.findIndex((d) => d.primary)] ?? windows[0];
  if (!keyCode || !win || win.isDestroyed()) return false;
  const seen = new Set<string>();
  const watch = (_event: Electron.Event, input: Input) => input.code === code && seen.add(input.type);
  win.webContents.on('before-input-event', watch);
  replaying = code;
  try {
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers: sendableModifiers(code) });
    win.webContents.sendInputEvent({ type: 'keyUp', keyCode });
  } finally {
    replaying = undefined;
    win.webContents.off('before-input-event', watch);
  }
  return seen.has('keyDown') && seen.has('keyUp');
}

/**
 * Toutes les fenêtres affichées : l'écran principal prend le clavier. Relancé par le menu, le
 * processus de l'assistant peut se voir refuser le premier plan par Windows, ses fenêtres
 * restant actives pour Electron : les boutons du joystick y arriveraient, pas les touches du
 * clavier (foreground.ts).
 */
function takeKeyboard(): void {
  const main = windows[displays.findIndex((d) => d.primary)] ?? windows[0];
  if (!main || main.isDestroyed()) return;
  main.focus();
  keyboardFollows(main, 'l’assistant s’ouvrait'); // i18n-ignore : console
}

/**
 * Test de bout en bout sans opérateur : rejoue une suite de touches (codes
 * KeyboardEvent.code séparés par des virgules) et capture chaque écran après
 * chaque touche dans CYBERPINBALL_CAPTURE, puis quitte.
 */
async function runAutopilot(codes: string[], captureDir: string | undefined): Promise<void> {
  await Promise.all(windows.map((w) => readyToShow(w)));
  await delay(800);
  if (captureDir) fs.mkdirSync(captureDir, { recursive: true });
  const layout = new LayoutReport(captureDir);

  for (const [step, code] of ['start', ...codes].entries()) {
    // « Attendre16 » : laisser passer 16 s sans toucher à rien (fin du compte à rebours).
    // « SansBoutons » : comme si personne n'avait touché à rien pendant l'étape « Boutons ».
    // « FinDuDelai » : jusqu'à ce que le délai de l'étape « Boutons » soit écoulé, par sa propre horloge.
    const wait = /^Attendre(\d+)$/.exec(code);
    if (wait) await delay(Number(wait[1]) * 1000);
    else if (code === 'FinDuDelai') await autopilotUntil(() => buttonsTimedOut, 'le délai des boutons ne s’est pas écoulé'); // i18n-ignore : console de l'autopilote
    else if (code === 'SansBoutons') buttonsTimeout();
    // « Sorties:<fichier> » : les sorties audio relues ensuite viennent de ce fichier, comme si le
    // joueur avait changé un réglage du panneau Son de Windows (carte passée en 7.1).
    else if (code.startsWith('Sorties:')) process.env.CYBERPINBALL_AUDIO_OUTPUTS = code.slice(8);
    // « click:<sélecteur> » : clic de souris sur le premier écran qui montre cet élément (les
    // commandes d'une étape sont sur l'écran que le joueur regarde, souvent celui du playfield).
    else if (code.startsWith('click:')) {
      // Un élément qui porte une commande (data-act) l'envoie au processus principal : attendue avant la suite.
      const before = actionsReceived;
      let clicked: string | undefined;
      for (const win of windows) {
        if (clicked || win.isDestroyed()) continue;
        clicked = await win.webContents.executeJavaScript(`(() => { const el = document.querySelector(${JSON.stringify(code.slice(6))}); el?.click(); return el ? (el.closest('[data-act]') ? 'act' : 'page') : ''; })()`);
      }
      if (!clicked) console.error(`Autopilote : ${code} n’est pas arrivée jusqu’à l’assistant, aucun élément à cliquer`); // i18n-ignore : console de l'autopilote
      else if (clicked === 'act') await autopilotUntil(() => actionsReceived > before, `${code} : clic jamais reçu`); // i18n-ignore : console de l'autopilote
    }
    // « drag:<écran>:<rôle>:<poignée>:<dx>:<dy> » : la zone (poignée « move ») ou l'un de ses
    // coins tiré à la souris sur cet écran (numéro à partir de 1), par de vrais événements de pointeur.
    else if (code.startsWith('drag:')) {
      const [, screenNo, role, handle, dx, dy] = code.split(':');
      const selector = handle === 'move' ? `.zone[data-role="${role}"]` : `.zone[data-role="${role}"] .handle.${handle}`;
      await windows[Number(screenNo) - 1]?.webContents.executeJavaScript(/* i18n-ignore : script de page de l’autopilote */ `(async () => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return;
        const r = el.getBoundingClientRect();
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        // Le rendu remplace la zone dès qu'elle est choisie : la suite du geste va au document.
        const at = (target, type, px, py) => target.dispatchEvent(new PointerEvent(type, { clientX: px, clientY: py, bubbles: true }));
        at(el, 'pointerdown', x, y);
        for (let i = 1; i <= 5; i++) {
          at(document, 'pointermove', x + (${Number(dx)} * i) / 5, y + (${Number(dy)} * i) / 5);
          await new Promise((done) => requestAnimationFrame(() => setTimeout(done, 30)));
        }
        at(document, 'pointerup', x + ${Number(dx)}, y + ${Number(dy)});
      })()`);
    }
    // « Maintenir3:KeyA » : la touche enfoncée 3 s, puis relâchée ; « CtrlQ » : Ctrl+Q.
    else if (code.startsWith('Maintenir')) {
      const [, seconds, key] = /^Maintenir(\d+(?:\.\d+)?):(\w+)$/.exec(code) ?? [];
      if (key) {
        handleKey({ type: 'keyDown', code: key, control: false } as Input);
        await delay(Number(seconds) * 1000);
        handleKey({ type: 'keyUp', code: key, control: false } as Input);
      }
    } else if (code === 'CtrlQ') handleKey({ type: 'keyDown', code: 'KeyQ', control: true } as Input);
    // « Clavier:KeyA » : la touche par le chemin d'une vraie touche du clavier (pressRealKey).
    else if (code.startsWith('Clavier:')) {
      if (!pressRealKey(code.slice(8))) console.error(`Autopilote : ${code} n’est pas arrivée jusqu’à l’assistant, appui et relâchement`); // i18n-ignore : console de l'autopilote
    }
    // « Axe2:0.9 » : l'axe 2 (Z) d'un Pinscape virtuel à 0,9, par le chemin d'un vrai lanceur.
    else if (/^Axe\d+:-?[\d.]+$/.test(code)) {
      const [axis, value] = code.slice(3).split(':').map(Number) as [number, number];
      if (!moveVirtualAxis(axis, value)) console.error(`Autopilote : ${code} sans joystick lisible (${JSON.stringify(joystickStatus())})`); // i18n-ignore : console de l'autopilote
    }
    // « Coup0:0.3 » : une impulsion de l'axe 0 à 0,3 pendant 40 ms, puis retour à 0 : un coup sur la caisse lu par l'accéléromètre.
    else if (/^Coup\d+:-?[\d.]+$/.test(code)) {
      const [axis, value] = code.slice(4).split(':').map(Number) as [number, number];
      if (!moveVirtualAxis(axis, value)) console.error(`Autopilote : ${code} sans joystick lisible (${JSON.stringify(joystickStatus())})`); // i18n-ignore : console de l'autopilote
      // Tenue jusqu'à ce que le sondage des joysticks l'ait lue (le processus peut être occupé), puis encore 40 ms
      // pour que le relevé de l'étape (10 ms) la voie : un coup bref mais jamais perdu.
      for (let waited = 0; waited < 3000 && !joystickAxes().some((r) => Math.abs((r.values[axis] ?? 0) - value) < 0.02); waited += 10) await delay(10);
      await delay(40);
      moveVirtualAxis(axis, 0);
    }
    // « Pinscape9 » : bouton 9 du Pinscape virtuel des axes (un balancier câblé sur la carte de l'accéléromètre).
    else if (/^Pinscape\d+$/.test(code)) {
      if (!(await pressVirtualPinscapeButton(Number(code.slice(8))))) console.error(`Autopilote : ${code} sans joystick lisible (${JSON.stringify(joystickStatus())})`); // i18n-ignore : console de l'autopilote
    }
    // « Joy3 » : bouton 3 (numéro SDL) d'un joystick virtuel, par le chemin d'un vrai Pinscape.
    else if (/^Joy\d+$/.test(code)) {
      if (!(await pressVirtualButton(Number(code.slice(3))))) console.error(`Autopilote : ${code} sans joystick lisible (${JSON.stringify(joystickStatus())})`); // i18n-ignore : console de l'autopilote
    }
    // « JoyCroix:up » : la croix du même joystick virtuel, poussée vers le haut puis relâchée.
    else if (/^JoyCroix:(left|right|up|down)$/.test(code)) {
      if (!(await pressVirtualHat(code.slice(9) as HatDirection))) console.error(`Autopilote : ${code} sans joystick lisible (${JSON.stringify(joystickStatus())})`); // i18n-ignore : console de l'autopilote
    }
    else if (step > 0) {
      // Un appui : enfoncée puis relâchée (le relevé des boutons se fait au relâchement).
      handleKey({ type: 'keyDown', code, control: false } as Input);
      handleKey({ type: 'keyUp', code, control: false } as Input);
    }
    await delay(400);
    // Le geste suivant et les relevés de mise en page partent de ce que les écrans montrent vraiment.
    await autopilotUntil(allShown, `écran resté sur un état ancien (${stateSent} envoyés)`); // i18n-ignore : console de l'autopilote
    // L'étape où chaque geste a mené : les essais suivent le parcours, clic après clic.
    console.log(`Autopilote : ${code} → ${wizard.phase}${wizard.quit ? ' (question de sortie)' : ''}`); // i18n-ignore : console de l'autopilote
    // Les quatre écrans inspectés en même temps (LayoutReport.checkAll), puis capturés.
    const pages = windows.map((win, i) => ({ win, contents: win.webContents, where: `${String(step).padStart(2, '0')}-${code.replace(/[^\w-]+/g, '_').slice(0, 40)}-ecran${i + 1}` }));
    await layout.checkAll(pages);
    if (captureDir) for (const { win, where } of pages) fs.writeFileSync(path.join(captureDir, `${where}.png`), (await win.webContents.capturePage()).toPNG());
  }
  layout.save();
  quit();
}

function handleKey(input: Input): boolean {
  if (input.type === 'keyUp') return handleKeyUp(input);
  // Une touche du groupe, ou le clic sur la commande de ce groupe (wizard-controls.ts).
  const is = (group: string[]) => pressedIn(input.code, group, KEYS);
  // Quitter sans enregistrer : avant toute étape, pour qu'aucune ne puisse retenir le joueur.
  if (isQuitShortcut(input)) {
    if (!input.isAutoRepeat && !wizard.leaving) {
      if (wizard.quit) leaveWithoutSaving();
      else askQuit();
      broadcast();
    }
    return true;
  }
  if (busy || wizard.leaving || pending.busy()) return true;
  if (!input.isAutoRepeat) watchHold(input.code);
  if (wizard.quit) {
    handleQuitKey(input);
    broadcast();
    return true;
  }

  if (wizard.phase === 'done') return continueToTables();

  // Un bouton de joystick quand aucun bouton de la borne n'en est un : VPX vient d'être installé et
  // lit un Pinscape dont les boutons n'ont pas pu être relevés. Retour au relevé.
  // Assistant complet seulement : une étape refaite seule garde les boutons enregistrés.
  if (!only && wizard.phase !== 'buttonsChoice' && joystickReturnsToButtons(wizard.phase, input.code, inForce())) {
    if (!input.isAutoRepeat) redoButtonsFromJoystick();
    broadcast();
    return true;
  }

  // Premier écran des boutons : l'appui choisit à son relâchement (handleKeyUp), jamais relevé ;
  // maintenu, Exit ouvre la question de sortie sans rien choisir (watchHold).
  if (wizard.phase === 'buttonsChoice') {
    if (!input.isAutoRepeat) pressed.add(input.code);
    return true;
  }

  // Relevé des boutons : la touche compte au relâchement (handleKeyUp).
  if (CAPTURE_PHASES.includes(wizard.phase)) {
    if (!input.isAutoRepeat) {
      touched(wizard.capture!);
      // AltGr : Windows envoie d'abord un Ctrl gauche fantôme, qui serait relevé comme un bouton de plus.
      const now = Date.now();
      if (altGrPhantomControl(lastDown, input.code, now) && pressed.delete('ControlLeft')) console.log('Assistant : Ctrl gauche envoyé avec AltGr, ignoré'); // i18n-ignore : journal
      lastDown = { code: input.code, at: now };
      pressed.add(input.code);
    }
    broadcast();
    return true;
  }

  // Flippers : le curseur des boutons d'action du pied d'écran ; Valider presse celui qui est choisi, comme un clic.
  if (footRoles().length) {
    if (is(KEYS.previous) || is(KEYS.next)) {
      if (!input.isAutoRepeat) moveFoot(is(KEYS.next) ? 1 : -1);
      broadcast();
      return true;
    }
    const chosen = footRole();
    foot = undefined;
    if (is(KEYS.confirm) && controlRole(input.code) === undefined && chosen && chosen !== 'confirm') return handleKey({ ...input, code: controlCode(chosen) });
  }

  if (wizard.phase === 'plunger') {
    if (input.isAutoRepeat && !wizard.plunger!.editing) return true;
    const outcome = plungerKey(wizard.plunger!, { previous: is(KEYS.previous), next: is(KEYS.next), confirm: is(KEYS.confirm) });
    if (outcome === 'unhandled') {
      // Retour recule comme « Revenir » (Retour arrière) : d'abord de la valeur en cours de réglage, puis de l'étape.
      // Étape seule, rien avant : Retour propose de quitter sans enregistrer.
      if (is(KEYS.exit) || is(KEYS.back)) {
        if (wizard.plunger!.editing) wizard.plunger!.editing = false;
        else if (!only) backToGameButtons();
        else if (is(KEYS.exit) && controlRole(input.code) !== 'back') askQuit();
        else return false;
      } else return false;
    } else afterPlunger(outcome);
    broadcast();
    return true;
  }

  if (wizard.phase === 'tilt') {
    const step = wizard.tiltStep!;
    if (input.isAutoRepeat && !step.editing) return true;
    const outcome = tiltKey(step, { previous: is(KEYS.previous), next: is(KEYS.next), confirm: is(KEYS.confirm) }, input.code, Date.now());
    if (outcome === 'unhandled') {
      if (is(KEYS.exit) || is(KEYS.back)) {
        if (step.editing) step.editing = undefined;
        else if (!only) startPlunger(true);
        else if (is(KEYS.exit) && controlRole(input.code) !== 'back') askQuit();
        else return false;
      } else return false;
    } else afterTilt(outcome);
    broadcast();
    return true;
  }

  if (wizard.phase === 'buttonTest') {
    // Chaque appui compte, même celui d'un bouton sans rôle : c'est l'essai (et une touche tenue ne recompte pas).
    const step = wizard.buttonTest!;
    const outcome = buttonTestKey(step, { previous: is(KEYS.previous), next: is(KEYS.next), confirm: is(KEYS.confirm), back: is(KEYS.exit) || is(KEYS.back) }, input.code, input.isAutoRepeat, Date.now(), input.key);
    afterButtonTest(outcome);
    broadcast();
    return true;
  }

  if (wizard.phase === 'flip') {
    if (is(KEYS.confirm)) keepFlip();
    else if (is(KEYS.exit) || is(KEYS.back)) void revertFlip(false); // action-ok : revertFlip pose busy et dit « Retour à l’orientation d’origine… » (changeOrientation)
    broadcast();
    return true;
  }

  if (wizard.phase === 'orient' || wizard.phase === 'size') {
    if (!handleLayoutKey(is)) return false;
    broadcast();
    return true;
  }

  if (wizard.phase === 'setups' || wizard.phase === 'sound' || wizard.phase === 'channels') {
    const handled = wizard.phase === 'setups' ? handleSetupsKey(is) : handleSoundAnswerKey(is);
    if (!handled) return false;
    broadcast();
    return true;
  }

  if (wizard.phase === 'arrange') {
    const outcome = arrangeKey(arrangeHost(), wizard.arrange!, input);
    if (outcome === 'unhandled') return false;
    afterArrange(outcome);
    broadcast();
    return true;
  }

  if (wizard.phase === 'summary') {
    if (is(KEYS.confirm)) {
      // L'écriture de la configuration et de VPinballX.ini peut durer : l'écran dit « en cours » tout de suite, puis montre le résultat.
      void pending
        .runDeferred(t('Enregistrement de la configuration…'), () => (only ? saveStep() : save()))
        .then(() => broadcast())
        .catch((error: unknown) => {
          console.warn('Enregistrement de la configuration en échec :', error); // i18n-ignore : journal
          wizard.notice = t('Enregistrement impossible : {error}', { error: (error as Error).message });
          broadcast();
        });
    } else if (is(KEYS.exit) && controlRole(input.code) === 'exit') {
      // Recommencer (le clic seulement) : l'étape seule depuis le début ; l'assistant complet depuis les écrans (boutons gardés).
      if (only) startMode();
      else restart();
    } else if (is(KEYS.back) || is(KEYS.exit)) backFromSummary();
    else return false;
    broadcast();
    return true;
  }

  if (wizard.phase === 'unused') {
    const handled = handleUnusedKey(is);
    if (handled) broadcast();
    return handled;
  }

  const role = ROLES[wizard.roleIndex]!;
  const options = roleOptions();
  wizard.notice = undefined;
  if (is(KEYS.previous)) wizard.option = (wizard.option - 1 + options.length) % options.length;
  else if (is(KEYS.next)) wizard.option = (wizard.option + 1) % options.length;
  else if (is(KEYS.confirm)) {
    const option = options[wizard.option]!;
    if (option.free) startFreePlacement(role.id as AncillaryRoleId, option.display);
    else if (option.none) {
      wizard.unassigned.add(role.id);
      nextRole();
    } else {
      wizard.assignments[role.id] = option.display;
      wizard.unassigned.delete(role.id);
      if (option.zone && role.id !== 'playfield') wizard.zones[role.id] = option.zone;
      if (option.host) wizard.zones[option.host.role] = option.host.zone;
      if (role.id === 'dmd') {
        wizard.dmdKind = option.dmdKind && { kind: option.dmdKind, screen: fingerprintOf(displays[option.display]!).key };
        wizard.placedDmd = undefined;
      }
      // Assistant complet : tous les écrans d'abord, l'orientation du playfield ensuite (nextRole) ; étape seule, tout de suite.
      if (role.id === 'playfield' && only) layoutAfterPlayfield(displays[option.display]!);
      else nextRole();
    }
  } else if (is(KEYS.exit) && controlRole(input.code) === 'exit') {
    // Le clic sur « Aucun écran » (rôle facultatif) ; au bouton, « aucun écran » est une réponse du cycle.
    if (!role.required) {
      wizard.unassigned.add(role.id);
      nextRole();
    }
  } else if (is(KEYS.back) || is(KEYS.exit)) {
    // Retour (la borne) et Retour arrière : le rôle d'avant. Premier écran (le playfield) : les
    // boutons de l'interface, d'où l'on vient ; étape seule : Retour propose de quitter sans enregistrer.
    if (wizard.roleIndex === 0 && !only) backToButtons();
    else if (wizard.roleIndex === 0 && is(KEYS.exit) && !is(KEYS.back)) askQuit();
    else goBack();
  } else return false;
  broadcast();
  return true;
}

/** Touche relâchée : fin d'un maintien, et relevé du bouton pendant l'étape « Boutons ». */
function handleKeyUp(input: Input): boolean {
  if (held?.code === input.code) stopHold();
  if (wizard.phase === 'buttonTest' && wizard.buttonTest) {
    buttonTestUp(wizard.buttonTest, input.code, Date.now());
    broadcast();
    return true;
  }
  if (!pressed.delete(input.code)) return false;
  if (busy || wizard.quit || wizard.leaving) return true;
  if (wizard.phase === 'buttonsChoice') {
    handleChoiceKey(input.code);
    broadcast();
    return true;
  }
  if (!CAPTURE_PHASES.includes(wizard.phase)) return true;
  if (isSummaryPhase(wizard.phase)) handleButtonsSummaryKey(input);
  else handleButtonKey(input);
  broadcast();
  return true;
}

// ---------------------------------------------------------------------------
// Quitter sans enregistrer
//
// Ouvert par le bouton « Quitter sans enregistrer » (souris), Ctrl+Q, Échap ou Exit
// maintenu 2 s, ou, pendant le relevé des boutons, n'importe quelle touche maintenue
// 3 s (quitHoldMs, core) : à ce moment, on ne sait pas encore quelle touche est Exit.
// La question annonce ce qui serait perdu. Start : oui · Exit : non · le même geste
// encore : oui ; sans réponse, l'assistant reprend. Rien n'est écrit : ni le modèle,
// ni VPinballX.ini ; une orientation d'écran non confirmée est remise.

/** Touches Exit connues : celles de l'assistant, et Exit (ou Retour) déjà relevé pendant le relevé. */
function exitKeys(): string[] {
  const capture = wizard.capture;
  const recorded = capture?.keys[capture.set.move.exit];
  return [...KEYS.exit, ...(recorded ? [recorded] : [])];
}

function confirmKeys(): string[] {
  const capture = wizard.capture;
  const recorded = capture?.keys[capture.set.move.confirm];
  return [...KEYS.confirm, ...(recorded ? [recorded] : [])];
}

/** Une touche vient d'être enfoncée : si elle reste tenue assez longtemps, la question s'ouvre (ou reçoit oui). */
function watchHold(code: string): void {
  stopHold();
  // Essai des boutons : les maintiens sont ceux de l'étape (menu à 2 s, Start ou Exit à 4 s, button-test.ts).
  if (wizard.phase === 'buttonTest') return;
  const ms = quitHoldMs(wizard.phase, code, exitKeys());
  if (ms === undefined) return;
  const at = Date.now();
  // Oui seulement pour un nouveau maintien : Exit qui ouvre la question d'un appui, puis reste tenu, n'y répond pas.
  const answering = Boolean(wizard.quit);
  const timer = setInterval(() => {
    const elapsed = Date.now() - at;
    if (elapsed < ms) {
      if (elapsed >= HOLD_SHOWN_MS && (answering || !wizard.quit)) broadcast();
      return;
    }
    // Un bouton du joystick relâché pendant que le processus était occupé : lu avant de conclure.
    readJoysticksNow();
    if (held?.timer !== timer) return;
    stopHold();
    // La touche tenue n'est pas relevée comme un bouton.
    pressed.delete(code);
    if (!wizard.quit) askQuit();
    else if (answering) leaveWithoutSaving();
    broadcast();
  }, 100);
  held = { code, at, ms, timer, answering };
}

function stopHold(): void {
  if (!held) return;
  clearInterval(held.timer);
  const shown = Date.now() - held.at >= HOLD_SHOWN_MS;
  held = undefined;
  if (shown) broadcast();
}

/** La fenêtre a perdu le clavier : ses touches enfoncées ne seront jamais relâchées pour elle. */
function releaseKeys(): void {
  pressed.clear();
  stopHold();
}

/** « Quitter sans enregistrer ? », avec ce qui serait perdu. */
function askQuit(): void {
  if (wizard.quit || wizard.leaving || wizard.phase === 'done') return;
  if (wizard.capture) touched(wizard.capture); // plus de délai de l'étape « Boutons » pendant la question
  wizard.quit = { lines: pendingChanges(), deadline: Date.now() + QUIT_DIALOG_TIMEOUT_MS };
  // Sans opérateur, la trace de ce que la question annonce.
  if (process.env.CYBERPINBALL_AUTOPILOT) console.log(`Assistant : « Quitter sans enregistrer ? » (${wizard.phase}) : ${wizard.quit.lines.join(' ; ') || 'rien n’a changé'}`);
  stopQuitCountdown();
  quitCountdown = setInterval(() => {
    if (!wizard.quit) return stopQuitCountdown();
    if (Date.now() >= wizard.quit.deadline) closeQuit();
    broadcast();
  }, 1000);
}

function closeQuit(): void {
  wizard.quit = undefined;
  stopQuitCountdown();
}

function stopQuitCountdown(): void {
  if (quitCountdown) clearInterval(quitCountdown);
  quitCountdown = undefined;
}

/** Réponse à la question : Start (ou Entrée) oui, Exit (ou Échap, Retour arrière) non. */
function handleQuitKey(input: Input): void {
  if (input.isAutoRepeat) return;
  if (confirmKeys().includes(input.code)) leaveWithoutSaving();
  else if (exitKeys().includes(input.code) || KEYS.back.includes(input.code)) closeQuit();
}

/**
 * Sortie sans enregistrer : rien n'est écrit. Retour au menu, ou fermeture au premier
 * démarrage (le menu ne peut pas s'ouvrir sans borne configurée), annoncée à l'écran.
 */
function leaveWithoutSaving(): boolean {
  const destination = quitDestination(previous !== undefined);
  closeQuit();
  stopHold();
  stopCountdown();
  stopButtonsCountdown();
  restoreOrientation();
  wizard.leaving = destination.text;
  broadcast();
  console.log(`Assistant : quitté sans enregistrer (${destination.action === 'menu' ? 'retour au front-end' : 'fermeture'}).`);
  // Sans opérateur, on reste sur cet écran pour la capture : l'autopilote finit puis ferme.
  if (process.env.CYBERPINBALL_AUTOPILOT) return true;
  if (destination.action === 'menu') setTimeout(() => continueToTables(), 600);
  else setTimeout(() => app.quit(), 3000);
  return true;
}

/** Ce que l'assistant a déjà répondu, par-dessus le modèle enregistré : de quoi dire ce qui serait perdu. */
function draftCabinet(): Partial<Cabinet> {
  const draft: Partial<Cabinet> = { screens: displays.map(toPhysicalScreen) };
  const capture = wizard.capture;
  const captured = (set: KeySet) => capture?.set === set && capture.answered.size > 0;
  const keys = captured(GAME_KEYS) ? ({ ...buttonKeys(wizard.buttons), ...capture!.keys } as CabinetButtons) : wizard.buttons;
  if (keys && keys !== previous?.buttons) draft.buttons = keys;
  const navigation = captured(INTERFACE_KEYS) ? ({ ...navigationButtons(inForce()), ...capture!.keys } as NavigationButtons) : wizard.navigation;
  if (navigation && navigation !== previous?.navigation) draft.navigation = navigation;
  const analog = wizard.plunger ? wizard.plunger.analog : wizard.tiltStep ? analogWithGain(wizard.tiltStep, wizard.analog) : wizard.analog;
  if (analog && JSON.stringify(analog) !== JSON.stringify(previous?.analog)) draft.analog = analog;
  const tilt = wizard.tiltStep ? wizard.tiltStep.tilt : wizard.tilt;
  if (tilt && JSON.stringify(tilt) !== JSON.stringify(previous?.tilt)) draft.tilt = tilt;
  if (arrangeOnly) {
    const arranged = arrangeCabinet();
    draft.roles = arranged.roles;
    draft.zones = arranged.zones;
    draft.dmdKind = arranged.dmdKind;
  } else {
    const roles = { ...previous?.roles };
    const zones = { ...previous?.zones };
    for (const { id } of ROLES) {
      const index = wizard.assignments[id];
      if (index === undefined && !wizard.unassigned.has(id)) continue;
      if (index === undefined) delete roles[id];
      else roles[id] = fingerprintOf(displays[index]!).key;
      if (wizard.zones[id]) zones[id] = wizard.zones[id];
      else delete zones[id];
    }
    draft.roles = roles;
    draft.zones = zones;
    // Réponse FullDMD ou DMD seul déjà donnée à l'étape des rôles.
    if (wizard.assignments.dmd !== undefined && wizard.dmdKind) draft.dmdKind = wizardDmdKind(roles, zones);
  }
  draft.unusedScreens = wizard.unused === 'windows' ? wizard.unused : undefined;
  if (wizard.layoutAsked && playfieldDisplay()) draft.playfield = playfieldLayout();
  if (wizard.sound) draft.audio = buildAudio();
  return draft;
}

function pendingChanges(): string[] {
  const lines = cabinetChanges(previous, draftCabinet());
  if (wizard.flip) lines.push(t('Écran du playfield : remis dans son orientation d’origine'));
  return lines;
}

/**
 * Gestes qui ouvrent « Quitter sans enregistrer ? » à cette étape, dits sous le bouton de chaque
 * écran : sans eux, personne ne sait qu'Exit maintenu sort (demande du 13 novembre 2026).
 */
function quitGestures(): string[] {
  const capturing = CAPTURE_PHASES.includes(wizard.phase) && !isSummaryPhase(wizard.phase);
  const exit = exitKeys()[0];
  const gestures = [
    // Essai des boutons : Exit tenu 2 s ouvre son menu, c'est à 4 s qu'il quitte (button-test.ts).
    wizard.phase === 'buttonTest'
      ? t('{exit} maintenu {n} s', { exit: nav('back'), n: HOLD_LEAVE_MS / 1000 })
      : capturing
      ? t('Toute touche maintenue {n} s', { n: QUIT_HOLD_MS.capture / 1000 })
      : exit
        ? t('{exit} maintenu {n} s', { exit: nav('back'), n: QUIT_HOLD_MS.exit / 1000 })
        : t('Échap maintenue {n} s', { n: QUIT_HOLD_MS.exit / 1000 }),
  ];
  return gestures;
}

/** Matrice du QR code des tutoriels vidéo (core/follow.ts), calculée une fois. */
let tutorialsQr: string[] | undefined;

/**
 * Qui veut quitter l'assistant est souvent bloqué : la question le dit, discrète, avec le QR code des
 * tutoriels vidéo pas à pas (« Nous suivre », 20/11/2026), le temps de répondre.
 */
function quitHelp() {
  tutorialsQr ??= qrRows(FOLLOW_URLS.youtube);
  return { title: t('Bloqué ? Les tutoriels vidéo, pas à pas'), qr: tutorialsQr, url: shortFollowUrl(FOLLOW_URLS.youtube) };
}

/** Bouton, question et sortie : sur chaque écran, à chaque étape. */
function quitView() {
  // Retour au menu qui attend la fin de l'installation de VPX : sa progression sous la destination.
  if (wizard.leaving) return { leaving: continueAfterVpx ? `${wizard.leaving} · ${vpxNotice()}` : wizard.leaving };
  if (wizard.phase === 'done') return undefined;
  const elapsed = held ? Date.now() - held.at : 0;
  const holding = held && elapsed >= HOLD_SHOWN_MS && (held.answering || !wizard.quit) ? Math.max(1, Math.ceil((held.ms - elapsed) / 1000)) : undefined;
  const quit = wizard.quit;
  return {
    how: quitGestures().join(' · '),
    button:
      holding === undefined
        ? t('Quitter sans enregistrer')
        : quit
          ? t('Maintenu : quitter dans {n} s', { n: holding })
          : t('Maintenu : quitter sans enregistrer ? dans {n} s', { n: holding }),
    holding: holding !== undefined,
    dialog: quit && {
      title: t('Quitter sans enregistrer ?'),
      lines: quit.lines.length ? quit.lines : [t('Rien n’a été changé.')],
      lead: quit.lines.length ? t('Ce qui ne sera pas enregistré :') : '',
      destination: quitDestination(previous !== undefined).text,
      hint: t('{confirm} : oui · {exit} : non · le même geste encore : oui · sans réponse dans {n} s : on continue', {
        confirm: nav('confirm'),
        exit: nav('back'),
        n: Math.max(0, Math.ceil((quit.deadline - Date.now()) / 1000)),
      }),
      help: quitHelp(),
    },
  };
}

// ---------------------------------------------------------------------------
// Étapes « Boutons du jeu » et « Boutons de l'interface »
//
// Deux jeux de boutons, relevés chacun de son côté par le même écran (KeySet, core) : ceux
// du jeu (GAME_KEYS, ce que VPX reçoit en partie, [Input]) puis, dans l'assistant complet,
// ceux de l'interface (INTERFACE_KEYS, ce qui pilote Cyber Pinball), proposés sur les mêmes
// boutons que flippers, Start et Exit. Dès qu'il y a des touches en vigueur (modèle
// enregistré, étape seule, ou l'interface après le jeu), l'étape s'ouvre sur le
// récapitulatif : chaque bouton avec sa touche, et un bouton se refait seul (clic sur sa
// ligne, ou précédent / suivant puis valider). Sur une nouvelle borne, relevé bouton par
// bouton, la touche en vigueur rappelée en retrait. Une erreur se corrige sans les boutons
// de la borne : clic sur une ligne, Retour arrière ou « Précédent », « Touches par défaut »
// et « Tout modifier ». « Valider » suffit à enregistrer : aucun essai ni confirmation (1/12/2026) ;
// seules deux touches identiques le bloquent (keyProblems). Au récapitulatif, presser un bouton
// du jeu le coche ✓ dans la liste, une information sans condition.

/** Actions du récapitulatif, choisies aux boutons ou à la souris. */
const SUMMARY_ACTIONS = ['save', 'previous', 'defaults', 'restart', 'undo'] as const;
/**
 * Actions du relevé, à la souris : le bouton d'avant, passer celui-ci (facultatif seulement),
 * terminer le relevé (les boutons restants gardent la touche affichée), les touches par défaut.
 * Au relevé, chaque appui est relevé : rien ne s'y choisit aux boutons.
 */
const CAPTURE_ACTIONS = ['previous', 'skip', 'finish', 'defaults', 'restart', 'undo'] as const;
/** Premier écran d'une borne sans boutons enregistrés : garder les touches actuelles, ou les modifier. */
const CHOICE_ACTIONS = ['keep', 'modify'] as const;
type ButtonsAction = (typeof SUMMARY_ACTIONS)[number] | (typeof CAPTURE_ACTIONS)[number] | (typeof CHOICE_ACTIONS)[number];

/** Marque de « Relevé : … » après « Touches par défaut » (le texte affiché est lastLabel). */
const DEFAULTS_LAST = 'defaults';

/** Dernier bouton relevé ou passé, en clair. */
const lastLabel = (set: KeySet, last: string) =>
  last === FROM_INTERFACE_LAST
    ? t('mêmes boutons que précédent, suivant, valider et retour de l’interface')
    : last !== DEFAULTS_LAST
      ? last
      : set === GAME_KEYS
        ? t('touches par défaut des encodeurs')
        : t('mêmes boutons que flippers, Start et Exit du jeu');

/** Phase du relevé d'un jeu de boutons, et de son récapitulatif ; `advanced` : le second écran des boutons du jeu. */
const capturePhase = (set: KeySet, advanced = false): Phase => (set !== GAME_KEYS ? 'navigation' : advanced ? 'advanced' : 'buttons');
const summaryPhase = (set: KeySet, advanced = false): Phase => (set !== GAME_KEYS ? 'navigationSummary' : advanced ? 'advancedSummary' : 'buttonsSummary');
const isSummaryPhase = (phase: Phase) => phase === 'buttonsSummary' || phase === 'advancedSummary' || phase === 'navigationSummary';
/** Phase de ce relevé, ou de son récapitulatif. */
const phaseOf = (capture: ButtonCapture, summary: boolean): Phase => (summary ? summaryPhase(capture.set, capture.advanced) : capturePhase(capture.set, capture.advanced));
/** Indices, dans set.items, des boutons que montre cet écran : les ordinaires, ou les seuls avancés. */
const shownIndexes = (capture: ButtonCapture): number[] => buttonRows(capture.set.items, Boolean(capture.advanced)).map((row) => row.index);

/** Les deux jeux de boutons en vigueur : ceux du modèle, puis ceux relevés et validés. */
const inForce = (): ButtonsSource => ({ buttons: wizard.buttons, navigation: wizard.navigation });

/** Touches en vigueur d'un jeu de boutons : du jeu (celles des encodeurs sans relevé), ou de l'interface (déduites du jeu sans relevé). */
function inForceKeys(set: KeySet): SetKeys {
  return set === GAME_KEYS ? buttonKeys(wizard.buttons) : navigationButtons(inForce());
}

/** Ce que la souris envoie depuis screen.js. */
type WizardAction = { type: 'button'; index: number } | { type: 'buttons'; action: ButtonsAction | PlungerAction | TiltAction | TestAction } | { type: 'quit'; op: 'ask' | 'yes' | 'no' } | ArrangeAction | ControlAction | { type: 'skipStep' };

/**
 * Étapes dont les commandes se cliquent comme on presse leur bouton (wizard-controls.ts). Pas le
 * relevé des boutons ni son premier écran, où un appui est relevé ou choisit à son relâchement, ni
 * la disposition, qui a son propre panneau cliquable.
 */
const CONTROL_PHASES: readonly Phase[] = ['plunger', 'tilt', 'assign', 'unused', 'orient', 'flip', 'size', 'setups', 'sound', 'channels', 'summary', 'done'];

/** Clic sur une commande de l'étape : l'appui puis le relâchement du bouton de ce rôle. */
function pressControl(role: unknown): void {
  if (!isControlRole(role) || !CONTROL_PHASES.includes(wizard.phase)) return;
  const code = controlCode(role);
  handleKey({ type: 'keyDown', code, control: false, isAutoRepeat: false } as Input);
  handleKey({ type: 'keyUp', code, control: false, isAutoRepeat: false } as Input);
}

/** Les boutons d'une étape, avec les touches de l'assistant. */
const controls = (specs: (ControlSpec | false | undefined)[], chosen?: ControlRole) => controlActions(specs.filter((s): s is ControlSpec => Boolean(s)), { ...KEYS, back: [...KEYS.exit.slice(0, 1), ...KEYS.back] }, { back: nav('back'), exit: nav('back') }, chosen);

/**
 * Boutons d'action du pied d'écran que Précédent / Suivant parcourent, dans l'ordre où ils s'affichent.
 * Seulement là où les flippers n'ont pas d'autre rôle dans l'étape : récapitulatif (Revenir, Enregistrer,
 * Recommencer) et orientation à confirmer (Garder, Revenir). Ailleurs, ils règlent déjà une valeur ou
 * choisissent une réponse, et leurs boutons (◀ ▶) sont ceux du pied.
 */
function footRoles(): ControlRole[] {
  if (wizard.phase === 'summary') return ['back', 'confirm', 'exit'];
  if (wizard.phase === 'flip') return ['confirm', 'exit'];
  return [];
}

/** Bouton choisi aux flippers : l'action qui avance tant que le curseur n'a pas bougé sur cet écran. */
let foot: { phase: string; role: ControlRole } | undefined;

function footRole(): ControlRole | undefined {
  const roles = footRoles();
  if (!roles.length) return undefined;
  return foot && foot.phase === wizard.phase && roles.includes(foot.role) ? foot.role : 'confirm';
}

/** Précédent / Suivant : le curseur passe au bouton d'action d'à côté, et boucle. */
function moveFoot(step: number): void {
  const roles = footRoles();
  const at = Math.max(0, roles.indexOf(footRole() ?? 'confirm'));
  foot = { phase: wizard.phase, role: roles[(at + step + roles.length) % roles.length]! };
}

/**
 * Arrivée sur les boutons. Étape seule « Boutons du jeu », ou borne neuve : les boutons du jeu
 * (pour une borne neuve, « Vos boutons sont-ils déjà les bons ? »). Borne déjà configurée,
 * assistant complet : les boutons de l'interface d'abord, qui pilotent toute la suite, puis ceux du
 * jeu (16/11/2026).
 */
function startButtons(initial = false): void {
  if (only) return startCapture(GAME_KEYS, initial);
  // Borne neuve : « Vos boutons sont-ils déjà les bons ? », sur les boutons de l'interface.
  if (wizard.buttons === undefined) return startChoice();
  startCapture(INTERFACE_KEYS, initial, true);
}

/**
 * Premier écran d'une borne neuve : les boutons de l'interface en vigueur (ceux des encodeurs :
 * flippers, Start, Exit), « Garder ces touches » ou « Modifier mes boutons », et le délai de 20 s.
 * Jusqu'en 0.1.14-essai.3, cet écran montrait les boutons du jeu : l'interface, qui pilote les
 * menus et toute la suite, ne venait qu'après (16/11/2026).
 */
function startChoice(): void {
  const keys = inForceKeys(INTERFACE_KEYS);
  wizard.phase = 'buttonsChoice';
  wizard.capture = { set: INTERFACE_KEYS, index: 0, keys, answered: new Set(), action: 0, tried: new Set(), deadline: Date.now() + BUTTONS_TIMEOUT_MS };
  startButtonsCountdown();
}

/** Marque de « Relevé : … » des boutons du jeu proposés sur ceux de l'interface (gameFromNavigation). */
const FROM_INTERFACE_LAST = 'interface';

/**
 * Récapitulatif d'un jeu de boutons sur ces touches, sans relevé ni délai : en revenant à une étape
 * (« ◀ Précédent »), ou pour les boutons du jeu proposés après ceux de l'interface. Les touches
 * montrées n'ont pas à être essayées.
 */
function reviewSet(set: KeySet, keys: SetKeys = inForceKeys(set), last?: string): void {
  stopButtonsCountdown();
  wizard.phase = summaryPhase(set);
  // Proposés sur l'interface : les boutons du jeu dont un flipper, Start ou Exit a repris la touche le disent.
  const lost = last === FROM_INTERFACE_LAST ? gameKeysTakenByNavigation(wizard.navigation) : {};
  wizard.capture = { set, index: 0, keys, answered: new Set(set.items.map((b) => b.id)), action: 0, tried: new Set(), ...(last && { last }), lost: lost as Record<string, string> };
}

/**
 * Étape d'avant un jeu de boutons, dans l'assistant complet : les boutons de l'interface avant
 * ceux du jeu ; avant l'interface, sur une borne neuve, « Vos boutons sont-ils déjà les bons ? ».
 * Rien avant la première étape (étape seule, ou interface d'une borne configurée).
 */
function previousStepOf(set: KeySet, advanced = false): 'sound' | 'choice' | 'game' | undefined {
  // Les boutons avancés suivent les boutons du jeu, même en étape seule.
  if (advanced) return 'game';
  if (only) return undefined;
  if (set === GAME_KEYS) return 'sound';
  return wizard.buttons === undefined ? 'choice' : undefined;
}

/** « ◀ Précédent » au récapitulatif, ou au premier bouton du relevé : l'étape d'avant. */
function previousStep(): void {
  const target = previousStepOf(wizard.capture!.set, wizard.capture!.advanced);
  if (target === 'game') leaveAdvanced(wizard.capture!);
  else if (target === 'sound') startSound(true);
  else if (target === 'choice') startChoice();
}

/**
 * Arrivée sur le relevé d'un jeu de boutons : le récapitulatif des touches en vigueur s'il
 * y en a (ou à l'étape seule, où ce sont au pire celles par défaut ; toujours pour
 * l'interface, proposée sur les boutons du jeu), sinon le relevé du premier bouton. Délai
 * de 20 s pour les boutons du jeu de l'assistant complet, pas à l'étape seule où l'on est
 * venu exprès. « Tout modifier » : relevé complet, rien de gardé.
 */
function startCapture(set: KeySet, initial = false, first = false): void {
  const game = set === GAME_KEYS;
  const stepOnly = only?.id === (game ? 'boutons' : 'interface');
  const keep = initial && ((game ? wizard.buttons : wizard.navigation) !== undefined || stepOnly || !game);
  const keys = keep ? inForceKeys(set) : {};
  // Délai : à la première étape des boutons de l'assistant complet (jamais à l'étape seule).
  const timed = initial && (first || (game && !(keep && stepOnly)));
  // Borne neuve : d'abord « Vos boutons sont-ils déjà les bons ? », jamais le relevé d'emblée.
  wizard.phase = keep ? summaryPhase(set) : capturePhase(set);
  wizard.capture = {
    set,
    index: 0,
    keys,
    answered: new Set(keep ? set.items.map((b) => b.id) : []),
    action: 0,
    tried: new Set(),
    // Interface jamais relevée : proposée sur les flippers, Start et Exit du jeu, et dite comme telle.
    ...(keep && !game && !wizard.navigation && { last: DEFAULTS_LAST }),
    ...(timed && { deadline: Date.now() + BUTTONS_TIMEOUT_MS }),
  };
  stopButtonsCountdown();
  if (timed) startButtonsCountdown();
}

/**
 * Le délai de 20 s de la première étape des boutons. Il court même pendant le téléchargement de
 * VPX : suspendu, il figeait l'écran sans explication quand le téléchargement n'aboutissait pas
 * (antivirus, connexion lente). Une borne qui n'a qu'un Pinscape revient au relevé par l'un de ses
 * boutons, dès VPX installé.
 */
function startButtonsCountdown(): void {
  stopButtonsCountdown();
  buttonsCountdown = setInterval(() => {
    const deadline = wizard.capture?.deadline;
    if (!(wizard.phase === 'buttonsChoice' || CAPTURE_PHASES.includes(wizard.phase)) || deadline === undefined) stopButtonsCountdown();
    else if (Date.now() >= deadline) buttonsTimeout();
    else broadcast();
  }, 1000);
}

/**
 * Premier écran, comme tout menu : les flippers et les flèches passent d'un choix à l'autre, sans
 * jamais changer d'écran ; Start ou Entrée lancent le choix sélectionné (« Garder ces touches »
 * d'office). Exit (Échap) ou un bouton de joystick qui n'est aucune de ces touches ouvrent le
 * relevé. Une autre touche ne fait rien, et le délai continue : personne n'est retenu ici.
 */
function handleChoiceKey(code: string): void {
  const capture = wizard.capture!;
  const is = (group: string[]) => group.includes(code);
  if (is(KEYS.previous) || is(KEYS.next)) {
    touched(capture);
    capture.action = is(KEYS.previous) ? 0 : CHOICE_ACTIONS.length - 1;
  } else if (is(KEYS.confirm)) runButtonsAction(CHOICE_ACTIONS[capture.action] ?? 'keep');
  else if (is(KEYS.exit) || joystickReturnsToButtons('buttonsChoice', code, inForce())) runButtonsAction('modify');
}

/** Un bouton de joystick lu après le premier écran : le relevé, puis la suite de l'assistant depuis le lanceur. */
function redoButtonsFromJoystick(): void {
  console.log('Assistant : bouton de joystick sans bouton relevé ; retour au relevé des boutons.'); // i18n-ignore : journal
  restart();
  startCapture(INTERFACE_KEYS);
}

function stopButtonsCountdown(): void {
  if (buttonsCountdown) clearInterval(buttonsCountdown);
  buttonsCountdown = undefined;
}

/** Quelqu'un est là (touche ou clic) : plus de délai. */
function touched(capture: ButtonCapture): void {
  capture.deadline = undefined;
  stopButtonsCountdown();
  capture.refused = undefined;
  capture.taken = undefined;
  capture.notice = undefined;
}

/**
 * Le bouton demandé envoie cette touche, du clavier ou du joystick (recordKey, core).
 * Retour arrière revient au bouton précédent, ou au récapitulatif si l'on refaisait un
 * seul bouton.
 */
function handleButtonKey(input: Input): void {
  const capture = wizard.capture!;
  if (input.isAutoRepeat) return; // bouton maintenu
  touched(capture);
  const code = input.code;
  if (code === PREVIOUS_KEY) return previousButton();
  // Rebond : le contact d'un balancier ou d'un interrupteur se ferme plusieurs fois en un geste.
  if (capture.bounce?.code === code && Date.now() - capture.bounce.at < BOUNCE_MS) return;
  const button = capture.set.items[capture.index]!;
  // Un autre bouton de l'interface relevé seul : les quatre essentiels servent à naviguer, ils ne s'y
  // volent pas. Précédent annule et revient à la liste ; Suivant et Valider disent de presser un autre bouton ;
  // Retour passe le bouton (recordKey).
  if (capture.set === INTERFACE_KEYS && redoingOne(capture) && !button.required) {
    const role = NAVIGATION_ROLES.find((r) => capture.keys[r] === code);
    if (role === 'previous') return previousButton();
    if (role === 'next' || role === 'confirm') {
      capture.refused = t('{name} sert à naviguer : appuie sur un autre bouton pour {button}, ou sur {exit} pour ne pas en avoir.', { name: navigationName(role, code), button: button.label, exit: navigationName('back', capture.keys.back) });
      return;
    }
  }
  // Bouton de l'interface lu aussi en partie (mode nuit) : jamais sur un bouton du jeu, sinon un appui
  // fait les deux (inGameClashes, core). Retour reste accepté : il passe ce bouton facultatif.
  const inGame = capture.set === INTERFACE_KEYS && code !== capture.keys[capture.set.skip] ? refusedInGameKey(button.id, code, wizard.buttons) : undefined;
  if (inGame) {
    capture.refused = inGame;
    console.log(`Assistant : relevé interface, ${button.id} sur ${code} : refusé (bouton du jeu)`); // i18n-ignore : journal
    return;
  }
  const record = recordKey(capture.set, capture.keys, button.id, code);
  capture.refused = record.refused;
  if (!record.refused) capture.taken = record.taken && takenNotice(record.taken, code);
  // Un bouton du jeu sur la touche du mode nuit de l'interface : celui-ci n'y sert plus (retiré à l'enregistrement).
  const lost = capture.set === GAME_KEYS && !record.refused && !record.skipped ? NAVIGATION.find((n) => n.inGame && n.id !== button.id && wizard.navigation?.[n.id] === code) : undefined;
  if (lost) capture.taken = t('{key} était aussi le bouton {button} de l’interface : il n’y sert plus. Relève-le sur un autre bouton aux boutons de l’interface.', { key: keyLabel(code), button: lost.label });
  // Chaque relevé au journal (19/11/2026 : un joueur dont le MagnaSave n'était « pas trouvé » n'avait
  // rien à nous envoyer) ; les essais de bout en bout suivent la même ligne (clavier-reel.test.ts).
  console.log(`Assistant : relevé ${capture.set.kind}, ${button.id} sur ${code} : ${record.refused ? `refusé (${record.refused})` : record.skipped ? 'passé' : record.taken ? `gardé, ${record.taken.id} vidé` : 'gardé'}`); // i18n-ignore : journal
  if (record.refused) return;
  remember(
    capture,
    record.skipped
      ? t('Annulé : {button} : pas de bouton.', { button: button.label })
      : record.taken
        ? t('Annulé : {button} sur {key} ; {taken} retrouve sa touche.', { button: button.label, key: keyLabel(code), taken: record.taken.label })
        : t('Annulé : {button} sur {key}.', { button: button.label, key: keyLabel(code) }),
  );
  // Une autre touche : l'essai de ce bouton est à refaire.
  if (capture.keys[button.id] !== record.keys[button.id]) capture.tried.delete(button.id);
  capture.keys = record.keys;
  capture.last = record.skipped ? t('{button} : pas de bouton', { button: button.label }) : t('{button} : {key}', { button: button.label, key: keyLabel(code) });
  capture.answered.add(button.id);
  // Le bouton qui a perdu sa touche : à essayer de nouveau, redemandé s'il est obligatoire (nextButton),
  // et sa ligne dit qui l'a reprise jusqu'à ce qu'il ait de nouveau la sienne.
  capture.lost = { ...capture.lost };
  delete capture.lost[button.id];
  if (record.taken) {
    capture.tried.delete(record.taken.id);
    if (record.taken.required) capture.answered.delete(record.taken.id);
    capture.lost[record.taken.id] = button.label;
  }
  // Pas après Exit qui passe un bouton : on le presse plusieurs fois de suite, vite.
  capture.bounce = record.skipped ? undefined : { code, at: Date.now() };
  nextButton(capture);
}

/** Garde l'état d'avant un changement du relevé : « Annuler la dernière touche » y revient (undoLast). */
function remember(capture: ButtonCapture, message: string): void {
  const history = (capture.history ??= []);
  history.push({
    message,
    keys: { ...capture.keys },
    answered: [...capture.answered],
    tried: [...capture.tried],
    ...(capture.lost && { lost: { ...capture.lost } }),
    ...(capture.last !== undefined && { last: capture.last }),
    index: capture.index,
    phase: wizard.phase,
    ...(capture.advanced && { advanced: true }),
    action: capture.action,
  });
  if (history.length > UNDO_LIMIT) history.shift();
}

/**
 * « Annuler la dernière touche » : le relevé revient à l'état d'avant le dernier changement, touches rendues
 * à ceux qui les avaient perdues comprises, et l'écran dit ce qui a été défait. Autant de fois qu'il y a eu de
 * changements, sans quitter l'étape ni refaire l'essai des touches déjà essayées.
 */
function undoLast(capture: ButtonCapture): void {
  const step = capture.history?.pop();
  if (!step) {
    capture.notice = t('Rien à annuler.');
    return;
  }
  capture.keys = step.keys;
  capture.answered = new Set(step.answered);
  capture.tried = new Set(step.tried);
  capture.lost = step.lost;
  capture.last = step.last;
  capture.index = step.index;
  capture.action = step.action;
  capture.bounce = undefined;
  wizard.phase = step.phase;
  capture.advanced = step.advanced;
  capture.notice = step.message;
  console.log(`Assistant : relevé ${capture.set.kind} : ${step.message} (${capture.history?.length ?? 0} à annuler encore)`); // i18n-ignore : journal
}

/**
 * Durée pendant laquelle la touche tout juste relevée ne compte plus pour le bouton suivant :
 * les rebonds d'un même contact, et un balancier qui retouche son anneau en oscillant.
 * Elle serait de toute façon refusée (déjà prise) : ignorée sans message.
 */
const BOUNCE_MS = 1000;

/** Bouton suivant sans réponse (après celui-ci, puis depuis le début) ; tous répondus : récapitulatif. */
function nextButton(capture: ButtonCapture): void {
  const items = capture.set.items;
  const redo = redoingOne(capture); // un seul bouton refait : retour au récapitulatif, le curseur sur lui
  // Boutons de l'interface en deux temps : les quatre essentiels (précédent, suivant, valider, retour),
  // puis le récapitulatif, d'où ces quatre boutons relèvent les autres, les corrigent et naviguent.
  if (capture.set === INTERFACE_KEYS && !capture.everything && items.every((b) => !b.required || capture.answered.has(b.id))) {
    if (!items.every((b) => capture.answered.has(b.id))) settleRemaining(capture);
    return enterButtonsSummary(capture, redo);
  }
  const order = [...items.keys()].map((i) => (capture.index + 1 + i) % items.length);
  // Chaque écran ne demande que ses boutons : le premier jamais les avancés, qui ont leur écran ensuite.
  const advanced = Boolean(capture.advanced);
  const next = order.find((i) => Boolean(items[i]!.advanced) === advanced && !capture.answered.has(items[i]!.id));
  if (next === undefined) {
    if (!advanced) for (const b of items) if (b.advanced) capture.answered.add(b.id);
    enterButtonsSummary(capture, redo);
  } else capture.index = next;
}

/** Récapitulatif, curseur sur « Valider » ; les essais des touches inchangées restent acquis. */
function enterButtonsSummary(capture: ButtonCapture, keep = false): void {
  wizard.phase = summaryPhase(capture.set, capture.advanced);
  // Un seul bouton refait (boutons du jeu, avancés ou de l'interface) : le curseur reste sur lui, sinon il faudrait
  // refaire tout le chemin jusqu'au prochain bouton à corriger (1/12/2026). Sinon, il part du début du cercle.
  const order = summaryOrder(capture);
  if (!keep || !order.includes(capture.action)) capture.action = order[0]!;
}

/**
 * Ordre dans lequel les boutons de navigation parcourent le récapitulatif (en cercle), en numéros de choix :
 * 0 à SUMMARY_ACTIONS.length - 1 pour les boutons d'action, puis les lignes de la liste.
 * Boutons du jeu : les boutons d'action, puis la liste. Boutons de l'interface : les autres boutons (le second bloc),
 * puis les boutons d'action ; les quatre essentiels n'y sont pas, ils se refont par « Tout modifier » ou d'un clic,
 * et circuler avec eux ne change jamais leur affectation.
 */
function summaryOrder(capture: ButtonCapture): number[] {
  const set = capture.set;
  const rows = buttonRows(set.items, Boolean(capture.advanced));
  const actions = SUMMARY_ACTIONS.map((_, i) => i);
  const listed = rows.map((_, position) => SUMMARY_ACTIONS.length + position);
  if (set === GAME_KEYS) return [...actions, ...listed];
  const second = listed.filter((_, position) => !set.items[rows[position]!.index]!.required);
  return [...second, ...actions];
}

/** Tous les boutons ont leur réponse : on refait un seul bouton, depuis le récapitulatif. */
function redoingOne(capture: ButtonCapture): boolean {
  if (capture.everything) return false; // « Tout modifier » : le curseur repart du début du récapitulatif
  return shownIndexes(capture).every((i) => capture.answered.has(capture.set.items[i]!.id));
}

/** Refaire ce bouton seul : les autres gardent leur touche, puis retour au récapitulatif. */
function redoButton(capture: ButtonCapture, index: number): void {
  if (!capture.set.items[index]) return;
  capture.index = index;
  // Le curseur reste sur ce bouton : au retour, le récapitulatif le retrouve.
  const position = shownIndexes(capture).indexOf(index);
  if (position >= 0) capture.action = SUMMARY_ACTIONS.length + position;
  wizard.phase = capturePhase(capture.set, capture.advanced);
}

/** Retour arrière ou « Précédent » : le bouton d'avant ; depuis le récapitulatif, le dernier. */
function previousButton(): void {
  const capture = wizard.capture!;
  const summary = isSummaryPhase(wizard.phase);
  if (!summary && redoingOne(capture)) return enterButtonsSummary(capture, true);
  // Au récapitulatif ou au premier bouton : l'étape d'avant, jamais un tour sur place (16/11/2026).
  const shown = shownIndexes(capture);
  const at = shown.indexOf(capture.index);
  if (summary || at <= 0) return previousStep();
  capture.index = shown[at - 1]!;
}

/**
 * Récapitulatif : chaque bouton à essayer du jeu relevé est essayé. Ses boutons précédent
 * et suivant (flippers du jeu) choisissent une action ou un bouton à refaire, valider (Start)
 * lance ce choix, retour (Exit) est seulement essayé. Les touches de l'interface en vigueur,
 * les flèches et Entrée d'un clavier choisissent et lancent aussi, sans compter comme essai.
 */
function handleButtonsSummaryKey(input: Input): void {
  const capture = wizard.capture!;
  if (input.isAutoRepeat) return;
  touched(capture);
  const code = input.code;
  const { keys, set } = capture;
  const rows = shownIndexes(capture);
  const order = summaryOrder(capture);
  const move = (step: number) => {
    const at = Math.max(0, order.indexOf(capture.action));
    capture.action = order[(at + step + order.length) % order.length]!;
  };
  const run = () => {
    if (capture.action < SUMMARY_ACTIONS.length) return runButtonsAction(SUMMARY_ACTIONS[capture.action]!);
    redoButton(capture, rows[capture.action - SUMMARY_ACTIONS.length]!);
  };
  const tried = set.tried.find((id) => keys[id] === code);
  const triedBefore = tried !== undefined && capture.tried.has(tried);
  if (tried) capture.tried.add(tried);
  const own = (role: keyof KeySet['move']) => keys[set.move[role]] === code;
  if (own('previous')) move(-1);
  else if (own('next')) move(1);
  else if (own('confirm')) run();
  else if (own('exit')) {
    // Retour : une première fois, il est seulement essayé (il se coche comme les autres) ; ensuite
    // il recule d'une étape, comme Retour arrière : le bouton qu'on vient d'essayer ne piège pas.
    if (!previousStepOf(set, capture.advanced)) return;
    if (triedBefore) previousButton();
    else capture.notice = t('{exit} fonctionne. Appuie encore dessus pour revenir à l’étape précédente.', { exit: moveName(set, 'exit') });
  } else if (code === PREVIOUS_KEY) previousButton();
  else if (code === 'ArrowLeft' || code === 'ArrowUp' || KEYS.previous.includes(code)) move(-1);
  else if (code === 'ArrowRight' || code === 'ArrowDown' || KEYS.next.includes(code)) move(1);
  else if (KEYS.confirm.includes(code)) run();
}

/** Clic dans l'étape (screen.js) : refaire un bouton, ou une action. */
function handleWizardAction(action: WizardAction): void {
  // Bouton « Quitter sans enregistrer » et réponses à la question, sur chaque écran.
  if (action.type === 'quit') {
    if (wizard.leaving || busy) return;
    if (action.op === 'ask') askQuit();
    else if (action.op === 'yes' && wizard.quit) leaveWithoutSaving();
    else if (action.op === 'no') closeQuit();
    broadcast();
    return;
  }
  if (wizard.quit || wizard.leaving) return;
  if (action.type === 'control') {
    pressControl(action.role);
    return;
  }
  if (action.type === 'skipStep') {
    skipStep();
    return;
  }
  if (action.type === 'arrange') {
    if (wizard.phase !== 'arrange') return;
    afterArrange(arrangeAction(arrangeHost(), wizard.arrange!, action));
    broadcast();
    return;
  }
  if (wizard.phase === 'plunger' && (action.type === 'button' || action.type === 'buttons')) {
    afterPlunger(plungerClick(wizard.plunger!, action.type === 'button' ? { row: action.index } : { action: action.action as PlungerAction }));
    broadcast();
    return;
  }
  if (wizard.phase === 'tilt' && (action.type === 'button' || action.type === 'buttons')) {
    afterTilt(tiltClick(wizard.tiltStep!, action.type === 'button' ? { row: action.index } : { action: action.action as TiltAction }));
    broadcast();
    return;
  }
  if (wizard.phase === 'buttonTest' && (action.type === 'button' || action.type === 'buttons')) {
    afterButtonTest(buttonTestClick(wizard.buttonTest!, action.type === 'button' ? { row: action.index } : { action: action.action as TestAction }, Date.now()));
    broadcast();
    return;
  }
  // Son : un clic sur une réponse vaut Start sur elle.
  if ((wizard.phase === 'sound' || wizard.phase === 'channels') && action.type === 'button') {
    const answer = soundQuestion()?.answers[action.index];
    if (answer && !busy) answerSound(answer.role);
    broadcast();
    return;
  }
  // Écrans sans rôle : de même.
  if (wizard.phase === 'unused' && action.type === 'button') {
    answerUnused(action.index);
    broadcast();
    return;
  }
  const capture = wizard.capture;
  if (!capture || !(wizard.phase === 'buttonsChoice' || CAPTURE_PHASES.includes(wizard.phase))) return;
  touched(capture);
  // Premier écran : un clic sur une ligne la modifie, relevé à partir de ce bouton.
  if (wizard.phase === 'buttonsChoice' && action.type === 'button') runButtonsAction('modify');
  else if (action.type === 'button') redoButton(capture, action.index);
  else runButtonsAction(action.action as ButtonsAction);
  broadcast();
}

function runButtonsAction(action: ButtonsAction): void {
  const capture = wizard.capture!;
  const set = capture.set;
  switch (action) {
    case 'keep':
      // Les touches affichées, comme « Touches par défaut » puis « Valider » : l'assistant continue.
      // Les boutons de l'interface gardés : ceux du jeu proposés sur les mêmes boutons, à valider.
      if (wizard.phase !== 'buttonsChoice') return;
      interfaceFromChoice = true;
      return startScreensFirst();
    case 'modify':
      // Les boutons de l'interface d'abord : ils pilotent toute la suite. Ceux du jeu sont proposés dessus.
      if (wizard.phase !== 'buttonsChoice') return;
      return startCapture(INTERFACE_KEYS);
    case 'previous':
      return previousButton();
    case 'skip':
      if (wizard.phase !== capturePhase(set, capture.advanced)) return;
      return skipButton(capture);
    case 'finish':
      if (wizard.phase !== capturePhase(set, capture.advanced)) return;
      return finishCapture(capture);
    case 'restart': {
      if (capture.advanced) return restartAdvanced(capture);
      // Les boutons avancés ont leur écran : « Tout modifier » ici garde leurs touches.
      const advancedKeys = Object.fromEntries(set.items.filter((b) => b.advanced && capture.keys[b.id]).map((b) => [b.id, capture.keys[b.id]]));
      startCapture(set);
      if (wizard.capture) {
        wizard.capture.keys = { ...wizard.capture.keys, ...advancedKeys };
        wizard.capture.everything = true; // « Tout modifier » : les autres boutons aussi, un à un
      }
      return;
    }
    case 'undo':
      return undoLast(capture);
    case 'defaults':
      remember(capture, capture.advanced ? t('Annulé : aucun bouton avancé.') : t('Annulé : touches par défaut.'));
      // Les touches des encodeurs, ou pour l'interface les flippers, Start et Exit du jeu : connues, elles s'enregistrent sans essai.
      // Boutons avancés : aucune touche d'office, et les boutons du jeu gardent les leurs.
      capture.keys = capture.advanced
        ? Object.fromEntries(Object.entries(capture.keys).filter(([id]) => !set.items.find((b) => b.id === id)?.advanced))
        : set === GAME_KEYS
          ? withAdvancedKeys(capture, buttonKeys(undefined))
          : defaultNavigation(wizard.buttons);
      capture.answered = new Set(set.items.map((b) => b.id));
      capture.last = DEFAULTS_LAST;
      return enterButtonsSummary(capture);
    case 'save': {
      if (!isSummaryPhase(wizard.phase)) return;
      const problems = keyProblems(set, capture.keys);
      // Seules deux touches identiques bloquent : sinon « Valider » suffit, sans essai ni confirmation (1/12/2026).
      if (problems.length) capture.notice = t('Impossible de valider : {problems}.', { problems: problems.join(' ; ') });
      else if (set === GAME_KEYS && !capture.advanced) enterAdvanced(capture);
      else acceptButtons();
    }
  }
}

/** Les boutons avancés de ce relevé, avec leur touche, par-dessus ces touches (sauf celles qu'elles prennent déjà). */
function withAdvancedKeys(capture: ButtonCapture, keys: SetKeys): SetKeys {
  const used = new Set(Object.values(keys));
  const advanced = capture.set.items.filter((b) => b.advanced && capture.keys[b.id] && !used.has(capture.keys[b.id]));
  return { ...keys, ...Object.fromEntries(advanced.map((b) => [b.id, capture.keys[b.id]])) };
}

/**
 * « Valider » aux boutons du jeu : le second écran, les boutons avancés. Même relevé (touches, essais,
 * historique) ; seuls changent les boutons montrés et la phase.
 */
function enterAdvanced(capture: ButtonCapture): void {
  stopButtonsCountdown();
  capture.advanced = true;
  capture.everything = undefined;
  capture.index = shownIndexes(capture)[0] ?? 0;
  capture.notice = capture.refused = capture.taken = undefined;
  wizard.phase = summaryPhase(capture.set, true);
  capture.action = summaryOrder(capture)[0]!;
}

/** « ◀ Précédent » aux boutons avancés : le récapitulatif des boutons du jeu, tel qu'on l'a laissé. */
function leaveAdvanced(capture: ButtonCapture): void {
  capture.advanced = false;
  capture.everything = undefined;
  capture.index = 0;
  capture.notice = capture.refused = capture.taken = undefined;
  wizard.phase = summaryPhase(capture.set);
  capture.action = summaryOrder(capture)[0]!;
}

/** « Tout modifier » aux boutons avancés : seuls eux sont à relever de nouveau, un à un. */
function restartAdvanced(capture: ButtonCapture): void {
  remember(capture, t('Annulé : boutons avancés à refaire.'));
  const keys = { ...capture.keys };
  for (const i of shownIndexes(capture)) {
    const id = capture.set.items[i]!.id;
    delete keys[id];
    capture.answered.delete(id);
    capture.tried.delete(id);
    if (capture.lost) delete capture.lost[id];
  }
  capture.keys = keys;
  capture.last = undefined;
  capture.everything = true;
  capture.index = shownIndexes(capture)[0] ?? 0;
  wizard.phase = capturePhase(capture.set, true);
}

/**
 * « Passer ce bouton », à la souris : comme Exit au relevé d'un bouton facultatif, il reste sans
 * touche. Un bouton obligatoire ne se passe pas : l'écran dit de l'appuyer sur la borne.
 */
function skipButton(capture: ButtonCapture): void {
  const button = capture.set.items[capture.index]!;
  if (button.required) {
    capture.notice = t('{button} est obligatoire : appuie dessus sur la borne.', { button: button.label });
    return;
  }
  console.log(`Assistant : relevé ${capture.set.kind}, ${button.id} : passé à la souris`); // i18n-ignore : journal
  remember(capture, t('Annulé : {button} : pas de bouton.', { button: button.label }));
  const keys = { ...capture.keys };
  delete keys[button.id];
  capture.keys = keys;
  if (capture.lost) delete capture.lost[button.id];
  capture.tried.delete(button.id);
  capture.answered.add(button.id);
  capture.last = t('{button} : pas de bouton', { button: button.label });
  capture.bounce = undefined;
  nextButton(capture);
}

/**
 * « Terminer le relevé », à la souris, une fois les boutons obligatoires relevés : chaque bouton
 * restant garde la touche affichée en retrait dans la liste (celle en vigueur), sauf si un bouton
 * relevé l'a prise ; puis le récapitulatif, où l'on valide. En refaisant un seul bouton : retour
 * au récapitulatif, sans rien changer.
 */
function finishCapture(capture: ButtonCapture): void {
  if (redoingOne(capture)) return enterButtonsSummary(capture, true);
  const set = capture.set;
  const missing = set.items.filter((b) => b.required && !capture.answered.has(b.id));
  if (missing.length) {
    capture.notice = t('Encore à relever sur la borne : {buttons}.', { buttons: missing.map((b) => b.label).join(', ') });
    return;
  }
  remember(capture, t('Annulé : relevé terminé avec les touches actuelles.'));
  console.log(`Assistant : relevé ${set.kind} terminé à la souris`); // i18n-ignore : journal
  settleRemaining(capture);
  capture.last = t('boutons restants avec leur touche actuelle');
  enterButtonsSummary(capture);
}

/**
 * Les boutons sans réponse gardent la touche en vigueur (sauf si un bouton relevé l'a prise) ; ils
 * sont dès lors répondus. Pour l'interface, c'est la suite des quatre essentiels : les autres
 * boutons se relèvent depuis le récapitulatif, avec ces quatre-là (nextButton).
 */
function settleRemaining(capture: ButtonCapture): void {
  const set = capture.set;
  const inForceSet = inForceKeys(set);
  const keys = { ...capture.keys };
  const used = new Set(Object.values(keys).filter(Boolean));
  for (const b of set.items) {
    if (capture.answered.has(b.id)) continue;
    const code = inForceSet[b.id];
    if (code && !used.has(code) && !set.refused(b.id, code)) {
      keys[b.id] = code;
      used.add(code);
    } else delete keys[b.id];
    capture.answered.add(b.id);
  }
  capture.keys = keys;
}

/** Personne n'a touché à rien : les touches actuelles restent (celles des encodeurs sur une nouvelle borne). */
function buttonsTimeout(): void {
  buttonsTimedOut = true;
  stopButtonsCountdown();
  wizard.capture = undefined;
  if (buttonsOnly) {
    continueToTables();
    return;
  }
  startScreensFirst();
  wizard.notice = wizard.buttons
    ? t('Boutons : aucun bouton pressé, touches actuelles gardées.')
    : t('Boutons : aucun bouton pressé, touches par défaut des encodeurs gardées.');
  broadcast();
}

/**
 * « Passer cette étape » (assistant complet, étape facultative) : rien n'est changé à ce que l'étape
 * décide (les réglages enregistrés restent), l'assistant passe à la suivante et dit où la refaire.
 */
function skipStep(): void {
  const step = skippableStepNow();
  if (!step || busy) return;
  console.log(`Assistant : étape passée (${step.id})`); // i18n-ignore : journal
  switch (step.id) {
    case 'lanceur':
      stopPlungerTimer();
      wizard.plunger = undefined;
      startTilt();
      break;
    case 'tilt':
      stopTiltTimer();
      wizard.tiltStep = undefined;
      startSummary();
      break;
    case 'disposition':
      wizard.arrange = undefined;
      wizard.phase = 'summary';
      break;
    default:
      wizard.sound = undefined;
      soundDone();
  }
  wizard.notice = skippedNotice(step);
  broadcast();
}

/**
 * Valider au récapitulatif. Les boutons de l'interface pilotent aussitôt la suite de
 * l'assistant ; après eux, l'assistant complet propose ceux du jeu : sur une borne neuve, sur les
 * mêmes boutons (gameFromNavigation), sinon ceux en vigueur.
 */
function acceptButtons(): void {
  const capture = wizard.capture!;
  // Au journal, ce qui a été validé : de quoi lire ce qu'un joueur a obtenu, bouton par bouton.
  console.log(`Assistant : touches validées (${capture.set.kind}) : ${capture.set.items.map((b) => `${b.id}=${capture.keys[b.id] ?? '-'}`).join(' ')}`); // i18n-ignore : journal
  if (capture.set === GAME_KEYS) wizard.buttons = { ...capture.keys } as CabinetButtons;
  else wizard.navigation = { ...capture.keys } as NavigationButtons;
  KEYS = wizardKeys(inForce());
  wizard.capture = undefined;
  if (only) saveStep();
  else if (capture.set === INTERFACE_KEYS) {
    interfaceFromChoice = false;
    startScreensFirst();
  } else startPlunger();
}

/**
 * Les boutons du jeu, après le son : sur une borne neuve proposés sur ceux de l'interface
 * (gameFromNavigation), sinon ceux en vigueur.
 */
function startGameButtons(): void {
  if (wizard.buttons) reviewSet(GAME_KEYS);
  else reviewSet(GAME_KEYS, gameFromNavigation(wizard.navigation), FROM_INTERFACE_LAST);
}

/** Fin de l'étape « Son » : seule, son récapitulatif ; dans l'assistant complet, les boutons du jeu. */
function soundFinish(): void {
  if (only) wizard.phase = 'summary';
  else startGameButtons();
}

/** Le fronton et le plateau sont deux sorties : le joueur peut dire laquelle prendre pour les jeux sans choix de sortie. */
function gameOutputChoosable(roles: Partial<Record<AudioRole, string>>): boolean {
  return Boolean(roles.playfield && roles.backglass && roles.playfield.toLowerCase() !== roles.backglass.toLowerCase());
}

/** Fin des réponses de l'étape « Son » : la question « Son des jeux sans choix de sortie », si elle a un sens, puis la suite. */
function soundDone(): void {
  const sound = wizard.sound;
  if (sound && gameOutputChoosable(sound.roles)) {
    sound.gameOutputAsk = true;
    sound.choice = undefined;
    wizard.phase = 'channels';
    return;
  }
  soundFinish();
}

/** Retour au dernier écran des boutons du jeu, les boutons avancés : l'étape d'avant le lanceur. */
function backToGameButtons(): void {
  reviewSet(GAME_KEYS, inForceKeys(GAME_KEYS), wizard.buttons ? undefined : DEFAULTS_LAST);
  enterAdvanced(wizard.capture!);
}

/**
 * Retour du premier écran de l'orientation : les boutons de l'interface, d'où l'on vient (la question
 * « Vos boutons sont-ils déjà les bons ? » si on les a gardés, leur récapitulatif si on les a relevés).
 */
function backToButtons(): void {
  if (interfaceFromChoice) startChoice();
  else reviewSet(INTERFACE_KEYS, inForceKeys(INTERFACE_KEYS), wizard.navigation ? undefined : DEFAULTS_LAST);
}

/** Retour de l'étape « Son » : la disposition des écrans, juste avant. */
function backToArrange(): void {
  wizard.sound = undefined;
  startArrangeStep();
}

// ---------------------------------------------------------------------------
// Étape « Lanceur » (plunger-step.ts)

/** Écart entre deux lectures des axes : une trentaine par seconde, assez pour voir un tir. */
const PLUNGER_TICK_MS = 30;

/**
 * Arrivée sur l'étape. Dans l'assistant complet, une borne sans aucun joystick à axes ni
 * réglage connu n'a rien à régler : on passe au tilt, sans rien écrire.
 */
function startPlunger(back = false): void {
  const step = startPlungerStep(wizard.analog, readTextIfExists(activeVpxIni(loc)));
  step.readings = joystickAxes();
  if (!only && !step.initial && step.readings.length === 0) {
    // `back` : on y revient depuis l'étape d'après ; rien à régler, on remonte d'un cran de plus.
    if (back) backToGameButtons();
    else {
      startTilt();
      wizard.notice = t('Lanceur : aucun joystick à axes branché, rien à régler.');
    }
    return;
  }
  wizard.plunger = step;
  wizard.phase = 'plunger';
  stopPlungerTimer();
  // La position du lanceur est relevée à chaque sondage des joysticks (10 ms) ; l'écran, lui,
  // n'est rafraîchi que toutes les 30 ms.
  let sampledChange = false;
  stopPlungerPoll = onJoystickPoll(() => {
    if (wizard.phase === 'plunger' && wizard.plunger && plungerSample(wizard.plunger, joystickAxes(), Date.now())) sampledChange = true;
  });
  plungerTimer = setInterval(() => {
    if (wizard.phase !== 'plunger' || !wizard.plunger) return stopPlungerTimer();
    const changed = plungerTick(wizard.plunger, joystickAxes(), Date.now()) || sampledChange;
    sampledChange = false;
    if (changed) broadcast();
  }, PLUNGER_TICK_MS);
}

function stopPlungerTimer(): void {
  if (plungerTimer) clearInterval(plungerTimer);
  plungerTimer = undefined;
  stopPlungerPoll?.();
  stopPlungerPoll = undefined;
}

/**
 * Enregistrer (le réglage de l'étape) ou « Pas de lanceur analogique » : plus de lanceur, mais
 * l'accéléromètre reste (lanceur à bouton et accéléromètre sur un KL25Z).
 */
function afterPlunger(outcome: PlungerOutcome): void {
  if (outcome !== 'save' && outcome !== 'none') return;
  wizard.analog = outcome === 'save' ? structuredClone(wizard.plunger!.analog) : withoutPlunger(wizard.plunger!.analog);
  wizard.plunger = undefined;
  stopPlungerTimer();
  if (only) saveStep();
  else startTilt();
}

/** Étape « Lanceur » : même écran partout, comme les boutons ; droit sur l'ancien playfield. */
function plungerViewFor(index: number, base: Record<string, unknown>) {
  const view = plungerView(wizard.plunger!, only ? t('Enregistrer') : t('Continuer'), navNames());
  return {
    ...base,
    rotation: viewRotation(index),
    highlight: true,
    ...view,
    details: [explainOf('lanceur'), view.details].filter(Boolean).join(' '),
    notice: view.notice ?? base.notice,
    // Revenir aux boutons du jeu, comme Retour arrière (assistant complet seulement).
    actions: [...controls([!only && { role: 'back', label: t('Revenir') }]), ...view.actions],
  };
}

// ---------------------------------------------------------------------------
// Étape « Tilt » (tilt-step.ts)

/** Écart entre deux lectures de l'accéléromètre : celui du sondage des joysticks. */
const TILT_TICK_MS = 10;
/** Au plus une mise à jour des écrans par ce délai : le balancier bouge à chaque lecture. */
const TILT_BROADCAST_MS = 33;

/**
 * Arrivée sur l'étape. Dans l'assistant complet, une borne sans accéléromètre, sans balancier
 * relevé ni tilt enregistré n'a rien à régler : on passe au récapitulatif, VPX garde son balancier simulé.
 */
function startTilt(back = false): void {
  if (!only && !wizard.tilt && !wizard.analog?.nudge && !hasBob(wizard.buttons) && !(proposedNudge(joystickAxes()) && !wizard.analog?.nudgeOff)) {
    if (back) startPlunger(true);
    else startSummary();
    return;
  }
  wizard.notice = undefined;
  const step = startTiltStep(wizard.tilt, readTextIfExists(activeVpxIni(loc)), wizard.buttons, wizard.analog);
  step.readings = joystickAxes();
  wizard.tiltStep = step;
  wizard.phase = 'tilt';
  stopTiltTimer();
  let sent = 0;
  let pending = false;
  tiltTimer = setInterval(() => {
    if (wizard.phase !== 'tilt' || !wizard.tiltStep) return stopTiltTimer();
    const now = Date.now();
    pending = tiltTick(wizard.tiltStep, joystickAxes(), now) || pending;
    if (pending && now - sent >= TILT_BROADCAST_MS) {
      pending = false;
      sent = now;
      broadcast();
    }
  }, TILT_TICK_MS);
}

function stopTiltTimer(): void {
  if (tiltTimer) clearInterval(tiltTimer);
  tiltTimer = undefined;
}

/** Enregistrer (ou Continuer) : le tilt de l'étape. */
function afterTilt(outcome: TiltOutcome): void {
  if (outcome !== 'save') return;
  wizard.tilt = structuredClone(wizard.tiltStep!.tilt);
  // La force des secousses va avec l'accéléromètre (Mapping.Nudge0.X et .Y).
  wizard.analog = analogWithGain(wizard.tiltStep!, wizard.analog);
  wizard.tiltStep = undefined;
  stopTiltTimer();
  if (only) saveStep();
  else startSummary();
}

/** Étape « Tilt » : même écran partout, comme le lanceur ; droit sur l'ancien playfield. */
function tiltViewFor(index: number, base: Record<string, unknown>) {
  const view = tiltView(wizard.tiltStep!, only ? t('Enregistrer') : t('Continuer'), navNames());
  return {
    ...base,
    rotation: viewRotation(index),
    highlight: true,
    ...view,
    details: [explainOf('tilt'), view.details].filter(Boolean).join(' '),
    notice: view.notice ?? base.notice,
    // Revenir au lanceur, comme Retour arrière (assistant complet seulement).
    actions: [...controls([!only && { role: 'back', label: t('Revenir') }]), ...(view.actions ?? [])],
  };
}

// ---------------------------------------------------------------------------
// Étape « Essai et noms des boutons » (button-test.ts) : une option à part, jamais dans
// l'assistant complet (demande du 28/11/2026). Les noms ne changent rien à VPinballX.ini.

/** Relit le maintien du bouton tenu : sa jauge avance, puis son menu s'ouvre (ou Start enregistre, Exit quitte). */
const BUTTON_TEST_TICK_MS = 100;

function startButtonTest(): void {
  stopButtonTestTimer();
  joystickAxes(); // ouvre la lecture des joysticks si elle ne l'est pas encore
  const joysticks = joystickStatus();
  wizard.buttonTest = startButtonTestStep(previous?.buttonNames, joysticks.state === 'ready' ? joysticks.devices : [], wizard.buttons, wizard.navigation);
  wizard.phase = 'buttonTest';
  buttonTestTimer = setInterval(() => {
    const step = wizard.buttonTest;
    if (wizard.phase !== 'buttonTest' || !step) return stopButtonTestTimer();
    if (wizard.quit || wizard.leaving) return;
    const tick = buttonTestTick(step, Date.now());
    if (tick === 'none') return;
    if (tick !== 'changed') afterButtonTest(tick);
    broadcast();
  }, BUTTON_TEST_TICK_MS);
}

function stopButtonTestTimer(): void {
  if (buttonTestTimer) clearInterval(buttonTestTimer);
  buttonTestTimer = undefined;
}

/** Enregistrer : les noms donnés, sans toucher au reste du modèle ni à VPinballX.ini. */
function afterButtonTest(outcome: TestOutcome): void {
  if (outcome === 'stay') return;
  stopButtonTestTimer();
  // Exit maintenu 4 s : un geste voulu, sans question (« quitter sans enregistrer », demande du 29/11/2026).
  if (outcome === 'quit') leaveWithoutSaving();
  else saveStep();
}

/** Étape « Essai et noms des boutons » : même écran partout, droit sur l'ancien playfield. */
function buttonTestViewFor(index: number, base: Record<string, unknown>) {
  const view = buttonTestView(wizard.buttonTest!, t('Enregistrer'), navNames());
  return {
    ...base,
    rotation: viewRotation(index),
    highlight: true,
    ...view,
  };
}

/**
 * Étape refaite seule : le modèle garde tout le reste (stepCabinet, core), et
 * VPinballX.ini ne reprend la main que sur les clés de l'étape ; les autres clés
 * changées à la main restent en attente. Les boutons de l'interface n'ont aucune clé.
 */
function saveStep(): void {
  const step = only!;
  // Écrans et rôles : le bord des flippers et la diagonale, s'ils ont été redemandés.
  const extra: CabinetField[] = isOnly('ecrans') && wizard.layoutAsked ? ['playfield'] : [];
  // Boutons du jeu seuls : le mode nuit de l'interface posé sur l'un d'eux en est retiré (inGameClashes, core).
  if (buttonsOnly && inGameClashes(previous!.navigation, wizard.buttons).length > 0) extra.push('navigation');
  const cabinet = stepCabinet(previous!, stepBuilt(), step, extra);
  saveCabinet(loc.dataDir, cabinet);
  previous = cabinet;
  wizard.phase = 'done';
  if (interfaceOnly) {
    wizard.result = { lines: [t('VPinballX.ini inchangé : VPX ne lit pas les boutons de l’interface.')], findings: [], iniPath: cabinet.vpx.iniPath };
    return;
  }
  if (isOnly('essai')) {
    wizard.result = { lines: [t('VPinballX.ini inchangé : les noms ne servent qu’aux textes de Cyber Pinball.')], findings: [], iniPath: cabinet.vpx.iniPath };
    return;
  }
  // Seulement les clés de l'étape, reprises en main même changées à la main ; les autres restent telles quelles.
  const { plan, report } = syncVpxIni(loc.dataDir, cabinet.vpx.iniPath, cabinet, displays, profile, step.owns, cabinet.audio ? audio : undefined, step.owns);
  wizard.result = {
    lines: summarizeChanges(plan.changes, buttonsOnly || isOnly('lanceur')),
    findings: [
      ...(isOnly('son') ? channelNotices() : []),
      // Boutons seuls : le constat des actions de VPX privées de leur touche, reconnu à ces actions (pas à son texte).
      ...plan.findings.filter((f) => f.severity !== 'info' || (buttonsOnly && isSilencedFinding(f, plan.silenced))),
    ],
    iniPath: cabinet.vpx.iniPath,
    backup: report?.backup,
  };
}

/**
 * Constat de la synchronisation qui nomme les actions de VPX privées de leur touche
 * (« Touches de VPX reprises par les boutons de la borne : … ») : il cite chacune d'elles,
 * sous le même libellé, dans la langue de l'interface. Rien ne dépend de son texte.
 */
function isSilencedFinding(f: SyncFinding, silenced: readonly { label: string }[]): boolean {
  return silenced.length > 0 && silenced.every((s) => f.message.includes(s.label));
}

/**
 * Ce que l'étape seule a décidé, dans un modèle complet : stepCabinet n'en garde que
 * ses champs. Le fichier est celui de la configuration active, dans le dossier de cet
 * emplacement (celui du bac à sable avec CYBERPINBALL_HOME).
 */
function stepBuilt(): Cabinet {
  const stamp = { vpx: { iniPath: activeVpxIni(loc) }, updatedAt: new Date().toISOString() };
  if (buttonsOnly) return { ...previous!, buttons: wizard.buttons, ...(previous!.navigation && { navigation: withoutInGameClashes(previous!.navigation, wizard.buttons) }), ...stamp };
  if (interfaceOnly) return { ...previous!, navigation: wizard.navigation && withoutInGameClashes(wizard.navigation, wizard.buttons), ...stamp };
  if (isOnly('lanceur')) return { ...previous!, analog: wizard.analog, ...stamp };
  if (isOnly('tilt')) return { ...previous!, tilt: wizard.tilt, analog: wizard.analog, ...stamp };
  if (isOnly('essai')) return { ...previous!, buttonNames: namesToSave(wizard.buttonTest!), ...stamp };
  if (arrangeOnly) return arrangeCabinet();
  return buildCabinet();
}

/** Actions de VPX qui perdraient leur touche, d'après le VPinballX.ini actuel. */
function silencedPreview(keys: CabinetButtons): string[] {
  const iniPath = activeVpxIni(loc);
  const plan = vpxInputSettings(keys, IniDocument.parse(readTextIfExists(iniPath)), loadOwnedMemory(loc.dataDir, iniPath));
  return plan.silenced.map((s) => `${s.label} (${keyLabel(keys[s.button])})`);
}

/** Lignes des boutons dans le récapitulatif de l'assistant complet : le jeu, puis l'interface. */
function buttonsSummary(): string[] {
  const keys = buttonKeys(wizard.buttons);
  const main = MAIN_GAME_BUTTONS.map((id) => keyLabel(keys[id])).join(', ');
  const optional = BUTTONS.filter((b) => !b.required && keys[b.id]).length;
  const nav = navigationButtons(inForce());
  return [
    wizard.buttons
      ? tn(optional, 'Boutons relevés : flippers, Start, Exit sur {main} ; {n} bouton facultatif', 'Boutons relevés : flippers, Start, Exit sur {main} ; {n} boutons facultatifs', { main })
      : t('Boutons : touches par défaut des encodeurs ({main}…), [Input] de VPX inchangé', { main }),
    t('Interface : précédent, suivant, valider, retour sur {keys}', { keys: INTERFACE_KEYS.tried.map((id) => keyLabel(nav[id as NavigationId])).join(', ') }),
  ];
}

/** Lignes « bouton : touche » de l'écran final ; les boutons absents de la borne sur une seule ligne. */
function buttonLines(set: KeySet, all: SetKeys): string[] {
  const missing = set.items.filter((b) => !all[b.id]).map((b) => b.label);
  return [
    ...set.items.filter((b) => all[b.id]).map((b) => t('{button} : {key}', { button: b.label, key: keyLabel(all[b.id]) })),
    ...(missing.length ? [t('Pas de bouton : {buttons}', { buttons: missing.join(', ') })] : []),
  ];
}

/** Écran qui était le playfield : la question s'y affiche droite pour le joueur. */
function previousPlayfieldIndex(): number {
  const fp = previous?.roles.playfield;
  return displays.findIndex((d) => fp && fingerprintOf(d).key === fp);
}

/**
 * Rotation dessinée sur l'écran n° index, pour toutes les étapes après l'orientation : l'écran du
 * playfield désigné dans cette session et le bord choisi (premier lancement, sans modèle enregistré),
 * à défaut ceux du modèle enregistré (une étape seule). Jamais le modèle enregistré seul : il est vide
 * au premier lancement, et l'étape s'affichait alors en paysage (assistant-orientation-suivie.test.ts).
 */
function viewRotation(index: number): Rotation {
  return playfieldViewRotation(
    index,
    { playfieldIndex: wizard.assignments.playfield, edge: wizard.flipperEdge },
    { playfieldIndex: previousPlayfieldIndex(), edge: previousEdge() },
  );
}

const ACTION_LABELS: Record<ButtonsAction, string> = {
  get save() { return t('Valider'); },
  get previous() { return t('◀ Précédent'); },
  get skip() { return t('Passer ce bouton'); },
  get finish() { return t('Terminer le relevé'); },
  get defaults() { return t('Touches par défaut'); },
  get restart() { return t('Tout modifier'); },
  get undo() { return t('Annuler la dernière touche'); },
  get keep() { return t('Garder ces touches'); },
  get modify() { return t('Modifier mes boutons'); },
};

/**
 * Relevé d'un jeu de boutons : même écran partout, on ne sait pas encore lequel le joueur
 * regarde. La liste de tous les boutons du jeu relevé et les actions sont cliquables.
 */
function buttonsView(index: number, base: Record<string, unknown>) {
  const capture = wizard.capture!;
  const set = capture.set;
  const game = set === GAME_KEYS;
  const summary = isSummaryPhase(wizard.phase);
  const rotation = viewRotation(index);
  // Pas encore relevé : la touche en vigueur, en retrait.
  const inForceSet = inForceKeys(set);
  // Touche en vigueur d'un bouton, si un autre bouton du relevé ne l'a pas reprise (recordKey, `taken`).
  const holderOf = (id: string) => set.items.find((o) => o.id !== id && inForceSet[id] && capture.keys[o.id] === inForceSet[id]);
  // Un écran, ses boutons : les boutons du jeu, ou au second écran les seuls boutons avancés.
  const advanced = Boolean(capture.advanced);
  const rows = buttonRows(set.items, advanced);
  const list = rows.map((row, position) => {
    const i = row.index;
    const b = set.items[i]!;
    const code = capture.keys[b.id];
    const answered = capture.answered.has(b.id);
    // Sans touche parce qu'un autre bouton l'a reprise (relevé, ou touche en vigueur pas encore
    // relevée) : la ligne dit lequel, en orange, jamais une ligne vide.
    const lostTo = code ? undefined : (capture.lost?.[b.id] ?? (answered ? undefined : holderOf(b.id)?.label));
    const state = !summary && i === capture.index ? 'current' : answered ? 'done' : 'todo';
    return {
      label: b.label,
      key: code
        ? keyLabel(code)
        : lostTo
          ? t('reprise par {button}', { button: lostTo })
          : answered
            ? t('aucun')
            : inForceSet[b.id]
              ? keyLabel(inForceSet[b.id])
              : b.required
                ? t('à relever')
                : t('facultatif'),
      state: lostTo ? `${state} lost` : state,
      selected: summary && capture.action === SUMMARY_ACTIONS.length + position,
      tried: summary && game && capture.tried.has(b.id),
      act: { type: 'button', index: i },
    };
  });
  // Boutons de l'interface : les quatre essentiels à part, comme une première étape, puis les autres (intertitres, jamais cliquables).
  // Un seul bloc est actif, l'autre est grisé : celui du bouton relevé, ou de la ligne choisie au récapitulatif
  // (les boutons d'action du pied d'écran : le second bloc, une fois les quatre essentiels faits).
  const isEssential = (position: number) => {
    const row = rows[position];
    return row !== undefined && set.items[row.index]!.required === true;
  };
  const essentialActive = summary ? isEssential(capture.action - SUMMARY_ACTIONS.length) : Boolean(set.items[capture.index]?.required);
  const shown: Record<string, unknown>[] = game ? [...list] : list.map((entry, position) => (isEssential(position) === essentialActive ? entry : { ...entry, state: `${entry.state} dim` }));
  if (!game) {
    const firstOptional = rows.findIndex((row) => !set.items[row.index]!.required);
    const heading = (label: string, dim: boolean) => ({ heading: true, label, key: '', state: 'group', dim });
    shown.splice(firstOptional < 0 ? shown.length : firstOptional, 0, heading(t('Les autres boutons'), essentialActive));
    shown.unshift(heading(t('Les quatre boutons essentiels'), !essentialActive));
  }
  // « Valider » n'est grisé que par deux touches identiques (sa raison dessous) ; aucun essai n'est demandé.
  const problems = summary ? keyProblems(set, capture.keys) : [];
  const saveReason = problems.length ? t('Impossible : {problems}', { problems: problems.join(' ; ') }) : undefined;
  // Une étape avant celle-ci (« ◀ Précédent » y revient), ou un bouton avant dans le relevé.
  const hasPrevious = (!summary && (capture.index !== shownIndexes(capture)[0] || redoingOne(capture))) || previousStepOf(set, advanced) !== undefined;
  // Le nom de l'étape, sur chacun de ses écrans : relevé comme récapitulatif (16/11/2026).
  const stepTitle = game ? (advanced ? t('Boutons avancés') : t('Boutons du jeu')) : t('Boutons de l’interface');
  // « Valider » enregistre au dernier écran : aux boutons avancés, seuls ou après ceux du jeu.
  const saveLabel = only && (advanced || !game) ? t('Enregistrer') : t('Valider');
  const asked = summary ? undefined : set.items[capture.index];
  // « Terminer le relevé » : une fois les boutons obligatoires relevés (toujours en refaisant un seul bouton).
  const finishReason = !summary && set.items.some((b) => b.required && !capture.answered.has(b.id)) ? t('Après les boutons obligatoires') : undefined;
  const actions = (summary ? SUMMARY_ACTIONS : CAPTURE_ACTIONS).map((id, i) => ({
    id,
    label: id === 'save' ? saveLabel : id === 'defaults' && game ? (advanced ? t('Aucun bouton avancé') : t('Touches par défaut des encodeurs')) : ACTION_LABELS[id],
    selected: summary && i === capture.action,
    ...(id === 'save' && saveReason && { disabled: true, reason: saveReason }),
    // « ◀ Précédent » sans étape avant (première étape, étape seule) : grisé, avec sa raison.
    ...(id === 'previous' && !hasPrevious && { disabled: true, reason: t('Première étape') }),
    // Indisponibles : grisés, avec leur raison, jamais cachés.
    ...(id === 'skip' && asked?.required && { disabled: true, reason: t('Bouton obligatoire') }),
    ...(id === 'finish' && finishReason && { disabled: true, reason: finishReason }),
    ...(id === 'undo' && !capture.history?.length && { disabled: true, reason: t('Rien à annuler') }),
  }));
  // Compte à rebours toujours visible : une barre, et la phrase qui dit ce qui se passera à la fin.
  const countdown = capture.deadline === undefined ? undefined : Math.max(0, capture.deadline - Date.now()) / BUTTONS_TIMEOUT_MS;
  // Tuiles sans défilement et ligne « Nom : appuie sur le bouton » (screen.css) : relevés du jeu et de l'interface.
  const tiled = wizard.phase !== 'buttonsChoice';
  const common = { ...base, rotation, highlight: true, name: '', details: '', buttons: shown, actions, countdown, tiles: tiled, askLine: tiled };
  const keyOf = (role: keyof KeySet['move']) => moveName(set, role, capture.keys[set.move[role]]);

  if (wizard.phase === 'buttonsChoice') return choiceView(common, inForceSet);

  if (summary) {
    const keys = capture.keys;
    const silenced = game ? silencedPreview(keys as CabinetButtons) : [];
    const seconds = capture.deadline === undefined ? undefined : Math.max(0, Math.ceil((capture.deadline - Date.now()) / 1000));
    const choose = { left: keyOf('previous'), right: keyOf('next'), start: keyOf('confirm'), exit: keyOf('exit') };
    const view = {
      ...common,
      // Le nom de l'étape est dans la frise du haut.
      prompt: stepTitle,
      details: !game
        ? ''
        : silenced.length
          ? t('Perdent leur touche dans VPX : {actions}', { actions: silenced.join(', ') })
          : t('Les autres touches de VPX ne changent pas.'),
      notice: capture.notice ?? capture.taken ?? (keyProblems(set, keys).join(' ; ') || (seconds === undefined ? undefined : t('Sans réponse dans {n} s : touches actuelles gardées.', { n: seconds }))),
      // La liste coche ✓ les boutons pressés sur la borne : une information, jamais une condition.
      step: !game
        ? ''
        : advanced
          ? t('Boutons facultatifs : ceux que ta borne n’a pas restent sans touche. Choisis un bouton pour lui en donner une.')
          : t('{last} · choisis un bouton pour lui donner une autre touche.', {
            last:
              capture.last === FROM_INTERFACE_LAST
                ? t('Mêmes boutons que précédent, suivant, valider et retour de l’interface')
                : capture.last === DEFAULTS_LAST
                ? game
                  ? t('Touches par défaut des encodeurs')
                  : t('Mêmes boutons que flippers, Start et Exit du jeu')
                : capture.last
                  ? t('Relevé : {last}', { last: lastLabel(set, capture.last) })
                  : t('Touches actuelles'),
          }),
      hint: '',
      guide: [
        {
          label: t('Choisir'),
          text: t('{left} / {right} ou flèches, puis {start} ou Entrée ; ou un clic', choose),
        },
        { label: t('Revenir'), text: previousStepOf(set, advanced) ? t('{exit}, Retour arrière ou « ◀ Précédent » : étape précédente', choose) : t('rien avant cette étape') },
        {
          label: t('Finir'),
          text: t('« {save} »', { save: saveLabel }),
        },
        {
          label: t('Corriger'),
          text: game
            ? t('un bouton de la liste pour le refaire, ou « Tout modifier »')
            : t('choisis un bouton de la liste avec {left} / {right}, puis {start} pour le relever ; ou « Tout modifier »', choose),
        },
        { label: t('Défaire'), text: t('« Annuler la dernière touche » : choisis-la avec {left} / {right} puis {start} ; la touche d’avant revient, autant de fois qu’il faut', choose) },
      ],
    };
    if (game) return view;
    // Boutons de l'interface : le récapitulatif n'a qu'une ligne, les quatre boutons essentiels (relevés à l'étape d'avant) le pilotent.
    const move = { previous: choose.left, next: choose.right, confirm: choose.start, exit: choose.exit };
    return { ...view, details: '', guide: [{ label: '', text: t('{previous} / {next} : choisir · {confirm} : valider · {exit} : revenir', move) }] };
  }

  const button = set.items[capture.index]!;
  const required = set.items.filter((b) => b.required).length;
  const current = inForceSet[button.id];
  const recorded = game ? wizard.buttons : wizard.navigation;
  const seconds = capture.deadline === undefined ? undefined : Math.max(0, Math.ceil((capture.deadline - Date.now()) / 1000));
  const back = redoingOne(capture) ? t('annuler') : capture.index !== shownIndexes(capture)[0] ? t('bouton précédent') : previousStepOf(set, advanced) ? t('étape précédente') : t('rien avant');
  return {
    ...common,
    prompt: ('prompt' in button && button.prompt) || t('Appuie sur le bouton'),
    // Le nom, et la consigne à côté (« Lanceur : appuie sur le bouton »).
    measure: t('{button} :', { button: button.label }),
    // Le nom de l'étape et « Bouton 1 sur 4 » : dans la frise du haut (progressCount).
    name: '',
    details: [
      ...('how' in button && button.how ? [button.how] : []),
      holderOf(button.id)
        ? t('{key} est maintenant le bouton {button}', { key: keyLabel(current), button: holderOf(button.id)!.label })
        : recorded
          ? t('Touche actuelle : {key}', { key: current ? keyLabel(current) : t('aucune') })
          : t('Touche par défaut : {key}', { key: current ? keyLabel(current) : t('aucune') }),
      joystickLine(),
    ].join(' · '),
    notice:
      capture.notice ??
      capture.refused ??
      capture.taken ??
      (seconds === undefined
        ? undefined
        : wizard.buttons
          ? t('Sans réponse dans {n} s : touches actuelles gardées.', { n: seconds })
          : t('Sans réponse dans {n} s : touches par défaut des encodeurs gardées (Maj, 1, Échap…).', { n: seconds })),
    // Une touche reprise : le message le dit déjà, la ligne du relevé laisse sa place.
    // Boutons de l'interface : la liste dit déjà ce qui est relevé, et un seul niveau d'aide suffit (guide).
    step: capture.taken || !game
      ? ''
      : capture.last
      ? t('Relevé : {last}', { last: lastLabel(set, capture.last) })
      : t('Chaque bouton une seule fois : ce que VPX recevra pendant une partie.'),
    // À chaque bouton, en clair (19/11/2026, un joueur ne savait pas quel bouton le faisait
    // avancer) : comment passer un bouton qu'on n'a pas, revenir, finir l'étape, corriger.
    hint: '',
    guide: game ? captureGuide(capture, button, keyOf('exit'), back) : interfaceGuide(button, keyOf('exit')),
  };
}

/**
 * Boutons de l'interface : une seule ligne d'aide sous les commandes (les commandes disent déjà revenir,
 * terminer et corriger) : comment passer un bouton qu'on n'a pas, et revenir au bouton d'avant.
 */
function interfaceGuide(button: KeySet['items'][number], exit: string): { label: string; text: string }[] {
  return [
    {
      label: '',
      text: button.required
        ? t('Appuie sur le bouton de la borne · Retour arrière : bouton précédent')
        : t('Pas de bouton pour ce rôle : {exit} ou « Passer ce bouton » · Retour arrière : bouton précédent', { exit }),
    },
  ];
}

/**
 * Consignes du relevé d'un bouton, une par geste : passer ce bouton, revenir, finir l'étape,
 * corriger une erreur. Chacune dit le bouton de la borne et le bouton de l'écran qui la font.
 */
function captureGuide(capture: ButtonCapture, button: KeySet['items'][number], exit: string, back: string): { label: string; text: string }[] {
  const requiredLeft = capture.set.items.some((b) => b.required && !capture.answered.has(b.id));
  return [
    {
      label: t('Passer'),
      text: button.required
        ? t('impossible, bouton obligatoire : appuie dessus sur la borne')
        : t('pas ce bouton sur la borne : {exit} ou « Passer ce bouton »', { exit }),
    },
    { label: t('Revenir'), text: t('Retour arrière ou « ◀ Précédent » : {back}', { back }) },    {
      label: t('Finir'),
      text: redoingOne(capture)
        ? t('« Terminer le relevé » : retour au récapitulatif')
        : requiredLeft
          ? t('« Terminer le relevé » dès les boutons obligatoires relevés, puis « Valider »')
          : t('« Terminer le relevé » : les autres boutons gardent leur touche, puis « Valider »'),
    },
    { label: t('Corriger'), text: t('clic sur un bouton de la liste') },
  ];
}

/**
 * Premier écran d'une borne neuve : les touches en vigueur (celles des encodeurs), « Garder ces
 * touches » choisi d'office, « Modifier mes boutons ». Les appuis choisissent, aucun n'est relevé.
 */
function choiceView(common: Record<string, unknown>, inForceSet: SetKeys) {
  const capture = wizard.capture!;
  const seconds = capture.deadline === undefined ? undefined : Math.max(0, Math.ceil((capture.deadline - Date.now()) / 1000));
  const offer = joystickOffer();
  return {
    ...common,
    prompt: t('Tes boutons sont-ils déjà les bons ?'),
    // Le nom de l'étape est dans la frise du haut (wizard-progress.ts).
    name: '',
    details: t('Ceux qui font circuler dans le front-end et dans l’assistant. Touches par défaut des encodeurs : la plupart des bornes les envoient déjà.') + ' ' + requiredNotice('interface'),
    buttons: capture.set.items.filter((b) => !b.advanced).map((b) => ({ label: b.label, key: inForceSet[b.id] ? keyLabel(inForceSet[b.id]) : b.required ? t('aucune') : t('facultatif'), state: 'done' })),
    actions: CHOICE_ACTIONS.map((id, i) => ({ id, label: ACTION_LABELS[id], selected: i === capture.action })),
    notice: seconds === undefined ? undefined : t('Sans réponse dans {n} s : ces touches sont gardées, l’assistant passe aux écrans.', { n: seconds }),
    // VPX en cours d'installation : le clavier marche tout de suite, les joysticks seront lus à la fin.
    step: vpxPrep.state === 'installing' ? joystickLine() : (offer ?? t('Sur cet écran, les boutons choisissent : rien n’est relevé.')),
    hint: t('{previous} / {next} ou flèches : choisir · {confirm} ou Entrée : valider · {exit} : modifier mes boutons · Clic : l’un ou l’autre', navNames()),
  };
}

/**
 * VPX installé par l'assistant, un joystick lu, aucun bouton de la borne n'en étant un : l'un de
 * ses boutons ramène au relevé (joystickReturnsToButtons). Dit à chaque étape où il le fait.
 */
function joystickOffer(): string | undefined {
  if (only || vpxPrep.state !== 'ready' || !JOYSTICK_RETURN_PHASES.includes(wizard.phase)) return undefined;
  const status = joystickStatus();
  if (status.state !== 'ready' || !status.devices.length) return undefined;
  if (!joystickReturnsToButtons(wizard.phase, 'SDLJoy_', inForce())) return undefined;
  const names = status.devices.map((d) => d.name || d.id).join(', ');
  return wizard.phase === 'buttonsChoice'
    ? t('Joystick lu : {names} · l’un de ses boutons : modifier mes boutons', { names })
    : t('Visual Pinball X est installé · Joystick lu : {names} · l’un de ses boutons : retour au relevé des boutons', { names });
}

/**
 * Joysticks pendant le relevé : une borne à Pinscape (KL25Z) ou à encodeur en mode manette
 * envoie des boutons de joystick, lus par la bibliothèque SDL de VPX (joystick-input.ts).
 */
function joystickLine(): string {
  const status = joystickStatus();
  if (status.state === 'ready') {
    const read = status.devices.length ? t('Joystick lu : {names}', { names: status.devices.map((d) => d.name || d.id).join(', ') }) : t('Aucun joystick branché');
    // Deux cartes du même modèle : VPX peut les confondre d'un démarrage à l'autre, à dire avant le relevé.
    const twins = twinJoysticks(status.devices).map(twinJoysticksAdvice);
    // Le clavier allait ailleurs (foreground.ts) : à noter, c'est ce qui empêchait de relever ses touches.
    const lost = keyboardIncident();
    const keyboard = lost ? [lost.back ? t('clavier repris à {holder}', { holder: lost.holder }) : t('clavier retenu par {holder}', { holder: lost.holder })] : [];
    return [read, ...keyboard, ...twins].join(' · ');
  }
  if (status.state === 'error') {
    // La bibliothèque SDL de VPX importe le runtime Visual C++ : absent, elle ne se charge pas.
    if (!vcRuntimeReady().ok) return t('Joysticks lus une fois le runtime Visual C++ de Microsoft installé : le front-end le propose juste après l’assistant. En attendant, le clavier.');
    return t('Joysticks illisibles : {error}', { error: status.error });
  }
  if (status.state === 'no-vpx') {
    if (vpxPrep.state === 'installing') {
      const progress = vpxPrep.offline
        ? t('Installation de Visual Pinball X depuis la borne : {percent} %', { percent: vpxPrep.percent })
        : t('Téléchargement de Visual Pinball X : {percent} %', { percent: vpxPrep.percent });
      return t('{progress} · joysticks (Pinscape…) lus à la fin · le clavier marche tout de suite', { progress });
    }
    if (vpxPrep.state === 'failed') return t('Visual Pinball X n’a pas pu s’installer ({reason}) : boutons du clavier seulement. Le front-end repropose l’installation, puis « Boutons du jeu » se refait.', { reason: vpxPrep.reason });
    return t('Joysticks lus une fois VPX installé');
  }
  return t('Joysticks en cours de lecture…');
}

/**
 * Étape qui suit les boutons de l'interface dans l'assistant complet : l'affectation des écrans (playfield,
 * backglass, DMD, topper), puis l'orientation du playfield (nextRole), la disposition, le son et les boutons du jeu.
 * Les touches de l'assistant sont celles en vigueur (encodeurs), et chaque commande se clique : rien n'est relevé ici.
 */
function startScreensFirst(): void {
  wizard.phase = 'assign';
  wizard.roleIndex = 0;
  wizard.option = defaultOption();
}

/**
 * Après le tilt : plus rien à demander (écrans, orientation et disposition sont faits en tête d'assistant),
 * le récapitulatif suit.
 */
function startSummary(): void {
  wizard.phase = 'summary';
}

/**
 * Étape seule, playfield choisi. Écrans et rôles sur le même écran : le bord des flippers reste,
 * et la diagonale n'est demandée que si la taille est inconnue (EDID de remplissage, jamais saisie),
 * faute de quoi refaire l'étape ne ferait jamais taire l'avertissement de la synchronisation.
 */
function layoutAfterPlayfield(display: ObservedDisplay): void {
  const sameScreen = isOnly('ecrans') && fingerprintOf(display).key === previous?.roles.playfield;
  if (!sameScreen || !previous?.playfield) return startLayout();
  if (playfieldSize(previous, display)) return nextRole();
  startLayout();
  wizard.phase = 'size';
}

/** Après le choix du playfield : diagonale proposée depuis l'EDID, sinon la saisie précédente. */
function startLayout(): void {
  wizard.phase = 'orient';
  wizard.layoutAsked = true;
  if (!playfieldDisplay()) logUnplugged();
  wizard.diagonal = edidDiagonal(playfieldDisplay()) ?? wizard.diagonal;
  const manual = previous?.playfield?.manualSizeCm;
  if (manual) wizard.diagonal = Math.round(diagonalInches(manual));
}

/**
 * Orientation : les flippers font tourner l'affichage du playfield jusqu'à ce
 * qu'il soit droit pour le joueur. Taille : les flippers changent la diagonale.
 * Exit ou Retour arrière reviennent à l'étape précédente.
 */
function handleLayoutKey(is: (group: string[]) => boolean): boolean {
  const back = is(KEYS.exit) || is(KEYS.back);
  // Écran du playfield débranché (--playfield) : rien à orienter ni à enregistrer, seulement quitter.
  if (!playfieldDisplay()) {
    if (back || is(KEYS.confirm)) askQuit();
    else return is(KEYS.previous) || is(KEYS.next);
    return true;
  }
  if (wizard.phase === 'orient') {
    const at = FLIPPER_EDGES.indexOf(wizard.flipperEdge);
    const step = is(KEYS.previous) ? -1 : is(KEYS.next) ? 1 : 0;
    if (step) {
      wizard.flipperEdge = FLIPPER_EDGES[(at + step + FLIPPER_EDGES.length) % FLIPPER_EDGES.length]!;
      wizard.notice = undefined;
      wizard.flipWarning = undefined;
    } else if (is(KEYS.confirm)) confirmEdge();
    // Avertissement « autre menu installé » : Exit garde l'orientation de Windows, sans rien tourner.
    else if (back && wizard.flipWarning === wizard.flipperEdge) {
      wizard.flipWarning = undefined;
      wizard.keepEdge = wizard.flipperEdge;
      wizard.notice = t('Orientation de Windows gardée : {names} n’est pas touché. Dans Cyber Pinball, les tables seront à l’envers pour toi. {confirm} : continuer.', { names: frontendNames(otherFrontends), confirm: nav('confirm') });
    }
    // Orientation seule : rien avant cette question, Exit propose de quitter sans enregistrer.
    else if (back) {
      if (isOnly('playfield')) askQuit();
      else if (only) goBack();
      else {
        // Assistant complet : les écrans sans rôle, ou le dernier rôle d'écran répondu.
        backToRoles();
      }
    } else return false;
    return true;
  }
  if (is(KEYS.previous)) wizard.diagonal = Math.max(DIAGONAL.min, wizard.diagonal - 1);
  else if (is(KEYS.next)) wizard.diagonal = Math.min(DIAGONAL.max, wizard.diagonal + 1);
  else if (is(KEYS.confirm)) {
    if (isOnly('playfield')) wizard.phase = 'summary';
    else if (!only) {
      // Orientation finie : la disposition des écrans, puis le son, les boutons du jeu, le lanceur et le tilt.
      wizard.notice = undefined;
      startArrangeStep();
    } else {
      wizard.phase = 'assign';
      nextRole();
    }
  } else if (back) wizard.phase = 'orient';
  else return false;
  return true;
}

/** Start sur le bord des flippers : si VPX ne sait pas les mettre de ce côté, on tourne l'écran. */
function confirmEdge(): void {
  const display = playfieldDisplay();
  const fix = display && vpxOrientationFix(display, wizard.flipperEdge);
  if (!fix || wizard.keepEdge === wizard.flipperEdge) {
    wizard.phase = 'size';
    wizard.notice = undefined;
    return;
  }
  // L'orientation est un réglage de Windows : un autre menu de borne installé la subit aussi.
  // Le premier Start avertit, le second retourne.
  if (otherFrontends.length && wizard.flipWarning !== wizard.flipperEdge) {
    wizard.flipWarning = wizard.flipperEdge;
    return;
  }
  wizard.flipWarning = undefined;
  void flipPlayfield(fix);
}

/**
 * Tourne l'écran du playfield dans Windows, refait la détection et recalcule le
 * bord du joueur dans la nouvelle image. Le joueur voit toujours l'affichage
 * droit : la rotation dessinée par l'assistant compense celle de Windows.
 */
async function flipPlayfield(fix: OrientationFix): Promise<void> {
  const index = wizard.assignments.playfield!;
  const from = displays[index]!.rotation;
  const edge = wizard.flipperEdge;
  const done = await changeOrientation(index, fix.rotation, t('Rotation de l’écran du playfield…'));
  const turn = rotationDelta(displays[index]!.rotation, from);
  wizard.flipperEdge = edgeAfterRotation(edge, turn);
  if (!done || turn === 0) {
    // Le bord suit l'image réellement affichée, même si Windows s'est arrêté en route.
    wizard.keepEdge = wizard.flipperEdge;
    wizard.notice ??= t('Windows n’a pas tourné l’écran. {confirm} : continuer quand même.', { confirm: nav('confirm') });
    broadcast();
    return;
  }

  wizard.flip = { from, edge, turn, deadline: Date.now() + FLIP_TIMEOUT_MS };
  wizard.phase = 'flip';
  countdown = setInterval(() => {
    if (!wizard.flip) stopCountdown();
    else if (Date.now() >= wizard.flip.deadline) void revertFlip(true);
    else broadcast();
  }, 1000);
  broadcast();
}

/** Start pendant le compte à rebours : on garde la nouvelle orientation. */
function keepFlip(): void {
  stopCountdown();
  wizard.flip = undefined;
  wizard.phase = 'size';
}

/** Exit ou fin du compte à rebours : l'écran reprend son orientation, le joueur son bord. */
async function revertFlip(timedOut: boolean): Promise<void> {
  const flip = wizard.flip;
  if (!flip) return;
  stopCountdown();
  wizard.flip = undefined;
  wizard.phase = 'orient';
  const index = wizard.assignments.playfield!;
  const done = await changeOrientation(index, flip.from, t('Retour à l’orientation d’origine…'));
  // Le bord suit l'image réellement affichée, revenue ou non.
  wizard.flipperEdge = edgeAfterRotation(flip.edge, rotationDelta(displays[index]!.rotation, flip.from));
  wizard.keepEdge = wizard.flipperEdge;
  if (done) {
    wizard.notice = timedOut
      ? t('Pas de réponse : orientation d’origine rétablie. {confirm} : continuer, tables à l’envers pour toi.', { confirm: nav('confirm') })
      : t('Orientation d’origine rétablie. {confirm} : continuer, tables à l’envers pour toi.', { confirm: nav('confirm') });
  }
  broadcast();
}

/**
 * Change l'orientation de l'écran n° index (simulée sans opérateur), attend que
 * Windows et Electron aient fini, puis relit la géométrie et replace les fenêtres.
 * En cas d'échec, le bandeau affiche pourquoi et l'on renvoie false.
 */
async function changeOrientation(index: number, rotation: Rotation, working: string): Promise<boolean> {
  busy = true;
  wizard.notice = working;
  broadcast();
  const focused = BrowserWindow.getFocusedWindow();
  await delay(150); // le temps d'afficher le message avant que l'écran ne clignote
  try {
    // Pour la session seulement (display-orientation.ts) : l'origine est notée avant, et rendue à
    // Windows à la sortie. Sans opérateur, hors écran ou sur des écrans simulés, simulée.
    const display = displays[index]!;
    const changed = orientationSimulated() ? Promise.resolve() : displayChange(2000);
    const report = orientation.want(fingerprintOf(display).key, rotation);
    if (report.problems.length) throw new Error(report.problems.join(' '));
    await changed;
    redetect();
    wizard.notice = undefined;
    return true;
  } catch (err) {
    wizard.notice = t('{error} {confirm} : continuer quand même.', { error: (err as Error).message, confirm: nav('confirm') });
    try {
      redetect();
    } catch {
      // On garde la dernière géométrie connue.
    }
    return false;
  } finally {
    placeWindows();
    // Les boutons de la borne doivent continuer d'arriver à l'assistant.
    if (focused && !focused.isDestroyed()) focused.focus();
    busy = false;
  }
}

/** Nouvelle détection, dans l'ordre des fenêtres : le nom GDI ne change pas en cours de session. */
function redetect(): void {
  const fresh = observedDisplays();
  displays = displays.map((d) => fresh.find((f) => f.gdiName === d.gdiName) ?? d);
}

/** Attend qu'Electron ait vu le changement d'écrans, au plus timeoutMs. */
function displayChange(timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      screen.off('display-metrics-changed', done);
      setTimeout(resolve, 300); // Windows envoie plusieurs notifications d'affilée
    };
    const timer = setTimeout(done, timeoutMs);
    screen.on('display-metrics-changed', done);
  });
}

function stopCountdown(): void {
  if (countdown) clearInterval(countdown);
  countdown = undefined;
}

/** Chaque fenêtre de l'assistant couvre son écran, d'après la dernière détection. */
function placeWindows(): void {
  windows.forEach((win, i) => {
    const d = displays[i];
    if (d) coverDisplay(win, windowRect(d.bounds));
  });
}

function playfieldDisplay(): ObservedDisplay | undefined {
  const index = wizard.assignments.playfield;
  return index === undefined ? undefined : displays[index];
}

/** Diagonale de l'EDID quand elle est plausible, arrondie au pouce. */
function edidDiagonal(display: ObservedDisplay | undefined): number | undefined {
  const size = display && edidSize(display.edid, display);
  return size && Math.round(diagonalInches(size));
}

function nextRole(): void {
  wizard.roleIndex = nextAssignableRole(wizard.roleIndex, ROLES.length, (index) => {
    wizard.roleIndex = index;
    return roleOptions().length > 0;
  });
  if (wizard.roleIndex >= ROLES.length) {
    // Un écran reste sans rôle : noir, ou laissé à Windows (PC avec des écrans supplémentaires, 12/12/2026).
    if (freeDisplays().length) startUnused();
    else afterRoles();
    return;
  }
  wizard.option = defaultOption();
}

/** Tous les rôles ont leur réponse, et les écrans qui restent la leur : la suite. */
function afterRoles(): void {
  // Écrans et rôles seuls : la disposition reste « Placer librement… » ou son entrée du menu.
  if (isOnly('ecrans')) {
    wizard.roleIndex = ROLES.length;
    wizard.phase = 'summary';
  } else if (only) startArrangeStep();
  else startLayout();
}

function startUnused(): void {
  wizard.phase = 'unused';
  wizard.unusedAt = undefined;
  wizard.notice = undefined;
}

/** Retour depuis l'étape qui suit les rôles : la question des écrans sans rôle si elle a été posée, sinon le dernier rôle. */
function backToRoles(): void {
  if (freeDisplays().length) return startUnused();
  wizard.roleIndex = ROLES.length;
  goBack();
}

/** Réponse cerclée : celle que les flippers ont choisie, sinon celle en vigueur. */
const unusedIndex = (): number => wizard.unusedAt ?? UNUSED_SCREENS.indexOf(wizard.unused);

function answerUnused(index: number): void {
  const choice = UNUSED_SCREENS[index];
  if (!choice) return;
  wizard.unused = choice;
  wizard.unusedAt = undefined;
  afterRoles();
}

/** Flippers : la surbrillance ; Start : la réponse ; Exit ou Retour arrière : le dernier rôle. */
function handleUnusedKey(is: (group: string[]) => boolean): boolean {
  const count = UNUSED_SCREENS.length;
  if (is(KEYS.previous)) wizard.unusedAt = (unusedIndex() - 1 + count) % count;
  else if (is(KEYS.next)) wizard.unusedAt = (unusedIndex() + 1) % count;
  else if (is(KEYS.confirm)) answerUnused(unusedIndex());
  else if (is(KEYS.exit) || is(KEYS.back)) {
    wizard.roleIndex = ROLES.length;
    goBack();
  } else return false;
  return true;
}

// ---------------------------------------------------------------------------
// Étape « Son »

/**
 * Sorties actives ; CYBERPINBALL_AUDIO_OUTPUTS (fichier JSON) les remplace pour
 * les tests sans opérateur, par exemple pour montrer une carte 7.1 absente du PC.
 */
function loadAudioOutputs(): ObservedAudioOutput[] {
  const fixture = process.env.CYBERPINBALL_AUDIO_OUTPUTS;
  if (fixture) return readJsonFile(fixture) as ObservedAudioOutput[];
  const outputs = audioOutputs() ?? [];
  // Prises décrites par le pilote : de quoi proposer le SSF avant toute question (sound-setups.ts).
  const jacks = probeAudioJacks(outputs.map((o) => o.endpointId));
  return outputs.map((o) => (jacks.has(o.endpointId) ? { ...o, jacks: jacks.get(o.endpointId) } : o));
}

/**
 * Après l'orientation : chaque sortie audio joue son son, le joueur dit où il l'a
 * entendu. Les rôles partent du modèle existant, sinon des propositions : le
 * haut-parleur de l'écran du fronton pour le fronton (s'il est déjà choisi), une carte 7.1
 * (à défaut le haut-parleur de l'écran du playfield) pour le plateau.
 * `back` : on y revient depuis les boutons du jeu ; sans sortie à régler, l'étape se saute
 * dans ce sens aussi (retour à l'orientation, pas au même écran).
 */
function startSound(back = false): void {
  // Les sorties lues au démarrage datent d'avant l'orientation et la disposition : un écran
  // (HDMI, USB-C du DMD) qui s'est réveillé depuis a sa sortie audio maintenant. Une lecture
  // vide ne remplace pas la précédente (registre momentanément illisible).
  const fresh = loadAudioOutputs();
  if (fresh.length > 0) audio = fresh;
  const before = previousAudioRoles();
  const known = new Set(Object.values(before));
  // Virtuelles et Bluetooth écartées, sauf si elles avaient déjà un rôle.
  const outputs = audio.filter((o) => isCabinetCandidate(o) || known.has(o.endpointId));
  if (outputs.length === 0) {
    wizard.sound = undefined;
    if (back) backToArrange();
    else soundDone();
    return;
  }
  const reasons = new Map<string, string>();
  const roles = Object.keys(before).length ? before : proposedAudioRoles(outputs, reasons);
  // Les sorties qui ont un rôle passent en premier : fronton, puis plateau.
  const rank = (o: ObservedAudioOutput) => (o.endpointId === roles.backglass ? 0 : o.endpointId === roles.playfield ? 1 : 2);
  outputs.sort((a, b) => rank(a) - rank(b));
  wizard.sound = { outputs, index: 0, roles, reasons, pairIndex: 0, places: {}, ...(previous?.audio?.gameOutput && { gameOutput: previous.audio.gameOutput }) };
  // D'abord les configurations proposées d'après ce qui est détecté ; « pas à pas » reste le dernier choix.
  const input = {
    outputs,
    displays,
    backglassDisplay: wizard.assignments.backglass,
    playfieldDisplay: wizard.assignments.playfield,
    ...(previous?.audio && Object.keys(before).length && { previous: { audio: previous.audio, roles: before } }),
  };
  const list = proposeAudioSetups(input);
  wizard.sound.setups = { list, index: 0, detected: describeDetected(input) };
  wizard.phase = list.length ? 'setups' : 'sound';
  startOutputsWatch();
}

/**
 * Une sortie qui apparaît pendant les propositions et les tests (écran réveillé après coup, pilote
 * lent) rejoint la liste : chaque sortie présente a son test, même arrivée tard.
 */
let outputsWatch: NodeJS.Timeout | undefined;
const OUTPUTS_WATCH_MS = 2000;

function startOutputsWatch(): void {
  stopOutputsWatch();
  outputsWatch = setInterval(() => {
    if (refreshSoundOutputs()) broadcast();
  }, OUTPUTS_WATCH_MS);
}

function stopOutputsWatch(): void {
  if (outputsWatch) clearInterval(outputsWatch);
  outputsWatch = undefined;
}

/** Ajoute à la fin de la liste les sorties du câblage qui n'y étaient pas ; vrai si la liste a changé. */
function refreshSoundOutputs(): boolean {
  const sound = wizard.sound;
  if (!sound || (wizard.phase !== 'setups' && wizard.phase !== 'sound')) {
    stopOutputsWatch();
    return false;
  }
  const listed = new Set(sound.outputs.map((o) => o.endpointId));
  const added = loadAudioOutputs().filter((o) => isCabinetCandidate(o) && !listed.has(o.endpointId));
  if (added.length === 0) return false;
  audio = [...audio.filter((o) => !added.some((a) => a.endpointId === o.endpointId)), ...added];
  sound.outputs.push(...added);
  if (wizard.phase === 'setups' && sound.setups) {
    // Les propositions tiennent compte de la nouvelle sortie ; la ligne en surbrillance reste la même si elle existe encore.
    const input = {
      outputs: sound.outputs,
      displays,
      backglassDisplay: wizard.assignments.backglass,
      playfieldDisplay: wizard.assignments.playfield,
      ...(previous?.audio && Object.keys(previousAudioRoles()).length && { previous: { audio: previous.audio, roles: previousAudioRoles() } }),
    };
    const list = proposeAudioSetups(input);
    sound.setups = { list, index: Math.min(sound.setups.index, list.length + 1), detected: describeDetected(input) };
    if (!list.length) wizard.phase = 'sound';
  }
  return true;
}

/** Avant-dernière place de la liste : « Aucune ne correspond : régler pas à pas ». */
const isStepByStep = (s: NonNullable<SoundStep['setups']>) => s.index === s.list.length;
/** Dernière place : « ← Revenir ». */
const isSetupsBack = (s: NonNullable<SoundStep['setups']>) => s.index > s.list.length;

/**
 * Propositions, comme toute liste du front-end : flippers pour choisir, Start pour valider la ligne en
 * surbrillance (essayer, régler pas à pas, revenir), Exit ou Retour arrière pour revenir.
 */
function handleSetupsKey(is: (group: string[]) => boolean): boolean {
  const sound = wizard.sound!;
  const setups = sound.setups!;
  const count = setups.list.length + 2;
  if (is(KEYS.back) || is(KEYS.exit) || (is(KEYS.confirm) && isSetupsBack(setups))) {
    if (isOnly('son')) askQuit();
    else backToArrange();
    return true;
  }
  if (is(KEYS.previous)) setups.index = (setups.index + count - 1) % count;
  else if (is(KEYS.next)) setups.index = (setups.index + 1) % count;
  else if (is(KEYS.confirm) && isStepByStep(setups)) {
    sound.chosen = undefined;
    sound.choice = undefined;
    sound.index = 0;
    wizard.phase = 'sound';
  } else if (is(KEYS.confirm)) trySetup(setups.list[setups.index]!);
  else return false;
  return true;
}

/**
 * Essai d'une configuration : ses rôles ; en stéréo (ou réglages gardés), le récapitulatif ; en SSF,
 * la vérification rapide, après le passage en 5.1 ou 7.1 dans Windows s'il le faut.
 */
function trySetup(setup: AudioSetup): void {
  const sound = wizard.sound!;
  sound.chosen = setup;
  sound.roles = { ...setup.roles };
  sound.detail = false;
  sound.test = undefined;
  sound.pairIndex = 0;
  sound.places = {};
  sound.frontRear = undefined;
  sound.frontRearAsk = false;
  // Plateau sur les haut-parleurs de l'écran du playfield : d'où vient le son de son canal gauche ?
  if (setup.frontRearTest && audioById(setup.roles.playfield)) {
    sound.frontRearAsk = true;
    wizard.phase = 'channels';
    return;
  }
  if (setup.playfieldMode === 'stereo' || setup.id === 'keep') {
    soundDone();
    return;
  }
  const output = audioById(setup.roles.playfield)!;
  wizard.phase = 'channels';
  if (needsChannelTest(output) && !(setup.needsChannels && output.channels < setup.needsChannels)) return startQuickCheck();
  sound.stereoCard = { endpointId: output.endpointId, state: 'windows' };
  sound.stereoCard.notice = openSoundPanel();
  if (!checkStereoCard()) startStereoWatch();
}

/**
 * Début de la vérification rapide. Toutes les paires de la carte sonnent, même celles que la
 * configuration n'attend nulle part (quickCheckPlace) : aucune n'est notée « rien entendu » d'office.
 */
function startQuickCheck(): void {
  const sound = wizard.sound!;
  sound.pairIndex = 0;
  sound.detail = false;
  sound.places = {};
}

/** La place attendue de la paire en cours de vérification rapide ; undefined : la question ouverte. */
function askedPlace(pair: SpeakerPair): Exclude<SpeakerPlace, 'none'> | undefined {
  const sound = wizard.sound!;
  return sound.detail ? undefined : quickCheckPlace(sound.chosen, pair);
}

/** Rôles du modèle enregistré, ramenés aux sorties actives d'aujourd'hui. */
function previousAudioRoles(): Partial<Record<AudioRole, string>> {
  const saved = previous?.audio;
  if (!saved) return {};
  const match = matchAudioOutputs(saved.outputs, audio);
  const roles: Partial<Record<AudioRole, string>> = {};
  for (const role of AUDIO_ROLES) {
    const id = saved.roles[role.id];
    const output = id ? match.matched.get(id) : undefined;
    if (output) roles[role.id] = output.endpointId;
  }
  return roles;
}

function proposedAudioRoles(outputs: ObservedAudioOutput[], reasons: Map<string, string>): Partial<Record<AudioRole, string>> {
  const roles: Partial<Record<AudioRole, string>> = {};
  const speakerOf = (index: number | undefined) =>
    index === undefined ? undefined : outputs.find((o) => audioScreen(o, displays) === displays[index]);
  const backglass = speakerOf(wizard.assignments.backglass);
  if (backglass) {
    roles.backglass = backglass.endpointId;
    reasons.set(backglass.endpointId, t('haut-parleur de l’écran du fronton'));
  }
  const surround = outputs.filter((o) => o.channels >= 8 && o.endpointId !== roles.backglass);
  const playfield = surround.length === 1 ? surround[0] : speakerOf(wizard.assignments.playfield);
  if (playfield && playfield.endpointId !== roles.backglass) {
    roles.playfield = playfield.endpointId;
    reasons.set(playfield.endpointId, surround.length === 1 ? t('carte 7.1') : t('haut-parleur de l’écran du playfield'));
  }
  return roles;
}

/**
 * Flipper gauche : fronton · flipper droit : plateau · Start : les deux (SSF à une
 * carte) · Exit : aucun rôle, sortie suivante · Retour arrière : sortie précédente.
 */
function handleSoundKey(is: (group: string[]) => boolean): boolean {
  const sound = wizard.sound!;
  const id = sound.outputs[sound.index]!.endpointId;
  const set = (backglass: boolean, playfield: boolean) => {
    for (const [role, wanted] of [['backglass', backglass], ['playfield', playfield]] as const) {
      if (wanted) sound.roles[role] = id;
      else if (sound.roles[role] === id) delete sound.roles[role];
    }
  };
  if (is(KEYS.back)) {
    if (sound.index > 0) sound.index--;
    // Son seul : rien avant la première sortie, Retour arrière propose de quitter sans enregistrer.
    else if (isOnly('son')) askQuit();
    else backToArrange();
    return true;
  }
  if (is(KEYS.previous)) set(true, false);
  else if (is(KEYS.next)) set(false, true);
  else if (is(KEYS.confirm)) set(true, true);
  else if (is(KEYS.exit)) set(false, false);
  else return false;
  if (sound.index + 1 < sound.outputs.length) sound.index++;
  else finishOutputs();
  return true;
}

/**
 * Toutes les sorties ont répondu : test des canaux si la sortie du plateau en annonce assez ;
 * sinon, une carte son réglée en stéréo dans Windows fait demander s'il y a des exciters (SSF).
 */
function finishOutputs(): void {
  const output = playfieldAudio();
  const sound = wizard.sound!;
  sound.pairIndex = 0;
  sound.places = {};
  sound.test = undefined;
  if (output && needsChannelTest(output)) {
    wizard.phase = 'channels';
    return;
  }
  const card = sound.stereoDeclined ? undefined : stereoSurroundCandidate(sound.outputs, sound.roles, displays);
  if (card) sound.stereoCard = { endpointId: card.endpointId, state: 'ask' };
  if (card) wizard.phase = 'channels';
  else soundDone();
}

/** Relecture des sorties pendant que le joueur règle sa carte en 7.1 dans le panneau Son. */
let stereoWatch: NodeJS.Timeout | undefined;
const STEREO_WATCH_MS = 1500;

function startStereoWatch(): void {
  stopStereoWatch();
  stereoWatch = setInterval(() => {
    if (checkStereoCard()) broadcast();
  }, STEREO_WATCH_MS);
}

function stopStereoWatch(): void {
  if (stereoWatch) clearInterval(stereoWatch);
  stereoWatch = undefined;
}

/**
 * La carte attendue annonce-t-elle maintenant ses haut-parleurs ? Elle prend alors le plateau
 * (le fronton reste où il était : sur l'avant de la même carte, c'est le SSF à une carte) et le
 * test des haut-parleurs commence.
 */
function checkStereoCard(): boolean {
  const sound = wizard.sound;
  const card = sound?.stereoCard;
  if (!sound || !card || card.state !== 'windows' || wizard.phase !== 'channels') {
    stopStereoWatch();
    return false;
  }
  const output = loadAudioOutputs().find((o) => o.endpointId === card.endpointId);
  if (!output || !needsChannelTest(output)) return false;
  const fresh = (o: ObservedAudioOutput) => (o.endpointId === output.endpointId ? output : o);
  audio = audio.map(fresh);
  sound.outputs = sound.outputs.map(fresh);
  sound.roles.playfield = output.endpointId;
  sound.stereoCard = undefined;
  sound.pairIndex = 0;
  sound.places = {};
  sound.test = undefined;
  stopStereoWatch();
  // Configuration proposée : sa vérification rapide (sinon, le test des paires de toujours).
  if (sound.chosen) startQuickCheck();
  return true;
}

/**
 * Question sur une carte réglée en stéréo. Start : oui, le panneau Son s'ouvre et l'assistant
 * attend le 7.1 (Start de nouveau : le rouvrir) ; Exit : non, rester en stéréo ; Retour arrière :
 * revenir à la question, ou aux sorties.
 */
function handleStereoCardKey(is: (group: string[]) => boolean): boolean {
  const sound = wizard.sound!;
  const card = sound.stereoCard!;
  if (is(KEYS.back)) {
    stopStereoWatch();
    if (sound.chosen && sound.setups) {
      // Venu d'une configuration proposée : retour à la liste.
      sound.stereoCard = undefined;
      sound.chosen = undefined;
      wizard.phase = 'setups';
    } else if (card.state === 'windows') {
      card.state = 'ask';
      card.notice = undefined;
    } else {
      sound.stereoCard = undefined;
      sound.index = sound.outputs.length - 1;
      wizard.phase = 'sound';
    }
    return true;
  }
  if (is(KEYS.exit)) {
    stopStereoWatch();
    sound.stereoCard = undefined;
    sound.stereoDeclined = true;
    soundDone();
    return true;
  }
  if (!is(KEYS.confirm)) return false;
  card.state = 'windows';
  card.notice = openSoundPanel();
  // Déjà en 7.1 (réglé avant d'appuyer) : le test commence aussitôt.
  if (!checkStereoCard()) startStereoWatch();
  return true;
}

/** « D'où vient ce son ? » est posée (haut-parleurs de l'écran du playfield, AudioSetup.frontRearTest). */
function askingFrontRear(): boolean {
  const sound = wizard.sound;
  return wizard.phase === 'channels' && Boolean(sound?.frontRearAsk && sound.chosen?.frontRearTest);
}

/**
 * Réponses à « D'où vient ce son ? », le son joué sur le seul canal gauche : de mon côté (gauche côté
 * joueur, Sound3D 6), du côté du fronton (droite côté joueur, 7), de gauche ou de droite (écran posé
 * en paysage ou haut-parleurs sur les côtés : la stéréo), rien entendu (la stéréo, et un conseil).
 */
const FRONT_REAR_ANSWERS: { role: ControlRole; answer: 'left' | 'right' | 'stereo' | 'none'; label: () => string }[] = [
  { role: 'previous', answer: 'left', label: () => t('De mon côté') },
  { role: 'next', answer: 'right', label: () => t('Du côté du fronton') },
  { role: 'confirm', answer: 'stereo', label: () => t('De gauche ou de droite') },
  { role: 'exit', answer: 'none', label: () => t('Rien entendu') },
];

function handleFrontRearKey(is: (group: string[]) => boolean): boolean {
  const sound = wizard.sound!;
  if (is(KEYS.back)) {
    sound.frontRearAsk = false;
    sound.chosen = undefined;
    wizard.phase = sound.setups ? 'setups' : 'sound';
    return true;
  }
  const answer = FRONT_REAR_ANSWERS.find((a) => is(KEYS[a.role]))?.answer;
  const output = playfieldAudio();
  if (!answer || !output) return false;
  sound.frontRear = { endpointId: output.endpointId, answer };
  sound.frontRearAsk = false;
  soundDone();
  return true;
}

/** « Son des jeux sans choix de sortie » est posée (fin de l'étape, fronton et plateau sur deux sorties). */
function askingGameOutput(): boolean {
  const sound = wizard.sound;
  return wizard.phase === 'channels' && Boolean(sound?.gameOutputAsk);
}

/** Réponses : automatique (la règle de gameAudioRoute), le plateau, le fronton. */
const GAME_OUTPUT_ANSWERS: { role: ControlRole; value: 'playfield' | 'backglass' | undefined }[] = [
  { role: 'previous', value: undefined },
  { role: 'next', value: 'playfield' },
  { role: 'confirm', value: 'backglass' },
];

/** Ce que choisit « Automatique » pour la configuration en cours : la sortie, et de quel rôle. */
function autoGameOutput(): { role: AudioRole; name: string } | undefined {
  const built = buildAudio();
  if (!built) return undefined;
  const model: CabinetAudio = { ...built };
  delete model.gameOutput;
  const wanted = wantedGameOutput(model, audio, displays);
  const output = audioById(wanted?.id);
  return wanted && output ? { role: wanted.role, name: output.friendlyName } : undefined;
}

function gameOutputAnswerLabel(value: 'playfield' | 'backglass' | undefined): string {
  if (value === 'playfield') return t('Sur le plateau');
  if (value === 'backglass') return t('Dans le fronton');
  const auto = autoGameOutput();
  return auto ? t('Automatique ({role}) : {output}', { role: auto.role === 'playfield' ? t('plateau') : t('fronton'), output: auto.name }) : t('Automatique');
}

function handleGameOutputKey(is: (group: string[]) => boolean): boolean {
  const sound = wizard.sound!;
  if (is(KEYS.back)) {
    sound.gameOutputAsk = false;
    backFromSoundEnd(sound);
    return true;
  }
  const answer = GAME_OUTPUT_ANSWERS.find((a) => is(KEYS[a.role]));
  if (!answer) return false;
  if (answer.value) sound.gameOutput = answer.value;
  else delete sound.gameOutput;
  sound.gameOutputAsk = false;
  soundFinish();
  return true;
}

/**
 * Une paire de haut-parleurs à la fois : flipper gauche, plateau près du joueur ;
 * flipper droit, plateau côté fronton ; Start, dans le fronton ; Exit, rien entendu.
 */
function handleChannelKey(is: (group: string[]) => boolean): boolean {
  const sound = wizard.sound!;
  if (askingGameOutput()) return handleGameOutputKey(is);
  if (askingFrontRear()) return handleFrontRearKey(is);
  if (sound.stereoCard) return handleStereoCardKey(is);
  const output = playfieldAudio()!;
  const pairs = speakerPairsOf(output);
  const pair = pairs[sound.pairIndex]!;
  const asked = askedPlace(pair.pair);
  if (is(KEYS.back)) {
    if (sound.detail) sound.detail = false;
    else if (sound.pairIndex > 0) sound.pairIndex--;
    else if (sound.chosen && sound.setups) {
      sound.chosen = undefined;
      wizard.phase = 'setups';
    } else wizard.phase = 'sound';
    return true;
  }
  let place: SpeakerPlace | undefined;
  if (asked) {
    // Vérification rapide : Start, oui (là où on l'attend) ; Exit, aucun son ; un flipper, entendu
    // ailleurs : la question de toujours pour cette paire.
    if (is(KEYS.confirm)) place = asked;
    else if (is(KEYS.exit)) place = 'none';
    else if (is(KEYS.previous) || is(KEYS.next)) {
      sound.detail = true;
      return true;
    } else return false;
  } else {
    const answers: [string[], SpeakerPlace][] = [
      [KEYS.previous, 'lockbar'],
      [KEYS.next, 'top'],
      [KEYS.confirm, 'backglass'],
      [KEYS.exit, 'none'],
    ];
    place = answers.find(([keys]) => is(keys))?.[1];
    if (!place) return false;
  }
  sound.detail = false;
  sound.places[pair.pair] = place!;
  if (sound.pairIndex + 1 < pairs.length) sound.pairIndex++;
  else {
    sound.test = { endpointId: output.endpointId, result: playfieldModeFromTest(sound.places, output.channels) };
    soundDone();
  }
  return true;
}

// ---------------------------------------------------------------------------
// Réponses de l'étape « Son » : une liste, comme partout dans le front-end (demande du 29/11/2026).
// Jusque-là, chaque bouton de la borne était une réponse (flipper gauche : fronton, Start : les deux…)
// et l'écran montrait ces réponses comme des boutons qu'aucun flipper ne sélectionnait. Désormais les
// flippers déplacent la surbrillance, Start valide la réponse en surbrillance, Exit revient. Chaque
// réponse garde le traitement de l'ancien bouton (`role`), passé tel quel aux fonctions ci-dessus.

interface SoundAnswer {
  label: string;
  /** Le bouton que cette réponse était avant : handleSoundKey et handleChannelKey le traitent comme avant. */
  role: ControlRole;
}

/** La question posée et ses réponses, la réponse proposée d'abord en surbrillance (`initial`). */
function soundQuestion(): { key: string; answers: SoundAnswer[]; initial: number } | undefined {
  const sound = wizard.sound;
  if (!sound) return undefined;
  const back: SoundAnswer = { label: t('← Revenir'), role: 'back' };
  if (wizard.phase === 'sound') {
    const id = sound.outputs[sound.index]?.endpointId;
    if (!id) return undefined;
    const front = sound.roles.backglass === id;
    const plateau = sound.roles.playfield === id;
    return {
      key: `sound:${sound.index}`,
      answers: [
        { label: t('Dans le fronton'), role: 'previous' },
        { label: t('Sur le plateau'), role: 'next' },
        { label: t('Les deux'), role: 'confirm' },
        { label: t('Nulle part'), role: 'exit' },
        back,
      ],
      // Le rôle qu'elle tient déjà : Start le garde.
      initial: front && plateau ? 2 : front ? 0 : plateau ? 1 : 3,
    };
  }
  if (wizard.phase !== 'channels') return undefined;
  if (askingGameOutput()) {
    return {
      key: 'gameoutput',
      answers: [...GAME_OUTPUT_ANSWERS.map((a) => ({ label: gameOutputAnswerLabel(a.value), role: a.role })), back],
      initial: Math.max(0, GAME_OUTPUT_ANSWERS.findIndex((a) => a.value === sound.gameOutput)),
    };
  }
  if (askingFrontRear()) return { key: 'frontrear', answers: [...FRONT_REAR_ANSWERS.map((a) => ({ label: a.label(), role: a.role })), back], initial: 0 };
  const card = sound.stereoCard;
  if (card) {
    return card.state === 'ask'
      ? { key: 'card:ask', answers: [{ label: t('Oui, j’ai des exciters : passer en 7.1'), role: 'confirm' }, { label: t('Non, sans exciters : rester en stéréo'), role: 'exit' }, back], initial: 0 }
      : { key: 'card:windows', answers: [{ label: t('Rouvrir le panneau Son'), role: 'confirm' }, { label: t('Rester en stéréo'), role: 'exit' }, back], initial: 0 };
  }
  const output = playfieldAudio();
  if (!output) return undefined;
  const pairs = speakerPairsOf(output);
  const pair = pairs[sound.pairIndex];
  if (!pair) return undefined;
  const asked = askedPlace(pair.pair);
  if (asked) {
    const texts = quickCheckTexts(asked);
    return {
      key: `quick:${sound.pairIndex}`,
      answers: [{ label: texts.yes, role: 'confirm' }, { label: t('Entendu ailleurs'), role: 'previous' }, { label: t('Aucun son'), role: 'exit' }, back],
      initial: 0,
    };
  }
  return {
    key: `pair:${sound.pairIndex}:${sound.detail ? 'detail' : ''}`,
    answers: [
      { label: t('Plateau, près de toi'), role: 'previous' },
      { label: t('Plateau, côté fronton'), role: 'next' },
      { label: t('Dans le fronton'), role: 'confirm' },
      { label: t('Rien entendu'), role: 'exit' },
      back,
    ],
    // Une paire que la configuration n'attend nulle part : « Rien entendu » est la réponse proposée.
    initial: sound.chosen && !sound.detail ? 3 : 0,
  };
}

function soundChoice(question: { key: string; initial: number }): number {
  const choice = wizard.sound?.choice;
  return choice?.key === question.key ? choice.index : question.initial;
}

/** Start sur une réponse : le traitement de l'ancien bouton ; la question suivante repart de sa réponse proposée. */
function answerSound(role: ControlRole): void {
  const sound = wizard.sound!;
  const as = (group: string[]) => group === KEYS[role];
  sound.choice = undefined;
  if (wizard.phase === 'sound') handleSoundKey(as);
  else handleChannelKey(as);
}

/** Flippers : la surbrillance ; Start : la réponse ; Exit ou Retour arrière : revenir. */
function handleSoundAnswerKey(is: (group: string[]) => boolean): boolean {
  const question = soundQuestion();
  if (!question) return false;
  const count = question.answers.length;
  const at = soundChoice(question);
  if (is(KEYS.previous)) wizard.sound!.choice = { key: question.key, index: (at - 1 + count) % count };
  else if (is(KEYS.next)) wizard.sound!.choice = { key: question.key, index: (at + 1) % count };
  else if (is(KEYS.confirm)) answerSound(question.answers[at]!.role);
  else if (is(KEYS.exit) || is(KEYS.back)) answerSound('back');
  else return false;
  return true;
}

/** Les réponses, pour screen.js : la liste des boutons, une seule en surbrillance, chacune cliquable. */
function soundAnswersView() {
  const question = soundQuestion();
  if (!question) return undefined;
  const at = soundChoice(question);
  return question.answers.map((a, index) => ({ label: a.label, key: '', state: 'answer', selected: index === at, act: { type: 'button', index } }));
}

/** Retour arrière depuis le récapitulatif : la dernière question posée. */
function backFromSummary(): void {
  if (isOnly('playfield')) {
    wizard.phase = 'size';
    return;
  }
  if (isOnly('ecrans')) return backToRoles();
  if (!only) return startTilt(true);
  const sound = wizard.sound;
  if (!sound) return askQuit();
  // Fin de l'étape « Son » : la question des jeux sans choix de sortie, quand elle a été posée.
  if (gameOutputChoosable(sound.roles)) {
    sound.gameOutputAsk = true;
    wizard.phase = 'channels';
    return;
  }
  backFromSoundEnd(sound);
}

/** Retour arrière depuis la fin de l'étape « Son » : la dernière question posée avant elle. */
function backFromSoundEnd(sound: SoundStep): void {
  // Haut-parleurs de l'écran du playfield : la question « D'où vient ce son ? ».
  if (sound.chosen?.frontRearTest && playfieldAudio()) {
    sound.frontRearAsk = true;
    wizard.phase = 'channels';
    return;
  }
  // Configuration proposée en stéréo (ou réglages gardés) : retour à la liste.
  if (sound.chosen && sound.setups && (sound.chosen.playfieldMode === 'stereo' || sound.chosen.id === 'keep')) {
    sound.chosen = undefined;
    wizard.phase = 'setups';
    return;
  }
  const output = playfieldAudio();
  const card = output && needsChannelTest(output) ? undefined : stereoSurroundCandidate(sound.outputs, sound.roles, displays);
  if (output && needsChannelTest(output)) {
    sound.pairIndex = speakerPairsOf(output).length - 1;
    sound.detail = false;
    wizard.phase = 'channels';
  } else if (card) {
    // « Non, stéréo » répondu : Retour arrière ramène à la question.
    sound.stereoDeclined = false;
    sound.stereoCard = { endpointId: card.endpointId, state: 'ask' };
    wizard.phase = 'channels';
  } else {
    sound.index = sound.outputs.length - 1;
    wizard.phase = 'sound';
  }
}

function audioById(id: string | undefined): ObservedAudioOutput | undefined {
  return id === undefined ? undefined : audio.find((o) => o.endpointId === id);
}

function playfieldAudio(): ObservedAudioOutput | undefined {
  return audioById(wizard.sound?.roles.playfield);
}

/** Résultat du test des canaux, s'il porte sur la sortie choisie pour le plateau. */
function channelTest(): ChannelTestResult | undefined {
  const sound = wizard.sound;
  return sound?.test && sound.test.endpointId === sound.roles.playfield ? sound.test.result : undefined;
}

/** Remarques de câblage du test des canaux, affichées avec les points à vérifier. */
function channelNotices(): SyncFinding[] {
  const test = channelTest();
  const output = playfieldAudio();
  // Câble détecté mais rien entendu : l'ampli des exciters ; sinon, le cas des cartes à trois prises.
  const amp = test && output ? pluggedButSilentNotices(output, wizard.sound!.places) : [];
  const silent = amp.length ? amp : test && output ? silentPairNotices(output, wizard.sound!.places) : [];
  // « D'où vient ce son ? » : rien entendu sur les haut-parleurs de l'écran du playfield.
  const muted = frontRearAnswer() === 'none' ? [t('Rien entendu sur les haut-parleurs de l’écran du playfield : son volume est-il monté, ses haut-parleurs activés dans ses menus ? Le plateau reste en stéréo.')] : [];
  return [...(test?.notices ?? []), ...silent, ...muted].map((message) => ({ severity: 'warning', message }));
}

/** Réponse à « D'où vient ce son ? », si elle porte sur la sortie choisie pour le plateau. */
function frontRearAnswer(): 'left' | 'right' | 'stereo' | 'none' | undefined {
  const sound = wizard.sound;
  return sound?.frontRear && sound.frontRear.endpointId === sound.roles.playfield && sound.chosen?.frontRearTest ? sound.frontRear.answer : undefined;
}

/** Modèle audio issu de l'étape « Son » ; celui d'avant si elle n'a rien eu à proposer. */
function buildAudio(): CabinetAudio | undefined {
  const sound = wizard.sound;
  if (!sound) return previous?.audio;
  const ids = new Set(Object.values(sound.roles));
  const test = channelTest();
  // Réglages gardés tels quels : leur mixage, sans nouveau test.
  const kept = !test && sound.chosen?.id === 'keep' ? previous?.audio : undefined;
  const lockbarPair = test?.lockbarPair ?? kept?.lockbarPair;
  // Emplacements entendus par paire : ceux du test fait ici, sinon ceux des réglages gardés.
  const places = test ? { ...sound.places } : kept?.places;
  // Haut-parleurs de l'écran du playfield, l'un côté joueur : l'avant-arrière, le canal côté joueur.
  const answer = frontRearAnswer();
  const lockbarChannel = answer === 'left' || answer === 'right' ? answer : kept?.playfieldMode === 'frontrear' ? kept.lockbarChannel : undefined;
  const frontRear = answer === 'left' || answer === 'right';
  return {
    outputs: audio.filter((o) => ids.has(o.endpointId)).map((o) => toAudioOutput(o, displays)),
    roles: { ...sound.roles },
    playfieldMode: frontRear ? 'frontrear' : (test?.playfieldMode ?? kept?.playfieldMode ?? 'stereo'),
    ...(lockbarPair && { lockbarPair }),
    ...(lockbarChannel && { lockbarChannel }),
    ...(places && Object.keys(places).length > 0 && { places }),
    // Le choix des jeux sans choix de sortie n'a de sens qu'avec deux sorties distinctes.
    ...(sound.gameOutput && gameOutputChoosable(sound.roles) && { gameOutput: sound.gameOutput }),
  };
}

/** Paires qu'on fait sonner en coups graves : tout sauf l'avant (fronton), où les bips suffisent. */
const bassPair = (pair: SpeakerPair): boolean => pair !== 'front';

/**
 * Deux écrans identiques donnent deux sorties de même nom : Chromium ne les distingue que par leur
 * rang. « rank » : la place de cette sortie parmi celles qui portent son nom (ordre des sorties lues),
 * « same » : combien en portent ce nom. La fenêtre des sons joue alors la sortie de même rang, pas
 * toujours la première (deux tests sonnant au même endroit).
 */
function sameNameRank(output: ObservedAudioOutput): { rank: number; same: number } {
  return soundTarget(audio, output);
}

/** Son à jouer pour l'étape en cours : les bips d'une sortie, d'une paire de haut-parleurs, ou rien. */
function wantedSound(): { kind: string; key: string; [field: string]: unknown } {
  const sound = wizard.sound;
  // Pendant « Quitter sans enregistrer ? » et la sortie : silence.
  if (wizard.quit || wizard.leaving) return { kind: 'stop', key: '' };
  if (wizard.phase === 'sound' && sound) {
    const output = sound.outputs[sound.index]!;
    return { kind: 'output', key: `sortie:${output.endpointId}`, friendlyName: output.friendlyName, ...sameNameRank(output), beeps: sound.index + 1 };
  }
  if (askingGameOutput()) return { kind: 'stop', key: '' };
  const output = playfieldAudio();
  if (askingFrontRear() && output) {
    // Le seul canal gauche : d'où il vient dit où sont les haut-parleurs de l'écran.
    return {
      kind: 'channel',
      key: `avant-arriere:${output.endpointId}`,
      friendlyName: output.friendlyName,
      ...sameNameRank(output),
      channels: Math.max(2, output.channels),
      left: 0,
      right: 1,
      only: 'left',
    };
  }
  if (wizard.phase === 'channels' && sound && output && !sound.stereoCard) {
    const pair = speakerPairsOf(output)[sound.pairIndex]!;
    return {
      kind: 'channel',
      key: `canaux:${output.endpointId}:${pair.pair}`,
      friendlyName: output.friendlyName,
      ...sameNameRank(output),
      channels: output.channels,
      left: pair.left,
      right: pair.right,
      // Arrière et côtés : les exciters (petits transducteurs) reçoivent des coups graves à compter, pas des bips.
      bass: bassPair(pair.pair),
    };
  }
  return { kind: 'stop', key: '' };
}

/** Envoie le son de l'étape à la première fenêtre, seulement quand il change. */
function updateSound(): void {
  const command = wantedSound();
  const json = JSON.stringify(command);
  if (json === soundSent.json) return;
  soundSent = { json, key: command.key };
  soundStatus = undefined;
  // Sans opérateur, chaque son demandé laisse sa trace, même si la fenêtre n'a pas le temps de répondre.
  if (process.env.CYBERPINBALL_AUTOPILOT && command.kind !== 'stop') console.log(`Son demandé ${command.key} (rang ${String(command.rank)} sur ${String(command.same)})`); // i18n-ignore : console de l'autopilote
  windows.find((w) => !w.isDestroyed())?.webContents.send('sound', command);
}

/** Ce qui a empêché de jouer le son, d'après le compte rendu de la fenêtre des sons. */
function soundNotice(): string | undefined {
  const status = soundStatus;
  if (!status) return undefined;
  if (status.ok) {
    return status.homonyms && status.homonyms > 1
      ? t('{n} sorties portent ce nom : le son peut venir de l’autre, et VPX prendra la dernière.', { n: status.homonyms })
      : undefined;
  }
  switch (status.reason) {
    case 'not-found':
      return t('Electron ne trouve pas cette sortie sous ce nom : aucun son joué. Réponds quand même si tu sais où elle est branchée.');
    case 'no-labels':
      return t('Electron ne donne pas le nom des sorties audio : aucun son joué.');
    case 'channels':
      return t('Electron n’a ouvert que {n} canaux sur cette sortie : ces haut-parleurs ne peuvent pas être testés : choisis « Rien entendu ».', { n: status.maxChannels ?? 0 });
    default:
      return t('Le son n’a pas pu être joué ({detail}).', { detail: status.detail ?? status.reason ?? '' });
  }
}

/** Rôle actuel d'une sortie, en clair. */
function audioRoleLabel(id: string): string {
  const roles = wizard.sound?.roles ?? {};
  const backglass = roles.backglass === id;
  const playfield = roles.playfield === id;
  return backglass && playfield ? t('fronton et plateau') : backglass ? t('fronton') : playfield ? t('plateau') : t('aucun rôle');
}

/** Lignes du récapitulatif pour le son. */
function audioSummary(): string[] {
  const model = buildAudio();
  if (!model) return [t('Son : aucune sortie audio proposée, étape passée')];
  const line = (role: (typeof AUDIO_ROLES)[number]) => {
    const output = audioById(model.roles[role.id]);
    if (!output) return t('{role} : aucune sortie choisie, sortie par défaut de Windows', { role: role.label });
    const screen = audioScreen(output, displays);
    const where = screen ? t(', écran {n}', { n: displays.indexOf(screen) + 1 }) : '';
    if (role.id === 'backglass') return t('{role} : {output}{where}', { role: role.label, output: output.friendlyName, where });
    const supported = vpxFrontRearSound();
    const sound3D = vpxSound3D(model, output.channels, supported);
    if (model.playfieldMode === 'frontrear') {
      // « Plateau : Haut-parleurs (iiyama …), avant-arrière, la gauche de ton côté (Sound3D 6) ».
      const side = model.lockbarChannel === 'right' ? t('la droite de ton côté') : t('la gauche de ton côté');
      return supported
        ? t('{role} : {output}{where}, avant-arrière, {side} (Sound3D {sound3D})', { role: role.label, output: output.friendlyName, where, side, sound3D })
        : t('{role} : {output}{where}, avant-arrière demandé, stéréo avec ce VPX (Sound3D {sound3D})', { role: role.label, output: output.friendlyName, where, sound3D });
    }
    return t('{role} : {output}{where}, {channels}, {mode} (Sound3D {sound3D})', {
      role: role.label,
      output: output.friendlyName,
      where,
      channels: channelsLabel(output.channels),
      mode: PLAYFIELD_MODE_LABELS[model.playfieldMode],
      sound3D,
    });
  };
  const lines = AUDIO_ROLES.map(line);
  if (!gameOutputChoosable(model.roles)) return lines;
  const choice = model.gameOutput === 'playfield' ? t('plateau') : model.gameOutput === 'backglass' ? t('fronton') : t('automatique');
  return [...lines, t('Jeux sans choix de sortie : {choice}', { choice })];
}

/** Un rôle passé faute d'écran à proposer (ni affecté, ni « aucun écran ») est sauté aussi en revenant. */
const roleAnswered = (i: number): boolean => wizard.assignments[ROLES[i]!.id] !== undefined || wizard.unassigned.has(ROLES[i]!.id);

function goBack(): void {
  wizard.phase = 'assign';
  wizard.notice = undefined;
  wizard.roleIndex = Math.max(0, Math.min(wizard.roleIndex, ROLES.length) - 1);
  const answered = roleAnswered;
  while (wizard.roleIndex > 0 && !answered(wizard.roleIndex)) wizard.roleIndex--;
  const role = ROLES[wizard.roleIndex]!;
  wizard.unassigned.delete(role.id);
  const current = wizard.assignments[role.id];
  const zone = role.id === 'playfield' ? undefined : wizard.zones[role.id];
  delete wizard.assignments[role.id];
  if (role.id !== 'playfield') delete wizard.zones[role.id];
  const kind = role.id === 'dmd' ? wizard.dmdKind?.kind : undefined;
  if (role.id === 'dmd') wizard.dmdKind = undefined;
  // Le rôle qui lui avait cédé une part de son écran le retrouve entier.
  for (const r of ANCILLARY_ROLES) if (r !== role.id && wizard.assignments[r] === current) delete wizard.zones[r];
  const at = roleOptions().findIndex((o) => !o.free && !o.none && o.display === current && (zone ? Boolean(o.zone && sameZone(o.zone, zone)) : !o.zone) && (!kind || !o.dmdKind || o.dmdKind === kind));
  wizard.option = at >= 0 ? at : defaultOption();
}

/**
 * Début de l'assistant, ou de l'étape refaite seule ; Exit au récapitulatif y revient.
 * Une étape seule part du modèle enregistré : rôles, écrans, bord des flippers.
 */
function startMode(): void {
  restart();
  switch (only?.id) {
    case undefined:
      return startButtons(true);
    case 'boutons':
      return startButtons(true);
    case 'interface':
      return startCapture(INTERFACE_KEYS, true);
    case 'lanceur':
      return startPlunger();
    case 'tilt':
      return startTilt();
    case 'essai':
      return startButtonTest();
    case 'disposition':
      return startArrangeOnly();
    case 'ecrans':
      return;
    case 'playfield':
      loadAssignments();
      return startLayout();
    case 'son':
      loadAssignments();
      return startSound();
  }
}

/** Rôles du modèle enregistré, ramenés aux écrans branchés. */
function loadAssignments(): void {
  for (const { id } of ROLES) {
    const fp = previous!.roles[id];
    const index = displays.findIndex((d) => fp && fingerprintOf(d).key === fp);
    if (index >= 0) wizard.assignments[id] = index;
  }
  wizard.zones = structuredClone(previous!.zones ?? {});
  const dmdScreenKey = previous!.roles.dmd;
  wizard.dmdKind = previous!.dmdKind && dmdScreenKey ? { kind: previous!.dmdKind, screen: dmdScreenKey } : undefined;
}

function restart(): void {
  // Les boutons relevés restent : « recommencer » ne refait que les écrans et le son.
  const buttons = wizard ? wizard.buttons : previous?.buttons;
  const navigation = wizard ? wizard.navigation : previous?.navigation;
  const analog = wizard ? wizard.analog : previous?.analog;
  const tilt = wizard ? wizard.tilt : previous?.tilt;
  KEYS = wizardKeys({ buttons, navigation });
  stopPlungerTimer();
  stopTiltTimer();
  stopButtonTestTimer();
  wizard = {
    buttons,
    navigation,
    analog,
    tilt,
    sound: undefined,
    phase: 'assign',
    roleIndex: 0,
    option: 0,
    assignments: {},
    zones: {},
    unassigned: new Set(),
    unused: unusedScreensOf(previous),
    // Après une rotation dans cette session, le bord choisi reste celui de l'image actuelle.
    flipperEdge: wizard?.flipperEdge ?? previousEdge() ?? 'bottom',
    diagonal: DIAGONAL.fallback,
  };
  wizard.option = defaultOption();
}

/** Bord enregistré, ramené à l'orientation actuelle de l'écran du playfield s'il est branché. */
function previousEdge(): FlipperEdge | undefined {
  if (!previous) return undefined;
  const fp = previous.roles.playfield;
  const display = displays.find((d) => fp && fingerprintOf(d).key === fp);
  return display ? currentFlipperEdge(previous, display) : previous.playfield?.flipperEdge;
}

function freeDisplays(): number[] {
  const taken = new Set(Object.values(wizard.assignments));
  return displays.map((_, i) => i).filter((i) => !taken.has(i));
}

/**
 * Une réponse à « quel écran affiche le … ? » : un écran libre entier, ou, pour le
 * DMD, une part d'un écran déjà pris, quand la borne n'a pas d'écran pour lui ou
 * qu'on préfère le regrouper : le bas de l'écran du backglass, ou une incrustation
 * dans le playfield. La fenêtre DMD de VPX superpose le FullDMD (fond) et le DMD
 * de la ROM : la bande du bas se propose aux deux formes.
 */
interface RoleOption {
  display: number;
  /** Absente : l'écran entier. */
  zone?: ScreenZone;
  /** Zone laissée au rôle qui occupait déjà l'écran (le backglass, au-dessus du DMD). */
  host?: { role: AncillaryRoleId; zone: ScreenZone };
  /** Disposition, pour une part d'écran : « … en bas, sous le Backglass (4:1) ». */
  label?: string;
  /** « Placer librement… » : l'éditeur de disposition sur ce rôle, posé d'abord sur cet écran. */
  free?: boolean;
  /** Rôle dmd : FullDMD ou DMD seul, ce que dit cette réponse. */
  dmdKind?: DmdKind;
  /** « Aucun écran » : dernière réponse d'un rôle facultatif, la seule que les boutons de la borne atteignent. */
  none?: boolean;
}

/**
 * Réponses proposées au rôle en cours. Pour un rôle annexe, la dernière est toujours
 * « Placer librement… » : l'éditeur de disposition, puis retour à l'assistant. Sans
 * aucun écran à proposer, le rôle est passé.
 */
function roleOptions(): RoleOption[] {
  const role = ROLES[wizard.roleIndex];
  const options = placedOptions();
  if (role && role.id !== 'playfield' && options.length) options.push({ display: freeTarget(role.id as AncillaryRoleId), label: t('placer librement…'), free: true });
  if (role && !role.required && options.length) options.push({ display: 0, label: t('aucun écran'), none: true });
  return options;
}

/** Écran où « Placer librement… » pose d'abord le rôle : le sien enregistré, un écran libre, sinon celui du backglass ou du playfield. */
function freeTarget(role: AncillaryRoleId): number {
  const fp = previous?.roles[role];
  const known = displays.findIndex((d) => fp && fingerprintOf(d).key === fp);
  return known >= 0 ? known : (freeDisplays()[0] ?? wizard.assignments.backglass ?? wizard.assignments.playfield ?? 0);
}

/** Écrans entiers libres et, pour le DMD, les parts d'écran toutes faites. */
function placedOptions(): RoleOption[] {
  const role = ROLES[wizard.roleIndex];
  if (role?.id !== 'dmd') return freeDisplays().map((display) => ({ display }));
  // Placé librement sans type connu (askDmdKind) : d'abord les deux réponses pour cette place.
  const placed = wizard.placedDmd;
  const placedFree = placed && !Object.entries(wizard.assignments).some(([r, d]) => r !== 'dmd' && r !== 'backglass' && d === placed.display);
  const options: RoleOption[] = placed && placedFree
    ? (['fulldmd', 'dmd'] as const).map((dmdKind) => ({ display: placed.display, zone: placed.zone, label: t('dans la zone placée'), dmdKind }))
    : [];
  // Un écran large libre : FullDMD sur tout l'écran, ou DMD seul en bande (découpe du panneau
  // des haut-parleurs). Un écran déjà 4:1 : DMD seul.
  options.push(...freeDisplays().flatMap((display): RoleOption[] => {
    const size = displays[display]!.bounds;
    if (Math.max(size.width, size.height) / Math.min(size.width, size.height) >= DMD_RATIO_THRESHOLD) return [{ display, dmdKind: 'dmd' }];
    return [
      { display, dmdKind: 'fulldmd' },
      { display, zone: centeredDmdBand(size), dmdKind: 'dmd', label: t('en bande 4:1 au centre') },
    ];
  }));
  const backglass = wizard.assignments.backglass;
  if (backglass !== undefined && !wizard.zones.backglass) {
    const size = displays[backglass]!.bounds;
    for (const [ratio, kind, label] of [
      [4, 'dmd', t('en bas, sous le Backglass (4:1)')],
      [16 / 9, 'fulldmd', t('en bas, sous le Backglass (16:9)')],
    ] as const) {
      const split = splitBackglassDmd(size, ratio);
      options.push({ display: backglass, zone: split.dmd, host: { role: 'backglass', zone: split.backglass }, label, dmdKind: kind });
    }
  }
  const playfield = wizard.assignments.playfield;
  if (playfield !== undefined) {
    const zone = embeddedDmdZone(displays[playfield]!.bounds, wizard.flipperEdge);
    options.push({ display: playfield, zone, label: t('incrusté dans le playfield'), dmdKind: 'dmd' });
  }
  // Disposition enregistrée, peut-être retouchée dans VPX depuis : proposée telle quelle.
  const saved = savedOption(role.id);
  if (saved && !options.some((o) => o.display === saved.display && o.zone && sameZone(o.zone, saved.zone!))) options.push(saved);
  return options;
}

/** Part d'écran enregistrée pour ce rôle, si son écran est encore pris par le même rôle hôte. */
function savedOption(role: AncillaryRoleId): RoleOption | undefined {
  const zone = previous?.zones?.[role];
  const fp = previous?.roles[role];
  const display = displays.findIndex((d) => fp && fingerprintOf(d).key === fp);
  if (!zone || display < 0) return undefined;
  const dmdKind = role === 'dmd' && previous ? dmdKindOf(previous) : undefined;
  if (display === wizard.assignments.playfield) return { display, zone, label: t('incrusté dans le playfield, comme enregistré'), ...(dmdKind && { dmdKind }) };
  if (display !== wizard.assignments.backglass || wizard.zones.backglass) {
    // DMD seul sur son écran, dans une zone placée à la main : proposée telle quelle.
    if (role !== 'dmd' || !freeDisplays().includes(display)) return undefined;
    return { display, zone, label: t('comme enregistré'), ...(dmdKind && { dmdKind }) };
  }
  const host = previous?.zones?.backglass;
  return { display, zone, ...(host && { host: { role: 'backglass' as const, zone: host } }), label: t('sur cet écran avec le Backglass, comme enregistré'), ...(dmdKind && { dmdKind }) };
}

/** Écran (et part d'écran) du rôle dans le modèle existant, sinon le premier écran libre. */
function defaultOption(): number {
  const options = roleOptions();
  const role = ROLES[wizard.roleIndex];
  const fp = role && previous?.roles[role.id];
  const known = displays.findIndex((d) => fp && fingerprintOf(d).key === fp);
  const zone = role && role.id !== 'playfield' ? previous?.zones?.[role.id] : undefined;
  const kind = role?.id === 'dmd' && previous ? dmdKindOf(previous) : undefined;
  const exact = options.findIndex((o) => !o.free && !o.none && o.display === known && (zone ? Boolean(o.zone && sameZone(o.zone, zone)) : !o.zone) && (!kind || !o.dmdKind || o.dmdKind === kind));
  // Sinon le même écran : la zone du backglass, par exemple, dépend du choix fait ensuite pour le DMD.
  const sameScreen = options.findIndex((o) => !o.free && !o.none && o.display === known);
  return Math.max(0, exact >= 0 ? exact : sameScreen);
}

/**
 * FullDMD ou DMD seul : la réponse donnée pour l'écran du DMD, quelle que soit la zone que
 * l'éditeur lui donne ensuite (jamais redéduite de sa forme au pixel près, issue n° 3) ;
 * incrusté dans le playfield, un DMD seul. Sans réponse pour cet écran : d'après sa forme
 * seulement si elle ne laisse pas de doute (dmdKindQuestion), sinon rien, et la question se
 * pose (afterFreePlacement, Configuration de la borne > Écran du DMD).
 */
function wizardDmdKind(roles: Cabinet['roles'], zones: Cabinet['zones']): DmdKind | undefined {
  if (!roles.dmd) return undefined;
  const cabinet: Cabinet = { version: 1, screens: displays.map(toPhysicalScreen), roles, ...(zones && { zones }), vpx: { iniPath: '' }, updatedAt: '' };
  const choices = dmdKindChoices(cabinet);
  if (choices.length === 1) return choices[0];
  const chosen = wizard.dmdKind;
  if (chosen && chosen.screen === roles.dmd) return chosen.kind;
  return dmdKindQuestion(cabinet) ? undefined : dmdKindOf(cabinet);
}

/** Nom d'un rôle dans l'assistant : « FullDMD » pour le DMD quand c'en est un (réponse ou forme de sa zone). */
function wizardRoleLabel(role: RoleId): string {
  const label = ROLES.find((r) => r.id === role)!.label;
  if (role !== 'dmd' || wizard.assignments.dmd === undefined) return label;
  const roles = { dmd: fingerprintOf(displays[wizard.assignments.dmd]!).key };
  return dmdKindLabel(wizardDmdKind(roles, wizard.zones.dmd ? { dmd: wizard.zones.dmd } : undefined));
}

function buildCabinet(): Cabinet {
  const roles: Cabinet['roles'] = {};
  for (const [role, index] of Object.entries(wizard.assignments) as [RoleId, number][]) {
    roles[role] = fingerprintOf(displays[index]!).key;
  }
  const audioModel = buildAudio();
  const zones = Object.keys(wizard.zones).length ? { ...wizard.zones } : undefined;
  const dmdKind = wizardDmdKind(roles, zones);
  return {
    version: 1,
    screens: displays.map(toPhysicalScreen),
    roles,
    ...(zones && { zones }),
    ...(dmdKind && { dmdKind }),
    ...(wizard.unused === 'windows' && { unusedScreens: wizard.unused }),
    playfield: playfieldLayout(),
    ...(audioModel && { audio: audioModel }),
    ...(wizard.buttons && { buttons: wizard.buttons }),
    ...(wizard.navigation && { navigation: withoutInGameClashes(wizard.navigation, wizard.buttons) }),
    ...(wizard.analog && { analog: wizard.analog }),
    ...(wizard.tilt && { tilt: wizard.tilt }),
    vpx: { iniPath: targetIni() },
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Bord des flippers et taille : la taille saisie n'est gardée que si elle diffère de celle de l'EDID.
 * Écran tourné pour VPX : l'orientation de jeu, que le menu redonnera à chaque démarrage, Windows
 * gardant la sienne.
 */
function playfieldLayout(): NonNullable<Cabinet['playfield']> {
  const playfield = playfieldDisplay();
  const fromEdid = edidDiagonal(playfield);
  const manualSizeCm = playfield && wizard.diagonal !== fromEdid ? sizeFromDiagonal(wizard.diagonal, playfield) : undefined;
  const origin = playfield && orientation.origin(fingerprintOf(playfield).key);
  const windowsRotation = playfield && playfieldWindowsRotation({ display: playfield, origin, edge: wizard.flipperEdge, previous });
  return { flipperEdge: wizard.flipperEdge, ...(manualSizeCm && { manualSizeCm }), ...(windowsRotation !== undefined && { windowsRotation }) };
}

/**
 * VPinballX.ini que l'assistant va écrire : celui de la configuration active, ou
 * celui de la configuration qu'il va créer (--nouvelle-configuration).
 */
function targetIni(): string {
  if (!NEW_CONFIGURATION || created) return activeVpxIni(loc);
  const draft = { screens: displays.map(toPhysicalScreen) } as Cabinet;
  return configIniPath(loc.vpxIni, addConfiguration(loadCabinetSet(loc.dataDir), draft).configuration);
}

function save(): void {
  // Premier enregistrement de la borne (aucune configuration avant) : l'assistant de premier lancement.
  const firstLaunch = !previous && !NEW_CONFIGURATION;
  const built = buildCabinet();
  const cabinet = NEW_CONFIGURATION && !created ? createConfiguration(loc.dataDir, loc.vpxIni, built, displays) : built;
  if (cabinet === built) saveCabinet(loc.dataDir, cabinet);
  else created = (cabinet as CabinetConfiguration).id;
  previous = cabinet;
  const configuration = loadCabinet(loc.dataDir)!;
  const iniPath = configIniPath(loc.vpxIni, configuration);
  // Enregistrer l'assistant, c'est reprendre la main sur toutes les clés gérées.
  const { plan, report } = syncVpxIni(loc.dataDir, iniPath, cabinet, displays, profile, true, audio);
  wizard.phase = 'done';
  wizard.result = {
    lines: summarizeChanges(plan.changes),
    findings: [
      {
        severity: 'info',
        message: created
          ? t('Nouvelle configuration « {name} », avec son propre VPinballX.ini : renomme-la dans Menu système > Ma borne > Configuration de la borne > Configurations de la borne.', { name: configuration.name })
          : t('Configuration « {name} » mise à jour.', { name: configuration.name }),
      },
      ...channelNotices(),
      // Jamais d'exclusion d'antivirus posée à l'installation : la mesure des parties désigne d'abord la cause (performances.ts).
      ...(firstLaunch ? [{ severity: 'info' as const, message: antivirusFirstLaunchNotice() }] : []),
      ...plan.findings,
    ],
    iniPath,
    backup: report?.backup,
  };
}

/**
 * Version courte du diff pour l'écran : les clés qui décident de l'écran, de
 * l'activation de chaque fenêtre et du cadrage en détail, le reste seulement compté.
 */
function summarizeChanges(changes: VpxChange[], inputDetail = false): string[] {
  if (changes.length === 0) return [t('Aucune modification : VPinballX.ini est déjà à jour.')];
  const inputs = changes.filter((c) => c.section === 'Input');
  const important = changes.filter((c) => c.section !== 'Input' && /(Display|Output|BGSet|ScreenWidth|ScreenHeight|CabinetAutofitMode|SoundDevice|SoundDeviceBG|Sound3D|SimulatedPlumb|PlumbThresholdAngle)$/.test(c.key));
  const others = changes.length - important.length - inputs.length;
  const lines = formatChanges(important);
  if (inputDetail) lines.push(...inputLines(inputs));
  else if (inputs.length) lines.push(tn(inputs.length, '+ {n} touche des boutons ([Input] Mapping.*)', '+ {n} touches des boutons ([Input] Mapping.*)'));
  if (others > 0) lines.push(tn(others, '+ {n} réglage de position, de taille, de plein écran ou de plugin', '+ {n} réglages de position, de taille, de plein écran ou de plugin'));
  return lines;
}

/** Clés [Input] modifiées, regroupées par valeur : « LeftFlipper, LeftStagedFlipper, UILeft → Key;4 ». */
function inputLines(changes: VpxChange[]): string[] {
  const byValue = new Map<string, string[]>();
  for (const c of changes) byValue.set(c.value, [...(byValue.get(c.value) ?? []), c.key.replace(/^Mapping\./, '')]);
  return [...byValue].map(([value, actions]) => `[Input] ${actions.join(', ')} → ${value || t('(défaut de VPX)')}`);
}

/** Relance l'application sans --assistant : elle ouvre alors le menu des tables. */
function continueToTables(): boolean {
  // VPX s'installe encore : relancer le menu couperait le téléchargement. Il s'ouvre à la fin (afterVpx).
  if (menuWaitsForVpx(vpxPrep)) {
    continueAfterVpx = true;
    broadcast();
    return true;
  }
  // Le nouveau processus met plusieurs secondes à peindre ses fenêtres : l'écran dit « en cours » jusqu'à ce que celui-ci soit remplacé.
  void pending
    .runDeferred(t('Ouverture du front-end…'), () => {
      relaunchCovered(process.argv.slice(1).filter((a) => !WIZARD_FLAGS.includes(a)));
      return new Promise<void>(() => undefined);
    })
    .catch((error: unknown) => console.warn('Relance vers le front-end en échec :', error)); // i18n-ignore : journal
  return true;
}

/** Fin de l'autopilote. */
function quit(): boolean {
  stopCountdown();
  stopButtonsCountdown();
  stopQuitCountdown();
  stopHold();
  restoreOrientation();
  app.quit();
  return true;
}

/** Comme Windows : une orientation non confirmée n'est pas gardée. */
function restoreOrientation(): void {
  const flip = wizard.flip;
  const index = wizard.assignments.playfield;
  wizard.flip = undefined;
  // En cas d'échec, la sortie (display-orientation.ts) rend de toute façon l'orientation d'origine.
  if (flip && index !== undefined) orientation.want(fingerprintOf(displays[index]!).key, flip.from);
}

/** Ce que doit afficher l'écran n° index, selon l'étape de l'assistant. */
/**
 * Parts de cet écran à dessiner pendant l'affectation des rôles : celles déjà
 * attribuées, et celle de la disposition proposée (avec la part qu'elle laisse au
 * rôle hôte). En fractions de l'image Windows, jamais pivotées : comme dans VPX.
 */
// ---------------------------------------------------------------------------
// Étape « Disposition » (arrange.ts) : la zone de chaque rôle sur son écran.

function arrangeHost(): ArrangeHost {
  // Au fil de l'assistant, les rôles viennent d'être attribués sur les écrans présents.
  return { displays, assignments: wizard.assignments, zones: wizard.zones, keys: KEYS, roleLabel: wizardRoleLabel, ...(arrangeOnly && { unplugged: unpluggedRoles() }) };
}

/** Rôles du modèle enregistré dont l'écran n'est pas branché, avec le nom de cet écran. */
function unpluggedRoles(): Partial<Record<RoleId, string>> {
  const present = new Set(displays.map((d) => fingerprintOf(d).key));
  const out: Partial<Record<RoleId, string>> = {};
  for (const { id } of ROLES) {
    const fp = previous?.roles[id];
    if (fp && !present.has(fp)) out[id] = previous!.screens.find((s) => s.fingerprint === fp)?.label ?? fp;
  }
  return out;
}

/** Au journal : ce que l'étape ouverte ne peut pas régler faute d'écran. */
function logUnplugged(): void {
  for (const [role, screen] of Object.entries(unpluggedRoles())) console.warn(`Assistant : écran du rôle ${role} non branché (${screen})`); // i18n-ignore : journal
}

/** --playfield sans l'écran du playfield : le dire, sur le premier écran, et proposer de quitter. */
function missingPlayfieldView<T extends object>(index: number, base: T) {
  if (index !== 0) return { ...base, highlight: false, prompt: '', step: t('Réglage du playfield en cours') };
  const screen = unpluggedRoles().playfield ?? t('aucun écran');
  return {
    ...base,
    highlight: true,
    prompt: t('Écran du playfield non branché'),
    step: t("L'écran du playfield ({screen}) n'est pas branché : rebranche-le puis rouvre ce réglage, ou choisis le nouvel écran dans Menu système > Ma borne > Configuration de la borne > Écrans > Écrans et rôles.", { screen }),
    notice: undefined,
    hint: t('{confirm} ou {exit} : quitter sans rien changer', navNames()),
    actions: controls([{ role: 'exit', label: t('Quitter'), primary: true }]),
  };
}

/** Après l'orientation, ou en revenant du son : l'éditeur, sur « Terminer » pour passer d'un Start. */
function startArrangeStep(): void {
  wizard.phase = 'arrange';
  wizard.notice = undefined;
  wizard.arrange ??= startArrange(arrangeHost());
}

/** --disposition : rôles et zones du modèle enregistré, ramenés aux écrans branchés. */
function startArrangeOnly(): void {
  loadAssignments();
  wizard.flipperEdge = previousEdge() ?? 'bottom';
  wizard.phase = 'arrange';
  logUnplugged();
  wizard.arrange = startArrange(arrangeHost(), t('Enregistrer'));
}

function afterArrange(outcome: ArrangeOutcome): void {
  if (wizard.free) return afterFreePlacement(outcome);
  if (outcome === 'done') {
    if (arrangeOnly) saveStep();
    else if (only) wizard.phase = 'summary';
    else startSound();
  } else if (outcome === 'back') {
    // Disposition seule : rien avant l'éditeur, Exit propose de quitter sans enregistrer.
    if (arrangeOnly) askQuit();
    else {
      wizard.arrange = undefined;
      if (only) backToRoles();
      else wizard.phase = 'size'; // assistant complet : l'orientation, juste avant
    }
  }
}

/**
 * « Placer librement… » sur un rôle annexe : l'éditeur de disposition, ce rôle choisi,
 * posé d'abord sur freeTarget ; « Revenir à l'assistant » garde la disposition et passe
 * au rôle suivant, Exit revient à la question telle qu'elle était.
 */
function startFreePlacement(role: AncillaryRoleId, display: number): void {
  wizard.free = { role, option: wizard.option, assignments: { ...wizard.assignments }, zones: structuredClone(wizard.zones), dmdKind: wizard.dmdKind };
  // Placé à la main : le type déjà dit pour cet écran est gardé, quelle que soit la zone ;
  // sinon il se demande au retour (afterFreePlacement), jamais déduit de la forme dessinée.
  if (role === 'dmd') {
    const screen = fingerprintOf(displays[display]!).key;
    const known = wizard.dmdKind?.screen === screen ? wizard.dmdKind.kind : previous?.roles.dmd === screen ? previous.dmdKind : undefined;
    wizard.dmdKind = known && { kind: known, screen };
    wizard.placedDmd = undefined;
  }
  wizard.assignments[role] = display;
  wizard.unassigned.delete(role);
  // Sa place enregistrée sur ce même écran, sinon l'écran entier.
  const saved = previous?.zones?.[role];
  if (saved && previous?.roles[role] === fingerprintOf(displays[display]!).key) wizard.zones[role] = saved;
  else delete wizard.zones[role];
  wizard.phase = 'arrange';
  wizard.notice = undefined;
  // Ce rôle choisi, le curseur sur la ligne « Zone ».
  wizard.arrange = startArrange(arrangeHost(), t('Revenir à l’assistant'), { role, item: 'role' });
}

function afterFreePlacement(outcome: ArrangeOutcome): void {
  const free = wizard.free!;
  if (outcome !== 'done' && outcome !== 'back') return;
  wizard.free = undefined;
  wizard.arrange = undefined;
  wizard.phase = 'assign';
  if (outcome === 'back') {
    wizard.assignments = free.assignments;
    wizard.zones = free.zones;
    wizard.dmdKind = free.dmdKind;
    wizard.option = free.option;
    return;
  }
  // « Aucun écran » choisi dans l'éditeur : le rôle n'a pas d'écran.
  if (wizard.assignments[free.role] === undefined) wizard.unassigned.add(free.role);
  else if (free.role === 'dmd' && askDmdKind()) return;
  nextRole();
}

/**
 * DMD placé librement dans une part d'écran sans que son type soit connu : au lieu de le
 * déduire de la forme dessinée (1280 × 480 DMD, 1280 × 481 FullDMD : issue n° 3), l'assistant
 * repose la question du DMD avec deux réponses pour cette place, « FullDMD » et « DMD seul »
 * (placedOptions). Faux si le type est connu ou sans doute possible.
 */
function askDmdKind(): boolean {
  const display = wizard.assignments.dmd;
  const zone = wizard.zones.dmd;
  if (display === undefined || !zone || isFullZone(zone)) return false;
  const roles = { dmd: fingerprintOf(displays[display]!).key, ...(wizard.assignments.playfield !== undefined && { playfield: fingerprintOf(displays[wizard.assignments.playfield]!).key }) };
  const cabinet: Cabinet = { version: 1, screens: displays.map(toPhysicalScreen), roles, zones: { dmd: zone }, vpx: { iniPath: '' }, updatedAt: '' };
  if (dmdKindChoices(cabinet).length < 2) return false;
  if (wizard.dmdKind?.screen === roles.dmd) return false;
  wizard.placedDmd = { display, zone };
  delete wizard.assignments.dmd;
  delete wizard.zones.dmd;
  wizard.option = 0;
  return true;
}

/** Ce que la synchronisation dira de la disposition en cours (chevauchements, incrustation couchée…). */
function arrangeFindings(): SyncFinding[] {
  const preview = arrangeOnly ? arrangeCabinet() : buildCabinet();
  const observed: Partial<Record<RoleId, ObservedDisplay>> = {};
  for (const [role, i] of Object.entries(wizard.assignments) as [RoleId, number][]) {
    const display = displays[i];
    if (display) observed[role] = display;
  }
  return zoneFindings(preview, observed);
}

/**
 * Modèle enregistré, avec les rôles et les zones de l'éditeur ; les écrans branchés
 * s'y ajoutent. Un rôle dont l'écran est seulement débranché garde son écran : seul
 * « Aucun écran », choisi sur un écran branché, le retire.
 */
function arrangeCabinet(): Cabinet {
  const saved = previous!;
  const observed = new Set(displays.map((d) => fingerprintOf(d).key));
  const roles: Cabinet['roles'] = {};
  for (const [role, fp] of Object.entries(saved.roles) as [RoleId, string][]) if (!observed.has(fp)) roles[role] = fp;
  for (const [role, index] of Object.entries(wizard.assignments) as [RoleId, number][]) roles[role] = fingerprintOf(displays[index]!).key;
  const known = new Set(saved.screens.map((sc) => sc.fingerprint));
  const screens = [...saved.screens, ...displays.map(toPhysicalScreen).filter((sc) => !known.has(sc.fingerprint))];
  const zones = Object.keys(wizard.zones).length ? { ...wizard.zones } : undefined;
  // Le fichier de la configuration active, comme pour les boutons seuls.
  const next: Cabinet = { ...saved, screens, roles, zones, vpx: { iniPath: activeVpxIni(loc) }, updatedAt: new Date().toISOString() };
  // Zone du DMD inchangée : son type aussi (une configuration ambiguë reste à trancher) ; changée : sa forme.
  const dmdKind = dmdKindAfterArrange(saved, next);
  if (dmdKind) next.dmdKind = dmdKind;
  else delete next.dmdKind;
  return next;
}

function zonesView(index: number, option: RoleOption | undefined) {
  if (wizard.phase !== 'assign') return [];
  const role = ROLES[wizard.roleIndex];
  const parts: { label: string; zone: ScreenZone; candidate: boolean }[] = [];
  const proposed = option?.display === index && option.zone ? option : undefined;
  for (const r of ANCILLARY_ROLES) {
    if (wizard.assignments[r] !== index) continue;
    const zone = (proposed?.host?.role === r ? proposed.host.zone : wizard.zones[r]) ?? (proposed ? FULL_ZONE : undefined);
    if (zone) parts.push({ label: wizardRoleLabel(r), zone, candidate: false });
  }
  if (proposed && role) parts.push({ label: proposed.dmdKind ? dmdKindLabel(proposed.dmdKind) : role.label, zone: proposed.zone!, candidate: true });
  return parts;
}

/** Étape obligatoire : la raison, à la place du bouton « Passer ». */
const requiredNotice = (id: WizardStepId) => t('Étape obligatoire : {why}', { why: wizardStepInfo(id).why ?? '' });

/** À quoi sert une étape facultative, en mots de débutant (wizardsteps.ts). */
const explainOf = (id: WizardStepId) => wizardStepInfo(id).explain;

/** Étape facultative en cours dans l'assistant complet, celle qu'on peut passer. */
function skippableStepNow(): WizardStep | undefined {
  if (only || wizard.leaving || wizard.free) return undefined;
  switch (wizard.phase) {
    case 'plunger':
      return wizardStepInfo('lanceur');
    case 'tilt':
      return wizardStepInfo('tilt');
    case 'arrange':
      return wizardStepInfo('disposition');
    case 'setups':
    case 'sound':
    case 'channels':
      return wizardStepInfo('son');
    default:
      return undefined;
  }
}

/**
 * La vue de l'écran, plus « Passer cette étape (je la ferai plus tard) » sur une étape facultative :
 * à la souris, sans touche de la borne ; ce que fait la passer, et ce qu'elle sert, sont dits dessous.
 */
function viewFor(index: number) {
  const view = viewForPhase(index);
  const step = skippableStepNow();
  const shown = view as unknown as { highlight?: boolean; actions?: unknown[]; hint?: string };
  if (!step || !shown.highlight) return view;
  const skip = { id: 'skipStep', label: skipStepLabel(), keys: '', act: { type: 'skipStep' }, reason: step.skipEffect, selected: false };
  return { ...view, actions: [...(shown.actions ?? []), skip] };
}

function viewForPhase(index: number) {
  const d = displays[index]!;
  const fp = fingerprintOf(d);
  // Premier rôle de l'écran (le playfield avant un DMD incrusté, le backglass avant le DMD du bas).
  const shown = (Object.entries(wizard.assignments) as [RoleId, number][]).filter(([, i]) => i === index).map(([r]) => r);
  const assignedRole = shown[0];
  const role = ROLES[wizard.roleIndex];
  const option = wizard.phase === 'assign' ? roleOptions()[wizard.option] : undefined;
  const base = {
    number: index + 1,
    color: COLORS[index % COLORS.length],
    name: describeDisplay(d),
    details:
      fp.strength === 'strong'
        ? t('{gdi} · {vpx} · empreinte forte', { gdi: d.gdiName, vpx: vpxDisplayId(d, profile.displayIdFormat) })
        : t('{gdi} · {vpx} · empreinte faible', { gdi: d.gdiName, vpx: vpxDisplayId(d, profile.displayIdFormat) }),
    // Rôle (identifiant) qui décide du panneau du récapitulatif dans screen.js.
    assignedRole,
    assignedLabel: shown.length ? formatList(shown.map(wizardRoleLabel)) : undefined,
    zones: zonesView(index, option),
    phase: wizard.phase,
    // Le retour au relevé par le joystick passe devant l'avis « touches gardées » : une borne à
    // Pinscape seul ne peut pas l'effacer d'un appui.
    notice: continueAfterVpx ? vpxNotice() : (joystickOffer() ?? wizard.notice ?? vpxNotice()),
    // Dès que le bord des flippers est connu, le playfield s'affiche droit pour le joueur.
    rotation: assignedRole === 'playfield' && wizard.phase !== 'assign' && wizard.phase !== 'unused' ? edgeRotation(wizard.flipperEdge) : 0,
  };

  // Sortie sans enregistrer : l'écran de sortie couvre tout, l'étape n'a plus rien à montrer
  // (une orientation remise n'a plus de compte à rebours).
  if (wizard.leaving) return { ...base, highlight: false, report: false, prompt: '', step: '', hint: '', notice: undefined };

  if (wizard.phase === 'buttonsChoice' || CAPTURE_PHASES.includes(wizard.phase)) return buttonsView(index, base);
  if (wizard.phase === 'plunger') return plungerViewFor(index, base);
  if (wizard.phase === 'tilt') return tiltViewFor(index, base);
  if (wizard.phase === 'buttonTest') return buttonTestViewFor(index, base);

  if (wizard.phase === 'orient' || wizard.phase === 'flip' || wizard.phase === 'size') {
    if (!playfieldDisplay()) return missingPlayfieldView(index, base);
    const isPlayfield = assignedRole === 'playfield';
    if (!isPlayfield) return { ...base, highlight: false, prompt: '', step: t('Réglage du playfield en cours') };
    if (wizard.phase === 'orient') {
      const edge = wizard.flipperEdge;
      const vpxEdge = vpxFlipperEdge(d, edge);
      // VPX ne sait pas tourner ses tables de ce côté : Start tourne l'écran dans Windows.
      const fix = wizard.keepEdge === edge ? undefined : vpxOrientationFix(d, edge);
      if (fix && wizard.flipWarning === edge) {
        const names = frontendNames(otherFrontends);
        const flip = fix.delta === 180;
        return {
          ...base,
          highlight: true,
          prompt: flip ? t('Retourner l’écran dans Windows ?') : t('Tourner l’écran dans Windows ?'),
          step: t("Flippers {edge} de l'image Windows", { edge: EDGE_LABELS[edge] }),
          notice:
            otherFrontends.length > 1
              ? t('{names} sont installés sur ce PC. L’orientation de l’écran est un réglage de Windows : la changer met aussi leurs tables et leur front-end à l’envers.', { names })
              : t('{names} est installé sur ce PC. L’orientation de l’écran est un réglage de Windows : la changer met aussi ses tables et son front-end à l’envers.', { names }),
          hint: flip
            ? t('{confirm} : retourner l’écran quand même · {exit} : garder l’orientation de Windows (tables à l’envers dans Cyber Pinball)', navNames())
            : t('{confirm} : tourner l’écran quand même · {exit} : garder l’orientation de Windows (tables à l’envers dans Cyber Pinball)', navNames()),
          actions: controls([
            { role: 'confirm', label: flip ? t('Retourner quand même') : t('Tourner quand même') },
            { role: 'exit', label: t('Garder l’orientation de Windows') },
          ]),
        };
      }
      return {
        ...base,
        details: requiredNotice('playfield'),
        highlight: true,
        prompt: t('Où sont les flippers ?'),
        step: t("Flippers {edge} de l'image Windows", { edge: EDGE_LABELS[edge] }),
        notice:
          base.notice ??
          (vpxEdge === edge
            ? undefined
            : fix
              ? fix.delta === 180
                ? t('VPX afficherait les tables flippers {edge} : {confirm} retourne l’écran dans Windows pour les mettre de ton côté.', { edge: EDGE_LABELS[vpxEdge], confirm: nav('confirm') })
                : t('VPX afficherait les tables flippers {edge} : {confirm} tourne l’écran dans Windows pour les mettre de ton côté.', { edge: EDGE_LABELS[vpxEdge], confirm: nav('confirm') })
              : t('VPX affichera les tables flippers {edge}, à l’envers pour toi.', { edge: EDGE_LABELS[vpxEdge] })),
        hint: t('{previous} / {next} : tourner jusqu’à lire ce texte à l’endroit, la bande de ton côté · {confirm} : {action} · {exit} : revenir', {
          ...navNames(),
          action: fix ? t('retourner l’écran pour VPX') : t('valider'),
        }),
        // Orientation seule : rien avant, Exit propose de quitter (bouton du haut).
        actions: controls([
          !isOnly('playfield') && { role: 'back', label: t('Revenir') },
          { role: 'previous', label: t('◀ Tourner') },
          { role: 'next', label: t('Tourner ▶') },
          { role: 'confirm', label: fix ? t('Retourner l’écran pour VPX') : t('Valider'), primary: true },
        ]),
      };
    }
    if (wizard.phase === 'flip') {
      const flip = wizard.flip!;
      const seconds = Math.max(0, Math.ceil((flip.deadline - Date.now()) / 1000));
      return {
        ...base,
        highlight: true,
        prompt: flip.turn === 180 ? t('Écran retourné') : t('Écran tourné'),
        measure: `${seconds} s`,
        step: t('Les tables auront leurs flippers de ton côté. Ce texte est-il toujours à l’endroit ?'),
        notice: base.notice ?? t('Sans réponse, retour à l’orientation d’origine dans {n} s.', { n: seconds }),
        hint: t('{previous} / {next} : choisir un bouton · {confirm} : le valider (garder cette orientation par défaut) · {exit} : revenir à l’orientation d’origine', navNames()),
        actions: controls([
          { role: 'confirm', label: t('Garder cette orientation'), primary: true },
          { role: 'exit', label: t('Revenir à l’orientation d’origine') },
        ], footRole()),
      };
    }
    const fromEdid = edidDiagonal(d);
    return {
      ...base,
      details: requiredNotice('playfield'),
      highlight: true,
      prompt: t('Diagonale de l’écran'),
      measure: `${wizard.diagonal}″`,
      step:
        fromEdid === undefined
          ? t('L’écran ne donne pas sa taille : indique la diagonale de l’image, en pouces.')
          : wizard.diagonal === fromEdid
            ? t('{cm} cm, taille annoncée par l’écran. Vérifie-la : certains téléviseurs se trompent.', { cm: Math.round(wizard.diagonal * 2.54) })
            : t('{cm} cm. L’écran annonce {inches}″.', { cm: Math.round(wizard.diagonal * 2.54), inches: fromEdid }),
      hint: t('{previous} / {next} : moins / plus · {confirm} : valider · {exit} : revenir', navNames()),
      actions: controls([
        { role: 'back', label: t('Revenir') },
        { role: 'previous', label: t('− Moins') },
        { role: 'next', label: t('Plus +') },
        { role: 'confirm', label: t('Valider'), primary: true },
      ]),
    };
  }

  if (wizard.phase === 'arrange' && wizard.arrange) {
    const host = arrangeHost();
    // Le panneau va sur l'écran que le joueur regarde : celui du playfield.
    const panelHere = index === (wizard.assignments.playfield ?? 0);
    return {
      ...base,
      zones: arrangeZones(host, wizard.arrange, index),
      highlight: panelHere,
      prompt: panelHere ? '' : (base.assignedLabel ?? t('Aucun rôle')),
      step: panelHere ? '' : t('Disposition des écrans en cours'),
      // Sur les autres écrans, le geste à la souris : dans la ligne d'aide, à sa place dans le
      // flux de la page. Posé en bandeau par-dessus l'écran, il recouvrait l'étiquette de la zone
      // du haut (« BACKGLASS · 1920 × 1080 · PLEIN ÉC… », novembre 2026).
      hint: panelHere ? '' : t('Tire une zone pour la déplacer, jusque sur un autre écran · tire un coin pour la redimensionner'),
      notice: undefined,
      arrange: panelHere ? { ...arrangePanel(host, wizard.arrange, (codes) => (codes === KEYS.previous ? nav('previous') : codes === KEYS.next ? nav('next') : codes === KEYS.confirm ? nav('confirm') : nav('back'))), findings: arrangeFindings() } : undefined,
    };
  }

  if (wizard.phase === 'setups' && wizard.sound?.setups) {
    return setupsScreen(base, assignedRole);
  }

  if ((wizard.phase === 'sound' || wizard.phase === 'channels') && wizard.sound) {
    return soundView(index, base, assignedRole);
  }

  if (wizard.phase === 'assign' && role) {
    const placed = roleOptions().some((o) => o.zone);
    // Rôle dmd : la réponse dit FullDMD ou DMD seul.
    const named = option?.dmdKind ? dmdKindLabel(option.dmdKind) : role.label;
    return {
      ...base,
      highlight: !option?.none && option?.display === index,
      prompt: option?.none
        ? t('{role} : aucun écran', { role: named })
        : option?.free
        ? t('{role} : placer librement…', { role: role.label })
        : option?.label
          ? t('{role} {option} ?', { role: named, option: option.label })
          : t('{role} ?', { role: named }),
      // « Rôle 1 sur 4 » : dans la frise du haut (progressCount).
      step: option?.none
        ? t('Ce rôle n’aura aucun écran : VPX n’affichera pas le {role}.', { role: role.label })
        : option?.free
        ? t('L’éditeur de disposition, pour placer le {role} où tu veux, puis retour ici.', { role: role.label })
        : option?.dmdKind === 'fulldmd'
          ? t('Un FullDMD montre l’image du jeu sur tout l’écran, son DMD incrusté.')
          : option?.dmdKind === 'dmd'
            ? t('Un DMD seul montre le DMD du jeu, du noir autour.')
            : role.id === 'dmd'
              ? t('Quel écran affiche le DMD ou le FullDMD ?')
              : t('Quel écran affiche le {role} ?', { role: role.label }),
      hint: t('{names} : {choose} · {confirm} : {action} · {exit} : revenir', {
        names: t('{previous} / {next}', { previous: nav('previous'), next: nav('next') }),
        choose: placed
          ? role.required
            ? t("changer d'écran ou de disposition")
            : t("changer d'écran ou de disposition, ou placer librement, ou aucun écran")
          : role.required
            ? t("changer d'écran")
            : t("changer d'écran, placer librement, ou aucun écran"),
        confirm: nav('confirm'),
        action: option?.free ? t('ouvrir l’éditeur') : t('valider'),
        exit: nav('back'),
      }),
      // Sur l'écran proposé, celui que le joueur regarde. « Aucun écran » (rôle facultatif) est la
      // dernière réponse du cycle ; le clic sur son bouton la donne d'un coup. Le playfield, obligatoire,
      // n'a pas cette réponse : la sortie sans enregistrer est le bouton du haut de chaque écran.
      actions:
        (option?.none ? index === (wizard.assignments.playfield ?? 0) : option?.display === index)
          ? controls([
              (wizard.roleIndex > 0 || !only) && { role: 'back', label: t('Revenir') },
              { role: 'previous', label: t('◀ Écran précédent') },
              { role: 'next', label: t('Écran suivant ▶') },
              { role: 'confirm', label: option?.free ? t('Ouvrir l’éditeur') : t('Valider'), primary: true },
              !role.required && { role: 'exit', label: t('Aucun écran'), clickOnly: true },
            ])
          : undefined,
    };
  }

  if (wizard.phase === 'unused') return unusedView(index, base, assignedRole);

  const preview = only ? stepCabinet(previous!, stepBuilt(), only, isOnly('ecrans') && wizard.layoutAsked ? ['playfield'] : []) : buildCabinet();
  // Étape seule : seulement ses clés, comme à l'enregistrement.
  const plan = wizard.phase === 'summary' ? planVpxSync(preview, displays, readTextIfExists(preview.vpx.iniPath), profile, { audio, frontRearSound: vpxFrontRearSound(), ...(only && { overwriteManual: only.owns, only: only.owns }) }) : undefined;
  const rolesLines = ROLES.map((r) => {
    const i = wizard.assignments[r.id];
    if (i === undefined) return t('{role} : aucun écran', { role: r.label });
    const name = wizardRoleLabel(r.id);
    const zone = r.id === 'playfield' ? undefined : wizard.zones[r.id];
    const rect = zone && zoneRect(zone, displays[i]!.bounds);
    const part = !rect
      ? ''
      : i === wizard.assignments.playfield
        ? t(', incrusté ({width} × {height} en {x}, {y})', { width: rect.width, height: rect.height, x: rect.x, y: rect.y })
        : t(', zone {width} × {height} en {x}, {y}', { width: rect.width, height: rect.height, x: rect.x, y: rect.y });
    return t('{role} : écran {n}, {screen}{part}', { role: name, n: i + 1, screen: describeDisplay(displays[i]!), part });
  });
  const unused = freeDisplays().length;
  if (unused && (!only || isOnly('ecrans'))) rolesLines.push(unusedScreensLine(wizard.unused, unused));
  const playfield = playfieldDisplay();
  const playfieldLines = playfield
    ? [
        t("Flippers {edge} de l'image, {view}, diagonale {inches}″", {
          edge: EDGE_LABELS[wizard.flipperEdge],
          view: isCabinetView(playfield, wizard.flipperEdge) ? t('vue borne') : t('vue bureau'),
          inches: wizard.diagonal,
        }),
      ]
    : [];
  const summary = only ? stepSummary(rolesLines, playfieldLines) : [...rolesLines, ...playfieldLines, ...audioSummary(), ...buttonsSummary(), ...(wizard.analog ? analogLines(wizard.analog) : []), ...(wizard.tilt ? tiltLines(wizard.tilt, wizard.buttons) : []), t('Statistiques d’usage anonymes, sans identifiant : lancements, parties, rubriques, écrans et version (toujours) ; tables, mises à jour et plantages, matériel et fonctions (en option, à couper dans le Menu système, Ma borne, Santé et sauvegardes)')];

  if (wizard.phase === 'summary') {
    const owned = plan!.changes;
    return {
      ...base,
      summary,
      ...(only && { title: only.label, columns: { left: summaryColumn(), right: t('Modifications prévues') } }),
      lines: summarizeChanges(owned),
      findings: [...channelNotices(), ...plan!.findings],
      target: preview.vpx.iniPath,
      hint: only
        ? t('{previous} / {next} : choisir un bouton · {confirm} : le valider (enregistrer {step} seulement, par défaut) · {exit} : revenir', { ...navNames(), step: only.label.toLowerCase() })
        : t('{previous} / {next} : choisir un bouton · {confirm} : le valider (enregistrer et écrire VPinballX.ini, par défaut) · {exit} : revenir', navNames()),
      // Sous le panneau, sur l'écran du playfield (screen.js) : celui que le joueur regarde.
      actions: base.assignedRole === 'playfield'
        ? controls([
            { role: 'back', label: t('Revenir') },
            { role: 'confirm', label: t('Enregistrer'), primary: true },
            { role: 'exit', label: only ? t('Recommencer l’étape') : t('Recommencer'), clickOnly: true },
          ], footRole())
        : undefined,
    };
  }

  if (only) {
    // Boutons seuls : l'écran que le joueur regarde n'est pas connu, le résultat s'affiche partout.
    const previousLayout = buttonsOnly || interfaceOnly || arrangeOnly || isOnly('lanceur') || isOnly('tilt') || isOnly('essai');
    const report = buttonsOnly || interfaceOnly || isOnly('lanceur') || isOnly('tilt') || isOnly('essai') || index === (wizard.assignments.playfield ?? 0);
    return {
      ...base,
      ...(previousLayout && { rotation: viewRotation(index) }),
      report,
      actions: report ? controls([{ role: 'confirm', label: t('Revenir au front-end'), primary: true }]) : undefined,
      name: '',
      details: '',
      title: only.saved,
      columns: { left: summaryColumn(), right: t('Modifications écrites') },
      summary,
      lines: wizard.result?.lines ?? [],
      findings: wizard.result?.findings ?? [],
      target: wizard.result?.iniPath,
      backup: wizard.result?.backup,
      hint: t("N'importe quel bouton : revenir au front-end"),
    };
  }

  return {
    ...base,
    summary,
    lines: wizard.result?.lines ?? [],
    findings: wizard.result?.findings ?? [],
    target: wizard.result?.iniPath,
    backup: wizard.result?.backup,
    hint: t("N'importe quel bouton : continuer vers les tables"),
    actions: base.assignedRole === 'playfield' ? controls([{ role: 'confirm', label: t('Continuer vers les tables'), primary: true }]) : undefined,
  };
}

/** Colonne de gauche du récapitulatif et du résultat d'une étape seule. */
function summaryColumn(): string {
  return buttonsOnly ? t('Boutons') : interfaceOnly ? t('Interface') : isOnly('lanceur') ? t('Lanceur') : isOnly('tilt') ? t('Nudge et tilt') : isOnly('essai') ? t('Noms des boutons') : isOnly('son') ? t('Son') : isOnly('playfield') ? 'Playfield' : t('Rôles');
}

/** Ce que l'étape seule a décidé, pour le récapitulatif et le résultat. */
function stepSummary(rolesLines: string[], playfieldLines: string[]): string[] {
  switch (only!.id) {
    case 'boutons':
      return buttonLines(GAME_KEYS, buttonKeys(wizard.buttons));
    case 'interface':
      return buttonLines(INTERFACE_KEYS, navigationButtons(inForce()));
    case 'lanceur':
      return analogLines(wizard.analog ?? {});
    case 'tilt':
      return wizard.tilt ? tiltLines(wizard.tilt, wizard.buttons) : [];
    case 'essai': {
      const names = Object.entries(wizard.buttonTest?.names ?? {});
      return names.length ? names.map(([code, name]) => `${name} : ${defaultKeyLabel(code)}`) : [t('Aucun nom donné : les boutons gardent leur numéro')];
    }
    case 'disposition':
      return rolesLines;
    case 'ecrans':
      return [...rolesLines, ...(wizard.layoutAsked ? playfieldLines : [t('Bord des flippers et diagonale : inchangés, même écran de playfield')])];
    case 'playfield':
      return playfieldLines.length ? playfieldLines : [t('Aucun écran de playfield branché')];
    case 'son':
      return audioSummary();
  }
}

/** Configurations proposées : sur le playfield, que le joueur regarde ; ailleurs, « réglage du son en cours ». */
function setupsScreen(base: Record<string, unknown>, assignedRole: RoleId | undefined) {
  const sound = wizard.sound!;
  const setups = sound.setups!;
  if (assignedRole !== 'playfield') return { ...base, highlight: false, prompt: '', step: t('Réglage du son en cours') };
  return {
    ...base,
    highlight: true,
    prompt: t('Branchement du son'),
    name: '',
    details: '',
    step: setups.detected,
    // La même ligne que partout : la liste est le seul focus, « ← Revenir » en est la dernière ligne.
    hint: SOUND_HINT(),
    setups: setupsView(setups.list, setups.index),
  };
}

/** L'aide des listes de l'étape « Son », la même à chaque question. */
const SOUND_HINT = () => t('{previous} / {next} : choisir · {confirm} : valider · {exit} : revenir', navNames());

/**
 * Étapes « Son » et « Canaux » : la question s'affiche sur le playfield, que le
 * joueur regarde ; l'écran dont la sortie est le haut-parleur s'allume aussi.
 */
/** Écrans restés sans rôle : la question sur l'écran du playfield, celui que le joueur regarde ; les écrans concernés s'annoncent. */
function unusedView(index: number, base: Record<string, unknown>, assignedRole: RoleId | undefined) {
  const free = freeDisplays();
  const at = unusedIndex();
  const choice = UNUSED_SCREENS[at]!;
  if (assignedRole !== 'playfield') {
    return free.includes(index)
      ? { ...base, highlight: true, prompt: t('Écran sans rôle'), step: unusedScreensLabel(choice) }
      : { ...base, highlight: false, prompt: '', step: t('Réglage des écrans sans rôle en cours') };
  }
  return {
    ...base,
    highlight: true,
    name: '',
    details: '',
    prompt: tn(free.length, 'Que faire de l’écran {screens} ?', 'Que faire des écrans {screens} ?', { screens: formatList(free.map((i) => String(i + 1))) }),
    // Ce que fait la réponse cerclée, sous la question.
    step: unusedScreensDetail(choice),
    hint: t('{previous} / {next} : choisir · {confirm} : valider · {exit} : revenir', navNames()),
    buttons: UNUSED_SCREENS.map((c, i) => ({ label: unusedScreensLabel(c), key: '', state: 'answer', selected: i === at, act: { type: 'button', index: i } })),
    actions: controls([
      { role: 'back', label: t('Revenir') },
      { role: 'confirm', label: t('Valider'), primary: true },
    ]),
  };
}

/** En SSF aux cartes distinctes, le plateau n'a que l'arrière et les côtés : un jeu stéréo sort sur l'avant, le fronton. */
function gameOutputNotice(): string | undefined {
  const model = buildAudio();
  return model?.playfieldMode === 'ssf' ? t('En SSF, le plateau n’a que l’arrière et les côtés : un jeu en stéréo y serait presque muet. Le fronton convient mieux.') : undefined;
}

function soundView(index: number, base: { notice?: string } & Record<string, unknown>, assignedRole: RoleId | undefined) {
  const sound = wizard.sound!;
  const card = wizard.phase === 'channels' ? sound.stereoCard : undefined;
  const output = wizard.phase === 'sound' ? sound.outputs[sound.index]! : card ? audioById(card.endpointId)! : playfieldAudio()!;
  const speaker = audioScreen(output, displays);
  if (assignedRole !== 'playfield') {
    const isSpeaker = speaker === displays[index];
    return { ...base, highlight: isSpeaker, prompt: isSpeaker ? t('Haut-parleur de cet écran') : '', step: t('Réglage du son en cours') };
  }
  const where = speaker ? t(' · haut-parleur de l’écran {n}', { n: displays.indexOf(speaker) + 1 }) : '';
  const details = `${output.bus || t('bus inconnu')} · ${output.channels ? channelsLabel(output.channels) : t('canaux inconnus')}${where}${output.isDefault ? t(' · sortie par défaut de Windows') : ''}`;
  const notice = base.notice ?? soundNotice();

  if (wizard.phase === 'sound') {
    const beeps = sound.index + 1;
    const reason = sound.reasons.get(output.endpointId);
    return {
      ...base,
      highlight: true,
      measure: '♪'.repeat(Math.min(beeps, 6)) + (beeps > 6 ? ` ${beeps}` : ''),
      // « Sortie 1 sur 3 » : dans la frise du haut (progressCount).
      prompt: output.friendlyName,
      name: '',
      details,
      notice,
      step: tn(beeps, '{n} bip : où l’entends-tu ? Actuellement : {role}{reason}.', '{n} bips : où l’entends-tu ? Actuellement : {role}{reason}.', {
        role: audioRoleLabel(output.endpointId),
        reason: reason ? t(' (proposé : {reason})', { reason }) : '',
      }),
      hint: SOUND_HINT(),
      // Les réponses en liste, la réponse actuelle en surbrillance (soundQuestion).
      buttons: soundAnswersView(),
    };
  }

  if (askingGameOutput()) {
    // Même présentation que la question précédente : pas de grand titre, la question et ses réponses.
    return {
      ...base,
      highlight: true,
      prompt: '',
      name: '',
      details: '',
      notice: gameOutputNotice() ?? notice,
      step: t('Future Pinball, Pinball FX et Pinball FX Midnight n’ont pas de réglage de sortie audio : tout leur son sort par une seule sortie. Laquelle ?'),
      hint: SOUND_HINT(),
      buttons: soundAnswersView(),
    };
  }

  if (askingFrontRear()) {
    // Comme la vérification rapide : pas de grand titre, le schéma et la question.
    return {
      ...base,
      highlight: true,
      prompt: '',
      name: '',
      details: '',
      notice,
      step: t('Trois bips sur un seul des deux haut-parleurs de l’écran du playfield. D’où vient ce son ?'),
      hint: SOUND_HINT(),
      cabinet: frontRearCabinet(sound.chosen!),
      buttons: soundAnswersView(),
    };
  }

  if (card) {
    const asking = card.state === 'ask';
    return {
      ...base,
      highlight: true,
      measure: 'SSF',
      prompt: output.friendlyName,
      name: '',
      details,
      notice: card.notice ?? notice,
      step: asking
        ? t('As-tu des exciters (SSF : des haut-parleurs vibrants dans la caisse) ou des haut-parleurs de plateau en surround ? Cette carte est réglée en {channels} dans Windows : pour les piloter, elle doit passer en 7.1.', { channels: channelsLabel(output.channels) })
        : sound.chosen?.needsChannels === 6
          ? t('Dans le panneau Son de Windows : « {name} », Configurer, 5.1 Surround, puis Suivant jusqu’au bout. La vérification démarre dès que Windows annonce le 5.1.', { name: output.friendlyName })
          : t('Dans le panneau Son de Windows : « {name} », Configurer, 7.1 Surround, puis Suivant jusqu’au bout. Le test des haut-parleurs démarre dès que Windows annonce le 5.1 ou le 7.1. Le 5.1 suffit pour deux exciters, quatre demandent le 7.1. Ni l’un ni l’autre : cette sortie reste en stéréo, il faut une carte son 7.1.', { name: output.friendlyName }),
      hint: SOUND_HINT(),
      buttons: soundAnswersView(),
    };
  }

  const pairs = speakerPairsOf(output);
  const pair = pairs[sound.pairIndex]!;
  const chosen = sound.chosen;
  const asked = askedPlace(pair.pair);
  if (chosen && asked) {
    // Vérification rapide : la paire sonne-t-elle là où la configuration l'attend ?
    const texts = quickCheckTexts(asked);
    return {
      ...base,
      highlight: true,
      // Pas de grand titre : le schéma allumé et la question disent où la paire doit sonner, et la place
      // reste à un avertissement (sortie introuvable…) sans pousser les commandes sur la consigne.
      // « Vérification 1 sur 3 » : dans la frise du haut (progressCount).
      prompt: '',
      name: '',
      details: '',
      notice,
      step: texts.step,
      hint: SOUND_HINT(),
      cabinet: quickCheckCabinet(chosen, pairs.map((p) => p.pair), sound.pairIndex),
      buttons: soundAnswersView(),
    };
  }
  const answered = pairs
    .slice(0, sound.pairIndex)
    .map((p) => t('{pair} : {place}', { pair: p.label, place: SPEAKER_PLACE_LABELS[sound.places[p.pair] ?? 'none'] }))
    .join(' · ');
  return {
    ...base,
    highlight: true,
    measure: pair.label,
    // « Haut-parleurs 1 sur 3 » : dans la frise du haut (progressCount).
    prompt: describeAudioOutput(output),
    name: '',
    details,
    notice,
    step: bassPair(pair.pair)
      ? t('Trois coups graves à gauche, puis trois plus aigus à droite : où sont ces exciters ou haut-parleurs ?{answered}', { answered: answered ? ` (${answered})` : '' })
      : t('Un bip à gauche, puis un plus aigu à droite : où sont ces haut-parleurs ?{answered}', { answered: answered ? ` (${answered})` : '' }),
    hint: SOUND_HINT(),
    buttons: soundAnswersView(),
  };
}

function broadcast(): void {
  updateSound();
  // Sans opérateur, chaque état porte un numéro que l'écran renvoie une fois affiché (preload.ts).
  const seq = process.env.CYBERPINBALL_AUTOPILOT ? { autopilotSeq: ++stateSent } : {};
  windows.forEach((win, i) => {
    if (win.isDestroyed()) return;
    // Frise des étapes en haut de chaque écran, la même partout.
    const progress = wizard.leaving ? undefined : progressView(wizard.phase, only?.label, progressCount());
    win.webContents.send('state', { ...viewFor(i), progress, quit: quitView(), pending: pending.view(), ...seq });
  });
}

/**
 * Où l'on en est dans l'étape, dit dans la frise à côté de son nom (demande du 19/11/2026 : ces
 * mentions en haut, pour suivre les étapes) : bouton relevé, rôle, sortie audio, haut-parleurs.
 */
function progressCount(): string | undefined {
  const capture = wizard.capture;
  if (capture && wizard.phase === capturePhase(capture.set, capture.advanced)) {
    const items = capture.set.items;
    const button = items[capture.index]!;
    if (capture.advanced) return t('Bouton {n} sur {total}', { n: shownIndexes(capture).indexOf(capture.index) + 1, total: shownIndexes(capture).length });
    // Compté dans l'ordre de l'assistant : un facultatif (Crédit 1) peut précéder un obligatoire (le lanceur).
    const before = items.slice(0, capture.index + 1);
    const required = items.filter((b) => b.required).length;
    return button.required
      ? t('Bouton {n} sur {total}', { n: before.filter((b) => b.required).length, total: required })
      : t('Bouton facultatif {n} sur {total}', { n: before.filter((b) => !b.required && !b.advanced).length, total: items.filter((b) => !b.required && !b.advanced).length });
  }
  if (wizard.phase === 'assign' && ROLES[wizard.roleIndex]) return t('Rôle {n} sur {total}', { n: wizard.roleIndex + 1, total: ROLES.length });
  const sound = wizard.sound;
  if (wizard.phase === 'sound' && sound) return t('Sortie {n} sur {total}', { n: sound.index + 1, total: sound.outputs.length });
  const output = wizard.phase === 'channels' && sound && !sound.stereoCard && !askingFrontRear() && !askingGameOutput() ? playfieldAudio() : undefined;
  if (output) return sound!.chosen ? t('Vérification {n} sur {total}', { n: sound!.pairIndex + 1, total: speakerPairsOf(output).length }) : t('Haut-parleurs {n} sur {total}', { n: sound!.pairIndex + 1, total: speakerPairsOf(output).length });
  return undefined;
}
