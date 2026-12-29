// Gestion des tables dans l'interface : fiche, modification des informations,
// médecin, suppression et ajout. Aucune manipulation de fichier pour l'utilisateur :
// chaque action montre d'abord ce qu'elle va faire, et ce qui est retiré ou
// remplacé part dans la corbeille de la racine.
// Pilotage aux boutons de la borne (flippers : choisir, Valider : confirmer, Retour :
// revenir), au clavier ou à la souris (clics envoyés par le rendu).

// Index de recherche (18/12/2026) : `opens: false` marque un écran par donnée (une table, un fichier, un téléchargement, un créateur…), de geste ou de confirmation : rien à y chercher (system-index.ts).
import { pinupPupVideos } from './fp-pack-launch';
import { spikeActionOf } from './unspike';
import { versionChoiceScreen, versionPlanRow } from './version-choice';
import { createArchiveContent } from './archive-contenu';
import { CODE_KEYS, codeComplete, codeErase, codeInsert, codePress, codeSet, codeText, isCodeSign, newCodeEditor, viewCodeEditor } from './code-editor';
import type { MenuEntries, MenuField } from './phone-remote';
import { createPhoneRemoteMenu, remoteBlock } from './phone-remote-menu';
import { familyNow, familyScoreboardView, periodLabel, rankingScoreboardView, scopeTabLabel, scoreboardView, scoresSummary } from './scoreboard-menu';
import { openingScoresChoice, readScoresChoice, writeScoresChoice } from './scores-choice';
import type { RankingView } from './table-rankings';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { app, BrowserWindow, clipboard, dialog, nativeImage, net, screen as electronScreen, type Input, type WebContents } from 'electron';
import { repairMojibake,
  givesScores,
  isFavorite,
  sheetAskKey,
  CONFIG_KEY,
  isSystemGroup,
  hiddenInLocalPlay,
  SYSTEM_GROUP_IDS,
  SYSTEM_GROUPS,
  SYSTEM_ITEM_IDS,
  SYSTEM_ITEMS,
  systemEntry,
  systemPathOf,
  remoteMenuTree,
  toRemoteEntry,
  remoteLayout,
  type RemoteEntry,
  type RemoteMenus,
  type SystemEntryId,
  type SystemGroupId,
  type SystemItemId,
  variantTraitsLabel,
  tablePupPacks,
  tablePupSwitch,
  tableDisabledPacks,
  disablePupPacks,
  enablePupPacks,
  globalPackCopies,
  readScriptPatchFile,
  type FolderTable,
  PUP_DISABLED_FOLDER,
  PUP_FOLDER,
  pupOptionOps,
  checkAppliedOption,
  missingSources,
  type TablePupPack,
  findTableIni,
  readTextIfExists,
  launchTroubles,
  type LaunchTrouble,
  OUTPUT_VOLUMES_FILE,
  RELATIVE_VOLUMES_FILE,
  tableSoundAttachments,
  applyOps,
  discardInstall,
  pendingInstall,
  type InstallProgress,
  type PendingInstall,
  type InstallationLayout,
  importSpaceProblems,
  type ImportSpace,
  pathKey,
  archiveReport,
  type ArchiveDest,
  addZenTable,
  isZenEmulator,
  isFuturePinballTable,
  readFpPackFacts,
  fpPackState,
  fpPackText,
  type FpPackState,
  containsFuturePinballTable,
  FUTURE_PINBALL_NAME,
  TABLE_ENGINES,
  knownTableInstallations,
  findInstallation,
  otherVpxFor,
  otherVpxLabel,
  ownVpxShortLabel,
  tooNewAdvice,
  tooNewReason,
  vpxSharedInfo,
  shownVpxChoice,
  withVpxChoice,
  OWN_VPX_CHOICE,
  TRIAL_VPX_CHOICE,
  IniDocument,
  isVpxCabinetView,
  PINBALLFX_TABLES,
  PINBALLFX3_CABINET_HELP_URL,
  pinballFx3GameIn,
  pinballFxGameIn,
  PINBALLFX_MIDNIGHT_GAME,
  withZenVps,
  zenLocalImages,
  zenLocalImageType,
  pinballFx3InstalledTables,
  ZEN_GAMES,
  zenCatalog,
  zenTable,
  zenEntryKey,
  zenFromPinballFx,
  zenFromPinballFx3,
  zenTableOfEntry,
  type PinballFxGameMode,
  pinballFxVpsImage,
  pickNamedMedia,
  parseSizeText,
  siteFileRef,
  vpsSiteHits,
  mediaSite,
  lowerFirst,
  mediaDbOfferLabel,
  backglassDownloadUrl,
  pinballFx3CatalogImage,
  zenCatalogName,
  PINBALLFX3_BACKGLASS_PAGE,
  PINBALLFX3_BACKGLASS_TITLE,
  type BackglassFile,
  scanTableMedias,
  type MediaType,
  type MediaDbOffer,
  type SiteHit,
  type SiteReceipt,
  placeMissingMedia,
  mediaUrl,
  readInfo,
  readDmdPlaces,
  dmdHiddenFor,
  setTableSource,
  withMenuFacts,
  setPartSources,
  partSourcesFrom,
  classifyFile,
  describePupCabinet,
  diagnose,
  dmdPlaceOf,
  expectedPackNames,
  formatSize,
  gameKeys,
  infoFileFor,
  inventory,
  KIND_LABELS,
  layoutOf,
  MANAGED_MEDIA_TYPES,
  ownMediaPages,
  inGameMenuPhrase,
  loadCabinet,
  saveCabinet,
  hardwareDmdFacts,
  pupDmdPlan,
  pupPlacesFor,
  pupVideosDir,
  buttonsHealthFacts,
  soundHealthFacts,
  loadVpsDb,
  mediaTypeInfo,
  missingRoms,
  moveToTrash,
  planRomMigration,
  pruneEmptyDirs,
  pupCabinet,
  repairPupForPlay,
  knownB2sDmdScore,
  nameKey,
  pageKey,
  pupMemory,
  setFindingIgnored,
  splitIgnoredFindings,
  writeFileAtomic,
  refreshVpsDb,
  removalTargets,
  romSpace,
  romsToTidy,
  sameFile,
  isFramingChoice,
  sheetPages,
  readVpxPlayfield,
  readVpxScript,
  extractRuleScript,
  SHEET_PAGE_TYPES,
  BackTrail,
  type BackPlace,
  samePath,
  sortTables,
  tableGame,
  tableRomChoice,
  partWebQuery,
  tableSourceOf,
  vpsGameImages,
  versionLabel as vpsVersionLabel,
  scanRomLibrary,
  sizeOf,
  trashDirFor,
  unusedRoms,
  saveTableIdentity,
  infoSharedWithVersions,
  vpsLabel,
  NEED_LABELS,
  mediaDbNotice,
  ARCHIVE_EXT,
  recentDownloads,
  createDownloadManager,
  downloadsAttention,
  downloadsPill,
  newestFirst,
  resolveReturn,
  returnLabel,
  summarize,
  summaryText,
  SYSTEM_ROOT_ENTRIES,
  type DownloadJob,
  type DownloadJobKind,
  type DownloadReturn,
  type DownloadScreen,
  type DownloadSourceKind,
  type DownloadTransport,
  type ReturnWorld,
  loadMediaDb,
  MEDIADB_INDEX_FILE,
  tableFilter,
  type MediaDb,
  formatDate,
  flagView,
  playerFlag,
  formatDateTime,
  formatList,
  formatNumber,
  companionLabel,
  type CompanionReport,
  inviteKeyText,
  language,
  activeConfiguration,
  loadCabinetSet,
  pcHealthFacts,
  playBlockers,
  romBlockers,
  romVolumeLine,
  messagesOf,
  say,
  t,
  tLater,
  tn,
  type Finding,
  type AddScreenId,
  type ScriptFacts,
  type IconName,
  type KnownTable,
  type PackPlan,
  pendingQuestions,
  isBulkPlan,
  DIAGNOSE_NOW_UP_TO,
  type PupVariant,
  type RomEntry,
  type RomImport,
  type RomMigration,
  type RomState,
  type RomTable,
  type SheetPageType,
  type SheetRequest,
  type Language,
  type SheetRemarkKind,
  buildSheetRemark,
  type ZenGameKey,
  type ZenTable,
  type TableEntry,
  type TableUpdate,
  type TablePlan,
  type VersionChoice,
  type VpsDb,
  type VpsGame,
  type VpsRefresh,
  type VpsTableFile,
  actionIds,
  indexOfId,
  anchorOf,
  arrivalCursor,
  followCursor,
  resolveActivation,
  enterList,
  holdMove,
  leaveList,
  rememberZones,
  screenZones,
  switchZone,
  zoneOf,
  zoneStep,
  visualOrder,
  entersReading,
  readingStep,
  listPaging,
  recordPosition,
  type ReadingEdges,
  type ReadingMove,
  type ZoneMemory,
  type Zones,
  type FocusAnchor,
  knownVpsId,
  cabinetJoystickHids,
  detectDofControllers,
  zedmdPorts,
  dofControllerLabel,
  dofControllerLabels,
  dofHealthFacts,
  dofLinxProblemText,
  SCORE_PERIODS,
  JUKEBOX_AUDIO_EXTENSIONS,
  JUKEBOX_VIDEO_EXTENSIONS,
  RANKING_SCOPES,
  type RankingLine,
  type RankingScope,
  type ScorePeriod,
  isFullAddress,
  prefixedText,
  KEYBOARD_EMOJIS,
  atWordStart,
  afterCaret,
  beforeCaret,
  cleanInserted,
  eraseAfterCaret,
  eraseBeforeCaret,
  insertAtCaret,
  flipperMovesKey,
  promptAnswer,
  moveCaret,
  mediaOriginOf,
  MEDIADB_NAME,
  MEDIADB_REPO_URL,
  partSourcesOf,
  type MediaCredit,
  type TableCreditsInput,
  borneCode,
  loadFeedbackState,
  fileErrorText,
  systemErrorReason,
  isFileLocked,
  legacyPickOps,
  rememberFraming,
  rememberOriginCatchUp,
  catchUpContext,
  zoneGestureText,
  hasZoneMagna,
  entriesFromPlan,
  vpmuScriptOutdated,
  vpxStartsUnspike,
  type ScreenRow,
} from '@cyberpinball/core';
import { createCreditsMenu, type CreditsDepth } from './credits-menu';
import { rowIndex, systemIndex, type IndexStep } from './system-index';
import { createFollowMenu } from './follow-menu';
import { prepareImport, unpackArchive } from './archives';
import { cleanupImportStaging } from './import-cleanup';
import { importLinksRows } from './import-links-menu';
import { importSpaceSection, importSpaceShort } from './import-space-menu';
import { importJournalDir, importProgressText, importResumeActions, importResumeScreen, pendingImportRows } from './import-reprise';
import { createToConfirm } from './a-confirmer';
import { createToVerify } from './a-verifier';
import { clearSuite, finishInstall, loadSuite, pendingSuite, saveSuite, suiteDirOf, type ImportSuite, type SuiteDeps } from './import-suite';
import { createDofMenu } from './dof-menu';
import { loadEventSettings, saveEventSettings } from './dof-evenements-jeu';
import { planJob, type InstallPlanRequest, type InstallPlanResult } from './install-plan';
import { createGameVersionsMenu } from './game-versions-menu';
import { openTableRomChoice, tableRomDetail } from './rom-table-menu';
import { createModeConfigMenu } from './mode-config-menu';
import { buildTrialUnspikeWarning, buildVpxChoice, createOtherVpxMenu, createPlanVpx, otherVpxLimitsText, playedWithText, trialVpxLabel, vpxChoiceCursor } from './autres-vpx-menu';
import { createHardwareDmdMenu } from './hardware-dmd-menu';
import { dmdReelHealthProblems, restoreDmdUtilSettings } from './dmd-reel-partie';
import { applyMenuDmdServer, dmdServerForVpx, dmdServerProblem, dmdServerReady, onDmdServerState, vpxLightsPin2dmdAlone } from './dmd-server';
import { onPin2dmdProbe } from './pin2dmd-probe';
import { dofDir, knownLegacyDof, dofSources, readDof, scanLegacyDof, vpxWorkDir } from './dof-files';
import { dmdHints } from './dmd-hints';
import { zenDmdFx3Info, zenDmdProblems } from './zen-dmd-partie';
import { backupDir, locations } from './paths';
import { vpxCorrigeInPlace } from './vpx-corrige';
import { activeVpxIni, audioOutputs, usbDevices, vpxFrontRearSound } from './vpx-ini';
import { cachedScript, holdScriptCache, readScript, rememberScript, type ScriptResult } from './vbs';
import { registeredUnspike } from './unspike';
import { createVpmuMenu } from './vpmu-menu';
import { installedTrialVpx } from './vpx-essai';
import { createSpikeScreens, spikeOriginal, spikeServices, spikeCopyOf, spikeTargetOf } from './unspike-menu';
import { OFFSCREEN } from './offscreen';
import { readAnaglyph } from './anaglyph';
import { diagnoseQuickly, otherPackNamesOf, surveyInWorker, type QuickDoctorInput, type SurveyResult } from './table-survey';
import { openPinballFxStore, zenSetup, type ZenSetup } from './pinballfx-install';
import { openPinballFxModes } from './pinballfx-modes';
import { LayoutReport } from './layout-check';
import { createJukeboxLibrary } from './jukebox-library';
import { createJukeboxMenu } from './jukebox-menu';
import { createYoutubeAccount } from './youtube-account';
import type { EdgeSession } from './edge-login';
import { joystickStatus, watchJoystickButtons } from './joystick-input';
import { createCatalog } from './catalog';
import type { CreatorFit } from './creator-fit-menu';
import { createTableUpdates } from './table-updates';
import { createGameParts, type PupSwitchView } from './game-parts';
import { createTablePov } from './table-pov';
import { findOriginTable, freezeOriginFraming, originPlan } from './origin-framing';
import { catchUpOriginFraming, ORIGIN_CATCHUP_DELAY_MS } from './origin-framing-catchup';
import { runSavesRecovery } from './reprise-sauvegardes';
import type { RecordingOutcome } from './game-recording';
import { createRecordingMenu } from './recording-menu';
import { qrRows } from './remote-qr';
import { createJourney } from './journey';
import { createMediaDownload, mediaOffersLabel } from './media-download';
import { createMediaSearch } from './media-search';
import { allowFilePreview, allowPreview } from './media-protocol';
import { inGameRulesPages } from './in-game-rules';
import { sheetSendProblem } from './rules-sheets';
import { createTableRules, ownPlayfieldView, type HelpPage } from './table-rules';
import { createSheetSurvey } from './rules-releve';
import { createConverter } from './media-convert';
import { analyseDressing } from './fulldmd';
import { createMediaSites, jobKey } from './media-sites';
import { createMediaImport } from './media-import';
import { createInstallationImport } from './installation-import';
import { menuFactsFor } from './menu-versions';
import { createPopperCollections } from './popper-collections-menu';
import { createTableCleanup } from './table-cleanup';
import { createFuturePinballUi } from './futurepinball-ui';
import { openPathForUser } from './open-path';
import { createPinballFx3FolderUi } from './pinballfx3-folder-ui';
import { createPinballFxFolderUi } from './pinballfx-folder-ui';
import { dofLinxState } from './doflinx-run';
import { createDofLinxUi } from './doflinx-ui';
import { createPinballFxBackglassUi } from './pinballfx-backglass-ui';
import { fetchBackglassCatalog } from './pinballfx3-backglass';
import { detectFuturePinball } from './futurepinball-play';
import { userGesture } from './gesture-flash';
import { createMedias, markAnimated, playsSoundPreview, type MediaCard, type MediaThumb } from './library-medias';
import { createTableFiles } from './table-files';
import { createFilePicker, type PickRequest } from './file-picker';
import { createFileThumbs } from './file-thumbs';
import { createDownloadsScreen } from './downloads-screen';
import { createDownloadCenter, type DownloadNextStep } from './download-center';
import { httpTransport } from './download-sources';
import { findComponent } from '@cyberpinball/installer';
import { createHealth } from './health';
import { createPerformances } from './performances';
import { collectTechFacts, loadTechFacts, recentErrors, saveTechFacts } from './tech-facts';
import { createTechSheet } from './tech-sheet';
import { createFeedbackMenu, doctorReport, type FeedbackMenu } from './feedback-menu';
import { createTeamThreadsMenu, type TeamThreadsMenu } from './team-threads-menu';
import { lastPlayedTable, launchAttachments } from './launch-evidence';
import { createPending } from './pending-action';
import { isShown, primaryRect, refuseOffscreen } from './offscreen';
import { installationHints } from './installation-hints';
import { countDiskReads, describeDiskReads, diskWatchEnabled, type DiskReads } from './build-guard';
import { loopBusyNames, onLoopStall } from './event-loop-watch';
import {
  GUEST_SCREENS,
  menuBadgeLabel,
  PAGE_KEYS,
  SCORES_BACK,
  SLOW_BUILD_MS,
  SLOW_OPENING_MS,
  TABLE_SCREENS,
  tableOf,
  type Action,
  type AddPlan,
  type Built,
  type Editor,
  type EditorScreen,
  type Field,
  type LibraryHost,
  type PagesScreen,
  type PromptOptions,
  type ProvidedSystemItem,
  type Row,
  type Screen,
  type ScoresScreen,
  type Section,
  type SheetAction,
  type UiAction,
} from './library-types';

// Les types de l'écran des tables vivent dans library-types.ts ; les modules les importent d'ici comme avant.
export { menuBadgeLabel, SLOW_BUILD_MS, SLOW_OPENING_MS } from './library-types';
export type { ActionShortcut, Action, Built, CropView, JourneyStepView, MixerBarView, MixerView, JourneyView, LibraryHost, MenuBadge, PromptOptions, ProvidedSystemItem, Row, Section, SystemItem, Tone, UiAction } from './library-types';

const MANUFACTURERS = [
  'Williams', 'Bally', 'Gottlieb', 'Stern', 'Data East', 'Sega', 'Midway', 'Capcom', 'Atari', 'Zaccaria',
  'Premier', 'Alvin G.', 'Spooky', 'Jersey Jack', 'Chicago Gaming', 'American Pinball', 'Original',
];
const otherManufacturer = () => t('Autre (saisir le nom)…');

// Touches du clavier à l'écran : celles de commande sont des identifiants, keyLabel les affiche.
const KEYBOARD = [
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  ...'0123456789',
  'É', 'È', 'À', 'Ç', '-', '_', "'", '&', '.', ':', '!', '?', // i18n-ignore : lettres du clavier
  // ◀ ▶ : le point d'insertion dans le texte ; Emoji : le panneau des emojis, à côté des touches.
  'Espace', 'Effacer', 'Maj', '◀', '▶', 'Emoji', 'OK', 'Annuler', // i18n-ignore : identifiants des touches
];
/** Après les emojis du panneau : sa touche qui le ferme (retour aux lettres). */
const EMOJI_CLOSE = KEYBOARD_EMOJIS.length;
const NUMPAD = [...'0123456789', 'Effacer', '−', '+', 'OK', 'Annuler']; // i18n-ignore : identifiants des touches

/** Libellé affiché d'une touche du clavier à l'écran. */
function keyLabel(key: string): string {
  switch (key) {
    case 'Espace':
      return t('Espace');
    case 'Effacer':
      return t('Effacer');
    case 'Maj':
      return t('Maj');
    case 'Emoji':
      return '😀';
    case 'Annuler': // i18n-ignore : identifiant de touche
      return t('Annuler');
    default:
      return key;
  }
}

export function createLibrary(host: LibraryHost) {
  const playerDir = () => host.player?.dir() ?? host.dataDir;
  /** Un service du joueur : reconstruit quand le profil change (profiles.ts). */
  const ofPlayer = <T extends object>(name: string, build: () => T): T => host.player?.service(name, build) ?? build();
  let screen: Screen | undefined;
  let cursor = 0;
  /** Ce que la dernière vue montrait sous le curseur : il le suit si la liste change (focus.ts). */
  let anchor: FocusAnchor | undefined;
  /**
   * Dernier élément choisi de chaque écran fourni (par sa fonction `build`), le temps que le menu
   * reste ouvert : revenir d'un sous-écran (le tableau d'une table, un profil, les Classements) ramène
   * le curseur sur l'élément d'où l'on était parti, pas en haut de l'écran (13/11/2026).
   */
  let lastFocus = new WeakMap<() => Built, string>();
  /**
   * Zones de l'écran (listzones.ts) : d'où l'on est entré dans la liste de contenu, où on l'a
   * quittée ; oublié à l'ouverture d'un autre écran. `letter` : initiale du dernier saut par lettre
   * (flipper tenu), montrée tant que le flipper reste tenu.
   */
  let zoneMemory: { screen: unknown; memory: ZoneMemory; letter?: string } = { screen: undefined, memory: {} };
  /** Flipper tenu : depuis quand, et le dernier saut par lettre. */
  let hold: { code: string; since: number; jumped: number } | undefined;
  /** MagnaSave (ou F6) appuyé seul : la bascule se fait au relâchement, jamais sur le Ctrl d'un raccourci (Ctrl+Maj+D). */
  let zonePress: string | undefined;
  /**
   * Zone de lecture (reading.ts) : le texte de l'écran, quand il dépasse, mesuré par le rendu.
   * `key` change avec l'écran : une mesure arrivée d'un écran précédent est ignorée. `move` : dernier
   * défilement demandé, numéroté pour que le rendu ne l'applique qu'une fois.
   */
  let reading: { screen: unknown; key: number; edges?: ReadingEdges; active: boolean; move: { id: number; dir: -1 | 1 } } = { screen: undefined, key: 0, active: false, move: { id: 0, dir: 1 } };
  /** Contenu d'une liste qu'un flipper passerait sans le montrer : il la fait défiler à la place (listpaging.ts). */
  const listPages = listPaging();
  /** L'écran affiché fait écouter des sons (propositions, sons de la table) : relevé à chaque vue. */
  let soundPreview = false;
  /**
   * Ce que l'écran affiché a lu du disque (kept), par clé. Un écran est reconstruit plusieurs fois à
   * chaque touche, et les touches attendent : sa première construction, à l'ouverture, lit le disque
   * et garde ses lectures ici ; les suivantes s'en servent, sans plus rien lire (relevé du 17/11/2026 :
   * la fiche d'une table à PuP-Pack relisait ses milliers de fichiers à chaque flipper). Relu quand
   * l'écran change, après une action qui le laisse affiché (elle a pu changer ce qu'il montre), et
   * quand l'application dit que le disque a changé (changed : guet des dossiers, téléchargement fini).
   */
  let reads = { of: undefined as Screen | undefined, values: new Map<string, unknown>(), fresh: false };
  /** Constructions en cours (une construction peut en faire une autre) : kept ne garde que ce qu'elles lisent. */
  let buildDepth = 0;
  // Opérations longues en cours (l'installation enchaîne sur l'analyse) et leur message.
  let busyCount = 0;
  let busy: string | undefined;
  /** Action validée au clavier ou à la souris qui n'a pas fini : l'écran le dit, une nouvelle validation est ignorée (pending-action.ts). */
  const pending = createPending({ onChange: () => host.broadcast() });
  /**
   * Icône de l'entrée du menu système d'où l'on vient : les écrans qui suivent (catalogue,
   * ajout, ROM, médias…) la portent en titre quand ils n'en déclarent pas, pour qu'on sache
   * dans quelle partie du menu on est. Oubliée au retour au menu système ou aux tables.
   */
  let section: IconName | undefined;
  /**
   * Entrées du menu système, par identifiant : l'arbre des rubriques (systemmenu.ts, core) les
   * range ; frontend.ts et les autres écrans y ajoutent les leurs (provideSystemItem).
   */
  const systemItems = new Map<SystemItemId, ProvidedSystemItem>([
    [
      // Toutes les tables, chacune vers sa fiche : les mêmes actions que depuis la roue.
      'all-tables',
      {
        get detail() {
          const n = host.tables().length;
          return n ? tn(n, '{n} table : sa fiche, comme depuis la roue (Jouer, Modifier, médias…)', '{n} tables : leur fiche, comme depuis la roue (Jouer, Modifier, médias…)') : t('Aucune table pour le moment');
        },
        run: () => openAllTables(),
      },
    ],
    [
      // Une seule entrée pour toutes les façons d'ajouter une table : l'entonnoir (openAdd).
      'add-table',
      {
        get detail() {
          const ready = catalogUi.ready().length;
          return ready
            ? tn(ready, 'Fichier, dossier, catalogue en ligne… · {n} jeu prêt à installer', 'Fichier, dossier, catalogue en ligne… · {n} jeux prêts à installer')
            : t('Fichier, dossier, clé USB, catalogue en ligne, récupérés, mises à jour');
        },
        // Des fichiers reçus attendent leur installation, ou une mise à jour d'UnSpike est utile : pastille rouge.
        get attention() {
          return catalogUi.ready().length > 0 || spikeUi.updateBadge();
        },
        run: () => openAdd(),
      },
    ],
    [
      'downloads',
      {
        // Ce qui arrive, et le dernier téléchargement prêt avec l'écran où il ramène (comme en tête de la liste).
        get detail() {
          const jobs = downloads.jobs();
          const s = summarize(jobs);
          const ready = newestFirst(jobs).find((j) => j.state === 'done' && !j.delivered);
          if (ready) return t('{summary} · prêt : {screen}', { summary: summaryText(s), screen: returnLabel(resolveReturn(ready, downloadWorld).to, downloadWorld) });
          return jobs.length ? summaryText(s) : t('Ce qui arrive des sites et des amis, et ce qui est gardé');
        },
        // Un téléchargement fini ou bloqué que la liste n'a pas encore montré : pastille rouge
        // (downloadsAttention). Ouvrir la liste suffit à la faire partir.
        get attention() {
          return downloadsAttention(summarize(downloads.jobs()));
        },
        run: () => openDownloads(),
      },
    ],
    [
      // Nouvelles versions chez VPS des tables installées : la pastille remonte à Tables et à la roue dentée.
      'table-updates',
      {
        get detail() {
          return tableUpdatesDetail();
        },
        get attention() {
          return tableUpdates.attention();
        },
        run: () => tableUpdatesUi.openList(),
      },
    ],
    ['roms', { get detail() { return t('Chaque ROM, ses tables, sa taille ; inutilisées et absentes'); }, run: () => openRoms() }],
    ['rom-migration', { get detail() { return t('Réunir les ROM dans la bibliothèque : une copie partagée par les tables'); }, run: () => openRomMigration() }],
    ['media-import', { get detail() { return t('Copier les logos, vidéos et frontons de PinUP Popper ou PinballX dans les dossiers des tables'); }, run: () => mediaImport.open() }],
    ['missing-media', { get detail() { return t('Chercher sur VPinMediaDB les logos, plateaux et frontons qui manquent aux tables'); }, run: () => mediaDownload.openMissing() }],
    ['quit', { run: () => host.quit() }],
  ]);
  /**
   * Rubrique du menu système où l'on est (undefined : la racine), et la dernière entrée choisie :
   * « Retour » des écrans qui s'en ouvrent y ramène, la sélection sur cette entrée.
   */
  let systemGroup: SystemGroupId | undefined;
  let systemChosen: SystemEntryId | undefined;
  /**
   * Écran qui a ouvert une entrée du menu système hors du menu (la santé de la borne ouvre
   * « Médias manquants », la configuration de la borne…) : le « Retour » de cette entrée, qui
   * appelle openSystem, y ramène. Oublié au retour aux tables et à la roue dentée.
   */
  let systemReturn: (() => void) | undefined;
  /**
   * Rubrique ouverte hors du Menu système, comme écran d'une fonction (la Communauté, depuis son
   * médaillon) : son « Retour » ramène à `back` au lieu de la racine. Oubliée au retour aux tables.
   */
  let systemExit: { group: SystemGroupId; back: () => void } | undefined;
  /** Ce qu'une rubrique ajoute à son écran (le compte des joueurs en ligne sous « Communauté »). */
  const systemDecor = new Map<SystemGroupId, () => { subheading?: string; lead?: string }>();
  /**
   * Fiche ouverte depuis « Toutes les tables » : son « Retour » ramène à la liste, sur cette
   * table, au lieu de la roue. Les écrans ouverts de la fiche y reviennent par openSheet, qui le
   * garde ; oublié au retour aux tables, au lancement d'une partie et quand la roue ouvre une fiche.
   */
  let sheetReturn: (() => void) | undefined;
  /**
   * Table dont « Gérer la table… » est ouvert : les écrans qui s'en ouvrent (médias, parties du
   * jeu, médecin…) reviennent par openSheet, qui y ramène au lieu de la fiche. Oublié en
   * revenant à la fiche, au retour aux tables, au lancement d'une partie et quand la roue ouvre une fiche.
   */
  let sheetManage: string | undefined;

  /** Ajoute une entrée du menu système ; l'arbre des rubriques (systemmenu.ts, core) dit où elle va. */
  function provideSystemItem(id: SystemItemId, item: ProvidedSystemItem): void {
    systemItems.set(id, item);
  }

  /** Le Catalogue des créateurs dans la bibliothèque (creator-fit-menu.ts), fourni par frontend.ts ; sans lui, ou sans index, rien n'en paraît. */
  let creations: CreatorFit | undefined;
  /** Les compléments d'une table qui change de version (creator-update-fit-menu.ts) : la ligne de l'écran de mise à jour. */
  let updateFit: { row(table: TableEntry, update: TableUpdate, back: () => void): Action | undefined } | undefined;
  function provideUpdateFit(fit: typeof updateFit): void {
    updateFit = fit;
  }
  function provideCreations(fit: CreatorFit): void {
    creations = fit;
  }

  /** Retire une entrée du menu système (« Quitter » quand Cyber Pinball est le shell de Windows). */
  function withdrawSystemItem(id: SystemItemId): void {
    systemItems.delete(id);
  }

  /** « Depuis un ami… » de l'entonnoir d'ajout : fourni par le menu des amis (friends-menu.ts), créé après. */
  let addFromFriend: { detail(): string; open(back: () => void): void } | undefined;
  function provideAddFromFriend(source: { detail(): string; open(back: () => void): void }): void {
    addFromFriend = source;
  }

  const layout = () => (host.root ? layoutOf(host.root) : undefined);
  const tablesDir = () => layout()?.tables ?? '';
  const find = (file: string) => host.tables().find((t) => samePath(t.file, file));
  const tableCleanup = createTableCleanup({
    tables: () => host.tables(),
    tablesDir: () => tablesDir(),
    trashRoot: () => layout()!.trash,
    openCustom: (build, at) => openCustom(build, at),
    cursor: () => cursor,
    task: (message, work) => task(message, work),
    progress: (message) => showOpening(message),
    reload: () => reloadTables(),
    notice: (heading, lines, then) => go({ kind: 'notice', heading, lines, then }),
    holders: (file) => holdersOf(file),
    back: () => openAllTables(),
  });
  // Les listes de lecture de Popper reprises comme collections (popper-collections-menu.ts).
  const popperCollections = createPopperCollections({
    root: () => host.root,
    tables: () => host.tables(),
    collections: () => host.popperCollections,
    pickFolder: async () => (await pickPaths({ title: t('Dossier de PinUP Popper'), icon: 'folder', purpose: tLater('Reprise des listes de lecture de Popper'), mode: 'folder', start: 'desktop' }))?.[0],
    openCustom: (build, at) => openCustom(build, at),
    cursor: () => cursor,
    task: (message, work) => task(message, work),
  });
  const installationImport = createInstallationImport({
    root: () => host.root,
    tables: () => host.tables(),
    pickFolder: async () => (await pickPaths({ title: t('Dossier de l’autre installation'), icon: 'folder', purpose: tLater('Reprise de tables d’une autre installation'), mode: 'folder', start: 'desktop' }))?.[0],
    openCustom: (build, at) => openCustom(build, at),
    isOpen: (build) => screen?.kind === 'custom' && (screen as Extract<Screen, { kind: 'custom' }>).build === build,
    cursor: () => cursor,
    task: (message, work) => task(message, work),
    canCollect: () => Boolean(host.popperCollections),
    collect: (layout, vpx) => popperCollections.afterImport(layout, vpx),
    install: (paths, back, vpxHints, collect) => startImport(paths, 'copy', undefined, undefined, true, undefined, back, vpxHints, collect),
    web: (after) => catalogUi.webAction('add.installation', { query: partWebQuery('table', 'table'), received: (file) => startImport([file], 'copy', undefined, undefined, true) }, after),
    back: () => openAdd(),
  });
  // « Tables de Future Pinball » (19/11/2026) : écran à part (futurepinball-ui.ts), branché ici.
  const futurePinballUi = createFuturePinballUi({
    dataDir: () => host.dataDir,
    root: () => host.root,
    downloads: () => downloads,
    tablesDir: () => tablesDir(),
    tables: () => host.tables(),
    pickFolder: async () => (await pickPaths({ title: t('Dossier de {game}', { game: FUTURE_PINBALL_NAME }), icon: 'folder', purpose: tLater('Dossier de Future Pinball'), mode: 'folder', start: 'desktop' }))?.[0],
    // Créé plus bas : lu au moment du choix.
    openCatalog: () => catalogUi.openFuturePinball(),
    pickTables: () => pickPaths({ title: t('Tables de {game}', { game: FUTURE_PINBALL_NAME }), icon: 'import', purpose: tLater('Ajout d’une table de Future Pinball'), mode: 'files', filter: { label: t('Tables de {game}', { game: FUTURE_PINBALL_NAME }), extensions: ['fpt'] }, start: 'desktop' }),
    openCustom: (build, at) => openCustom(build, at),
    cursor: () => cursor,
    task: (message, work) => task(message, work),
    openPath: (target, what) => openPathForUser(target, what),
    vps: () => vpsForImport(),
    added: (file) => reloadTables(file),
    // VPinMediaDB, puis l'image du fronton et du plateau de la base VPS pour ce qu'il n'a pas.
    fetchMedias: (file) =>
      void mediaDownload
        .fillMissing([file], { quiet: true })
        .then(() => fillVpsImages([file]))
        .catch((error: Error) => console.log(`${FUTURE_PINBALL_NAME} : médias de ${file} pas reçus (${error.message}).`)), // i18n-ignore : journal
    openSheet: (entry, back) => {
      sheetReturn = back;
      openSheet(entry);
    },
    back: () => openAdd(),
  });
  // Pinball FX3 depuis un dossier du jeu choisi à la main (19/11/2026) : pinballfx3-folder-ui.ts, branché dans buildZen.
  const pinballFx3Folder = createPinballFx3FolderUi({
    dataDir: () => host.dataDir,
    setup: () => zenSetup('pinballfx3', host.dataDir),
    pickFolder: async () => (await pickPaths({ title: t('Dossier de {game}', { game: 'Pinball FX3' }), icon: 'folder', purpose: tLater('Dossier de Pinball FX3'), mode: 'folder', start: 'desktop' }))?.[0],
    reopen: (stay) => openZen('pinballfx3', undefined, stay ? cursor : undefined),
    broadcast: () => host.broadcast(),
    downloads: () => downloads,
  });
  // Pinball FX depuis un dossier du jeu choisi à la main (11/12/2026) : pinballfx-folder-ui.ts, branché dans buildZen.
  const pinballFxFolder = createPinballFxFolderUi({
    dataDir: () => host.dataDir,
    setup: () => zenSetup('pinballfx', host.dataDir),
    pickFolder: async () => (await pickPaths({ title: t('Dossier de {game}', { game: 'Pinball FX' }), icon: 'folder', purpose: tLater('Dossier de Pinball FX'), mode: 'folder', start: 'desktop' }))?.[0],
    reopen: (stay) => openZen('pinballfx', undefined, stay ? cursor : undefined),
  });
  // Pinball FX Midnight depuis un dossier du jeu choisi à la main (11/12/2026) : le même écran, branché dans buildZen.
  const midnightFolder = createPinballFxFolderUi(
    {
      dataDir: () => host.dataDir,
      setup: () => zenSetup('pinballfxmidnight', host.dataDir),
      pickFolder: async () => (await pickPaths({ title: t('Dossier de {game}', { game: PINBALLFX_MIDNIGHT_GAME.name }), icon: 'folder', purpose: tLater('Dossier de Pinball FX Midnight'), mode: 'folder', start: 'desktop' }))?.[0],
      reopen: (stay) => openZen('pinballfxmidnight', undefined, stay ? cursor : undefined),
    },
    { game: PINBALLFX_MIDNIGHT_GAME, key: 'midnight' },
  );
  // Frontons des tables de Pinball FX (29/11/2026) : pack de LaunchBox et frontons fabriqués, branchés dans buildZen.
  const pinballFxBackglass = createPinballFxBackglassUi({
    dataDir: () => host.dataDir,
    root: () => host.root,
    tablesDir: () => layout()?.tables,
    rendererDir: path.join(__dirname, '..', 'renderer'),
    entries: () => host.tables().filter((x) => x.emulator === 'pinballfx'),
    downloadsDir: () => host.downloadsDir?.() ?? app.getPath('downloads'),
    ...(host.openPage ? { openPage: (page: { name: string; url: string }, after: () => void) => host.openPage!(page, after) } : {}),
    pickZip: async () => (await pickPaths({ title: t('Pack des médias de Pinball FX'), icon: 'import', purpose: tLater('Pack des médias de Pinball FX'), mode: 'files', filter: { label: t('Archive zip'), extensions: ['zip'] }, start: 'desktop' }))?.[0],
    reload: (files) => (files.length ? reloadTables(files[0]) : host.broadcast()),
    reopen: () => openZen('pinballfx'),
    broadcast: () => host.broadcast(),
  });
  const mediaImport = createMediaImport({
    tablesDir: () => layout()?.tables,
    trashRoot: () => layout()?.trash,
    tables: () => host.tables(),
    romsOf: (t) => cachedScript(t.file, host.dataDir)?.roms ?? [],
    vps: () => vpsForImport(),
    pickDirectory: async () => (await pickPaths({ title: t('Dossier de PinUP Popper ou de PinballX'), icon: 'import', purpose: tLater('Reprise des médias d’un autre frontend'), mode: 'folder', start: 'desktop' }))?.[0],
    installation: (dir) => findInstallation(dir, [host.root].filter((r): r is string => Boolean(r)), installationHints()),
    takeTables: (layout, vpx) => installationImport.openChecked(layout, vpx),
    openCustom: (build, at) => openCustom(build, at),
    openSystem: () => openSystem(),
    openNotice: (heading, lines) => openNotice(heading, lines),
    task: (message, work) => task(message, work),
    progress: (message) => {
      busy = message;
      host.broadcast();
    },
    reload: () => reloadTables(),
  });

  // Base VPS : lue dans downloads au premier ajout, mise à jour en arrière-plan.
  let vpsDb: VpsDb | undefined;
  let vpsLoaded = false;
  let vpsRefresh: Promise<VpsRefresh> | undefined;
  /** Raison du dernier échec de mise à jour (sans réseau…). */
  let vpsProblem: string | undefined;

  function refreshVps(force = false): Promise<VpsRefresh> {
    const dir = layout()?.downloads;
    if (!dir) return Promise.resolve({ status: 'offline' });
    vpsRefresh ??= refreshVpsDb(dir, force ? { force: true } : {})
      .then((result) => {
        if (result.status === 'updated') vpsLoaded = false;
        vpsProblem = result.status === 'offline' ? result.message : undefined;
        return result;
      })
      .finally(() => (vpsRefresh = undefined));
    return vpsRefresh;
  }

  /** Base pour un ajout : le cache tout de suite (mis à jour pour la fois suivante), sinon le premier téléchargement. */
  /** Images de la base VPS déjà reçues : adresse → fichier. */
  const vpsImageFiles = new Map<string, string>();

  /**
   * Ce que VPinMediaDB n'a pas pour ces tables : l'image du fronton (aperçu d'un .directb2s) et celle du
   * plateau que donne la base VPS (vpsGameImages), rangées comme médias quand la table n'en a pas ; rien
   * n'est remplacé, la source est notée. 20/11/2026 : Ghostbusters Limited Edition n'est pas sur
   * VPinMediaDB, son fronton restait dessiné alors que VPS en connaît cinq. Rend le nombre d'images rangées.
   */
  async function fillVpsImages(files: string[]): Promise<number> {
    const db = await vpsForImport().catch(() => undefined);
    if (!db) return 0;
    let placed = 0;
    for (const file of files) {
      const table = find(file);
      if (!table) continue;
      const source = tableSourceOf(table.info);
      const vpsId = source?.vpsGameId ?? table.info.Info?.VPSId;
      const game = vpsId ? db.games.find((g) => g.id === vpsId) : undefined;
      if (!game) continue;
      const version = source ? (game.tableFiles ?? []).find((f) => f.id === source.vpsFileId) : undefined;
      const images = vpsGameImages(game, version);
      const have = new Set(scanTableMedias(table).map((m) => m.type));
      for (const [type, url] of [['Backglass', images.backglass], ['Playfield', images.playfield]] as const) {
        if (!url || have.has(type)) continue;
        try {
          await mediaSearch.stagePreviews([{ url }], vpsImageFiles, t('Vignettes'), { quiet: true });
        } catch {
          continue;
        }
        const staged = vpsImageFiles.get(url);
        if (!staged || !fs.existsSync(staged)) continue;
        if (placeMissingMedia(table, infoFileFor(table, tablesDir()), type, staged, { origin: 'VPS', url, vpsId: game.id })) {
          placed++;
          console.log(`Médias : ${type} de « ${table.title} » pris de la base VPS (${url}), VPinMediaDB n'en a pas.`); // i18n-ignore : journal
        }
      }
    }
    if (placed) reloadTables(files[0]);
    return placed;
  }

  /** La base VPS déjà reçue, sans réseau (lue une fois, relue après une mise à jour). */
  function vpsCached(): VpsDb | undefined {
    const dir = layout()?.downloads;
    if (!dir) return undefined;
    if (!vpsLoaded) {
      vpsDb = loadVpsDb(dir);
      vpsLoaded = true;
    }
    return vpsDb;
  }

  async function vpsForImport(): Promise<VpsDb | undefined> {
    const load = vpsCached;
    if (load()) {
      void refreshVps();
      return vpsDb;
    }
    busy = t('Téléchargement de la base VPS (environ 8 Mo, une seule fois)…');
    host.broadcast();
    await refreshVps();
    return load();
  }

  function go(next: Screen, at = 0): void {
    // Mode invité : un écran fermé ne s'ouvre pas, le cadenas le dit.
    if (!(next.kind === 'custom' && building(next.build).guestOpen) && !host.peut(GUEST_SCREENS[next.kind])) return;
    const table = tableOf(next);
    if (table && host.tableAllowed?.(table) === false) return;
    if (screen?.kind === 'custom' && anchor?.screen === screen && anchor.id !== undefined) lastFocus.set((screen as Extract<Screen, { kind: 'custom' }>).build, anchor.id);
    if (screen !== next) {
      endPromptInput(screen);
      if (screen?.kind === 'pinballFxModes') screen.onClose?.();
    }
    screen = next;
    host.usage?.screen(next.kind);
    cursor = at;
    host.enter();
    host.broadcast();
  }

  function leave(): void {
    // Le menu se ferme : un message laissé ne revient pas à sa prochaine ouverture (gesture-flash.ts).
    userGesture();
    endPromptInput(screen);
    if (screen?.kind === 'pinballFxModes') screen.onClose?.();
    screen = undefined;
    lastFocus = new WeakMap();
    section = undefined;
    systemGroup = undefined;
    systemChosen = undefined;
    systemReturn = undefined;
    systemExit = undefined;
    sheetReturn = undefined;
    sheetManage = undefined;
    backTrail.reset();
    host.leave();
    host.broadcast();
  }

  /**
   * Le processus va être remplacé par un autre (assistant, relance) : l'ancien écran reste jusqu'à la première
   * image du nouveau, plusieurs secondes sur une borne lente. Il dit tout de suite que ça s'ouvre et ignore les touches.
   */
  function showOpening(message: string): void {
    busy = message;
    host.broadcast();
  }

  /** Opération longue : l'écran affiche le message et ignore les touches. */
  async function task(message: string, work: () => Promise<void> | void): Promise<void> {
    busyCount++;
    busy = message;
    host.broadcast();
    await new Promise((resolve) => setTimeout(resolve, 60));
    try {
      await work();
    } catch (error) {
      const err = error as Error;
      screen = { kind: 'notice', heading: t('Opération interrompue'), lines: [systemErrorReason(err)], then: leave };
      cursor = 0;
    } finally {
      if (--busyCount === 0) busy = undefined;
      // L'opération a pu remplir ou changer l'écran (inventaire des ROM, analyse) : il relit ce qu'il montre.
      reads.fresh = false;
      host.broadcast();
    }
  }

  // ---------- Ouvertures ----------

  /**
   * Menu système. Depuis les tables (Retour, roue dentée) : ses rubriques. Depuis un écran qui
   * s'en est ouvert (son « Retour ») : la rubrique d'où l'on venait, sur l'entrée choisie.
   */
  function openSystem(): void {
    if (!screen) {
      // Depuis les tables : la racine, le curseur sur « Tables », sous le champ de recherche (décision du 13/12/2026).
      systemGroup = systemChosen = systemReturn = systemExit = undefined;
    }
    const back = systemReturn;
    systemReturn = undefined;
    if (back) return back();
    openSystemGroup(systemGroup, systemChosen);
  }

  /** Les rubriques du menu système, quel que soit l'écran ouvert (roue dentée). */
  function openSystemRoot(): void {
    systemReturn = undefined;
    systemExit = undefined;
    openSystemGroup(undefined);
  }

  /**
   * Une rubrique comme écran d'une fonction, hors du Menu système (la Communauté, depuis son
   * médaillon) : le même écran que dans le menu, dont le « Retour » ramène à `back`.
   */
  function openSystemGroupFrom(group: SystemGroupId, back: () => void): void {
    if (!host.peut('menu.system')) return back();
    systemReturn = undefined;
    systemExit = { group, back };
    openSystemGroup(group);
  }

  /** Ce qu'une rubrique ajoute en tête de son écran (sous-titre, texte d'introduction). */
  function decorateSystemGroup(group: SystemGroupId, decor: () => { subheading?: string; lead?: string }): void {
    systemDecor.set(group, decor);
  }

  /** Une entrée du menu système ouverte depuis un autre écran : son « Retour » ramène à `back`. */
  function runSystemItem(id: SystemItemId, back: () => void): void {
    const item = systemItems.get(id);
    // Retirée en jeu local : un raccourci venu d'ailleurs (pastille, téléphone) ne la rouvre pas.
    if (!item || hiddenInLocalPlay(id, localPlay())) return back();
    if (!systemEntryOpen(id, () => runSystemItem(id, back))) return;
    section = SYSTEM_ITEMS[id].icon;
    systemReturn = back;
    runAction(item.run, back);
  }

  /**
   * Une entrée qui règle la borne s'ouvre au maître ; un Adulte donne d'abord le PIN du profil principal, puis `retry`
   * rouvre l'entrée. Vrai : elle s'ouvre maintenant.
   */
  function systemEntryOpen(id: SystemEntryId, retry: () => void): boolean {
    const access = host.entryAccess?.(id) ?? 'open';
    if (access === 'master') host.askMaster?.(retry);
    else if (access === 'open') host.entryOpened?.(id);
    return access === 'open';
  }

  /** Une rubrique ou une entrée que le Menu système montre sur cette borne (fournie, pas retirée par le jeu local). */
  function systemShown(id: SystemEntryId): boolean {
    return isSystemGroup(id) ? systemEntries(id).length > 0 : systemItems.has(id) && !hiddenInLocalPlay(id, localPlay());
  }

  /** Le Menu système sur une rubrique (undefined : la racine), la sélection sur `at` : le « Retour » d'une recherche. */
  function openSystemAt(group: SystemGroupId | undefined, at?: SystemEntryId): void {
    systemReturn = undefined;
    systemExit = undefined;
    systemChosen = at;
    openSystemGroup(group, at);
  }

  /** Où l'on est dans le Menu système : la rubrique affichée et l'entrée sous le curseur (la recherche y ramène). */
  function systemHere(): { group: SystemGroupId | undefined; at: SystemEntryId | undefined } | undefined {
    if (screen?.kind !== 'system') return undefined;
    // Sur le champ de recherche de la racine : « search », que openSystemGroup y ramène.
    if (searchField(systemGroup) && cursor === 0) return { group: systemGroup, at: 'search' };
    return { group: systemGroup, at: systemEntries(systemGroup)[cursor - (searchField(systemGroup) ? 1 : 0)] };
  }

  /**
   * Un réglage rangé dans l'écran d'une entrée (recherche du Menu système) : l'entrée s'ouvre, son
   * « Retour » ramenant à `back` ; puis chaque ligne de `steps`, qui ouvre l'écran suivant ; le curseur se
   * pose enfin sur la ligne du réglage. Chaque ligne est donnée par ses noms possibles (une ligne change de
   * nom selon l'état : « Activer… », « Désactiver… ») et retrouvée par le début de son libellé, en
   * français comme dans la langue affichée (actionIndex). Une ligne absente sur cette borne ou dans cet
   * état : on reste sur l'écran atteint, et false le dit (journal).
   */
  async function reachSystemPlace(parent: SystemItemId, steps: readonly (readonly string[])[], targets: readonly string[], back: () => void): Promise<boolean> {
    const indexOf = (actions: readonly Action[], names: readonly string[]) => names.map((n) => actionIndex(actions, n)).find((i) => i >= 0) ?? -1;
    runSystemItem(parent, back);
    for (const names of steps) {
      if (!screen) return false;
      const built = build();
      const index = indexOf(built.actions, names);
      if (index < 0) {
        console.log(`Recherche : « ${names.join(' » ou « ')} » introuvable dans l'écran de « ${parent} » (${built.actions.map((a) => a.label).join(' · ')}).`); // i18n-ignore : journal
        return false;
      }
      const result = runAction(built.actions[index]!.run, built.back);
      if (result instanceof Promise) await result;
    }
    if (!screen) return false;
    const index = indexOf(build().actions, targets);
    if (index < 0) {
      console.log(`Recherche : « ${targets.join(' » ou « ')} » introuvable dans l'écran atteint depuis « ${parent} ».`); // i18n-ignore : journal
      return false;
    }
    cursor = index;
    anchor = undefined;
    host.broadcast();
    return true;
  }

  /** Toutes les lignes des écrans du Menu système, relevées sur les écrans eux-mêmes (system-index.ts). */
  function exploreSystem(): ScreenRow[] {
    return systemIndex({ item: (id) => systemItems.get(id), shown: (id) => systemShown(id), visible: shownActions });
  }

  /**
   * Une ligne de l'index vivant : l'entrée s'ouvre (son « Retour » ramène à `back`), puis chaque écran
   * déclaré du chemin, par la ligne qui l'ouvre ; le curseur se pose sur la ligne. Une ligne disparue
   * entre-temps (l'état a changé) : on reste sur l'écran atteint, et false le dit (journal).
   */
  async function reachSystemRow(row: ScreenRow, back: () => void): Promise<boolean> {
    runSystemItem(row.parent, back);
    for (const step of row.steps as readonly IndexStep[]) {
      if (!screen) return false;
      const built = build();
      const index = rowIndex(built.actions, step);
      if (index < 0) {
        console.log(`Recherche : « ${step.label} » introuvable dans l'écran « ${built.heading} » (${row.parent}).`); // i18n-ignore : journal
        return false;
      }
      const result = runAction(built.actions[index]!.run, built.back);
      if (result instanceof Promise) await result;
    }
    if (!screen) return false;
    const index = rowIndex(build().actions, row);
    if (index < 0) {
      console.log(`Recherche : « ${row.label} » introuvable dans l'écran atteint depuis « ${row.parent} ».`); // i18n-ignore : journal
      return false;
    }
    cursor = index;
    anchor = undefined;
    host.broadcast();
    return true;
  }

  /**
   * Garde de l'index (system-index.ts) : les écrans du Menu système atteints par des lignes qui les
   * déclarent. Une ligne d'un de ces écrans qui en ouvre un autre sans le déclarer (`opens`, ou `screen`
   * pour une entrée) le laisse hors de la recherche : le journal le dit, une fois par ligne.
   */
  const indexedScreens = new WeakSet<() => Built>();
  const undeclaredSaid = new Set<string>();
  function watchIndex(before: Screen | undefined, selected: Action, built: Built): void {
    if (!before || screen === before || screen?.kind !== 'custom') return;
    const opened = (screen as Extract<Screen, { kind: 'custom' }>).build;
    const fromSystem = before.kind === 'system' || (before.kind === 'custom' && indexedScreens.has((before as Extract<Screen, { kind: 'custom' }>).build));
    // Un écran de geste déclaré exprès (opens: false) : ni signalé, ni suivi.
    if (!fromSystem || selected.opens === false) return;
    const declared = selected.opens === opened || (before.kind === 'system' && [...systemItems.values()].some((item) => item.screen === opened));
    const wasKnown = indexedScreens.has(opened);
    indexedScreens.add(opened);
    // Un retour (vers l'écran d'avant, déjà connu) n'ouvre rien de nouveau.
    if (declared || wasKnown || selected.run === built.back || selected.label === t('Retour')) return;
    const said = `${built.heading} › ${selected.label}`;
    if (undeclaredSaid.has(said)) return;
    undeclaredSaid.add(said);
    console.warn(`Index de recherche : « ${said} » ouvre un écran sans le déclarer (opens ou screen) : la recherche ne le voit pas.`); // i18n-ignore : journal
  }

  /**
   * La lettre ou le chiffre tapé sur un vrai clavier, sinon undefined. Jamais une touche relevée comme
   * bouton de la borne (un encodeur clavier envoie Start sur 1, les flippers sur Maj…), ni un raccourci.
   */
  function typedChar(input: Input): string | undefined {
    if (input.type !== 'keyDown' || input.control || input.alt || input.meta) return undefined;
    const char = input.key && input.key.length === 1 && /[\p{L}\p{N}]/u.test(input.key) ? input.key : undefined;
    if (!char) return undefined;
    const buttons = Object.values(host.keys()).flatMap((v) => (Array.isArray(v) ? v : []));
    if (buttons.includes(input.code) || input.code === CONFIG_KEY || (host.zoneKeys?.() ?? []).includes(input.code)) return undefined;
    return char;
  }

  /** Lettre tapée sur un écran du Menu système : la recherche s'ouvre avec elle (system-search-menu.ts). */
  let typeToSearch: ((char: string) => void) | undefined;
  function provideTypeToSearch(open: (char: string) => void): void {
    typeToSearch = open;
  }

  /**
   * Entrées d'une rubrique (de la racine : ses rubriques et ses entrées) que l'application fournit. Une
   * rubrique dont il ne reste rien (jeu local, entrées absentes de cette borne) n'est pas montrée.
   */
  function systemEntries(group: SystemGroupId | undefined): SystemEntryId[] {
    const local = localPlay();
    return (group ? SYSTEM_GROUPS[group].entries : SYSTEM_ROOT_ENTRIES).filter((id) => (isSystemGroup(id) ? systemEntries(id).length > 0 : systemItems.has(id) && !hiddenInLocalPlay(id, local)));
  }

  /** Le champ de recherche en tête de la racine : il décale d'un rang les entrées de l'arbre. */
  function searchField(group: SystemGroupId | undefined): boolean {
    return group === undefined && systemItems.has('search');
  }

  /** « Jouer en local » activé (localplay.ts). */
  function localPlay(): boolean {
    return host.localPlay?.() === true;
  }

  /** Une entrée attend l'utilisateur (pastille rouge) ; une rubrique, dès que l'une des siennes. */
  function systemAttention(id: SystemEntryId): boolean {
    return isSystemGroup(id) ? systemEntries(id).some(systemAttention) : Boolean(systemItems.get(id)?.attention);
  }

  /** Ouvre une rubrique, la sélection sur `at`, sinon sur la première entrée à pastille. */
  function openSystemGroup(group: SystemGroupId | undefined, at?: SystemEntryId): void {
    section = undefined;
    // Revenu au menu système : une fiche ouverte ensuite d'ailleurs ne ramène plus à « Toutes les tables ».
    sheetReturn = undefined;
    sheetManage = undefined;
    systemGroup = group;
    const entries = systemEntries(group);
    const field = searchField(group);
    // Revenu de la recherche ouverte par le champ : sur le champ.
    if (field && at === 'search') return go({ kind: 'system', group }, 0);
    const chosen = at ? entries.indexOf(at) : -1;
    // Jamais sur le champ de recherche en arrivant : la première entrée de l'arbre (Tables) est au rang suivant.
    go({ kind: 'system', group }, (field ? 1 : 0) + (chosen >= 0 ? chosen : group ? Math.max(0, entries.findIndex(systemAttention)) : 0));
  }

  /** Entrée du menu système : une rubrique s'ouvre ; une entrée fournie fait ce qu'elle fait. */
  function runSystemEntry(id: SystemEntryId): void {
    // Mode invité : aucune entrée du menu système, par quelque chemin qu'on y arrive (clic, autopilote).
    if (!host.peut('menu.system')) return;
    if (!systemEntryOpen(id, () => runSystemEntry(id))) return;
    host.usage?.menu(id);
    systemChosen = id;
    if (systemGroup === undefined) {
      // Choisie à la racine : la rubrique ramène à la racine (pas au médaillon).
      systemExit = undefined;
    }
    if (isSystemGroup(id)) return openSystemGroup(id);
    section = SYSTEM_ITEMS[id].icon;
    runAction(systemItems.get(id)!.run, () => openSystemGroup(undefined));
  }

  /** Remonte d'un cran : la rubrique parente (ou la racine), la sélection sur celle qu'on quitte. */
  function systemUp(group: SystemGroupId): void {
    if (systemExit?.group === group) {
      const back = systemExit.back;
      systemExit = undefined;
      systemGroup = systemChosen = undefined;
      return back();
    }
    const path = systemPathOf(group) ?? [];
    systemChosen = group;
    openSystemGroup(path.at(-1), group);
  }

  /**
   * Écran fourni par l'appelant (configurations de la borne) ; ses actions ouvrent les écrans
   * suivants. `table` : la table dont il parle (ses médias, ses fichiers…), sinon aucune.
   */
  function openCustom(build: () => Built, at?: number, table?: string): void {
    // Le même écran redessiné après un de ses gestes (un réglage qu'on fait défiler, un onglet, un
    // filtre) : il reste le même écran, et le curseur reste sur l'élément qu'il montrait (focus.ts),
    // jusqu'à ce qu'on en sorte. Un nouvel écran obligeait à revenir sur « Période » après chaque
    // appui (13/11/2026). Un rang donné (`at`) est obéi.
    const same = screen?.kind === 'custom' && (screen as Extract<Screen, { kind: 'custom' }>).build === build && (screen as Extract<Screen, { kind: 'custom' }>).table === table;
    if (same) {
      // Un rang donné sur le même écran (son état a changé : recherche finie, version trouvée) : le
      // curseur y va, mais l'écran reste le même pour le retour nommé. Rouvert comme un nouvel écran,
      // il s'empilait sous son ancien titre et son retour annonçait cet écran-là (« Mise à jour de
      // Cyber Pinball » depuis « 0.2.3-essai.1 est disponible », 20/11/2026).
      if (at !== undefined) {
        cursor = at;
        anchor = undefined;
        // Ce qu'il montre a changé : relu comme à une ouverture (kept).
        reads.fresh = false;
      }
      host.enter();
      host.broadcast();
      return;
    }
    // Retour sur un écran déjà visité : le curseur sur l'élément qu'on y avait choisi, s'il est encore là.
    const known = at === undefined ? lastFocus.get(build) : undefined;
    const next: Screen = { kind: 'custom', build, table };
    let back = -1;
    if (known !== undefined) {
      // Cette construction est l'ouverture du nouvel écran : ses lectures (kept) sont les siennes.
      reads = { of: next, values: new Map(), fresh: false };
      back = indexOfId(actionIds(shownActions(building(build))), known);
      reads.fresh = true;
    }
    go(next, at ?? Math.max(0, back));
  }

  /** Le tirage attend le choix ou la fermeture du sélecteur. */
  function chooseSurprisePlayers(table: TableEntry): Promise<PinballFxGameMode | undefined> {
    return new Promise((resolve) => {
      const shown = openPinballFxModes(table, (mode) => {
        resolve(mode);
        leave();
      }, (build) => {
        const next: Screen = { kind: 'pinballFxModes', build, file: table.file, onClose: () => resolve(undefined) };
        go(next);
        if (screen !== next) resolve(undefined);
      }, () => leave(), true);
      if (!shown) resolve(undefined);
    });
  }

  /** Saisie d'un nom avec le clavier à l'écran (ou un vrai clavier). */
  function openPrompt(heading: string, label: string, value: string, done: (value: string | undefined) => void, lead?: string, options?: PromptOptions): void {
    const prefix = options?.prefixes?.length ? { prefixes: options.prefixes, prefixAt: Math.min(options.prefix ?? 0, options.prefixes.length - 1) } : {};
    // Un texte donné à l'ouverture (la lettre tapée qui a ouvert la recherche) : on continue à la suite.
    const next: Screen = { kind: 'prompt', heading, lead, editor: options?.code ? newCodeEditor(label, value, options.code === 'recovery') : { kind: 'text', label, value, cursor: 0, shift: false, typed: Boolean(options?.live && value), ...prefix, ...(options?.secret ? { secret: true } : {}) }, done, table: tableOf(screen), ...(options?.onInput ? { onInput: options.onInput } : {}), ...(options?.live ? { live: options.live } : {}) };
    promptSeen.set(next, value);
    go(next);
  }

  /** Le dernier texte signalé de chaque saisie (onInput) : un signal par changement, pas par dessin. */
  const promptSeen = new WeakMap<Screen, string>();
  /** Après un geste sur une saisie : son texte a-t-il changé ? Alors onInput le dit. */
  function notePromptInput(): void {
    if (screen?.kind !== 'prompt' || !screen.onInput || screen.editor?.kind !== 'text') return;
    const value = screen.editor.value;
    if (promptSeen.get(screen) === value) return;
    promptSeen.set(screen, value);
    screen.onInput(value.trim().length > 0);
  }
  /** La saisie se ferme ou cède la place (validée, annulée, remplacée par un autre écran) : plus de texte en cours. */
  function endPromptInput(s: Screen | undefined): void {
    if (s?.kind === 'prompt' && s.onInput) s.onInput(false);
  }

  function openNotice(heading: string, lines: string[], then: () => void = leave): void {
    go({ kind: 'notice', heading, lines, then, table: tableOf(screen) });
  }

  /** La fiche de la table ; « Gérer la table… » quand c'est de là qu'on revient (sheetManage). */
  function openSheet(table: TableEntry, flash?: string): void {
    // Fiche d'une table d'un jeu de Zen : le jeu installé ou non, relu ici, une fois.
    if (isZenEmulator(table.emulator)) zenUi[table.emulator].now = zenSetup(table.emulator, host.dataDir);
    go({ kind: 'sheet', file: table.file, flash, ...(sheetManage && samePath(sheetManage, table.file) ? { manage: true } : {}) });
  }

  /** Menu système > Tables > Toutes les tables : la liste, la sélection sur `focus` (une table). */
  function openAllTables(focus?: string): void {
    const at = focus ? sortTables(host.tables(), 'title').findIndex((x) => samePath(x.file, focus)) : -1;
    openCustom(buildAllTables, Math.max(0, at));
  }

  /** Ligne de l'entrée « Mises à jour des tables » (menu système, entonnoir d'ajout). */
  function tableUpdatesDetail(): string {
    const n = tableUpdates.count();
    if (n) return tn(n, '{n} table a une nouvelle version chez VPS', '{n} tables ont une nouvelle version chez VPS');
    const doubt = tableUpdates.unsureCount();
    if (doubt) return tn(doubt, 'Tout est à jour · {n} table à confirmer', 'Tout est à jour · {n} tables à confirmer');
    return t('Nouvelles versions des tables installées, comparées à la base VPS');
  }

  function buildAllTables(): Built {
    const back = () => openSystem();
    const list = sortTables(host.tables(), 'title');
    const actions: Action[] = [];
    const rows: Row[] = list.map((table) => {
      const plays = table.info.User?.StartCount ?? 0;
      // Une nouvelle version chez VPS : la pastille, et la ligne mène à l'écran de mise à jour de la table.
      const update = tableUpdates.forTable(table);
      const action =
        actions.push({
          label: table.title,
          key: `table:${table.file}`,
          run: () => {
            if (update) return tableUpdatesUi.openFor(table, () => openAllTables(table.file));
            sheetReturn = () => openAllTables(table.file);
            openSheet(table);
          },
        }) - 1;
      return {
        text: table.title,
        detail: [table.manufacturer, table.year, table.version].filter(Boolean).join(' · ') || undefined,
        badges: [...(update ? [t('Mise à jour')] : []), plays ? tn(plays, 'Jouée {n} fois', 'Jouée {n} fois') : t('Jamais jouée')],
        // Vue une fois (liste ou écran de la table) : plus de pastille, l'étiquette reste.
        ...(update && tableUpdates.isNew(table) ? { unread: true } : {}),
        action,
        pick: true,
      };
    });
    actions.push({ label: t('Ajouter une table'), icon: 'table-add', key: 'add', run: () => runSystemItem('add-table', () => openAllTables()) });
    if (list.length) actions.push({ label: t('Supprimer plusieurs tables…'), detail: t('Cocher, puis mettre à la corbeille d’un coup'), icon: 'trash', key: 'cleanup', door: 'sheet.remove', opens: false as const, run: () => tableCleanup.open() });
    actions.push({ label: t('Retour'), icon: 'back', key: 'back', run: back });
    return {
      heading: SYSTEM_ITEMS['all-tables'].label,
      icon: SYSTEM_ITEMS['all-tables'].icon,
      lead: list.length
        ? t('Valider : la fiche de la table, avec les mêmes actions que depuis la roue. Retour, dans la fiche, revient ici.')
        : t('Aucune table pour le moment : « Ajouter une table » en installe une.'),
      sections: [{ title: tn(list.length, '{n} table', '{n} tables'), rows }],
      actions,
      back,
    };
  }

  const progress = (message: string) => {
    busy = message;
    host.broadcast();
  };

  // Index de VPinMediaDB, recherche approfondie du jeu et aperçus, partagés par le plan
  // automatique et les propositions de chaque média.
  const mediaSearch = createMediaSearch({ host, layout, tablesDir, progress, vps: () => vpsForImport(), downloads: () => downloads });

  // Règles trouvées seules (table-rules.ts) : carte et texte du .vpx, feuille de règles, vidéo.
  // La base VPS déjà téléchargée seulement : ouvrir les règles ne lance aucun gros téléchargement.
  const rulesGame = async (table: TableEntry) => {
    const dir = layout()?.downloads;
    if (dir && !vpsLoaded) {
      vpsDb = loadVpsDb(dir);
      vpsLoaded = true;
    }
    if (!vpsDb) return 'no-catalog' as const;
    const found = tableGame(vpsDb, table, await mediaSearch.evidence(table, false));
    return found.game ?? ('no-game' as const);
  };
  const tableRules = createTableRules({
    dataDir: host.dataDir,
    english: () => language() === 'en',
    language: () => language(),
    game: rulesGame,
    vpxCard: (table) => mediaSearch.vpxImages(table).find((i) => i.type === 'GameHelp')?.file,
    vpxRules: (table) => mediaSearch.vpxInfo(table.file)?.rules,
    playfield: (table) => readVpxPlayfield(table.file),
    ownMedia: (table, file) => host.ownMedia?.(table, file),
    playfieldImage: (table) => mediaSearch.vpxImages(table).find((i) => i.type === 'Playfield')?.file,
    playfieldView: (table) => ownPlayfieldView(table, host.root),
    // Règles trouvées : la fiche et le livret relisent ce qu'ils montrent (kept).
    broadcast: () => changed(),
    requests: host.sheetRequests,
  });

  // Relevé automatique des tables pour les fiches de règles (rules-releve.ts) : au repos, en silence, coupable.
  const sheetSurvey = host.sheetRequests
    ? createSheetSurvey({
        dataDir: host.dataDir,
        requests: host.sheetRequests,
        tables: () => host.tables(),
        game: rulesGame,
        rules: (table) => mediaSearch.vpxInfo(table.file)?.rules,
        script: (table) => extractRuleScript(readVpxScript(table.file)),
        playfield: (table) => readVpxPlayfield(table.file),
        language: () => language(),
        idle: () => host.surveyIdle?.() ?? false,
        timers: host.surveyTimers !== false,
        log: (line) => console.log(line),
      })
    : undefined;

  // ---------- Crédits de la communauté (credits-menu.ts) ----------

  /** Jeu VPS d'une table, d'après sa provenance ou son identifiant VPS, sans rien télécharger (la base déjà là). */
  function vpsGameOf(table: TableEntry): VpsGame | undefined {
    const dir = layout()?.downloads;
    if (dir && !vpsLoaded) {
      vpsDb = loadVpsDb(dir);
      vpsLoaded = true;
    }
    const id = tableSourceOf(table.info)?.vpsGameId ?? (typeof table.info.Info?.VPSId === 'string' ? table.info.Info.VPSId.trim() : '');
    return id ? vpsDb?.games.find((g) => g.id === id) : undefined;
  }

  /** Médias de la table dont la provenance est notée ; les autres regroupés sur une ligne « Provenance non notée ». */
  function mediaCredits(table: TableEntry): MediaCredit[] {
    if (!host.root) return [];
    const out: MediaCredit[] = [];
    const unknown: string[] = [];
    for (const type of MANAGED_MEDIA_TYPES) {
      // La carte des règles est créditée avec les règles.
      if (type === 'GameHelp') continue;
      const files = ownMediaPages(table, host.root, type);
      if (!files.length) continue;
      const label = mediaTypeInfo(type).label;
      const origin = mediaOriginOf(table, type, files[0]);
      if (!origin) {
        unknown.push(label);
        continue;
      }
      const date = new Date(origin.date);
      const fromDb = origin.origin === MEDIADB_NAME;
      out.push({
        label,
        origin: origin.origin,
        ...(origin.author ? { authors: [origin.author] } : {}),
        ...(fromDb ? { url: MEDIADB_REPO_URL } : /^https?:\/\//.test(origin.url) ? { url: origin.url } : {}),
        ...(Number.isNaN(date.getTime()) ? {} : { detail: t('téléchargé le {date}', { date: formatDate(date, { day: '2-digit', month: '2-digit', year: 'numeric' }) }) }),
      });
    }
    if (unknown.length) out.push({ label: t('Autres médias'), origin: t('Provenance non notée'), detail: formatList(unknown) });
    return out;
  }

  /**
   * Ce que la borne sait des crédits d'une table : `quick` sans rien lire (classement de la
   * communauté, mode attente), `table` avec ce que l'auteur a écrit dans la table (résumé de la
   * fiche), `full` avec les fichiers du dossier, les médias et les règles (page « Crédits »).
   */
  /** Lu à l'ouverture de l'écran qui montre les crédits (fiche, page Crédits), gardé pour les touches qui suivent. */
  function creditsInput(table: TableEntry, depth: CreditsDepth): TableCreditsInput {
    return kept(`credits:${depth}:${table.file}`, () => readCreditsInput(table, depth));
  }

  function readCreditsInput(table: TableEntry, depth: CreditsDepth): TableCreditsInput {
    const input: TableCreditsInput = {
      game: vpsGameOf(table),
      source: tableSourceOf(table.info),
      infoAuthors: table.info.Info?.Authors,
      manufacturer: table.manufacturer,
      year: table.year,
      parts: partSourcesOf(table.info),
      present: {},
      medias: [],
      rules: [],
    };
    if (depth === 'quick') return input;
    const written = mediaSearch.vpxInfo(table.file);
    input.vpxAuthor = written?.author;
    input.vpxVersion = written?.version;
    if (depth === 'table') return input;
    const inv = inventory(table.file, !samePath(table.folder, tablesDir()));
    const script = cachedScript(table.file, host.dataDir);
    if (script?.usesPinmame && script.roms[0]) input.rom = script.roms[0];
    input.present = { b2s: Boolean(inv.backglass), pup: inv.pup.length > 0, altcolor: inv.serum.length + inv.vni.length > 0, altsound: inv.altsound.length > 0, music: inv.music > 0 };
    input.medias = mediaCredits(table);
    input.rules = tableRules.credits(table, pagesOf(table, 'GameHelp').length);
    return input;
  }

  const credits = createCreditsMenu({
    library: { openCustom: (build, at) => openCustom(build, at), openSystem: () => openSystem() },
    input: creditsInput,
    tables: () => host.tables(),
    creators: () => host.catalogCreators?.() ?? [],
    openSheet: (table) => openSheet(table),
    // La page d'une ligne des crédits, dans le navigateur intégré ; fermé à l'invité (on peut s'y
    // connecter, y télécharger) : il garde la page du QR code.
    browse: ({ url, site, game, role, authors }) => {
      if (!host.allows('sheet.credits-web')) return false;
      catalogUi.acquirer.show({
        url,
        game,
        expected: authors.length ? t('{role} : {authors}', { role, authors: authors.join(', ') }) : role,
        host: site,
        status: t('La page de « {role} » : ses mises à jour, ses commentaires. Un merci y fait toujours plaisir. Fermer (Échap) revient aux crédits.', { role }),
        info: true,
      });
      return true;
    },
  });

  // « Nous suivre » (follow-menu.ts) : Facebook, YouTube, GitHub, ouverts depuis les écrans d'aide. La
  // page dans le navigateur intégré, fermé à l'invité comme celui des crédits : il garde le QR code.
  const follow = createFollowMenu({
    library: { openCustom: (build, at) => openCustom(build, at), openSystem: () => openSystem() },
    browse: (link) => {
      if (!host.allows('sheet.credits-web')) return false;
      catalogUi.acquirer.show({
        url: link.url,
        game: 'Cyber Pinball', // i18n-ignore : nom du logiciel
        expected: `${link.name} · ${link.purpose}`, // i18n-ignore : nom du réseau et texte déjà traduit
        host: link.short,
        status: t('{name} de Cyber Pinball. Fermer (Échap) revient au front-end.', { name: link.name }),
        info: true,
      });
      return true;
    },
  });
  // Aide et infos > Nous suivre (20/11/2026).
  provideSystemItem('follow', follow.systemItem);

  // ---------- Gestionnaire de téléchargements ----------
  // Tout ce qui arrive, d'un site ou d'un ami (packages/core/src/downloadmanager.ts) : la file
  // survit au redémarrage, chaque téléchargement repart seul quand sa source revient, et ramène à
  // l'écran d'où il a été demandé. Les fonctions des amis (finisseurs, retour à leur bibliothèque)
  // et leur transport sont posés par friends-menu.ts et frontend.ts.
  /** Ce qu'on fait d'un téléchargement fini, par sorte : vrai s'il a été rendu à son écran (ouvert). */
  const downloadFinishers = new Map<DownloadJobKind, (job: DownloadJob) => boolean>();
  /** « Revenir à… » d'un téléchargement fini, par sorte : vrai s'il l'a rendu (sinon l'écran d'origine s'ouvre). */
  const downloadDeliverers = new Map<DownloadJobKind, (job: DownloadJob) => boolean>();
  /** La suite d'un téléchargement fini, par sorte (installer une table reçue…) : proposée d'abord dans sa fiche. */
  const downloadNextSteps = new Map<DownloadJobKind, (job: DownloadJob) => DownloadNextStep | undefined>();
  const returnOpeners = new Map<DownloadScreen, (back: DownloadReturn) => void>();
  let downloadFriends: { has(key: string): boolean; name(key: string): string | undefined } | undefined;
  const downloadWorld: ReturnWorld = {
    hasTable: (file) => Boolean(find(file)),
    hasFriend: (key) => downloadFriends?.has(key) ?? false,
    tableTitle: (file) => find(file)?.title,
    friendName: (key) => downloadFriends?.name(key),
  };
  const downloads = createDownloadManager({
    dataDir: host.dataDir,
    transports: { http: httpTransport() },
    finished: (job) => {
      // Un fichier de plus dans les téléchargements : l'écran ouvert (Téléchargements, Ajouter une table) le relit.
      changed();
      // Rendu de lui-même (son écran est ouvert) ; sinon une notification ou un bandeau le dit, la pastille le garde « prêt ».
      if (downloadFinishers.get(job.kind)?.(job)) return;
      host.notify?.(t('Téléchargement terminé : {title}. Téléchargements, dans le menu système, pour y revenir.', { title: say(job.title) }), job);
    },
    onChange: () => host.downloadsChanged?.(),
    log: (line) => console.log(line),
  });

  /** L'écran où ramène un téléchargement, rouvert ; un écran qui n'existe plus mène au gestionnaire. */
  function openReturn(back: DownloadReturn): void {
    const table = 'table' in back && back.screen !== 'friend-library' ? find(back.table) : undefined;
    switch (back.screen) {
      case 'table-medias':
        return table ? medias.open(table) : downloadCenter.open();
      case 'game-parts':
        return table ? gameParts.open(table) : downloadCenter.open();
      case 'table-sheet':
        return table ? openSheet(table) : downloadCenter.open();
      case 'wait-list':
        return catalogUi.openWaitList(() => downloadCenter.open());
      case 'updates':
        return systemItems.has('updates') ? runSystemItem('updates', () => downloadCenter.open()) : downloadCenter.open();
      case 'friend-library': {
        const opener = returnOpeners.get('friend-library');
        return opener ? opener(back) : downloadCenter.open();
      }
      // Le Juke-box (étape 3) pose son ouvreur ; d'ici là, le gestionnaire.
      case 'jukebox': {
        const opener = returnOpeners.get('jukebox');
        return opener ? opener(back) : downloadCenter.open();
      }
      case 'jeux': {
        const opener = returnOpeners.get('jeux');
        return opener ? opener(back) : downloadCenter.open();
      }
      case 'downloads':
        return downloadCenter.open();
    }
  }

  /**
   * « Revenir à… » : l'écran d'origine, avec ce qui a été reçu (médias dans le brouillon, table
   * au plan d'ajout) ; s'il n'existe plus, un message le dit, puis son repli.
   */
  function deliverDownload(job: DownloadJob): void {
    const r = resolveReturn(job, downloadWorld);
    if (job.state === 'done') downloads.delivered(job.id);
    if (r.lost) return openNotice(t('Écran d’origine introuvable'), [r.lost, t('Retour vers : {screen}', { screen: returnLabel(r.to, downloadWorld) })], () => openReturn(r.to));
    if (job.state === 'done' && downloadDeliverers.get(job.kind)?.(job)) return;
    openReturn(r.to);
  }

  /** « 23 fichiers · dernier : Medieval Madness.vpx » : relu au plus toutes les cinq secondes (l'inventaire parcourt le disque). */
  let filesDetail: { at: number; text: string } | undefined;
  const downloadCenter = createDownloadCenter({
    manager: downloads,
    show: (build, at) => openCustom(build, at),
    world: downloadWorld,
    nextStep: (job) => downloadNextSteps.get(job.kind)?.(job),
    deliver: (job) => deliverDownload(job),
    files: {
      detail: () => {
        if (!filesDetail || Date.now() - filesDetail.at > 5000) {
          const all = inventoryOf(true);
          const last = all[0];
          filesDetail = { at: Date.now(), text: last ? tn(all.length, '{n} fichier · dernier : {name}', '{n} fichiers · dernier : {name}', { name: last.label ?? last.name }) : t('Rien de téléchargé pour le moment') };
        }
        return filesDetail.text;
      },
      open: (back) => downloadsUi.open(back),
    },
    back: () => openSystem(),
  });

  // Trouver une table : catalogue VPS, fenêtre « Récupérer », liste d'attente, mises à jour.
  const catalogUi = createCatalog({
    host,
    layout,
    tablesDir,
    show: (build, at) => openCustom(build, at),
    cursor: () => cursor,
    task: (message, work) => task(message, work),
    progress,
    prompt: (heading, label, value, done, lead) => openPrompt(heading, label, value, done, lead),
    home: () => openAdd(),
    openNotice: (heading, lines, then) => openNotice(heading, lines, then),
    vps: () => vpsForImport(),
    search: mediaSearch,
    // Récupérés pour une table installée : tout lui revient (un PuP-Pack, un fronton…).
    install: (paths, acquisition, journey) => startImport(paths, 'copy', acquisition, journey, false, journey && find(journey) ? path.dirname(journey) : undefined),
    downloadsDir: host.downloadsDir,
    addFiles: (paths) => startImport(paths, 'copy', undefined, undefined, true),
    openJourney: (file) => journeyUi.open(file),
    pick: (request) => pickPaths(request),
    downloads,
    creations: () => creations,
    // Créé plus bas : lu au moment du clic.
    jukebox: () => ({ accepts: (url) => jukebox.linkKind(url), add: (url) => jukeboxMenu.importLink(url), account: (back) => jukeboxMenu.openAccount(back ?? (() => jukeboxMenu.open())), accountState: () => youtubeAccount.state(), accountKnown: () => youtubeAccount.known() }),
  });
  if (layout()) catalogUi.start();

  // UnSpike (essai) : le programme d'une machine Stern SPIKE 2 à côté de la table (unspike-menu.ts).
  const spikeUi = createSpikeScreens({
    dataDir: host.dataDir,
    root: () => host.root,
    appDir: app.getAppPath(),
    library: { openCustom: (build, at) => openCustom(build, at), openNotice: (heading, lines, then) => openNotice(heading, lines, then), openSheet: (table) => openSheet(table), changed: () => changed(), showing: (build) => screen?.kind === 'custom' && screen.build === build, reloadTables: (file) => reloadTables(file) },
    tables: () => host.tables(),
    tablesDir,
    downloadsDir: () => host.downloadsDir?.() ?? app.getPath('downloads'),
    openPage: (request) => catalogUi.acquirer.show(request),
    services: spikeServices(OFFSCREEN),
    log: (line) => console.log(line),
    ...(host.sternMachine ? { prepareMachine: host.sternMachine.prepare, machinePending: host.sternMachine.pending } : {}),
  });

  // Émulateurs (Menu système > Ma borne > Émulateurs) : une page par émulateur de flipper, à côté de VPX. La pastille de mise à
  // jour d'UnSpike (unspike-update.ts) monte de sa page à « Émulateurs », « Ma borne » et la roue dentée (systemAttention).
  provideSystemItem('unspike', {
    get detail() {
      return spikeUi.emulatorDetail();
    },
    get attention() {
      return spikeUi.updateBadge();
    },
    // opens: false : la page d'UnSpike est faite à l'ouverture (unspike-menu.ts), ses lignes ne sont pas dans l'index.
    run: () => spikeUi.openEmulator(() => openSystem()),
  });
  provideSystemItem('vpmu', createVpmuMenu({ library: { openCustom: (build, at) => openCustom(build, at), openSystem: () => openSystem() }, openTrial: (back) => runSystemItem('vpx-trial', back), trial: () => { const found = installedTrialVpx(host.root, host.dataDir); return found && { dir: found.dir, version: found.version }; } }).item);

  // Mises à jour des tables installées : comparées à la base VPS en cache, en arrière-plan (table-updates.ts).
  const tableUpdates = createTableUpdates({
    dataDir: () => host.dataDir,
    tables: () => host.tables(),
    cached: () => vpsCached(),
    refresh: (force) => refreshVps(force),
    changed: () => host.broadcast(),
    log: (line) => console.log(line),
    saveInfo: (table, change) => {
      const file = infoFileFor(table, tablesDir());
      const next = change(readInfo(file));
      applyOps([{ op: 'write', path: file, content: JSON.stringify(next, null, 2) + '\n' }], { trashDir: trashDirFor(layout()!.trash, 'Remplacé à l’import') }); // i18n-ignore : nom de dossier
      table.info = next;
      return next;
    },
  });
  const tableUpdatesUi = tableUpdates.screens({
    show: (build, at) => openCustom(build, at),
    openNeeds: (gameId, fileId) => catalogUi.openNeeds(gameId, fileId),
    openSheet: (table, back) => {
      sheetReturn = back;
      openSheet(table);
    },
    home: () => openSystem(),
    complements: (table, update, back) => updateFit?.row(table, update, back),
  });
  if (layout()) tableUpdates.start();
  // Les pages des sites reprennent par le navigateur intégré, dans la même session de cookies.
  downloads.setTransport('site', catalogUi.acquirer.siteTransport);
  // Compte YouTube du Juke-box : connecté dans un vrai Edge (profil du Juke-box), sur l'écran choisi
  // pour les navigateurs ; ses cookies passent à yt-dlp par un fichier effacé après chaque appel.
  // Essais (bac à sable seulement) : CYBERPINBALL_EDGE_FAUX remplace Edge par un script de démonstration lancé par node.
  const fakeEdge = process.env.CYBERPINBALL_HOME ? process.env.CYBERPINBALL_EDGE_FAUX?.trim() : undefined;
  const youtubeAccount = createYoutubeAccount({
    dataDir: () => host.dataDir,
    ytdlp: catalogUi.ytdlp,
    node: process.execPath,
    ...(fakeEdge ? { edge: { edgeExe: () => 'node', argsPrefix: [fakeEdge] } } : {}),
    changed: () => host.broadcast(),
    log: (line) => console.log(line),
  });
  /**
   * Connexion au compte YouTube dans Edge, sur l'écran choisi pour les navigateurs (configuration de
   * la borne, « Écran du navigateur intégré » ; automatique : jamais un playfield tourné). Pendant
   * qu'Edge est ouvert, le téléphone en est la souris et le clavier, les boutons de la borne y vont
   * aussi : flippers Maj+Tab et Tab, Valider Entrée, Retour le ferme.
   */
  function youtubeSignIn(): { ok: true; session: EdgeSession; screen?: string; notice?: string } | { ok: false; reason: string } {
    const where = host.browserScreen?.();
    const dip = where?.bounds ?? primaryRect();
    // Pixels physiques du bureau : Edge et SetWindowPos les comptent ainsi, quelle que soit l'échelle de chaque écran.
    const at = electronScreen.dipToScreenRect(null, dip);
    const r = youtubeAccount.signIn(at);
    if (!r.ok) return r;
    const session = r.session;
    const remote = host.phoneRemote;
    const external = {
      page: () => ({ title: t('Connexion à YouTube'), host: 'Microsoft Edge' }),
      rect: () => session.rect(),
      // Le champ qui a le clavier dans Edge (UI Automation) : un mot de passe reste masqué au téléphone.
      pid: () => session.pid(),
      pointer: (x: number, y: number) => session.pointer(x, y),
      click: (button: 'left' | 'right', count: number) => session.click(button, count),
      scroll: (dx: number, dy: number) => session.wheel(dx, dy),
      // Le miroir du téléphone : seulement si la session sait capturer sa fenêtre.
      ...(session.capture ? { capture: (size: { width: number; height: number }, quality: number) => session.capture!(size, quality) } : {}),
      text: (del: number, ins: string) => {
        for (let i = 0; i < del; i++) session.key('Backspace');
        if (ins) session.type(ins);
      },
      set: (value: string) => session.set(value),
      key: (key: Parameters<EdgeSession['key']>[0], shift: boolean) => session.key(key, { shift }),
      nav: (action: string) => {
        if (action === 'close') session.finish();
        else if (action === 'back') session.key('ArrowLeft', { alt: true });
        else if (action === 'reload') session.front();
      },
      actions: () => [{ id: 'done', label: t('J’ai fini : fermer Edge') }],
      act: (id: string) => id === 'done' && session.finish(),
    };
    remote?.attachExternal(external);
    // Boutons de la borne, lus quel que soit le premier plan ; seulement quand Edge a la main (aucune fenêtre de Cyber Pinball active).
    const stop = watchJoystickButtons((code, down) => {
      if (!down || BrowserWindow.getFocusedWindow()) return;
      const keys = host.keys();
      // Un téléphone attend d'être accepté (codes comparés sur l'écran de connexion) : Valider accepte, Retour refuse.
      if (remote?.pending()) {
        if (keys.confirm.includes(code)) remote.accept();
        else if (keys.exit.includes(code)) remote.refuse();
        return;
      }
      if (keys.exit.includes(code)) session.finish();
      else if (keys.confirm.includes(code)) session.key('Enter');
      else if (keys.next.includes(code)) session.key('Tab');
      else if (keys.previous.includes(code)) session.key('Tab', { shift: true });
    });
    void session.done.finally(() => {
      stop();
      remote?.detachExternal(external);
      // Edge fermé, Windows ne rend pas toujours la main à Cyber Pinball : sans focus, plus aucun bouton de la borne.
      host.takeForeground?.();
    });
    return { ok: true, session, ...(where?.label ? { screen: where.label } : {}), ...(where?.notice ? { notice: where.notice } : {}) };
  }
  // Juke-box (socle, sans écran) : ses morceaux arrivent par la file, sans notification à chaque playlist.
  const jukebox = ofPlayer('jukebox', () => createJukeboxLibrary({
    root: () => host.root,
    dataDir: host.dataDir,
    playerDir: playerDir(),
    ytdlp: catalogUi.ytdlp,
    downloads,
    node: process.execPath,
    account: youtubeAccount,
    // Réseau absent : les morceaux en ligne sont grisés « Hors ligne » (essais : CYBERPINBALL_HORS_LIGNE).
    online: () => jukeboxOnline(),
    // Playlists ou bibliothèque changées (téléchargement fini, import) : les écrans du lecteur et le menu se redessinent.
    changed: () => {
      host.jukeboxChanged?.();
      host.broadcast();
    },
    log: (line) => console.log(line),
  }));
  // Menu système > Juke-box : la gestion des playlists et leur import (jukebox-menu.ts).
  const jukeboxMenu = createJukeboxMenu({
    jukebox,
    show: (build, at) => openCustom(build, at),
    showing: (build) => screen?.kind === 'custom' && screen.build === build,
    openSystem: () => openSystem(),
    openPlayer: (playlist) => (host.jukeboxPlayer ? host.jukeboxPlayer(playlist) : leave()),
    ...(host.jukeboxSettings ? { openSettings: (back: () => void) => host.jukeboxSettings!(back) } : {}),
    leave: () => leave(),
    prompt: (heading, label, value, done, lead, options) => openPrompt(heading, label, value, done, lead, options),
    pick: (request) => pickPaths(request),
    pickNative: (mode, title) => pickNative(mode, title),
    landscape: () => host.landscape?.() ?? false,
    cursor: () => cursor,
    redraw: () => host.broadcast(),
    keys: () => host.keys(),
    ability: () => {
      // Essais : CYBERPINBALL_DISQUE_LIBRE (octets) simule un disque presque plein.
      const simulated = Number(process.env.CYBERPINBALL_DISQUE_LIBRE);
      const free = Number.isFinite(simulated) && process.env.CYBERPINBALL_DISQUE_LIBRE ? simulated : jukebox.usage().free;
      // yt-dlp installé : lu à l'ouverture de l'écran du Juke-box, gardé pour les touches qui suivent.
      const closed = host.youtubeClosed?.();
      return { installed: Boolean(host.root), ...(closed ? { closed } : {}), online: jukeboxOnline(), ytdlp: kept('yt-dlp', () => catalogUi.ytdlp.installed()), ...(free !== undefined ? { free } : {}) };
    },
    task: (message, work) => task(message, work),
    phone: () => host.phoneRemote?.connected() === 'menu',
    // Edge présent ou non : lu à l'ouverture de l'écran, gardé pour les touches qui suivent.
    account: { ...youtubeAccount, edgeMissing: () => kept('edge-absent', () => youtubeAccount.edgeMissing()) },
    signIn: () => youtubeSignIn(),
    remoteBar: () => host.phoneRemote?.bar(),
    preview: host.jukeboxPreview,
    // Écouter : le MagnaSave droit ; le gauche (et F6) change toujours de zone.
    listenKeys: () => host.listenKeys?.() ?? [],
  });
  provideSystemItem('jukebox', jukeboxMenu.item);
  downloads.setTransport('youtube', jukebox.transport);
  downloadFinishers.set('jukebox', (job) => {
    jukebox.finished(job);
    return true;
  });

  /**
   * « Chercher sur le web… » des écrans de médias d'une table : ce qui est téléchargé revient
   * à ce jeu, dans la partie que dit son contenu (médias du menu, PuP-Pack, fronton…).
   */
  const webForTable = (screen: AddScreenId) => (table: TableEntry, back: () => void) =>
    catalogUi.webAction(screen, { query: partWebQuery(table.title, 'media'), target: { gameId: knownVpsId(table.info), gameLabel: table.title, kind: 'media', table: table.file } }, back);

  // Ce qu'il manque pour jouer : parcours guidé d'une table jusqu'à « Jouer ».
  const journeyUi = createJourney({
    host,
    find,
    cabinetView: () => {
      const orientation = host.playfieldOrientation?.();
      return Boolean(orientation && isVpxCabinetView(IniDocument.parse(orientation.globalIni).get('Player', 'BGSet')));
    },
    framing: (table, back) => tablePov.open(table, back),
    show: (build, at, table) => openCustom(build, at, table),
    cursor: () => cursor,
    task: (message, work) => task(message, work),
    vps: () => vpsForImport(),
    analyse: (table) => analyseTable(table),
    repair: (table, findings) => applyFixes(table, findings),
    catalog: catalogUi,
    sheet: (table, flash) => openSheet(table, flash),
    doctor: (table) => openDoctor(table.file),
    pickFiles: (journey) => void pick('files', journey),
    install: (paths, acquisition, journey) => startImport(paths, 'copy', acquisition, journey, false, journey && find(journey) ? path.dirname(journey) : undefined),
    drop: (paths, journey) => startImport(paths, 'copy', undefined, journey),
  });

  // Médias des sites communautaires (VPForums, VPUniverse), dans la session de « Récupérer ».
  const mediaSites = createMediaSites({
    acquirer: catalogUi.acquirer,
    siteFiles: catalogUi.siteFiles,
    downloadsDir: () => layout()?.downloads,
    // Résultats et aperçus reçus (fichiers posés sur le disque) : l'écran ouvert relit ce qu'il montre (kept).
    changed: () => changed(),
    // Recherche libre : ce qui arrive dans Téléchargements de Windows pendant ce temps (navigateur de l'utilisateur).
    windowsDownloads: () => host.downloadsDir?.() ?? app.getPath('downloads'),
  });

  // Téléchargement depuis VPinMediaDB, depuis l'écran « Médias » ou le menu système.
  const mediaDownload = createMediaDownload({
    host,
    layout,
    tablesDir,
    find,
    openCustom: (build, at, table) => openCustom(build, at, table),
    openSystem: () => openSystem(),
    openNotice: (heading, lines, then) => openNotice(heading, lines, then),
    task: (message, work) => task(message, work),
    progress,
    cursor: () => cursor,
    search: mediaSearch,
    prompt: (heading, label, value, done, lead) => openPrompt(heading, label, value, done, lead),
    webGame: webForTable('mediadb'),
    downloads,
  });

  // Santé de la borne (Menu système > Ma borne) : relevé en tâche de fond, gardé ; une page de bilan.
  const health = createHealth({
    host,
    layout,
    doctor: () => quickDoctor(),
    survey: () => surveyTablesAside(),
    media: (pause) => mediaDownload.offlineSurvey(pause),
    dof: () => {
      const setup = readDofQuiet();
      const devices = usbDevices() ?? [];
      const facts = setup ? dofHealthFacts(setup, detectDofControllers(devices, cabinetJoystickHids(loadCabinet(host.dataDir))), devices) : undefined;
      // DOFLinx que le DOF inscrit ferait tomber (Pinball FX, Midnight, FX3) : dit ici aussi.
      const dofLinx = dofLinxState('pinballfx', undefined, host.dofLinx.dir());
      if (!dofLinx?.wrongDll) return facts;
      const problem = dofLinxProblemText('wrong-bits', dofLinx);
      return { controllers: facts?.controllers ?? [], ini: facts?.ini ?? 0, problems: [...(facts?.problems ?? []), problem] };
    },
    sound: () => {
      const audio = loadCabinet(host.dataDir)?.audio;
      return audio ? soundHealthFacts(audio, audioOutputs(), vpxFrontRearSound(locations())) : undefined;
    },
    buttons: () => {
      const joysticks = joystickStatus();
      return joysticks.state === 'ready' ? buttonsHealthFacts(joysticks.devices, loadCabinet(host.dataDir)) : undefined;
    },
    hardwareDmd: () => {
      const devices = usbDevices();
      if (!devices) return undefined;
      const facts = hardwareDmdFacts(devices, loadCabinet(host.dataDir)?.hardwareDmd, dmdServerProblem(), dmdHints(locations()), vpxLightsPin2dmdAlone());
      // VPinballX.ini face au serveur du DMD, et la dernière partie sans client VPX (dmd-reel-partie.ts).
      return { ...facts, problems: [...facts.problems, ...dmdReelHealthProblems(), ...zenDmdProblems()] };
    },
    vr: () => host.vrNetwork?.(),
    glasses3d: () => host.glasses3d?.(),
    remote: () => host.phoneRemote?.nameFacts(),
    pc: () => {
      const facts = techSheet.facts();
      return facts ? pcHealthFacts(facts) : undefined;
    },
    openSheet: (block, back) => techSheet.openBlock(block, back),
    defender: () => host.defender?.facts(),
    openDefender: (back) => host.defender?.openStatus(back),
    firewall: async () => host.firewallFacts?.(),
    ...(host.openFirewall ? { openFirewall: (back: () => void) => host.openFirewall!(back) } : {}),
    // Onglet Performances : les tables qui ont ramé et pourquoi, Defender, Windows, écrans, carte graphique.
    performances: createPerformances({
      logsDir: path.join(host.dataDir, 'logs'),
      tables: () => host.tables(),
      pc: () => {
        const facts = techSheet.facts();
        return facts ? pcHealthFacts(facts) : undefined;
      },
      defender: () => host.defender?.facts(),
      vpxExe: () => host.vpxExe(),
      openDefender: (back) => (host.defender ? host.defender.openStatus(back) : back()),
      openDoctor: (file, back) => openDoctor(file, [], false, undefined, back),
      openSheet: (block, back) => techSheet.openBlock(block, back),
      openCustom: (build, at) => openCustom(build, at),
    }),
    openCustom: (build, at) => openCustom(build, at),
    openSystem: () => openSystem(),
    runSystemItem: (id, back) => runSystemItem(id, back),
    openDoctor: (file, back) => openDoctor(file, [], false, undefined, back),
    showing: (build) => screen?.kind === 'custom' && screen.build === build,
  });

  // Fiche technique (Menu système > Ma borne) : le relevé du PC et de la borne, et le rapport à envoyer.
  const techSheet = createTechSheet({
    dataDir: host.dataDir,
    collect: () =>
      collectTechFacts({
        displays: host.displays,
        links: host.displayLinks,
        cabinet: () => {
          const set = loadCabinetSet(host.dataDir);
          return set ? activeConfiguration(set) : undefined;
        },
        configuration: () => {
          const active = health.facts()?.screens?.active;
          return active ? { name: active.name, found: active.found, total: active.total } : undefined;
        },
        vpxDir: () => {
          const exe = host.vpxExe();
          return exe ? path.dirname(exe) : undefined;
        },
        vpxIniText: () => readTextIfExists(activeVpxIni(locations())),
        vpxVersion: () => host.vpxVersion?.(),
        // « patched Cyber Pinball 1 » : l'exécutable en place est le VPX corrigé livré (vpx-corrige.ts).
        vpxPatch: () => {
          const exe = host.vpxExe();
          return exe ? vpxCorrigeInPlace(path.dirname(exe), host.vpxVersion?.(), path.join(__dirname, '..')) : undefined;
        },
        vpxChangedFiles: () => health.facts()?.vpx.changedFiles ?? [],
        vpxKnown: () => {
          try {
            return findComponent('vpx').version;
          } catch {
            return undefined;
          }
        },
        vcRuntime: () => health.facts()?.vpx.runtime,
        usbPinscape: () => (usbDevices() ?? []).some((d) => d.vid === 0xfafa || (d.vid === 0x1209 && d.pid === 0xeaea)),
        dof: () => health.facts()?.dof?.controllers ?? [],
        pupPacks: () => health.facts()?.pup?.packs,
        app: () => {
          const tables = host.tables();
          const blocked = health.facts()?.tables?.flagged.filter((f) => f.blocking).length ?? 0;
          return {
            version: app.getVersion(),
            mode: 'cabinet',
            tables: tables.length,
            ready: tables.length - blocked,
            data: host.dataDir,
            errors: recentErrors(host.dataDir),
            language: language() === 'fr' ? t('Français') : t('Anglais'),
            borne: borneCode(loadFeedbackState(playerDir()).borne),
            ...host.techApp?.(),
          };
        },
      }),
    health: () => health.facts(),
    healthChanged: (facts) => health.updatePc(pcHealthFacts(facts)),
    load: () => loadTechFacts(host.dataDir),
    save: (facts) => saveTechFacts(host.dataDir, facts),
    openCustom: (build, at) => openCustom(build, at),
    openSystem: () => openSystem(),
    runSystemItem: (id, back) => runSystemItem(id, back),
    prompt: (heading, label, value, done, lead) => openPrompt(heading, label, value, done, lead),
    showing: (build) => screen?.kind === 'custom' && screen.build === build,
    broadcast: () => host.broadcast(),
    installVpx: host.installVpx ? () => host.installVpx!() : undefined,
    drives: () => host.listDrives?.() ?? Promise.resolve([]),
    eject: host.ejectDrive ? (drive) => host.ejectDrive!(drive) : undefined,
    phone: () => (host.phoneRemote?.connected() === 'menu' ? host.phoneRemote.phoneName() ?? t('Téléphone connecté') : undefined),
    offerPhone: (report) => host.phoneRemote?.offerReport(report) ?? false,
    friends: () => host.reportFriends?.(),
    sendFriend: (key, text) => host.sendFriendReport?.(key, text),
    names: () => host.reportNames?.() ?? [],
    attachments: () => reportAttachments(),
    feedback: host.feedbackService ? (text, back) => feedback!.openForm({ attach: true, ...(text ? { text } : {}) }, back) : undefined,
  });

  // Retours et propositions (Menu système > Aide et infos) : le formulaire des retours et le tableau des propositions.
  const feedback: FeedbackMenu | undefined = host.feedbackService
    ? ofPlayer('feedback-menu', () => createFeedbackMenu({
        dataDir: playerDir(),
        service: host.feedbackService!,
        version: app.getVersion(),
        language: () => language(),
        openCustom: (build, at) => openCustom(build, at),
        kept,
        openSystem: () => openSystem(),
        prompt: (heading, label, value, done, lead) => openPrompt(heading, label, value, done, lead),
        showing: (build) => screen?.kind === 'custom' && screen.build === build,
        techReport: (text, files) => techSheet.reportZip(text, files),
        pick: (request) => pickPaths(request),
        shrinkImage: (file) => {
          const image = nativeImage.createFromPath(file);
          if (image.isEmpty()) return undefined;
          return (image.getSize().width > 1920 ? image.resize({ width: 1920, quality: 'good' }) : image).toJPEG(82);
        },
        openReportContents: (back) => techSheet.openContents(back),
        follow: (back) => follow.action(back),
        ...(host.teamThreads ? { threads: host.teamThreads, threadsEntry: (back: () => void): Action => teamThreadsMenu!.entry(back) } : {}),
        ...(host.feedbackWho ? { who: () => host.feedbackWho!() } : {}),
        ...(host.reportCaptures
          ? {
              captures: host.reportCaptures,
              captureHelp: {
                phone: () => host.phoneRemote?.connected() === 'menu',
                inGameGesture: () => inGameMenuPhrase(loadCabinet(host.dataDir)?.buttons),
                connectPhone: (back: () => void) => runSystemItem('phone-remote', back),
              },
            }
          : {}),
        log: (line) => console.log(line),
      }))
    : undefined;
  // Mes échanges avec l'équipe (team-threads-menu.ts) : les fils des rapports, et leurs réponses.
  const teamThreadsMenu: TeamThreadsMenu | undefined =
    host.teamThreads && feedback
      ? createTeamThreadsMenu({
          threads: host.teamThreads,
          openCustom: (build, at) => openCustom(build, at),
          showing: (build) => screen?.kind === 'custom' && screen.build === build,
          prompt: (heading, label, value, done, lead) => openPrompt(heading, label, value, done, lead),
          anonymous: () => feedback.anonymous(),
          setAnonymous: (on) => feedback.setAnonymous(on),
        })
      : undefined;
  if (feedback)
    provideSystemItem('feedback', {
      get detail() {
        return feedback.detail();
      },
      run: () => feedback.open(),
    });
  provideSystemItem('tech-sheet', {
    get detail() {
      return techSheet.summary();
    },
    screen: techSheet.build,
    run: () => techSheet.open(),
  });

  /** Fichiers joints au rapport : journal de VPX de la dernière partie, VPinballX.ini, Cabinet.xml de DOF, configurations sans empreintes d'écrans. */
  function reportAttachments(): { name: string; text: string; about: string }[] {
    const out: { name: string; text: string; about: string }[] = [];
    const log = host.vpxLogFile?.();
    const logText = log ? readTextIfExists(log) : '';
    // Le crash.txt du dernier plantage, et le journal de VPX nommé selon qu'il est celui de ce lancement (launch-evidence.ts).
    const abouts = { crash: t('le rapport de plantage de VPX (pile d’appels)'), log: t('le journal de VPX, dernière partie'), 'previous-log': t('le journal de VPX d’une partie précédente : VPX s’est arrêté avant d’écrire le sien'), altsound: t('le journal du plugin AltSound (sons remasterisés), écrit pendant ce lancement') };
    for (const a of launchAttachments(logText.slice(-1_500_000))) out.push({ name: a.name, text: a.text, about: abouts[a.kind] });
    const ini = readTextIfExists(activeVpxIni(locations()));
    if (ini) out.push({ name: 'VPinballX.ini', text: ini, about: t('les réglages de VPX') }); // i18n-ignore : nom de fichier
    // Le .ini de la dernière table jouée et ses volumes : ils l'emportent sur VPinballX.ini (sound-report.ts).
    const played = lastPlayedTable();
    if (played) {
      const relativeVolumes = readTextIfExists(path.join(host.dataDir, RELATIVE_VOLUMES_FILE)) || undefined;
      const outputVolumes = readTextIfExists(path.join(host.dataDir, OUTPUT_VOLUMES_FILE)) || undefined;
      out.push(...tableSoundAttachments({ id: played.id, title: played.title, tableIni: played.iniFile ? readTextIfExists(played.iniFile) : undefined, relativeVolumes, outputVolumes }));
    }
    // Le Cabinet.xml, même illisible ou ignoré par libdof : sans lui, des LED muettes ne se comprennent pas.
    const dof = readDofQuiet();
    const dir = dofDirOf();
    const cabinetFile = dof?.cabinet?.file ?? dof?.ignoredCabinet ?? (dir ? path.join(dir, 'Cabinet.xml') : undefined);
    const cabinet = cabinetFile ? readTextIfExists(cabinetFile) : '';
    if (cabinet) out.push({ name: 'Cabinet.xml', text: cabinet, about: t('la description des toys et des LED (DOF)') }); // i18n-ignore : nom de fichier
    // Mode débogage : ce que les écrans et VPX ont mesuré pendant les dernières minutes (debogage.ts).
    const measures = host.debugReport?.();
    if (measures) out.push({ name: 'debogage.json', text: measures, about: t('les mesures du mode débogage, 10 minutes') }); // i18n-ignore : nom de fichier
    const set = loadCabinetSet(host.dataDir);
    if (set) out.push({ name: 'configurations.json', text: maskScreens(JSON.stringify(set, null, 1)), about: t('les écrans et les boutons de la borne') }); // i18n-ignore : nom de fichier
    return out;
  }

  /** Empreintes et numéros de série des écrans : remplacés par « écran 1 », « écran 2 »… */
  function maskScreens(text: string): string {
    const seen = new Map<string, string>();
    return text.replace(/"(fingerprint|serialText|serialNumber|devicePath|containerId)":\s*("(?:[^"\\]|\\.)*"|\d+)/g, (_m, key: string, value: string) => {
      if (!seen.has(value)) seen.set(value, `écran ${seen.size + 1}`); // i18n-ignore : marque dans un fichier technique
      return `"${key}": "‹${seen.get(value)}›"`;
    }).replace(/"(playfield|backglass|dmd|topper)":\s*"([^"]+)"/g, (m, role: string, value: string) => (seen.has(`"${value}"`) ? `"${role}": "‹${seen.get(`"${value}"`)}›"` : m));
  }

  provideSystemItem('health', {
    get detail() {
      return health.summary();
    },
    // Un point bloquant au dernier relevé : pastille rouge, jusqu'à la roue dentée.
    get attention() {
      return health.attention();
    },
    screen: health.build,
    run: () => health.open(),
  });

  // DOFLinx (doflinx-ui.ts) : les mêmes LED et retours avec Pinball FX, Midnight et FX3.
  const dofLinxUi = createDofLinxUi({
    openCustom: (build, at) => openCustom(build, at),
    kept,
    tool: host.dofLinx,
    games: () =>
      (['pinballfx', 'pinballfxmidnight', 'pinballfx3'] as const).flatMap((game) => {
        const dir = zenSetup(game, host.dataDir).install?.gameDir;
        return dir ? [{ game, name: ZEN_GAMES[game].name, dir }] : [];
      }),
    setup: () => readDofQuiet(),
    controllers: () => {
      const detected = detectDofControllers(usbDevices() ?? [], cabinetJoystickHids(loadCabinet(host.dataDir)));
      const setup = readDofQuiet();
      return setup ? dofControllerLabels(setup, detected) : detected.map(dofControllerLabel);
    },
  });

  // LED et retours (DOF) : contrôleurs reconnus, configuration du configtool, LED adressables.
  const dofStaging = () => path.join(layout()?.downloads ?? path.join(host.dataDir, 'tmp'), 'dof');
  const dofMenu = createDofMenu({
    library: {
      openCustom: (build, at) => openCustom(build, at),
      openSystem: () => openSystem(),
      openPrompt: (heading, label, value, done, lead) => openPrompt(heading, label, value, done, lead),
      openNotice: (heading, lines, then) => openNotice(heading, lines, then),
      pick: (request) => pickPaths(request),
      task: (message, work) => task(message, work),
    },
    dir: () => dofDirOf(),
    workDir: () => vpxWorkDir(locations()),
    legacyInstalls: () => knownLegacyDof(),
    rescanLegacy: () => scanLegacyDof(true),
    usb: () => usbDevices(),
    zedmdPorts: () => zedmdPorts(usbDevices() ?? [], dmdHints(locations()), loadCabinet(host.dataDir)?.hardwareDmd),
    hidNames: () => cabinetJoystickHids(loadCabinet(host.dataDir)),
    backupDir: () => backupDir(host.dataDir),
    events: { get: () => loadEventSettings(host.dataDir), set: (s) => saveEventSettings(host.dataDir, s) },
    stagingDir: dofStaging,
    unpack: (file, dest) => unpackArchive(file, dest),
    browse: (url, received) =>
      catalogUi.acquirer.show({
        url,
        game: t('Configuration DOF de la borne'),
        expected: t('ZIP de « Generate Config »'),
        host: t('configtool.vpuniverse.com · ton compte VPUniverse'),
        status: t('Décris la borne, puis « Generate Config » : le ZIP téléchargé revient à « LED et retours (DOF) » et s’importe.'),
        claim: {
          dir: path.join(dofStaging(), 'recu'),
          title: t('Configuration DOF'),
          done: (r) => {
            if (!('error' in r)) received(r.file);
          },
        },
      }),
    leds: host.leds,
    ...(host.ledAnimations ? { ledAnimations: host.ledAnimations } : {}),
    dofLinx: (back) => dofLinxUi.action(back),
    changed: () => void health.refresh(),
  });
  provideSystemItem('dof', dofMenu.item);

  // Autres versions de VPX (autres-vpx.ts) : un VPX déjà installé sur le PC, choisi table par table.
  const otherVpxMenu = createOtherVpxMenu({
    library: {
      openCustom: (build, at) => openCustom(build, at),
      openSystem: () => openSystem(),
      openNotice: (heading, lines, then) => openNotice(heading, lines, then),
      pick: (request) => pickPaths(request),
      task: (message, work) => task(message, work),
    },
    dataDir: () => host.dataDir,
    ownVersion: () => host.vpxVersion?.(),
    tables: () => host.tables(),
    found: () => knownTableInstallations(['C:', 'D:', 'E:', 'F:'], host.root ? [host.root] : [], installationHints()).flatMap((l) => l.vpxExes ?? []),
    changed: () => host.broadcast(),
  });
  provideSystemItem('other-vpx', otherVpxMenu.item);
  host.managedVpx?.onListChanged(() => otherVpxMenu.refresh());

  // DMD réel (bêta) : ZeDMD, PIN2DMD, Pixelcade reconnus, leurs pilotes, un choix par modèle, le ZeDMD en wifi.
  const hardwareDmdMenu = createHardwareDmdMenu({
    library: {
      openCustom: (build, at) => openCustom(build, at),
      openSystem: () => openSystem(),
      openPrompt: (heading, label, value, done, lead) => openPrompt(heading, label, value, done, lead),
      openNotice: (heading, lines, then) => openNotice(heading, lines, then),
      showing: (build) => screen?.kind === 'custom' && screen.build === build,
    },
    usb: () => usbDevices(),
    hints: () => dmdHints(locations()),
    cabinet: () => loadCabinet(host.dataDir),
    save: (cabinet) => saveCabinet(host.dataDir, cabinet),
    changed: () => {
      applyMenuDmdServer();
      void health.refresh();
    },
    dmdReel: { problems: () => dmdReelHealthProblems(), restore: () => restoreDmdUtilSettings() },
    zenDmd: () => zenDmdProblems(),
    zenDmdFx3: () => zenDmdFx3Info(),
    menuServer: {
      problem: () => dmdServerProblem(),
      ready: () => dmdServerReady(),
      vpxAlone: () => vpxLightsPin2dmdAlone(),
    },
  });
  provideSystemItem('hardware-dmd', hardwareDmdMenu.item);
  // La sonde du PIN2DMD a répondu (démarrage, retour de partie, « Vérifier de nouveau ») : la Santé et
  // l'écran « DMD réel » disent ce que VPX verra en ouvrant la carte.
  onPin2dmdProbe(() => {
    hardwareDmdMenu.probed();
    void health.refresh();
  });
  // Le serveur du DMD tient l'afficheur, ou vient d'être abandonné faute d'afficheur : dit tout de suite.
  onDmdServerState(() => {
    hardwareDmdMenu.probed();
    void health.refresh();
  });

  // Télécommande du téléphone (Menu système > Ma borne) : le QR code hors du navigateur intégré.
  const remoteMenu = host.phoneRemote
    ? createPhoneRemoteMenu({
        remote: host.phoneRemote,
        library: { openCustom: (build, at) => openCustom(build, at), openSystem: () => openSystem(), showing: (build) => screen?.kind === 'custom' && screen.build === build },
        upload: () => host.phoneUpload?.(),
        ...(host.openFirewall ? { openFirewall: (back: () => void) => host.openFirewall!(back) } : {}),
      })
    : undefined;
  if (remoteMenu) provideSystemItem('phone-remote', remoteMenu.item);
  /** Numéro de chaque clavier à l'écran ouvert : le téléphone repart du texte de la borne quand il change. */
  const editorIds = new WeakMap<object, number>();
  let editorCount = 0;

  // Écran « Médias » de la fiche : logo, fronton, vidéos, règles…
  const medias = createMedias({
    host,
    layout,
    tablesDir,
    find,
    show: (build, at, table) => openCustom(build, at, table),
    showing: () => (screen?.kind === 'custom' ? (screen as Extract<Screen, { kind: 'custom' }>).build : undefined),
    cursor: () => cursor,
    sheet: (table, flash) => openSheet(table, flash),
    leave: () => leave(),
    kept,
    changed,
    pick: (request) => pickPaths(request),
    download: (table, back) => mediaDownload.openTable(table, back),
    webGame: webForTable('medias'),
    proposals: {
      search: mediaSearch,
      task: (message, work) => task(message, work),
      progress,
      prompt: (heading, label, value, done, lead) => openPrompt(heading, label, value, done, lead),
      withNotice: (then, back) => mediaDownload.withNotice(then, back),
      sites: mediaSites,
      convert: createConverter(),
    },

  });

  // Section « Fichiers » de la fiche : tout le dossier de la table, fichier par fichier.
  const tableFiles = createTableFiles({
    layout,
    tablesDir,
    find,
    script: (table) => cachedScript(table.file, host.dataDir),
    show: (build, at, table) => openCustom(build, at, table),
    sheet: (table) => openSheet(table),
    doctor: (table) => openDoctor(table.file),
    roms: () => openRoms(),
    leave: () => leave(),
    readScript: (file, work) =>
      task(t('Lecture du script de {file}…', { file: path.basename(file) }), async () => {
        const exe = host.vpxExe();
        const script = exe ? await readScript(exe, file, host.dataDir) : cachedScript(file, host.dataDir);
        if (exe) host.windows().get('playfield')?.focus();
        work(script);
      }),
    moved: (file) => {
      reloadTables(file);
      const table = find(file);
      if (table) openSheet(table, t('Elle a son propre dossier : {folder}', { folder: path.basename(table.folder) }));
    },
  });

  // « Jouer et enregistrer » de la fiche, et l'écran du retour de la partie enregistrée.
  const recording = createRecordingMenu({
    dataDir: host.dataDir,
    root: host.root,
    layout,
    tablesDir,
    find,
    cabinet: () => loadCabinet(host.dataDir),
    roles: () => host.recordableRoles?.() ?? [],
    show: (build, at, table) => openCustom(build, at, table),
    cursor: () => cursor,
    sheet: (table, flash) => openSheet(table, flash),
    leave: () => leave(),
    play: (table, settings) => {
      screen = undefined;
      host.playAndRecord?.(table, settings);
    },
    reload: (file) => reloadTables(file),
  });

  // « Point de vue » de la fiche (bêta) : cadrage de la borne, POV fourni avec la table, import d'un POV (table-pov.ts).
  const tablePov = createTablePov({
    show: (build, at) => openCustom(build, at),
    pick: (request) => pickPaths(request),
    orientation: () => host.playfieldOrientation?.(),
    apply: (ops) => {
      applyOps(ops, { trashDir: trashDirFor(layout()!.trash, 'Point de vue') }); // i18n-ignore : nom de dossier
      // Un .info réécrit (cadrage d'origine noté ou retiré) : la liste des tables le relit.
      if (ops.some((o) => 'path' in o && /\.info$/i.test(o.path))) host.reload();
    },
    back: (table) => openSheet(find(table.file) ?? table),
    fresh: (table) => find(table.file) ?? table,
    dataDir: () => host.dataDir,
    framing: () => host.framing?.(),
    findOrigin: (file) => findOriginTable(file, host.root ? [host.root] : []),
    findOnline: (table, back) => gameParts.openPartFrom(table, 'pov', back),
  });

  // Tables reprises d'une autre installation avant que leur cadrage soit figé à l'ajout : le cadrage d'origine rendu,
  // une fois par table, en tâche de fond (origin-framing-catchup.ts). Jamais dans un bac à sable ni un essai sans
  // opérateur : il lit les installations du vrai PC.
  if (host.root && !process.env.CYBERPINBALL_HOME && !process.env.CYBERPINBALL_AUTOPILOT && !process.env.CYBERPINBALL_STRESS) {
    setTimeout(() => {
      try {
        const done = catchUpOriginFraming(host.tables(), {
          dataDir: host.dataDir,
          orientation: host.playfieldOrientation?.(),
          findOrigin: (file) => findOriginTable(file, host.root ? [host.root] : []),
          plan: originPlan,
          log: (line) => console.log(line),
        });
        if (done.noted) host.reload();
      } catch (error) {
        console.log(`Cadrage d'origine : rattrapage impossible (${(error as Error).message}).`); // i18n-ignore : journal
      }
      // Records et options restés chez l'autre installation, une fois par borne (reprise-sauvegardes.ts).
      try {
        if (host.root) runSavesRecovery(host.tables(), host.root, host.dataDir);
      } catch (error) {
        console.log(`Reprise des sauvegardes : impossible (${(error as Error).message}).`); // i18n-ignore : journal
      }
    }, ORIGIN_CATCHUP_DELAY_MS).unref();
  }

  // « Parties du jeu » de la fiche : chaque partie ajoutée, remplacée, réaffectée ou retirée.
  const gameParts = createGameParts({
    layout,
    tablesDir,
    find,
    tables: () => host.tables(),
    script: (table) => kept(`script:${table.file}`, () => cachedScript(table.file, host.dataDir)),
    show: (build, at, table) => openCustom(build, at, table),
    isShowing: (build) => screen?.kind === 'custom' && screen.build === build,
    kept,
    cursor: () => cursor,
    sheet: (table) => openSheet(table),
    leave: () => leave(),
    task: (message, work) => task(message, work),
    vps: () => vpsForImport(),
    // Le jeu que la table désigne, même sans identifiant dans son .info (script non relu ici).
    identify: async (table) => {
      const vps = await vpsForImport();
      return vps ? tableGame(vps, table, await mediaSearch.evidence(table, false)) : { leads: [] };
    },
    setGame: (table, gameId) => {
      const infoFile = infoFileFor(table, tablesDir());
      const info = readInfo(infoFile);
      applyOps([{ op: 'write', path: infoFile, content: JSON.stringify({ ...info, Info: { ...info.Info, VPSId: gameId } }, null, 2) + '\n' }], { trashDir: trashDirFor(layout()!.trash, 'Remplacé à l’import') }); // i18n-ignore : nom de dossier
      reloadTables(table.file);
    },
    prompt: (heading, label, value, done, lead) => openPrompt(heading, label, value, done, lead),
    catalog: catalogUi,
    creations: () => creations,
    sites: mediaSites,
    install: (paths, table, back) => installTo(paths, table, back),
    pick: (request) => pickPaths(request),
    pupOptions: (table) => go({ kind: 'pupOptions', file: table.file }),
    pupSwitch: (table) => pupSwitchView(table),
    setPup: (table, enable) => setPupEnabled(table, enable),
    medias: (table) => medias.open(table),
    reload: (file) => reloadTables(file),
  });

  // ---------- Téléchargements et sélecteur de fichiers ----------

  /** Index de VPinMediaDB pour nommer les fichiers de downloads\vpinmediadb, relu quand il change. */
  let mediaDbCache: { mtimeMs: number; db?: MediaDb } | undefined;
  function mediaDbForNames(dir: string): MediaDb | undefined {
    try {
      if (!fs.readdirSync(path.join(dir, 'vpinmediadb')).length) return undefined;
      const mtimeMs = fs.statSync(path.join(dir, MEDIADB_INDEX_FILE)).mtimeMs;
      if (mediaDbCache?.mtimeMs !== mtimeMs) {
        mediaDbCache = { mtimeMs, db: loadMediaDb(dir) };
        // Les noms des jeux viennent de la base VPS : lue une fois, si elle est là.
        if (!vpsLoaded) {
          vpsDb = loadVpsDb(dir);
          vpsLoaded = true;
        }
      }
      return mediaDbCache.db;
    } catch {
      return undefined;
    }
  }

  /**
   * Récents (recents.ts) : la zone de téléchargements, les fichiers que le gestionnaire a rangés
   * ailleurs, et avec `windows` ceux du dernier mois de Téléchargements de Windows. Des centaines
   * de fichiers, chacun relevé : lu à l'ouverture de l'écran qui le montre (Téléchargements,
   * Récents, Ajouter une table, sélecteur), gardé pour les touches qui suivent.
   */
  function inventoryOf(windows = false) {
    return kept(`downloads-inventory:${windows}`, () => readInventoryOf(windows));
  }

  function readInventoryOf(windows: boolean) {
    const l = layout();
    if (!l) return [];
    const winDir = host.downloadsDir?.() ?? app.getPath('downloads');
    return recentDownloads({
      downloadsDir: l.downloads,
      dataDir: host.dataDir,
      jobs: downloads.jobs(),
      waitList: catalogUi.waitList(),
      mediaDb: mediaDbForNames(l.downloads),
      gameName: (id) => vpsDb?.games.find((g) => g.id === id)?.name,
      tableName: (file) => find(file)?.title,
      windowsDir: windows && winDir ? winDir : undefined,
    });
  }

  /** Table de l'écran d'où s'ouvre le sélecteur de fichiers (un média de cette table à choisir) : il la garde. */
  let pickerTable: string | undefined;
  /** Aperçu du fichier sous le curseur : le sélecteur de fichiers et la fiche d'un fichier de Récents. */
  const fileThumbs = createFileThumbs({ dataDir: host.dataDir, ffmpegExe: () => host.ffmpegExe?.(), allow: allowFilePreview, changed: () => host.broadcast() });
  const picker = createFilePicker({
    layout,
    show: (build, at) => openCustom(build, at, pickerTable),
    cursor: () => cursor,
    inventory: () => inventoryOf(true),
    windowsDownloads: host.downloadsDir,
    desktop: host.desktopDir,
    documents: host.documentsDir,
    thumbs: fileThumbs,
    broadcast: () => host.broadcast(),
  });

  /**
   * Choisir des fichiers ou un dossier dans le sélecteur de Cyber Pinball ; undefined à
   * l'abandon, et l'écran d'où l'on vient revient tel quel (curseur compris).
   */
  /**
   * Explorateur de Windows (Juke-box au bureau : fichiers ou dossier de musique). Essais :
   * CYBERPINBALL_EXPLORATEUR, liste JSON des chemins « choisis », sans fenêtre.
   */
  async function pickNative(mode: 'files' | 'folder', title: string): Promise<string[] | undefined> {
    const simulated = process.env.CYBERPINBALL_EXPLORATEUR;
    if (simulated !== undefined) {
      try {
        const paths = JSON.parse(simulated) as unknown;
        return Array.isArray(paths) && paths.length ? paths.filter((p): p is string => typeof p === 'string') : undefined;
      } catch {
        return undefined;
      }
    }
    const options: Electron.OpenDialogOptions = {
      title,
      properties: mode === 'folder' ? ['openDirectory'] : ['openFile', 'multiSelections'],
      ...(mode === 'files' ? { filters: [{ name: t('Musique et vidéos'), extensions: [...JUKEBOX_VIDEO_EXTENSIONS, ...JUKEBOX_AUDIO_EXTENSIONS] }, { name: t('Tous les fichiers'), extensions: ['*'] }] } : {}),
    };
    const win = host.windows().get('playfield');
    const r = win && !win.isDestroyed() ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    return r.canceled || !r.filePaths.length ? undefined : r.filePaths;
  }

  /** Le réseau répond (Juke-box : YouTube). Essais : CYBERPINBALL_HORS_LIGNE=1 coupe le réseau. */
  function jukeboxOnline(): boolean {
    if (process.env.CYBERPINBALL_HORS_LIGNE) return false;
    try {
      return net.isOnline();
    } catch {
      return true;
    }
  }

  function pickPaths(request: Omit<PickRequest, 'done' | 'cancel'>): Promise<string[] | undefined> {
    const from = screen;
    const at = cursor;
    pickerTable = tableOf(from);
    const restore = () => {
      pickerTable = undefined;
      if (from) {
        screen = from;
        cursor = at;
        host.broadcast();
      } else leave();
    };
    return new Promise((resolve) =>
      picker.open({
        ...request,
        done: (paths) => {
          restore();
          resolve(paths);
        },
        cancel: () => {
          restore();
          resolve(undefined);
        },
      }),
    );
  }

  const downloadsUi = createDownloadsScreen({
    layout,
    show: (build, at) => openCustom(build, at),
    inventory: (windows) => inventoryOf(windows),
    step: (id) => {
      const job = downloads.get(id);
      const step = job?.state === 'done' ? downloadNextSteps.get(job.kind)?.(job) : undefined;
      return job && step ? { ...step, run: () => deliverDownload(job) } : undefined;
    },
    forget: (files) => {
      mediaSites.forget();
      return catalogUi.forgetFiles(files);
    },
    install: (paths) => startImport(paths, 'copy'),
    inspect: (file) => catalogUi.inspect(file),
    suggest: (file) => suggestGame(file),
    tables: () => ownTables(),
    games: () => catalogUi.games(),
    addToTable: (paths, table) => installTo(paths, table, () => downloadsUi.open()),
    attachToGame: (file, gameId, kind, back) => catalogUi.attachToGame(file, gameId, kind, back),
    web: (screen, back) => catalogUi.webAction(screen, { query: partWebQuery('table'), received: (file) => startImport([file], 'copy') }, back),
    task: (message, work) => task(message, work),
    thumbs: fileThumbs,
    back: () => downloadCenter.open('files'),
  });

  /**
   * Plan d'ajout de ces fichiers à une table installée choisie (parties du jeu, Téléchargements).
   * Un fichier reçu dans la liste d'attente y est marqué installé ensuite, comme par « Installer ».
   */
  function installTo(paths: string[], table: TableEntry, back?: () => void): void {
    const got = catalogUi.waitList().items.filter((i) => i.state === 'received' && i.received && paths.some((p) => samePath(p, i.received!.file)));
    const gameId = got[0]?.gameId;
    const acquisition = gameId ? { gameId, items: got.filter((i) => i.gameId === gameId) } : undefined;
    startImport(paths, 'copy', acquisition, undefined, false, table.folder, back);
  }

  /** Tables installées dans leur propre dossier, une par dossier (celles qui peuvent recevoir une partie). */
  function ownTables(): TableEntry[] {
    const own = host.tables().filter((x) => !samePath(x.folder, tablesDir()));
    return own.filter((x, i) => own.findIndex((o) => samePath(o.folder, x.folder)) === i);
  }

  /**
   * Jeu auquel revient sans doute un fichier téléchargé : celui de la liste d'attente qui l'a
   * reçu, ou dont un élément vient de la même page ; sinon la table installée dont le titre est
   * dans son nom (« TheMatrixPupPack.zip »). Sa table installée, s'il en a une.
   */
  function suggestGame(file: string): { table?: TableEntry; game?: { gameId: string; label: string } } {
    const l = catalogUi.waitList();
    const stray = l.strays?.find((s) => samePath(s.file, file));
    const key = stray?.url ? pageKey(stray.url) : undefined;
    const item = l.items.find((i) => i.received && samePath(i.received.file, file)) ?? (key ? l.items.find((i) => i.pageKey === key) : undefined) ?? l.items.find((i) => i.id === stray?.expected || i.id === stray?.suggested);
    const tables = ownTables();
    if (item) {
      const table = (item.table ? tables.find((x) => samePath(x.file, item.table!)) : undefined) ?? tables.find((x) => knownVpsId(x.info) === item.gameId);
      return table ? { table } : { game: { gameId: item.gameId, label: item.gameLabel } };
    }
    const name = nameKey(path.basename(file).replace(/\.[^.]+$/, ''));
    const named = tables.filter((x) => nameKey(x.title).length >= 4 && name.includes(nameKey(x.title))).sort((a, b) => nameKey(b.title).length - nameKey(a.title).length);
    return named[0] ? { table: named[0] } : {};
  }

  /** Le gestionnaire de téléchargements (Menu système > Téléchargements, et sa première entrée). */
  function openDownloads(focus?: string): void {
    section = 'download';
    downloadCenter.open(focus);
  }

  function openAdd(): void {
    if (!layout()) {
      go({ kind: 'notice', heading: t('Cyber Pinball n’est pas installé'), lines: [t('Lance « Installer » depuis le lanceur : il crée le dossier des tables et le dossier d’import.')], then: leave });
      return;
    }
    fs.mkdirSync(layout()!.import, { recursive: true });
    // La base VPS se met à jour pendant qu'on choisit les fichiers.
    void refreshVps();
    // Jeux de Zen installés ou non : relus ici, une fois, pas à chaque dessin de l'entonnoir.
    for (const game of Object.keys(zenUi) as ZenGameKey[]) zenUi[game].now = zenSetup(game, host.dataDir);
    futurePinballUi.refresh();
    go({ kind: 'addSource' });
  }

  function openDoctor(file: string, queue: string[] = [], afterImport = false, added?: Row[], back?: () => void): void {
    go({ kind: 'doctor', file, log: [], queue, afterImport, added, back });
    void analyse();
  }

  async function analyse(): Promise<void> {
    if (screen?.kind !== 'doctor') return;
    const current = screen;
    await task(t('Analyse de la table…'), async () => {
      const table = find(current.file);
      if (!table) throw new Error(t('Cette table n’existe plus.'));
      const { script, findings, ignored } = await analyseTable(table);
      // Le diagnostic montre la table : elle n'attend plus sa vérification avant la première partie.
      toVerify.mark([table.file]);
      current.script = script;
      current.findings = findings;
      current.ignored = ignored;
      // Rien à réparer ni à ignorer : Valider mène plus loin, sur la dernière action (« Table suivante »,
      // « Retour à la fiche » : buildDoctor), que la vue recale (followCursor).
      // Un cadrage à choisir (framing-choice.ts) ne retient pas le curseur non plus.
      cursor = findings.every((f) => (f.note && !f.fix) || (f.fix && isFramingChoice(f))) ? Number.MAX_SAFE_INTEGER : 0;
    });
  }

  /** Convertisseur hors écran du diagnostic : images des vidéos FullDMD (habillage). */
  let dressConverter: ReturnType<typeof createConverter> | undefined;

  /**
   * Script de la table (lu par VPX, sinon la dernière lecture gardée) et constats du médecin.
   * Sert au diagnostic et au parcours « Ce qu'il manque pour jouer ».
   */
  async function analyseTable(table: TableEntry): Promise<{ script?: ScriptResult; findings: Finding[]; ignored: Finding[] }> {
    const exe = host.vpxExe();
    const script = exe ? await readScript(exe, table.file, host.dataDir) : cachedScript(table.file, host.dataDir);
    // Lire le script a pu faire passer une fenêtre de VPX devant le menu.
    if (exe) host.windows().get('playfield')?.focus();
    const cabinet = loadCabinet(host.dataDir);
    // Habillage FullDMD : cadre du média FullDMD (cherché une fois), place du DMD dans le .ini de la table.
    const dressing = host.root
      ? await analyseDressing(table, { root: host.root, dataDir: host.dataDir, cabinet, facts: script && !('error' in script) ? script : undefined, converter: (dressConverter ??= createConverter()) })
      : undefined;
    const findings = diagnose(table, {
      tablesDir: tablesDir(),
      script,
      logsDir: path.join(host.dataDir, 'logs'),
      cabinet: pupCabinet(cabinet),
      dressing,
      vpxLog: readLog(host.vpxLogFile?.()),
      otherPackNames: otherPackNames(table),
      scriptOf: (vpx) => cachedScript(vpx, host.dataDir),
      romLibrary: layout()?.roms,
      orientation: host.playfieldOrientation?.(),
      vpxDir: exe ? path.dirname(exe) : undefined,
      vpxIni: readTextIfExists(activeVpxIni(locations())),
      glasses3dOn: readAnaglyph(host.dataDir).mode === 'on',
      dmdPlaced: Boolean(cabinet && dmdPlaceOf(readDmdPlaces(host.dataDir), cabinet.id, table.id)),
      dmdHidden: dmdHiddenFor(host.dataDir, cabinet?.id, table.id),
      b2sDmdScore: knownB2sDmdScore(table, host.dataDir, script),
      dof: readDofQuiet(),
      romVolume: host.romVolume?.(table),
      vpx: { own: host.vpxVersion?.(), others: otherVpxMenu.list(), comMissing: host.managedVpx?.missingCom },
      unspike: { dll: registeredUnspike(), vpxExe: exe },
    });
    // Constats ignorés par le joueur pour cette table : hors du compte, gardés pour le Diagnostic.
    const { shown, ignored } = splitIgnoredFindings(findings, table.info);
    return { script, findings: shown, ignored };
  }

  /**
   * Médecin sans lancer VPX ni convertir de vidéo, pour la santé de la borne : le script déjà
   * lu (undefined s'il ne l'a jamais été), sans l'habillage FullDMD. Modèle de borne, journal
   * de VPX et sens du playfield sont lus une fois pour tout le relevé.
   */
  /** Dossier de DOF de la borne (dof-files.ts) ; undefined sans VPX. */
  function dofDirOf(): string | undefined {
    return dofDir(locations());
  }

  /** Configuration DOF lue pour le médecin ; une erreur de lecture ne l'arrête jamais. */
  function readDofQuiet() {
    try {
      return readDof(locations());
    } catch {
      return undefined;
    }
  }

  function quickDoctor(): (table: TableEntry) => Finding[] | undefined {
    const input: QuickDoctorInput = {
      ...quickDoctorShared(),
      vpxLog: readLog(host.vpxLogFile?.()),
      dof: readDofQuiet(),
      romVolume: (table) => host.romVolume?.(table),
      vpx: { own: host.vpxVersion?.(), others: otherVpxMenu.list(), comMissing: host.managedVpx?.missingCom },
    };
    return (table) => diagnoseQuickly(input, table);
  }

  function quickDoctorShared() {
    const exe = host.vpxExe();
    return {
      vpxDir: exe ? path.dirname(exe) : undefined,
      dataDir: host.dataDir,
      tablesDir: tablesDir(),
      tables: host.tables(),
      cabinet: pupCabinet(loadCabinet(host.dataDir)),
      orientation: host.playfieldOrientation?.(),
      romLibrary: layout()?.roms,
      settingsIni: readTextIfExists(activeVpxIni(locations())),
      glasses3dOn: readAnaglyph(host.dataDir).mode === 'on',
      unspike: { dll: registeredUnspike(), vpxExe: exe },
    };
  }

  /**
   * Le relevé des tables et des médias de la santé, dans un fil à part (table-survey.ts) : ici,
   * seulement ce que le processus principal sait. undefined : le fil n'a pas répondu, la santé
   * fait le relevé elle-même.
   */
  async function surveyTablesAside(): Promise<SurveyResult | undefined> {
    const started = Date.now();
    try {
      const root = layout()?.root;
      let dof: ReturnType<typeof dofSources>;
      try {
        dof = dofSources(locations());
      } catch {
        dof = undefined;
      }
      const result = await surveyInWorker({
        language: language(),
        doctor: {
          ...quickDoctorShared(),
          vpxLogFile: host.vpxLogFile?.(),
          dof,
          sharedPinmame: root ? path.join(root, 'pinmame') : undefined,
          vpx: { own: host.vpxVersion?.(), others: otherVpxMenu.list(), managed: Boolean(host.managedVpx) },
        },
        media: mediaDownload.offlineSurveyInput(),
      });
      console.log(`Santé de la borne : ${result.tables.length} table(s) relevée(s) hors du processus principal en ${((Date.now() - started) / 1000).toFixed(1)} s.`); // i18n-ignore : journal
      return result;
    } catch (error) {
      console.warn(`Santé de la borne : relevé hors du processus principal impossible (${(error as Error).message}) ; il se fait ici, les boutons peuvent répondre en retard.`); // i18n-ignore : journal
      return undefined;
    }
  }

  /** Applique les corrections du médecin ; renvoie le fichier de la table, qui a pu changer de place. */
  function applyFixes(table: TableEntry, findings: Finding[]): string {
    let file = table.file;
    const trashDir = trashDirFor(layout()!.trash, `Diagnostic ${path.basename(table.folder)}`); // i18n-ignore : nom de dossier
    for (const f of findings) {
      applyOps(f.fix!.ops, { trashDir });
      for (const op of f.fix!.ops) {
        if (op.op !== 'move') continue;
        // Dossier vidé par le déplacement (« roms » mal placé…), et table qui a changé de place.
        if (!samePath(path.dirname(op.from), table.folder)) pruneEmptyDirs(path.dirname(op.from), table.folder);
        if (samePath(op.from, file)) file = op.to;
      }
    }
    reloadTables(file);
    return file;
  }

  // ---------- Bibliothèque de ROM ----------

  /** Tables installées dans leur dossier, avec les ROM que demandent leurs scripts (déjà lus). */
  function romTables(): RomTable[] {
    const own = host.tables().filter((t) => !samePath(t.folder, tablesDir()));
    const out: RomTable[] = [];
    for (const t of own) {
      if (out.some((o) => samePath(o.folder, t.folder))) continue;
      const versions = own.filter((o) => samePath(o.folder, t.folder));
      const facts = versions.map((v) => cachedScript(v.file, host.dataDir));
      const roms = facts.every(Boolean) ? [...new Set(facts.flatMap((f) => (f!.usesPinmame ? f!.roms : [])))] : undefined;
      out.push({ folder: t.folder, title: path.basename(t.folder), roms });
    }
    return out;
  }

  /**
   * Lit les scripts que le .vpx ne donne pas (scripts protégés : VPX -ExtractVBS, environ 1 s chacun) :
   * c'est eux qui disent quelle ROM sert à quoi. Les autres, cachedScript les lit déjà dans le .vpx.
   */
  async function readUnknownScripts(): Promise<void> {
    const exe = host.vpxExe();
    if (!exe) return;
    await holdScriptCache(async () => {
      const unknown = host.tables().filter((t) => !samePath(t.folder, tablesDir()) && !cachedScript(t.file, host.dataDir));
      for (const [i, table] of unknown.entries()) {
        busy = t('Lecture du script de {file} ({i}/{count})…', { file: path.basename(table.file), i: i + 1, count: unknown.length });
        host.broadcast();
        await readScript(exe, table.file, host.dataDir);
      }
      if (unknown.length) host.windows().get('playfield')?.focus();
    });
  }

  function openRoms(): void {
    if (!layout()) return openAdd();
    const s: Extract<Screen, { kind: 'roms' }> = { kind: 'roms' };
    go(s);
    void task(t('Inventaire des ROM…'), async () => {
      await readUnknownScripts();
      busy = t('Inventaire des ROM…');
      host.broadcast();
      s.scan = scanRomLibrary(layout()!.roms, romTables());
    });
  }

  function openRomMigration(): void {
    if (!layout()) return openAdd();
    const s: Extract<Screen, { kind: 'romMigrate' }> = { kind: 'romMigrate', choices: new Map() };
    go(s);
    void task(t('Recherche des ROM à ranger…'), async () => {
      await readUnknownScripts();
      busy = t('Comparaison des ROM (empreintes)…');
      host.broadcast();
      s.scan = scanRomLibrary(layout()!.roms, romTables());
    });
  }

  /** Packs attendus par les autres versions du dossier (pupvideos est partagé) ; undefined si l'une n'a pas été lue. */
  function otherPackNames(table: TableEntry): string[] | undefined {
    return otherPackNamesOf(host.tables(), table, host.dataDir);
  }

  // ---------- PuP-Pack désactivé, table par table (pupdisabled.ts) ----------

  /** Autres tables du dossier de la table, et les packs que chargent leurs scripts (undefined : pas encore lu). */
  function folderTables(table: TableEntry): FolderTable[] {
    return host
      .tables()
      .filter((o) => samePath(o.folder, table.folder) && !samePath(o.file, table.file))
      .map((o) => {
        const facts = cachedScript(o.file, host.dataDir);
        return { file: o.file, title: o.title, expected: facts ? expectedPackNames(facts) : undefined };
      });
  }

  /** Le PuP-Pack de la table pour « Parties du jeu » : actif ou désactivé, ce que le changement touche. */
  /** Lu à l'ouverture de l'écran qui le montre (fiche, parties du jeu), gardé pour les touches qui suivent. */
  function pupSwitchView(table: TableEntry): PupSwitchView {
    return kept(`pup:${table.file}`, () => readPupSwitchView(table));
  }

  function readPupSwitchView(table: TableEntry): PupSwitchView {
    const own = !samePath(table.folder, tablesDir());
    if (!own) return { sw: { active: [], disabled: [], shared: [] }, off: false, blocked: t('La table n’a pas de dossier à elle : son PuP-Pack ne se range pas à part'), global: [] };
    const facts = cachedScript(table.file, host.dataDir);
    // Table de Future Pinball : le nom du pack est celui que lit son script (fp-script.ts), jamais celui d'un script VPX.
    const fpName = table.emulator === 'futurepinball' ? readFpPackFacts(table.file)?.folder : undefined;
    const sw = tablePupSwitch(table.folder, fpName ? [fpName] : facts ? expectedPackNames(facts) : undefined, folderTables(table));
    const pupFolder = host.pupFolder?.();
    const patchFile = table.file.replace(/\.vpx$/i, '.vbs');
    const patch = readScriptPatchFile(patchFile);
    return {
      sw,
      off: fpName ? sw.disabled.length > 0 && sw.active.length === 0 : tableDisabledPacks(table, facts).length > 0,
      global: globalPackCopies(pupFolder, [...sw.active, ...sw.disabled]),
      script: patch && (patch.switches.length || patch.loader || patch.capture) ? path.basename(patchFile) : undefined,
    };
  }

  /**
   * Désactive ou réactive le PuP-Pack de la table : ses dossiers changent de place (un renommage
   * chacun, défait au premier échec), puis le .vbs de chaque table du dossier suit tout de suite
   * (sans PuP, ou refait pour le pack revenu) ; le médecin le refait de toute façon avant chaque partie.
   */
  function setPupEnabled(table: TableEntry, enable: boolean): { ok: boolean; text: string } {
    const view = pupSwitchView(table);
    const packs = enable ? view.sw.disabled : view.sw.active;
    if (view.blocked || !packs.length) return { ok: false, text: view.blocked ?? t('Rien à changer : aucun pack de cette table à cet endroit.') };
    const trashDir = trashDirFor(layout()!.trash, `PuP-Pack ${path.basename(table.folder)}`); // i18n-ignore : nom de dossier
    let moved: string[];
    let skipped: { pack: string; reason: string }[];
    try {
      ({ moved, skipped } = enable ? enablePupPacks(table.folder, packs) : disablePupPacks(table.folder, packs, { trashDir }));
    } catch (error) {
      return { ok: false, text: (error as Error).message };
    }
    const borne = pupCabinet(loadCabinet(host.dataDir));
    for (const one of [table, ...host.tables().filter((o) => samePath(o.folder, table.folder) && !samePath(o.file, table.file))]) {
      if (one.emulator === 'futurepinball') continue; // pas de .vbs à remettre d'accord : le pack se publie au lancement (fp-pack-launch.ts)
      try {
        repairPupForPlay(one, { tablesDir: tablesDir(), script: cachedScript(one.file, host.dataDir), cabinet: borne, otherPackNames: otherPackNames(one), dmdHidden: dmdHiddenFor(host.dataDir, loadCabinet(host.dataDir)?.id, one.id), b2sDmdScore: knownB2sDmdScore(one, host.dataDir, cachedScript(one.file, host.dataDir)) }, { trashDir });
      } catch (error) {
        console.log(`PuP-Pack (${one.id}) : script non remis d'accord (${(error as Error).message}).`); // i18n-ignore : journal
      }
    }
    reloadTables(table.file);
    const list = moved.join(', ');
    const rest = skipped.map((s) => t('{pack} : {reason}', s)).join(' ; ');
    if (!moved.length) return { ok: false, text: t('Rien n’a changé : {reasons}.', { reasons: rest }) };
    const done = enable ? t('PuP-Pack réactivé ({packs}) : ses vidéos reviennent dès la prochaine partie.', { packs: list }) : t('PuP-Pack désactivé ({packs}) : la table se joue sans lui. « Réactiver le PuP-Pack » le remet tel quel.', { packs: list });
    return { ok: true, text: rest ? `${done} ${t('Laissés en place : {reasons}.', { reasons: rest })}` : done };
  }

  // ---------- Écrans ----------

  /** Menu système : les rubriques (racine), ou les entrées d'une rubrique. */
  function buildSystem(group: SystemGroupId | undefined): Built {
    const actions: Action[] = systemEntries(group).map((id) => {
      const entry = systemEntry(id);
      // Une rubrique se montre par son nom et ce qu'elle contient, jamais par l'état ou le badge d'une
      // de ses entrées (20/11/2026) ; seule sa pastille rouge remonte (systemAttention).
      const item = isSystemGroup(id) ? undefined : systemItems.get(id);
      // Ce que dit chaque entrée (ses accesseurs lisent souvent le disque : sauvegardes, versions,
      // réglages) : lu à l'ouverture de la rubrique, gardé pour les touches qui suivent.
      const shown = kept(`entry:${id}`, () => ({
        label: item?.label ?? entry.label,
        // Les émulateurs disent leur état sur leur ligne (21/12/2026) : VPX, sa version installée ; UnSpike et VPMU, leur ligne à eux.
        detail: id === 'vpx' ? t('{vpx} · réglages pour toutes les tables, autres versions installées', { vpx: host.vpxVersion?.() ? `VPX ${host.vpxVersion()}` : 'VPX' }) : isSystemGroup(id) ? SYSTEM_GROUPS[id].detail : item?.detail,
        attention: systemAttention(id),
        tone: item?.tone,
        badge: item?.badge,
      }));
      return {
        label: shown.label,
        detail: shown.detail,
        icon: entry.icon,
        attention: shown.attention,
        ...(shown.tone && { tone: shown.tone }),
        ...(shown.badge && { badge: shown.badge }),
        shortcut: isSystemGroup(id) ? undefined : item?.shortcut,
        run: () => runSystemEntry(id),
      };
    });
    const search: Action[] = searchField(group) ? [{ label: t('Rechercher dans les paramètres…'), icon: SYSTEM_ITEMS.search.icon, key: 'system:search', field: true, run: () => void runAction(systemItems.get('search')!.run, () => openSystemGroup(undefined)) }] : [];
    if (!group) return { heading: t('Menu système'), icon: 'gear', sections: [], actions: [...search, ...actions, { label: t('Retour aux tables'), icon: 'back', run: leave }], back: leave };
    const up = () => systemUp(group);
    const g = SYSTEM_GROUPS[group];
    const decor = systemDecor.get(group)?.() ?? {};
    return { heading: g.label, icon: g.icon, ...decor, sections: [], actions: [...actions, { label: t('Retour'), icon: 'back', run: up }], back: up };
  }

  /** L'écran affiché ; en mode invité, sans les actions dont la porte est fermée (ou qui n'en ont pas). */
  function build(): Built {
    const started = performance.now();
    // Ouverture de l'écran, ou première construction après une action ou un changement du disque :
    // elle lit ce qu'il montre et le garde (kept). Les reconstructions suivantes, celles des touches,
    // ne lisent plus rien : chronométrées, et guettées en essai.
    const opening = reads.of !== screen || !reads.fresh;
    let built: Built;
    if (opening) {
      reads = { of: screen, values: new Map(), fresh: false };
      built = building(buildScreen);
      reads.fresh = true;
      warnSlowOpening(built, performance.now() - started);
    } else {
      built = building(diskWatch ? watchedBuild : buildScreen);
      warnSlowBuild(built, performance.now() - started);
    }
    // Filtre propre au mode invité et à l'Enfant (les rôles Maître et Adulte gardent toutes leurs actions) : seules les portes ouvertes restent.
    return host.guest.active && !built.guestOpen ? { ...built, actions: built.actions.filter((a) => host.allows(a.door)) } : built;
  }

  /**
   * Lecture du disque d'un écran (inventaire d'une table, dossier d'import, médias…), faite à son
   * ouverture et gardée tant qu'il reste affiché : `key` la nomme dans l'écran (« inventaire »,
   * « médias:<table> »). Lue pendant une reconstruction (clé absente à l'ouverture) : le guet le dit.
   */
  function kept<T>(key: string, read: () => T): T {
    // Hors construction (une action, la roue, le mode attente) : lu tel quel, rien n'est gardé.
    if (!buildDepth) return read();
    if (reads.values.has(key)) return reads.values.get(key) as T;
    const value = read();
    reads.values.set(key, value);
    return value;
  }

  /** Une construction est en cours (kept ne garde que ce qu'elle lit). */
  function building<T>(work: () => T): T {
    buildDepth++;
    try {
      return work();
    } finally {
      buildDepth--;
    }
  }

  /**
   * Fait une action de l'écran sans jamais laisser passer son erreur : une opération sur les fichiers refusée
   * (fichier tenu par un autre programme, disque plein) est dite à l'écran, une fois, avec le programme qui tient le
   * fichier quand Windows le sait ; l'écran d'avant revient par `back`. Le 19/11/2026, mettre une table à la corbeille
   * pendant qu'un de ses fichiers était ouvert laissait une « exception non rattrapée » à chaque appui, et rien à l'écran.
   */
  function runAction(run: (() => unknown) | undefined, back: () => void, validated?: { label: string; id?: string }): unknown {
    if (!run) return undefined;
    const work = (): unknown => {
      try {
        const result = run();
        return result instanceof Promise ? result.catch((error: unknown) => actionFailed(error, back)) : result;
      } catch (error) {
        actionFailed(error, back);
        return undefined;
      }
    };
    // Une validation du joueur (touche, clic) passe par le point unique des actions en cours ; une action lancée
    // par une autre (enchaînement d'écrans, essais) s'y glisse sans le tenir : elle tourne déjà sous une validation.
    if (!validated) return work();
    const before = screen;
    return pending.run(validated.label, work, { ...(validated.id !== undefined ? { target: validated.id } : {}), stale: () => screen !== before });
  }

  /** Le libellé et l'identité de l'action choisie, pour que l'écran dise laquelle tourne. */
  function validatedOf(built: Built, index: number): { label: string; id?: string } | undefined {
    const action = built.actions[index];
    if (!action) return undefined;
    const id = actionIds(built.actions)[index];
    return { label: action.label, ...(id !== undefined ? { id } : {}) };
  }

  /** Les programmes qui tiennent un fichier. */
  function holdersOf(target: string): string[] {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const w = require('@cyberpinball/win-displays') as typeof import('@cyberpinball/win-displays');
      return [...new Set(w.fileHolders(target).map((h) => h.name))];
    } catch {
      return []; // Hors Windows, ou Windows ne sait pas le dire : le message général suffit.
    }
  }

  function actionFailed(error: unknown, back: () => void): void {
    const target = (error as { path?: string } | undefined)?.path;
    const holders = target && isFileLocked(error) ? holdersOf(target) : [];
    const text = fileErrorText(error, holders);
    console.warn(`Action du front-end refusée : ${(error as Error)?.message ?? String(error)}${holders.length ? ` (tenu par ${holders.join(', ')})` : ''}`); // i18n-ignore : journal
    go({ kind: 'notice', heading: t('Opération impossible'), lines: [text], then: back });
  }

  /**
   * Une action vient de tourner : si l'écran reste affiché, sa prochaine construction relit ce qu'il
   * montre (une suppression, un réglage écrit). Une action qui finit plus tard (promesse) : relu à sa fin.
   */
  function afterRun(result: unknown, before: Screen | undefined): void {
    if (screen === before) reads.fresh = false;
    if (result instanceof Promise)
      void result.then(
        () => afterSettled(before),
        () => afterSettled(before),
      );
  }
  function afterSettled(before: Screen | undefined): void {
    if (screen !== before || !screen) return;
    reads.fresh = false;
    host.broadcast();
  }

  /** Le disque a changé (guet des dossiers, téléchargement fini, table relue) : l'écran affiché relit ce qu'il montre. */
  function changed(): void {
    reads.fresh = false;
    if (screen) host.broadcast();
  }

  /** Les tables relues après un changement de leurs fichiers : l'écran affiché relit aussi ce qu'il montre. */
  function reloadTables(selectFile?: string): void {
    host.reload(selectFile);
    reads.fresh = false;
  }

  /** Les actions montrées : en mode invité, sans celles dont la porte est fermée. */
  function shownActions(built: Built): Action[] {
    // Filtre propre au mode invité et à l'Enfant (les rôles Maître et Adulte gardent toutes leurs actions) : seules les portes ouvertes restent.
    return host.guest.active && !built.guestOpen ? built.actions.filter((a) => host.allows(a.door)) : built.actions;
  }

  function buildScreen(): Built {
    switch (screen!.kind) {
      case 'system':
        return buildSystem((screen as Extract<Screen, { kind: 'system' }>).group);
      case 'sheet':
        return buildSheet(screen as Extract<Screen, { kind: 'sheet' }>);
      case 'pupOptions':
        return buildPupOptions(screen as Extract<Screen, { kind: 'pupOptions' }>);
      case 'pages':
        return buildPages(screen as PagesScreen);
      case 'scores':
        return buildScores(screen as ScoresScreen);
      case 'edit':
        return buildEdit(screen as Extract<Screen, { kind: 'edit' }>);
      case 'doctor':
        return buildDoctor(screen as Extract<Screen, { kind: 'doctor' }>);
      case 'remove':
        return buildRemove(screen as Extract<Screen, { kind: 'remove' }>);
      case 'addSource':
        return buildAddSource();
      case 'addPlan':
        return buildAddPlan(screen as AddPlan);
      case 'addChoice':
        return buildChoice(screen as Extract<Screen, { kind: 'addChoice' }>);
      case 'addPupChoice':
        return buildPupChoice(screen as Extract<Screen, { kind: 'addPupChoice' }>);
      case 'addVersionChoice':
        return buildVersionChoice(screen as Extract<Screen, { kind: 'addVersionChoice' }>);
      case 'roms':
        return buildRoms(screen as Extract<Screen, { kind: 'roms' }>);
      case 'romMigrate':
        return buildRomMigrate(screen as Extract<Screen, { kind: 'romMigrate' }>);
      case 'notice': {
        const s = screen as Extract<Screen, { kind: 'notice' }>;
        return { heading: s.heading, sections: [{ rows: s.lines.map((text) => ({ text })) }], actions: [{ label: t('Continuer'), run: s.then }], back: s.then };
      }
      case 'pinballFxModes':
        return screen!.build();
      case 'custom':
        return (screen as Extract<Screen, { kind: 'custom' }>).build();
      case 'prompt': {
        const s = screen as Extract<Screen, { kind: 'prompt' }>;
        return { heading: s.heading, lead: s.lead, sections: [], actions: [{ label: t('Annuler'), run: () => s.done(undefined) }], back: () => s.done(undefined) };
      }
    }
  }

  /**
   * Ce qui ne s'applique pas à une table d'un jeu de Zen ou de Future Pinball reste à sa place, grisé, avec
   * la raison (jamais caché) ; une table VPX garde l'action telle quelle.
   */
  function vpxOnly(table: TableEntry): (action: SheetAction, reason: string, fpReason?: string) => SheetAction {
    const fp = table.emulator === 'futurepinball';
    const fx = isZenEmulator(table.emulator) || fp;
    return (action, reason, fpReason) => (fx ? { ...action, detail: fp && fpReason ? fpReason : reason, tone: 'quiet', attention: undefined, run: () => undefined } : action);
  }

  function buildSheet(s: Extract<Screen, { kind: 'sheet' }>): Built {
    const table = find(s.file);
    // Ouverte depuis « Toutes les tables » : Retour (la touche comme le bouton) y ramène.
    const exit = sheetReturn ?? leave;
    const exitLabel = sheetReturn ? t('Retour à la liste des tables') : t('Retour au front-end');
    if (!table) return { heading: t('Table introuvable'), sections: [], actions: [{ label: exitLabel, door: 'sheet.back', run: exit }], back: exit };
    const own = !samePath(table.folder, tablesDir());
    // Ce que la fiche lit du disque : à son ouverture, gardé pour les touches qui suivent (kept).
    const inv = kept('inventaire', () => inventory(table.file, own));
    const user = table.info.User ?? {};
    // Statistiques sur une ligne : la fiche tient sur l'écran, en borne comme au bureau.
    const played = [user.LastRun ? t('dernière partie le {date}', { date: formatDateTime(user.LastRun) }) : undefined, user.RunTime ? t('{duration} de jeu', { duration: formatDuration(user.RunTime) }) : undefined].filter(Boolean).join(' · ');
    const stats: Row[] = [{ text: user.StartCount ? tn(user.StartCount, 'Jouée {n} fois', 'Jouée {n} fois') : t('Jamais jouée'), detail: played || undefined }];
    // Table d'un jeu de Zen (Pinball FX, Pinball FX3) : ni script, ni ROM, ni fichiers de VPX. Ce qui ne
    // s'y applique pas reste à sa place, grisé, avec la raison (jamais caché).
    // Table de Future Pinball (19/11/2026) : pareil, un .fpt n'a rien de VPX ; ses raisons à elle (fpWhy).
    const fp = table.emulator === 'futurepinball';
    const fx = isZenEmulator(table.emulator) || fp;
    const zenName = fx ? TABLE_ENGINES[table.emulator].short : '';
    const notFx = vpxOnly(table);

    const script = kept('script', () => cachedScript(table.file, host.dataDir));
    // Seule la ROM peut empêcher de jouer (playable.ts) : la règle du médecin, sans relire la table.
    const romMissing = kept('rom-absente', () => Boolean(script?.usesPinmame && romBlockers(table.folder, script.roms, layout()?.roms, !script.romUndecided).length));
    // Résumé borné : une ligne par sorte présente, une pour les absentes, une pour ce qui est à
    // vérifier ; trois noms au plus par ligne. Le détail de chaque fichier est dans « Fichiers ».
    const list = (items: string[]) => (items.length > 3 ? t('{names} et {n} autres', { names: items.slice(0, 2).join(', '), n: items.length - 2 }) : items.join(', '));
    const files: Row[] = [{ text: t('Table'), detail: path.basename(table.file) + (inv.versions.length > 1 ? t(' ({n} versions dans le dossier)', { n: inv.versions.length }) : ''), tone: 'ok' }];
    const absent: string[] = [];
    const check: string[] = [];
    if (inv.backglass) files.push({ text: 'Backglass', detail: inv.backglass, tone: 'ok' });
    else absent.push('backglass');
    if (inv.strayBackglasses.length) check.push(tn(inv.strayBackglasses.length, '{n} backglass mal nommé', '{n} backglass mal nommés'));
    if (romMissing) files.push({ text: 'ROM', detail: t('{rom}.zip absente', { rom: script!.roms[0]! }), tone: 'error' });
    else if (!inv.roms.length && script?.usesPinmame && script.roms.length) files.push({ text: 'ROM', detail: t('{rom} (bibliothèque ou alias)', { rom: formatList(script.roms, 'or') }), tone: 'ok' });
    else if (inv.roms.length) {
      const library = layout()?.roms;
      const names = inv.roms.map((r) => {
        const name = r.replace(/\.zip$/i, '');
        const linked = library && kept(`rom-linked:${r}`, () => sameFile(path.join(table.folder, 'pinmame', 'roms', r), path.join(library, r)));
        return linked ? t('{name} (bibliothèque)', { name }) : name;
      });
      files.push({ text: 'ROM', detail: list(names), tone: 'ok' });
    } else if (!script || script.usesPinmame) absent.push('ROM');
    // Volume de la ROM, gardé dans sa mémoire (rom-volume.ts) : celui qu'elle jouera, et ce que Cyber Pinball en fait.
    const romVolume = host.romVolume && kept('volume-rom', () => {
      const v = host.romVolume!(table);
      return romVolumeLine(v.status, v.choice);
    });
    if (romVolume) files.push({ text: t('Volume de la ROM'), detail: romVolume.detail, tone: romVolume.tone });
    if (romVolume && romVolume.low) check.push(t('volume de la ROM bas'));
    const dmdHere = kept('dmd', () => Boolean(script?.dmdFolder && dmdPresent(table.folder, script.dmdFolder)));
    if (script?.dmdFolder) {
      const present = dmdHere;
      files.push({ text: t('Contenu du DMD'), detail: present ? script.dmdFolder : t('dossier {folder} absent (facultatif)', { folder: script.dmdFolder }), tone: present ? 'ok' : 'warning' });
    }
    const pup = inv.pup.map((p) => {
      const option = pupMemory(table.info, p)?.option;
      return option ? `${p} (${option})` : p;
    });
    if (pup.length) files.push({ text: t('Vidéos PuP'), detail: list(pup), tone: 'ok' });
    else absent.push(t('vidéos PuP'));
    const colors = [...inv.serum.map((x) => `${x} (Serum)`), ...inv.vni.map((x) => `${x} (VNI)`)];
    if (colors.length) files.push({ text: t('Couleurs DMD'), detail: list(colors), tone: 'ok' });
    else absent.push(t('couleurs DMD'));
    if (inv.altsound.length) files.push({ text: t('Sons alternatifs'), detail: list(inv.altsound), tone: 'ok' });
    else absent.push(t('sons alternatifs'));
    if (inv.music) files.push({ text: t('Musique'), detail: tn(inv.music, '{n} fichier', '{n} fichiers'), tone: 'ok' });
    else absent.push(t('musique'));
    if (inv.tableIni) files.push({ text: t('Réglages propres'), detail: t('oui'), tone: 'ok' });
    else absent.push(t('réglages propres'));
    files.push(mediaRow(table));
    if (inv.scriptPatched) {
      const what = [...(inv.scriptPatched.pup ? [t('PuP-Pack allumé par Cyber Pinball')] : []), ...(inv.scriptPatched.compat ? [t('vpmInit exécuté une seule fois')] : [])];
      files.push({ text: t('Script adapté'), detail: what.join(', '), tone: 'ok' });
    }
    // Table VPMU qui charge spike2.vbs elle-même : la notice du plugin est coupée en partie, l'information reste ici.
    // Table VPMU : ce qu'elle demande, dit d'avance (une version sans VPMU la lançait sans le plugin : table cassée).
    if (script?.spike?.engine === 'vpmu') {
      files.push({ text: 'VPMU', detail: t('la machine Stern tourne par le plugin VPMU : se joue avec le VPX d’essai 10.9, ses ROM et le plugin installés'), tone: 'quiet' });
      if (vpmuScriptOutdated(script.spike)) files.push({ text: 'VPMU', detail: t('script de la table à mettre à jour par son auteur (ancien départ par spike2.vbs) : la table tourne normalement'), tone: 'quiet' });
    }
    if (inv.scriptOverride) check.push(t('un .vbs remplace le script de la table'));
    if (inv.crashReports.length) check.push(t('un rapport de plantage laissé par VPX'));
    if (absent.length) files.push({ text: t('Absents'), detail: absent.join(', '), tone: 'quiet' });
    if (check.length) files.push({ text: t('À vérifier'), detail: check.join(', '), tone: 'warning' });
    // Lu à l'ouverture de la fiche (openSheet), pas à chaque dessin.
    const fxInstall = isZenEmulator(table.emulator) ? zenNow(table.emulator).install : undefined;
    const zenKey = isZenEmulator(table.emulator) ? zenEntryKey(table) : undefined;
    const zen = isZenEmulator(table.emulator) ? zenTableOfEntry(table) : undefined;
    // Lu à l'ouverture de la fiche (openSheet), pas à chaque dessin.
    const fpInstall = fp ? kept('future-pinball', () => detectFuturePinball(host.dataDir, host.root)) : undefined;
    const fpFiles: Row[] = [
      { text: t('Table'), detail: path.basename(table.file), tone: 'ok' },
      fpInstall
        ? { text: zenName, detail: fpInstall.gameDir, tone: 'ok', badges: [menuBadgeLabel('beta')] }
        : { text: zenName, detail: t('Introuvable sur ce PC : Ajouter une table > « Tables de {game} » pour choisir son dossier', { game: zenName }), tone: 'error', badges: [menuBadgeLabel('beta')] },
      fpInstall?.loader
        ? { text: t('BAM'), detail: t('Installé : la partie passe par FPLoader ; ses réglages dans son menu en jeu'), tone: 'ok' }
        : { text: t('BAM'), detail: t('Pas installé : la table se joue sans BAM (les tables FizX en ont besoin)'), tone: 'quiet' },
      mediaRow(table),
    ];
    const fxFiles: Row[] = fp ? fpFiles : [
      zenKey !== undefined && isZenEmulator(table.emulator)
        ? { text: t('Table'), detail: zenTableFacts({ game: table.emulator, key: zenKey }), tone: 'ok' }
        : { text: t('Table'), detail: table.emulator === 'pinballfx3' ? t('Fiche illisible : nom de table absent') : t('Fiche illisible : numéro de table absent'), tone: 'error' },
      fxInstall
        ? { text: zenName, detail: fxInstall.store === 'steam' ? t('Installé par Steam') : fxInstall.store === 'folder' ? t('Dossier choisi à la main : {dir}', { dir: fxInstall.gameDir ?? '' }) : t('Installé par Epic'), tone: 'ok', badges: [menuBadgeLabel('beta')] }
        : { text: zenName, detail: t('Pas installé sur ce PC'), tone: 'error', badges: [menuBadgeLabel('beta')] },
      // Pinball FX3 : ce qu'il faut savoir pour que la table s'ouvre directement, sans le menu du jeu.
      ...(table.emulator === 'pinballfx3'
        ? [
            { text: t('Mode borne'), detail: t('À activer une fois dans {game} : icône de borne à côté du profil. Sans lui, ou sans la table sur ce compte Steam, le jeu s’ouvre sur son écran d’accueil.', { game: zenName }), tone: 'quiet' as const },
            ...(zen?.williams ? [{ text: t('Mode classique'), detail: t('Règles de la machine, sans les améliorations de Zen'), tone: 'ok' as const }] : []),
          ]
        : []),
      mediaRow(table),
    ];
    s.contents ??= tableFiles.contentsOf(table);
    const contents = s.contents;
    // Ce qui empêche de jouer (la ROM), déjà connu sans relire la table ; ou un parcours commencé
    // et pas fini. Le contenu du DMD manquant est proposé, après « Jouer », jamais en tête.
    const dmdMissing = Boolean(script?.dmdFolder && !dmdHere);
    const started = kept('parcours', () => journeyUi.position(table.file));
    const missing: SheetAction[] =
      romMissing || (started && !started.ready)
        ? [
            {
              label: t('Ce qu’il manque pour jouer'),
              detail:
                started && !started.ready && recordPosition(started)
                  ? t('Reprendre : {position}', { position: recordPosition(started)! })
                  : t('ROM {rom} absente : où la trouver, étape par étape', { rom: script!.roms[0]! }),
              tone: 'ok',
              attention: true,
              door: 'sheet.missing',
              opens: false as const, run: () => journeyUi.open(table.file),
            },
          ]
        : [];
    const further: SheetAction[] =
      dmdMissing && !missing.length ? [{ label: t('Pour aller plus loin'), detail: t('Contenu du DMD absent (facultatif) : le récupérer'), icon: 'download', door: 'sheet.further', opens: false as const, run: () => journeyUi.open(table.file) }] : [];
    // Mode invité : la fiche sert à jouer ; les fichiers de la table (noms, ROM, replis) n'y sont pas montrés.
    const guest = host.guest.active;
    // « Gérer la table… » : tout ce qui ne sert pas à jouer, en quatre familles titrées (14/12/2026). Une entrée
    // nouvelle se range dans la sienne ; sur deux colonnes (library.js, familyCells), les flippers descendent
    // une famille puis passent à la suivante.
    const family = (group: string, actions: SheetAction[]): SheetAction[] => actions.map((a) => ({ ...a, group }));
    // Effets LED de Cyber Pinball à la place de la config DOF de la table (dof-remplacement.ts).
    const dofReplace = host.dofReplace && !guest ? host.dofReplace(table, () => openSheet(table)) : undefined;
    const content: SheetAction[] = [
      ...further,
      { label: t('Médias du jeu'), detail: t('Logo, fronton, vidéos, règles : ce que le front-end montre'), icon: 'image', door: 'sheet.medias', opens: false as const, run: () => medias.open(table) },
      fp
        ? { label: t('Parties du jeu'), detail: t('PuP-Pack : ajouter, remplacer, désactiver, retirer'), icon: 'table-add', door: 'sheet.parts', opens: false as const, run: () => gameParts.open(table) }
        : notFx({ label: t('Parties du jeu'), detail: t('Table, PuP-Pack, fronton, ROM… : ajouter, remplacer, retirer'), icon: 'table-add', door: 'sheet.parts', opens: false as const, run: () => gameParts.open(table) }, t('{game} fournit toute la table : rien à ajouter', { game: zenName })),
      ...(fx && !fp ? [] : pupAction(table, s)),
      ...(fx ? [] : creationsAction(table)),
      notFx({ label: t('Fichiers de la table'), detail: tableFiles.summary(contents), tone: contents.problems ? 'warning' : undefined, icon: 'folder', door: 'sheet.files', opens: false as const, run: () => tableFiles.open(table, 0, contents) }, t('Une table de {game} n’a pas de fichiers à elle', { game: zenName }), t('Une table de {game} est un seul fichier .fpt', { game: zenName })),
    ];
    const atLaunch: SheetAction[] = [
      // Pré-réglage de VPX pour cette table seule (qualite-vpx-table.ts) : jamais pour un autre VPX, qui garde ses réglages.
      ...(host.tableQuality && !fx && !fp && !otherVpxFor(table.info, otherVpxMenu.list(), table.file)
        ? [{ label: t('Pré-réglage de VPX'), detail: host.tableQuality.detail(table), icon: 'gauge' as const, door: 'sheet.vpx-preset' as const, run: () => host.tableQuality!.open(table, () => openSheet(table)) }]
        : []),
      ...(fx ? [] : tableVpxAction(table)),
      ...(fx || !own ? [] : tableRomAction(table, script)),
      ...(host.tableSettings
        ? [notFx({ label: t('Réglages de cette table'), detail: t('Son, jeu… pour cette table seulement'), icon: 'sliders' as const, door: 'sheet.table-settings' as const, run: () => host.tableSettings!(table) }, t('Ils se règlent dans {game}', { game: zenName }))]
        : []),
      // Point de vue (bêta) : le cadrage de la borne, le POV fourni avec la table, ou un POV à importer (table-pov.ts).
      ...(fx || fp || otherVpxFor(table.info, otherVpxMenu.list(), table.file)
        ? []
        : [{ label: t('Point de vue'), detail: kept(`pov:${table.file}`, () => tablePov.detail(table)), icon: 'crop' as const, badge: 'beta' as const, door: 'sheet.pov' as const, opens: false as const, run: () => tablePov.open(table) }]),
      ...(host.adjustDisplay && (fx || kept('vpx', () => host.vpxExe())) && !otherVpxFor(table.info, otherVpxMenu.list(), table.file)
        ? [notFx({ label: t('Régler l’affichage en partie'), detail: t('Cadrage, fronton, DMD, topper : sur la table lancée, dans le menu de VPX (en partie : {combo})', { combo: kept('combinaison', () => inGameMenuPhrase(loadCabinet(host.dataDir)?.buttons)) }), icon: 'frame' as const, door: 'sheet.display' as const, run: () => adjustDisplay(table) }, t('Écrans et cadrage : dans le mode borne de {game}', { game: zenName }), t('Écrans et cadrage : dans les préférences de {game} (Vidéo)', { game: zenName }))]
        : []),
      ...(dofReplace ? [{ ...dofReplace, door: 'sheet.manage' as const }] : []),
      ...((): SheetAction[] => {
        const fxDmd = host.pinballFxDmd?.(table, () => openSheet(table));
        return fxDmd ? [{ ...fxDmd, door: 'sheet.manage' as const }] : [];
      })(),
    ];
    const onWheel: SheetAction[] = [
      { label: t('Modifier les informations'), detail: t('Titre, fabricant, année'), icon: 'edit', door: 'sheet.edit', opens: false as const, run: () => openEdit(table) },
      ...(host.menuDmd
        // Le DMD de la roue est celui de Cyber Pinball (titre, records), dessiné pour toute table, VPX ou non :
        // seul le DMD du jeu en partie dépend de l'émulateur. Jamais grisé (avant : « ne donne pas son DMD »).
        ? [{ label: t('DMD sur la roue'), detail: host.menuDmd.detail(table), icon: 'dmd' as const, door: 'sheet.menu-dmd' as const, run: () => host.menuDmd!.open(table, () => openSheet(table)) }]
        : []),
      ...(host.playAndRecord && (fx || kept('vpx', () => host.vpxExe()))
        ? [notFx({ label: t('Jouer et enregistrer'), detail: t('Filmer la partie pour la présentation de la table sur la roue'), icon: 'record' as const, door: 'sheet.record' as const, run: () => recording.setup(table) }, t('Tables VPX seulement pour l’instant'))]
        : []),
      // Table surprise : « Peut sortir / Ne sort jamais », relu sur place ; le mode invité ne change pas les exclusions.
      ...(host.tableSurprise && !guest ? [{ ...host.tableSurprise(table, () => openSheet(table)), door: 'sheet.manage' as const }] : []),
    ];
    const upkeep: SheetAction[] = [
      notFx({ label: t('Diagnostiquer et réparer'), icon: 'pulse', door: 'sheet.doctor', opens: false as const, run: () => openDoctor(table.file) }, t('Rien à diagnostiquer : {game} gère la table', { game: zenName }), t('Le diagnostic lit les tables VPX : une table de {game} n’a ni ROM, ni PuP-Pack, ni script à vérifier', { game: zenName })),
      { label: t('Supprimer la table'), detail: fp ? t('Mise à la corbeille ; l’original n’est pas touché') : fx ? t('Retirée du front-end ; elle reste dans {game}', { game: zenName }) : t('Mise à la corbeille'), tone: 'error', icon: 'trash', door: 'sheet.remove', run: () => go({ kind: 'remove', file: table.file }) },
    ];
    const manage = [...family(t('Contenu de la table'), content), ...family(t('Au lancement'), atLaunch), ...family(t('Sur la roue'), onWheel), ...family(t('Entretien'), upkeep)];
    if (s.manage) {
      // Retour (touche ou bouton) : la fiche, sans plus y revenir depuis les écrans ouverts ensuite.
      const up = () => {
        sheetManage = undefined;
        openSheet(table);
      };
      return {
        heading: t('Gérer la table'),
        icon: 'toolbox',
        subheading: table.title,
        lead: s.flash,
        // Les quatre familles sur deux colonnes, au bureau comme en borne (library.css, .lib-manage).
        variant: 'manage',
        sections: [],
        actions: [...manage, { label: t('Retour à la fiche'), icon: 'back', door: 'sheet.back', run: up }],
        back: up,
      };
    }
    // Ce qui demande un œil (fichiers à vérifier, option du PuP-Pack) se voit dès la fiche.
    const watch = manage.filter((a) => a.tone === 'warning').map((a) => a.label);
    // Côté joueurs (table-social.ts) : « Sur cette table » à la place des fichiers, qui restent dans « Gérer la table… ».
    const social = host.tableSocial && !localPlay() ? kept('joueurs', () => host.tableSocial!(table, () => openSheet(table))) : undefined;
    const launch = (fxGameMode?: PinballFxGameMode) => {
      screen = undefined;
      sheetReturn = undefined;
      sheetManage = undefined;
      host.play(table, fxGameMode);
    };
    const summary = playSummary(table) ?? social?.playDetail;
    const actions: SheetAction[] = [
      ...missing,
      ...(social?.first.map((a): SheetAction => ({ ...a, door: 'sheet.instant' })) ?? []),
      {
        label: t('Jouer'),
        // Ce qui va se lancer ; l'objectif se lit au-dessus, en tête de « Sur cette table ».
        ...(summary ? { detail: summary } : {}),
        icon: 'play',
        door: 'sheet.play',
        run: () => {
          if (!openPinballFxModes(table, launch, (build) => go({ kind: 'pinballFxModes', build, file: table.file }), openSheet)) launch();
        },
        runFromPhone: () => launch(),
      },
      ...playWaysAction(table, () => launch()),
      // Nouvelle version chez VPS (table-updates.ts) : mise en avant, pastille comprise ; « J’ai cette version » est dans son écran.
      ...((): SheetAction[] => {
        const update = guest ? undefined : tableUpdates.forTable(table);
        return update
          ? [{ label: t('Mise à jour disponible'), detail: t('{version} : {reason}', { version: vpsVersionLabel(update.latest), reason: update.reason }), tone: 'info', ...(tableUpdates.isNew(table) && { attention: true }), icon: 'upgrade', door: 'sheet.manage', opens: false as const, run: () => tableUpdatesUi.openFor(table, () => openSheet(table)) }]
          : [];
      })(),
      // Grisé seulement pour un jeu qui ne donne pas ses scores (scores-source.ts) : Future Pinball a les siens.
      ...(host.scores ? [givesScores(table.emulator) ? scoresAction(table) : notFx(scoresAction(table), t('{game} ne donne pas ses scores', { game: zenName }))] : []),
      pagesAction(table),
      // Le favori et les collections personnelles au même endroit ; le favori seul si la borne n'a pas de collections.
      ...(host.tableCollections
        ? [{ ...host.tableCollections(table, () => openSheet(table), host.favorite && (() => favoriteAction(find(table.file) ?? table))), door: 'sheet.collections' as const }]
        : host.favorite ? [favoriteAction(table)] : []),
      {
        label: t('Gérer la table…'),
        detail: watch.length ? t('À vérifier : {what}', { what: formatList(watch) }) : t('Médias, parties du jeu, fichiers, réglages, diagnostic, modifier, supprimer'),
        tone: watch.length ? 'warning' : undefined,
        icon: 'toolbox',
        door: 'sheet.manage',
        run: () => {
          sheetManage = table.file;
          openSheet(table);
        },
      },
      { label: exitLabel, icon: 'back', door: 'sheet.back', run: exit },
    ];

    return {
      heading: table.title,
      favorite: isFavorite(table.info),
      subheading: [table.manufacturer, table.year].filter(Boolean).join(' · ') || undefined,
      lead: s.flash ?? table.version,
      sections: social
        ? [social.section, { title: t('Statistiques'), rows: [...social.stats, ...stats] }]
        : [{ title: t('Statistiques'), rows: stats }, ...(guest ? [] : [{ title: t('Fichiers'), rows: fx ? fxFiles : files }])],
      actions,
      back: exit,
    };
  }

  /** Le détail de « Jouer » : ce qui va se lancer (« Version 1.2 · VPX 10.8.1 · Léger ») ; undefined hors de VPX. */
  function playSummary(table: TableEntry): string | undefined {
    if (table.emulator !== 'vpx') return undefined;
    const other = otherVpxFor(table.info, otherVpxMenu.list(), table.file);
    const trial = host.trialVpx?.();
    const launched = !other && trial ? host.tableVpx?.(table) : undefined;
    const own = launched ? trial?.own : host.vpxVersion?.();
    const engine = launched?.kind === 'trial' ? trialVpxLabel(launched.version ?? trial!.version) : own && ownVpxShortLabel(own);
    const version = table.version?.trim().replace(/^v(?=\d)/i, '');
    const parts = [version && t('Version {version}', { version }), other ? otherVpxLabel(other) : engine, other ? undefined : host.tableQuality?.mode(table)].filter(Boolean);
    return parts.length ? parts.join(' · ') : undefined;
  }

  /**
   * Les façons de jouer autres que « Jouer » : sur cette borne (à plusieurs, une autre version, UnSpike), puis
   * en ligne (ami, partie en direct, défi). `here` rouvre l'écran qui les montre ; `short` : leurs noms courts.
   */
  function playWays(table: TableEntry, here: () => void, launch: () => void): { actions: SheetAction[]; sections: Section[]; short: string[] } {
    const notFx = vpxOnly(table);
    const onCabinet: SheetAction[] = [];
    const short: string[] = [];
    // Jouer à plusieurs sur la même borne, chacun avec son profil (local-players-menu.ts).
    const together = host.playTogether?.(table, here, launch);
    if (together) {
      onCabinet.push(notFx({ ...together, door: 'sheet.friends' }, t('Jouer à plusieurs : tables VPX seulement')));
      short.push(t('à plusieurs'));
    }
    // Plusieurs versions du même jeu dans un dossier : un seul médaillon sur la roue, la version se choisit ici (game-versions-menu.ts).
    const versions = gameVersionsMenu.action(table, here);
    if (versions.length) {
      onCabinet.push(...versions);
      short.push(t('autre version'));
    }
    // VR ou écrans, d'un geste (les réglages des PuP-Packs suivent : mode-config-menu.ts).
    const playMode = table.emulator === 'vpx' ? modeConfigMenuFor(undefined).switchAction(table, here) : [];
    if (playMode.length) {
      onCabinet.push(...playMode);
      short.push(t('VR ou écrans'));
    }
    // Table gérée par UnSpike : la copie qui fait tourner le programme de la machine avec UnSpike (unspike-menu.ts).
    const target = table.emulator === 'vpx' ? spikeOriginal(kept('script', () => cachedScript(table.file, host.dataDir))?.spikeMaps) : undefined;
    if (target) {
      onCabinet.push({ label: t('Jouer avec UnSpike (SPIKE 2)'), detail: spikeCopyOf(table, host.tables(), tablesDir()) ? t('Essai · la copie est dans la roue') : t('Essai · à côté de ta table, qui ne change pas'), icon: 'flipper', door: 'sheet.manage', opens: false as const, run: () => spikeUi.open(table, target, here) });
      short.push('UnSpike');
    }
    // Ami, partie en direct et défi (table-social.ts) ; sans lui, les deux entrées d'avant.
    const online: SheetAction[] = [];
    const social = localPlay() ? undefined : kept('joueurs', () => host.tableSocial?.(table, here));
    const net = social?.ways(here);
    if (net) {
      online.push(...net.actions.map((a) => notFx({ ...a, door: 'sheet.friends' }, t('Parties entre amis : tables VPX seulement'))));
      short.push(...net.short);
    } else {
      if (host.playWithFriend && !localPlay()) {
        online.push(notFx({ ...host.playWithFriend(table, here), door: 'sheet.friends' }, t('Parties entre amis : tables VPX seulement')));
        short.push(t('avec un ami'));
      }
      if (host.instantGame && !localPlay()) {
        online.push(notFx({ ...host.instantGame(table, here), door: 'sheet.instant' }, t('Parties en direct : tables VPX seulement')));
        short.push(t('partie en direct'));
      }
    }
    return {
      actions: [...onCabinet.map((a) => ({ ...a, group: t('Sur cette borne') })), ...online.map((a) => ({ ...a, group: t('En ligne') }))],
      sections: net?.sections ?? [],
      short,
    };
  }

  /**
   * « Autres façons de jouer… » sur la fiche (14/12/2026) : tout ce qui joue autrement que « Jouer », à un
   * appui. Une seule façon : elle se met à la place de l'entrée. Aucune possible (Pinball FX…) : grisée, la raison dite.
   */
  function playWaysAction(table: TableEntry, launch: () => void): SheetAction[] {
    if (host.guest.active) return [];
    const sheet = () => openSheet(table);
    const ways = kept('facons', () => playWays(table, sheet, launch));
    if (ways.actions.length <= 1) return ways.actions.map((a) => ({ ...a, group: undefined }));
    const open = ways.actions.some((a) => a.tone !== 'quiet');
    const names = ways.short.join(', ');
    return [
      {
        label: t('Autres façons de jouer…'),
        detail: open ? names.charAt(0).toLocaleUpperCase() + names.slice(1) : ways.actions[0]!.detail,
        icon: 'gamepad',
        key: 'ways',
        door: 'sheet.friends',
        ...(open ? { opens: false as const, run: () => openPlayWays(table, launch) } : { tone: 'quiet' as const, run: () => undefined }),
      },
    ];
  }

  function openPlayWays(table: TableEntry, launch: () => void): void {
    const back = () => openSheet(table);
    const here = () => openCustom(build, undefined, table.file);
    const build = (): Built => {
      const ways = playWays(table, here, launch);
      return {
        heading: t('Autres façons de jouer'),
        icon: 'gamepad',
        subheading: [table.title, table.manufacturer, table.year].filter(Boolean).join(' · '),
        sections: ways.sections,
        actions: [...ways.actions, { label: t('Retour à la fiche'), icon: 'back', door: 'sheet.back', run: back }],
        back,
      };
    };
    here();
  }

  /**
   * « Jouée avec … » de Gérer la table (autres-vpx-menu.ts) : seulement quand un autre VPX est dans Menu système >
   * Borne > Autres versions de VPX. Sans lui, la question ne se pose pas : rien n'est montré.
   */
  function tableVpxAction(table: TableEntry): SheetAction[] {
    const others = otherVpxMenu.list();
    const trial = host.trialVpx?.();
    if (!others.length && !trial) return [];
    const chosen = otherVpxFor(table.info, others, table.file);
    const choice = shownVpxChoice(table.info, others, table.file);
    const detail = chosen
      ? t('{limits} (Valider : choisir)', { limits: otherVpxLimitsText() })
      : (trial && host.tableVpx?.(table).kind === 'trial') || choice === TRIAL_VPX_CHOICE
        ? t('Préversion de VPX : ses propres réglages (Valider : choisir)')
        : t('Avec toutes les fonctions de Cyber Pinball (Valider : choisir)');
    return [{ label: playedWithText(chosen, trial?.own ?? host.vpxVersion?.(), trial, choice, trial ? host.tableVpx?.(table) : undefined), detail, icon: 'layers', door: 'sheet.vpx', opens: false as const, run: () => openTableVpx(table) }];
  }

  /**
   * « ROM de la table » (rom-table-menu.ts) : pour une table qui nomme sa ROM, dans son dossier à elle (son alias.txt ne
   * vaut que pour lui), et jouée avec Cyber Pinball : un autre VPX passe par VPinMAME, qui ne lit pas cet alias.
   */
  function tableRomAction(table: TableEntry, script: ScriptFacts | undefined): SheetAction[] {
    if (!script?.usesPinmame || !script.roms.length || otherVpxFor(table.info, otherVpxMenu.list(), table.file)) return [];
    const detail = kept('rom-choisie', () => tableRomDetail(tableRomChoice(table.folder, script, layout()?.roms)));
    return [{ label: t('ROM de la table'), detail, icon: 'chip', door: 'sheet.rom', opens: false as const, run: () => openTableRom(table, script) }];
  }

  function openTableRom(table: TableEntry, script: ScriptFacts): void {
    const choice = tableRomChoice(table.folder, script, layout()?.roms);
    const games = new Map((vpsCached()?.games ?? []).flatMap((g) => (g.romFiles ?? []).map((r) => [(r.version ?? '').trim().toLowerCase(), g.name] as const)));
    openTableRomChoice({
      subheading: table.title,
      choice,
      gameOf: (rom) => games.get(rom.toLowerCase()),
      choose: (rom) => {
        applyOps(choice.ops(rom), { trashDir: trashDirFor(layout()!.trash, `ROM ${path.basename(table.folder)}`) }); // i18n-ignore : nom de dossier
        console.log(`Table ${path.basename(table.file)} : ROM ${rom ?? choice.own}${rom ? ` choisie à la place de ${choice.asked}` : ' (celle du script)'}.`); // i18n-ignore : journal
        reloadTables(table.file);
        openSheet(find(table.file) ?? table);
      },
      open: (build, at) => openCustom(build, at),
      back: () => openSheet(table),
    });
  }

  const gameVersionsMenu = createGameVersionsMenu({
    tables: () => host.tables(),
    play: (other) => {
      screen = undefined;
      sheetReturn = undefined;
      sheetManage = undefined;
      host.play(other);
    },
    reload: (file) => reloadTables(file),
    openSheet: (table) => openSheet(table),
    openCustom: (build, at) => openCustom(build, at),
    find: (file) => find(file),
  });

  function openTableVpx(table: TableEntry): void {
    const others = otherVpxMenu.list();
    const trial = host.trialVpx?.();
    const current = trial ? shownVpxChoice(table.info, others, table.file) : otherVpxFor(table.info, others, table.file)?.id;
    const choose = (id: string | undefined) => {
      const infoFile = infoFileFor(table, tablesDir());
      writeFileAtomic(infoFile, JSON.stringify(withVpxChoice(readInfo(infoFile), id, vpxSharedInfo(table.file)), null, 2) + '\n');
      console.log(`Table ${path.basename(table.file)} : jouée avec ${id === TRIAL_VPX_CHOICE ? 'le VPX d\'essai' : id === OWN_VPX_CHOICE ? 'le VPX de Cyber Pinball (choisi)' : id ? otherVpxLabel(others.find((v) => v.id === id)!) : trial ? 'le VPX du mode de la borne' : 'le VPX de Cyber Pinball'}.`); // i18n-ignore : journal
      reloadTables(table.file);
      openSheet(find(table.file) ?? table);
    };
    const back = () => openSheet(table);
    const ownVersion = trial?.own ?? host.vpxVersion?.();
    // Table UnSpike que le VPX d'essai ne démarre pas (vpxStartsUnspike) : l'essai ne se choisit pas, l'écran dit pourquoi.
    const confirmTrial = trial && host.tableUnspike?.(table) && !vpxStartsUnspike(trial.version)
      ? () => openCustom(() => buildTrialUnspikeWarning({ subheading: table.title, ownVersion, trialVersion: trial.version, choose, back: () => openTableVpx(table) }), 0)
      : undefined;
    openCustom(() => buildVpxChoice({ subheading: table.title, planned: false, others, current, ownVersion, ...(trial && { trial }), ...(confirmTrial && { confirmTrial }), choose, back }), vpxChoiceCursor(others, current, trial));
  }

  /** « Ajouter aux favoris » : la table entre dans la collection Favoris (MagnaSave, sur la roue) ; le choix reste sur l'entrée. */
  /** « Va avec » : les créations du Catalogue des créateurs faites pour cette table, la même version d'abord (creator-fit-menu.ts). Rien sans index ni création. */
  function creationsAction(table: TableEntry): SheetAction[] {
    if (!creations) return [];
    const subject = creations.subjectOfEntry(table);
    const n = creations.count(subject);
    if (!n) return [];
    return [{ label: t('Va avec cette table'), detail: tn(n, '{n} création du Catalogue : fronton, PuP-Pack, couleurs, sons…', '{n} créations du Catalogue : fronton, PuP-Pack, couleurs, sons…'), icon: 'star', door: 'sheet.parts', run: () => creations!.openAll(subject, undefined, () => openSheet(table), creations!.installedOf(table)) }];
  }

  function favoriteAction(table: TableEntry): SheetAction {
    const on = isFavorite(table.info);
    return {
      label: on ? t('Retirer des favoris') : t('Ajouter aux favoris'),
      detail: on ? t('Elle quitte la collection Favoris') : hasZoneMagna(host.zoneKeys?.()) ? t('Elle rejoint la collection Favoris : MagnaSave sur la roue') : t('Elle rejoint la collection Favoris'),
      icon: 'star',
      key: 'favorite',
      door: 'sheet.favorite',
      run: () => {
        host.favorite!(table, !on);
        host.broadcast();
      },
    };
  }

  // ---------- Tableau des scores ----------

  /**
   * « Tableau des scores » : le record de la table et les parties du jour, puis l'écran des scores,
   * ouvert sur le dernier choix du joueur, sinon sur le classement mondial de la semaine (scores-choice.ts).
   */
  function scoresAction(table: TableEntry): SheetAction {
    return {
      label: t('Tableau des scores'),
      detail: kept('scores', () => scoresSummary(host.scores!(table, 'all'), host.scores!(table, 'today'))),
      icon: 'trophy',
      door: 'sheet.scores',
      run: () => {
        const choice = openingScoresChoice(readScoresChoice(playerDir()), () => host.rankings?.(table, 'world', 'week'));
        // En jeu local, seulement les scores de cette borne.
        go({ kind: 'scores', file: table.file, ...choice, ...(localPlay() ? { scope: 'cabinet' as const } : {}) }, SCORES_BACK);
      },
    };
  }

  /** Un onglet changé au tableau des scores : gardé pour la prochaine ouverture, sur toutes les tables. */
  function keepScoresChoice(s: Pick<ScoresScreen, 'scope' | 'period'>): void {
    writeScoresChoice(playerDir(), { scope: s.scope, period: s.period });
  }

  /**
   * Une portée (cette borne, amis, pays, monde) et une période à la fois ; les onglets se cliquent,
   * les flippers changent de période, les MagnaSave de portée. Actions : les quatre périodes, les
   * quatre portées, le retour (où se pose le curseur), puis « Masquer un score… » en réseau.
   */
  function buildScores(s: ScoresScreen): Built {
    const table = find(s.file);
    const back = s.back ?? (() => (table ? openSheet(table) : leave()));
    if (!table || !host.scores) return { heading: t('Table introuvable'), sections: [], actions: [{ label: t('Retour au front-end'), door: 'sheet.back', run: leave }], back };
    // Un onglet cliqué : le curseur revient sur « Retour à la fiche », le seul choix en vert.
    const show = (change: Partial<Pick<ScoresScreen, 'period' | 'scope'>>) => {
      keepScoresChoice({ scope: s.scope, period: s.period, ...change });
      go({ kind: 'scores', file: s.file, period: s.period, scope: s.scope, ...(s.back ? { back: s.back } : {}), ...change }, SCORES_BACK);
    };
    // En jeu local, les classements en ligne n'existent plus : la portée de la borne seule, sans onglets de portée.
    const local = localPlay();
    const scope = local ? 'cabinet' : s.scope;
    const network = scope !== 'cabinet';
    const view = (period: ScorePeriod): RankingView =>
      host.rankings ? host.rankings(table, scope as Exclude<RankingScope, 'cabinet'>, period) : { lines: [], players: 0, unavailable: t('Réseau des bornes absent') };
    const family = familyNow(host.family);
    const scoreboard = network
      ? rankingScoreboardView(view, scope as Exclude<RankingScope, 'cabinet'>, s.period, undefined, Boolean(family))
      : family
        ? familyScoreboardView((period) => kept(`family:${period}`, () => family.scores(table, period)), family.active(), s.period)
        : scoreboardView((period) => kept(`scores:${period}`, () => host.scores!(table, period)), s.period);
    const lines = network ? view(s.period).lines.filter((l) => !l.mine) : [];
    return {
      heading: t('Tableau des scores'),
      icon: 'trophy',
      subheading: table.title,
      sections: [],
      scoreboard,
      // Les onglets d'abord (rendus dans le tableau), dans l'ordre de lecture : les portées au-dessus,
      // puis les périodes ; puis le retour, seul dans la colonne des actions.
      actions: [
        ...RANKING_SCOPES.filter(() => !local).map((sc) => ({ label: t('Onglet {period}', { period: scopeTabLabel(sc, Boolean(family)) }), key: `scope-${sc}`, door: 'sheet.scores' as const, opens: false as const, run: () => show({ scope: sc }) })),
        ...SCORE_PERIODS.map((period) => ({ label: t('Onglet {period}', { period: periodLabel(period) }), key: `period-${period}`, door: 'sheet.scores' as const, opens: false as const, run: () => show({ period }) })),
        { label: s.back ? t('Retour aux classements') : t('Retour à la fiche'), icon: 'back' as const, key: 'back', door: 'sheet.back' as const, run: back },
        // Masquer un score aberrant : sur cette borne seulement ; fermé à l'invité (porte de « Gérer la table »).
        ...(lines.length && host.hideScore
          ? [{ label: t('Masquer un score…'), detail: t('Un score douteux, ou tous ceux d’un joueur, sur cette borne'), icon: 'eye' as const, key: 'hide', door: 'sheet.manage' as const, opens: false as const, run: () => openHideScore(table, s, lines) }]
          : []),
      ],
      back,
      hint: local
        ? t('Flippers : période précédente ou suivante · Retour : à la fiche · souris')
        : s.back ? t('Flippers : période précédente ou suivante · Valider ou MagnaSave : portée suivante · Retour : aux classements · souris') : t('Flippers : période précédente ou suivante · Valider ou MagnaSave : portée suivante · Retour : à la fiche · souris'),
      keys: (input) => {
        const KEYS = host.keys();
        // Valider ou MagnaSave : la portée suivante (la gauche, première touche relevée : la précédente) ;
        // Retour revient. Valider seul suffit : une borne dont les MagnaSave valident et reviennent dans
        // l'OS (étape « Boutons de l'interface ») n'avait aucun moyen de changer de portée (18/11/2026).
        const magna = host.zoneKeys?.() ?? [];
        const start = KEYS.confirm.includes(input.code);
        if (!local && (start || magna.includes(input.code))) {
          const at = RANKING_SCOPES.indexOf(s.scope);
          const dir = !start && magna.length > 1 && magna.indexOf(input.code) === 0 ? -1 : 1;
          s.scope = RANKING_SCOPES[(at + dir + RANKING_SCOPES.length) % RANKING_SCOPES.length]!;
          keepScoresChoice(s);
          return true;
        }
        const step = KEYS.previous.includes(input.code) ? -1 : KEYS.next.includes(input.code) ? 1 : 0;
        if (!step) return false;
        const at = SCORE_PERIODS.indexOf(s.period);
        s.period = SCORE_PERIODS[(at + step + SCORE_PERIODS.length) % SCORE_PERIODS.length]!;
        keepScoresChoice(s);
        return true;
      },
    };
  }

  /** « Masquer un score… » : les lignes du classement ; une ligne choisie, masquer ce score ou tous ceux du joueur. */
  function openHideScore(table: TableEntry, s: ScoresScreen, lines: RankingLine[]): void {
    const backToScores = () => go({ kind: 'scores', file: table.file, period: s.period, scope: s.scope, ...(s.back ? { back: s.back } : {}) }, SCORES_BACK);
    openCustom(
      () => ({
        heading: t('Masquer un score'),
        icon: 'eye',
        subheading: table.title,
        lead: t('Sur cette borne seulement : les autres bornes gardent leurs classements.'),
        sections: [
          {
            title: t('Choisir le score'),
            rows: lines.map((l, i) => {
              const flag = playerFlag(l.country, language() === 'en' ? 'en-GB' : 'fr-FR');
              return { text: t('{rank}. {name} {score}', { rank: l.rank, name: l.name, score: formatNumber(l.score) }), detail: [l.country ? flag.name : undefined, formatDateTime(l.at)].filter(Boolean).join(' · '), flag, action: i, pick: true };
            }),
          },
        ],
        actions: [
          ...lines.map((l) => ({ label: l.name, key: `line-${l.id}`, door: 'sheet.manage' as const, opens: false as const, run: () => openHideChoice(table, l, backToScores) })),
          { label: t('Retour au tableau des scores'), icon: 'back' as const, key: 'back', door: 'sheet.back' as const, run: backToScores },
        ],
        back: backToScores,
      }),
      0,
      table.file,
    );
  }

  function openHideChoice(table: TableEntry, line: RankingLine, done: () => void): void {
    openCustom(
      () => ({
        heading: t('Masquer un score'),
        icon: 'eye',
        subheading: t('{name} · {score}', { name: line.name, score: formatNumber(line.score) }),
        sections: [],
        actions: [
          { label: t('Masquer ce score'), detail: t('Les autres scores de {name} restent', { name: line.name }), icon: 'eye' as const, key: 'one', door: 'sheet.manage' as const, run: () => (host.hideScore!(line.id), done()) },
          { label: t('Masquer tous les scores de {name}', { name: line.name }), detail: t('Sur toutes les tables, sur cette borne'), icon: 'close' as const, key: 'all', door: 'sheet.manage' as const, run: () => (host.hidePlayer!(line.key), done()) },
          { label: t('Annuler'), icon: 'back' as const, key: 'back', door: 'sheet.back' as const, run: done },
        ],
        back: done,
      }),
      0,
      table.file,
    );
  }

  // ---------- Prospectus, règles et crédits, page par page ----------

  // Lues à l'ouverture de l'écran (fiche, livret), gardées pour les touches qui suivent (kept).
  const pagesOf = (table: TableEntry, type: SheetPageType) => kept(`pages:${type}:${table.file}`, () => sheetPages(table, host.root, host.dataDir, type));

  /** Pages des règles : cartes, textes et vidéo trouvés, puis les commandes de la partie. */
  function helpPages(table: TableEntry): HelpPage[] {
    // Lues à l'ouverture du livret, gardées pour les pages qu'on tourne ; les règles trouvées le relisent (changed).
    return kept(`rules:${table.file}`, () => {
      const own = pagesOf(table, 'GameHelp');
      tableRules.ensure(table, own.length > 0);
      const cabinet = loadCabinet(host.dataDir);
      return tableRules.pages(table, own, gameKeys(cabinet?.buttons, cabinet?.tilt, spikeActionOf(table, cabinet?.buttons)));
    });
  }

  /**
   * Les règles pendant la partie (in-game-rules.ts) : les pages du livret, sans la vidéo ni les
   * commandes. L'appel lance leur recherche, faite seulement à la demande : lire un gros .vpx en
   * jouant ferait saccader la table.
   */
  function gameRules(table: TableEntry): { pages: HelpPage[]; searching: boolean } {
    const own = sheetPages(table, host.root, host.dataDir, 'GameHelp');
    tableRules.ensure(table, own.length > 0);
    return { pages: inGameRulesPages(tableRules.pages(table, own, [])), searching: tableRules.searching(table) };
  }

  /**
   * « Prospectus, règles et crédits » : un seul livret, le prospectus, les règles, puis les crédits. Le
   * prospectus a au moins une page (son repli : la fiche générée) ; les règles finissent toujours par les
   * commandes. Ouvrir la fiche lance la recherche des règles (table-rules.ts).
   */
  function pagesAction(table: TableEntry): SheetAction {
    // La recherche des règles part à l'ouverture de la fiche ; elle relit l'écran quand elle aboutit (changed).
    const parts = kept(`livret:${table.file}`, () => {
      const own = pagesOf(table, 'GameHelp').length;
      tableRules.ensure(table, own > 0);
      return SHEET_PAGE_TYPES.map((type) => {
        const n = pagesOf(table, type).length;
        const what = type === 'GameHelp' ? tableRules.summary(table, own) : n ? tn(n, '{n} page', '{n} pages') : t('fiche générée');
        return t('{label} : {what}', { label: mediaTypeInfo(type).label, what });
      });
    });
    return {
      label: t('Prospectus, règles et crédits'),
      door: 'sheet.read',
      icon: 'rules',
      detail: parts.join(' · '),
      run: () => go({ kind: 'pages', file: table.file, type: SHEET_PAGE_TYPES[0], index: 0 }),
    };
  }

  /** Pages du livret, partie par partie (au moins une chacune) : [prospectus, règles]. */
  const bookletCounts = (table: TableEntry) => SHEET_PAGE_TYPES.map((type) => (type === 'GameHelp' ? helpPages(table).length : Math.max(1, pagesOf(table, type).length)));

  /** Tourne le livret de `step` pages, d'une partie à l'autre ; au bout, il repart de l'autre. */
  function turnBooklet(s: PagesScreen, counts: number[], step: number): void {
    const total = counts.reduce((a, b) => a + b, 0);
    const at = SHEET_PAGE_TYPES.indexOf(s.type);
    let flat = (counts.slice(0, at).reduce((a, b) => a + b, 0) + s.index + step + total) % total;
    for (const [i, type] of SHEET_PAGE_TYPES.entries()) {
      if (flat < counts[i]!) {
        s.type = type;
        s.index = flat;
        return;
      }
      flat -= counts[i]!;
    }
  }

  /** Dernière page des règles (celle des commandes) : la suivante est celle des crédits. */
  const bookletEnd = (s: PagesScreen, counts: number[]) => s.type === SHEET_PAGE_TYPES.at(-1) && s.index >= counts.at(-1)! - 1;

  /** Les crédits (credits-menu.ts), dernière page du livret : leur retour mène à la fiche, comme celui du livret. */
  function openBookletCredits(table: TableEntry): void {
    backTrail.follow();
    credits.open(table);
  }

  /** Tourne une page : après la dernière des règles, ou avant la première du prospectus, les crédits. */
  function turnPage(s: PagesScreen, table: TableEntry | undefined, counts: number[], step: 1 | -1): void {
    const first = s.type === SHEET_PAGE_TYPES[0] && s.index === 0;
    if (table && (step > 0 ? bookletEnd(s, counts) : first)) openBookletCredits(table);
    else turnBooklet(s, counts, step);
  }

  /** La demande de fiche proposée sur la page montrée, s'il y en a une. */
  function askedSheet(s: PagesScreen, table: TableEntry) {
    return s.type === 'GameHelp' && helpPages(table)[s.index]?.kind === 'request' ? tableRules.request(table) : undefined;
  }

  /** La fiche publiée que la page montrée est en train de lire, si elle peut être signalée ou complétée. */
  function remarkableSheet(s: PagesScreen, table: TableEntry) {
    const page = s.type === 'GameHelp' ? helpPages(table)[s.index] : undefined;
    const target = page?.kind === 'text' && page.title === t('Fiche de règles') && host.sheetRemarks ? tableRules.remarkTarget(table) : undefined;
    return target && !host.sheetRemarks!.sent(target) ? target : undefined;
  }

  /** Signaler une erreur ou compléter la fiche : le texte du joueur, puis ce qui part, puis l'envoi. Rien d'autre que ce texte ne part. */
  function openSheetRemark(s: PagesScreen, table: TableEntry, target: { vps: string; lang: Language; rev: number }, kind: SheetRemarkKind): void {
    const back = () => go(s);
    const heading = kind === 'erreur' ? t('Signaler une erreur dans la fiche') : t('Compléter la fiche');
    openPrompt(heading, t('Ta remarque'), '', (value) => {
      const remark = value === undefined ? undefined : buildSheetRemark({ ...target, kind, text: value });
      if (!remark) return back();
      const send = async () => {
        const result = await host.sheetRemarks!.send(remark);
        changed();
        go({
          kind: 'notice',
          heading: result === 'sent' ? t('Remarque envoyée') : t('Envoi impossible'),
          lines: [result === 'sent' ? t('Merci : la fiche sera relue avec ta remarque.') : sheetSendProblem(result)],
          then: back,
        });
      };
      openCustom(
        () => ({
          heading,
          subheading: table.title,
          lead: t('Pour l’envoyer : choisis « Envoyer la remarque » aux flippers, puis Valider.'),
          sections: [
            {
              title: t('Ce qui part'),
              rows: [
                { text: t('Ta remarque'), detail: remark.text },
                { text: t('La fiche'), detail: t('Le jeu, la langue et la version que tu lis') },
                { text: t('Rien sur toi'), detail: t('Ni pseudo, ni adresse, ni image, ni fichier de table'), tone: 'ok' as const },
              ],
            },
          ],
          actions: [
            { label: t('Envoyer la remarque'), sends: true as const, run: send },
            { label: t('Retour'), run: back },
          ],
          back,
        }),
        0,
        table.file,
      );
    }, t('Dis ce qui est faux ou ce qui manque dans la fiche, en quelques phrases.'));
  }

  /** Ce qui partira, avant de l'envoyer : le bouton d'envoi n'est pas sous le curseur à l'arrivée. */
  function openSheetRequest(s: PagesScreen, table: TableEntry, request: SheetRequest): void {
    const back = () => go(s);
    const send = async () => {
      const result = await host.sheetRequests!.send(request);
      changed();
      go({
        kind: 'notice',
        heading: result === 'sent' ? t('Demande envoyée') : t('Envoi impossible'),
        lines: [result === 'sent' ? t('La fiche apparaîtra dans ce livret une fois écrite.') : sheetSendProblem(result)],
        then: back,
      });
    };
    openCustom(
      () => ({
        heading: t('Demander la fiche dans ta langue'),
        subheading: request.name,
        lead: t('Pour l’envoyer : choisis « Envoyer la demande » aux flippers, puis Valider.'),
        sections: [
          {
            title: t('Ce qui part'),
            rows: [
              { text: t('Le jeu'), detail: t('Son nom et la version de ta table') },
              { text: t('Les règles de la table'), detail: request.text ? t('Le texte que son auteur y a rangé') : t('Aucun texte dans la table') },
              { text: t('Le plateau'), detail: tn(request.items.length, 'Le nom et la place de {n} élément', 'Le nom et la place de {n} éléments') },
              { text: t('Rien sur toi'), detail: t('Ni pseudo, ni adresse, ni image, ni fichier de table'), tone: 'ok' as const },
            ],
          },
        ],
        actions: [
          { label: t('Envoyer la demande'), sends: true as const, run: send },
          { label: t('Retour'), run: back },
        ],
        back,
      }),
      0,
      table.file,
    );
  }

  function buildPages(s: PagesScreen): Built {
    const table = find(s.file);
    const back = () => (table ? openSheet(table) : leave());
    if (!table) return { heading: t('Table introuvable'), sections: [], actions: [{ label: t('Retour au front-end'), door: 'sheet.back', run: leave }], back };
    const counts = bookletCounts(table);
    const count = counts[SHEET_PAGE_TYPES.indexOf(s.type)]!;
    s.index = Math.min(s.index, count - 1);
    const turn = (step: 1 | -1) => {
      turnPage(s, table, counts, step);
      host.broadcast();
    };
    // À la souris : sauter au prospectus ou aux règles.
    const jump = (type: SheetPageType) => {
      s.type = type;
      s.index = 0;
      host.broadcast();
    };
    const label = mediaTypeInfo(s.type).label;
    const asked = askedSheet(s, table);
    const remarkable = remarkableSheet(s, table);
    return {
      heading: table.title,
      subheading: count > 1 ? t('{label} · page {page} sur {count}', { label, page: s.index + 1, count }) : label,
      sections: [],
      // Lire, page par page : ouvert à l'invité comme la fiche.
      actions: [
        ...(asked ? [{ label: t('Demander la fiche dans ta langue'), key: 'sheet:request', sends: true as const, opens: false as const, run: () => openSheetRequest(s, table, asked) }] : []),
        ...(remarkable
          ? [
              { label: t('Signaler une erreur dans la fiche'), key: 'sheet:remark', sends: true as const, opens: false as const, run: () => openSheetRemark(s, table, remarkable, 'erreur') },
              { label: t('Compléter la fiche'), key: 'sheet:complete', sends: true as const, opens: false as const, run: () => openSheetRemark(s, table, remarkable, 'complement') },
            ]
          : []),
        { label: t('‹ Page précédente'), door: 'sheet.read' as const, run: () => turn(-1) },
        { label: t('Page suivante ›'), door: 'sheet.read' as const, run: () => turn(1) },
        ...SHEET_PAGE_TYPES.filter((type) => type !== s.type).map((type) => ({ label: mediaTypeInfo(type).label, door: 'sheet.read' as const, run: () => jump(type) })),
        // Les commandes, dernière page des règles, sans tourner toutes les pages d'une feuille.
        ...(bookletEnd(s, counts)
          ? []
          : [{ label: t('Commandes de la partie'), door: 'sheet.read' as const, run: () => ((s.type = 'GameHelp'), (s.index = counts.at(-1)! - 1), host.broadcast()) }]),
        { label: t('Crédits'), door: 'sheet.credits', opens: false as const, run: () => openBookletCredits(table) },
        { label: t('Retour à la fiche'), door: 'sheet.read', run: back },
      ],
      back,
    };
  }

  /** Flippers : page précédente ou suivante, du prospectus aux crédits ; Valider : page suivante (sur la page qui la propose : demander la fiche) ; Retour : la fiche. */
  function pagesKey(s: PagesScreen, input: Input): boolean {
    const KEYS = host.keys();
    const is = (group: string[]) => group.includes(input.code);
    const table = find(s.file);
    const counts = table ? bookletCounts(table) : SHEET_PAGE_TYPES.map(() => 1);
    const ask = sheetAskKey(input.code, KEYS, host.zoneKeys?.() ?? []) ? build().actions.find((a) => a.key === 'sheet:request') : undefined;
    if (ask) {
      // Un Valider tenu ne repasse pas de la page à « Ce qui part » et retour.
      if (!input.isAutoRepeat) void ask.run();
    } else if (is(KEYS.previous) || is(KEYS.next) || is(KEYS.confirm)) {
      // Un Valider tenu ne traverse pas les crédits jusqu'à ouvrir leur première ligne.
      if (is(KEYS.confirm) && input.isAutoRepeat && bookletEnd(s, counts)) return true;
      turnPage(s, table, counts, is(KEYS.previous) ? -1 : 1);
    } else if (is(KEYS.exit)) build().back();
    else return false;
    host.broadcast();
    return true;
  }

  /** Ce que dessine le rendu : la page du prospectus (ou la fiche générée), ou celle des règles. */
  function pagesView(s: PagesScreen) {
    const table = find(s.file);
    if (!table) return undefined;
    const authors = table.info.Info?.Authors?.filter((a) => typeof a === 'string' && a.trim());
    const help = s.type === 'GameHelp' ? helpPages(table) : undefined;
    const pages = help ? [] : pagesOf(table, s.type);
    return {
      type: s.type,
      index: s.index,
      count: help ? help.length : Math.max(1, pages.length),
      page: pages[s.index],
      help: help?.[Math.min(s.index, help.length - 1)],
      fallback: help || pages.length ? undefined : ('info-sheet' as const),
      card: {
        title: table.title,
        manufacturer: table.manufacturer,
        year: table.year,
        authors: authors?.length ? authors.join(', ') : undefined,
        description: typeof table.info.Info?.Description === 'string' ? table.info.Info.Description : undefined,
        version: table.version,
      },
    };
  }

  /** « Médias : 4 sur 11 fournis par le jeu ; replis pour les autres » */
  function mediaRow(table: TableEntry): Row {
    const own = kept(`own-medias:${table.file}`, () => (layout() ? MANAGED_MEDIA_TYPES.filter((type) => ownMediaPages(table, host.root!, type).length).length : 0));
    return {
      text: t('Médias'),
      detail: own ? t('{own} sur {count} fournis par le jeu ; affichage par défaut pour les autres', { own, count: MANAGED_MEDIA_TYPES.length }) : t('aucun : le front-end montre son affichage par défaut'),
      tone: own ? 'ok' : 'quiet',
    };
  }

  // ---------- Options des PuP-Packs ----------

  /**
   * PuP-Packs de la table qui ont des options, lus une fois par écran (l'analyse d'un pack
   * parcourt ses dossiers) : la fiche montre l'option appliquée, signale celle qui
   * conviendrait mieux à la borne, et ouvre l'écran des options.
   */
  function pupPacksOf(table: TableEntry, s: { pup?: TablePupPack[] }): TablePupPack[] {
    s.pup ??= tablePupPacks(table, pupCabinet(loadCabinet(host.dataDir)));
    return s.pup;
  }

  /** Où dessinent les packs actifs de la table (« le DMD »…), et ce que le DMD réel n'en montre pas ; vide si le pack ne le dit pas. */
  function pupPlacesText(table: TableEntry, packs: readonly string[]): string | undefined {
    if (!packs.length || samePath(table.folder, tablesDir())) return undefined;
    return kept(`pup-places:${table.file}`, () => {
      const devices = usbDevices();
      const hardwareDmd = devices ? hardwareDmdFacts(devices, loadCabinet(host.dataDir)?.hardwareDmd).devices.length > 0 : false;
      const plan = devices ? pupDmdPlan(devices, loadCabinet(host.dataDir)?.hardwareDmd, dmdServerForVpx()) : undefined;
      return pupPlacesFor(pupVideosDir(table.folder), packs, hardwareDmd, Boolean(plan?.active));
    });
  }

  /** Ce que le script d'une table Future Pinball demande comme PuP-Pack, mis en face de ce qui est rangé (fp-pupack.ts) ; lu à l'ouverture de l'écran. */
  function fpPackView(table: TableEntry): { state: FpPackState; text: string; tone: 'ok' | 'warning' | 'quiet' } {
    return kept(`fp-pack:${table.file}`, () => {
      const state = fpPackState(table.folder, readFpPackFacts(table.file), { pupVideos: pinupPupVideos() });
      return { state, ...fpPackText(state) };
    });
  }

  function pupAction(table: TableEntry, s: { pup?: TablePupPack[] }): SheetAction[] {
    // Table de Future Pinball : le pack que son script réclame, et où il en est ; rien quand elle n'en lance aucun.
    if (table.emulator === 'futurepinball') {
      const view = fpPackView(table);
      if (view.state.kind === 'none' || view.state.kind === 'unknown' || view.state.kind === 'unnamed') return [];
      return [{ label: 'PuP-Pack', icon: 'pup', detail: view.text, tone: view.tone === 'ok' ? undefined : view.tone, door: 'sheet.pup', opens: false as const, run: () => gameParts.openPart(table, 'pup') }]; // i18n-ignore : nom propre
    }
    // PuP-Pack désactivé : la fiche le dit, Valider ouvre sa partie pour le réactiver.
    if (!samePath(table.folder, tablesDir()) && pupSwitchView(table).off) {
      return [
        {
          label: 'PuP-Pack', // i18n-ignore : nom propre
          icon: 'pup',
          detail: t('désactivé : la table se joue sans ses vidéos · Valider pour le réactiver'),
          tone: 'quiet',
          door: 'sheet.pup',
          opens: false as const, run: () => gameParts.openPart(table, 'pup'),
        },
      ];
    }
    const packs = pupPacksOf(table, s);
    if (!packs.length) {
      // Pack sans options : la fiche le montre quand même (on le cherchait là, Indiana Jones,
      // 13/11/2026) ; Valider ouvre sa partie, où il se désactive.
      const active = samePath(table.folder, tablesDir()) ? [] : pupSwitchView(table).sw.active;
      if (!active.length) return [];
      return [
        {
          label: 'PuP-Pack', // i18n-ignore : nom propre
          icon: 'pup',
          detail: [t('actif : {packs} · sans options à choisir', { packs: active.join(', ') }), pupPlacesText(table, active)].filter(Boolean).join(' · '),
          door: 'sheet.pup',
          opens: false as const, run: () => gameParts.openPart(table, 'pup'),
        },
      ];
    }
    const unsuited = packs.some((p) => p.recommended && p.applied !== p.recommended && p.memory?.chosen !== 'user');
    const applied = packs.map((p) => p.applied?.label ?? t('aucune option appliquée')).join(' · ');
    return [
      {
        label: 'PuP-Pack', // i18n-ignore : nom propre
        icon: 'pup',
        detail: [unsuited ? t('{applied} · une autre option convient mieux à la borne', { applied }) : applied, pupPlacesText(table, packs.map((p) => p.pack))].filter(Boolean).join(' · '),
        tone: unsuited ? 'warning' : undefined,
        door: 'sheet.pup',
        run: () => go({ kind: 'pupOptions', file: table.file }),
      },
    ];
  }

  function buildPupOptions(s: Extract<Screen, { kind: 'pupOptions' }>): Built {
    const table = find(s.file);
    const back = () => (table ? openSheet(table) : leave());
    if (!table) return { heading: t('Table introuvable'), sections: [], actions: [{ label: t('Retour au front-end'), run: leave }], back: leave };
    const packs = pupPacksOf(table, s);
    const cabinet = pupCabinet(loadCabinet(host.dataDir));
    const sections: Section[] = packs.map((p) => ({
      title: packs.length > 1 ? p.pack : t('Options du pack {pack}', { pack: p.pack }),
      rows: [
        {
          text: t('Appliquée'),
          detail: !p.applied
            ? t('aucune : les fichiers de la racine ne sont ceux d’aucune option')
            : p.incomplete
              ? t('{option}, en partie seulement ({differences})', { option: p.applied.label, differences: p.incomplete.join(', ') })
              : p.applied.label,
          tone: !p.applied || p.incomplete ? ('warning' as const) : undefined,
        },
        // Options aux fichiers identiques : rien sur le disque ne dit laquelle est en place.
        ...(p.twins.length
          ? [{ text: t('Mêmes fichiers'), detail: t('{list} : rien ne la distingue de l’appliquée', { list: p.twins.map((v) => `« ${v.label} »`).join(', ') }), tone: 'info' as const }]
          : []),
        {
          text: t('Pour cette borne'),
          detail: !cabinet
            ? t('borne pas encore configurée')
            : p.recommended
              ? t('{option} ({cabinet})', { option: p.recommended.label, cabinet: describePupCabinet(cabinet) })
              : p.candidates
                ? t('pas de choix net entre « {first} » et « {second} » ({cabinet}) : à essayer', { first: p.candidates[0].label, second: p.candidates[1].label, cabinet: describePupCabinet(cabinet) })
                : t('pas de choix net : à essayer'),
          // Vert seulement si l'option conseillée est en place ; sans choix net, une information.
          tone: !cabinet ? undefined : !p.recommended ? 'info' : p.recommended !== p.applied ? 'warning' : 'ok',
        },
      ],
    }));
    // Un réglage par mode de jeu (VR, écrans) : l'option retenue pour chacun, et la reprise de copies déjà séparées à la main.
    const modes = modeConfigMenuFor(s);
    sections.push(...modes.sections(packs));
    const actions: Action[] = packs.flatMap((p) =>
      p.variants.map((v) => {
        const state = v === p.applied ? (p.incomplete ? t('appliquée en partie') : t('appliquée')) : p.twins.includes(v) ? t('mêmes fichiers que l’appliquée') : undefined;
        const advice = v === p.recommended ? t('conseillée pour la borne') : undefined;
        return {
          label: packs.length > 1 ? `${p.pack} : ${v.label}` : v.label,
          detail: [traitsLabel(v), state, advice].filter(Boolean).join(' · '),
          tone: v === p.applied && !p.incomplete ? ('ok' as const) : undefined,
          run: () => void applyPupOption(s, table, p, v),
        };
      }),
    );
    actions.push(...modes.actions(table, packs, () => go({ kind: 'pupOptions', file: table.file, flash: s.flash })));
    actions.push(
      {
        label: t('Jouer'),
        detail: t('Voir l’option appliquée sur la borne'),
        run: () => {
          screen = undefined;
          sheetReturn = undefined;
          host.play(table);
        },
      },
      { label: t('Désactiver le PuP-Pack'), detail: t('Dans « Parties du jeu » : la table se joue sans ses vidéos, réactivable à tout moment'), opens: false as const, run: () => gameParts.openPart(table, 'pup') },
      { label: t('Retour à la fiche'), run: back },
    );
    return {
      heading: 'PuP-Pack', // i18n-ignore : nom propre
      subheading: table.title,
      lead: s.flash ?? t('Chaque option est une disposition des écrans prévue par l’auteur du pack. Valider l’applique ; elle sert dès la prochaine partie.'),
      sections,
      actions,
      back,
    };
  }

  /**
   * Applique une option : ses fichiers recopiés (les remplacés et ceux que son .bat supprime
   * partent à la corbeille, d'où l'on revient à l'état d'avant), le choix retenu dans le .info,
   * marqué comme choisi ici (le médecin ne le remet plus en cause). La réussite n'est
   * annoncée qu'après relecture du pack : l'option doit être reconnue en place (appliedOption),
   * sinon le message dit ce qui manque.
   */
  function applyPupOption(s: Extract<Screen, { kind: 'pupOptions' }>, table: TableEntry, pack: TablePupPack, variant: PupVariant): boolean {
    if (variant === pack.applied && !pack.incomplete && pack.memory?.chosen === 'user') {
      s.flash = t('« {option} » est déjà appliquée.', { option: variant.label });
      host.broadcast();
      return true;
    }
    // Un fichier de l'option manque : rien n'est touché, plutôt qu'un pack à moitié changé.
    const missing = missingSources(pack.root, variant);
    if (missing.length) {
      s.flash = t('« {option} » non appliquée, rien n’a changé : {files} introuvable dans le pack.', { option: variant.label, files: formatList(missing.slice(0, 3), 'and') });
      s.pup = undefined;
      host.broadcast();
      return false;
    }
    const trashDir = trashDirFor(layout()!.trash, `PuP-Pack ${path.basename(table.folder)}`); // i18n-ignore : nom de dossier
    let applied = false;
    try {
      applyOps(pupOptionOps(table, pack.root, pack.pack, variant, { ...(pack.memory ?? {}), chosen: 'user' }), { trashDir });
      const check = checkAppliedOption(pack.root, variant.label);
      applied = check.ok;
      const done = t('« {option} » appliquée : elle sert dès la prochaine partie. « Jouer » pour la voir.', { option: variant.label });
      s.flash = !check.ok
        ? t('« {option} » n’est pas en place après la copie : {reason}.', { option: variant.label, reason: check.reasons.join(', ') })
        : fs.existsSync(trashDir)
          ? t('{message} L’état d’avant est dans la corbeille de Cyber Pinball ({folder}).', { message: done, folder: path.basename(trashDir) })
          : done;
    } catch (error) {
      s.flash = t('Option non appliquée : {message}', { message: (error as Error).message });
    }
    s.pup = undefined;
    reloadTables(table.file);
    host.broadcast();
    return applied;
  }

  /** Les réglages par mode de jeu (mode-config-menu.ts) ; `s` : l'écran des options qui porte leur message, sinon rien à appliquer. */
  function modeConfigMenuFor(s: Extract<Screen, { kind: 'pupOptions' }> | undefined) {
    return createModeConfigMenu({
      dataDir: host.dataDir,
      openCustom: (build, at) => openCustom(build, at),
      apply: (pack, variant) => {
        const table = s && find(s.file);
        return table && s ? applyPupOption(s, table, pack, variant) : false;
      },
      flash: (text) => {
        if (s) s.flash = text;
      },
      playMode: () => host.playMode?.(),
      reloadSheet: (other) => reloadTables(other.file),
    });
  }

  // ---------- Régler l'affichage en partie ----------

  /**
   * La table lancée en mode réglage (VPX -PovEdit : son menu ouvert sur le cadrage), puis
   * retour à la fiche. Ce que VPX a enregistré pour la table seule se lit dans son .ini ;
   * ce qu'il a enregistré pour toutes les tables, le démarrage suivant le signale.
   */
  async function adjustDisplay(table: TableEntry): Promise<void> {
    const ini = findTableIni(table.file).path;
    const before = readTextIfExists(ini);
    const result = await host.adjustDisplay!(table);
    if (!result) return;
    if (!result.ok) return openSheet(table, t('Le réglage de l’affichage n’a pas pu se dérouler : {message}', { message: result.message ?? t('erreur inconnue') }));
    const after = readTextIfExists(ini);
    // Un réglage fait en partie est un choix du joueur : gardé dans l'historique du cadrage, que le rattrapage du
    // cadrage d'origine respecte (origin-framing-catchup.ts) et que « Rétablir le cadrage précédent » défait.
    if (after !== before) rememberFraming(host.dataDir, table.file, { at: new Date().toISOString(), label: t('Avant le réglage en partie, dans le menu de VPX'), ini: before ?? null });
    openSheet(table, after !== before ? t('Affichage enregistré pour cette table ({file}).', { file: path.basename(ini) }) : t('Rien n’a été enregistré pour cette table seule.'));
  }

  function openEdit(table: TableEntry): void {
    go({ kind: 'edit', file: table.file, fields: { Title: table.title, Manufacturer: table.manufacturer ?? '', Year: table.year } });
  }

  function buildEdit(s: Extract<Screen, { kind: 'edit' }>): Built {
    const table = find(s.file);
    const back = () => (table ? openSheet(table) : leave());
    if (!table) return { heading: t('Table introuvable'), sections: [], actions: [{ label: t('Retour'), run: back }], back };
    const infoFile = kept('fiche-info', () => infoFileFor(table, tablesDir()));
    const f = s.fields;
    return {
      heading: t('Modifier les informations'),
      subheading: table.title,
      lead: kept('fiche-info-partage', () => infoSharedWithVersions(table.file, infoFile))
        ? t('Enregistrées pour cette version seulement : les autres versions du dossier gardent les leurs.')
        : t('Enregistrées dans « {file} », partagé avec les autres frontends ; les autres informations du fichier sont conservées.', { file: path.basename(infoFile) }),
      sections: [],
      actions: [
        { label: t('Titre'), detail: f.Title || '—', opens: false as const, run: () => openEditor(s, 'Title') },
        { label: t('Fabricant'), detail: f.Manufacturer || '—', opens: false as const, run: () => openEditor(s, 'Manufacturer') },
        { label: t('Année'), detail: f.Year ? String(f.Year) : '—', opens: false as const, run: () => openEditor(s, 'Year') },
        {
          label: t('Enregistrer'),
          tone: 'ok',
          run: () => {
            saveTableIdentity(table.file, infoFile, { Title: f.Title, Manufacturer: f.Manufacturer, Year: f.Year });
            reloadTables(table.file);
            const updated = find(table.file);
            if (updated) openSheet(updated, t('Informations enregistrées.'));
            else leave();
          },
        },
        { label: t('Annuler'), run: back },
      ],
      back,
    };
  }

  function openEditor(s: Extract<Screen, { kind: 'edit' }>, field: Field): void {
    if (field === 'Title') {
      s.editor = { kind: 'text', field, label: t('Titre'), value: s.fields.Title, cursor: 0, shift: false, typed: false };
    } else if (field === 'Manufacturer') {
      const choices = [...new Set([s.fields.Manufacturer, ...MANUFACTURERS].filter(Boolean)), otherManufacturer()];
      s.editor = { kind: 'choice', field, label: t('Fabricant'), choices, cursor: Math.max(0, choices.indexOf(s.fields.Manufacturer)) };
    } else {
      s.editor = { kind: 'number', field, label: t('Année'), value: s.fields.Year ?? new Date().getFullYear(), typed: '', cursor: NUMPAD.indexOf('OK') };
    }
    host.broadcast();
  }

  function closeEditor(s: EditorScreen, save: boolean): void {
    const e = s.editor;
    if (save && e?.kind === 'code' && !codeComplete(e)) {
      e.missing = true;
      host.broadcast();
      return;
    }
    if (s.kind === 'prompt') {
      const value = e?.kind === 'text' ? prefixedText(shownPrefix(e), e.value) : e?.kind === 'code' ? e.value : '';
      endPromptInput(s);
      // Validée : le texte, même vide ; annulée : undefined (promptAnswer, textedit.ts).
      s.done(promptAnswer(save, value));
      host.broadcast();
      return;
    }
    if (save && e) {
      if (e.kind === 'text') {
        if (e.field === 'Title') s.fields.Title = e.value.trim() || s.fields.Title;
        else s.fields.Manufacturer = e.value.trim();
      } else if (e.kind === 'number') s.fields.Year = e.value;
    }
    s.editor = undefined;
    host.broadcast();
  }

  /** Ce que le journal dit des lancements récents de la table (journal-table.ts) : lu une fois par écran du Diagnostic. */
  const launchNotesOf = new WeakMap<object, LaunchTrouble[]>();
  function launchNotes(s: Extract<Screen, { kind: 'doctor' }>, id: string): LaunchTrouble[] {
    let notes = launchNotesOf.get(s);
    if (!notes) {
      let text = '';
      try {
        const file = path.join(host.dataDir, 'logs', 'journal.txt');
        const size = fs.statSync(file).size;
        const fd = fs.openSync(file, 'r');
        try {
          const length = Math.min(size, 1_500_000); // la fin du journal suffit : les lancements récents
          const buffer = Buffer.alloc(length);
          fs.readSync(fd, buffer, 0, length, size - length);
          text = buffer.toString('utf8');
        } finally {
          fs.closeSync(fd);
        }
      } catch {
        // Pas de journal : rien à ajouter.
      }
      notes = launchTroubles(text, id, Date.now() - 7 * 24 * 3600_000);
      launchNotesOf.set(s, notes);
    }
    return notes;
  }

  function launchTroubleTitle(n: LaunchTrouble): string {
    return n.kind === 'stale' ? t('Script périmé refait avant une partie récente') : n.kind === 'loop' ? t('Erreur du script répétée en boucle dans une partie récente') : t('Erreur du script dans une partie récente');
  }

  function buildDoctor(s: Extract<Screen, { kind: 'doctor' }>): Built {
    const table = find(s.file);
    const next = () => {
      const [following, ...rest] = s.queue;
      if (following) openDoctor(following, rest, s.afterImport);
      else if (s.back) s.back();
      else if (table) openSheet(table);
      else leave();
    };
    if (!table) return { heading: t('Table introuvable'), sections: [], actions: [{ label: t('Retour'), run: next }], back: next };
    // Informations discrètes (Finding.note) : à part, en bas, sans « Ignorer » ; rien à y régler.
    const notes = (s.findings ?? []).filter((f) => f.note && !f.fix);
    const findings = (s.findings ?? []).filter((f) => !notes.includes(f));
    const actions: Action[] = [];
    // Un constat qui empêche de jouer (la ROM seule, playable.ts) : le parcours mène jusqu'à « Jouer ».
    if (playBlockers(findings).length) {
      actions.push({ label: t('Ce qu’il manque pour jouer'), detail: t('Étape par étape, jusqu’à « Jouer »'), tone: 'ok', opens: false as const, run: () => journeyUi.open(table.file) });
    }
    // Un cadrage se choisit, il ne se répare pas (framing-choice.ts) : ces constats mènent à « Point de vue », où chaque
    // cadrage est nommé, montré et réversible ; jamais une correction d'un appui, ni dans « Tout réparer ».
    let povAction: number | undefined;
    const rows: Row[] = findings.map((f) => {
      const row: Row = { text: f.title, detail: f.detail, tone: f.severity };
      if (f.fix && isFramingChoice(f)) {
        povAction ??= actions.push({ label: t('Point de vue'), detail: tablePov.detail(table), icon: 'crop', opens: false as const, run: () => tablePov.open(table, () => openDoctor(table.file, s.queue, s.afterImport, s.added, s.back)) }) - 1;
        row.action = povAction;
      } else if (f.fix) {
        row.action = actions.length;
        actions.push({ label: f.fix.label, detail: t('Réparer'), tone: f.severity, run: () => repair(s, [f]) });
      } else if (f.command?.id === 'dmdVideosRepair' && host.dmdVideos) {
        // Vidéos du DMD que seul ffmpeg lit : confirmation, téléchargement unique, réparation (dmd-videos-repair.ts), puis retour à la fiche.
        const videos = host.dmdVideos;
        row.action = actions.push({ label: videos.label(), tone: f.severity, icon: 'download', opens: false as const, run: () => videos.open(table.file, () => openDoctor(table.file, s.queue, s.afterImport, s.added, s.back)) }) - 1;
      } else if (f.command?.id === 'tableQualityLighter' && f.command.level && host.tableQuality) {
        // Mode plus léger pour cette table seule (qualite-vpx-table.ts), puis la liste de ses choix, où il se voit retenu.
        const level = f.command.level;
        const quality = host.tableQuality;
        row.action = actions.push({ label: f.command.label, tone: f.severity, icon: 'gauge', run: () => { quality.choose(table, level); quality.open(table, () => openDoctor(table.file, s.queue, s.afterImport, s.added, s.back)); } }) - 1;
      } else if ((f.command?.id === 'defenderExclude' || f.command?.id === 'defenderRemove') && host.defender) {
        // Commande système avec l'autorisation de Windows (Defender : defender-menu.ts), puis retour à la fiche.
        const command = f.command;
        row.action = actions.push({ label: command.label, tone: f.severity, icon: 'lock', run: () => host.defender!.command(command.id as 'defenderExclude' | 'defenderRemove', () => openDoctor(table.file, s.queue, s.afterImport, s.added, s.back)) }) - 1;
      }
      // UnSpike : chaque constat mène à l'étape du parcours qui le règle.
      const spike = ['spikeNotRegistered', 'spikeEngineMissing', 'spikeCardMissing', 'spikeVbsMissing'].includes(f.code) ? spikeTargetOf(table, host.dataDir) : undefined;
      if (spike) row.action = actions.push({ label: f.code === 'spikeVbsMissing' ? t('Remettre UnSpike.vbs') : f.code === 'spikeCardMissing' ? t('Ranger la carte SD') : t('Installer UnSpike'), tone: f.severity, icon: 'download', opens: false as const, run: () => spikeUi.open(table, spike, () => openDoctor(table.file, s.queue, s.afterImport, s.added, s.back)) }) - 1;
      // Rien trouvé sur le PC : la joueuse désigne elle-même le dossier (musique, UltraDMD de l'ancien Visual Pinball).
      if (f.pick) {
        const pick = f.pick;
        const index = actions.push({ label: pick.label, detail: t('Copié dans le dossier de la table'), tone: f.severity, run: () => void pickAndCopy(s, pick) }) - 1;
        if (!f.fix) row.action = index;
      }
      return row;
    });
    const fixable = findings.filter((f) => f.fix && !isFramingChoice(f));
    if (fixable.length > 1) actions.push({ label: t('Tout réparer'), detail: tn(fixable.length, '{n} correction', '{n} corrections'), run: () => repair(s, fixable) });
    // Chaque constat peut être ignoré pour cette table : il ne compte plus nulle part, et se rétablit d'ici.
    // Un code n'est proposé qu'une fois (plusieurs constats du même code partent ensemble).
    const codes = [...new Set(findings.map((f) => f.code))];
    for (const code of codes) {
      const same = findings.filter((f) => f.code === code);
      const index = actions.push({ label: t('Ignorer « {title} »', { title: same[0]!.title }), detail: t('Ne plus le signaler pour cette table'), tone: 'quiet', run: () => setIgnored(s, code, true) }) - 1;
      // Un constat sans réparation mène à son « Ignorer ».
      for (const f of same) if (!f.fix) rows[findings.indexOf(f)]!.action = index;
    }
    // Un rapport aux développeurs, d'un appui : les constats de cette table, la fiche technique et les journaux.
    if (feedback && s.findings) {
      actions.push({
        label: t('Envoyer un rapport aux développeurs'),
        detail: findings.length ? tn(findings.length, 'Ce constat, la fiche technique et les journaux · chiffré', 'Ces {n} constats, la fiche technique et les journaux · chiffré') : t('Un souci que le diagnostic ne voit pas : la fiche technique et les journaux · chiffré'),
        icon: 'report',
        key: 'doctor:report',
        sends: true,
        opens: false as const, run: () => feedback.openSendReport(doctorReport(table, findings, s.log, launchNotes(s, table.id).map((n) => ({ code: n.kind, title: launchTroubleTitle(n), detail: n.text }))), () => go(s)),
      });
    }
    // Besoin d'aide pour un constat : les tutoriels vidéo et les questions, une ligne discrète.
    if (s.findings && findings.length) actions.push(follow.action(() => go(s)));
    const ignoredRows: Row[] = [];
    for (const code of [...new Set((s.ignored ?? []).map((f) => f.code))]) {
      const same = (s.ignored ?? []).filter((f) => f.code === code);
      const index = actions.push({ label: t('Ne plus ignorer « {title} »', { title: same[0]!.title }), detail: t('Le signaler à nouveau'), run: () => setIgnored(s, code, false) }) - 1;
      for (const f of same) ignoredRows.push({ text: f.title, detail: f.detail, tone: 'quiet', action: index });
    }
    actions.push({ label: t('Analyser à nouveau'), run: () => void analyse() });
    // Toujours la dernière action : une analyse sans constat y pose le curseur (analyse).
    actions.push({ label: s.queue.length ? t('Table suivante') : s.back ? t('Retour') : t('Retour à la fiche'), key: 'doctor:next', run: next });
    // Hors de son dossier, la ROM n'est pas vérifiée (PinMAME la cherche alors ailleurs).
    const romChecked = !findings.some((f) => f.code === 'outsideFolder');
    // Le journal des lancements : une réparation faite avant la partie ou une erreur de script ne s'effacent pas du Diagnostic
    // parce que la réparation a été faite ; jamais « Aucun problème détecté » sur une table dont la partie vient d'échouer.
    const trouble = s.findings ? launchNotes(s, table.id) : [];
    if (trouble.length) {
      for (const n of trouble) rows.push({ text: launchTroubleTitle(n), detail: n.text, tone: 'warning' });
    }
    if (s.findings && !findings.length && !trouble.length) rows.push({ text: t('Aucun problème détecté'), detail: scriptNote(s.script), tone: 'ok' });
    else if (s.findings && romChecked && s.script && !('error' in s.script) && !findings.some((f) => f.code.startsWith('rom'))) {
      rows.push({ text: 'ROM', detail: scriptNote(s.script), tone: 'ok' });
    }
    // Pack trouvé sous le nom que le plugin cherche, sans constat : on le dit aussi.
    if (s.findings && romChecked && s.script && !('error' in s.script) && !findings.some((f) => f.code.startsWith('pup'))) {
      const present = inventory(table.file, true).pup;
      const pack = expectedPackNames(s.script).map((n) => present.find((p) => p.toLowerCase() === n.toLowerCase())).find(Boolean);
      const option = pack ? pupMemory(table.info, pack)?.option : undefined;
      if (pack) rows.push({ text: 'PuP-Pack', detail: t('{folder} : rangé là où le plugin PUP le cherche.', { folder: `pupvideos\\${pack}${option ? `, ${option}` : ''}` }), tone: 'ok' });
    }
    const sections: Section[] = [];
    if (s.added?.length) sections.push({ title: t('Ajouté avec la table'), rows: s.added });
    if (s.log.length) sections.push({ title: t('Réparé'), rows: s.log.map((text) => ({ text, tone: 'ok' as const })) });
    sections.push({ title: t('Constats'), rows });
    if (notes.length) sections.push({ title: t('À savoir'), rows: notes.map((f) => ({ text: f.title, detail: f.detail, tone: 'quiet' as const })) });
    if (ignoredRows.length) sections.push({ title: t('Ignorés ({n})', { n: ignoredRows.length }), rows: ignoredRows });
    return {
      heading: s.afterImport ? t('Vérification de la table ajoutée') : t('Diagnostic'),
      subheading: [table.title, path.basename(table.file)].join(' · '),
      lead: s.findings && fixable.length ? t('Chaque correction dit ce qu’elle fait ; ce qui est retiré part dans la corbeille.') : undefined,
      sections,
      actions,
      back: next,
    };
  }

  /** Ignore (ou rétablit) une sorte de constat pour cette table : retenu dans son .info, puis nouvelle analyse. */
  function setIgnored(s: Extract<Screen, { kind: 'doctor' }>, code: Finding['code'], ignored: boolean): void {
    const table = find(s.file);
    if (!table) return;
    const infoFile = infoFileFor(table, tablesDir());
    writeFileAtomic(infoFile, JSON.stringify(setFindingIgnored(readInfo(infoFile), code, ignored), null, 2) + '\n');
    reloadTables(table.file);
    void analyse();
  }

  /** « Choisir le dossier… » : copie le dossier choisi (ou son sous-dossier du bon nom) chez la table, sans rien remplacer. */
  async function pickAndCopy(s: Extract<Screen, { kind: 'doctor' }>, pick: NonNullable<Finding['pick']>): Promise<void> {
    const chosen = (await pickNative('folder', pick.title))?.[0];
    if (!chosen) return;
    const table = find(s.file);
    if (!table) return;
    const trashDir = trashDirFor(layout()!.trash, `Diagnostic ${path.basename(table.folder)}`); // i18n-ignore : nom de dossier
    const ops = legacyPickOps(chosen, pick);
    if (!ops.length) {
      s.log.push(t('Rien à copier : « {name} » n’est pas dans le dossier choisi.', { name: pick.name }));
      void analyse();
      return;
    }
    applyOps(ops, { trashDir });
    s.log.push(pick.label);
    reloadTables(table.file);
    void analyse();
  }

  function repair(s: Extract<Screen, { kind: 'doctor' }>, findings: Finding[]): void {
    const table = find(s.file);
    if (!table) return;
    s.file = applyFixes(table, findings);
    s.log.push(...findings.map((f) => f.fix!.label));
    void analyse();
  }

  function buildRoms(s: Extract<Screen, { kind: 'roms' }>): Built {
    const back = () => openSystem();
    const scan = s.scan;
    if (!scan) return { heading: t('Bibliothèque de ROM'), sections: [], actions: [{ label: t('Retour au front-end'), run: back }], back };
    const unused = unusedRoms(scan);
    const missing = missingRoms(scan);
    const tidy = kept('roms-to-tidy', () => romsToTidy(scan));
    const stored = scan.entries.filter((e) => e.stored && !unused.includes(e));
    const space = romSpace(scan);
    const actions: Action[] = [];
    const tidyAction = tidy.length ? actions.push({ label: t('Ranger les ROM dans la bibliothèque'), detail: tn(tidy.length, '{n} ROM copiée, hors de la bibliothèque ou pas liée', '{n} ROM copiées, hors de la bibliothèque ou pas liées'), tone: 'warning', opens: false as const, run: () => openRomMigration() }) - 1 : undefined;
    const addAction = missing.length ? actions.push({ label: t('Ajouter'), detail: tn(missing.length, '{n} ROM absente : téléchargements, clé USB ou ce PC', '{n} ROM absentes : téléchargements, clé USB ou ce PC'), run: () => void pick('rom') }) - 1 : undefined;
    const unusedRows: Row[] = unused.map((e) => ({
      text: e.name,
      detail: t('{size} · aucune table ne l’a ni ne l’attend', { size: formatSize(e.stored!.size) }),
      tone: 'quiet',
      action: actions.push({ label: t('Mettre « {name} » à la corbeille', { name: e.name }), detail: formatSize(e.stored!.size), run: () => trashRoms([e]) }) - 1,
    }));
    if (unused.length > 1) {
      const total = unused.reduce((sum, e) => sum + e.stored!.size, 0);
      actions.push({ label: t('Mettre toutes les ROM inutilisées à la corbeille'), detail: t('{n} ROM · {size}', { n: formatNumber(unused.length), size: formatSize(total) }), run: () => trashRoms(unused) });
    }
    actions.push(catalogUi.webAction('roms', { query: partWebQuery('pinmame', 'rom'), received: (file) => startImport([file], 'copy') }, () => openRoms()));
    actions.push({ label: t('Actualiser'), opens: false as const, run: () => openRoms() }, { label: t('Retour au front-end'), run: back });

    const sections: Section[] = [];
    if (missing.length) {
      sections.push({
        title: t('Attendues mais absentes ({n})', { n: missing.length }),
        rows: missing.map((e) => ({ text: e.name, detail: t('Demandée par {tables} : la table ne démarre pas sans elle.', { tables: e.uses.map((u) => u.table.title).join(', ') }), tone: 'error', action: addAction })),
      });
    }
    if (tidy.length) {
      sections.push({ title: t('À ranger ({n})', { n: tidy.length }), rows: tidy.map((e) => ({ text: e.name, detail: tidyDetail(e), tone: 'warning', action: tidyAction })) });
    }
    if (unused.length) sections.push({ title: t('Inutilisées ({n})', { n: unused.length }), rows: unusedRows });
    const shown = stored.slice(0, 40);
    if (shown.length || !unused.length) {
      sections.push({
        title: t('Dans la bibliothèque ({n})', { n: stored.length }),
        rows: shown.length
          ? shown.map((e) => {
              const tables = e.uses.map((u) => u.table.title);
              const linked = e.uses.every((u) => u.state === 'linked');
              return {
                text: e.name,
                detail: `${tables.join(', ')} · ${formatSize(e.stored!.size)}`,
                badges: [tn(tables.length, '{n} table', '{n} tables')],
                tone: linked ? ('ok' as const) : ('warning' as const),
              };
            })
          : [{ text: t('Aucune ROM pour le moment'), detail: t('Les ROM ajoutées avec « Ajouter une table » y sont rangées.'), tone: 'quiet' }],
        more: stored.length - shown.length,
      });
    }
    if (scan.unread.length) {
      sections.push({
        rows: [
          {
            text: tn(scan.unread.length, '{n} table dont le script n’a pas été lu', '{n} tables dont le script n’a pas été lu'),
            detail: t('{tables} : VPX n’est pas installé ou n’a pas pu lire le script. Leur ROM n’est connue que si elle est dans leur dossier.', { tables: scan.unread.map((u) => u.title).join(', ') }),
            tone: 'quiet',
          },
        ],
      });
    }
    const saved = space.logical - space.physical;
    return {
      heading: t('Bibliothèque de ROM'),
      subheading: scan.library,
      lead: t('{n} ROM dans la bibliothèque · {size} sur le disque{saved}. Chaque table a dans son dossier un lien vers la ROM de la bibliothèque : le même fichier, sans place en plus.', {
        n: formatNumber(stored.length + unused.length),
        size: formatSize(space.physical),
        saved: saved > 0 ? t(' · les liens physiques économisent {size}', { size: formatSize(saved) }) : '',
      }),
      sections,
      actions,
      back,
    };
  }

  /** « copie dans Terminator 2 · pas liée dans Terminator 2 VPW » : ce qui reste à faire pour une ROM. */
  function tidyDetail(e: RomEntry): string {
    const labels: Partial<Record<RomState, (tables: string) => string>> = {
      copy: (tables) => t('copie dans {tables}', { tables }),
      different: (tables) => t('autre version dans {tables}', { tables }),
      outside: (tables) => t('hors de la bibliothèque, dans {tables}', { tables }),
      notLinked: (tables) => t('pas liée dans {tables}', { tables }),
      missing: (tables) => t('à lier aussi dans {tables}', { tables }),
    };
    const parts = Object.entries(labels).flatMap(([state, label]) => {
      const tables = e.uses.filter((u) => u.state === state).map((u) => u.table.title);
      return tables.length ? [label(tables.join(', '))] : [];
    });
    const size = e.stored?.size ?? e.uses.find((u) => u.file)?.file?.size;
    return [...parts, ...(size ? [formatSize(size)] : [])].join(' · ');
  }

  function trashRoms(entries: RomEntry[]): void {
    const trashDir = trashDirFor(layout()!.trash, 'ROM inutilisées'); // i18n-ignore : nom de dossier
    applyOps(entries.map((e) => ({ op: 'trash', path: e.stored!.path })), { trashDir });
    const n = entries.length;
    go({ kind: 'notice', heading: tn(n, '{n} ROM mise à la corbeille', '{n} ROM mises à la corbeille'), lines: [entries.map((e) => e.name).join(', '), trashDir], then: () => openRoms() });
  }

  function buildRomMigrate(s: Extract<Screen, { kind: 'romMigrate' }>): Built {
    const back = () => openSystem();
    if (!s.scan) return { heading: t('Ranger les ROM'), sections: [], actions: [{ label: t('Retour au front-end'), run: back }], back };
    const plan = planRomMigration(s.scan, s.choices);
    if (!plan.items.length) {
      return {
        heading: t('Rien à ranger'),
        subheading: plan.library,
        lead: t('Chaque ROM est dans la bibliothèque, et chaque table qui la joue en a un lien.'),
        sections: [],
        actions: [{ label: t('Voir la bibliothèque de ROM'), opens: false as const, run: () => openRoms() }, { label: t('Retour au front-end'), run: back }],
        back,
      };
    }
    const choiceActions: Action[] = [];
    const rows: Row[] = [];
    for (const item of plan.items) {
      const kept = item.versions[item.keep]!;
      rows.push({
        text: item.name,
        detail: migrationDetail(item),
        badges: [item.stores ? t('entre dans la bibliothèque') : t('déjà dans la bibliothèque'), tn(item.links.length, '{n} lien', '{n} liens')],
        tone: item.versions.length > 1 ? 'warning' : undefined,
      });
      if (item.versions.length > 1) {
        const others = item.versions.filter((_, i) => i !== item.keep);
        const next = item.versions[(item.keep + 1) % item.versions.length]!;
        rows.push({
          text: t('{n} versions différentes de {name}', { n: item.versions.length, name: item.name }),
          detail: t('Gardée : {kept}, {why}. À la corbeille : {others}.', { kept: versionLabel(kept), why: item.decided ? t('choisie') : t('la plus récente'), others: others.map(versionLabel).join(' ; ') }),
          badges: [item.decided ? t('choisie') : t('la plus récente')],
          tone: 'warning',
          action: 2 + choiceActions.length,
        });
        choiceActions.push({
          label: t('Garder plutôt {version}', { version: versionLabel(next) }),
          detail: item.name,
          run: () => {
            s.choices.set(item.key, next.hash);
            host.broadcast();
          },
        });
      }
    }
    const summary: Row[] = [{ text: t('Libère {size}', { size: formatSize(plan.freed) }), detail: t('Copies identiques remplacées par des liens physiques vers la bibliothèque.'), tone: 'ok' }];
    if (plan.trashed) summary.push({ text: t('{size} à la corbeille', { size: formatSize(plan.trashed) }), detail: t('Versions écartées, récupérables dans la corbeille.'), tone: 'warning' });
    if (plan.crossVolume.length) {
      summary.push({
        text: tn(plan.crossVolume.length, '{n} table sur un autre disque', '{n} tables sur un autre disque'),
        detail: tn(
          plan.crossVolume.length,
          'Un lien physique ne relie que deux dossiers d’un même disque : {tables} reçoit une copie.',
          'Un lien physique ne relie que deux dossiers d’un même disque : {tables} reçoivent une copie.',
          { tables: plan.crossVolume.map((v) => v.title).join(', ') },
        ),
        tone: 'warning',
      });
    }
    return {
      heading: t('Ranger les ROM'),
      subheading: plan.library,
      lead: t('Chaque ROM est gardée une fois dans la bibliothèque ; chaque table reçoit à la place de sa copie un lien physique (le même fichier, sans place en plus). Rien ne bouge avant « Ranger ».'),
      sections: [
        { title: t('Résultat'), rows: summary },
        { title: `ROM (${plan.items.length})`, rows: rows.slice(0, 40), more: rows.length - Math.min(rows.length, 40) },
      ],
      actions: [
        { label: t('Ranger'), detail: t('{n} ROM · libère {size}', { n: formatNumber(plan.items.length), size: formatSize(plan.freed) }), tone: 'ok', run: () => migrateRoms(s) },
        { label: t('Annuler'), run: back },
        ...choiceActions,
      ],
      back,
    };
  }

  /** « rangée depuis Terminator 2 · copie remplacée dans T2 mod · lien ajouté dans T2 VPW · libère 459 ko » */
  function migrationDetail(item: RomMigration): string {
    const parts: string[] = [];
    if (item.stores) parts.push(t('rangée depuis {table}', { table: path.basename(path.dirname(path.dirname(path.dirname(item.stores)))) }));
    const groups: [(tables: string) => string, (l: RomMigration['links'][number]) => boolean][] = [
      [(tables) => t('copie remplacée par un lien dans {tables}', { tables }), (l) => l.content === 'same' && l.was !== 'linked'],
      [(tables) => t('autre version remplacée dans {tables}', { tables }), (l) => l.content === 'other'],
      [(tables) => t('lien ajouté dans {tables}', { tables }), (l) => l.content === 'none'],
      [(tables) => t('lien refait dans {tables}', { tables }), (l) => l.content === 'same' && l.was === 'linked'],
    ];
    for (const [label, match] of groups) {
      const tables = item.links.filter((l) => match(l) && !(item.stores && l.to.toLowerCase() === item.stores.toLowerCase())).map((l) => l.table.title + (l.copy ? t(' (copie, autre disque)') : ''));
      if (tables.length) parts.push(label(tables.join(', ')));
    }
    if (item.freed) parts.push(t('libère {size}', { size: formatSize(item.freed) }));
    return parts.join(' · ');
  }

  function migrateRoms(s: Extract<Screen, { kind: 'romMigrate' }>): void {
    void task(t('Rangement des ROM…'), () => {
      const plan = planRomMigration(s.scan!, s.choices);
      const before = romSpace(s.scan!);
      const trashDir = trashDirFor(layout()!.trash, 'ROM rangées'); // i18n-ignore : nom de dossier
      for (const item of plan.items) applyOps(item.ops, { trashDir });
      const scan = scanRomLibrary(layout()!.roms, romTables());
      const after = romSpace(scan);
      const links = plan.items.reduce((n, i) => n + i.links.length, 0);
      const lines = [
        tn(plan.items.length, '{n} ROM rangée dans {dir}, {links} dans les tables.', '{n} ROM rangées dans {dir}, {links} dans les tables.', {
          dir: layout()!.roms,
          links: tn(links, '{n} lien', '{n} liens'),
        }),
        t('Place des ROM sur le disque : {before} avant, {after} après, soit {saved} de moins{trashed}.', {
          before: formatSize(before.physical),
          after: formatSize(after.physical),
          saved: formatSize(before.physical - after.physical),
          trashed: plan.trashed ? t(' (dont {size} de versions écartées, encore dans la corbeille)', { size: formatSize(plan.trashed) }) : '',
        }),
      ];
      if (fs.existsSync(trashDir)) lines.push(t('Corbeille : {dir}', { dir: trashDir }));
      const left = romsToTidy(scan).length;
      if (left) lines.push(tn(left, '{n} ROM reste à ranger : voir la bibliothèque de ROM.', '{n} ROM restent à ranger : voir la bibliothèque de ROM.'));
      screen = { kind: 'notice', heading: t('ROM rangées'), lines, then: () => openRoms() };
      cursor = 0;
    });
  }

  /** « celle de Terminator 2 (12 octobre 2026, 459 ko) » */
  function versionLabel(v: RomMigration['versions'][number]): string {
    const others = v.tables.length - 1;
    const first = v.tables[0] ?? '';
    const where = v.inLibrary
      ? t('celle de la bibliothèque')
      : others > 0
        ? tn(others, 'celle de {table} et {n} autre', 'celle de {table} et {n} autres', { table: first })
        : t('celle de {table}', { table: first });
    return `${where} (${formatDate(v.file.mtimeMs)}, ${formatSize(v.file.size)})`;
  }

  function buildRemove(s: Extract<Screen, { kind: 'remove' }>): Built {
    const table = find(s.file);
    if (!table) return { heading: t('Table introuvable'), sections: [], actions: [{ label: t('Retour'), run: leave }], back: leave };
    const back = () => openSheet(table);
    // Ce qui partirait à la corbeille, et sa taille : relevés à l'ouverture, gardés.
    const targets = kept('removal-targets', () => removalTargets(table, tablesDir()));
    const sizes = kept('tailles', () => new Map(targets.paths.map((p) => [p, sizeOf(p)])));
    const total = targets.paths.reduce((sum, p) => sum + (sizes.get(p) ?? 0), 0);
    return {
      heading: t('Supprimer « {title} » ?', { title: table.title }),
      subheading: table.version,
      lead: targets.whole
        ? t('Rien n’est effacé : le dossier de la table part dans la corbeille ({trash}), d’où l’on peut le récupérer.', { trash: layout()!.trash })
        : t('Rien n’est effacé : ces fichiers partent dans la corbeille ({trash}), d’où l’on peut les récupérer.', { trash: layout()!.trash }),
      sections: [
        {
          title: targets.whole ? t('Dossier mis à la corbeille') : t('Fichiers mis à la corbeille (les autres versions restent)'),
          rows: targets.paths.map((p) => ({ text: path.relative(tablesDir(), p), detail: formatSize(sizes.get(p) ?? 0) })),
        },
        { rows: [{ text: t('Total : {size}', { size: formatSize(total) }), tone: 'quiet' }] },
      ],
      actions: [
        { label: t('Annuler'), run: back },
        {
          label: t('Mettre à la corbeille'),
          tone: 'error',
          run: () => {
            const trashDir = trashDirFor(layout()!.trash, `Table ${table.title}`); // i18n-ignore : nom de dossier
            applyOps(targets.paths.map((p) => ({ op: 'trash', path: p })), { trashDir });
            reloadTables();
            // Supprimée depuis « Toutes les tables » : la liste, sinon la roue.
            go({ kind: 'notice', heading: t('« {title} » est dans la corbeille', { title: table.title }), lines: [trashDir], then: sheetReturn ?? leave });
          },
        },
      ],
      back,
    };
  }

  /**
   * Entonnoir « Ajouter une table » : toutes les façons d'ajouter une table, au même
   * endroit. D'abord ce qui est prêt (fichiers reçus d'un jeu, dossier d'import), en un
   * clic jusqu'au plan ; puis le catalogue en ligne, les fichiers de ce PC, ce qui a été
   * récupéré et attend, les mises à jour et les comptes des sites.
   */
  function buildAddSource(): Built {
    const importDir = layout()!.import;
    const entries = listImport();
    const ready = kept('ready', () => catalogUi.ready());
    const actions: Action[] = [];
    const sections: Section[] = [];
    // Un import resté inachevé passe avant tout : « Reprendre ».
    const pending = kept('import-pending', pendingImport);
    if (pending) {
      const rows = pendingImportRows(pending).map((r): Row => ({ ...r, action: 0 }));
      actions.push(...importResumeActions(importResumeDeps(() => go({ kind: 'addSource' }))));
      sections.push({ title: t('Import interrompu'), rows });
    }
    if (ready.length) {
      const rows = ready.slice(0, 3).map((g): Row => {
        // Un fichier reçu qui ne convient pas (un pack de médias pour la table) : à corriger avant ;
        // « Installer » ouvre alors l'élément à corriger (liste d'attente, catalog.ts).
        // Un fichier à corriger reste à part : il ne retient pas l'installation du reste.
        const wrong = g.problems.map((p) => t('{kind} : {problem}', { kind: NEED_LABELS[p.item.kind], problem: p.text }));
        const ready = g.items.filter((i) => !g.problems.some((p) => p.item === i));
        const row: Row = { text: g.label, detail: [...ready.map((i) => t('{kind} : {label}', { kind: NEED_LABELS[i.kind], label: i.label })), ...wrong].join(' · '), badges: [wrong.length ? t('À corriger à part') : t('Reçu')], tone: wrong.length ? 'warning' : 'ok', action: actions.length };
        // Une icône par entrée d'un menu : seulement quand un seul jeu est prêt.
        actions.push({
          label: t('Installer : {game}', { game: g.label }),
          detail: tn(ready.length, '{n} fichier reçu : voir le plan', '{n} fichiers reçus : voir le plan'),
          tone: 'ok',
          icon: ready.length === 1 ? 'check' : undefined,
          run: () => catalogUi.installGame(g.gameId),
        });
        return row;
      });
      sections.push({ title: t('Prêt à installer'), rows, more: ready.length - rows.length });
    }
    // Les tables importées dont un choix attend : « Tables à confirmer (N) » (a-confirmer.ts).
    const toConfirmEntry = kept('a-confirmer', () => toConfirm.entry(() => openAdd()));
    if (toConfirmEntry) {
      sections.push({ title: t('À confirmer'), rows: [{ ...toConfirmEntry.row, action: actions.length }] });
      actions.push(toConfirmEntry.action);
    }
    const toVerifyEntry = kept('a-verifier', () => toVerify.entry());
    if (toVerifyEntry) {
      sections.push({ title: t('À vérifier'), rows: [{ ...toVerifyEntry.row, action: actions.length }] });
      actions.push(toVerifyEntry.action);
    }
    const importAction = entries.length ? actions.length : undefined;
    if (entries.length) {
      actions.push({
        label: t('Importer le contenu du dossier d’import'),
        detail: tn(entries.length, '{n} élément', '{n} éléments'),
        icon: 'usb',
        run: () => startImport(entries.map((e) => path.join(importDir, e)), 'move'),
      });
    }
    // Sorte et taille de chaque élément (un dossier se parcourt en entier) : lues à l'ouverture, gardées.
    const rows: Row[] = kept('import-details', () =>
      entries.map((name) => {
        const p = path.join(importDir, name);
        const dir = fs.statSync(p).isDirectory();
        const kind = dir ? t('Dossier') : ARCHIVE_EXT.has(path.extname(name).toLowerCase()) ? t('Archive') : KIND_LABELS[classifyFile(name)];
        return { text: name, detail: `${kind} · ${formatSize(sizeOf(p))}`, action: importAction };
      }),
    );
    sections.push({
      // Le chemin en clair, pas dans le titre : en capitales, il prendrait trois lignes.
      title: t('Dossier d’import'),
      rows: rows.length ? rows.slice(0, 12) : [{ text: t('Vide pour le moment'), detail: t('{dir} : copies-y les fichiers d’une table (depuis une clé USB), ils apparaissent ici.', { dir: importDir }), tone: 'quiet' }],
      more: rows.length - Math.min(rows.length, 12),
    });
    actions.push(
      { label: t('Trouver une table en ligne'), detail: t('Catalogue VPS : versions, filtres, installation rapide'), icon: 'search', opens: false as const, run: () => catalogUi.open() },
      { label: t('Reprendre un fichier téléchargé'), detail: downloadsDetail(), icon: 'download', run: () => void pick('downloads') },
      { label: t('Choisir des fichiers…'), detail: t('Clé USB, Téléchargements, Bureau, disques ; ou glisse-les ici'), icon: 'import', run: () => void pick('files') },
      { label: t('Choisir un dossier…'), detail: t('Tout le dossier d’une table, depuis une clé USB ou un disque'), icon: 'folder', run: () => void pick('folder') },
      zenAction('pinballfx'),
      zenAction('pinballfxmidnight'),
      zenAction('pinballfx3'),
      futurePinballUi.action(),
      // Bêta : la reprise sans duplication (liens physiques NTFS, 0.2.1), comme sa ligne des Nouveautés.
      { label: t('Depuis une autre installation…'), detail: t('PinUP Popper, PinballX : les tables une à une, avec leur PuP-Pack, leur ROM et leurs médias'), icon: 'layers', badge: 'beta', opens: false as const, run: () => installationImport.open() },
      ...(addFromFriend ? [{ label: t('Depuis un ami…'), detail: addFromFriend.detail(), icon: 'friend-list' as const, run: () => addFromFriend!.open(() => openAdd()) }] : []),
      { label: t('Récupérés et attendus'), detail: kept('attendus', () => catalogUi.summary()), icon: 'inbox', opens: false as const, run: () => catalogUi.openWaitList(() => openAdd()) },
      { label: SYSTEM_ITEMS['table-updates'].label, detail: tableUpdatesDetail(), icon: 'upgrade', attention: tableUpdates.attention(), run: () => runSystemItem('table-updates', () => openAdd()) },
      { label: t('Comptes des sites'), detail: t('vpuniverse.com, vpforums.org… : connexions gardées'), icon: 'account', opens: false as const, run: () => catalogUi.openAccounts() },
      catalogUi.webAction('add.funnel', { query: partWebQuery('table', 'table'), received: (file) => startImport([file], 'copy', undefined, undefined, true) }, () => openAdd()),
      { label: t('Retour'), icon: 'back', run: () => openSystem() },
    );
    return {
      heading: t('Ajouter une table'),
      subheading: [ready.length ? tn(ready.length, '{n} jeu prêt à installer', '{n} jeux prêts à installer') : undefined, entries.length ? tn(entries.length, '{n} élément dans le dossier d’import', '{n} éléments dans le dossier d’import') : undefined]
        .filter(Boolean)
        .join(' · ') || undefined,
      lead: t('Toutes les façons d’ajouter une table, au même endroit. Sur la borne : copie les fichiers dans le dossier d’import (depuis une clé USB) ; sur un PC : choisis-les, ou glisse-les sur cette fenêtre. Rien n’est installé avant que tu aies validé le plan.'),
      sections,
      actions,
      back: () => openSystem(),
    };
  }

  /**
   * « Tables de Pinball FX » et « Tables de Pinball FX3 » dans l'entonnoir (17/11/2026 : FX3 en
   * second jeu de Zen, même écran). Jeu pas installé : « Installer … » ouvre Steam (ou le lanceur
   * d'Epic, Pinball FX seulement) sur son installation, puis l'entonnoir guette le jeu et se
   * redessine quand il paraît ; sans boutique, ou téléchargement en cours : grisée, avec la raison.
   * Cyber Pinball ne télécharge ni le jeu ni ses tables : jeux commerciaux, liés au compte du joueur.
   */
  /**
   * État de chaque jeu de Zen sur ce PC : lu à l'ouverture de l'entonnoir (openAdd) et par la veille
   * après « Installer … », jamais en dessinant l'écran (refait à chaque touche).
   */
  interface ZenUi {
    now?: ZenSetup;
    /** La boutique a été ouverte sur le jeu (le détail de l'entrée le rappelle). */
    storeOpened: boolean;
    watch?: NodeJS.Timeout;
    /** Dernier message de l'écran des tables (table ajoutée). */
    flash?: string;
    /** Tables de l'écran, triées : catalogue (Pinball FX) ou fichiers du jeu (FX3), lus à l'ouverture. */
    list?: ZenTable[];
    /** Capture de VPS de chaque table, calculée une fois par base VPS. */
    images?: { db: VpsDb | undefined; map: Map<string, string> };
    /** Où en est « Chercher les médias manquants » ; undefined : jamais lancé. */
    hunt?: string;
    /** FX3 : images rangées à côté des tables dans data\steam (zen-media.ts), lues à l'ouverture. */
    local?: Map<string, string>;
  }
  const zenUi: Record<ZenGameKey, ZenUi> = {
    pinballfx: { storeOpened: false }, pinballfx3: { storeOpened: false }, pinballfxmidnight: { storeOpened: false },
  };

  function zenNow(game: ZenGameKey): ZenSetup {
    return (zenUi[game].now ??= zenSetup(game, host.dataDir));
  }

  function zenAction(game: ZenGameKey): Action {
    const ui = zenUi[game];
    const name = ZEN_GAMES[game].name;
    const setup = zenNow(game);
    const install = setup.install;
    const inMenu = host.tables().filter((x) => x.emulator === game).length;
    // En phase de test (16/11/2026) : pastille « BÊTA » dans tous ses états, comme la VR.
    // Une icône par jeu, quel que soit son état (19/11/2026) : deux jeux installés, ou deux à installer,
    // montraient la même dans l'entonnoir (Future Pinball a la sienne, futurepinball-ui.ts).
    // Midnight a la sienne aussi (27/11/2026) : il partageait « flipper » avec FX3 dans l'entonnoir.
    const icon = game === 'pinballfx' ? ('table-add' as const) : game === 'pinballfxmidnight' ? ('pinball-app' as const) : ('flipper' as const);
    const base = { label: t('Tables de {game}', { game: name }), icon, badge: 'beta' as const };
    if (!install) {
      if (setup.downloading) return { ...base, detail: t('Téléchargement en cours dans Steam : la liste des tables s’ouvre une fois le jeu installé'), tone: 'quiet', run: () => undefined };
      // FX3 introuvable : son écran, qui propose Steam et le choix du dossier du jeu (pinballfx3-folder-ui.ts).
      if (game === 'pinballfx3')
        return {
          ...base,
          detail: ui.storeOpened
            ? t('Ouvert dans {store} : installe-le là-bas, ses tables apparaissent ici ensuite', { store: 'Steam' })
            : setup.getter
              ? t('Introuvable sur ce PC : l’installer avec Steam, ou choisir le dossier du jeu')
              : t('Steam absent de ce PC : choisir le dossier du jeu, ou installer Steam puis {game}', { game: name }),
          opens: false as const, run: () => openZen(game),
        };
      // Pinball FX et Midnight introuvables : leur écran aussi, qui propose la boutique et le choix du
      // dossier du jeu (pinballfx-folder-ui.ts ; Midnight depuis le 11/12/2026, il n'ouvrait que Steam).
      return {
        ...base,
        detail: ui.storeOpened
          ? t('Ouvert dans {store} : installe-le là-bas, ses tables apparaissent ici ensuite', { store: setup.getter?.store === 'epic' ? 'Epic' : 'Steam' })
          : setup.getter
            ? t('Introuvable sur ce PC : l’installer avec {store}, ou choisir le dossier du jeu', { store: setup.getter.store === 'epic' ? 'Epic' : 'Steam' })
            : game === 'pinballfx'
              ? t('Ni Steam ni Epic sur ce PC : choisir le dossier du jeu, ou installer l’un des deux puis {game}', { game: name })
              : t('Steam absent de ce PC : choisir le dossier du jeu, ou installer Steam puis {game}', { game: name }),
        opens: false as const, run: () => openZen(game),
      };
    }
    return {
      ...base,
      detail: inMenu
        ? tn(inMenu, '{n} table dans le front-end · choisir celles que tu possèdes', '{n} tables dans le front-end · choisir celles que tu possèdes')
        : t('Choisir les tables que tu possèdes dans {game}', { game: name }),
      opens: false as const, run: () => openZen(game),
    };
  }

  /** « Installer … » : la boutique ouverte sur le jeu, puis l'installation guettée. */
  function openZenStore(game: ZenGameKey, getter: NonNullable<ZenSetup['getter']>): void {
    if (!openPinballFxStore(getter, { name: ZEN_GAMES[game].name })) return;
    zenUi[game].storeOpened = true;
    watchZenInstall(game);
    host.broadcast();
  }

  /**
   * Après « Installer … » : l'état du jeu relu toutes les 5 s (deux heures au plus) ; l'entonnoir,
   * s'il est affiché, se redessine à chaque changement (téléchargement, puis installé).
   */
  function watchZenInstall(game: ZenGameKey): void {
    const ui = zenUi[game];
    if (ui.watch) clearInterval(ui.watch);
    const state = () => {
      const s = (ui.now = zenSetup(game, host.dataDir));
      return s.install ? 'installed' : s.downloading ? 'downloading' : 'absent';
    };
    let last = state();
    const t0 = Date.now();
    ui.watch = setInterval(() => {
      const now = state();
      if (now !== last) {
        last = now;
        console.log(`${ZEN_GAMES[game].name} : ${now === 'installed' ? 'installé' : now === 'downloading' ? 'téléchargement en cours' : 'absent'}.`); // i18n-ignore : journal
        if (screen?.kind === 'addSource') host.broadcast();
      }
      if (now === 'installed' || Date.now() - t0 > 2 * 3600_000) {
        clearInterval(ui.watch);
        ui.watch = undefined;
        ui.storeOpened = false;
      }
    }, 5000);
    ui.watch.unref?.();
  }

  /** Vignettes des tables de Zen : adresse de la capture de VPS -> fichier reçu et vérifié. */
  const pinballFxThumbs = new Map<string, string>();
  /** Captures déjà demandées : une adresse en échec n'est pas redemandée à chaque dessin de l'écran. */
  const pinballFxAsked = new Set<string>();
  /** La base VPS a été demandée une fois (sans réseau, l'écran s'ouvre sans vignettes, sans redemander). */
  let pinballFxVpsTried = false;

  /** Écran des tables de chaque jeu : une fonction par jeu, pour que chacun garde sa place du curseur. */
  const zenListBuilders: Record<ZenGameKey, () => Built> = {
    pinballfx: () => buildZen('pinballfx'), pinballfx3: () => buildZen('pinballfx3'), pinballfxmidnight: () => buildZen('pinballfxmidnight'),
  };

  /**
   * Tables d'un jeu de Zen : Pinball FX, le catalogue de Zen ; Pinball FX3, les fichiers de tables
   * installés avec le jeu (toutes, achetées ou non). Valider ajoute la table au menu, ou ouvre sa
   * fiche si elle y est. Vignettes et médias viennent de la base VPS : téléchargée une fois (8 Mo),
   * gardée ensuite.
   */
  function openZen(game: ZenGameKey, focus?: string, at?: number): void {
    const ui = zenUi[game];
    if (game === 'pinballfxmidnight') {
      ui.now = zenSetup(game, host.dataDir);
      const items = midnightList();
      openCustom(zenListBuilders[game], focus === undefined ? at : Math.max(0, items.findIndex((entry) => entry.key === focus)));
      return;
    }
    // Vignettes rangées ou nettoyées depuis (dossier de réception) : redemandées. Le disque est lu
    // ici, à l'ouverture, jamais en dessinant l'écran (refait à chaque touche).
    for (const [url, local] of pinballFxThumbs) {
      if (fs.existsSync(local)) continue;
      pinballFxThumbs.delete(url);
      pinballFxAsked.delete(url);
    }
    // Pinball FX : où est le jeu, relu à chaque ouverture (dossier choisi, oublié ou débranché depuis).
    if (game === 'pinballfx') ui.now = zenSetup(game, host.dataDir);
    // FX3 : les fichiers du jeu relus à chaque ouverture (une mise à jour peut en ajouter).
    if (game === 'pinballfx3') {
      const tablesDir = (ui.now = zenSetup(game, host.dataDir)).install?.tablesDir;
      ui.list = tablesDir ? pinballFx3InstalledTables({ tablesDir }).map(zenFromPinballFx3) : [];
      ui.images = undefined;
      ui.local = zenLocalImages(tablesDir);
      for (const file of ui.local.values()) allowPreview(file);
    }
    const show = () => {
      // Tables que le catalogue ne relie pas à la base VPS : reconnues à leur titre exact (zen-media.ts).
      const db = vpsDb;
      if (db && zenList(game).some((fx) => !fx.vps)) {
        ui.list = zenList(game).map((fx) => withZenVps(db, fx));
        ui.images = undefined;
      }
      // Liste triée et captures de VPS calculées ici, à l'ouverture, pas au premier dessin.
      zenImageMap(game);
      const list = zenList(game);
      openCustom(zenListBuilders[game], focus === undefined ? at : Math.max(0, list.findIndex((x) => x.key === focus)));
    };
    if ((vpsLoaded && vpsDb) || pinballFxVpsTried || !layout()) return show();
    pinballFxVpsTried = true;
    void task(t('Base VPS…'), async () => {
      await vpsForImport().catch(() => undefined);
      show();
    });
  }

  /**
   * Captures de VPS des tables de la liste, par paquets dans l'ordre de la liste, sans bloquer
   * l'écran (une ligne sans vignette montre son icône) ; il se redessine à chaque paquet reçu.
   */
  function loadPinballFxThumbs(urls: string[]): void {
    const wanted = urls.filter((u) => !pinballFxAsked.has(u));
    if (!wanted.length) return;
    for (const u of wanted) pinballFxAsked.add(u);
    void (async () => {
      for (let i = 0; i < wanted.length; i += 12) {
        await mediaSearch.stagePreviews(wanted.slice(i, i + 12).map((url) => ({ url })), pinballFxThumbs, t('Vignettes'), { quiet: true, atOnce: 4 }).catch(() => undefined);
        for (const url of wanted.slice(i, i + 12)) {
          const local = pinballFxThumbs.get(url);
          if (local) allowPreview(local);
        }
        // Vignettes reçues : l'écran relit leurs adresses (kept).
        changed();
      }
    })();
  }

  /**
   * Vignette d'une table de Zen : sa capture reçue, sinon l'icône du jeu. Sans lecture du disque
   * (vérifiée à l'ouverture de l'écran ; une image disparue entre-temps montre l'icône).
   */
  function pinballFxThumb(url: string | undefined): string {
    const local = url ? pinballFxThumbs.get(url) : undefined;
    // L'adresse relève le fichier (sa date) : lue à l'ouverture de l'écran, gardée pour les touches qui suivent.
    return local ? kept(`vignette:${local}`, () => mediaUrl(local)) : 'pinball-app';
  }

  /** Image rangée par le joueur à côté de la table (FX3, data\steam), lue à l'ouverture de l'écran. */
  function zenLocalImage(fx: Pick<ZenTable, 'game' | 'key'>): string | undefined {
    return zenUi[fx.game].local?.get(fx.key.toLowerCase());
  }

  /** Capture de VPS d'une table, la version du même jeu d'abord (FX pour Pinball FX, FX3 pour FX3). */
  function zenVpsImage(fx: ZenTable): string | undefined {
    return vpsDb ? pinballFxVpsImage(vpsDb, fx, ZEN_GAMES[fx.game].vpsFormats) : undefined;
  }

  /** Capture de VPS de chaque table de l'écran : calculées une fois par base VPS. */
  function zenImageMap(game: ZenGameKey): Map<string, string> {
    const ui = zenUi[game];
    if (ui.images && ui.images.db === vpsDb) return ui.images.map;
    const map = new Map(zenList(game).flatMap((fx) => {
      const url = zenVpsImage(fx);
      return url ? [[fx.key, url] as const] : [];
    }));
    ui.images = { db: vpsDb, map };
    return map;
  }

  /** Qui chercher dans un pack reçu pour cette table : ses titres, et ce que le jeu en dit. */
  function zenTarget(fx: ZenTable, titles: string[]): { titles: string[]; pinballFx?: number; pinballFx3?: string } {
    return { titles, ...(fx.game === 'pinballfx' ? { pinballFx: Number(fx.key) } : fx.game === 'pinballfx3' ? { pinballFx3: fx.key } : {}) };
  }

  /**
   * Médias d'une table de Zen qu'on vient d'ajouter, en arrière-plan et suivis dans les
   * téléchargements : ceux de VPinMediaDB qui lui manquent (logo, fronton, DMD, vidéos), puis, sans
   * image du plateau, la capture de la table que donne VPS. Rien n'est remplacé.
   */
  async function fetchPinballFxMedias(fx: ZenTable, file: string, flash: string, types?: readonly MediaType[], picks?: ReadonlyMap<MediaType, FxElement>): Promise<void> {
    const ui = zenUi[fx.game];
    let installed = 0;
    let placed = false;
    let sites: SiteFill = { placed: [], missing: [], login: [] };
    const failed: string[] = [];
    // Choix de la fiche d'ajout : chaque type vient de la source choisie, et d'elle seule (un fronton
    // pris sur VPForums n'est pas pris de VPinMediaDB avant). Sans choix : toutes, dans l'ordre.
    const from = (source: FxElement['source']): readonly MediaType[] | undefined => (types && picks ? types.filter((type) => picks.get(type)?.source === source) : types);
    // L'image que le joueur a rangée à côté de la table (zen-media.ts) d'abord : rien à télécharger,
    // et la table a son image même sans jeu VPS.
    const localPlaced = placeZenLocalImage(fx, file, from('local'));
    // Le fronton du catalogue d'archive.org, quand c'est lui qui a été choisi sur la fiche d'ajout.
    let catalogPlaced = false;
    const catalog = picks?.get('Backglass');
    if (catalog?.source === 'catalog' && catalog.preview) {
      try {
        await mediaSearch.stagePreviews([catalog.preview], pinballFxThumbs, t('Vignettes'), { quiet: true });
        const staged = pinballFxThumbs.get(catalog.preview.url);
        const table = find(file);
        if (table && staged && fs.existsSync(staged)) catalogPlaced = Boolean(placeMissingMedia(table, infoFileFor(table, tablesDir()), 'Backglass', staged, { origin: PINBALLFX3_BACKGLASS_TITLE, url: PINBALLFX3_BACKGLASS_PAGE, ...(fx.vps ? { vpsId: fx.vps } : {}) }));
        if (!catalogPlaced) failed.push(t('fronton du catalogue pas reçu'));
      } catch (error) {
        failed.push((error as Error).message);
      }
    }
    const vps = fx.vps;
    if (vps) {
      try {
        const dbTypes = from('mediadb');
        const variants = picks ? [...picks.values()].flatMap((e) => (e.offer ? [e.offer.file.url] : [])) : undefined;
        const got = dbTypes?.length === 0 ? { installed: 0, failed: [] } : await mediaDownload.fillMissing([file], { quiet: true, ...(dbTypes ? { types: dbTypes } : {}), ...(variants ? { variants } : {}) });
        installed = got.installed;
        failed.push(...got.failed);
        const table = find(file);
        const url = (from('vps') ?? ['Playfield']).includes('Playfield') ? zenVpsImage(fx) : undefined;
        if (table && url) {
          await mediaSearch.stagePreviews([{ url }], pinballFxThumbs, t('Vignettes'), { quiet: true });
          const staged = pinballFxThumbs.get(url);
          if (staged) allowPreview(staged);
          if (staged && fs.existsSync(staged)) placed = Boolean(placeMissingMedia(table, infoFileFor(table, tablesDir()), 'Playfield', staged, { origin: 'VPS', url, vpsId: vps }));
        }
        // Ceux de VPinMediaDB et de VPS sont là : montrés tout de suite si les médias de la table sont
        // ouverts ; ceux des sites (attente, page à valider) suivent.
        const early = (localPlaced ? 1 : 0) + (catalogPlaced ? 1 : 0) + installed + (placed ? 1 : 0);
        if (early) {
          reloadTables(file);
          medias.refresh(file, { text: tn(early, '{n} média arrivé ; les autres sont en route (Téléchargements).', '{n} médias arrivés ; les autres sont en route (Téléchargements).'), tone: 'info' });
        }
        // Ce que VPinMediaDB n'a pas (une table propre à Zen, « Back to the Future Pinball ») : les
        // fiches que la base VPS rattache au jeu, comme « Médias du jeu » les propose.
        const now = find(file);
        const siteTypes = from('site');
        const hits = picks ? new Map([...picks].flatMap(([type, e]) => (e.hit ? [[type, jobKey(e.hit)] as const] : []))) : undefined;
        if (now && siteTypes?.length !== 0) sites = await fillFromVpsSites(now, vps, fx.title, siteTypes, hits);
      } catch (error) {
        failed.push((error as Error).message);
      }
    }
    // Pinball FX : aucune source n'a donné de fronton, il est fabriqué (logo sur plateau, pinballfx-backglass-ui.ts).
    const addedTable = fx.game === 'pinballfx' ? find(file) : undefined;
    if (addedTable) await pinballFxBackglass.afterAdd(addedTable);
    reloadTables(file);
    const siteNote = sites.placed.length ? `, ${sites.placed.join(', ')} des sites` : ''; // i18n-ignore : journal
    const loginNote = sites.login.length ? ` ; compte à connecter : ${sites.login.join(', ')}` : ''; // i18n-ignore : journal
    // Ce qui reste sans fichier, dit au journal (20/11/2026 : un fronton choisi, jamais rangé, sans trace).
    const missingNote = sites.missing.length ? ` ; sans fichier : ${sites.missing.join(', ')}` : ''; // i18n-ignore : journal
    console.log(`${ZEN_GAMES[fx.game].name} : médias de « ${fx.title} » : ${localPlaced ? `${localPlaced} du dossier du jeu, ` : ''}${catalogPlaced ? 'fronton du catalogue de FX3, ' : ''}${installed} de VPinMediaDB${placed ? ', image du plateau de VPS' : ''}${siteNote}${loginNote}${missingNote}${vps ? '' : ' (pas de jeu VPS)'}${failed.length ? ` ; non reçus : ${failed.join(' ; ')}` : ''}.`); // i18n-ignore : journal
    const n = (localPlaced ? 1 : 0) + (catalogPlaced ? 1 : 0) + installed + (placed ? 1 : 0) + sites.placed.length;
    // Les médias de la table ouverts (ouverts par l'ajout) : relus, avec le bilan et ce qu'il reste à faire là.
    const what = sites.missing.map((type) => lowerFirst(mediaTypeInfo(type).label)).join(', ');
    const arrived = tn(n, '{n} média arrivé.', '{n} médias arrivés.');
    medias.refresh(file, {
      text: sites.login.length
        ? `${arrived} ${t('Pour le reste ({missing}) : connecte ton compte {site} (Ajouter une table > Comptes des sites), ou choisis ce média pour en prendre un autre.', { missing: what, site: sites.login.join(', ') })}`
        : sites.missing.length || failed.length
          ? `${arrived} ${t('Sans fichier : {missing}. Choisis ce média pour en prendre un autre : sites, web ou fichier de ce PC.', { missing: what || failed.join(' ; ') })}`
          : arrived,
      tone: sites.missing.length || failed.length || sites.login.length ? 'warning' : 'ok',
    });
    if (ui.flash !== flash) return;
    const got = n
      ? tn(n, '« {title} » ajoutée au front-end, avec {n} média.', '« {title} » ajoutée au front-end, avec {n} médias.', { title: fx.title })
      : t('« {title} » ajoutée au front-end.', { title: fx.title });
    const missing = sites.missing.map((type) => lowerFirst(mediaTypeInfo(type).label)).join(', ');
    ui.flash = sites.login.length
      ? `${got} ${t('Pour le reste ({missing}) : connecte ton compte {site} (Ajouter une table > Comptes des sites), puis « Chercher les médias manquants » ici.', { missing, site: sites.login.join(', ') })}`
      : sites.missing.length
        ? `${got} ${t('Introuvable : {missing}. Valider ouvre sa fiche, « Médias du jeu » en cherche sur le web.', { missing })}`
        : got;
    host.broadcast();
  }

  /**
   * Range l'image que le joueur a posée à côté de la table (FX3, data\steam) comme son logo ou son image
   * de la table, si la table ne l'a pas encore et si ce type est voulu. Rend le type rangé.
   */
  function placeZenLocalImage(fx: ZenTable, file: string, types?: readonly MediaType[]): MediaType | undefined {
    const local = zenLocalImage(fx);
    const type = local ? zenLocalImageType(local) : undefined;
    const table = find(file);
    if (!local || !type || !table || (types && !types.includes(type))) return undefined;
    try {
      const done = placeMissingMedia(table, infoFileFor(table, tablesDir()), type, local, { origin: ZEN_GAMES[fx.game].name, url: local, ...(fx.vps ? { vpsId: fx.vps } : {}) });
      return done ? type : undefined;
    } catch (error) {
      console.log(`${ZEN_GAMES[fx.game].name} : image de « ${fx.title} » pas rangée (${(error as Error).message}).`); // i18n-ignore : journal
      return undefined;
    }
  }

  /** Médias de la fiche d'ajout d'une table de Zen, ceux de la roue d'abord. */
  const PINBALLFX_DETAIL_TYPES: MediaType[] = ['Wheel', 'Backglass', 'Playfield', 'DMD', 'FullDMD', 'Topper', 'Loading', 'GameHelp', 'GameInfo', 'Audio', 'AudioLaunch'];

  /** Un média de la fiche d'ajout : d'où il viendrait (rien : introuvable), et le site où se connecter. */
  interface FxElement {
    type: MediaType;
    /** catalog : image du catalogue de frontons de FX3 (archive.org), proposée sans s'imposer (20/11/2026). */
    source?: 'mediadb' | 'site' | 'vps' | 'local' | 'catalog';
    /** Image rangée par le joueur à côté de la table (source 'local'). */
    file?: string;
    offer?: MediaDbOffer;
    hit?: SiteHit;
    /** Fiche d'un site sans compte connecté : son nom. */
    login?: string;
    /** Fichier de la table dans une fiche déjà reçue (rien à télécharger). */
    received?: string;
    /** Nombre de jeux de la base VPS qui renvoient à cette fiche : au-delà d'un, un pack commun. */
    shared?: number;
    /** Aperçu distant (VPinMediaDB 1k, capture de VPS). */
    preview?: { url: string; md5?: string };
  }

  /**
   * Fiche d'ajout ouverte : la table, le média retenu pour chaque type, ceux qu'on prend (cochés par
   * défaut quand ils viennent sans compte), et tous les choix possibles de chaque type (20/11/2026 :
   * Valider sur une carte les montre, pour prendre une autre variante ou une autre fiche).
   */
  let pinballFxDetail: { fx: ZenTable; elements: FxElement[]; options: Map<MediaType, FxElement[]>; chosen: Set<MediaType>; bytes: number; unknown: number; previews: Map<string, string> } | undefined;

  /** Catalogue des frontons de FX3 (archive.org), lu une fois par démarrage ; vide si le réseau ne répond pas (réessayé ensuite). */
  let fx3Catalog: Promise<BackglassFile[]> | undefined;
  function fx3BackglassCatalog(): Promise<BackglassFile[]> {
    fx3Catalog ??= fetchBackglassCatalog().catch(() => {
      fx3Catalog = undefined;
      return [];
    });
    return fx3Catalog;
  }

  /**
   * Choisir une table d'un jeu de Zen (17/11/2026), comme une table VPX : sa fiche d'abord, avec
   * ses médias et leur provenance (VPinMediaDB, fiche d'un site rattachée par VPS, capture de
   * VPS), chacun pris ou laissé à Valider ; la table n'est ajoutée qu'à « Ajouter au front-end ».
   * Le disque et le réseau sont lus ici, à l'ouverture.
   */
  function openPinballFxDetail(fx: ZenTable, at = 0): void {
    void task(t('Médias de la table…'), async () => {
      const db = fx.vps ? await mediaDownload.forGames([fx.vps]) : undefined;
      const offers = fx.vps ? db?.games.get(fx.vps) : undefined;
      const game = fx.vps ? vpsDb?.games.find((g) => g.id === fx.vps) : undefined;
      const hits = game ? vpsSiteHits([game]).filter((h) => h.vps && !h.vps.pack) : [];
      const capture = zenVpsImage(fx);
      // L'image que le joueur a rangée à côté de la table : son logo ou une image de la table (zen-media.ts).
      const local = zenLocalImage(fx);
      const localType = local ? zenLocalImageType(local) : undefined;
      const elements: FxElement[] = [];
      const options = new Map<MediaType, FxElement[]>();
      // Catalogue des frontons de FX3, lu une fois (réseau) ; la table FX3 du même jeu pour Pinball FX.
      const catalogName = zenCatalogName(fx);
      const catalogFile = catalogName ? pinballFx3CatalogImage(await fx3BackglassCatalog(), catalogName) : undefined;
      const target = zenTarget(fx, [fx.title, ...(game ? [game.name] : [])]);
      const connected = new Map<string, boolean>();
      for (const type of PINBALLFX_DETAIL_TYPES) {
        // Tous les choix d'un type, le retenu d'office en tête : VPinMediaDB (chaque variante : image,
        // vidéo…), l'image rangée par le joueur, la capture de VPS, puis les fiches des sites.
        const list: FxElement[] = [];
        for (const offer of (offers?.variants ?? offers?.offers ?? []).filter((o) => o.type === type)) {
          const preview = offer.preview ?? (offer.kind === 'image' ? offer.file : undefined);
          list.push({ type, source: 'mediadb', offer, ...(preview ? { preview } : {}) });
        }
        if (local && type === localType) list.push({ type, source: 'local', file: local });
        if (type === 'Playfield' && capture) list.push({ type, source: 'vps', preview: { url: capture } });
        // Fiches des sites (17/11/2026) : celles déjà reçues qui ont le fichier de la table d'abord (rien
        // à télécharger, aperçu réel) ; une reçue sans lui est écartée ; puis celles à télécharger.
        const received: FxElement[] = [];
        const toFetch: FxElement[] = [];
        for (const hit of SITE_FILL_TYPES.includes(type) ? hits.filter((h) => h.vps!.types.includes(type)) : []) {
          const receipt = mediaSites.receipt(jobKey(hit));
          if (receipt) {
            const named = pickNamedMedia(receipt.files, type, target);
            if (!named) continue;
            allowPreview(named.file);
            received.push({ type, source: 'site', hit, received: named.file, shared: sharedBy(hit) });
            continue;
          }
          if (!connected.has(hit.site)) connected.set(hit.site, (await mediaSites.state(hit.site)).connected);
          toFetch.push({ type, source: 'site', hit, shared: sharedBy(hit), ...(connected.get(hit.site) ? {} : { login: mediaSite(hit.site).name }) });
        }
        list.push(...received, ...toFetch);
        // Le fronton du catalogue d'archive.org, en dernier : un choix de plus, jamais pris d'office.
        if (type === 'Backglass' && catalogFile) list.push({ type, source: 'catalog', preview: { url: backglassDownloadUrl(catalogFile), ...(catalogFile.md5 ? { md5: catalogFile.md5 } : {}) } });
        if (list.length) {
          options.set(type, list);
          elements.push(list[0]!);
        }
        // Ceux de la roue restent montrés, introuvables : on sait ce qui manquera.
        else if (type === 'Wheel' || type === 'Backglass' || type === 'Playfield') elements.push({ type });
      }
      const all = [...options.values()].flat();
      const previews = new Map<string, string>();
      const wanted = all.flatMap((e) => (e.preview ? [e.preview] : []));
      if (wanted.length) await mediaSearch.stagePreviews(wanted, previews, t('Vignettes'), { quiet: true, atOnce: 4 }).catch(() => undefined);
      // Fiches à télécharger propres à la table : leur page est lue (capture de l'auteur, taille),
      // l'écran se redessine à son arrivée. Un pack commun à plusieurs tables n'a pas d'aperçu trompeur.
      void mediaSites.stageThumbs(all.flatMap((e) => (e.hit && !e.received ? [e.hit] : []))).catch(() => undefined);
      pinballFxDetail = {
        fx,
        elements,
        options,
        // Pris d'office : ce qui ne télécharge rien d'un site (VPinMediaDB, capture VPS, fichier déjà
        // reçu). Une fiche à télécharger ouvre la page du site et compte dans son quota : on la choisit.
        chosen: new Set(elements.filter((e) => e.source && e.source !== 'catalog' && (e.source !== 'site' || e.received)).map((e) => e.type)),
        bytes: offers?.bytes ?? 0,
        unknown: offers?.unknown ?? 0,
        previews,
      };
      openCustom(buildPinballFxDetail, at);
    });
  }

  /**
   * Ce qu'une fiche de site fera si on la prend (17/11/2026) : déjà reçue, rien ; sinon sa taille,
   * le pack commun dont la table ne prend qu'un fichier, la page du site ouverte le temps de son
   * attente et le quota du jour ; sans compte, où se connecter.
   */
  function siteExtra(e: FxElement): string[] {
    const site = mediaSite(e.hit!.site).name;
    if (e.received) return [t('Déjà reçu : « {file} », rien à télécharger', { file: path.basename(e.received) })];
    const fiche = mediaSites.fiche(e.hit!);
    const bytes = typeof fiche === 'object' ? parseSizeText(fiche.size) : undefined;
    return [
      ...(e.shared && e.shared > 1 ? [t('Pack commun à {n} tables : Cyber Pinball n’y prend que le fichier de celle-ci.', { n: e.shared })] : []),
      ...(bytes ? [t('{size} à télécharger', { size: formatSize(bytes) })] : []),
      e.login
        ? t('Connecte ton compte : Ajouter une table > Comptes des sites.')
        : t('Pris : la page de {site} s’ouvre le temps de son attente, et le fichier compte dans ton quota du jour sur ce site.', { site }),
    ];
  }

  /** Aperçu d'une fiche de site : le fichier reçu ; sinon la capture de sa page, jamais celle d'un pack commun (elle montrerait une autre table). */
  function siteThumb(e: FxElement, label: string): MediaThumb {
    if (e.received) return { kind: 'image', url: mediaUrl(e.received), rotation: 0 };
    if (e.shared && e.shared > 1) return { kind: 'fallback', rotation: 0, text: t('Pack de {n} tables', { n: e.shared }) };
    const shot = mediaSites.hitThumb(e.hit!);
    if (shot.file) {
      allowPreview(shot.file);
      return { kind: 'image', url: mediaUrl(shot.file), rotation: 0 };
    }
    return shot.pending ? { kind: 'fallback', rotation: 0, text: t('Aperçu en route…'), pending: true } : { kind: 'fallback', rotation: 0, text: label };
  }

  /** Jeux de la base VPS qui renvoient à la fiche de ce résultat (logos, toppers, frontons, packs). */
  function sharedBy(hit: SiteHit): number {
    let n = 0;
    for (const g of vpsDb?.games ?? []) {
      const lists = [g.wheelArtFiles, g.topperFiles, g.b2sFiles, g.mediaPackFiles];
      if (lists.some((list) => (list ?? []).some((f) => (f.urls ?? []).some((u) => { const ref = siteFileRef(u.url); return ref?.site === hit.site && ref.id === hit.id; })))) n++;
    }
    return n;
  }

  /** Ce que la fiche dit de la table dans son jeu : « Pinball FX, table n° 156 », « Pinball FX3, fichier « WMS_Fish_Tales » ». */
  function zenTableFacts(fx: Pick<ZenTable, 'game' | 'key'>): string {
    if (fx.game === 'pinballfxmidnight') return t('{game}, table n° {n}', { game: ZEN_GAMES[fx.game].name, n: fx.key });
    return fx.game === 'pinballfx' ? t('Pinball FX, table n° {n}', { n: fx.key }) : t('Pinball FX3, fichier « {name} »', { name: fx.key });
  }

  function buildPinballFxDetail(): Built {
    const d = pinballFxDetail!;
    const { fx } = d;
    const name = ZEN_GAMES[fx.game].name;
    const back = () => openZen(fx.game, fx.key);
    const thumbOf = (e: FxElement | undefined, text: string): MediaThumb => {
      const local = e?.file ?? (e?.preview ? d.previews.get(e.preview.url) : undefined);
      return local ? { kind: 'image', url: mediaUrl(local), rotation: 0 } : { kind: 'fallback', rotation: 0, text };
    };
    const actions: Action[] = [];
    const n = d.chosen.size;
    const fromDb = d.elements.filter((e) => e.source === 'mediadb' && d.chosen.has(e.type)).length;
    actions.push({
      label: t('Ajouter au front-end'),
      detail: n
        ? [tn(n, 'avec {n} média', 'avec {n} médias'), fromDb && d.bytes ? t('environ {size} depuis VPinMediaDB', { size: formatSize(d.bytes) }) : undefined].filter(Boolean).join(' · ')
        : t('sans média : le titre seul sur la roue'),
      tone: 'ok',
      icon: 'table-add',
      key: `${fx.game}:add`,
      run: () => addPinballFx(fx, [...d.chosen]),
    });
    const cards: MediaCard[] = [
      {
        title: t('Table'),
        state: { label: name, tone: 'ok' },
        facts: zenTableFacts(fx),
        extra: [
          t('Jouée par {game} : elle s’achète dans le jeu, Cyber Pinball ne peut pas vérifier que tu l’as.', { game: name }),
          ...(fx.williams ? [t('Lancée dans son mode classique : les règles de la machine, sans les améliorations de Zen.')] : []),
        ],
        thumb: thumbOf(d.elements.find((e) => e.source === 'local') ?? d.elements.find((e) => e.source === 'vps') ?? d.elements.find((e) => e.type === 'Playfield'), fx.title),
      },
    ];
    // Les introuvables sur une seule carte, en haut sous la table : rien à y choisir, elle doit se
    // voir sans défiler (une carte sans action plus bas resterait hors d'atteinte des boutons).
    const lost = d.elements.filter((e) => !e.source);
    if (lost.length) {
      cards.push({
        title: t('Introuvable'),
        state: { label: lost.map((e) => mediaTypeInfo(e.type).label).join(', '), tone: 'quiet' },
        facts: t('Ni VPinMediaDB ni la base VPS : après l’ajout, « Médias du jeu » en cherche sur le web'),
        thumb: { kind: 'fallback', rotation: 0, text: t('Introuvable') },
      });
    }
    for (const e of d.elements.filter((x) => x.source)) {
      const label = mediaTypeInfo(e.type).label;
      const on = d.chosen.has(e.type);
      const others = (d.options.get(e.type)?.length ?? 1) - 1;
      const card = fxMediaCard(d, e, on ? { label: t('Pris'), tone: 'ok' } : e.login ? { label: t('Compte {site} nécessaire', { site: e.login }), tone: 'warning' } : { label: t('Laissé'), tone: 'quiet' });
      if (others) card.extra = [...(card.extra ?? []), tn(others, 'Valider : {n} autre choix pour ce média', 'Valider : {n} autres choix pour ce média')];
      card.action = actions.length;
      actions.push({
        // Plusieurs choix : Valider les montre (prendre celui-ci, un autre, ou laisser). Un seul : prendre ou laisser.
        label: others ? t('{type} : choisir', { type: label }) : on ? t('{type} : laisser', { type: label }) : t('{type} : prendre', { type: label }),
        key: `${fx.game}:media:${e.type}`,
        run: () => {
          if (others) return openCustom(() => buildPinballFxChoice(e.type), 0);
          if (on) d.chosen.delete(e.type);
          else d.chosen.add(e.type);
          host.broadcast();
        },
      });
      cards.push(card);
    }
    actions.push({ label: t('Retour à la liste'), icon: 'back', key: 'back', run: back });
    return {
      heading: fx.title,
      icon: 'pinball-app',
      subheading: [fx.manufacturer, fx.year, t('{game} (bêta)', { game: name })].filter(Boolean).join(' · '),
      lead: t('Valider sur un média : le prendre, le laisser ou en choisir un autre. « Ajouter au front-end » ajoute la table ; ses médias arrivent ensuite en arrière-plan (Téléchargements). Rien n’est écrit avant.'),
      sections: [],
      actions,
      back,
      media: { cards },
    };
  }

  /** Carte d'un média de la fiche d'ajout, ou d'un de ses choix : d'où il vient, son aperçu ; l'état est donné. */
  function fxMediaCard(d: NonNullable<typeof pinballFxDetail>, e: FxElement, state: MediaCard['state']): MediaCard {
    const label = mediaTypeInfo(e.type).label;
    const local = e.file ?? (e.preview ? d.previews.get(e.preview.url) : undefined);
    return {
      title: label,
      code: `(${e.type})`,
      state,
      facts:
        e.source === 'mediadb'
          ? t('VPinMediaDB · {kind}', { kind: mediaDbOfferLabel(e.offer!) })
          : e.source === 'vps'
            ? t('Capture de la table, base VPS')
            : e.source === 'local'
              ? t('Image du dossier du jeu : « {file} »', { file: path.basename(e.file!) })
              : e.source === 'catalog'
                ? t('Catalogue « {title} » (archive.org), créé par des joueurs', { title: PINBALLFX3_BACKGLASS_TITLE })
                : t('{site} : {title}', { site: mediaSite(e.hit!.site).name, title: e.hit!.title }),
      ...(e.source === 'site' ? { extra: siteExtra(e) } : {}),
      thumb: e.source === 'site' ? siteThumb(e, label) : local ? { kind: 'image', url: mediaUrl(local), rotation: 0 } : { kind: 'fallback', rotation: 0, text: label },
    };
  }

  /**
   * Les choix d'un média de la fiche d'ajout (20/11/2026) : chaque variante de VPinMediaDB, l'image
   * du dossier du jeu, la capture de VPS, chaque fiche des sites. Valider en prend un : il remplace
   * celui de la fiche, qui le prend ; « Laisser ce média » l'écarte. Rien n'est écrit ici.
   */
  function buildPinballFxChoice(type: MediaType): Built {
    const d = pinballFxDetail!;
    const label = mediaTypeInfo(type).label;
    const list = d.options.get(type) ?? [];
    const current = d.elements.find((e) => e.type === type);
    const on = d.chosen.has(type);
    // Retour sur la carte de ce média dans la fiche (l'action 0 est « Ajouter au front-end »).
    const back = () => openCustom(buildPinballFxDetail, 1 + Math.max(0, d.elements.filter((x) => x.source).findIndex((x) => x.type === type)));
    const actions: Action[] = [];
    const cards: MediaCard[] = list.map((e, i) => {
      const card = fxMediaCard(
        d,
        e,
        e === current
          ? on
            ? { label: t('Pris'), tone: 'ok' }
            : { label: t('Laissé'), tone: 'quiet' }
          : e.login
            ? { label: t('Compte {site} nécessaire', { site: e.login }), tone: 'warning' }
            : { label: t('Autre choix'), tone: 'quiet' },
      );
      card.action = actions.length;
      actions.push({
        label: e === current && on ? t('Garder celui-ci') : t('Prendre celui-ci'),
        key: `${d.fx.game}:choice:${type}:${i}`,
        run: () => {
          d.elements = d.elements.map((x) => (x.type === type ? e : x));
          d.chosen.add(type);
          back();
        },
      });
      return card;
    });
    if (on)
      actions.push({
        label: t('Laisser ce média'),
        detail: t('La table sera ajoutée sans {type}', { type: lowerFirst(label) }),
        key: `${d.fx.game}:choice:${type}:leave`,
        run: () => {
          d.chosen.delete(type);
          back();
        },
      });
    actions.push({ label: t('Retour à la fiche'), icon: 'back', key: 'back', run: back });
    return {
      heading: t('{type} : choisir', { type: label }),
      icon: 'pinball-app',
      subheading: [d.fx.title, tn(list.length, '{n} choix possible', '{n} choix possibles')].join(' · '),
      lead: t('Valider sur un choix : il remplace celui de la fiche. Les autres médias ne changent pas, rien n’est écrit avant « Ajouter au front-end ».'),
      sections: [],
      actions,
      back,
      media: { cards },
    };
  }

  /** « Ajouter au front-end » : la fiche de la table écrite, puis les médias choisis, en arrière-plan. */
  function addPinballFx(fx: ZenTable, types: MediaType[]): void {
    const ui = zenUi[fx.game];
    const added = addZenTable(tablesDir(), fx);
    // Le choix fait pour chaque type (variante de VPinMediaDB, fiche d'un site…), pas celui par défaut.
    const picks = new Map((pinballFxDetail?.fx === fx ? pinballFxDetail.elements : []).filter((e) => e.source && types.includes(e.type)).map((e) => [e.type, e] as const));
    console.log(`${ZEN_GAMES[fx.game].name} : table ${fx.key} (${fx.title}) ajoutée au front-end, ${added.id} ; médias choisis : ${types.map((type) => `${type}${picks.get(type)?.source ? ` (${picks.get(type)!.source})` : ''}`).join(', ') || 'aucun'}.`); // i18n-ignore : journal
    ui.flash = (fx.vps || zenLocalImage(fx)) && types.length ? t('« {title} » ajoutée au front-end : ses médias arrivent (Téléchargements).', { title: fx.title }) : t('« {title} » ajoutée au front-end.', { title: fx.title });
    reloadTables(added.file);
    if (types.length) void fetchPinballFxMedias(fx, added.file, ui.flash, types, picks);
    pinballFxDetail = undefined;
    // Comme une table VPX (20/11/2026) : ses médias s'ouvrent aussitôt, écran par écran. Ceux choisis s'y
    // affichent à leur arrivée ; chacun se remplace (VPinMediaDB, sites, web, fichier de ce PC), se
    // règle et s'enregistre là. Avant, l'ajout revenait à la liste sans rien montrer de ce qui était rangé.
    const table = find(added.file);
    if (!table) return openZen(fx.game, fx.key);
    sheetReturn = () => openZen(fx.game, fx.key);
    medias.open(table, {
      text: types.length
        ? t('« {title} » ajoutée au front-end. Ses médias choisis arrivent en arrière-plan et s’affichent ici à leur arrivée. Choisis un média pour en prendre un autre ou le régler.', { title: fx.title })
        : t('« {title} » ajoutée au front-end, sans média. Choisis un média pour en prendre un : VPinMediaDB, sites, web ou fichier de ce PC.', { title: fx.title }),
      tone: 'ok',
    });
  }

  /**
   * « Chercher les médias manquants » : pour chaque table de ce jeu de Zen dans le front-end, ce qui
   * lui manque, de VPinMediaDB puis des fiches des sites rattachées par VPS, l'une après l'autre en
   * arrière-plan ; le détail de l'entrée dit l'avancée, puis le bilan.
   */
  async function huntPinballFxMedias(game: ZenGameKey, entries: TableEntry[]): Promise<void> {
    const ui = zenUi[game];
    if (ui.hunt === t('Recherche en cours…')) return;
    ui.hunt = t('Recherche en cours…');
    host.broadcast();
    let count = 0;
    const login = new Set<string>();
    const missing = new Set<MediaType>();
    for (const entry of entries) {
      const fx = zenTableOfEntry(entry);
      if (!fx) continue;
      // L'image rangée à côté de la table d'abord ; une table ajoutée avant que son jeu VPS soit connu
      // (catalogue complété le 20/11/2026) reçoit ensuite les médias de VPS.
      if (placeZenLocalImage(fx, entry.file)) count++;
      if (!fx.vps) {
        reloadTables(entry.file);
        continue;
      }
      try {
        count += (await mediaDownload.fillMissing([entry.file], { quiet: true })).installed;
        const table = find(entry.file);
        if (table) {
          const got = await fillFromVpsSites(table, fx.vps, fx.title);
          count += got.placed.length;
          for (const s of got.login) login.add(s);
          for (const m of got.missing) missing.add(m);
        }
      } catch (error) {
        console.log(`${ZEN_GAMES[game].name} : médias manquants de « ${fx.title} » : ${(error as Error).message}.`); // i18n-ignore : journal
      }
      reloadTables(entry.file);
    }
    const got = tn(count, '{n} média reçu', '{n} médias reçus');
    const what = [...missing].map((type) => lowerFirst(mediaTypeInfo(type).label)).join(', ');
    ui.hunt = login.size
      ? `${got} · ${t('le reste ({missing}) demande ton compte {site} : Ajouter une table > Comptes des sites', { missing: what, site: [...login].join(', ') })}`
      : missing.size
        ? `${got} · ${t('introuvable : {missing}', { missing: what })}`
        : got;
    console.log(`${ZEN_GAMES[game].name} : médias manquants : ${ui.hunt}.`); // i18n-ignore : journal
    host.broadcast();
  }

  /** Ce que les fiches des sites ont donné à une table : types placés, encore manquants, sites où se connecter. */
  interface SiteFill {
    placed: MediaType[];
    missing: MediaType[];
    login: string[];
  }

  /** Médias de menu qu'une table de Zen reçoit des sites : logo, fronton, topper (pas les packs entiers). */
  const SITE_FILL_TYPES: MediaType[] = ['Wheel', 'Backglass', 'Topper'];

  /**
   * Les types encore absents (logo, fronton, topper) depuis les fiches de VPUniverse ou de VPForums
   * que la base VPS rattache à ce jeu (17/11/2026) : une fiche par type, avec le compte de
   * l'utilisateur (sans compte : rien n'est demandé, le site est rendu pour le message). Un pack de
   * logos reçu une fois sert à toutes les tables : le fichier au nom de la table y est pris
   * (pickNamedMedia), jamais un fichier deviné. Rien n'est remplacé (placeMissingMedia).
   */
  async function fillFromVpsSites(table: TableEntry, vpsId: string, title: string, types?: readonly MediaType[], chosen?: ReadonlyMap<MediaType, string>): Promise<SiteFill> {
    const out: SiteFill = { placed: [], missing: [], login: [] };
    const game = vpsDb?.games.find((g) => g.id === vpsId);
    const have = new Set(scanTableMedias(table).map((m) => m.type));
    const wanted = SITE_FILL_TYPES.filter((type) => !have.has(type) && (!types || types.includes(type)));
    if (!game || !wanted.length) return out;
    const hits = vpsSiteHits([game]).filter((h) => h.vps && !h.vps.pack);
    const zen = zenTableOfEntry(table);
    for (const type of wanted) {
      const offers = hits.filter((h) => h.vps!.types.includes(type));
      // La fiche choisie sur la fiche d'ajout ; sinon une déjà reçue d'abord (un pack de logos de Zen
      // sert à toutes les tables).
      const key = chosen?.get(type);
      const hit = (key ? offers.find((h) => jobKey(h) === key) : undefined) ?? offers.find((h) => mediaSites.receipt(jobKey(h))) ?? offers[0];
      if (!hit) {
        out.missing.push(type);
        continue;
      }
      if (!mediaSites.receipt(jobKey(hit)) && !(await mediaSites.state(hit.site)).connected) {
        out.missing.push(type);
        const site = mediaSite(hit.site).name;
        if (!out.login.includes(site)) out.login.push(site);
        continue;
      }
      const receipt = mediaSites.receipt(jobKey(hit)) ?? (await receiveSiteFile(hit, type));
      const titles = [title, game.name];
      const pick = receipt ? pickNamedMedia(receipt.files, type, zen ? zenTarget(zen, titles) : { titles }) : undefined;
      const done = pick && placeMissingMedia(table, infoFileFor(table, tablesDir()), type, pick.file, { origin: mediaSite(hit.site).name, url: hit.url, vpsId, ...(hit.author ? { author: hit.author } : {}) });
      (done ? out.placed : out.missing).push(type);
    }
    return out;
  }

  /** Une fiche mise dans la file de son site, attendue jusqu'à sa réception (ou son échec, ou 20 min). */
  async function receiveSiteFile(hit: SiteHit, type: MediaType): Promise<SiteReceipt | undefined> {
    const key = mediaSites.enqueue(hit, type).key;
    const end = Date.now() + 20 * 60_000;
    while (Date.now() < end) {
      const job = mediaSites.job(key);
      if (!job || job.state === 'failed' || job.cancelled) return undefined;
      if (job.state === 'received') return mediaSites.receipt(key);
      await new Promise((r) => setTimeout(r, 2000));
    }
    return undefined;
  }

  /** Tables de l'écran d'un jeu : le catalogue de Zen (Pinball FX) ; les fichiers installés (FX3, lus à l'ouverture). */
  function zenList(game: ZenGameKey): ZenTable[] {
    const ui = zenUi[game];
    ui.list ??= game === 'pinballfx' ? [...PINBALLFX_TABLES].sort((a, b) => a.title.localeCompare(b.title, 'fr')).map(zenFromPinballFx) : [];
    return ui.list;
  }

  function midnightList(): ZenTable[] {
    const tables = new Map(zenCatalog('pinballfxmidnight').map((entry) => [entry.key, entry]));
    for (const entry of host.tables()) {
      if (entry.emulator !== 'pinballfxmidnight') continue;
      const table = zenTableOfEntry(entry);
      if (table) tables.set(table.key, { ...table, title: entry.title });
    }
    return [...tables.values()].sort((a, b) => a.title.localeCompare(b.title));
  }

  function addMidnight(table: ZenTable): void {
    const game = 'pinballfxmidnight';
    const added = addZenTable(tablesDir(), table);
    host.reload(added.file);
    sheetReturn = () => openZen(game, table.key);
    openSheet(find(added.file) ?? added);
  }

  function askMidnightId(): void {
    const game = 'pinballfxmidnight';
    openPrompt(t('Ajouter par numéro de table'), t('Numéro de table Steam'), '', (value) => {
      if (value === undefined) return openZen(game);
      const table = zenTable(game, value.trim());
      if (table) {
        try {
          addMidnight(table);
        } catch (error) {
          actionFailed(error, () => openZen(game));
        }
        return;
      }
      zenUi[game].flash = t('Le numéro de table doit être un entier positif.');
      openZen(game);
    }, t('Entre le numéro de table utilisé par Pinball FX Midnight.'));
  }

  function buildZen(game: ZenGameKey): Built {
    const ui = zenUi[game];
    const name = ZEN_GAMES[game].name;
    const back = () => {
      ui.flash = undefined;
      openAdd();
    };
    const present = new Map(host.tables().flatMap((x) => {
      const key = x.emulator === game ? zenEntryKey(x) : undefined;
      return key === undefined ? [] : [[key, x] as const];
    }));
    const actions: Action[] = [];
    const midnight = game === 'pinballfxmidnight';
    const list = midnight ? midnightList() : zenList(game);
    const images = midnight ? new Map<string, string>() : zenImageMap(game);
    loadPinballFxThumbs([...images.values()]);
    const rows: Row[] = list.map((fx) => {
      const entry = present.get(fx.key);
      const action =
        actions.push({
          label: fx.title,
          key: `${game}:${fx.key}`,
          run: () => {
            if (entry) {
              sheetReturn = () => openZen(game, fx.key);
              openSheet(entry);
              return;
            }
            if (midnight) {
              addMidnight(fx);
              return;
            }
            // Comme une table VPX (17/11/2026) : la fiche de la table et ses médias à choisir d'abord ;
            // elle n'est ajoutée qu'à « Ajouter au front-end ».
            openPinballFxDetail(fx);
          },
        }) - 1;
      return {
        text: fx.title,
        detail: [fx.manufacturer, fx.year, ...(game === 'pinballfx3' && fx.unknown ? [fx.key] : [])].filter(Boolean).join(' · '),
        badges: entry ? [t('Dans le front-end')] : [],
        tone: entry ? 'ok' : undefined,
        // L'image rangée par le joueur à côté de la table d'abord, sinon la capture de VPS.
        thumb: zenLocalImage(fx) ? kept(`vignette:${zenLocalImage(fx)}`, () => mediaUrl(zenLocalImage(fx)!)) : pinballFxThumb(images.get(fx.key)),
        thumbIcon: 'pinball-app',
        action,
        pick: true,
      };
    });
    // Tables déjà dans le front-end (ajoutées avant, ou compte d'un site connecté depuis) : leurs
    // médias absents, cherchés de nouveau en arrière-plan. Sans lecture du disque ici (écran refait à chaque touche).
    if (midnight) actions.push({ label: t('Ajouter par numéro de table'), icon: 'table-add', key: 'midnight:number', run: askMidnightId });
    if (present.size && !midnight)
      actions.push({
        label: t('Chercher les médias manquants'),
        detail: ui.hunt ?? t('Logo, fronton, topper, vidéos… des tables de {game} déjà dans le front-end', { game: name }),
        icon: 'image-download',
        key: `${game}:missing`,
        run: () => void huntPinballFxMedias(game, [...present.values()]),
      });
    // FX3 : l'installer par Steam s'il manque, et le dossier du jeu choisi à la main (pinballfx3-folder-ui.ts).
    const fx3Setup = game === 'pinballfx3' ? zenNow(game) : undefined;
    if (fx3Setup && !fx3Setup.install && !fx3Setup.downloading && fx3Setup.getter) {
      const getter = fx3Setup.getter;
      actions.push({
        label: t('Installer {game}', { game: name }),
        detail: ui.storeOpened ? t('Ouvert dans {store} : installe-le là-bas, ses tables apparaissent ici ensuite', { store: 'Steam' }) : t('Ouvre {store} sur son installation ; tu y achètes le jeu et ses tables', { store: 'Steam' }),
        icon: 'download',
        key: `${game}:install`,
        opens: false as const, run: () => openZenStore(game, getter),
      });
    }
    if (fx3Setup) actions.push(...pinballFx3Folder.actions(fx3Setup));
    // Pinball FX et Midnight : l'installer par leur boutique s'il manque, et le dossier du jeu choisi à la main (pinballfx-folder-ui.ts).
    const fxSetup = game === 'pinballfx' || midnight ? zenNow(game) : undefined;
    const fxFolder = midnight ? midnightFolder : pinballFxFolder;
    if (fxSetup && !fxSetup.install && !fxSetup.downloading && fxSetup.getter) {
      const getter = fxSetup.getter;
      const store = getter.store === 'epic' ? 'Epic' : 'Steam';
      actions.push({
        label: t('Installer {game}', { game: name }),
        detail: ui.storeOpened ? t('Ouvert dans {store} : installe-le là-bas, ses tables apparaissent ici ensuite', { store }) : t('Ouvre {store} sur son installation ; tu y achètes le jeu et ses tables', { store }),
        icon: 'download',
        key: `${game}:install`,
        opens: false as const, run: () => openZenStore(game, getter),
      });
    }
    if (fxSetup) actions.push(...fxFolder.actions(fxSetup));
    if (game === 'pinballfx' && present.size) actions.push(...pinballFxBackglass.actions());
    const dofLinxAction = dofLinxUi.action(() => openZen(game));
    if (dofLinxAction) actions.push(dofLinxAction);
    actions.push({ label: t('Retour'), icon: 'back', key: 'back', run: back });
    const inMenu = present.size;
    // FX3 : toutes les tables sont installées, achetées ou non ; le lancement direct demande le mode
    // borne, activé une fois dans le jeu (plus de code à demander à Zen depuis le 4 novembre 2024).
    const lead =
      midnight
        ? t('Valider ajoute une table ou ouvre sa fiche. Choisis une table que tu possèdes sur Steam et règle les écrans dans le mode borne du jeu.')
        : game === 'pinballfx'
        ? t('Valider : ajouter au front-end une table que tu possèdes dans Pinball FX. Une table déjà dans le front-end : Valider ouvre sa fiche. Les écrans et le DMD se règlent dans le mode borne de Pinball FX.')
        : t('Valider : ajouter au front-end une table que tu possèdes dans {game}. Le jeu installe toutes ses tables, même celles que tu n’as pas achetées : Cyber Pinball ne peut pas savoir lesquelles sont à toi. Mode borne : à activer une fois dans le jeu (icône de borne à côté du profil), sans code à demander à Zen ; aide de Zen : {url}.', { game: name, url: PINBALLFX3_CABINET_HELP_URL.replace(/^https:\/\/(www\.)?/, '') });
    return {
      heading: t('Tables de {game}', { game: name }),
      icon: 'table-add',
      subheading: [t('Bêta : {game} est en phase de test dans Cyber Pinball', { game: name }), inMenu ? tn(inMenu, '{n} table dans le front-end', '{n} tables dans le front-end') : undefined].filter(Boolean).join(' · '),
      lead: ui.flash ?? (fxSetup ? fxFolder.notice() : pinballFx3Folder.notice()) ?? lead,
      sections: [
        ...(fx3Setup ? [{ title: name, rows: pinballFx3Folder.rows(fx3Setup) }] : []),
        ...(fxSetup ? [{ title: name, rows: fxFolder.rows(fxSetup) }] : []),
        // DOFLinx (doflinx-ui.ts) : s'il est installé, ou si la borne a des LED ou des retours à lui confier.
        ...(() => {
          const dof = dofLinxUi.rows(game, (fxSetup ?? fx3Setup)?.install?.gameDir);
          return dof.length ? [{ title: t('LED et retours de la borne'), rows: dof }] : [];
        })(),
        {
          title: tn(rows.length, '{n} table', '{n} tables'),
          rows: rows.length
            ? rows
            : [
                fx3Setup && !fx3Setup.install
                  ? { text: t('Aucune table à lister'), detail: t('Installe {game} avec Steam, ou choisis le dossier du jeu : ses tables apparaissent ici.', { game: name }), tone: 'quiet' }
                  : fx3Setup?.install?.store === 'folder'
                    ? { text: t('Aucune table trouvée'), detail: t('Le dossier des tables du dossier choisi est vide ou illisible : {dir}.', { dir: fx3Setup.install.tablesDir ?? '' }), tone: 'quiet' }
                    : { text: t('Aucune table trouvée'), detail: t('Le dossier des tables de {game} est vide ou illisible : vérifie le jeu dans Steam (Propriétés > Fichiers installés > Vérifier).', { game: name }), tone: 'quiet' },
              ],
        },
      ],
      actions,
      back,
    };
  }

  /** « 4 fichiers de table déjà reçus » : ce que l'entonnoir peut reprendre sans rien télécharger. */
  /** Lu à l'ouverture de l'écran qui le montre (Ajouter une table), gardé pour les touches qui suivent. */
  function downloadsDetail(): string {
    return kept('downloads-detail', readDownloadsDetail);
  }

  function readDownloadsDetail(): string {
    const filter = tableFilter();
    const n = inventoryOf(false).filter((e) => filter.extensions.includes(path.extname(e.name).slice(1).toLowerCase())).length;
    return n ? tn(n, 'Téléchargements de Cyber Pinball : {n} fichier, sans le télécharger de nouveau', 'Téléchargements de Cyber Pinball : {n} fichiers, sans les télécharger de nouveau') : t('Téléchargements de Cyber Pinball : rien pour le moment');
  }

  function listImport(): string[] {
    return kept('import', readImport);
  }

  function readImport(): string[] {
    try {
      return fs.readdirSync(layout()!.import).filter((n) => !n.startsWith('.'));
    } catch {
      return [];
    }
  }

  /**
   * Choisir des fichiers (ou un dossier) pour l'ajout, dans le sélecteur de Cyber Pinball : les
   * téléchargements de Cyber Pinball d'abord quand ils ont ce qu'il faut. `journey` : fichier
   * choisi pour une table à qui il manque quelque chose ; son parcours reprend après l'installation.
   */
  async function pick(kind: 'files' | 'folder' | 'downloads' | 'rom', journey?: string): Promise<void> {
    const request: Omit<PickRequest, 'done' | 'cancel'> =
      kind === 'folder'
        ? { title: t('Choisir un dossier'), icon: 'folder', purpose: tLater('Ajout d’une table'), mode: 'folder' }
        : kind === 'rom'
          ? { title: t('Choisir des ROM'), icon: 'chip', purpose: tLater('Ajout d’une ROM'), mode: 'files-or-folder', filter: { label: t('ROM et archives'), extensions: ['zip', '7z', 'rar'] }, start: 'cp' }
          : { title: t('Choisir des fichiers'), icon: 'import', purpose: journey ? tLater('Ajout de ce qu’il manque à {table}', { table: find(journey)?.title ?? path.basename(journey) }) : tLater('Ajout d’une table'), mode: 'files-or-folder', filter: tableFilter(), start: kind === 'downloads' ? 'cp' : undefined };
    const paths = await pickPaths(request);
    if (paths?.length) startImport(paths, 'copy', undefined, journey, !journey);
  }

  /**
   * Point d'entrée de l'ajout : dossier d'import, sélection de fichiers, glisser-déposer,
   * fichiers reçus du catalogue. `journey` : ajout fait depuis le parcours d'une table, on y
   * revient après l'installation ; `fromHub` : « Annuler » revient à l'entonnoir.
   */
  function startImport(paths: string[], mode: 'move' | 'copy', acquisition?: AddPlan['acquisition'], journey?: string, fromHub = false, target?: string, back?: () => void, vpxHints?: Map<string, string>, collect?: { layout: InstallationLayout; vpx: string[] }): void {
    if (!layout()) return openAdd();
    // Tables de Future Pinball (.fpt) choisies ou glissées : leur propre ajout (futurepinball-ui.ts), le
    // plan d'ajout ne range que des tables VPX. Seules : l'écran de Future Pinball dit ce qui est fait.
    // Récupérées au catalogue : le jeu choisi, la version notée, l'élément de la liste d'attente installé.
    const fpt = paths.filter((p) => isFuturePinballTable(p) && fs.statSync(p, { throwIfNoEntry: false })?.isFile());
    if (fpt.length) {
      paths = paths.filter((p) => !fpt.includes(p));
      void futurePinballUi.add(fpt, { show: !paths.length, ...(acquisition ? { vpsGameId: acquisition.gameId } : {}) }).then((added) => {
        if (acquisition && added.length) noteSource(acquisition, added.map((e) => e.file));
      });
      if (!paths.length) return;
    }
    // Le dossier de Pinball FX3 (ou ses fichiers) choisi ici : gardé comme dossier du jeu, son écran
    // s'ouvre avec ses tables (pinballfx3-folder-ui.ts). Ce n'est pas une table VPX.
    const fx3 = pinballFx3GameIn(paths);
    if (fx3) {
      paths = paths.filter((p) => !fx3.used.includes(p));
      if (!paths.length) return pinballFx3Folder.use(fx3.install, { via: 'import' });
      // Avec d'autres fichiers : le dossier est gardé aussi, le plan d'ajout s'ouvre pour le reste.
      pinballFx3Folder.use(fx3.install, { via: 'import', show: false });
    }
    // Pareil pour Pinball FX et Midnight (pinballfx-folder-ui.ts) : gardé s'il convient, sinon son écran
    // dit pourquoi (copie incomplète) ; leurs centaines de fichiers .pak ne sont pas des tables à ranger.
    for (const [game, ui] of [[undefined, pinballFxFolder], [PINBALLFX_MIDNIGHT_GAME, midnightFolder]] as const) {
      const found = pinballFxGameIn(paths, game);
      if (!found) continue;
      paths = paths.filter((p) => !found.used.includes(p));
      if (!paths.length) return ui.use(found.check, { via: 'import' });
      ui.use(found.check, { via: 'import', show: false });
    }
    const s: AddPlan = { kind: 'addPlan', mode, scripts: new Map(), existing: [], vpsChoices: new Map(), pupChoices: new Map(), versionChoices: new Map(), romChoices: new Map(), cabinet: pupCabinet(loadCabinet(host.dataDir)), acquisition, journey, fromHub, target, back, vpxChoices: new Map(), ...(vpxHints?.size ? { vpxHints } : {}), ...(collect ? { collect } : {}) };
    go(s);
    void task(t('Analyse des fichiers…'), async () => {
      s.prepared = await prepareImport(paths, mode, path.join(host.dataDir, 'staging'));
      // Archive d'une table de Future Pinball (catalogue, Téléchargements) : un .fpt et pas de .vpx. Ses
      // fichiers vont dans le jeu (futurepinball-archive.ts), la table au front-end ; le plan d'ajout ne
      // garde que le reste. Sans elle, l'archive restait « non rangée », ou ses fichiers allaient dans le
      // dossier d'une table VPX du même jeu (20/11/2026).
      const fpSources = s.prepared.sources.filter((src) => src.unpacked && containsFuturePinballTable(src.path) && !listVpx(src.path).length);
      if (fpSources.length) {
        s.prepared.sources = s.prepared.sources.filter((src) => !fpSources.includes(src));
        const alone = !s.prepared.sources.length;
        const added = await futurePinballUi.addArchives(
          fpSources.map((src) => src.path),
          { show: alone, ...(acquisition ? { vpsGameId: acquisition.gameId } : {}) },
        );
        if (acquisition && added.length) noteSource(acquisition, added.map((e) => e.file));
        if (alone) {
          void cleanupImportStaging(s.prepared.staging, path.join(host.dataDir, 'staging'));
          return;
        }
      }
      // Le script de chaque table dit quelle ROM lui revient. Sans VPX installé, celui écrit dans
      // le .vpx (ou le .vbs posé à côté) se lit quand même : sans lui, une table reprise d'une autre
      // installation n'emportait que la ROM que son menu nommait, souvent aucune. Lu dans le .vpx
      // (VPX seulement pour un script protégé), scripts.json écrit une fois pour tout le lot.
      const exe = host.vpxExe();
      const vpxs = s.prepared.sources.flatMap((src) => listVpx(src.path));
      await holdScriptCache(async () => {
        for (const [i, vpx] of vpxs.entries()) {
          busy = vpxs.length > 1 ? t('Lecture du script de {file} ({i}/{count})…', { file: path.basename(vpx), i: i + 1, count: vpxs.length }) : t('Lecture du script de {file}…', { file: path.basename(vpx) });
          host.broadcast();
          const facts = await readScript(exe, vpx, host.dataDir);
          if (!('error' in facts)) s.scripts.set(vpx.toLowerCase(), facts);
          // La lecture se fait sur place, sans attente : la main est rendue entre deux tables.
          await breathe();
        }
      });
      if (exe) host.windows().get('playfield')?.focus();
      // Une table choisie dans une installation existante (Popper, PinballX…) : son PuP-Pack, sa ROM,
      // ses couleurs, ses sons, son dossier DMD et ses médias sont rangés ailleurs ; ils la suivent.
      busy = t('Recherche de ses parties dans l’installation d’origine…');
      host.broadcast();
      s.existing = knownTables();
      if (s.prepared.sources.some((src) => listVpx(src.path).length)) s.vps = await vpsForImport();
      await replan(s, { exclude: host.root ? [host.root] : [], hints: installationHints() });
      // Récupéré depuis le catalogue : le jeu est celui qu'on a choisi, inutile de le redemander.
      if (acquisition && s.vps?.games.some((g) => g.id === acquisition.gameId)) {
        for (const t of s.plan?.tables ?? []) if (t.vps && !s.vpsChoices.has(t.vps.key)) s.vpsChoices.set(t.vps.key, acquisition.gameId);
        await replan(s);
      }
      // Une ROM se lie dans toutes les tables qui la jouent : il faut connaître la ROM de chacune.
      if (s.plan?.roms.length && host.tables().some((t) => !samePath(t.folder, tablesDir()) && !cachedScript(t.file, host.dataDir))) {
        await readUnknownScripts();
        s.existing = knownTables();
        await replan(s);
      }
      await planMedias(s);
      // L'archive d'un créateur (plusieurs éléments) : son contenu d'abord, chaque élément à sa
      // place, puis les questions et le plan (archive-contenu.ts).
      if (s.archive?.length) {
        archiveOf(s).prepare();
        screen = archiveScreen(s);
        cursor = 0;
        return;
      }
      // Jeu incertain ou option de PuP-Pack à trancher : on demande d'abord.
      // Au-delà de quelques questions (un import en masse), on ne les pose pas une à une : le plan s'ouvre,
      // « Installer » prend le choix proposé, et chaque question reste dans « Tables à confirmer » (a-confirmer.ts).
      const first = deferredOf(s) ? undefined : pendingChoices(s)[0];
      if (first) {
        screen = choiceScreen(s, first);
        cursor = 0;
      } else cursor = planCursor(s);
    });
  }

  /** Jeux VPS des nouvelles tables du plan (une table, pas un complément) : ceux dont VPinMediaDB peut apporter les médias. */
  function planMediaIds(s: AddPlan): string[] {
    const ids = (s.plan?.tables ?? []).filter((tp) => tp.isNew && tp.steps.some((st) => st.kind === 'table')).map((tp) => tp.vps?.chosen?.game.id);
    return [...new Set(ids.filter((id): id is string => Boolean(id)))];
  }

  /**
   * Médias de VPinMediaDB pour les nouvelles tables du plan : ce que l'index a pour chaque
   * jeu et leur poids, montrés dans le plan et retenus d'office (installation « en un clic » :
   * la table, puis ses médias). Rien n'est téléchargé avant « Installer ».
   */
  async function planMedias(s: AddPlan): Promise<void> {
    const ids = planMediaIds(s).filter((id) => !s.medias?.games.has(id));
    if (!ids.length) return;
    busy = t('Médias de VPinMediaDB…');
    host.broadcast();
    const found = await mediaDownload.forGames(ids);
    s.medias = { wanted: s.medias?.wanted ?? true, games: new Map([...(s.medias?.games ?? []), ...found.games]), problem: found.problem };
  }

  /** Lignes du plan pour les médias de VPinMediaDB, et l'action qui les retient ou non. */
  /** Tables détaillées dans le plan d'un grand import ; les autres sont comptées. */
  const PLAN_TABLES_SHOWN = 12;

  function mediaPlanRows(s: AddPlan, actionIndex: number, choiceActions: Action[]): Row[] {
    const ids = planMediaIds(s);
    if (!s.medias || !ids.length) return [];
    const offers = ids.flatMap((id) => (s.medias!.games.get(id) ? [s.medias!.games.get(id)!] : []));
    if (!offers.length) {
      return [s.medias.problem ? { text: t('Médias de VPinMediaDB indisponibles'), detail: s.medias.problem, tone: 'quiet' } : { text: t('VPinMediaDB n’a pas de médias pour ce jeu'), detail: t('« Gérer la table… » puis « Médias du jeu », sur la fiche, en propose d’autres sources.'), tone: 'quiet' }];
    }
    const wanted = s.medias.wanted;
    const rows: Row[] = offers.map((o) => ({
      text: mediaOffersLabel(o.offers),
      detail: [tn(o.offers.length, '{n} média', '{n} médias'), o.unknown ? t('{size} et plus', { size: formatSize(o.bytes) }) : formatSize(o.bytes), t('seulement ceux qui manquent, aucun n’est remplacé')].join(' · '),
      badges: [wanted ? t('oui') : t('non')],
      tone: wanted ? 'ok' : 'quiet',
      action: actionIndex,
    }));
    rows.push({ text: t('Aucune licence'), detail: mediaDbNotice(), tone: 'quiet' });
    choiceActions.push({
      icon: 'image-download',
      label: wanted ? t('Médias de VPinMediaDB : oui') : t('Médias de VPinMediaDB : non'),
      detail: wanted ? t('Valider : non, la table seule') : t('Valider : oui, après l’installation'),
      run: () => {
        s.medias!.wanted = !wanted;
        host.broadcast();
      },
    });
    return rows;
  }

  /** Nombre de médias que le plan téléchargera après l'installation. */
  function plannedMedias(s: AddPlan): number {
    if (!s.medias?.wanted) return 0;
    return planMediaIds(s).reduce((n, id) => n + (s.medias!.games.get(id)?.offers.length ?? 0), 0);
  }

  /** Tables installées dans leur dossier, une par dossier, avec ce que disent les scripts déjà lus. */
  function knownTables(): KnownTable[] {
    const existing = host
      .tables()
      .filter((t) => !samePath(t.folder, tablesDir()))
      .map((t): KnownTable => {
        // Une table Future Pinball dit son PuP-Pack dans le script de son .fpt (fp-script.ts), pas dans un .vpx.
        const fp = isFuturePinballTable(t.file);
        const facts = fp ? undefined : cachedScript(t.file, host.dataDir);
        const fpFolder = fp ? readFpPackFacts(t.file)?.folder : undefined;
        return {
          folder: t.folder,
          title: t.title,
          manufacturer: t.info.Info?.Manufacturer ?? t.manufacturer,
          year: t.info.Info?.Year ?? t.year,
          roms: facts?.roms ?? [],
          dmdFolder: facts?.dmdFolder,
          pupNames: fpFolder ? [fpFolder] : expectedPackNames(facts),
          vpsId: knownVpsId(t.info),
          pupOff: facts?.pup?.disabledBy ? [t.file] : [],
        };
      });
    // Une table a une entrée par version : un seul dossier suffit.
    const folders = new Map<string, KnownTable[]>();
    for (const t of existing) folders.set(pathKey(t.folder), [...(folders.get(pathKey(t.folder)) ?? []), t]);
    const unique = [...folders.values()].map((versions) => versions[0]!);
    for (const t of unique) {
      const versions = folders.get(pathKey(t.folder))!;
      t.roms = [...new Set(versions.flatMap((o) => o.roms))];
      t.pupNames = [...new Set(versions.flatMap((o) => o.pupNames ?? []))];
      t.pupOff = versions.flatMap((o) => o.pupOff ?? []);
    }
    return unique;
  }

  /** Refait le plan, dans son fil (install-plan.ts) : jamais sur le processus principal, qui reçoit les touches. */
  async function replan(s: AddPlan, find?: InstallPlanRequest['find']): Promise<void> {
    const result = await planJob<InstallPlanResult>({
      language: language(),
      sources: s.prepared!.sources,
      find,
      options: {
        tablesDir: tablesDir(),
        scripts: s.scripts,
        existing: s.existing,
        vps: s.vps,
        vpsChoices: s.vpsChoices,
        cabinet: s.cabinet,
        pupChoices: s.pupChoices,
        versionChoices: s.versionChoices,
        romLibrary: layout()!.roms,
        romChoices: s.romChoices,
        vpsGame: s.acquisition?.gameId,
        target: s.target,
        companions: s.companions,
        ...(s.assignments ? { assignments: s.assignments } : {}),
      },
      sizes: s.sizes ?? new Map(),
      linkScan: s.linkScan ?? new Map(),
      exes: [...new Set(s.vpxHints?.values() ?? [])],
      known: planVpx.known(),
    });
    // Le dossier propre à une table remplace son .vpx ; ses parties rangées ailleurs s'ajoutent.
    s.prepared!.sources = result.sources;
    s.companions = result.companions;
    s.plan = result.plan;
    s.links = result.links;
    s.space = result.space;
    s.sizes = result.sizes;
    s.linkScan = result.linkScan;
    s.archive = result.archive;
    if (result.assignments) s.assignments = result.assignments;
    planVpx.learn(result.vpx);
    // Ce que l'écran du plan dit du VPX, lu ici une fois : il se construit sans toucher au disque.
    s.ownVpx = host.trialVpx?.()?.own ?? host.vpxVersion?.();
    otherVpxMenu.list();
  }

  /** Un choix fait dans le plan : il se refait pendant que l'écran le dit, puis `then`. */
  function updatePlan(s: AddPlan, then?: () => Promise<void> | void): void {
    void task(t('Analyse des fichiers…'), async () => {
      await replan(s);
      await then?.();
    });
  }

  type Pending = { kind: 'vps' | 'pup' | 'version'; key: string };

  /**
   * Ce que l'utilisateur doit encore trancher : jeu VPS incertain, option de
   * PuP-Pack incertaine ou dont un .bat n'a pas pu être lu.
   */
  /** Import en masse : pas d'action par table dans le plan, les questions vont dans « Tables à confirmer » (a-confirmer.ts, isBulkPlan). */
  const deferredOf = (s: AddPlan): boolean => isBulkPlan(s.plan);

  function pendingChoices(s: AddPlan): Pending[] {
    return pendingQuestions(s.plan).map((q): Pending => ({ kind: q.kind, key: q.key }));
  }

  function choiceScreen(s: AddPlan, pending: Pending): Screen {
    const kinds = { vps: 'addChoice', pup: 'addPupChoice', version: 'addVersionChoice' } as const;
    return { kind: kinds[pending.kind], plan: s, key: pending.key };
  }

  function buildVersionChoice(c: Extract<Screen, { kind: 'addVersionChoice' }>): Built {
    const s = c.plan;
    const back = () => go(s, planCursor(s));
    const table = s.plan?.tables.find((x) => x.version?.key === c.key);
    if (!table) return { heading: t('Table introuvable'), sections: [], actions: [{ label: t('Retour au plan'), run: back }], back };
    const decide = (choice: VersionChoice) => {
      s.versionChoices.set(c.key, choice);
      updatePlan(s, () => nextChoice(s));
    };
    return versionChoiceScreen(table, decide, back);
  }

  function packOf(s: AddPlan, key: string): { table: TablePlan; pack: PackPlan } | undefined {
    for (const table of s.plan?.tables ?? []) {
      const pack = table.steps.find((st) => st.pack?.key === key)?.pack;
      if (pack) return { table, pack };
    }
    return undefined;
  }

  /** Rend la main au processus principal, le temps que les touches en attente passent. */
  const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

  /** Écran « Contenu de l'archive » de chaque ajout (archive-contenu.ts) : le même d'un choix à l'autre. */
  const archiveContents = new WeakMap<AddPlan, ReturnType<typeof createArchiveContent>>();
  /** Les lignes que le joueur a lui-même tranchées, par ajout : clé de chemin → ce que l'écran proposait. */
  const archiveChosen = new WeakMap<AddPlan, Map<string, ArchiveDest>>();
  function archiveOf(s: AddPlan): ReturnType<typeof createArchiveContent> {
    let content = archiveContents.get(s);
    if (!content) {
      content = createArchiveContent({
        lines: () => s.archive ?? [],
        show: (build, at) => openCustom(build, at),
        choose: (line, dest, then) => {
          s.assignments = new Map(s.assignments ?? []).set(pathKey(line.path), dest);
          const proposed = archiveChosen.get(s) ?? new Map<string, ArchiveDest>();
          if (!proposed.has(pathKey(line.path))) proposed.set(pathKey(line.path), line.dest);
          archiveChosen.set(s, proposed);
          updatePlan(s, then);
        },
        validate: () => {
          // Ce qui n'a pas de place et les choix du joueur contraires à la détection : au journal,
          // pour enrichir le corpus des rangements de créateurs.
          const label = s.prepared?.sources.map((src) => src.label).join(', ') ?? '';
          for (const line of archiveReport(label, s.archive ?? [], archiveChosen.get(s))) console.log(line);
          return nextChoice(s);
        },
        back: () => go(s, planCursor(s)),
      });
      archiveContents.set(s, content);
    }
    return content;
  }

  function archiveScreen(s: AddPlan): Screen {
    return { kind: 'custom', build: archiveOf(s).build };
  }

  /** La question suivante du plan, sinon le plan lui-même. */
  function nextChoice(s: AddPlan): void {
    const next = deferredOf(s) ? undefined : pendingChoices(s)[0];
    if (next) go(choiceScreen(s, next));
    else go(s, planCursor(s));
  }

  /** Si l'import remplace un fichier existant, c'est « Annuler » qui est proposé d'abord. */
  function planCursor(s: AddPlan): number {
    const romReplaces = s.plan?.roms.some((r) => r.links.some((l) => l.state === 'different') || (!r.versions[r.keep]!.inLibrary && r.versions.some((v) => v.inLibrary)));
    return romReplaces || s.plan?.tables.some((t) => t.steps.some((st) => st.replaces && !st.isDir)) ? 1 : 0;
  }

  function buildChoice(c: Extract<Screen, { kind: 'addChoice' }>): Built {
    const s = c.plan;
    const back = () => go(s, planCursor(s));
    const tp = s.plan?.tables.find((x) => x.vps?.key === c.key);
    if (!tp?.vps) return { heading: t('Table introuvable'), sections: [], actions: [{ label: t('Retour au plan'), run: back }], back };
    const v = tp.vps;
    const decide = (choice: string | null) => {
      s.vpsChoices.set(v.key, choice);
      updatePlan(s, async () => {
        nextChoice(s);
        // Un autre jeu : ses médias de VPinMediaDB.
        if (s.medias && planMediaIds(s).some((id) => !s.medias!.games.has(id))) await planMedias(s);
      });
    };
    const files = tp.steps.filter((st) => st.kind === 'table' || st.kind === 'backglass').map((st) => ({ text: st.source, badges: [KIND_LABELS[st.kind]] }));
    const chosenId = v.decided ? (v.chosen?.game.id ?? null) : undefined;
    const actions: Action[] = v.candidates.map((cand) => ({
      label: vpsLabel(cand.game),
      detail: [
        cand.score ? t('ressemblance {percent} %', { percent: Math.round(cand.score * 100) }) : undefined,
        cand.table ? t('table de {authors}', { authors: tableLabel(cand.table) }) : vpxCount(cand.game.tableFiles),
        cand.game.id === chosenId ? t('choix actuel') : undefined,
      ]
        .filter(Boolean)
        .join(' · '),
      tone: cand.game.id === chosenId ? 'ok' : undefined,
      run: () => decide(cand.game.id),
    }));
    actions.push({
      label: t('Garder « {name} »', { name: v.fromFiles.folderName }),
      detail: chosenId === null ? t('Nom déduit des fichiers · choix actuel') : t('Nom déduit des fichiers, si le jeu n’est pas dans la liste'),
      tone: chosenId === null ? 'ok' : undefined,
      run: () => decide(null),
    });
    return {
      heading: t('Quel jeu est-ce ?'),
      subheading: tp.isNew ? undefined : t('Complément pour {folder}', { folder: path.relative(tablesDir(), tp.folder) }),
      lead: v.confident
        ? t('La base VPS (Virtual Pinball Spreadsheet) a reconnu ce jeu ; tu peux en choisir un autre. Le jeu choisi donne le nom du dossier et les informations de la table. Rien n’est installé avant « Installer ».')
        : t('La base VPS (Virtual Pinball Spreadsheet) propose plusieurs jeux pour ces fichiers. Le jeu choisi donne le nom du dossier et les informations de la table. Rien n’est installé avant « Installer ».'),
      sections: [{ title: t('Fichiers de la table'), rows: files }],
      actions,
      back,
    };
  }

  function buildPupChoice(c: Extract<Screen, { kind: 'addPupChoice' }>): Built {
    const s = c.plan;
    const back = () => go(s, planCursor(s));
    const found = packOf(s, c.key);
    if (!found) return { heading: t('PuP-Pack introuvable'), sections: [], actions: [{ label: t('Retour au plan'), run: back }], back };
    const { table, pack } = found;
    const decide = (label: string) => {
      s.pupChoices.set(pack.key, label);
      updatePlan(s, () => nextChoice(s));
    };
    const proposed = pack.choice.chosen?.label;
    const actions: Action[] = pack.variants.map((v) => ({
      label: v.label,
      detail: [traitsLabel(v), v.label === proposed ? (pack.decided ? t('choix actuel') : t('proposée')) : undefined].filter(Boolean).join(' · '),
      tone: v.label === proposed ? 'ok' : undefined,
      run: () => decide(v.label),
    }));
    const rows: Row[] = pack.failedBats.map((b) => ({
      text: t('« {bat} » non reconnu', { bat: b.bat }),
      detail: t('{reason} : il n’est pas exécuté. Choisis l’option parmi les dossiers trouvés dans le pack.', { reason: b.reason ?? '' }),
      tone: 'warning' as const,
    }));
    rows.push({
      text: s.cabinet ? t('Borne : {cabinet}', { cabinet: describePupCabinet(s.cabinet) }) : t('Borne non configurée'),
      detail: s.cabinet ? t('Option proposée d’après les écrans de la borne.') : t('Lance l’assistant de configuration pour que l’option soit choisie d’office.'),
      tone: 'quiet',
    });
    return {
      heading: t('Quelle option du PuP-Pack ?'),
      subheading: `${pack.disabled ? PUP_DISABLED_FOLDER : PUP_FOLDER}\\${pack.name} · ${path.relative(tablesDir(), table.folder)}`,
      lead: t('Le pack propose plusieurs dispositions des écrans : choisis celle qui correspond à tes écrans, le pack s’affichera mal avec une autre. Cyber Pinball recopie les fichiers de l’option choisie, comme le ferait son .bat, sans jamais l’exécuter ; l’option est retenue pour les mises à jour du pack. Rien n’est installé avant « Installer ».'),
      sections: [{ title: t('Pack'), rows }],
      actions,
      back,
    };
  }

  /** Lignes du plan qui détaillent un PuP-Pack, et l'action « Changer l'option ». */
  function packRows(s: AddPlan, pack: PackPlan, actionIndex: number, choiceActions: Action[]): Row[] {
    const rows: Row[] = [];
    if (pack.nameFrom === 'folder') {
      rows.push({ text: t('Nom du pack non vérifié : {folder}', { folder: `pupvideos\\${pack.name}` }), detail: t('Le script de la table n’a pas pu être lu : le pack garde le nom de son dossier. Le diagnostic le vérifiera.'), tone: 'warning' });
    } else if (pack.origin.toLowerCase() !== pack.name.toLowerCase()) {
      rows.push({ text: t('PuP-Pack renommé « {name} »', { name: pack.name }), detail: t('C’est le nom que charge la table ; « {origin} » n’aurait jamais été trouvé.', { origin: pack.origin }), tone: 'quiet' });
    }
    if (pack.flattened) rows.push({ text: t('Dossier en trop retiré'), detail: t('Le plugin PUP lit screens.pup à la racine du pack.'), tone: 'quiet' });
    if (pack.replaces) rows.push({ text: t('Remplace le pack installé'), detail: t('L’ancien dossier part entier à la corbeille : aucun mélange d’anciens et de nouveaux fichiers.'), tone: 'warning' });
    // Pack désactivé dans la table (pupdisabled.ts) : sa mise à jour le reste.
    if (pack.disabled) rows.push({ text: t('PuP-Pack désactivé dans cette table'), detail: t('Il se range avec l’ancien, dans « {folder} » : la table se joue toujours sans lui. « Parties du jeu » > PuP-Pack pour le réactiver.', { folder: PUP_DISABLED_FOLDER }), tone: 'info' });
    if (pack.variants.length) {
      const v = pack.choice.chosen!;
      const why = pack.decided
        ? t('choisie')
        : pack.choice.reason === 'remembered'
          ? t('reprise de l’installation précédente')
          : pack.choice.reason === 'only'
            ? t('seule option du pack')
            : pack.choice.reason === 'cabinet' && s.cabinet
              ? t('d’après la borne : {cabinet}', { cabinet: describePupCabinet(s.cabinet) })
              : t('à vérifier : borne non configurée');
      const sure = pack.decided || (pack.choice.confident && !pack.failedBats.length);
      const copied = tn(v.copies.length, '{n} fichier recopié, aucun .bat exécuté', '{n} fichiers recopiés, aucun .bat exécuté');
      const row: Row = { text: t('Option du pack : {option}', { option: v.label }), detail: `${pack.decided ? t('choisie dans la liste') : why} · ${copied}`, badges: [sure ? (pack.decided ? t('choisie') : t('d’office')) : t('à vérifier')], tone: sure ? 'ok' : 'warning' };
      if (pack.variants.length > 1) {
        row.action = actionIndex;
        choiceActions.push({ label: t('Changer l’option du PuP-Pack'), detail: pack.name, run: () => go({ kind: 'addPupChoice', plan: s, key: pack.key }, Math.max(0, pack.variants.indexOf(v))) });
      }
      rows.push(row);
    }
    for (const b of pack.failedBats) rows.push({ text: t('« {bat} » non reconnu', { bat: b.bat }), detail: t('{reason} : jamais exécuté. Options proposées d’après les dossiers du pack.', { reason: b.reason ?? '' }), tone: 'warning' });
    if (pack.noPupFiles) rows.push({ text: t('Pack sans fichier .pup'), detail: t('C’est le script de la table qui le pilote.'), tone: 'quiet' });
    if (pack.junk.length) rows.push({ text: tn(pack.junk.length, '{n} fichier inutile retiré', '{n} fichiers inutiles retirés'), detail: t('._*, .DS_Store, MP4 vides'), tone: 'quiet' });
    return rows;
  }

  /** « Repris de l'installation d'origine » : ce qui y a été retrouvé pour chaque table, et ce qui y manque. */
  function companionSection(reports: CompanionReport[]): Section {
    const rows: Row[] = reports.map((r) => {
      const medias = r.found.filter((c) => c.part === 'media').length;
      const found = [...new Set(r.found.filter((c) => c.part !== 'media').map((c) => companionLabel(c.part)))];
      if (medias) found.push(tn(medias, '{n} média', '{n} médias'));
      return {
        text: path.basename(r.vpx),
        detail: [found.length ? t('Retrouvés : {parts}', { parts: formatList(found) }) : t('Rien d’autre retrouvé'), r.missing.length ? t('absent de l’installation : {parts}', { parts: formatList(r.missing) }) : undefined].filter(Boolean).join(' · '),
        tone: r.missing.length ? 'warning' : 'ok',
      };
    });
    return { title: t('Repris de l’installation d’origine · {root}', { root: reports[0]!.root }), rows };
  }

  // Le VPX des tables du plan d'installation (autres-vpx-menu.ts).
  const planVpx = createPlanVpx(host.managedVpx);

  // Les choix de l'import gardés pour plus tard (a-confirmer.ts).
  const toConfirm = createToConfirm({
    dataDir: host.dataDir,
    tables: () => host.tables(),
    cabinet: () => pupCabinet(loadCabinet(host.dataDir)),
    trashDir: (label) => trashDirFor(layout()!.trash, label),
    reload: () => reloadTables(),
    show: (build, at) => openCustom(build, at),
    leave: () => leave(),
    broadcast: () => host.broadcast(),
    also: () => toVerify.entry(),
  });

  // Les tables importées en masse, pas encore vues par le diagnostic : vérifiées avant leur première partie (a-verifier.ts).
  const toVerify = createToVerify({
    dataDir: host.dataDir,
    analyse: async (table) => ({ findings: (await analyseTable(table)).findings }),
    repair: (table, findings) => applyFixes(table, findings),
    needsChoice: (finding) => Boolean(finding.fix) && isFramingChoice(finding),
    find: (file) => find(file),
    openDoctor: (files) => {
      const [first, ...rest] = files;
      if (first) openDoctor(first, rest, true);
      else leave();
    },
    show: (build, at) => openCustom(build, at),
    leave: () => leave(),
  });

  function openPlanVpx(s: AddPlan, tp: TablePlan): void {
    const others = planVpx.othersFor(s, otherVpxMenu.list());
    const current = planVpx.choiceFor(s, tp, others, s.ownVpx);
    const trial = host.trialVpx?.();
    const back = () => go(s);
    const choose = (id: string | undefined) => {
      (s.vpxChoices ??= new Map()).set(tp.folder.toLowerCase(), id ?? null);
      back();
    };
    openCustom(() => buildVpxChoice({ subheading: path.basename(tp.folder), planned: true, others, current, ownVersion: s.ownVpx, ...(trial && { trial }), choose, back }), vpxChoiceCursor(others, current, trial));
  }

  function buildAddPlan(s: AddPlan): Built {
    const cancel = () => {
      if (s.prepared) void cleanupImportStaging(s.prepared.staging, path.join(host.dataDir, 'staging'));
      if (s.back) s.back();
      else if (s.journey && find(s.journey)) journeyUi.open(s.journey);
      else if (s.mode === 'move' || s.fromHub || s.acquisition) go({ kind: 'addSource' });
      else leave();
    };
    const sections: Section[] = [];
    const plan = s.plan;
    const others = planVpx.othersFor(s, otherVpxMenu.list());
    const trialOffer = host.trialVpx?.();
    // Après « Installer » et « Annuler » : changer le jeu VPS d'une table.
    const choiceActions: Action[] = [];
    for (const error of s.prepared?.errors ?? []) sections.push({ rows: [{ text: error, tone: 'error' }] });
    const space = plan && importSpaceSection(s.space, importLinksRows(s.links));
    if (space) sections.push(space);
    if (s.companions?.length) sections.push(companionSection(s.companions));
    // L'archive d'un créateur : son contenu se revoit et se change d'ici (archive-contenu.ts).
    if (s.archive?.length) {
      sections.push({ rows: [{ text: t('Contenu de l’archive'), detail: t('La place de chaque élément, à revoir ou à changer'), icon: 'folder', action: 2 + choiceActions.length }] });
      choiceActions.push({ label: t('Revoir le contenu de l’archive'), run: () => archiveOf(s).open() });
    }
    if (plan && !s.vps && plan.tables.some((t) => t.steps.some((st) => st.kind === 'table'))) {
      sections.push({ rows: [{ text: t('Base VPS indisponible : noms déduits des fichiers'), detail: vpsProblem ? t('Téléchargement impossible ({problem}). Elle sera téléchargée au prochain ajout.', { problem: vpsProblem }) : undefined, tone: 'quiet' }] });
    }
    // Un grand import : le détail des premières tables seulement, puis le nombre des autres ; et pas une action
    // « Choisir le jeu » par table (1 500 lignes) : les choix reportés se règlent dans « Tables à confirmer ».
    const shownTables = (plan?.tables ?? []).slice(0, PLAN_TABLES_SHOWN);
    if (plan && plan.tables.length > shownTables.length) {
      const rest = plan.tables.length - shownTables.length;
      sections.push({ rows: [{ text: tn(rest, '{n} autre table, non détaillée ici', '{n} autres tables, non détaillées ici'), detail: t('Elles sont installées comme les premières ; le plan en détaille {n}.', { n: shownTables.length }), tone: 'quiet' }] });
    }
    for (const tp of shownTables) {
      const rows: Row[] = [];
      const vpsRow = tp.vps && vpsPlanRow(tp);
      if (vpsRow) {
        rows.push(vpsRow);
        if (tp.vps!.candidates.length && !deferredOf(s)) {
          vpsRow.action = 2 + choiceActions.length;
          const chosen = tp.vps!.candidates.findIndex((c) => c.game.id === tp.vps!.chosen?.game.id);
          const key = tp.vps!.key;
          choiceActions.push({
            label: tp.vps!.chosen ? t('Changer le jeu') : t('Choisir le jeu'),
            detail: path.basename(tp.folder),
            run: () => go({ kind: 'addChoice', plan: s, key }, chosen >= 0 ? chosen : tp.vps!.decided ? tp.vps!.candidates.length : 0),
          });
        }
      }
      if (tp.version && deferredOf(s)) rows.push(versionPlanRow(tp));
      else if (tp.version) {
        const key = tp.version.key;
        rows.push({ ...versionPlanRow(tp), action: 2 + choiceActions.length });
        choiceActions.push({ label: t('Mettre à jour ou garder les deux'), detail: path.basename(tp.folder), run: () => go({ kind: 'addVersionChoice', plan: s, key }) });
      }
      // Le VPX de la table, seulement quand un autre VPX est dans Menu système > Ma borne > Émulateurs > VPX > Autres versions de VPX.
      if ((others.length || trialOffer) && tp.steps.some((st) => st.kind === 'table')) {
        const choice = planVpx.choiceFor(s, tp, others, s.ownVpx);
        const chosen = others.find((v) => v.id === choice);
        rows.push({
          text: playedWithText(chosen, s.ownVpx, trialOffer, choice),
          detail: chosen ? otherVpxLimitsText() : undefined,
          badges: ['VPX'],
          // Un import en masse : le VPX proposé est gardé, il se change ensuite sur la fiche de la table.
          ...(deferredOf(s) ? {} : { action: 2 + choiceActions.length }),
        });
        if (!deferredOf(s)) choiceActions.push({ label: t('Changer le VPX'), detail: path.basename(tp.folder), opens: false as const, run: () => openPlanVpx(s, tp) });
      }
      // Table enregistrée par un VPX plus récent que celui qui la jouerait (vpx-format.ts) : dit avant d'installer.
      if (tp.steps.some((st) => st.kind === 'table')) {
        const tooNew = planVpx.tooNew(tp, others.length ? planVpx.choiceFor(s, tp, others, s.ownVpx) : undefined, others, s.ownVpx);
        if (tooNew) rows.push({ text: tooNewReason(tooNew), detail: tooNewAdvice(tooNew), tone: 'warning' });
      }
      for (const step of tp.steps) {
        // Média reconnu : son libellé (Logo, Fronton…) plutôt que « Médias du frontend ».
        const badges = [step.media ? mediaTypeInfo(step.media.type).label : KIND_LABELS[step.kind]];
        if (step.renamed) badges.push(t('renommé'));
        if (step.replaces) badges.push(step.pack ? t('remplace l’existant') : step.isDir ? t('complète l’existant') : t('remplace l’existant'));
        rows.push({ text: step.source, detail: `→ ${step.target}`, badges, tone: step.replaces && (!step.isDir || step.pack) ? 'warning' : undefined });
        if (step.pack && deferredOf(s)) rows.push(...packRows(s, step.pack, 0, []).map((r) => ({ ...r, action: undefined })));
        else if (step.pack) rows.push(...packRows(s, step.pack, 2 + choiceActions.length, choiceActions));
      }
      const authors = tp.info.Info?.Authors?.length ? ` · ${shortList(tp.info.Info.Authors)}` : '';
      rows.push({ text: t('Informations'), detail: `→ ${path.basename(tp.infoFile)} (${[tp.info.Info?.Title, tp.info.Info?.Manufacturer, tp.info.Info?.Year].filter(Boolean).join(', ')}${authors})`, badges: ['.info'] });
      for (const w of tp.warnings) rows.push({ text: w, tone: 'warning' });
      const shown = rows.slice(0, 16);
      sections.push({
        title: tp.isNew ? t('Nouvelle table : {folder}', { folder: path.relative(tablesDir(), tp.folder) }) : t('Complément pour : {folder}', { folder: path.relative(tablesDir(), tp.folder) }),
        rows: shown,
        more: rows.length - shown.length,
      });
    }
    const askLater = deferredOf(s) ? pendingChoices(s).length : 0;
    if (askLater) sections.push({ rows: [{ text: tn(askLater, '{n} choix à confirmer après l’installation', '{n} choix à confirmer après l’installation'), detail: t('« Installer » prend le choix proposé de chacun ; « Tables à confirmer » les reprend un par un, sans rien réimporter.'), tone: 'info' }] });
    const mediaRows = mediaPlanRows(s, 2 + choiceActions.length, choiceActions);
    if (mediaRows.length) sections.push({ title: t('Médias de VPinMediaDB, après l’installation'), rows: mediaRows });
    if (plan?.roms.length) {
      const rows = plan.roms.flatMap((r) => romPlanRows(s, r, () => 2 + choiceActions.length, choiceActions));
      const shown = rows.slice(0, 16);
      sections.push({ title: t('ROM → bibliothèque ({dir})', { dir: layout()!.roms }), rows: shown, more: rows.length - shown.length });
    }
    if (plan?.leftovers.length) sections.push({ title: t('Non importé'), rows: plan.leftovers.map((l) => ({ text: l.source, detail: l.reason, tone: 'quiet' })) });
    if (plan?.ignored.length) sections.push({ rows: [{ text: tn(plan.ignored.length, '{n} fichier ignoré (rapports de plantage, cache…)', '{n} fichiers ignorés (rapports de plantage, cache…)'), tone: 'quiet' }] });

    const tableCount = plan?.tables.length ?? 0;
    const romCount = plan?.roms.length ?? 0;
    const count = tableCount + romCount;
    const mediaCount = count ? plannedMedias(s) : 0;
    const what = [
      tableCount > 1 || (tableCount && (romCount || mediaCount)) ? tn(tableCount, '{n} table', '{n} tables') : '',
      romCount ? t('{n} ROM', { n: formatNumber(romCount) }) : '',
      mediaCount ? tn(mediaCount, '{n} média', '{n} médias') : '',
    ]
      .filter(Boolean)
      .join(' · ');
    // Disque trop plein : « Revérifier la place » (après en avoir libéré) remplace « Installer ».
    const first: Action = importSpaceShort(s.space)
      ? { label: t('Revérifier la place'), detail: t('Après avoir libéré de la place sur le disque'), run: () => updatePlan(s) }
      : { label: t('Installer'), detail: what || undefined, tone: 'ok', run: () => install(s) };
    const actions: Action[] = count ? [first, { label: t('Annuler'), run: cancel }, ...choiceActions] : [{ label: t('Retour'), run: cancel }];
    return {
      heading: count ? t('Plan d’installation') : t('Rien à installer'),
      subheading: s.acquisition?.quick && count ? t('Installation rapide : vérifie, puis « Installer »') : undefined,
      lead: !plan
        ? undefined
        : count
          ? s.mode === 'move'
            ? t('Les fichiers quittent le dossier d’import ; les archives déballées et les fichiers remplacés vont à la corbeille.')
            : // Des gros fichiers liés (même disque, import-links-menu.ts) : « copiés » contredisait le plan juste dessous.
              s.links?.linkedFiles
              ? t('Les gros fichiers sont liés, les autres copiés : tes fichiers d’origine ne sont pas modifiés. Les fichiers remplacés vont à la corbeille.')
              : t('Les fichiers sont copiés : tes fichiers d’origine ne sont pas modifiés. Les fichiers remplacés vont à la corbeille.')
          : t('Aucune table (.vpx) ni complément reconnu dans cette sélection.'),
      sections,
      actions,
      back: cancel,
    };
  }

  /** Lignes du plan pour une ROM : ce qui entre dans la bibliothèque, les tables liées, la version gardée. */
  function romPlanRows(s: AddPlan, r: RomImport, nextAction: () => number, choiceActions: Action[]): Row[] {
    const kept = r.versions[r.keep]!;
    const stored = r.versions.find((v) => v.inLibrary);
    const incoming = r.versions.filter((v) => !v.inLibrary).length + r.unused.length > 0;
    const status = !kept.inLibrary
      ? stored
        ? t('remplace celle de la bibliothèque')
        : t('entre dans la bibliothèque')
      : !incoming
        ? t('déjà dans la bibliothèque')
        : r.versions.length > 1
          ? t('version de la bibliothèque gardée')
          : t('identique à celle de la bibliothèque');
    const rows: Row[] = [
      {
        text: kept.inLibrary ? r.name : kept.label,
        detail: `→ ${path.relative(layout()!.root, r.to)} · ${formatSize(kept.size)}`,
        badges: ['ROM', status],
        tone: !kept.inLibrary && stored ? 'warning' : undefined,
      },
    ];
    // ROM reconnue d'après son contenu : dans un sous-dossier (refaite à plat), ou sous un autre nom.
    const rom = r.name.replace(/\.zip$/i, '');
    for (const rec of r.recognized) {
      const same = rec.hash === kept.hash;
      if (!same) continue;
      const stored = kept.inLibrary ? t('Même contenu que la ROM de la bibliothèque, qui reste en place.') : undefined;
      if (rec.folder) {
        rows.push({
          text: t('ROM {rom} reconnue dans le dossier « {folder} »', { rom, folder: rec.folder }),
          detail: stored ?? t('Rangée dans la bibliothèque, refaite à plat : PinMAME ne lit que les fichiers à la racine du zip.'),
          tone: 'ok',
        });
      }
      if (rec.renamedFrom) {
        rows.push({
          text: t('ROM {rom} reconnue dans « {from} »', { rom, from: rec.renamedFrom }),
          detail: stored ?? t('Rangée sous le nom {name}, celui que la table demande à PinMAME.', { name: r.name }),
          tone: 'ok',
        });
      }
    }
    const states = { new: t('liée'), copy: t('copie remplacée par un lien'), different: t('autre version remplacée'), linked: t('déjà liée') } as const;
    const links = r.links.map((l) => `${path.basename(l.folder)} (${states[l.state]}${l.copy ? t(', copie : autre disque') : ''})`);
    rows.push(
      links.length
        ? { text: tn(r.links.length, 'Liée dans {n} table', 'Liée dans {n} tables'), detail: links.join(' · '), tone: 'quiet' }
        : { text: t('Aucune table installée ne la demande encore'), detail: t('Rangée dans la bibliothèque : elle sera liée à l’ajout de sa table.'), tone: 'quiet' },
    );
    if (r.versions.length > 1) {
      const label = (v: RomImport['versions'][number]) => `${v.inLibrary ? t('celle de la bibliothèque') : t('l’importée ({name})', { name: v.label })}, ${formatDate(v.mtimeMs)}, ${formatSize(v.size)}`;
      const next = r.versions[(r.keep + 1) % r.versions.length]!;
      rows.push({
        text: t('{n} versions différentes de {name}', { n: r.versions.length, name: r.name }),
        detail: t('Gardée : {kept} ({why}). L’autre va à la corbeille.', { kept: label(kept), why: r.decided ? t('choisie') : t('la plus récente') }),
        badges: [r.decided ? t('choisie') : t('la plus récente')],
        tone: 'warning',
        action: nextAction(),
      });
      choiceActions.push({
        label: next.inLibrary ? t('Garder la ROM de la bibliothèque') : t('Garder la ROM importée'),
        detail: r.name,
        run: () => {
          s.romChoices.set(r.key, next.hash);
          updatePlan(s);
        },
      });
    }
    return rows;
  }

  /** Ligne « Base VPS » d'une table du plan : jeu retenu, à choisir, ou absent. */
  function vpsPlanRow(table: TablePlan): Row {
    const v = table.vps!;
    if (v.chosen) {
      return {
        text: t('Base VPS : {game}', { game: vpsLabel(v.chosen.game) }),
        detail: v.chosen.table ? t('Table de {authors}', { authors: tableLabel(v.chosen.table) }) : undefined,
        badges: [v.decided ? t('choisi') : t('sûr à {percent} %', { percent: Math.round(v.chosen.score * 100) })],
        tone: 'ok',
      };
    }
    if (!v.candidates.length) return { text: t('Base VPS : jeu absent'), detail: t('Nom déduit des fichiers'), tone: 'quiet' };
    return {
      text: v.decided ? t('Base VPS : nom déduit des fichiers') : t('Base VPS : jeu incertain'),
      detail: v.decided ? t('Choisi à la place des propositions de la base') : tn(v.candidates.length, '{n} proposition ; sans choix, le nom est déduit des fichiers', '{n} propositions ; sans choix, le nom est déduit des fichiers'),
      badges: [v.decided ? t('choisi') : t('à choisir')],
      tone: v.decided ? 'quiet' : 'warning',
    };
  }

  // ---------- Import reprenable (importjournal.ts, import-reprise.ts) ----------

  /** Un import inachevé : la copie coupée, ou la copie finie dont les étapes d'après (cadrage, médias, collections) ne le sont pas. */
  const pendingImport = (): PendingInstall | undefined => {
    const copying = pendingInstall(importJournalDir(host.dataDir));
    if (copying) return copying;
    const finishing = pendingSuite(suiteDirOf(host.dataDir));
    return finishing && { id: 'suite', startedAt: finishing.startedAt, updatedAt: finishing.startedAt, tables: finishing.tables, tablesDone: finishing.tables, total: 0, done: 0, bytes: 0, finishing: true };
  };

  /** Ce que la suite de l'import doit pouvoir refaire, lu avant la copie (import-suite.ts). */
  function suiteOf(s: AddPlan, plan: NonNullable<AddPlan['plan']>, staging: string | undefined, origins: Map<string, { vpx: string; exe: string }>, copied: Set<string>): ImportSuite {
    const tableSteps = plan.tables.map((pt) => ({ folder: pt.folder, steps: pt.steps.filter((st) => st.kind === 'table') }));
    const scripts: ImportSuite['scripts'] = [];
    const menuFacts: ImportSuite['menuFacts'] = [];
    for (const pt of tableSteps) {
      for (const step of pt.steps) {
        const known = s.scripts.get(step.from.toLowerCase());
        if (known) scripts.push([step.from.toLowerCase(), known]);
        const facts = /\.vpx$/i.test(step.to) ? menuFactsFor(step.from) : undefined;
        if (facts) menuFacts.push([step.to, facts]);
      }
    }
    return {
      v: 1,
      startedAt: new Date().toISOString(),
      scripts,
      tables: tableSteps.map((pt) => ({ folder: pt.folder, files: pt.steps.map((st) => ({ from: st.from, to: st.to })) })),
      linkedFolders: plan.roms.flatMap((r) => r.links.filter((link) => link.state !== 'linked').map((link) => link.folder)),
      origins: [...origins],
      copied: [...copied],
      menuFacts,
      medias: plannedMedias(s),
      // Les questions du plan restées sans réponse : gardées dans « Tables à confirmer », le choix installé est celui du plan.
      confirm: entriesFromPlan(plan),
      ...(s.acquisition ? { acquisition: s.acquisition } : {}),
      ...(s.journey ? { journey: s.journey } : {}),
      ...(s.collect ? { collect: s.collect } : {}),
      ...(staging ? { staging } : {}),
    };
  }

  /** Les gestes de la suite de l'import, branchés sur la bibliothèque (import-suite.ts les appelle, ou les rejoue après une coupure). */
  function suiteDeps(trashDir: string): SuiteDeps {
    let borne: ReturnType<typeof pupCabinet> | undefined;
    return {
      firstIn: (folder) => host.tables().find((e) => samePath(e.folder, folder))?.file,
      noteConfirm: (entries) => {
        const count = toConfirm.record(entries);
        return count ? { text: tn(count, '{n} choix à confirmer', '{n} choix à confirmer'), detail: t('Ajouter une table > Tables à confirmer : accepte le choix installé ou prends-en un autre, rien n’est réimporté.'), tone: 'warning' } : undefined;
      },
      noteToVerify: (files) => toVerify.record(files),
      reload: (file) => reloadTables(file),
      rememberScript: (file, facts) => rememberScript(file, facts, host.dataDir),
      // La version et le jeu VPS que le menu d'origine notait (Popper : GAMEVER, WEBGameID, CUSTOM3, issue 19) : la version
      // déclarée passe avant celle du .vpx, que les auteurs oublient de changer ; le jeu VPS n'est repris que s'il existe dans la base.
      writeMenuFacts: (file, facts) => {
        const entry = find(file);
        if (!entry) return false;
        const known = facts.vpsId && vpsCached()?.games.some((g) => g.id === facts.vpsId);
        const infoFile = infoFileFor(entry, tablesDir());
        const before = readInfo(infoFile);
        const next = withMenuFacts(before, { version: facts.version, vpsId: known ? facts.vpsId : undefined });
        if (next === before) return false;
        applyOps([{ op: 'write', path: infoFile, content: JSON.stringify(next, null, 2) + '\n' }], { trashDir });
        return true;
      },
      // Avant les réparations : le cadrage de l'installation d'origine, figé (mode écrit dans le .ini), passe avant un
      // POV ou une vue reprise, que ces réparations ne posent que sur une table sans mode choisi.
      // Sans indice de l'import (dossier, archive, glisser-déposer) : la même table dans une autre installation du PC.
      frame: (file, hint, copiedHere) => {
        const table = find(file);
        if (!table) return false;
        let origin = hint;
        if (!origin && copiedHere && /\.vpx$/i.test(file)) {
          try {
            origin = findOriginTable(table.file, host.root ? [host.root] : []);
          } catch {
            // Installations illisibles : la table garde le cadrage de la borne.
          }
        }
        let framedAny = false;
        if (origin) {
          try {
            const orientation = host.playfieldOrientation?.();
            const framed = freezeOriginFraming(table.file, table.infoFile, origin.vpx, origin.exe, orientation);
            console.log(`Cadrage d'origine (${table.id}) : ${framed.summary}${framed.refused ? ` ; ${framed.refused}` : ''}.`); // i18n-ignore : journal
            if (framed.note) framedAny = true;
            // Le rattrapage au démarrage (origin-framing-catchup.ts) ne repasse pas sur une table traitée ici ; borne
            // pas décrite : il la reprendra une fois l'assistant d'écrans passé.
            if (orientation) rememberOriginCatchUp(host.dataDir, [{ file: table.file, record: { at: new Date().toISOString(), result: framed.note ? 'same' : 'refused', detail: framed.summary, context: catchUpContext(orientation) } }]);
          } catch (error) {
            console.log(`Cadrage d'origine (${table.id}) : non figé (${(error as Error).message}).`); // i18n-ignore : journal
          }
        } else if (copiedHere) {
          rememberOriginCatchUp(host.dataDir, [{ file: table.file, record: { at: new Date().toISOString(), result: 'none', detail: 'à l’ajout' } }]); // i18n-ignore : journal
        }
        return framedAny;
      },
      // Les réparations des PuP-Packs que le menu fait avant chaque partie (PUP_PLAY_REPAIRS), faites
      // dès l'installation : pack renommé et lancé, option, images nommées comme des vidéos…
      repair: (file) => {
        const table = find(file);
        if (!table || table.emulator === 'futurepinball') return;
        borne ??= pupCabinet(loadCabinet(host.dataDir));
        try {
          repairPupForPlay(table, { tablesDir: layout()!.tables, script: cachedScript(file, host.dataDir), cabinet: borne, orientation: host.playfieldOrientation?.(), dmdHidden: dmdHiddenFor(host.dataDir, loadCabinet(host.dataDir)?.id, table.id), b2sDmdScore: knownB2sDmdScore(table, host.dataDir, cachedScript(file, host.dataDir)) }, { trashDir });
        } catch (error) {
          console.log(`PuP-Pack (${table.id}) : réparation à l'installation impossible (${(error as Error).message}).`); // i18n-ignore : journal
        }
      },
      noteSource: (acquisition, files) => noteSource(acquisition, files),
      // Les médias de VPinMediaDB retenus dans le plan : ceux qui manquent aux nouvelles tables.
      fillMedias: async (files) => {
        const added: Row[] = [];
        busy = t('Médias de VPinMediaDB…');
        host.broadcast();
        const got = await mediaDownload.fillMissing(files);
        if (got.installed) added.push({ text: tn(got.installed, '{n} média de VPinMediaDB rangé', '{n} médias de VPinMediaDB rangés'), detail: t('{size} · source notée dans le .info de la table', { size: formatSize(got.bytes) }), tone: 'ok' });
        if (got.failed.length) added.push({ text: t('Médias non téléchargés (rien n’a été laissé)'), detail: got.failed.join(' · '), tone: 'warning' });
        // Ce que VPinMediaDB n'a pas pour la table : l'image du fronton et du plateau de la base VPS.
        const fromVps = await fillVpsImages(files);
        if (fromVps) added.push({ text: tn(fromVps, '{n} image de la base VPS rangée', '{n} images de la base VPS rangées'), detail: t('Fronton ou plateau que VPinMediaDB n’a pas pour cette table'), tone: 'ok' });
        return added;
      },
      // Tables reprises de Popper : la collection de chacune de ses listes, créée ou complétée (popper-collections-menu.ts).
      collect: (c) => popperCollections.afterImport(c.layout, c.vpx),
      cleanupStaging: (staging) => void cleanupImportStaging(staging, path.join(host.dataDir, 'staging')),
      breathe,
      hold: holdScriptCache,
      say: (text) => {
        busy = `${t('Installation…')} ${text}`;
        host.broadcast();
      },
    };
  }

  /** La copie avance : l'écran « Installation… » dit la table, sur combien, et la taille traitée. */
  function showImportProgress(p: InstallProgress): void {
    busy = importProgressText(p);
    host.broadcast();
  }

  const importResumeDeps = (back: () => void) => ({
    pending: pendingImport,
    back,
    resume: () => resumeImport(back),
    abandon: () => {
      discardInstall(importJournalDir(host.dataDir));
      clearSuite(suiteDirOf(host.dataDir));
      reloadTables();
      back();
    },
  });

  /** Reprend l'import resté inachevé, là où il s'est arrêté ; ce qui est fini n'est pas refait. */
  function resumeImport(back: () => void): void {
    void task(t('Reprise de l’import…'), async () => {
      // La copie d'abord (si elle est inachevée), puis tout ce qui la suit : cadrage d'origine, médias, collections.
      if (pendingInstall(importJournalDir(host.dataDir))) await planJob<null>({ language: language(), apply: { journalDir: importJournalDir(host.dataDir), resume: true } }, undefined, showImportProgress);
      reloadTables();
      const rest = loadSuite(suiteDirOf(host.dataDir));
      const added = rest ? (await finishInstall(suiteDirOf(host.dataDir), rest, suiteDeps(trashDirFor(layout()!.trash, 'Remplacé à l’import')))).added : []; // i18n-ignore : nom de dossier
      screen = { kind: 'notice', heading: t('Import repris'), lines: [t('Les tables restantes sont installées, avec leur cadrage d’origine, leurs médias et leurs collections.'), ...added.map((r) => r.text)], then: back };
      cursor = 0;
    });
  }

  /** Proposé au lancement : un import resté inachevé s'ouvre sur « Reprendre ». Faux si rien à reprendre. */
  function offerImportResume(): boolean {
    if (!layout() || !pendingImport()) return false;
    const back = () => leave();
    openCustom(() => importResumeScreen(importResumeDeps(back)));
    return true;
  }

  function install(s: AddPlan): void {
    const plan = s.plan!;
    const prepared = s.prepared!;
    void task(t('Installation…'), async () => {
      // La place a pu changer depuis le plan : revérifiée avant de copier quoi que ce soit.
      const short = importSpaceProblems(await planJob<ImportSpace>({ language: language(), spaceOf: plan, sizes: s.sizes ?? new Map(), linkScan: s.linkScan ?? new Map() }));
      if (short.length) throw new Error(short.join(' '));
      if (pendingImport()) throw new Error(t('Un import interrompu attend d’être repris ou abandonné : ouvre « Ajouter une table ».'));
      const trashDir = trashDirFor(layout()!.trash, 'Remplacé à l’import'); // i18n-ignore : nom de dossier
      const cleanupRoots = [layout()!.import, prepared.staging];
      const others = planVpx.othersFor(s, otherVpxMenu.list());
      // Tables reprises d'une autre installation : le .vpx d'origine et le VPX qui l'y jouait, pour figer son cadrage.
      const origins = new Map<string, { vpx: string; exe: string }>();
      // Les tables copiées par cet ajout (pas celles qu'une ROM relie seulement).
      const copied = new Set<string>();
      for (const t of plan.tables) {
        for (const step of t.steps.filter((st) => st.kind === 'table')) {
          copied.add(path.resolve(step.to).toLowerCase());
          const exe = s.vpxHints?.get(step.from.toLowerCase());
          if (exe) origins.set(path.resolve(step.to).toLowerCase(), { vpx: step.from, exe });
        }
      }
      for (const t of plan.tables) {
        // Le VPX de la table (autres-vpx.ts), écrit dans son .info avec le reste.
        // Version par version : chacune venait peut-être d'un autre VPX, et les versions déjà là gardent le leur.
        const vpxSteps = t.steps.filter((st) => st.kind === 'table' && /\.vpx$/i.test(st.to));
        if (others.length) {
          for (const step of vpxSteps) {
            const choice = planVpx.choiceFor(s, { ...t, steps: [step] }, others, host.vpxVersion?.());
            // Copie gérée de la série de l'autre installation (10.7, 10.6) : installée avant d'être choisie (vpx-gere.ts).
            if (await planVpx.ensure(choice, others, s.vpxHints?.get(step.from.toLowerCase()))) otherVpxMenu.refresh();
            t.info = withVpxChoice(t.info, choice, vpxSharedInfo(step.to, vpxSteps.map((st) => st.to)));
          }
        }
      }
      // Les fichiers, copiés dans le fil (install-apply.ts) : des gigaoctets, et les touches passent par ici.
      const archives = prepared.archives.filter((a) => a.mode === 'move').map((a) => a.path);
      // La suite de l'import, écrite avant la copie : de quoi refaire cadrage, médias et collections après une coupure.
      const suiteDir = suiteDirOf(host.dataDir);
      const suite = suiteOf(s, plan, prepared.staging, origins, copied);
      saveSuite(suiteDir, suite);
      try {
        await planJob<null>({ language: language(), apply: { tables: plan.tables, roms: plan.roms, archives, trashDir, cleanupRoots, journalDir: importJournalDir(host.dataDir) } }, undefined, showImportProgress);
      } catch (error) {
        // Rien n'a été copié (refus, place, erreur avant le journal) : pas de suite à reprendre. Un import coupé garde la sienne.
        if (!pendingInstall(importJournalDir(host.dataDir))) clearSuite(suiteDir);
        throw error;
      }
      // Tout ce qui suit la copie (import-suite.ts) : lectures de scripts, version du menu d'origine, cadrage d'origine, réparations
      // des PuP-Packs, provenance, médias, collections de Popper, choix à confirmer, tables à vérifier. La suite est écrite AVANT
      // la copie et chaque étape finie notée : une coupure, puis « Reprendre », refait ce qui manque et rien d'autre.
      const { checked, added } = await finishInstall(suiteDir, { suite, done: new Set() }, suiteDeps(trashDir));
      // Depuis le parcours d'une table : on y revient, il revérifie la table.
      if (s.journey && find(s.journey)) return journeyUi.open(s.journey, { text: t('Installé. La table est revérifiée.'), tone: 'ok' });
      const [first, ...rest] = checked;
      // Un grand import : le diagnostic de chaque table se fait avant sa première partie, ou maintenant à leur choix.
      if (checked.length > DIAGNOSE_NOW_UP_TO) {
        toVerify.openDone(checked, added);
      } else if (first) openDoctor(first, rest, true, added);
      else leave();
    });
  }

  /**
   * Après l'installation de fichiers récupérés depuis le catalogue : provenance dans le
   * .info de chaque table du jeu (CyberPinball.source : jeu et fichier VPS, version,
   * date), pour les mises à jour ; celle de chaque pièce de l'habillage (CyberPinball.parts :
   * fronton, PuP-Pack, couleurs, sons… avec leurs auteurs), pour les crédits ; éléments de la
   * liste d'attente marqués installés.
   */
  function noteSource(acquisition: NonNullable<AddPlan['acquisition']>, files: string[]): void {
    const table = acquisition.items.find((i) => i.kind === 'table');
    const parts = partSourcesFrom(acquisition.items, vpsDb?.games.find((g) => g.id === acquisition.gameId));
    if (table || Object.keys(parts).length) {
      for (const file of files) {
        const entry = find(file);
        if (!entry || (entry.info.Info?.VPSId && entry.info.Info.VPSId !== acquisition.gameId)) continue;
        const infoFile = infoFileFor(entry, tablesDir());
        let next = readInfo(infoFile);
        if (table) {
          next = setTableSource(next, {
            origin: 'VPS',
            vpsGameId: acquisition.gameId,
            vpsFileId: table.fileId,
            version: table.version,
            authors: table.authors,
            updatedAt: table.updatedAt,
            page: table.page,
            installedAt: new Date().toISOString(),
          });
        }
        if (Object.keys(parts).length) next = setPartSources(next, parts);
        applyOps([{ op: 'write', path: infoFile, content: JSON.stringify(next, null, 2) + '\n' }], { trashDir: trashDirFor(layout()!.trash, 'Remplacé à l’import') }); // i18n-ignore : nom de dossier
      }
      reloadTables(files[0]);
    }
    catalogUi.installed(acquisition.items);
  }

  // ---------- Touches et souris ----------

  function handleKey(input: Input, fromPhone = false): boolean {
    if (!screen) return false;
    if (busy) return true;
    if ((screen.kind === 'edit' || screen.kind === 'prompt') && screen.editor) {
      // Toute touche d'une saisie est un geste : sa validation pose le message qui suit (gesture-flash.ts).
      userGesture();
      editorKey(screen, input);
      notePromptInput();
      host.broadcast();
      return true;
    }
    if (screen.kind === 'pages') return pagesKey(screen, input);
    // Une lettre tapée sur un vrai clavier, dans le Menu système : la recherche s'ouvre avec elle.
    if (screen.kind === 'system' && typeToSearch && host.allows('menu.system')) {
      const char = typedChar(input);
      if (char) {
        userGesture();
        typeToSearch(char);
        return true;
      }
    }
    const built = build();
    const pickingPlayers = screen.kind === 'pinballFxModes';
    const KEYS = (pickingPlayers ? host.playerModeKeys?.() : undefined) ?? host.keys();
    const is = (group: string[]) => group.includes(input.code);
    if (pickingPlayers && (fromPhone || (input.isAutoRepeat && is(KEYS.confirm)))) return true;
    // Déplacer la sélection ou faire défiler n'est pas un geste : le message de l'écran reste (gesture-flash.ts).
    const navigation = is(KEYS.previous) || is(KEYS.next) || input.code === CONFIG_KEY || (host.zoneKeys?.() ?? []).includes(input.code) || PAGE_KEYS[input.code] !== undefined;
    if (built.keys && !navigation) userGesture();
    if (built.keys?.(input)) {
      host.broadcast();
      return true;
    }
    const n = built.actions.length;
    const ids = actionIds(built.actions);
    // Valider valide l'élément que la dernière vue montrait sous le curseur, même si la liste a bougé.
    cursor = followCursor(ids, cursor, screen, anchor);
    const start = cursor;
    const zones = screenZones(built, n);
    // Ordre des flippers : celui de l'affichage, de haut en bas (la colonne des choix en haut à droite au bureau).
    const order = visualOrder(built, n, host.landscape?.() ?? false);
    const edges = readingEdges(built, zones);
    // MagnaSave (F6) : la bascule attend le relâchement ; une autre touche entre-temps l'annule.
    if ((zones || edges) && (host.zoneKeys?.() ?? []).includes(input.code)) {
      if (!input.isAutoRepeat) zonePress = input.code;
      return true;
    }
    zonePress = undefined;
    const moving = is(KEYS.previous) || is(KEYS.next);
    if (!moving || !input.isAutoRepeat || hold?.code !== input.code) hold = moving && !input.isAutoRepeat ? { code: input.code, since: Date.now(), jumped: 0 } : undefined;
    zoneMemory.letter = undefined;
    // Tab / Maj+Tab : se déplacer au clavier quels que soient les boutons relevés.
    // Texte qui dépasse (reading.ts) : il fait partie du parcours, avant la première action.
    const read = (dir: -1 | 1, held: boolean): boolean => {
      if (!edges) return false;
      if (reading.active) applyReading(readingStep(edges, n, dir, held));
      else if (entersReading(edges, n, cursor, dir)) reading.active = true;
      else return false;
      return true;
    };
    if (input.code === CONFIG_KEY) {
      const dir = input.shift ? -1 : 1;
      if (!read(dir, false) && !listPages.page(screen, cursor, dir)) cursor = zoneStep(zones, n, cursor, dir, order);
    } else if (moving) {
      const dir = is(KEYS.previous) ? -1 : 1;
      const held = Boolean(hold && input.isAutoRepeat);
      if (read(dir, held)) {
        // Dans le texte ou vers lui : read l'a fait défiler, ou est passé du texte aux actions.
      } else if (listPages.page(screen, cursor, dir)) {
        // Plus rien à choisir de ce côté de la liste, ou un long contenu avant le suivant : elle défile d'une page, le choix reste.
      } else if (zones && hold && input.isAutoRepeat) {
        // Flipper tenu sur un écran à zones : il reste dans la sienne, s'arrête à son bout, puis accélère (par lettre sur une liste triée par nom).
        const now = Date.now();
        const moved = holdMove(zones, built.actions.map((a) => a.label), cursor, dir, now - hold.since, now - hold.jumped);
        if (moved.letter !== undefined) {
          if (moved.cursor !== cursor) hold.jumped = now;
          zoneMemory.letter = moved.letter;
        }
        cursor = moved.cursor;
      } else cursor = zoneStep(zones, n, cursor, dir, order);
      // Aperçu en direct : l'action survolée montre déjà son effet (grille du fronton), sans rien enregistrer.
      if (cursor !== start) built.actions[cursor]?.preview?.();
    } else if (is(KEYS.confirm)) {
      // Valider dans le texte : la page suivante, puis la première action ; jamais une action sans l'avoir choisie.
      if (edges && reading.active) applyReading(readingStep(edges, n, 1));
      else {
        userGesture();
        if (built.actions[cursor]?.run === built.back) expectBack();
        const before = screen;
        const selected = built.actions[cursor];
        afterRun(runAction(fromPhone ? selected?.runFromPhone ?? selected?.run : selected?.run, built.back, validatedOf(built, cursor)), before);
      }
    }
    // Retour dans le texte ou dans la liste de contenu : retour aux actions de l'écran ; Retour dans les actions : l'écran se ferme.
    else if (is(KEYS.exit)) {
      if (edges && reading.active) reading.active = false;
      else if (zones && zoneOf(zones, cursor) === 'list') cursor = leaveList(zones, ids, zonesMemory(), backIndex(built));
      else {
        userGesture();
        expectBack();
        built.back();
      }
    } else if (edges && PAGE_KEYS[input.code]) scrollReading(PAGE_KEYS[input.code]!);
    else {
      // Raccourci d'une entrée (affiché à droite de son libellé) : elle, sans s'y déplacer.
      const hit = built.actions.find((a) => a.shortcut?.matches(input));
      if (!hit) return false;
      reading.active = false;
      userGesture();
      const before = screen;
      afterRun(runAction(fromPhone ? hit.runFromPhone ?? hit.run : hit.run, built.back, validatedOf(built, built.actions.indexOf(hit))), before);
    }
    host.broadcast();
    return true;
  }

  /** Touche relâchée : la bascule de MagnaSave (F6), et la fin d'un flipper tenu (l'initiale montrée s'efface). */
  function handleKeyUp(input: Input): void {
    if (!screen || busy) return;
    // Touches propres à l'écran (pré-écoute du Juke-box : flipper relâché) : le relâchement aussi, pour l'écran qui le demande (keysUp).
    if (screen.kind === 'custom') {
      const built = build();
      if (built.keysUp && built.keys?.(input)) {
        host.broadcast();
        return;
      }
    }
    if (hold?.code === input.code) {
      hold = undefined;
      if (zoneMemory.letter !== undefined) {
        zoneMemory.letter = undefined;
        host.broadcast();
      }
    }
    if (zonePress !== input.code) return;
    zonePress = undefined;
    handleAction({ type: 'zone' });
  }

  /** Zone de lecture de l'écran affiché : remise à zéro quand un autre écran s'ouvre. */
  function readingState() {
    if (reading.screen !== screen) reading = { screen, key: reading.key + 1, active: false, move: { id: 0, dir: 1 } };
    return reading;
  }

  /**
   * L'écran peut avoir une zone de lecture : des sections, sans liste de contenu (qui se parcourt
   * déjà élément par élément), ni pages, ni clavier à l'écran. Le parcours d'une table n'en a pas :
   * chacune de ses étapes est rattachée à une action, que choisir amène dans la vue.
   */
  function readable(built: Built, zones: Zones | undefined): boolean {
    if (!screen || zones || screen.kind === 'pages' || built.media || built.health || built.journey || built.scoreboard || built.hub) return false;
    if ((screen.kind === 'edit' || screen.kind === 'prompt') && screen.editor) return false;
    return built.sections.length > 0;
  }

  /** Mesures du texte de l'écran s'il dépasse ; undefined sinon (ou pas encore mesuré). */
  function readingEdges(built: Built, zones: Zones | undefined): ReadingEdges | undefined {
    const r = readingState();
    if (readable(built, zones) && r.edges?.overflow) return r.edges;
    r.active = false;
    return undefined;
  }

  /** Une page de plus (`dir` 1) ou de moins dans le texte : le rendu la fait défiler. */
  function scrollReading(dir: -1 | 1): void {
    const r = readingState();
    r.move = { id: r.move.id + 1, dir };
  }

  function applyReading(move: ReadingMove): void {
    if (move.reading) {
      if (move.scroll) scrollReading(move.scroll);
      return;
    }
    reading.active = false;
    cursor = move.cursor;
  }

  /** Mémoire des zones de l'écran affiché : oubliée quand un autre écran s'ouvre. */
  function zonesMemory(): ZoneMemory {
    if (zoneMemory.screen !== screen) zoneMemory = { screen, memory: {} };
    return zoneMemory.memory;
  }

  /**
   * Commandes d'une interface propre (gestion du Juke-box), comme le bandeau des maquettes : en borne
   * les boutons (FLIPPERS, START, MAGNASAVE, EXIT), au bureau les touches (↑↓, ENTRÉE, F6, ÉCHAP).
   * Ce que fait chacun suit la zone où l'on est : dans la liste, Valider fait ce que dit l'écran
   * (« ouvrir ses morceaux », « cocher ou décocher »), Retour en sort ; MagnaSave seulement s'il y a une liste.
   */
  function appCommands(built: Built, zone: ReturnType<typeof zoneView>): { key: string; text: string; act?: UiAction }[] {
    const desk = host.landscape?.() ?? false;
    const inList = zone?.active === 'list';
    const extra = inList ? (built.listCommands ?? []) : [];
    const said = (c: { key: string; desk: string; text: string }) => ({ key: desk ? c.desk : c.key, text: c.text });
    const out: { key: string; text: string; act?: UiAction }[] = [
      { key: desk ? '↑↓' : t('Flippers'), text: t('choisir') },
      ...extra.filter((c) => c.first).map(said),
      { key: desk ? t('Entrée') : t('Valider'), text: inList && built.listStart ? built.listStart : t('confirmer') },
      ...extra.filter((c) => !c.first).map(said),
    ];
    // Le MagnaSave droit écoute (pré-écoute) : la bascule des zones est le gauche, le bandeau le dit.
    const rightTaken = (built.listCommands ?? []).some((c) => c.key === t('MagnaSave droit'));
    if (zone && (desk || hasZoneMagna(host.zoneKeys?.()))) out.push({ key: desk ? 'F6' : rightTaken ? t('MagnaSave gauche') : 'MagnaSave', text: inList ? t('actions') : t('la liste'), act: { type: 'zone' } });
    out.push({ key: desk ? t('Échap') : t('Retour'), text: inList ? t('sortir de la liste') : t('revenir'), act: inList ? { type: 'zone' } : { type: 'back' } });
    return out;
  }

  /** Rang de l'action qui fait la même chose que Retour (« Retour », « Annuler »…), s'il y en a une. */
  function backIndex(built: Built): number | undefined {
    const at = built.actions.findIndex((a) => a.run === built.back);
    return at >= 0 ? at : undefined;
  }

  /**
   * Repère de la liste de contenu pour le rendu : où est le choix, et ce que font Retour et MagnaSave.
   * `listCursor` : l'élément de la liste où l'on est, ou celui où MagnaSave ramènera (le détail
   * d'une galerie reste le sien sur les actions de l'écran).
   */
  function zoneView(zones: Zones | undefined, ids: (string | undefined)[]) {
    if (!zones) return undefined;
    const active = zoneOf(zones, cursor);
    return {
      active,
      listCursor: active === 'list' ? cursor : enterList(zones, ids, zonesMemory()),
      position: active === 'list' ? zones.list.indexOf(cursor) + 1 : undefined,
      total: zones.list.length,
      letter: active === 'list' ? zoneMemory.letter : undefined,
      tag: active === 'list' ? { key: t('Retour'), text: t('Sortir de la liste') } : { key: hasZoneMagna(host.zoneKeys?.()) ? 'MagnaSave' : t('Flippers'), text: t('Revenir à la liste') },
    };
  }

  function editorKey(s: EditorScreen, input: Input): void {
    const e = s.editor!;
    const KEYS = host.keys();
    const is = (group: string[]) => group.includes(input.code);
    // Caractère tapé sur un vrai clavier. Un bouton de la borne qui pilote le clavier
    // à l'écran (Valider, sur 1 par défaut ; flippers) ne tape rien, sauf quand on a
    // commencé à taper ou qu'on l'obtient avec Maj (le 1 d'un clavier AZERTY).
    const char = input.key && input.key.length === 1 ? input.key : undefined;
    const button = [KEYS.previous[0], KEYS.next[0], KEYS.confirm[0]].includes(input.code);
    const typing = e.kind !== 'choice' && char !== undefined && (!button || ('typed' in e && Boolean(e.typed)) || Boolean(input.shift));
    if (is(KEYS.exit)) return closeEditor(s, false);
    // Ctrl+V : le texte du presse-papiers (un lien de playlist YouTube…), sur une seule ligne.
    if (e.kind === 'code' && input.control && input.code === 'KeyV') {
      void Promise.resolve(clipboard.readText()).then((text) => {
        if (screen !== s || s.editor !== e) return;
        codeInsert(e, text);
        host.broadcast();
      });
      return;
    }
    if (e.kind === 'text' && input.control && input.code === 'KeyV') {
      void Promise.resolve(clipboard.readText()).then((text) => {
        const pasted = text.replace(/\s+/g, ' ').trim();
        if (!pasted || screen !== s || s.editor !== e) return;
        // Champ à préfixe : une adresse entière collée remplace ce qui est tapé (pas de préfixe en double).
        if (e.prefixes && isFullAddress(pasted)) {
          e.value = pasted;
          delete e.at;
        } else insertAtCaret(e, pasted);
        e.typed = true;
        e.armed = false;
        notePromptInput();
        host.broadcast();
      });
      return;
    }
    if (e.kind === 'text') {
      // Flèches gauche et droite d'un clavier (pas celles relevées comme boutons de la borne),
      // Début, Fin : le point d'insertion. Haut et bas parcourent toujours les touches à l'écran.
      const arrow = (input.code === 'ArrowLeft' || input.code === 'ArrowRight') && !button;
      if (typing) {
        insertAtCaret(e, char!);
        e.typed = true;
        e.armed = false;
      } else if (input.code === 'Backspace') eraseChar(e);
      else if (input.code === 'Delete') eraseAfterCaret(e);
      else if (arrow) moveCaret(e, input.code === 'ArrowLeft' ? -1 : 1);
      else if (input.code === 'Home' || input.code === 'End') moveCaret(e, input.code === 'Home' ? 'start' : 'end');
      else if (input.code === 'Enter' || input.code === 'NumpadEnter') closeEditor(s, true);
      // Flippers : toujours la touche précédente ou suivante, même après un texte tapé (flipperMovesKey).
      else if ((is(KEYS.previous) || is(KEYS.next)) && flipperMovesKey(e.typed, input)) moveKeyCursor(e, is(KEYS.previous) ? -1 : 1);
      else if (is(KEYS.confirm)) pressKey(s, e.cursor);
    } else if (e.kind === 'code') {
      if (typing && !input.control && isCodeSign(char)) {
        codeInsert(e, char);
        e.typed = true;
      } else if (input.code === 'Backspace') codeErase(e);
      // Start de la borne sur Entrée : il choisit la touche à l'écran, sauf pour qui tape au clavier.
      else if (input.code === KEYS.confirm[0] && !e.typed) pressKey(s, e.cursor);
      else if (input.code === 'Enter' || input.code === 'NumpadEnter') closeEditor(s, true);
      else if ((is(KEYS.previous) || is(KEYS.next)) && flipperMovesKey(e.typed, input)) e.cursor = (e.cursor + (is(KEYS.previous) ? CODE_KEYS.length - 1 : 1)) % CODE_KEYS.length;
      else if (is(KEYS.confirm)) pressKey(s, e.cursor);
    } else if (e.kind === 'choice') {
      if (is(KEYS.previous)) e.cursor = (e.cursor - 1 + e.choices.length) % e.choices.length;
      else if (is(KEYS.next)) e.cursor = (e.cursor + 1) % e.choices.length;
      else if (is(KEYS.confirm)) chooseManufacturer(s as Extract<Screen, { kind: 'edit' }>, e.choices[e.cursor]!);
    } else {
      if (typing && /\d/.test(char!)) {
        e.typed = (e.typed + char).slice(-4);
        e.value = Number(e.typed);
      } else if (input.code === 'Backspace') {
        e.typed = e.typed.slice(0, -1);
        if (e.typed) e.value = Number(e.typed);
      } else if (input.code === 'Enter' || input.code === 'NumpadEnter') closeEditor(s, true);
      else if (is(KEYS.previous)) e.cursor = (e.cursor - 1 + NUMPAD.length) % NUMPAD.length;
      else if (is(KEYS.next)) e.cursor = (e.cursor + 1) % NUMPAD.length;
      else if (is(KEYS.confirm)) pressKey(s, e.cursor);
    }
  }

  function chooseManufacturer(s: Extract<Screen, { kind: 'edit' }>, choice: string): void {
    if (choice === otherManufacturer()) {
      s.editor = { kind: 'text', field: 'Manufacturer', label: t('Fabricant'), value: s.fields.Manufacturer, cursor: 0, shift: false, typed: false };
      return;
    }
    s.fields.Manufacturer = choice;
    closeEditor(s, false);
  }

  /** Touche du clavier à l'écran (bouton Valider ou clic). */
  function pressKey(s: EditorScreen, index: number): void {
    const e = s.editor!;
    if (e.kind === 'choice') return chooseManufacturer(s as Extract<Screen, { kind: 'edit' }>, e.choices[index]!);
    if (e.kind === 'code') {
      const then = codePress(e, index);
      return then ? closeEditor(s, then === 'ok') : undefined;
    }
    if (e.kind === 'number') {
      e.cursor = index;
      const key = NUMPAD[index]!;
      if (key === 'OK') return closeEditor(s, true);
      if (key === 'Annuler') return closeEditor(s, false); // i18n-ignore : identifiant de touche
      if (key === '−' || key === '+') {
        e.value += key === '+' ? 1 : -1;
        e.typed = '';
      } else if (key === 'Effacer') {
        e.typed = e.typed.slice(0, -1);
        if (e.typed) e.value = Number(e.typed);
      } else {
        e.typed = (e.typed + key).slice(-4);
        e.value = Number(e.typed);
      }
      return;
    }
    e.cursor = index;
    // Panneau des emojis, après les touches : l'emoji au point d'insertion, ou sa touche « Lettres ».
    if (e.emoji && index >= keyCount(e)) {
      const at = index - keyCount(e);
      if (at === EMOJI_CLOSE) return closeEmojis(e);
      const emoji = KEYBOARD_EMOJIS[at];
      if (emoji) insertAtCaret(e, emoji);
      e.shift = false;
      return;
    }
    // Touches de préfixe, après le clavier : « Playlist », « Vidéo » (le préfixe revient s'il était retiré).
    if (index >= KEYBOARD.length) {
      if (!e.prefixes?.[index - KEYBOARD.length]) return;
      e.prefixAt = index - KEYBOARD.length;
      e.prefixOff = false;
      e.armed = false;
      return;
    }
    const key = KEYBOARD[index]!;
    if (key === 'OK') return closeEditor(s, true);
    if (key === 'Annuler') return closeEditor(s, false); // i18n-ignore : identifiant de touche
    if (key === 'Effacer') return eraseChar(e);
    if (key === '◀' || key === '▶') return moveCaret(e, key === '◀' ? -1 : 1);
    if (key === 'Emoji') {
      // Pas d'emoji dans un lien ou un identifiant (champ à préfixe) : la touche y est grisée.
      if (e.prefixes) return;
      if (e.emoji) return closeEmojis(e);
      e.emoji = true;
      e.cursor = keyCount(e);
      return;
    }
    e.armed = false;
    if (key === 'Maj') e.shift = !e.shift;
    else if (e.prefixes) {
      // Un identifiant : la lettre telle que montrée, Maj reste enclenché (verrou).
      const ch = key === 'Espace' ? ' ' : key;
      insertAtCaret(e, e.shift ? ch.toUpperCase() : ch.toLowerCase());
    } else {
      const ch = key === 'Espace' ? ' ' : key;
      // Majuscule en début de mot, minuscule ailleurs ; Maj inverse pour un caractère.
      insertAtCaret(e, atWordStart(e) !== e.shift ? ch.toUpperCase() : ch.toLowerCase());
      e.shift = false;
    }
  }

  /** Ferme le panneau des emojis : le curseur revient sur la touche qui l'ouvre. */
  function closeEmojis(e: Extract<Editor, { kind: 'text' }>): void {
    e.emoji = false;
    e.cursor = KEYBOARD.indexOf('Emoji');
  }

  /**
   * Flippers sur le clavier à l'écran : la touche précédente ou suivante. Panneau des emojis
   * ouvert : ils parcourent ses emojis et sa touche « Lettres » (un clic ailleurs y ramène).
   */
  function moveKeyCursor(e: Extract<Editor, { kind: 'text' }>, step: -1 | 1): void {
    const count = keyCount(e);
    if (!e.emoji) {
      e.cursor = (e.cursor + step + count) % count;
      return;
    }
    const panel = EMOJI_CLOSE + 1;
    const at = e.cursor - count;
    e.cursor = count + (at < 0 || at >= panel ? 0 : (at + step + panel) % panel);
  }

  /**
   * Texte arrivé sans touche (panneau des emojis de Windows, Win + point ; méthode de saisie
   * d'une autre langue), remis par la page : au point d'insertion, sur une seule ligne.
   */
  function insertText(s: EditorScreen, text: string): void {
    const e = s.editor!;
    const clean = cleanInserted(text);
    if (!clean) return;
    if (e.kind === 'code') codeInsert(e, clean);
    else if (e.kind === 'text') {
      insertAtCaret(e, clean);
      e.typed = true;
      e.armed = false;
    } else if (e.kind === 'number' && /\d/.test(clean)) {
      e.typed = (e.typed + clean.replace(/\D/g, '')).slice(-4);
      e.value = Number(e.typed);
    }
  }

  /** Touches du clavier à l'écran, celles des préfixes comprises. */
  function keyCount(e: Extract<Editor, { kind: 'text' }>): number {
    return KEYBOARD.length + (e.prefixes?.length ?? 0);
  }

  /** Le préfixe affiché devant le texte : aucun s'il est retiré, ou si le texte est une adresse entière. */
  function shownPrefix(e: Extract<Editor, { kind: 'text' }>): string | undefined {
    if (!e.prefixes || e.prefixOff || isFullAddress(e.value)) return undefined;
    return e.prefixes[e.prefixAt ?? 0]?.text;
  }

  /**
   * Retour arrière : le dernier caractère tapé. Le champ vide, le préfixe ne part qu'au second
   * retour arrière de suite (le premier prévient) : jamais effacé par erreur d'un seul appui.
   */
  function eraseChar(e: Extract<Editor, { kind: 'text' }>): void {
    // Le caractère avant le point d'insertion ; au début d'un texte non vide, rien (le préfixe reste).
    if (e.value || !shownPrefix(e)) {
      eraseBeforeCaret(e);
      e.armed = false;
      return;
    }
    if (e.armed) {
      e.prefixOff = true;
      e.armed = false;
    } else e.armed = true;
  }

  function handleAction(action: UiAction, fromPhone = false): void {
    // Mesure du texte : même pendant une opération, sinon elle serait perdue (le rendu ne la renvoie qu'au changement).
    if (action.type === 'reading') {
      if (!screen) return;
      const r = readingState();
      if (action.key !== r.key) return;
      const was = r.edges?.overflow;
      r.edges = { overflow: action.overflow, top: action.top, bottom: action.bottom };
      if (!action.overflow) r.active = false;
      // Le texte se met à dépasser, ou plus : repère et aide changent.
      if (was !== action.overflow) host.broadcast();
      return;
    }
    // Mesure autour du choix d'une liste : de même ; elle ne change rien à l'affichage.
    if (action.type === 'listSkip') {
      if (screen) listPages.measured(screen, action);
      return;
    }
    if (busy) return;
    if (action.type === 'drop') {
      if (!action.paths.length || !host.peut('files.drop')) return;
      userGesture();
      // Sur l'écran des médias d'un jeu, un fichier déposé est un média de ce jeu.
      const onScreen = screen ? build().drop : undefined;
      if (onScreen) onScreen(action.paths);
      else startImport(action.paths, 'copy');
      return;
    }
    if (!screen || (fromPhone && screen.kind === 'pinballFxModes')) return;
    if (action.type === 'editor' && (screen.kind === 'edit' || screen.kind === 'prompt') && screen.editor) {
      userGesture();
      pressKey(screen, action.index);
      notePromptInput();
      host.broadcast();
    } else if (action.type === 'editor-text' && (screen.kind === 'edit' || screen.kind === 'prompt') && screen.editor && typeof action.text === 'string') {
      userGesture();
      insertText(screen, action.text);
      notePromptInput();
      host.broadcast();
    } else if (action.type === 'editor-result' && screen.kind === 'prompt' && screen.live && screen.editor?.kind === 'text' && Number.isInteger(action.index)) {
      // Un résultat cliqué sous le texte : la saisie se ferme d'elle-même, il s'ouvre.
      userGesture();
      const s = screen;
      endPromptInput(s);
      s.live!.pick((s.editor as { value: string }).value, action.index);
      host.broadcast();
    } else if (action.type === 'crop') {
      // Glisser ou molette sur l'image d'un recadrage : l'écran décrit s'en charge, puis se redessine.
      build().crop?.input({ ...(action.dx !== undefined ? { dx: action.dx } : {}), ...(action.dy !== undefined ? { dy: action.dy } : {}), ...(action.zoom !== undefined ? { zoom: action.zoom } : {}) });
      host.broadcast();
    } else if (action.type === 'mixer') {
      // Glisser ou molette sur une barre du mixeur : l'écran décrit règle la sortie, puis se redessine.
      userGesture();
      build().mixer?.input(action.index, action.percent);
      host.broadcast();
    } else if (action.type === 'back') {
      userGesture();
      if ((screen.kind === 'edit' || screen.kind === 'prompt') && screen.editor) closeEditor(screen, false);
      else {
        expectBack();
        build().back();
      }
      host.broadcast();
    } else if (action.type === 'zone') {
      if (screen.kind === 'pages' || ((screen.kind === 'edit' || screen.kind === 'prompt') && screen.editor)) return;
      const built = build();
      const zones = screenZones(built, built.actions.length);
      // Texte qui dépasse : MagnaSave y entre, ou en ressort sur l'action d'où l'on venait.
      if (!zones && readingEdges(built, zones)) {
        reading.active = !reading.active;
        return host.broadcast();
      }
      if (!zones) return;
      const ids = actionIds(built.actions);
      cursor = switchZone(zones, ids, followCursor(ids, cursor, screen, anchor), zonesMemory(), backIndex(built));
      host.broadcast();
    } else if (action.type === 'hub-tab') {
      userGesture();
      build().selectHubTab?.(action.tab);
      host.broadcast();
    } else if (action.type === 'focus') {
      const built = build();
      const index = resolveActivation(actionIds(built.actions), action.index, action.id);
      if (index === undefined) return host.broadcast();
      cursor = index;
      reading.active = false;
      host.broadcast();
    } else if (action.type === 'activate') {
      const built = build();
      // L'élément cliqué, où qu'il soit maintenant ; disparu entre-temps : rien, l'écran se redessine.
      const index = resolveActivation(actionIds(built.actions), action.index, action.id);
      if (index === undefined) return host.broadcast();
      cursor = index;
      reading.active = false;
      userGesture();
      host.broadcast();
      if (built.actions[index]!.run === built.back) expectBack();
      const before = screen;
      const selected = built.actions[index]!;
      afterRun(runAction(fromPhone ? selected.runFromPhone ?? selected.run : selected.run, built.back, validatedOf(built, index)), before);
      watchIndex(before, selected, built);
    }
  }

  // ---------- Vue envoyée au rendu ----------

  /** QR code de l'élément choisi : calculé pour lui seul, l'adresse montrée sans « https:// » ni « www. ». */
  function actionQrView(qr: Action['qr']) {
    if (!qr) return undefined;
    return { qr: qrRows(qr.url), title: qr.title, url: qr.caption ?? qr.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), ...(qr.hint ? { hint: qr.hint } : {}) };
  }

  function view() {
    if (!screen) {
      arrived(undefined);
      return undefined;
    }
    const built = build();
    arrived(placeOf(screen, built), screen);
    const ids = actionIds(built.actions);
    cursor = followCursor(ids, cursor, screen, anchor);
    // À l'arrivée, jamais sur une action qui envoie : Valider n'envoie que ce que le joueur a choisi.
    if (!busy) cursor = arrivalCursor(cursor, built.actions.map((a) => a.sends === true), screen, anchor);
    const zones = screenZones(built, built.actions.length);
    // Passage d'une zone à l'autre, par n'importe quel geste (flipper, MagnaSave, Retour, clic) : retenu pour y revenir.
    if (zones && anchor?.screen === screen && anchor.cursor < built.actions.length) {
      const memory = zonesMemory();
      zoneMemory.memory = rememberZones(zones, memory, { index: anchor.cursor, id: anchor.id }, cursor);
    }
    anchor = anchorOf(screen, cursor, ids, Boolean(busy));
    warnUnkeyed(built, ids);
    const zone = zoneView(zones, ids);
    const readingOn = Boolean(readingEdges(built, zones));
    const read = readable(built, zones) ? readingState() : undefined;
    soundPreview = playsSoundPreview(built.media);
    const remoteBar = screen.kind === 'edit' || screen.kind === 'prompt' ? (screen.editor && screen.editor.kind !== 'choice' ? host.phoneRemote?.bar() : undefined) : undefined;
    // Résultats à chaque lettre (recherche du Menu système) : entre le texte et les touches.
    const live = screen.kind === 'prompt' && screen.live && screen.editor?.kind === 'text' ? screen.live.rows(screen.editor.value) : undefined;
    const editorView = (screen.kind === 'edit' || screen.kind === 'prompt') && screen.editor ? { ...viewEditor(screen.editor), remoteBar, remote: remoteBar ? remoteBlock(remoteBar, 'keyboard') : undefined, ...(live ? { live } : {}) } : undefined;
    // « Chercher sur le web… » n'a son icône que dans un menu à icônes : seule, elle décalerait tous les libellés.
    const iconMenu = built.actions.some((a) => a.icon && !a.web);
    return {
      screen: screen.kind,
      heading: built.heading,
      favorite: built.favorite || undefined,
      icon: built.icon ?? (TABLE_SCREENS.includes(screen.kind) ? undefined : section),
      subheading: built.subheading,
      avatar: built.avatar,
      lead: built.lead,
      sections: built.sections,
      crop: built.crop ? { src: built.crop.src, width: built.crop.width, height: built.crop.height, box: built.crop.box, caption: built.crop.caption } : undefined,
      mixer: built.mixer ? { bars: built.mixer.bars } : undefined,
      remote: built.remoteView ? built.remoteView : built.remote ? remoteBlock(built.remote, 'screen', built.remoteWording) : built.phone && host.phoneRemote?.bar() ? remoteBlock(host.phoneRemote.bar()!, built.phoneBand ? 'keyboard' : 'screen', built.remoteWording) : undefined,
      remoteBand: built.phoneBand,

      back: backLabel(built),
      // Dans la liste d'un écran à deux zones, Retour n'y ramène pas : il passe aux actions, le bouton le dit (et fait de même au clic).
      backTag: zone?.active === 'list' ? { key: t('Retour'), text: t('actions') } : undefined,
      actions: built.actions.map(({ label, detail, tone, icon, flag, web, attention, activeChoice, badge, shortcut, field, group, swatch, run }, i) => ({ label: shownLabel({ label, run }, built.back), detail, group, tone, icon: web && !iconMenu ? undefined : icon, flag, activeChoice, swatch, attention: attention || undefined, badge: badge ? menuBadgeLabel(badge) : undefined, keys: shortcut?.keys.length ? shortcut.keys : undefined, field, id: ids[i] })),
      // La page web de l'élément choisi (une ligne des crédits) : son QR code sous les actions.
      actionQr: actionQrView(built.actions[cursor]?.qr),
      media: markAnimated(built.media),
      variant: built.variant,
      actionsTitle: built.actionsTitle,
      app: built.app,
      // Interface propre : ses commandes, une pastille par bouton (ou touche), cliquables quand elles ont un geste.
      commands: built.app ? appCommands(built, zone) : undefined,
      journey: built.journey,
      health: built.health,
      scoreboard: built.scoreboard,
      // Écran à onglets et à cartes (hub-screen.ts) : il se dessine en entier (app/renderer/hub.js).
      hub: built.hub,
      scores: built.scores,
      // Rubrique Applications : la grille, la fiche et les commandes (app/renderer/applications.js).
      apps: built.apps,
      games: built.games,
      newsPage: built.newsPage,
      // Calibrage des lunettes 3D (anaglyph-menu.ts) : les deux visages et la consigne.
      anaglyph: built.anaglyph,
      tabs: built.tabs,
      // L'ordre des flippers (visualOrder) : le garde-fou de mise en page le compare à celui de l'affichage.
      order: visualOrder(built, built.actions.length, host.landscape?.() ?? false),
      zone,
      // Zone de lecture : le rendu mesure le texte, le met dans un cadre s'il dépasse et le fait défiler.
      reading: read
        ? {
            key: read.key,
            active: read.active,
            move: read.move,
            tag: read.active ? { key: t('Retour'), text: t('Revenir aux actions') } : { key: hasZoneMagna(host.zoneKeys?.()) ? 'MagnaSave' : t('Flippers'), text: t('Faire défiler le texte') },
          }
        : undefined,
      // Contenu qu'un flipper passerait sans le montrer : le rendu le mesure autour du choix et fait défiler la page demandée.
      listPage: listPages.view(screen),
      // Dans le texte, aucune action n'est choisie : le cadre du texte porte le choix.
      cursor: read?.active ? -1 : cursor,
      busy,
      // Action validée qui n'a pas fini : sous l'écran de travail long (busy), qui parle déjà pour elle, rien de plus.
      pending: busy ? undefined : pending.view(),
      editor: editorView,
      pages: screen.kind === 'pages' ? pagesView(screen) : undefined,
      hint: zoneGestureText(screen.kind === 'pages'
        ? built.actions.some((a) => a.key === 'sheet:request')
          ? t('Valider : demander la fiche dans ta langue · Flippers : tourner les pages · Retour : à la fiche')
          : built.actions.length > 1
          ? t('Flippers : page précédente ou suivante · Valider : page suivante · Retour : à la fiche')
          : t('Valider ou Retour : à la fiche')
        : editorView
        ? editorView.kind === 'choice'
          ? t('Flippers : choisir · Valider : confirmer · Retour : annuler')
          : editorView.remoteBar?.phase === 'pending'
            ? t('Valider : accepter le téléphone · Retour : le refuser')
            : host.phoneRemote?.connected() === 'menu'
              ? t('Tape sur le téléphone · ou flippers : choisir une touche · Valider : la taper · Retour : annuler')
              : t('Flippers : choisir une touche · Valider : la taper · Retour : annuler · ou tape au clavier, Entrée pour valider')
        : read?.active
          ? t('Flippers : faire défiler, tenus pour aller vite · Valider ou Entrée : page suivante · Retour ou Échap : revenir aux actions · MagnaSave ou F6 : actions de l’écran')
        : zone?.active === 'list'
          ? built.listHint
            ? built.listHint
            : built.listStart
            ? t('Flippers : parcourir, tenus pour aller vite · Valider ou Entrée : {start} · Retour ou Échap : sortir de la liste · MagnaSave ou F6 : actions de l’écran', { start: built.listStart })
            : t('Flippers : parcourir, tenus pour aller vite · Valider ou Entrée : confirmer · Retour ou Échap : sortir de la liste · MagnaSave ou F6 : actions de l’écran')
          : `${built.hint ?? t('Flippers ou Tab : choisir · Valider ou Entrée : confirmer · Retour ou Échap : revenir · souris')}${zone ? ` · ${t('MagnaSave ou F6 : la liste')}` : readingOn ? ` · ${t('MagnaSave ou F6 : le texte')}` : ''}`, host.zoneKeys?.()),
    };
  }

  /**
   * Cartes sans identité (deux propositions au même libellé, sans clé) : le curseur ne
   * peut les suivre que par leur rang, et une liste qui bouge ferait valider une autre
   * carte (focus.ts). Signalé une fois par écran dans le journal, pour le corriger.
   */
  /**
   * Un écran est reconstruit plusieurs fois à chaque touche (la touche, la vue, le téléphone) et les
   * touches attendent sa fin : une construction qui lit le disque à proportion des fichiers (une
   * estimation, une liste de sauvegardes, un relevé) rend les flippers lents et fait perdre des
   * appuis. Le journal le dit une fois par écran ; le correctif est de lire à l'ouverture de
   * l'écran (task) et de garder le résultat.
   */
  const slowWarned = new Set<string>();
  function warnSlowBuild(built: Built, ms: number): void {
    if (ms < SLOW_BUILD_MS || slowWarned.has(built.heading)) return;
    slowWarned.add(built.heading);
    console.warn(`Écran « ${built.heading} » lent à construire : ${Math.round(ms)} ms, refaits à chaque touche. Lire le disque à son ouverture, pas en le construisant.`); // i18n-ignore : journal
  }

  /**
   * L'ouverture d'un écran (sa première construction, qui lit le disque) : une fois par écran, pas à
   * chaque touche ; dite au journal quand elle se fait attendre (dossier de milliers de fichiers).
   */
  const openingWarned = new Set<string>();
  function warnSlowOpening(built: Built, ms: number): void {
    if (ms < SLOW_OPENING_MS || openingWarned.has(built.heading)) return;
    openingWarned.add(built.heading);
    console.warn(`Écran « ${built.heading} » long à ouvrir : ${Math.round(ms)} ms.`); // i18n-ignore : journal
  }

  /**
   * En essai (démonstrations, bancs hors écran), chaque lecture du disque faite en construisant un
   * écran est comptée (build-guard.ts) : le chronomètre ne voit que les gros cas, sur une borne chargée.
   * Dit une fois par écran, avec les fonctions et le premier chemin lu de chacune.
   */
  const diskWatch = diskWatchEnabled();
  const diskWarned = new Set<string>();
  function watchedBuild(): Built {
    const { value: built, reads } = countDiskReads(buildScreen);
    warnDiskReads(built, reads);
    return built;
  }
  function warnDiskReads(built: Built, reads: DiskReads): void {
    if (!reads.count || diskWarned.has(built.heading)) return;
    diskWarned.add(built.heading);
    console.warn(`Écran « ${built.heading} » lit le disque en se construisant : ${describeDiskReads(reads)}. Lire à son ouverture, pas en le construisant.`); // i18n-ignore : journal
  }

  const unkeyedWarned = new Set<string>();
  function warnUnkeyed(built: Built, ids: (string | undefined)[]): void {
    const loose = (built.media?.cards ?? []).filter((c) => c.action !== undefined && ids[c.action] === undefined);
    if (!loose.length || unkeyedWarned.has(built.heading)) return;
    unkeyedWarned.add(built.heading);
    console.warn(`Écran « ${built.heading} » : ${loose.length} carte(s) sans identité (clé ou libellé unique) ; le curseur les suit par leur rang.`);
  }

  /**
   * Libellé du bouton de retour en tête d'écran : le nom de l'écran où il mène (« Neon Abyss »,
   * « Téléchargements », « Menu des tables »), d'après le parcours (backtrail.ts). Une action
   * de retour qui dit autre chose qu'un retour (« Annuler », « Retour sans enregistrer ») garde
   * son libellé. Aucun bouton quand cette action est la seule de l'écran (un message à lire,
   * « Continuer ») : elle est déjà sous la main.
   */
  function backLabel(built: Built): string | undefined {
    const same = built.actions.find((a) => a.run === built.back);
    if (same && built.actions.length === 1) return undefined;
    if (same && !plainReturn(same.label)) return same.label;
    return backTrail.destination().heading;
  }

  /**
   * Libellé de l'action de retour, au bas de la liste : un « Retour » qui ne dit rien nomme sa
   * destination, comme le bouton en tête (« Retour : Menu système ») ; « Retour à la fiche » qui
   * mène en fait à « Gérer la table » (les écrans qui s'en ouvrent y reviennent) le dit aussi.
   */
  /**
   * Le libellé d'une action tel que la borne l'affiche, le même pour l'écran et pour le téléphone
   * (remoteScreen) : le téléphone montrait « Retour » quand la borne disait « Retour : Menu système ».
   */
  function shownLabel(action: { label: string; run: unknown }, back: unknown): string {
    return action.run === back ? backActionLabel(action.label) : action.label;
  }

  function backActionLabel(label: string): string {
    const to = backTrail.destination();
    if (label === t('Retour')) return t('Retour : {screen}', { screen: to.heading });
    if (label !== t('Retour à la fiche')) return label;
    return to.kind === 'sheet' || to.kind === 'wheel' ? label : t('Retour : {screen}', { screen: to.heading });
  }

  /** « Retour », « Retour à la fiche », « Retour aux tables »… : un retour qui ne dit rien de plus que sa destination. */
  function plainReturn(label: string): boolean {
    return label === t('Retour') || /^(Retour (à|au|aux) |Back to )/.test(label); // i18n-ignore : forme des libellés de retour, dans les deux langues
  }

  // ---------- Retour nommé : le parcours des écrans (backtrail.ts) ----------

  /** Le parcours : le menu des tables (la roue, ou la liste des titres) quand plus rien n'est ouvert. */
  const backTrail = new BackTrail<Screen>(() => ({ key: 'wheel', kind: 'wheel', heading: t('Écran des tables') }));

  /** L'écran affiché, reconnu par sa sorte, sa table, son titre (et sa place déclarée) : le même écran rouvert a la même clé. */
  function placeOf(s: Screen, built: Built): BackPlace {
    const file = 'file' in s && typeof s.file === 'string' ? s.file : '';
    const kind = s.kind === 'sheet' && s.manage ? 'sheet+manage' : s.kind;
    return { key: `${kind}|${file}|${built.heading}${built.place ? `|${built.place}` : ''}`, kind, heading: built.heading };
  }

  /** Un retour va partir de l'écran affiché : ce qu'annonce son bouton, vérifié à l'arrivée. */
  function expectBack(): void {
    backTrail.expect();
  }

  /**
   * L'écran affiché (undefined : la gestion des tables fermée) : le parcours avance ou revient. Un
   * retour arrivé ailleurs que là où son bouton le disait est appris, et dit au journal, pour que
   * l'écran déclare sa destination.
   */
  function arrived(place: BackPlace | undefined, s?: Screen): void {
    const surprise = backTrail.arrive(place, s);
    if (surprise) console.warn(`Retour de « ${surprise.from} » : le bouton annonçait « ${surprise.announced} », arrivé sur « ${surprise.landed} ».`); // i18n-ignore : journal
  }

  function viewEditor(e: Editor) {
    if (e.kind === 'code') return viewCodeEditor(e, keyLabel);
    if (e.kind === 'choice') return { kind: e.kind, label: e.label, keys: e.choices, cursor: e.cursor, value: undefined as string | undefined };
    if (e.kind === 'number') return { kind: e.kind, label: e.label, keys: NUMPAD.map(keyLabel), cursor: e.cursor, value: String(e.value) };
    const upper = e.prefixes ? e.shift : atWordStart(e) !== e.shift;
    // Le préfixe affiché : sa touche cochée (son état se lit sans couleur).
    const keys = [...KEYBOARD.map((k) => (k.length === 1 ? (upper ? k : k.toLowerCase()) : keyLabel(k))), ...(e.prefixes ?? []).map((p, i) => (!e.prefixOff && i === (e.prefixAt ?? 0) ? `✓ ${p.label}` : p.label))];
    const prefix = shownPrefix(e);
    // Touche du préfixe affiché : allumée, comme Maj enclenché.
    const on = e.prefixes && !e.prefixOff ? [KEYBOARD.length + (e.prefixAt ?? 0)] : e.emoji ? [KEYBOARD.indexOf('Emoji')] : [];
    // La touche Maj est repérée par son rang : son libellé suit la langue.
    return {
      kind: e.kind,
      label: e.label,
      keys,
      cursor: e.cursor,
      // Le texte de part et d'autre du point d'insertion ; un mot de passe, en points.
      value: e.secret ? '●'.repeat([...beforeCaret(e)].length) : beforeCaret(e),
      after: e.secret ? '●'.repeat([...afterCaret(e)].length) : afterCaret(e),
      ...(e.secret ? { off: [{ index: KEYBOARD.indexOf('Emoji'), why: t('Pas d’emoji dans un mot de passe') }] } : {}),
      shift: e.shift,
      shiftKey: KEYBOARD.indexOf('Maj'),
      // Champ à préfixe (lien, identifiant) : la touche des emojis grisée, avec sa raison.
      ...(e.prefixes ? { off: [{ index: KEYBOARD.indexOf('Emoji'), why: t('Pas d’emoji dans un lien') }] } : {}),
      // Panneau des emojis, à côté des touches : ses touches suivent celles du clavier (rangs à partir de `base`).
      ...(e.emoji ? { emoji: { base: keyCount(e), keys: [...KEYBOARD_EMOJIS, t('Lettres')] } } : {}),
      ...(prefix ? { prefix } : {}),
      ...(on.length ? { on, firstExtra: KEYBOARD.length } : {}),
      // Ligne réservée sous un champ à préfixe : l'avertissement du retour arrière n'y déplace pas le clavier.
      ...(e.prefixes ? { warning: e.armed ? t('Effacer encore une fois pour retirer le début du lien') : '' } : {}),
    };
  }

  // ---------- Télécommande du téléphone (phone-remote.ts) ----------

  /** Le clavier à l'écran ouvert, texte ou nombre, tel que le téléphone le remplit. */
  function remoteField(): MenuField | undefined {
    if (!screen || (screen.kind !== 'edit' && screen.kind !== 'prompt') || !screen.editor || screen.editor.kind === 'choice') return undefined;
    const e = screen.editor;
    let id = editorIds.get(e);
    if (id === undefined) editorIds.set(e, (id = ++editorCount));
    // Un champ secret (mot de passe du compte) : masqué au téléphone comme il l'est à la borne.
    if (e.kind === 'code') return { id, kind: 'text', label: e.label, value: e.value && codeText(e) };
    const kind = e.kind === 'text' && e.secret ? 'password' : e.kind;
    return { id, kind, label: e.label, value: e.kind === 'text' ? (shownPrefix(e) ?? '') + e.value : e.typed || String(e.value) };
  }

  /** Le texte tapé au téléphone remplace celui du clavier à l'écran (un nombre : ses chiffres, quatre au plus). */
  function remoteSet(value: string): void {
    if (!screen || (screen.kind !== 'edit' && screen.kind !== 'prompt') || !screen.editor) return;
    const e = screen.editor;
    if (e.kind === 'code') codeSet(e, value);
    else if (e.kind === 'text') {
      // Champ à préfixe : le téléphone montre le préfixe ; ce qui revient est pris sans lui.
      const prefix = shownPrefix(e);
      e.value = prefix && value.startsWith(prefix) ? value.slice(prefix.length) : value;
      delete e.at;
      e.typed = true;
      e.armed = false;
    } else if (e.kind === 'number') {
      e.typed = value.replace(/\D/g, '').slice(-4);
      if (e.typed) e.value = Number(e.typed);
    } else return;
    notePromptInput();
    host.broadcast();
  }

  /** Valider au téléphone : Entrée du clavier à l'écran. */
  function remoteEnter(): void {
    if (!screen || (screen.kind !== 'edit' && screen.kind !== 'prompt') || !screen.editor || screen.editor.kind === 'choice') return;
    closeEditor(screen, true);
  }

  /** En tête de la page du téléphone : l'écran affiché et ce qui y est choisi. */
  function remoteScreen(): { title: string; item?: string } | undefined {
    if (!screen || screen.kind === 'pinballFxModes') return undefined;
    const built = build();
    if ((screen.kind === 'edit' || screen.kind === 'prompt') && screen.editor) return { title: built.heading, item: screen.editor.label };
    const ids = actionIds(built.actions);
    const at = followCursor(ids, cursor, screen, anchor);
    const action = built.actions[at];
    return { title: built.heading, item: action && shownLabel(action, built.back) };
  }

  /**
   * Accès direct au téléphone (remote-menus.ts) : l'écran affiché et ses entrées, celles que la
   * borne montre (le mode invité les a déjà filtrées), chacune faisant ce que fait un clic à la borne.
   * Une liste de choix du clavier à l'écran (fabricant) y est aussi ; une opération en cours, rien.
   */
  function remoteEntries(): MenuEntries | undefined {
    if (!screen || screen.kind === 'pinballFxModes') return undefined;
    const built = build();
    const icon = built.icon ?? (TABLE_SCREENS.includes(screen.kind) ? undefined : section);
    if (busy) return { kind: 'busy', title: built.heading, ...(icon ? { icon } : {}), items: [], current: -1, note: busy };
    if ((screen.kind === 'edit' || screen.kind === 'prompt') && screen.editor?.kind === 'choice') {
      const e = screen.editor;
      return { kind: 'choice', title: built.heading, ...(icon ? { icon } : {}), note: e.label, items: e.choices.map((label, index) => ({ label, pick: () => handleAction({ type: 'editor', index }) })), current: e.cursor };
    }
    const ids = actionIds(built.actions);
    // Où chaque action est montrée à la borne : la ligne d'une section qui la désigne (réglages en tête,
    // liste titrée, sa vignette, l'élément choisi) ; sans ligne, une action de l'élément choisi
    // (actionsTitle). Le téléphone range de même : jamais une liste et ses options mêlées.
    const rowOf = new Map<number, { row: Row; section: Section }>();
    for (const sec of built.sections) for (const row of sec.rows) if (row.action !== undefined && !rowOf.has(row.action)) rowOf.set(row.action, { row, section: sec });
    const placed = (index: number, back: boolean): Partial<Pick<RemoteEntry, 'zone' | 'group' | 'chosen' | 'layout' | 'count' | 'emoji' | 'timeline'>> & { art?: { thumb: string } } => {
      const at = rowOf.get(index);
      const title = built.actions[index]?.group ?? built.actionsTitle;
      if (!at) return !back && title ? { zone: 'actions', group: title } : {};
      const thumb = at.row.thumb?.startsWith('cyber-media:') ? at.row.thumb : undefined;
      const chips = remoteLayout(at.section.kind) === 'chips';
      const n = at.row.news;
      return {
        ...(at.section.options ? { zone: 'options' as const } : at.section.title ? { zone: 'list' as const, group: at.section.title } : {}),
        ...(thumb ? { art: { thumb } } : {}),
        ...(at.row.current ? { chosen: true as const } : {}),
        // Badges au téléphone aussi (phrases préparées, réactions) : jamais une grande case par phrase.
        // Le nombre de la tuile (les joueurs d'une réaction) part avec le badge.
        ...(chips ? { layout: 'chips' as const, ...(at.row.badges?.[0] ? { count: at.row.badges[0] } : {}), ...(at.row.emoji ? { emoji: at.row.emoji } : {}) } : {}),
        // Une ligne des Nouveautés : la chronologie de la borne, date, version, repères et réactions.
        ...(n
          ? {
              timeline: {
                date: n.date,
                version: n.version,
                first: n.first,
                last: n.last,
                ...(n.unread ? { unread: true } : {}),
                badges: n.badges,
                ...(n.reactions ? { reacts: { faces: n.reactions.emojis.join(''), total: n.reactions.total, mine: n.reactions.mine, label: n.reactions.label } } : {}),
                ...(n.preview ? { image: n.preview } : {}),
              },
            }
          : {}),
      };
    };
    const page = built.newsPage;
    return {
      kind: 'screen',
      title: built.heading,
      ...(icon ? { icon } : {}),
      ...(built.subheading ? { lead: built.subheading } : {}),
      ...(page ? { page: { ...(page.preview ? { image: page.preview } : {}), lines: page.lines, where: page.where, ...(page.note ? { note: page.note } : {}) } } : {}),
      ...(built.variant?.split(' ').includes('jukebox') ? { area: 'jukebox' as const } : {}),
      items: built.actions.map((a, index) => {
        const back = a.run === built.back;
        const entry = toRemoteEntry({ label: shownLabel(a, built.back), detail: a.detail ?? rowOf.get(index)?.row.detail, icon: a.icon, tone: a.tone, attention: a.attention, badge: a.badge ? menuBadgeLabel(a.badge) : undefined, back });
        return {
          ...entry,
          ...placed(index, back),
          // Une page hors de la borne (« Nous suivre ») : le téléphone l'ouvre lui-même.
          ...(a.link ? { link: a.link } : {}),
          // Comme un clic à la borne : l'élément retrouvé par son identité, même si la liste a bougé.
          pick: () => handleAction({ type: 'activate', index, id: ids[index] }, true),
          focus: () => handleAction({ type: 'focus', index, id: ids[index] }, true),
        };
      }),
      current: followCursor(ids, cursor, screen, anchor),
    };
  }

  /**
   * Tous les menus, pour le téléphone : l'arbre du menu système avec les entrées fournies sur cette
   * borne, leur détail et leur indisponibilité. Fermé à l'invité, comme le menu système.
   */
  function remoteMenus(): RemoteMenus {
    if (!host.allows('menu.system')) return { nodes: [], locked: t('Mode invité : seul l’écran des tables est ouvert. Le menu système se déverrouille à la borne.') };
    const local = localPlay();
    return {
      nodes: remoteMenuTree((id) => {
        if (id === 'parental') return undefined;
        const item = systemItems.get(id);
        // Retirée en jeu local (localplay.ts) : comme une entrée absente.
        if (!item || hiddenInLocalPlay(id, local)) return undefined;
        // Le détail d'une entrée se calcule (téléchargements, mises à jour…) : une entrée qui échoue part sans lui.
        const read = <T>(get: () => T): T | undefined => {
          try {
            return get();
          } catch {
            return undefined;
          }
        };
        return { label: read(() => item.label), detail: read(() => item.detail), tone: read(() => item.tone), attention: read(() => item.attention), badge: item.badge ? menuBadgeLabel(item.badge) : undefined };
      }),
    };
  }

  /**
   * Où en est le menu système (reprise après une relance, menu-resume.ts) : sa rubrique et l'entrée
   * choisie ; undefined quand la gestion des tables est fermée (la roue).
   */
  function systemPlace(): { group?: string; chosen?: string } | undefined {
    if (!screen) return undefined;
    return { ...(systemGroup ? { group: systemGroup } : {}), ...(systemChosen ? { chosen: systemChosen } : {}) };
  }

  /**
   * Reprise après une relance : la rubrique où l'on était, la sélection sur l'entrée choisie, sans la
   * relancer (« Bureau Windows » ne repart pas au bureau). Une rubrique ou une entrée inconnue de
   * cette version (ou fermée à l'invité) : rien, le menu reste sur la roue.
   */
  function reopenSystem(place: { group?: string; chosen?: string }): boolean {
    if (!host.allows('menu.system') || busy) return false;
    const group = place.group && isSystemGroup(place.group as SystemEntryId) ? (place.group as SystemGroupId) : undefined;
    if (place.group && !group) return false;
    const chosen = place.chosen && systemEntries(group).includes(place.chosen as SystemEntryId) ? (place.chosen as SystemEntryId) : undefined;
    // Une rubrique qui règle la borne ne se rouvre pas d'elle-même : le PIN du profil principal est redemandé.
    if ([group, chosen].some((id) => id && (host.entryAccess?.(id) ?? 'open') !== 'open')) return false;
    systemReturn = undefined;
    systemChosen = chosen;
    openSystemGroup(group, chosen);
    return true;
  }

  /**
   * Une entrée ou une rubrique du menu système ouverte directement (téléphone) : comme si on l'avait
   * choisie dans sa rubrique, dont son « Retour » ramène. Rien en mode invité, ni pour une entrée que
   * l'application ne fournit pas sur cette borne.
   */
  function openSystemEntry(id: SystemEntryId): boolean {
    if (!host.allows('menu.system') || busy || (host.entryAccess?.(id) ?? 'open') !== 'open') return false;
    systemReturn = undefined;
    if (isSystemGroup(id)) {
      openSystemGroup(id);
      return true;
    }
    if (!systemItems.has(id) || hiddenInLocalPlay(id, localPlay())) return false;
    const trail = systemPathOf(id) ?? [];
    systemChosen = id;
    openSystemGroup(trail.at(-1), id);
    runSystemEntry(id);
    return true;
  }

  /** Où le menu montre le QR code maintenant : l'écran de la télécommande, le clavier à l'écran. */
  function remoteSurfaces(): { menu: boolean; keyboard: boolean } {
    const editor = (screen?.kind === 'edit' || screen?.kind === 'prompt') && screen.editor && screen.editor.kind !== 'choice';
    // Un écran décrit qui montre le bloc du téléphone (Built.phone) le réveille comme l'écran de la télécommande.
    const phone = screen?.kind === 'custom' && Boolean(build().phone);
    return { menu: Boolean(remoteMenu?.shown()) || phone, keyboard: Boolean(editor) };
  }

  // ---------- Mode sans opérateur ----------

  /**
   * Rejoue une suite d'étapes et capture le playfield après chacune, dans
   * CYBERPINBALL_CAPTURE, puis quitte. Étapes : un code de touche (ShiftRight,
   * Digit1, Escape…), « type:texte », « drag » (fichiers survolant la fenêtre : le
   * cadre de dépôt), « drop:chemin|chemin », « wait:ms », « click:sélecteur CSS »
   * (vrai clic de souris, qui passe par le rendu), et « action:libellé » (l'action de
   * l'écran affiché qui porte ce libellé, qui commence par lui ou le contient : une démonstration
   * ne dépend pas du rang des actions, qui change quand on en ajoute une), et
   * « until:phase » (attendre que le menu passe à cette phase, playing ou menu par
   * exemple, deux minutes au plus : une démonstration ne parie pas sur la durée des
   * étapes, qui varie avec le nombre d'écrans et leur définition), « until-calme » (attendre que le démarrage soit fini : menu
   * affiché, « skip-if-action:libellé:n » saute n étapes si l'écran a déjà cette action, aucune tâche longue en cours, aucun arrêt du processus principal depuis 1,5 s ; deux minutes au
   * plus, et le journal dit ce qui manquait : un délai fixe parie sur la vitesse de la machine), « until-action:libellé »
   * (attendre que l'écran affiché ait cette action, deux minutes au plus : une invitation d'ami
   * arrive quand sa liaison est faite), « copy:source|destination »
   * et « remove:chemin » (fichier posé ou retiré pendant que le menu tourne, comme à la main :
   * le guet des dossiers, mediawatch.ts, doit le faire voir sans redémarrer), « hold:code » et
   * « release:code » (bouton tenu puis relâché : combinaison de déverrouillage du mode invité ;
   * une touche simple est appuyée puis relâchée), « press:code:n » (n appuis courts), « repeat:code:n » (bouton maintenu : n appuis,
   * les suivants en répétition du clavier, qui accélèrent un réglage), « chord:code|code » (boutons appuyés
   * ensemble puis relâchés ensemble 150 ms plus tard, sans capture entre deux).
   * Le garde-fou de mise en page inspecte chaque écran, pas seulement le playfield.
   */
  async function autopilot(steps: string[], captureDir: string | undefined, pressKey: (input: Input) => void, phase: () => string, extra?: (step: string) => Promise<boolean>): Promise<void> {
    const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const playfield = host.windows().get('playfield');
    if (!playfield) return host.quit();
    if (playfield.webContents.isLoading()) await new Promise<void>((resolve) => playfield.webContents.once('did-finish-load', () => resolve()));
    await delay(1200);
    if (captureDir) fs.mkdirSync(captureDir, { recursive: true });
    const layout = new LayoutReport(captureDir);
    // Ce que joue le son du menu après chaque étape (fenêtres muettes hors écran : rien ne s'entend).
    const sounds: string[] = [];
    const send = (type: 'keyDown' | 'keyUp', code: string, k = '') => pressKey({ type, code, key: k, shift: false, control: false, alt: false, meta: false } as Input);
    const key = (code: string, k = '') => {
      send('keyDown', code, k);
      send('keyUp', code, k);
    };
    // Capture d'un écran : le compositeur hors écran refuse parfois une image (« UnknownVizError »,
    // vue du lecteur YouTube remplacée pendant la capture). Le rejet n'était pas attendu : l'autopilote
    // s'arrêtait net, l'application restait ouverte, la démonstration attendait sans fin (Juke-box,
    // 12/11/2026). Trois essais, puis l'image manque et le journal le dit.
    const snap = async (contents: WebContents, label: string): Promise<Buffer | undefined> => {
      for (let attempt = 1; ; attempt++) {
        try {
          return (await contents.capturePage()).toPNG();
        } catch (error) {
          if (attempt >= 3) {
            console.log(`Autopilote : capture impossible de « ${label} » (${(error as Error).message}).`); // i18n-ignore : journal des essais
            return undefined;
          }
          await delay(500);
        }
      }
    };
    let skip = 0;
    for (const [i, step] of ['depart', ...steps].entries()) {
      if (skip > 0) {
        skip--;
        continue;
      }
      // Une étape que l'hôte joue lui-même (frontend.ts : « captures-ecrans », la capture du menu en partie).
      if (i > 0 && !(await extra?.(step))) {
        if (step.startsWith('type:')) for (const ch of step.slice(5)) key(ch === ' ' ? 'Space' : `Key${ch.toUpperCase()}`, ch);
        else if (step === 'drag') await dragEvent(playfield, 'dragover');
        // Retour au menu des tables d'un coup, d'où qu'on soit dans la gestion des tables (une liste à deux zones demande deux Retour).
        else if (step === 'leave') leave();
        else if (step.startsWith('drop:')) await dragEvent(playfield, 'dragleave').then(() => handleAction({ type: 'drop', paths: step.slice(5).split('|') }));
        else if (step.startsWith('wait:')) await delay(Number(step.slice(5)));
        else if (step.startsWith('until:')) {
          const wanted = step.slice(6);
          for (let waited = 0; phase() !== wanted && waited < 120_000; waited += 100) await delay(100);
          if (phase() !== wanted) console.log(`Autopilote : phase « ${wanted} » jamais atteinte (encore « ${phase()} » après deux minutes).`);
        } else if (step === 'until-calme') {
          // Une touche envoyée pendant le démarrage est perdue (fiche non ouverte, essai 66.2 du 25/12/2026) : on attend un état, pas un délai.
          let quietSince = performance.now();
          const stopListening = onLoopStall(() => void (quietSince = performance.now()));
          const started = performance.now();
          const ready = () => phase() === 'menu' && loopBusyNames().length === 0 && performance.now() - quietSince >= 1500;
          for (let waited = 0; !ready() && waited < 120_000; waited += 100) {
            if (loopBusyNames().length) quietSince = performance.now();
            await delay(100);
          }
          stopListening();
          const took = ((performance.now() - started) / 1000).toFixed(1);
          if (ready()) console.log(`Autopilote : calme atteint après ${took} s (roue affichée, rien en cours).`); // i18n-ignore : journal des essais
          else console.log(`Autopilote : calme jamais atteint en deux minutes (phase « ${phase()} », écran ouvert : ${screen ? 'oui' : 'non'}, tâches en cours : ${loopBusyNames().join(', ') || 'aucune'}).`); // i18n-ignore : journal des essais
        } else if (step.startsWith('skip-if-action:')) {
          // « skip-if-action:Jouer:1 » : saute l'étape suivante si l'écran affiché a déjà cette action (la fiche rouverte par « Reprise du menu
          // après la relance » : l'Entrée de l'essai 66.2 serait tombée sur la fiche déjà ouverte). Une application plus ancienne l'ignore.
          const at = step.lastIndexOf(':');
          const wanted = step.slice('skip-if-action:'.length, at);
          if (screen && actionIndex(build().actions, wanted) >= 0) {
            skip = Number(step.slice(at + 1)) || 1;
            console.log(`Autopilote : « ${wanted} » déjà affichée, ${skip} étape(s) sautée(s).`); // i18n-ignore : journal des essais
          }
        } else if (step.startsWith('until-action:')) {
          // Une action qui dépend du réseau (l'invitation d'un ami, sa liaison faite) : attendue, pas pariée.
          const wanted = step.slice('until-action:'.length);
          const present = () => actionIndex(screen ? build().actions : [], wanted) >= 0;
          for (let waited = 0; !present() && waited < 120_000; waited += 200) await delay(200);
          if (!present()) console.log(`Autopilote : action « ${wanted} » jamais apparue (deux minutes).`);
        }
        else if (step.startsWith('click:')) await click(playfield, step.slice(6));
        // Molette sur un élément (« wheel:.jb-desk-list:3 ») : 3 crans vers le bas ; négatif, vers le haut.
        else if (step.startsWith('wheel:')) {
          const at = step.lastIndexOf(':');
          await click(playfield, step.slice(6, at), Number(step.slice(at + 1)) || 1);
        }
        else if (step.startsWith('copy:')) {
          const [from, to] = step.slice(5).split('|') as [string, string];
          fs.mkdirSync(path.dirname(to), { recursive: true });
          fs.copyFileSync(from, to);
        } else if (step.startsWith('remove:')) fs.rmSync(step.slice(7), { force: true });
        else if (step.startsWith('action:')) activateByLabel(step.slice(7));
        // Le téléphone remplit le clavier à l'écran (lien d'une playlist…), comme la télécommande.
        else if (step.startsWith('phone:')) remoteSet(step.slice(6));
        // Texte arrivé sans touche (panneau des emojis de Windows, Win + point), comme la page le remet.
        else if (step.startsWith('text:')) handleAction({ type: 'editor-text', text: step.slice(5) });
        else if (step.startsWith('hold:')) send('keyDown', step.slice(5));
        else if (step.startsWith('repeat:')) {
          // Bouton maintenu (« repeat:ShiftLeft:25 ») : un appui, puis les répétitions du clavier, puis le relâchement.
          const [code, count] = step.slice(7).split(':') as [string, string];
          for (let n = 0; n < Math.max(1, Number(count) || 1); n++) pressKey({ type: 'keyDown', code, key: '', isAutoRepeat: n > 0, shift: false, control: false, alt: false, meta: false } as Input);
          send('keyUp', code);
        }
        // Appuis courts répétés (« press:ShiftRight:36 ») : une liste parcourue appui par appui (un flipper tenu, lui, peut avancer dans un morceau).
        else if (step.startsWith('press:')) {
          const [code, count] = step.slice(6).split(':') as [string, string];
          for (let n = 0; n < Math.max(1, Number(count) || 1); n++) key(code);
        }
        else if (step.startsWith('release:')) send('keyUp', step.slice(8));
        // Boutons appuyés ensemble puis relâchés ensemble 150 ms plus tard (« chord:ControlLeft|ControlRight », les réglages
        // rapides de la roue) : sans capture entre deux, qui ferait dépasser l'attente d'un bouton seul (wheel-chord.ts).
        else if (step.startsWith('chord:')) {
          const codes = step.slice(6).split('|');
          for (const code of codes) send('keyDown', code);
          await delay(150);
          for (const code of codes) send('keyUp', code);
        }
        // Suite de touches rapide (« keys:ShiftLeft|ShiftRight ») : une combinaison de flips, 120 ms entre deux appuis.
        else if (step.startsWith('keys:')) {
          for (const code of step.slice(5).split('|')) {
            key(code);
            await delay(120);
          }
        }
        else if (/^((Control|Shift|Alt)\+)+\w+$/.test(step)) {
          // Combinaison (« Control+Shift+KeyD ») : le raccourci tel que le clavier l'envoie.
          const parts = step.split('+');
          pressKey({ type: 'keyDown', code: parts.at(-1)!, key: '', control: parts.includes('Control'), shift: parts.includes('Shift'), alt: parts.includes('Alt'), meta: false } as Input);
        } else key(step);
      }
      await delay(150);
      for (let waited = 0; busy && waited < 120_000; waited += 100) await delay(100);
      await delay(400);
      const name = `${String(i).padStart(2, '0')}-${step.replace(/[^\w-]+/g, '_').slice(0, 40)}`;
      // Les écrans affichés inspectés en même temps (LayoutReport.checkAll).
      await layout.checkAll([...host.windows()].filter(([, win]) => win === playfield || isShown(win)).map(([role, win]) => ({ contents: win.webContents, where: win === playfield ? name : `${name} (${role})` })));
      if (!captureDir) continue;
      // Avec les sons de l'interface déjà joués (ui-sounds.js) : son, volume, fenêtre muette pendant la partie.
      const sound = await playfield.webContents
        .executeJavaScript('window.CyberMenuAudio && { ...window.CyberMenuAudio.status(), interface: window.CyberUiSounds?.status?.() }')
        .catch(() => undefined);
      if (sound) {
        // Et ce que montre chaque écran (couches de médias : élément, fichier, lecture).
        const screens: Record<string, unknown> = {};
        for (const [role, win] of host.windows()) {
          if (isShown(win)) screens[role] = await win.webContents.executeJavaScript('window.cyberEtat?.()').catch(() => undefined);
        }
        sounds.push(`${name} : ${JSON.stringify({ ...sound, ecrans: screens })}`);
      }
      const shot = await snap(playfield.webContents, name);
      if (shot) fs.writeFileSync(path.join(captureDir, `${name}.png`), shot);
      // Les autres écrans à part (ecrans\), pour ne pas changer ce que comptent les démonstrations.
      for (const [role, win] of host.windows()) {
        if (win === playfield || !isShown(win)) continue;
        fs.mkdirSync(path.join(captureDir, 'ecrans'), { recursive: true });
        const png = await snap(win.webContents, `${name}-${role}`);
        if (png) fs.writeFileSync(path.join(captureDir, 'ecrans', `${name}-${role}.png`), png);
      }
      const extras = await host.captureExtras?.().catch((error: Error) => {
        console.log(`Autopilote : capture impossible de « ${name} » (vues à part : ${error.message}).`); // i18n-ignore : journal des essais
        return [];
      });
      for (const extra of extras ?? []) {
        fs.mkdirSync(path.join(captureDir, 'ecrans'), { recursive: true });
        fs.writeFileSync(path.join(captureDir, 'ecrans', `${name}-${extra.name}.png`), extra.png);
      }
    }
    layout.save();
    if (captureDir && sounds.length) fs.writeFileSync(path.join(captureDir, 'son.txt'), `${sounds.join('\n')}\n`, 'utf8');
    host.quit();
  }

  /** Étape « action:libellé » de l'autopilote ; une action introuvable est signalée (les démonstrations la cherchent). */
  function activateByLabel(wanted: string): void {
    const actions = screen ? build().actions : [];
    const names = labelNames(wanted);
    const index = actionIndex(actions, wanted);
    // Entrée du menu système rangée dans une autre rubrique : on y va, comme on l'aurait ouverte
    // (les démonstrations nomment l'entrée, pas le chemin, qui change quand l'arbre change).
    if (index < 0 && screen?.kind === 'system') {
      const label = (id: SystemEntryId) => (isSystemGroup(id) ? systemEntry(id).label : (systemItems.get(id)?.label ?? systemEntry(id).label));
      const ids = [...SYSTEM_GROUP_IDS, ...SYSTEM_ITEM_IDS].filter((id) => isSystemGroup(id) || systemItems.has(id));
      const found = ids.find((id) => names.includes(label(id))) ?? ids.find((id) => names.some((n) => label(id).startsWith(n))) ?? ids.find((id) => names.some((n) => label(id).includes(n)));
      const trail = found && systemPathOf(found);
      if (found && trail) {
        systemChosen = found;
        openSystemGroup(trail.at(-1), found);
        return runSystemEntry(found);
      }
    }
    // Fiche : une action rangée sous « Gérer la table… » (ou revenue en tête de la fiche) s'atteint par son nom, et
    // « Prospectus » ou « Règles » ouvre le livret à cette partie ; les démonstrations nomment l'action, pas le chemin.
    if (index < 0 && screen?.kind === 'sheet') {
      const sheet = screen;
      const table = find(sheet.file);
      const type = SHEET_PAGE_TYPES.find((x) => names.includes(mediaTypeInfo(x).label));
      if (table && type) return go({ kind: 'pages', file: table.file, type, index: 0 });
      if (table && names.includes(t('Crédits'))) return credits.open(table);
      if (table) {
        sheetManage = sheet.manage ? undefined : table.file;
        openSheet(table);
        if (actionIndex(build().actions, wanted) >= 0) return activateByLabel(wanted);
        // « Autres façons de jouer… » et « Favoris et collections… » : pareil.
        for (const key of ['ways', 'collections']) {
          sheetManage = undefined;
          openSheet(table);
          void build().actions.find((a) => a.key === key)?.run();
          if (actionIndex(build().actions, wanted) >= 0) return activateByLabel(wanted);
        }
        // Introuvable de l'autre côté aussi : la fiche telle qu'elle était.
        sheetManage = sheet.manage ? table.file : undefined;
        openSheet(table);
      }
    }
    if (index < 0) return console.log(`Autopilote : aucune action « ${wanted} » sur cet écran (${actions.map((a) => a.label).join(' · ') || 'aucune action'}).`);
    handleAction({ type: 'activate', index });
  }

  /** Le libellé cherché par l'autopilote, et sa traduction : les démonstrations nomment l'action en français (la clé du catalogue). */
  function labelNames(wanted: string): string[] {
    const catalog = messagesOf(language());
    return [wanted, catalog[wanted]].filter((n): n is string => Boolean(n));
  }

  /** L'action de `actions` qui porte ce libellé (« action:libellé », « until-action:libellé »), ou -1. */
  function actionIndex(actions: readonly { label: string }[], wanted: string): number {
    // Dans une autre langue, on cherche aussi sa traduction, et celles des libellés qu'elle commence.
    const catalog = messagesOf(language());
    const names = labelNames(wanted);
    const starts = Object.entries(catalog)
      .filter(([source]) => source !== wanted && source.startsWith(wanted))
      .map(([, text]) => text.split('{')[0]!)
      .filter(Boolean);
    const exact = actions.findIndex((a) => names.includes(a.label));
    const prefix = exact >= 0 ? exact : actions.findIndex((a) => names.some((n) => a.label.startsWith(n)));
    const start = prefix >= 0 ? prefix : actions.findIndex((a) => starts.some((n) => a.label.startsWith(n)));
    // Ou qui le contient : un libellé à virgule (« Médias, son et attente ») ne s'écrit pas en
    // entier, les étapes de CYBERPINBALL_AUTOPILOT étant séparées par des virgules.
    return start >= 0 ? start : actions.findIndex((a) => names.some((n) => a.label.includes(n)));
  }

  return {
    /** Retours et propositions : le formulaire (plantage, téléphone), la question du premier plantage ; undefined sans service. */
    feedback,
    /** Mes échanges avec l'équipe : la liste des fils, un fil ; undefined sans service. */
    teamThreadsMenu,
    provideSystemItem,
    exploreSystem,
    reachSystemRow,
    provideCreations,
    provideUpdateFit,
    withdrawSystemItem,
    /** Relevé automatique des tables pour les fiches de règles ; undefined sans service. */
    sheetSurvey,
    provideAddFromFriend,
    /** Thèmes VPS d'une table (base déjà téléchargée, sans réseau) : le monde du fond FullDMD (fond-fulldmd.ts). */
    vpsThemes: (table: TableEntry): readonly string[] => vpsGameOf(table)?.theme ?? [],
    /** Santé de la borne : premier relevé peu après le démarrage, puis toutes les 30 minutes, sauf pendant `quiet` (une partie). */
    watchHealth: (quiet?: () => boolean) => {
      health.watch(quiet);
      techSheet.watch(quiet);
    },
    /** La fiche technique (et la santé qui en dépend) à relever de nouveau après la partie : l'exécutable de VPX a changé. */
    techFactsChanged: () => techSheet.stalled(),
    /** Santé de la borne : relevé, page (essais). */
    health,
    openSystem,
    openSystemRoot,
    /** Une rubrique comme écran d'une fonction (la Communauté, depuis son médaillon) : son « Retour » ramène à `back`. */
    openSystemGroupFrom,
    decorateSystemGroup,
    openCustom,
    /** Un import resté inachevé : l'écran « Reprendre » s'ouvre (au lancement suivant) ; faux sans import à reprendre. */
    offerImportResume,
    /** « Reprendre les listes de Popper » (Collections) : ses listes de lecture en collections ; `back` y ramène. */
    openPopperCollections: (back: () => void) => popperCollections.open(back),
    chooseSurprisePlayers,
    /** L'écran affiché est-il celui que construit `build` ? Une fonction tierce (Jeux) ne revient que sur le sien. */
    showing: (build: () => Built) => screen?.kind === 'custom' && screen.build === build,
    /**
     * L'entrée « Tables de … » d'un jeu de Zen Studios (Pinball FX, FX3, Midnight) ouverte depuis un autre
     * écran (Nouveautés) : sa liste si le jeu est là, sinon « Installer … » ou l'attente de Steam, comme
     * dans l'entonnoir « Ajouter une table ». Son « Retour » mène à l'entonnoir.
     */
    openZen: (game: ZenGameKey) => void zenAction(game).run?.(),
    /** Lecture du disque d'un écran fourni : faite à son ouverture, gardée tant qu'il reste affiché. */
    kept,
    /** Le disque a changé (guet des dossiers, téléchargement fini) : l'écran affiché relit ce qu'il montre. */
    changed,
    /** Les règles d'une table pendant sa partie (in-game-menu.ts). */
    gameRules,
    /** Crédits de la communauté : page d'une table, La communauté, lignes de la roue et du mode attente. */
    credits,
    /** Position du curseur de l'écran ouvert (Activité récente : la ligne qu'on regarde est vue). */
    cursor: () => cursor,
    /** Une entrée du menu système ouverte depuis un autre écran : son « Retour » ramène à `back`. */
    runSystemItem: (id: SystemItemId, back: () => void) => runSystemItem(id, back),
    /** L'application fournit-elle cette entrée (une borne dédiée n'a pas « Bureau Windows ») ? */
    hasSystemItem: (id: SystemItemId) => systemItems.has(id),
    /** Ce que dit une entrée du menu système sous son nom (une porte qui la reprend ailleurs, Communauté). */
    systemItemDetail: (id: SystemItemId) => systemItems.get(id)?.detail ?? '',
    /** Recherche du Menu système (system-search-menu.ts) : ce qui s'affiche, où l'on est, y revenir, atteindre un réglage. */
    systemShown,
    systemHere,
    openSystemAt,
    reachSystemPlace,
    typedChar,
    provideTypeToSearch,
    openPrompt,
    remoteField,
    remoteSet,
    remoteEnter,
    remoteScreen,
    remoteSurfaces,
    remoteEntries,
    remoteMenus,
    openSystemEntry,
    /**
     * « Signaler un problème » ouvert depuis le téléphone (captures pour un rapport) : par l'entrée
     * Retours et propositions, puis son formulaire (le rapport commencé, s'il y en a un) ; faux si le
     * menu système ne s'ouvre pas.
     */
    openProblemReport(): boolean {
      if (!feedback || !openSystemEntry('feedback')) return false;
      feedback.openReport(() => feedback.open());
      return true;
    },
    /** Un rapport commencé attend à la borne : le téléphone dit « ton rapport en cours ». */
    reportDraft: () => feedback?.hasReportDraft() ?? false,
    /**
     * Au retour d'une partie où des écrans ont été capturés : le rappel de les joindre au rapport, une
     * fois (feedback-menu.ts, afterGame) ; faux s'il n'y a rien à rappeler.
     */
    capturesAfterGame: (back: () => void): boolean => feedback?.afterGame(back) ?? false,
    systemPlace,
    showOpening,
    reopenSystem,
    /** Essais : ouvrir l'écran de la télécommande. */
    openPhoneRemote: () => runAction(remoteMenu?.item.run, leave),
    /** Sélecteur de fichiers de Cyber Pinball ; undefined à l'abandon, l'écran d'où l'on vient revient tel quel. */
    pick: pickPaths,
    /** Fichiers déjà reçus et vérifiés (Catalogue des créateurs) : le plan d'ajout ; `table` : celle qu'ils complètent. */
    /** La base VPS, téléchargée au besoin (tables compatibles d'une création du Catalogue). */
    vpsGames: () => vpsForImport(),
    /** La base VPS déjà reçue, sans rien télécharger. */
    vpsCached: () => vpsCached(),
    installFiles: (paths: string[], table?: string, back?: () => void) => startImport(paths, 'move', undefined, table, false, table ? path.dirname(table) : undefined, back),
    openNotice,
    /** Tableau des scores d'une table ouvert depuis un autre écran (Classements) : portée, période, et son « Retour » vers `back`. */
    openScores: (table: TableEntry, scope: RankingScope, period: ScorePeriod, back: () => void) => go({ kind: 'scores', file: table.file, period, scope, back }, SCORES_BACK),
    /** Fiche ouverte depuis la roue : son « Retour » y ramène. */
    openSheet: (table: TableEntry, flash?: string) => {
      sheetReturn = undefined;
      sheetManage = undefined;
      openSheet(table, flash);
    },
    /** Les tables ont été relues (frontend.ts) : les mises à jour recomparées, seules les tables changées sont relues. */
    tablesChanged: () => tableUpdates.tablesChanged(),
    /** Nouvelle version chez VPS pour cette table (menu en partie, fiche). */
    tableUpdate: (table: TableEntry) => tableUpdates.forTable(table),
    /** Le fichier VPS reconnu d'une table installée (jeu et fichier) ; undefined : pas reconnue. */
    vpsFileOf: (table: TableEntry) => tableUpdates.vpsFileOf(table),
    /** Le nom d'un fichier VPS (« v1.3 · VPW ») d'après la base VPS en cache ; undefined : inconnu. */
    vpsFileName: (gameId: string, fileId: string | undefined): string | undefined => {
      const f = fileId ? vpsCached()?.games.find((g) => g.id === gameId)?.tableFiles?.find((x) => x.id === fileId) : undefined;
      if (!f) return undefined;
      return [f.version ? `v${f.version.replace(/^v/i, '')}` : undefined, f.authors?.slice(0, 2).join(', ')].filter(Boolean).join(' · ') || undefined;
    },
    /** Cette mise à jour n'a pas encore été vue : sa pastille (menu en partie). */
    tableUpdateNew: (table: TableEntry) => tableUpdates.isNew(table),
    /** L'écran de mise à jour d'une table (après une partie, depuis le menu en partie) ; son « Retour » ramène à `back`. */
    openTableUpdate: (table: TableEntry, back: () => void) => tableUpdatesUi.openFor(table, back),
    openPov: (table: TableEntry, back: () => void) => tablePov.open(table, back),
    openColors: (table: TableEntry, back: () => void) => gameParts.openPartFrom(table, 'altcolor', back),
    openAdd,
    /** Avant une partie : le diagnostic d'une table importée en masse et pas encore vue ; faux = une question bloque, son écran est ouvert. */
    verifyBeforePlay: (table: TableEntry) => toVerify.beforePlay(table),
    /** Opération longue : le message à l'écran, les touches ignorées (borne dédiée : l'autorisation de Windows). */
    task,
    /** Ferme la gestion des tables (une entrée du menu système qui affiche ensuite un message). */
    leave,
    handleKey,
    handleKeyUp,
    handleAction,
    view,
    autopilot,
    /** Catalogue et fenêtre « Récupérer » (démonstrations). */
    catalog: catalogUi,
    /** Enregistrement d'une partie : l'écran du retour (aperçu, utiliser pour la roue, garder, jeter). */
    recordingResult: (outcome: RecordingOutcome) => recording.result(outcome),
    /** Ce qu'il manque pour jouer : parcours d'une table (fiche, partie échouée, médecin). */
    openJourney: (file: string) => journeyUi.open(file),
    /** La table joue avec un PuP-Pack qu'on peut ranger à part (son propre dossier, au moins un pack actif). */
    pupActive: (table: TableEntry): boolean => {
      const view = readPupSwitchView(table);
      return !view.blocked && view.sw.active.length > 0;
    },
    /** Range le PuP-Pack de la table à part (false) ou le remet (true) : le même geste que « Parties du jeu ». */
    setPup: (table: TableEntry, enable: boolean) => setPupEnabled(table, enable),
    /** Médias reçus d'un ami : ceux de la table s'ouvrent, ces fichiers dans le brouillon (library-medias.ts). */
    openMediasWith: medias.openWith,
    /**
     * Table reçue d'un ami (friend-content.ts) : son dossier passe par le plan d'ajout, comme une
     * table téléchargée ; vers `table` quand on l'a déjà (les parties prises remplacent les nôtres).
     */
    installReceived: (dir: string, table?: TableEntry, back?: () => void) => startImport([dir], 'move', undefined, undefined, false, table?.folder, back),
    isActive: () => screen !== undefined,
    /**
     * Un écran qui s'ouvre par-dessus celui-ci (une invitation à jouer, une pastille du coin d'état
     * cliquée) : `open` reçoit le retour qui rend l'écran d'avant tel qu'il était, curseur compris, et
     * son propre « Retour » (rubrique, entrée choisie, écran d'où il venait). Refusé (false) pendant
     * une opération longue ou une saisie : l'écran du moment ne se perd pas.
     */
    interrupt: (open: (back: () => void) => void): boolean => {
      if (busyCount > 0 || screen?.kind === 'prompt' || (screen?.kind === 'edit' && screen.editor)) return false;
      const was = screen;
      const at = cursor;
      const ways = { section, systemGroup, systemChosen, systemReturn, sheetReturn, sheetManage };
      open(() => {
        if (!was) return leave();
        screen = was;
        cursor = at;
        ({ section, systemGroup, systemChosen, systemReturn, sheetReturn, sheetManage } = ways);
        host.enter();
        host.broadcast();
      });
      return true;
    },
    /** Le navigateur intégré (fenêtre « Récupérer ») est ouvert. */
    browserOpen: () => catalogUi.acquirer.isOpen(),
    /** L'écran fait écouter des sons : la musique du menu se tait (un seul son à la fois). */
    previewsSound: () => screen !== undefined && soundPreview,
    /** Table dont parle l'écran ouvert (fiche, médias du jeu, fichiers, parcours…) : ses médias restent sur les écrans de la borne. */
    table: () => tableOf(screen),
    /** Une entrée du menu système attend l'utilisateur : pastille rouge sur la roue dentée. */
    attention: () => SYSTEM_ROOT_ENTRIES.some(systemAttention),
    /** L'écran décrit affiché est celui-ci (un transfert qui finit sous les yeux de l'utilisateur). */
    isShowing: (build: () => Built) => screen?.kind === 'custom' && screen.build === build,
    /** Une saisie au clavier à l'écran (openPrompt) est à l'écran. */
    isPrompting: () => screen?.kind === 'prompt',
    /** Juke-box : playlists, bibliothèque, YouTube, fichiers locaux (jukebox-library.ts). */
    jukebox,
    /** Gestion et import du Juke-box (jukebox-menu.ts) : « Récupérer » y envoie un lien. */
    jukeboxMenu,
    /** Gestionnaire de téléchargements : la file, son écran, et ce que les autres écrans y posent. */
    downloads: {
      manager: downloads,
      /**
       * Le gestionnaire, depuis la pastille : « Retour » ramène à `back` (l'écran quitté), sinon à
       * l'écran des tables quand on en vient, sinon au menu système.
       */
      open: (focus?: string, back?: () => void) => {
        if (!host.peut('menu.system')) return;
        const from = screen;
        systemChosen = 'downloads';
        systemReturn = back ?? (from ? undefined : () => leave());
        openDownloads(focus);
      },
      /** La pastille du menu des tables ; undefined quand il n'y a rien à suivre. */
      pill: () => downloadsPill(summarize(downloads.jobs())),
      finisher: (kind: DownloadJobKind, fn: (job: DownloadJob) => boolean) => void downloadFinishers.set(kind, fn),
      deliverer: (kind: DownloadJobKind, fn: (job: DownloadJob) => boolean) => void downloadDeliverers.set(kind, fn),
      nextStep: (kind: DownloadJobKind, fn: (job: DownloadJob) => DownloadNextStep | undefined) => void downloadNextSteps.set(kind, fn),
      opener: (screenName: DownloadScreen, fn: (back: DownloadReturn) => void) => void returnOpeners.set(screenName, fn),
      friends: (f: { has(key: string): boolean; name(key: string): string | undefined }) => void (downloadFriends = f),
      setTransport: (kind: DownloadSourceKind, transport: DownloadTransport) => downloads.setTransport(kind, transport),
      /** « Revenir à… » d'un téléchargement (écran de transfert des amis). */
      deliver: (job: DownloadJob) => deliverDownload(job),
      /** L'écran où ramène un téléchargement (« Annuler » du plan d'ajout d'une table reçue). */
      openReturn: (back: DownloadReturn) => openReturn(back),
    },
  };
}

/** Clic de souris au centre de l'élément désigné, comme le ferait l'utilisateur. */
/** Vrai clic de souris au centre de l'élément (autopilote du menu et des réglages de VPX). */
export async function click(win: BrowserWindow, selector: string, wheel = 0): Promise<void> {
  const center = (await win.webContents.executeJavaScript(
    // Une ligne hors de la vue (liste qui défile) y est d'abord ramenée, comme à la molette :
    // un geste, pas un défilement inattendu pour le garde-fou (scroll-keeper.js).
    `(() => { if (typeof CyberScroll === 'object') CyberScroll.gesture(); const el = document.querySelector(${JSON.stringify(selector)}); el?.scrollIntoView({ block: 'nearest' }); const r = el?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; })()`,
  )) as [number, number] | null;
  if (!center) {
    console.log(`Autopilote : aucun élément ne correspond à « ${selector} ».`);
    return;
  }
  const [x, y] = center.map(Math.round) as [number, number];
  win.webContents.sendInputEvent({ type: 'mouseMove', x, y });
  // Molette : crans de 120 (négatif : vers le bas, au sens de Chromium), comme une vraie souris sur l'élément.
  if (wheel) {
    for (let i = 0; i < Math.abs(wheel); i++) win.webContents.sendInputEvent({ type: 'mouseWheel', x, y, deltaX: 0, deltaY: wheel > 0 ? -120 : 120, canScroll: true });
    return;
  }
  win.webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
  win.webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
}

/** Événement de glisser-déposer dans le rendu (un vrai dépôt de fichiers ne se simule pas). */
async function dragEvent(win: BrowserWindow, type: 'dragover' | 'dragleave'): Promise<void> {
  await win.webContents.executeJavaScript(`document.dispatchEvent(new DragEvent(${JSON.stringify(type)}, { bubbles: true, cancelable: true }))`);
}

/** Contenu de vpinball.log, ou undefined s'il est illisible. */
function readLog(file: string | undefined): string | undefined {
  if (!file) return undefined;
  try {
    return repairMojibake(fs.readFileSync(file, 'utf8'));
  } catch {
    return undefined;
  }
}

/** « topper · DMD séparé · 16:9 » : ce que vise une option de PuP-Pack (packages/core). */
const traitsLabel = variantTraitsLabel;

function scriptNote(script: ScriptResult | undefined): string | undefined {
  if (!script) return t('ROM non vérifiée : VPX n’est pas installé.');
  if ('error' in script) return undefined;
  if (!script.usesPinmame) return t('La table n’utilise pas de ROM.');
  return t('ROM {roms} présente.', { roms: formatList(script.roms, 'or') });
}

/** « G5k, VPW v1.25 (mod) » : version de la table d'après VPS. */
function tableLabel(table: VpsTableFile): string {
  const isMod = (table.features ?? []).some((f) => f.toUpperCase() === 'MOD');
  return [table.authors?.length ? shortList(table.authors) : undefined, table.version ? `v${table.version.replace(/^v/i, '')}` : undefined, isMod ? '(mod)' : undefined]
    .filter(Boolean)
    .join(' ');
}

/** « 12 tables VPX dans VPS » : aide à reconnaître le jeu le plus courant. */
function vpxCount(files: VpsTableFile[] | undefined): string {
  const n = (files ?? []).filter((f) => (f.tableFormat ?? 'VPX').toUpperCase() === 'VPX').length;
  return n ? tn(n, '{n} table VPX dans VPS', '{n} tables VPX dans VPS') : t('aucune table VPX dans VPS');
}

function shortList(names: string[], max = 3): string {
  return names.length > max ? `${names.slice(0, max).join(', ')}…` : names.join(', ');
}

function formatDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return t('{n} min', { n: minutes });
  return t('{h} h {m}', { h: Math.floor(minutes / 60), m: String(minutes % 60).padStart(2, '0') });
}

/** Le dossier DMD que charge le script est-il à côté de la table (casse ignorée) ? */
function dmdPresent(folder: string, dmdFolder: string): boolean {
  try {
    return fs.readdirSync(folder, { withFileTypes: true }).some((d) => d.isDirectory() && d.name.toLowerCase() === dmdFolder.toLowerCase());
  } catch {
    return false;
  }
}

function listVpx(p: string): string[] {
  try {
    if (!fs.statSync(p).isDirectory()) return p.toLowerCase().endsWith('.vpx') ? [p] : [];
    return fs
      .readdirSync(p, { recursive: true, withFileTypes: true })
      .filter((d) => d.isFile() && d.name.toLowerCase().endsWith('.vpx'))
      .map((d) => path.join(d.parentPath, d.name));
  } catch {
    return [];
  }
}
